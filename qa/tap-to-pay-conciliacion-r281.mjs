import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const sql=await fs.readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/270_kombax_terminal_tap_to_pay_r81.sql',import.meta.url),'utf8');
const read=name=>{const start=sql.indexOf('create or replace function public.'+name+'(');const end=sql.indexOf('end $$;',start);assert.ok(start>=0&&end>start);return sql.slice(start,end+7);};
const db=new PGlite();
const A='00000000-0000-4000-8000-000000000001', C='00000000-0000-4000-8000-000000000002', ACC='00000000-0000-4000-8000-000000000003', L='00000000-0000-4000-8000-000000000004';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
try{
await db.exec('create schema kombax_payments; create table public.perfiles(id uuid primary key); create table kombax_payments.connected_accounts(id uuid primary key); create table kombax_payments.terminal_locations_r81(id uuid primary key); create table public.cuotas(id uuid primary key, club_id uuid, importe numeric, estado text default \'pendiente\', metodo_pago text, stripe_payment_intent_id text, pagada_en timestamptz, ultimo_fallo text, ultimo_fallo_en timestamptz, actualizado_en timestamptz)');


await db.exec(`create table kombax_payments.payment_attempts(id uuid primary key default gen_random_uuid(),request_id uuid,kind text,actor_user_id uuid,connected_account_id uuid,club_id uuid,cuota_id uuid,amount_minor int,platform_fee_minor int,currency text,status text,metadata jsonb,seller_amount_minor int,buyer_service_fee_minor int,platform_percentage_fee_minor int,stripe_payment_intent_id text,stripe_checkout_session_id text,failure_code text,failure_message text,updated_at timestamptz);
 create table public.recibos_cuota(id uuid primary key default gen_random_uuid(),cuota_id uuid,importe numeric);
 create table fixture_events(id text primary key);
 create function public.app_stripe_terminal_context_internal_r81(uuid,text,uuid,boolean) returns jsonb language sql as $$select jsonb_build_object('stripe_account_id','acct_fixture','connected_account_id','${ACC}','stripe_location_id','tml_fixture','location_id','${L}')$$;
 create function public.app_stripe_event_apply_v266(event jsonb) returns jsonb language plpgsql as $$begin insert into public.fixture_events values(event->>'id') on conflict do nothing;return jsonb_build_object('stubbed_previous_layer',true);end$$;
 insert into public.perfiles values('${A}');insert into kombax_payments.connected_accounts values('${ACC}');insert into kombax_payments.terminal_locations_r81 values('${L}');`);
const from=sql.indexOf('create table if not exists kombax_payments.terminal_sales_r81(');
const to=sql.indexOf('create unique index',from)>0?sql.indexOf('create index',from):sql.indexOf('create index',from);
await db.exec(sql.slice(from,to));
for(const f of ['app_stripe_terminal_sale_prepare_internal_r81','app_stripe_terminal_sale_attach_internal_r81','app_stripe_event_apply_v267'])await db.exec(read(f));
await db.query('insert into public.cuotas(id,club_id,importe) values($1,$4,35),($2,$4,35),($3,$4,35)',[id(1),id(2),id(3),C]);
const prep=async(n,amount,ref,kind='club_fee',channel='tap_to_pay_android')=>(await db.query('select public.app_stripe_terminal_sale_prepare_internal_r81($1,$2,$3,$4,$5,$6,$7,$8,$9) result',[A,'club',C,id(n),amount,'Venta QA',kind,ref,channel])).rows[0].result;
const event=async(key,type,sale,amount)=>db.query('select public.app_stripe_event_apply_v267($1::jsonb)',[JSON.stringify({id:'evt_fixture_'+key,type,account:'acct_fixture',data:{object:{id:'pi_fixture_'+key,amount_received:amount,currency:'eur',metadata:{terminal_sale_id:sale.sale_id}}}})]);
const fee=async n=>(await db.query('select importe,estado from public.cuotas where id=$1',[id(n)])).rows[0];
const count=async()=>Number((await db.query('select count(*) n from kombax_payments.terminal_sales_r81')).rows[0].n);
const status=async sale=>(await db.query('select status from kombax_payments.terminal_sales_r81 where id=$1',[sale.sale_id])).rows[0].status;
const result={model:'PGlite: funciones R81 exactas; contexto Stripe y capa v266 simulados'};
const total=await prep(11,3500,id(1));assert.equal((await prep(11,3500,id(1))).sale_id,total.sale_id);assert.equal(await count(),1);result.sameRequest='PASS: una sola venta con la misma referencia de operación';
await event(1,'payment_intent.succeeded',total,3500);await event(1,'payment_intent.succeeded',total,3500);assert.equal(await count(),1);assert.equal(await status(total),'succeeded');assert.equal((await fee(1)).estado,'pagada');result.full='PASS: 35 de 35 marca pagada; evento repetido no crea otra venta';
const part=await prep(12,1500,id(2));await event(2,'payment_intent.succeeded',part,1500);const observed=(await fee(2)).estado;result.partial={passes:observed==='parcialmente_pagada',observed,expected:'parcialmente_pagada, saldo 20 EUR'};
const declined=await prep(13,3500,id(3));await event(3,'payment_intent.payment_failed',declined,0);assert.equal(await status(declined),'failed');assert.equal((await fee(3)).estado,'pendiente');result.declined='PASS: conserva la cuota pendiente';
const walkIn=await prep(14,3500,null,'generic','web_qr');await event(4,'payment_intent.succeeded',walkIn,3500);assert.equal(await status(walkIn),'succeeded');result.guest='PASS: registra una venta genérica sin alumno; no se acredita recibo nominativo';
result.receipt='El tramo R81 no emitió recibo directamente en la simulación. La capa previa se simuló: no se acredita recibo de extremo a extremo.';
await fs.writeFile(new URL('../informes-tecnicos/KOMBAX_R281_TAP_TO_PAY_SIMULADO.json',import.meta.url),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}finally{await db.close();}
