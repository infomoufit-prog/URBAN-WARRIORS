
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const {PGlite}=await import(pathToFileURL(path.resolve(process.env.KX_QA_DEPS,'node_modules/@electric-sql/pglite/dist/index.js')));
const source=await fs.readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/269_kombax_stripe_sepa_payment_center_r80.sql',import.meta.url),'utf8');
const read=name=>{const start=source.indexOf('create or replace function public.'+name+'('),end=source.indexOf('end $$;',start);assert.ok(start>=0&&end>start);return source.slice(start,end+7)};
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),club=id(2),account=id(3),foreignClub=id(4),foreignAccount=id(5),now='2026-12-17';
const sql=`
create schema kombax_payments;
create table public.cuotas(id uuid primary key, club_id uuid, socio_id uuid, estado text default 'pendiente', importe numeric, categoria text, vencimiento date, metodo_pago text, actualizado_en timestamptz);
create table public.miembros_club(club_id uuid, perfil_id uuid, activo boolean, rol text);
create table public.pagos(club_id uuid, cuota_id uuid, estado_validacion text, importe numeric);
create table kombax_payments.connected_accounts(id uuid primary key,subject_type text,subject_id uuid,status text,payouts_enabled boolean,configuration_compatible boolean,sepa_debit_payments_status text,stripe_account_id text);
create table kombax_payments.payment_method_preferences_r80(subject_type text,subject_id uuid,sepa_enabled boolean);
create table kombax_payments.sepa_mandates_r80(id uuid,connected_account_id uuid,club_id uuid,socio_id uuid,status text,updated_at timestamptz,stripe_customer_id text,stripe_payment_method_id text);
create table kombax_payments.payment_attempts(id uuid default gen_random_uuid(),request_id uuid,kind text,actor_user_id uuid,connected_account_id uuid,club_id uuid,cuota_id uuid,amount_minor int,currency text,status text,metadata jsonb);
insert into public.miembros_club values ('${club}','${actor}',true,'direccion');
insert into kombax_payments.connected_accounts values ('${account}','club','${club}','active',true,true,'active','acct_demo'),('${foreignAccount}','club','${foreignClub}','active',true,true,'active','acct_other');
insert into kombax_payments.payment_method_preferences_r80 values ('club','${club}',true);
`;
try{
 await db.exec(sql);await db.exec(read('app_stripe_sepa_charge_prepare_internal_r80'));
 const ids={good:10,noMandate:11,revoked:12,otherClub:13,material:14,future:15,pendingValidation:16};
 for(const [kind,n] of Object.entries(ids)){
  const member=id(n+20);
  await db.query('insert into public.cuotas(id,club_id,socio_id,importe,categoria,vencimiento,estado) values ($1,$2,$3,45,$4,$5,$6)',[id(n),club,member,kind==='material'?'material':'cuota',kind==='future'?'2026-12-22':now,kind==='pendingValidation'?'pendiente_validacion':'pendiente']);
  if(kind==='noMandate')continue;
  await db.query('insert into kombax_payments.sepa_mandates_r80 values ($1,$2,$3,$4,$5,now(),$6,$7)',[id(n+40),kind==='otherClub'?foreignAccount:account,kind==='otherClub'?foreignClub:club,member,kind==='revoked'?'inactive':'active','cus_demo','pm_demo']);
 }
 await db.query('insert into public.pagos values ($1,$2,$3,$4)',[club,id(ids.good),'validado',15]);
 const readOnly=await db.query(`select q.id, round((q.importe-coalesce(p.validado,0))*100)::int amount_minor
 from public.cuotas q join kombax_payments.connected_accounts a on a.subject_type='club' and a.subject_id=q.club_id and a.status='active' and a.payouts_enabled and a.configuration_compatible and a.sepa_debit_payments_status='active'
 join kombax_payments.payment_method_preferences_r80 mp on mp.subject_type='club' and mp.subject_id=q.club_id and mp.sepa_enabled
 join lateral (select coalesce(sum(importe),0) validado from public.pagos p where p.club_id=q.club_id and p.cuota_id=q.id and p.estado_validacion='validado') p on true
 where q.club_id=$1 and q.categoria='cuota' and q.vencimiento<=$2 and q.estado in ('pendiente','vencida','parcialmente_pagada')
 and q.importe>p.validado and exists(select from kombax_payments.sepa_mandates_r80 m where m.connected_account_id=a.id and m.club_id=q.club_id and m.socio_id=q.socio_id and m.status='active')
 and not exists(select from public.pagos pend where pend.club_id=q.club_id and pend.cuota_id=q.id and pend.estado_validacion='pendiente')
 order by q.id`,[club,now]);
 assert.deepEqual(readOnly.rows,[{id:id(ids.good),amount_minor:3000}]);
 assert.equal((await db.query('select count(*)::int n from kombax_payments.payment_attempts')).rows[0].n,0);
 const prepare=(n,req)=>db.query('select app_stripe_sepa_charge_prepare_internal_r80($1,$2,$3) result',[actor,id(n),id(req)]);
 for(const n of [ids.noMandate,ids.revoked,ids.otherClub])await assert.rejects(prepare(n,n+100),/no rows/);
 assert.equal((await prepare(ids.good,100)).rows[0].result.amount_minor,3000);
 await assert.rejects(prepare(ids.good,101),/FEE_NOT_PAYABLE/);
 assert.equal((await db.query('select count(*)::int n from kombax_payments.payment_attempts')).rows[0].n,1);
 // The manual function is not the automatic eligibility filter.
 await prepare(ids.material,102);await prepare(ids.future,103);
 console.log('PASS: existing prepare requires mandate and same club; takes remaining balance; second processing attempt blocked.');
 console.log('PASS: dry run eligible only due member fee; IBAN-only/revoked/other club/material/future/pending validation excluded.');
 console.log('Finding: manual prepare can initiate due-or-future non-member-fee items with active mandate; do not wire it directly to the scheduler.');
}finally{await db.close();}
