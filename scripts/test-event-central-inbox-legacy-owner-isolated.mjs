import {PGlite} from '@electric-sql/pglite';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
try{
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema kx_event_lifecycle_private;create schema kx_event_chat_r315;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz,email_confirmed_at timestamptz,email text default 'qa@example.invalid');
create table public.kombax_account_private_r117(perfil_id uuid,fecha_nacimiento date);
create table public.clubes(id uuid primary key,activo boolean);
create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text,coordinacion boolean);
create table public.perfiles_kombax_directos(id uuid,perfil_id uuid,tipo text,estado text,verificacion_estado text,workflow_estado text);
create table public.kombax_eventos_publicos(id uuid primary key,nombre text,estado text,creado_por uuid,creador_tipo text,creador_club_id uuid,creador_perfil_directo_id uuid);
create table fixture_registration(event_id uuid,actor uuid,registration_id uuid,registration_version text);
create function kx_event_chat_r315.registration(e uuid,a uuid) returns table(registration_id uuid,registration_version text) language sql stable as $$select r.registration_id,r.registration_version from public.fixture_registration r where r.event_id=e and r.actor=a$$;
create function kx_event_lifecycle_private.principal(e uuid,t text,s uuid) returns boolean language sql stable as $$select auth.uid() in ('${id(10)}'::uuid,'${id(12)}'::uuid,'${id(13)}'::uuid,'${id(14)}'::uuid) and s in ('${id(20)}'::uuid,'${id(21)}'::uuid)$$;
insert into auth.users(id,deleted_at,is_anonymous,banned_until,email_confirmed_at) values('${id(10)}',null,false,null,now()),('${id(11)}',null,false,null,now()),('${id(12)}',null,false,null,now()),('${id(13)}',null,false,null,null),('${id(14)}',null,false,null,now());
insert into public.kombax_account_private_r117 values('${id(10)}','1990-01-01'),('${id(11)}','1990-01-01'),('${id(12)}','1990-01-01'),('${id(13)}','1990-01-01'),('${id(14)}',current_date-interval '15 years');
insert into public.clubes values('${id(20)}',true);
insert into public.miembros_club values('${id(20)}','${id(10)}',true,'direccion',false),('${id(20)}','${id(11)}',true,'direccion',false),('${id(20)}','${id(13)}',true,'direccion',false),('${id(20)}','${id(14)}',true,'direccion',false);
insert into public.perfiles_kombax_directos values('${id(21)}','${id(12)}','federacion','activo','verificado','verified');
insert into public.kombax_eventos_publicos values
('${id(1)}','OPEN','publicado','${id(10)}','club','${id(20)}',null),
('${id(2)}','DENIED','publicado','${id(10)}','club','${id(20)}',null),
('${id(3)}','DRAFT','borrador','${id(10)}','club','${id(20)}',null),
('${id(4)}','FED','publicado','${id(12)}','perfil_directo',null,'${id(21)}'),
('${id(5)}','UNCONFIRMED','publicado','${id(13)}','club','${id(20)}',null),
('${id(6)}','MINOR','publicado','${id(14)}','club','${id(20)}',null),
('${id(7)}','LEGACY','publicado','${id(10)}','club','${id(20)}',null);
insert into fixture_registration values('${id(1)}','${id(12)}','${id(30)}','v1');
`);
const canonical=readFileSync(new URL('../supabase/deploy/r323_event_coordination_PRODUCTION_REVIEW.sql',import.meta.url),'utf8');
// Actual R323 private room tables and gateway, not a simulator. Registration
// and principal are synthetic fixtures; invitations are seeded only to test ACL.
await db.exec(canonical.slice(canonical.indexOf('create schema kx_event_work_r321;'),canonical.indexOf('create schema kx_event_invite_r322;')));
await db.exec('create schema kx_event_invite_r322;'+canonical.slice(canonical.indexOf('create function kx_event_invite_r322.verified_mail'),canonical.indexOf('-- Candidates already linked')));
await db.exec(canonical.slice(canonical.indexOf('create function public.app_kx_event_workspace_index_r323'),canonical.indexOf('revoke execute on function public.app_kx_event_work_r321')+'revoke execute on function public.app_kx_event_work_r321(uuid,uuid,text,jsonb) from authenticated;'.length));
await db.exec(`insert into kx_event_work_r321.enabled_events values('${id(2)}',false),('${id(7)}',true)`);
await db.exec(readFileSync(new URL('../supabase/deploy/core_2027_event_workspace_self_activation_20233_REVIEW.sql',import.meta.url),'utf8'));
const as=async n=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id(n)]);await db.exec('set role authenticated')};
const call=async(e,action='status',t='club',s=20)=>(await db.query('select public.app_kx_event_workspace_activation_20233($1,$2,$3,$4) r',[id(e),t,id(s),action])).rows[0].r;
const admin=()=>db.exec('reset role');
await as(10);assert.deepEqual(await call(1),{status:'unavailable',can_activate:false});await assert.rejects(call(1,'activate'),/DISABLED/);
await admin();assert.equal((await db.query('select count(*)::int n from kx_event_work_r321.self_activated_events')).rows[0].n,0);
await db.exec('update kx_event_work_r321.self_activation_config set enabled=true');await as(10);
assert.deepEqual(await call(1),{status:'ready',can_activate:true});assert.deepEqual(await call(2),{status:'disabled',can_activate:false});await assert.rejects(call(2,'activate'),/DISABLED/);assert.equal((await call(3)).can_activate,false);await assert.rejects(call(3,'activate'),/DENIED/);
assert.equal((await call(1,'activate')).status,'active');assert.equal((await call(1,'activate')).status,'active');assert.equal((await call(1)).status,'active');
await assert.rejects(call(1,'activate','club',21),/DENIED/);
await as(11);assert.deepEqual(await call(1),{status:'unavailable',can_activate:false});await assert.rejects(call(1,'activate'),/DENIED/);
await as(13);await assert.rejects(call(5,'activate'),/DENIED/);await as(14);await assert.rejects(call(6,'activate'),/DENIED/);
await as(12);assert.equal((await call(4,'activate','perfil_directo',21)).status,'active');
// Exercise the real private room gateway and membership isolation.
const work=async(e,room,op,p={})=>(await db.query('select public.app_kx_event_workspace_r323($1,$2,$3,$4) r',[id(e),room,op,JSON.stringify(p)])).rows[0].r;
const index=async()=>(await db.query('select public.app_kx_event_workspace_index_r323(60) r')).rows[0].r;
await as(10);const team=(await work(1,null,'create',{kind:'team',title:'Equipo demo'})).id,comp=(await work(1,null,'create',{kind:'competitors',title:'Competidores demo'})).id,org=(await work(1,null,'create',{kind:'organization',title:'Organización demo'})).id;
assert.deepEqual((await work(1,null,'rooms')).rooms.map(x=>x.kind).sort(),['competitors','organization','team']);
await work(1,team,'send',{requestId:id(40),body:'Solo equipo fixture'});await work(1,comp,'send',{requestId:id(41),body:'Solo competidor fixture'});assert.equal((await work(1,team,'history')).length,1);
await as(11);assert.deepEqual((await work(1,null,'rooms')).rooms,[]);assert.ok(!(await index()).some(x=>x.event_id===id(1)));await assert.rejects(work(1,team,'history'),/UNAVAILABLE/);await assert.rejects(work(1,team,'accept',{notice:'event-work-v1'}),/UNAVAILABLE/);
await admin();await db.query('insert into kx_event_work_r321.members(room_id,actor,active,accepted) values($1,$2,true,false)',[team,id(11)]);await db.query('insert into kx_event_work_r321.members(room_id,actor,active,accepted,registration_id,registration_version) values($1,$2,true,false,$3,$4)',[comp,id(12),id(30),'v1']);
await as(11);assert.ok((await index()).some(x=>x.event_id===id(1)));const pendingRooms=(await work(1,null,'rooms')).rooms;assert.deepEqual(pendingRooms.map(x=>x.id),[team]);assert.equal(pendingRooms[0].accepted,false);await assert.rejects(work(1,team,'history'),/UNAVAILABLE/);await assert.rejects(work(1,team,'accept',{notice:'wrong'}),/UNAVAILABLE/);await work(1,team,'accept',{notice:'event-work-v1'});assert.equal((await work(1,team,'history'))[0].body,'Solo equipo fixture');await assert.rejects(work(1,comp,'history'),/UNAVAILABLE/);await assert.rejects(work(4,team,'history'),/UNAVAILABLE/);
await as(12);assert.deepEqual((await work(1,null,'rooms')).rooms.map(x=>x.id),[comp]);await work(1,comp,'accept',{notice:'event-work-v1'});assert.equal((await work(1,comp,'history'))[0].body,'Solo competidor fixture');await assert.rejects(work(1,team,'history'),/UNAVAILABLE/);
await admin();await db.exec('delete from fixture_registration');await as(12);await assert.rejects(work(1,comp,'history'),/UNAVAILABLE/);await admin();

await as(10);const legacyGroup=(await work(7,null,'create',{kind:'team',title:'Legacy fixture'})).id;await work(7,legacyGroup,'send',{requestId:id(42),body:'Legacy authorized member history'});
await admin();await db.query('insert into kx_event_work_r321.members(room_id,actor,active,accepted) values($1,$2,true,true)',[legacyGroup,id(11)]);
await as(11);await work(7,legacyGroup,'send',{requestId:id(43),body:'Valid member history'});await admin();
const owner=async(e,a)=>(await db.query('select kx_event_work_r321.event_owner($1,$2) ok',[id(e),id(a)])).rows[0].ok;
assert.equal(await owner(1,10),true);assert.equal(await owner(4,12),true);await db.exec(`update public.miembros_club set activo=false where perfil_id='${id(10)}';update public.perfiles_kombax_directos set estado='inactivo';`);assert.equal(await owner(1,10),false);assert.equal(await owner(4,12),false);assert.equal(await owner(7,10),true,'preserve prior legacy gated event');
assert.equal((await db.query('select count(*)::int n from kx_event_work_r321.self_activated_events')).rows[0].n,2);
assert.equal((await db.query('select enabled from kx_event_work_r321.enabled_events where event_id=$1',[id(2)])).rows[0].enabled,false);
assert.deepEqual((await db.query("select has_function_privilege('anon','public.app_kx_event_workspace_activation_20233(uuid,text,uuid,text)','execute') a, has_function_privilege('authenticated','public.app_kx_event_workspace_activation_20233(uuid,text,uuid,text)','execute') b,has_table_privilege('authenticated','kx_event_work_r321.self_activated_events','select') c,has_function_privilege('service_role','public.app_kx_event_workspace_activation_20233(uuid,text,uuid,text)','execute') d,has_table_privilege('authenticated','kx_event_work_r321.self_activation_config','update') e")).rows[0],{a:false,b:true,c:false,d:false,e:false});
assert.equal((await db.query("select count(*)::int n from pg_class c join pg_namespace nsp on nsp.oid=c.relnamespace where nsp.nspname='kx_event_work_r321' and c.relname in ('self_activation_config','self_activated_events','rooms','members','posts','enabled_events') and c.relrowsecurity")).rows[0].n,6);
// Apply the actual reviewed replacement after proving prior legacy behavior.
await admin();await db.exec(`CREATE SCHEMA kx_event_information_private;
CREATE TABLE kx_event_information_private.rooms(event_id uuid);
CREATE FUNCTION kx_event_information_private.adult(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT kx_event_work_r321.adult($1) $$;`);
await db.exec(`CREATE SCHEMA kombax_commercial;
CREATE TABLE public.kombax_solicitudes_alta(club_id uuid,tipo text,estado text);
CREATE TABLE public.kombax_entitlements(sujeto_tipo text,sujeto_id uuid,capacidad_clave text,activa boolean,inicia_en timestamptz,termina_en timestamptz);
CREATE TABLE public.fixture_event_plan(subject uuid,plan text,punctual uuid);
CREATE FUNCTION kombax_commercial.active_plan_r64(text,uuid) RETURNS text LANGUAGE sql STABLE AS $$SELECT plan FROM public.fixture_event_plan WHERE subject=$2$$;
CREATE FUNCTION kombax_commercial.unconsumed_event_publication_entitlement_r64(text,uuid) RETURNS uuid LANGUAGE sql STABLE AS $$SELECT punctual FROM public.fixture_event_plan WHERE subject=$2$$;`);
await db.query("insert into public.kombax_entitlements values('club',$1,'events.public.organize',true,now(),null)",[id(20)]);
// Real R322 invitation issue/claim gateway; directory search isn't invoked.
await db.exec(canonical.slice(canonical.indexOf('create table kx_event_invite_r322.links'),canonical.indexOf('create function kx_event_invite_r322.verified_mail')));
await db.exec(canonical.slice(canonical.indexOf('create function kx_event_invite_r322.dispatch'),canonical.indexOf('-- supabase/deploy/r322_event_private_media_bucket_STAGED.sql')));
const invite=async(op,p={})=>(await db.query('select public.app_kx_event_invite_r322($1,$2,$3,$4) r',[id(7),legacyGroup,op,JSON.stringify(p)])).rows[0].r;
const media=async(a)=>(await db.query("select public.app_kx_event_media_r321($1,$2,$3,'mayUpload',null,null,null,null) r",[id(7),legacyGroup,id(a)])).rows[0].r;
const hardening=readFileSync(new URL('../supabase/deploy/core_2027_event_inbox_subject_20234_REVIEW.sql',import.meta.url),'utf8');
// Production preflight pins immutable live source hashes; fixture mocks principal
// and lack the information RPC. Only omit preflight, execute actual hardening.
assert.match(hardening,/EVENT_INBOX_CONTRACT_CHANGED/);
await db.exec(hardening.replace(/DO \$\$ BEGIN[\s\S]*?END \$\$;/,''));
await as(10);assert.equal((await work(7,null,'rooms')).manager,false);await assert.rejects(work(7,null,'create',{kind:'team',title:'Denied'}),/UNAVAILABLE/);await assert.rejects(work(7,legacyGroup,'archive'),/UNAVAILABLE/);
await as(11);assert.ok((await work(7,legacyGroup,'history')).some(x=>x.body==='Valid member history'));
await admin();assert.equal((await db.query('select count(*)::int n from kx_event_work_r321.posts where room_id=$1',[legacyGroup])).rows[0].n,2);await db.exec("update public.miembros_club set activo=true where perfil_id='"+id(10)+"'");
await as(10);assert.equal((await work(7,null,'rooms')).manager,true);
const validLink=await invite('createLink',{email:'qa@example.invalid'}), staleLink=await invite('createLink',{email:'qa@example.invalid'});
await as(11);assert.equal((await invite('claimLink',{token:validLink.token,notice:'event-work-v1'})).room_id,legacyGroup);
await admin();await db.exec('set role service_role');assert.equal(await media(10),true);assert.equal(await media(11),true);
await admin();await db.exec("update public.kombax_entitlements set activa=false");
await as(11);await assert.rejects(invite('claimLink',{token:staleLink.token,notice:'event-work-v1'}),/UNAVAILABLE/);
await admin();await db.exec('set role service_role');assert.equal(await media(10),false);assert.equal(await media(11),true);
// Match canonical club alternatives: active plan, punctual entitlement or verified signup.
await admin();await db.query("insert into public.fixture_event_plan values($1,'premium',null)",[id(20)]);
await db.exec('set role service_role');assert.equal(await media(10),true);
await admin();await db.query('update public.fixture_event_plan set plan=null,punctual=$1',[id(50)]);await db.exec('set role service_role');assert.equal(await media(10),true);
await admin();await db.exec('delete from public.fixture_event_plan');await db.query("insert into public.kombax_solicitudes_alta values($1,'club','verified')",[id(20)]);await db.exec('set role service_role');assert.equal(await media(10),true);
await admin();await db.exec('delete from public.kombax_solicitudes_alta');await db.exec('set role service_role');assert.equal(await media(10),false);
await admin();await db.exec(`CREATE OR REPLACE FUNCTION kx_event_lifecycle_private.principal(e uuid,t text,s uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;`);
await as(10);assert.equal((await work(7,null,'rooms')).manager,false);await assert.rejects(work(7,null,'create',{kind:'team',title:'Disabled capability'}),/UNAVAILABLE/);
await as(11);assert.ok((await work(7,legacyGroup,'history')).some(x=>x.body==='Valid member history'));
await db.exec('set role anon');await assert.rejects(call(1,'activate'),/permission denied/);await assert.rejects(invite('claimLink',{token:staleLink.token,notice:'event-work-v1'}),/permission denied/);await assert.rejects(media(10),/permission denied/);
console.log('PASS isolated PostgreSQL: default off, explicit activation, owner denied preserved, draft/foreign/unverified/minor blocked, federation exact, idempotence, revocation, room opt-in, competitor vs team, cross-event isolation, entitlement/plan/punctual/verified signup gates, stale issuer link denied, trusted media actor denied, no anon access');
}finally{await db.close();}
