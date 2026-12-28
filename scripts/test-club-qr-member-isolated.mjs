import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {QR_SCOPE_FIXTURES} from './club-qr-scope-fixtures.mjs';
const db=new PGlite(), e=s=>db.exec(s), q=async(s)=>(await db.query(s)).rows[0].v;
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'), C=id(1),D=id(2),member=id(3),other=id(4),manager=id(5),secretary=id(6),coord=id(7),coach=id(8),stranger=id(9),external=id(10),scope=id(11), token='ab'.repeat(32),otherToken='cd'.repeat(32);
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const as=async(u,role='authenticated')=>e(`reset role;set app.actor='${u}';set role ${role};`);
const scan=(role,club=C,t=token)=>q(`select public.kx_club_card_scan_member_20234('${club}','${t}','${role}') v`);
const invalid={valid:false,state:'unavailable'};
try{
 await e(`create role anon;create role authenticated;create role service_role;
 create schema auth;create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.actor',true),'')::uuid $$;
 create schema kx_club_card_private;create schema kx_collection_private;
 create table public.clubes(id uuid primary key,activo boolean);
 create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean,coordinacion boolean);
 create table public.socios(id uuid primary key,club_id uuid,nombre text,apellidos text,estado text);
 create table public.club_ambito_socios(club_id uuid,ambito_id uuid,socio_id uuid,activo boolean);
 create table public.club_ambitos_trabajo(id uuid,club_id uuid,activo boolean);
 create table public.club_ambito_equipo(ambito_id uuid,club_id uuid,perfil_id uuid,activo boolean,finance_level text);
 create table public.socio_disciplinas(club_id uuid,socio_id uuid,grupo_id uuid,activa boolean);
 create table public.grupos(id uuid,club_id uuid,activo boolean,monitor_principal_id uuid);
 create table public.club_ambito_grupos(ambito_id uuid,club_id uuid,grupo_id uuid,activo boolean);
 create function public.tiene_rol_club(c uuid,r text) returns boolean language sql stable as $$ select exists(select 1 from public.miembros_club where club_id=c and perfil_id=auth.uid() and rol=r and activo) $$;
 create table public.cuotas(id uuid,club_id uuid,socio_id uuid,importe numeric,vencimiento date,estado text,pago_comunicado_en timestamptz);
 create table public.pagos(club_id uuid,cuota_id uuid,importe numeric,estado_validacion text);
 create table public.finance_document_lifecycle_v155(club_id uuid,entity_type text,entity_id uuid,estado text);
 create table kx_collection_private.operations(club_id uuid,member_id uuid,amount_minor integer,due_on date,state text,provider_livemode boolean);
 create table kx_club_card_private.consents(version integer,state text,expires_on date);
 create table kx_club_card_private.cards(id uuid,club_id uuid,socio_id uuid,revision integer,enrollment_id uuid,template_revision integer,consent_version integer,state text,expires_on date,token_digest bytea,fingerprint bytea);
 create table kx_club_card_private.audit(club_id uuid,socio_id uuid,actor uuid,action text,revision integer);
 create table kx_club_card_private.rate_limits(actor uuid,club_id uuid,minute timestamptz,attempts integer,primary key(actor,club_id));
 create function kx_club_card_private.enabled() returns boolean language sql as $$select true$$;
 create function kx_club_card_private.today() returns date language sql as $$select current_date$$;
 create function kx_club_card_private.session_valid() returns boolean language sql as $$select coalesce(current_setting('app.live',true),'true')='true' and auth.uid() is not null$$;
 create function kx_club_card_private.adult_account(u uuid) returns boolean language sql as $$select u is not null$$;
 create function kx_club_card_private.manager(c uuid,u uuid) returns boolean language sql as $$select exists(select 1 from public.miembros_club where club_id=c and perfil_id=u and rol='direccion' and activo)$$;
 create function kx_club_card_private.current_consent(c uuid,s uuid) returns kx_club_card_private.consents language sql as $$select row(1,'approved',current_date+90)::kx_club_card_private.consents$$;
 create function kx_club_card_private.consent_current(c kx_club_card_private.consents) returns boolean language sql as $$select c.state='approved'$$;
 create function kx_club_card_private.snapshot_data(c uuid,s uuid,e uuid,t integer) returns jsonb language sql as $$select '{"fixture":true}'::jsonb$$;
 insert into public.clubes values('${C}',true),('${D}',true);
 insert into public.socios values('${member}','${C}','DEMO','ALUMNO','activo'),('${other}','${D}','OTHER','CLUB','activo');
 insert into public.miembros_club values('${C}','${manager}','direccion',true,false),('${C}','${secretary}','secretaria',true,false),('${C}','${coord}','monitor',true,true),('${C}','${coach}','monitor',true,false),('${D}','${external}','direccion',true,false);
 insert into public.club_ambitos_trabajo values('${scope}','${C}',true);
 insert into public.club_ambito_socios values('${C}','${scope}','${member}',true);
 insert into public.club_ambito_equipo values('${scope}','${C}','${coach}',true,'none');
 insert into kx_club_card_private.cards values('${id(20)}','${C}','${member}',1,null,0,1,'active',current_date+30,sha256(convert_to('${token}','UTF8')),sha256(convert_to(('{"fixture":true}'::jsonb)::text,'UTF8'))),('${id(21)}','${D}','${other}',1,null,0,1,'active',current_date+30,sha256(convert_to('${otherToken}','UTF8')),sha256(convert_to(('{"fixture":true}'::jsonb)::text,'UTF8')));
 insert into public.cuotas values
 ('${id(101)}','${C}','${member}',50,current_date-5,'pendiente',now()),('${id(102)}','${C}','${member}',30,current_date+5,'pendiente',null),
 ('${id(103)}','${C}','${member}',9,current_date,'pendiente',null),('${id(104)}','${C}','${member}',999,current_date-1,'anulada',null),
 ('${id(105)}','${C}','${member}',999,current_date-1,'pendiente',null),('${id(106)}','${D}','${other}',999,current_date-1,'pendiente',null);
 insert into public.finance_document_lifecycle_v155 values('${C}','cuota','${id(105)}','archived');
 insert into public.pagos values('${C}','${id(101)}',20,'validado'),('${C}','${id(101)}',30,'pendiente'),('${D}','${id(101)}',100,'validado');
 insert into kx_collection_private.operations values('${C}','${member}',1000,current_date-2,'reported',null),('${C}','${member}',500,current_date+3,'pending',null),('${C}','${member}',90000,current_date-1,'paid',null),('${C}','${member}',90000,current_date-1,'pending',false),('${D}','${other}',50000,current_date-1,'pending',null);
 grant usage on schema auth to authenticated,anon;
 `);
 const base=fs.readFileSync('supabase/deploy/core_2027_club_card_private_REVIEW.sql','utf8'), adv=fs.readFileSync('supabase/deploy/core_2027_club_card_adversarial_REVIEW.sql','utf8');
 for(const name of ['card_current','rate_allow','record_event']){
  const part=base.match(new RegExp('CREATE FUNCTION kx_club_card_private\\.'+name+'\\([\\s\\S]*?END\\$\\$;|CREATE FUNCTION kx_club_card_private\\.'+name+'\\([\\s\\S]*?\\$\\$;'))?.[0];assert.ok(part,name);
  // extract entire SQL function with exact body bytes (first terminator).
  const start=base.indexOf('CREATE FUNCTION kx_club_card_private.'+name+'(');const end=base.indexOf('$$;',start);await e(base.slice(start,end+3));
 }
 const start=adv.indexOf('CREATE OR REPLACE FUNCTION public.kx_club_card_verify_v1('),end=adv.indexOf('$$;',start);await e(adv.slice(start,end+3));
 for(const f of QR_SCOPE_FIXTURES){const name=f.fn.split('(')[0],ret=name.startsWith('monitor')?'boolean':'text';await e(`create function public.${name}(p_socio_id uuid) returns ${ret} language sql stable security definer set search_path='' as $scope$${f.src}$scope$;`)}
 await e(fs.readFileSync('supabase/deploy/core_2027_club_card_qr_member_20234_REVIEW.sql','utf8'));
 await as(manager);let r=await scan('direccion');eq(r.valid,true);eq(r.member_id,member);eq(r.can_open_record,true);eq(r.finance.overdue_minor,4000);eq(r.finance.pending_minor,4400);eq(r.finance.reported_count,2);eq(r.finance.overdue_count,2);eq(r.finance.pending_count,3);
 eq(Object.keys(r).sort(),['valid','state','club_id','revision','expires_on','member_id','member_name','member_state','can_open_record','finance'].sort());
 eq(await scan('direccion',D,otherToken),invalid);eq(await scan('direccion',C,otherToken),invalid);eq(await scan('direccion',C,'bad'),invalid);
 await as(secretary);r=await scan('secretaria');eq(r.valid,true);eq(r.finance.overdue_minor,4000);eq(await scan('direccion'),invalid);
 await as(coord);eq((await scan('coordinacion')).can_open_record,true);eq(await scan('direccion'),invalid);
 await as(coach);r=await scan('monitor');eq(r.valid,true);eq(r.can_open_record,false);eq(r.finance,null);eq(await scan('secretaria'),invalid);
 await e("reset role;update public.club_ambito_equipo set finance_level='status'");await as(coach);r=await scan('monitor');eq(r.finance.status,'overdue');eq(r.finance.amounts_visible,false);eq(r.finance.overdue_minor,null);eq(r.finance.reported_count,null);
 await e("reset role;update public.club_ambito_equipo set finance_level='portfolio'");await as(coach);r=await scan('monitor');eq(r.finance.overdue_minor,4000);eq(r.can_open_record,false);
 await e('reset role;update public.club_ambito_socios set activo=false');await as(coach);eq(await scan('monitor'),invalid);
 await as(stranger);eq(await scan('direccion'),invalid);await as(external);eq(await scan('direccion'),invalid);
 await as(manager);await e("set app.live='false'");eq(await scan('direccion'),invalid);await e("set app.live='true';reset role;update kx_club_card_private.cards set state='revoked' where club_id='"+C+"'");await as(manager);eq(await scan('direccion'),invalid);
 await e("reset role;update kx_club_card_private.cards set state='active',expires_on=current_date-1 where club_id='"+C+"'");await as(manager);eq(await scan('direccion'),invalid);
 await as(manager,'anon');await assert.rejects(()=>scan('direccion'),/permission denied/);n++;
 await e('reset role');eq(await q("select count(*)::int v from kx_club_card_private.audit where action='qr_member_lookup'"),6);
 console.log('PASS',n,'QR record role, scope, current credential, debts, future, partial validation, demo exclusion and audit checks');
}finally{await db.close()}
