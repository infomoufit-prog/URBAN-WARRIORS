import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openIsolatedPg} from './test-embedded-pg-helper.mjs';
const {db}=await openIsolatedPg({label:'kx-fedcard'});let checks=0;
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [A,B,H,G,X,F,F2,C,C2,M,N,L,L2,LF,LP,GR,D]=Array.from({length:17},(_,i)=>id(i+1));
const same=(a,b)=>{assert.deepEqual(a,b);checks++};
const deny=async p=>{await assert.rejects(p);checks++};
try{
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create schema kx_club_card_private;
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
create function kx_club_card_private.today() returns date language sql stable as $$select current_date$$;
create function kx_club_card_private.adult_account(u uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento<=(current_date-interval '18 years')::date)$$;
create function kx_club_card_private.require_live_write(boolean) returns void language plpgsql as $$begin if auth.uid() is null or current_setting('app.session',true)='off' then raise exception 'NO_SESSION';end if;end$$;
create table public.clubes(id uuid primary key,activo boolean);
create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,estado text,fecha_alta date,fecha_baja date,fecha_nacimiento date,kombax_acceso_estado text);
create function kx_club_card_private.member_valid(c uuid,s uuid) returns boolean language sql stable as $$select exists(select 1 from public.socios where id=s and club_id=c and estado='activo' and kombax_acceso_estado='activo' and fecha_baja is null)$$;
create table kx_club_card_private.guardian_requests(id uuid primary key,club_id uuid,socio_id uuid,guardian_user uuid,state text);
create function kx_club_card_private.guardian_id(c uuid,s uuid,u uuid) returns uuid language sql stable as $$select id from kx_club_card_private.guardian_requests where club_id=c and socio_id=s and guardian_user=u and state='verified'$$;
create function kx_club_card_private.guardian_current(g uuid,c uuid,s uuid,u uuid) returns boolean language sql stable as $$select coalesce(g=kx_club_card_private.guardian_id(c,s,u),false)$$;
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,verificacion_estado text,moderacion_estado text,nombre_publico text,avatar_path text);
create table public.kombax_perfil_gestores(perfil_directo_id uuid,perfil_id uuid,estado text,rol text);
create table public.kombax_federation_team_v200(federation_profile_id uuid,perfil_id uuid,status text,role_code text);
create table public.kombax_federation_role_capabilities_v200(role_code text,capability_key text);
create table public.kombax_federation_club_relationships_v200(federation_profile_id uuid,club_id uuid,status text);
create table public.kombax_federation_licenses_v200(id uuid primary key,federation_profile_id uuid,club_id uuid,holder_profile_id uuid,holder_club_member_id uuid,holder_direct_profile_id uuid,holder_name text,discipline text,category text,license_number text,season text,valid_from date,expires_at date,status text,verification_status text);
insert into public.kombax_account_private_r117 values('${A}',current_date-interval '30 years'),('${B}',current_date-interval '30 years'),('${H}',current_date-interval '24 years'),('${G}',current_date-interval '35 years'),('${X}',current_date-interval '25 years');
insert into public.clubes values('${C}',true),('${C2}',true);
insert into public.perfiles_kombax_directos values('${F}','${A}','federacion','activo','verificado','normal','Federación DEMO','${A}/${F}/logo.png'),('${F2}','${B}','federacion','activo','verificado','normal','Otra federación',null),('${D}','${H}','competidor','activo','verificado','normal','Holder',null);
insert into public.socios values('${M}','${C}','${H}','activo',current_date-60,null,current_date-interval '24 years','activo'),('${N}','${C}',null,'activo',current_date-60,null,current_date-interval '12 years','activo');
insert into public.kombax_federation_club_relationships_v200 values('${F}','${C}','active'),('${F2}','${C2}','active');
insert into kx_club_card_private.guardian_requests values('${GR}','${C}','${N}','${G}','verified');
insert into public.kombax_federation_team_v200 values('${F}','${B}','active','reader');
insert into public.kombax_federation_role_capabilities_v200 values('reader','federation.licenses.read');
insert into public.kombax_federation_licenses_v200 values
('${L}','${F}','${C}','${H}','${M}',null,'Adult fixture','Boxeo','Senior','DEMO-1','2027',current_date-2,current_date+30,'active','verified'),
('${L2}','${F}','${C}',null,'${N}',null,'Child fixture','Boxeo','Junior','DEMO-2','2027',current_date-2,current_date+30,'active','verified'),
('${LF}','${F2}',null,'${X}',null,null,'Other federation','Boxeo','Senior','DEMO-3','2027',current_date-2,current_date+30,'active','verified'),
('${LP}','${F}',null,'${H}',null,'${D}','Direct holder','Boxeo','Senior','DEMO-4','2027',current_date-2,current_date+30,'draft','pending');
`);
await db.exec(await readFile(new URL('../supabase/deploy/core_2027_federation_card_20226_REVIEW.sql',import.meta.url),'utf8'));
const actor=async u=>db.query("select set_config('app.actor',$1,false),set_config('app.session','on',false)",[u||'']);
const call=async(a,l=L,f=F,r=null,p={})=>(await db.query('select public.kx_federation_card_v1($1,$2,$3,$4,$5::jsonb) as v',[a,f,l,r,JSON.stringify(p)])).rows[0].v;
const verify=async t=>(await db.query('select public.kx_federation_card_verify_v1($1) as v',[t])).rows[0].v;
const design={confirmed:true,primary_color:'#aa11bc',secondary_color:'#fffFFF'};
await actor('');await deny(call('get'));same(await verify(id(99)),{valid:false});
await actor(A);same((await call('get')).can_issue,true);await deny(call('issue',L,F,0,{}));await deny(call('issue',LF,F,0,design));await deny(call('issue',LF,F2,0,design));await deny(call('issue',LP,F,0,design));
await actor(B);same((await call('get')).can_issue,false);await deny(call('issue',L,F,0,design));
await actor(X);await deny(call('get'));await deny(call('issue',L,F,0,design));
await actor(H);same((await call('mine',null,null)).items.length,2);same((await call('mine',null,null,null,{club_id:C,member_id:M})).items.length,1);await deny(call('issue',L,F,0,design));
await actor(A);const issued=await call('issue',L,F,0,design);same(issued.state,'active');same(issued.revision,1);same(issued.primary_color,'#aa11bc');same(issued.secondary_color,'#ffffff');same(issued.logo_path,A+'/'+F+'/logo.png');same(await verify(issued.token),{valid:true});
await deny(call('issue',L,F,0,design));await deny(call('issue',L,F,1,design));
await actor(H);same((await call('get')).token,issued.token);await deny(call('revoke',L,F,1,{confirmed:true}));await actor(G);await deny(call('get'));await actor(X);await deny(call('get'));
await actor(A);const edited=await call('design',L,F,1,{...design,primary_color:'#000000'});same(edited.token,issued.token);same(edited.revision,2);same(edited.primary_color,'#000000');await deny(call('design',L,F,1,design));
await db.exec(`update public.kombax_federation_licenses_v200 set status='suspended' where id='${L}'`);same(await verify(issued.token),{valid:false});same((await call('get')).state,'source_changed');await deny(call('renew',L,F,3,design));
await db.exec(`update public.kombax_federation_licenses_v200 set status='active' where id='${L}'`);same(await verify(issued.token),{valid:false});const renewed=await call('renew',L,F,3,design);same(renewed.state,'active');assert.notEqual(renewed.token,issued.token);checks++;same(await verify(renewed.token),{valid:true});
await db.exec(`update public.kombax_federation_club_relationships_v200 set status='paused' where federation_profile_id='${F}'`);same(await verify(renewed.token),{valid:false});await db.exec(`update public.kombax_federation_club_relationships_v200 set status='active' where federation_profile_id='${F}'`);same(await verify(renewed.token),{valid:false});const again=await call('renew',L,F,5,design);same(await verify(again.token),{valid:true});
const revoked=await call('revoke',L,F,6,{confirmed:true});same(revoked.state,'revoked');same(revoked.token,null);same(await verify(again.token),{valid:false});await deny(call('renew',L,F,7,design));
same((await call('get',L2)).guardian_required,true);await deny(call('issue',L2,F,0,design));await actor(G);same((await call('mine',null,null,null,{club_id:C,member_id:N})).items.length,1);
await deny(call('guardian_allow',L2,F,0,{confirmed:true}));same((await call('guardian_allow',L2,F,0,{confirmed:true,policy:'federation-private-card-20226-v1'})).guardian_required,false);
await actor(A);const child=await call('issue',L2,F,0,design);same(await verify(child.token),{valid:true});await actor(G);same((await call('get',L2)).token,child.token);await actor(A);await db.exec(`update public.kombax_federation_licenses_v200 set expires_at=current_date+60 where id='${L2}'`);same(await verify(child.token),{valid:false});same((await call('get',L2)).can_renew,true);const childRenewed=await call('renew',L2,F,2,design);same(await verify(childRenewed.token),{valid:true});
await db.exec(`update kx_club_card_private.guardian_requests set state='revoked' where id='${GR}'`);same(await verify(childRenewed.token),{valid:false});await actor(G);const old=(await call('get',L2));same(old.holder_name,null);same(old.token,null);same(old.can_guardian_withdraw,true);same((await call('mine',null,null)).items[0].holder_name,null);same((await call('guardian_withdraw',L2,F,4,{confirmed:true})).can_guardian_withdraw,false);await deny(call('get',L2));await deny(call('guardian_allow',L2,F,4,{confirmed:true,policy:'federation-private-card-20226-v1'}));
await actor(A);await db.exec("select set_config('app.session','off',false)");await deny(call('get'));await actor(A);
same((await db.query("select has_schema_privilege('authenticated','kx_fed_card_private','usage') as v")).rows[0].v,false);
same((await db.query("select has_function_privilege('anon','public.kx_federation_card_v1(text,uuid,uuid,integer,jsonb)','execute') as v")).rows[0].v,false);
same((await db.query("select has_function_privilege('service_role','public.kx_federation_card_v1(text,uuid,uuid,integer,jsonb)','execute') as v")).rows[0].v,false);
await db.exec('set role anon');same(await verify(child.token),{valid:false});await deny(call('get'));await deny(db.query('select * from kx_fed_card_private.cards'));await db.exec('reset role');
same((await db.query("select count(*)::int as v from kx_fed_card_private.audit where action='issue'")).rows[0].v,2);
console.log('PASS '+checks+' federation credential SQL checks: issue, design, renewal, QR, guardian, cross-tenant, RLS');
}finally{await db.close();}
