import {PGlite} from '@electric-sql/pglite';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
try{
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema kx_event_lifecycle_private;create schema kx_event_work_r321;create schema kx_public_explorer_r316;
create table kx_public_explorer_r316.modes(kind text primary key,enabled boolean not null);insert into kx_public_explorer_r316.modes values ('events',true),('social',true);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz,email_confirmed_at timestamptz);
create table public.kombax_account_private_r117(perfil_id uuid,fecha_nacimiento date);
create table public.kombax_eventos_publicos(id uuid primary key,nombre text,estado text,visibilidad text,publicado_en timestamptz,mode text,fecha_inicio timestamptz);
create function public.app_kombax_event_visibility_mode_v236(uuid) returns text language sql stable as $$select mode from public.kombax_eventos_publicos where id=$1$$;
create function kx_event_lifecycle_private.principal(uuid,text,uuid) returns boolean language sql stable as $$select auth.uid()='${id(10)}'::uuid and $1='${id(1)}'::uuid and $2='club' and $3='${id(20)}'::uuid$$;
create function kx_event_work_r321.event_owner(uuid,uuid) returns boolean language sql stable as $$select $1='${id(1)}'::uuid and $2='${id(10)}'::uuid$$;
insert into auth.users values('${id(10)}',null,false,null,now()),('${id(11)}',null,false,null,now()),('${id(12)}',null,false,null,now()),('${id(13)}',null,false,null,now()),('${id(14)}',null,true,null,now()),('${id(15)}',null,false,now()+interval '1 day',now()),('${id(16)}',null,false,null,null);
insert into public.kombax_account_private_r117 values('${id(10)}','1990-01-01'),('${id(11)}','1990-01-01'),('${id(12)}','1990-01-01'),('${id(13)}',current_date-interval '15 years'),('${id(14)}','1990-01-01'),('${id(15)}','1990-01-01'),('${id(16)}','1990-01-01');
insert into public.kombax_eventos_publicos values('${id(1)}','OPEN','publicado','publico',now(),'public',now()),('${id(2)}','PRIVATE','publicado','publico',now(),'club',now()),('${id(3)}','OTHER','publicado','publico',now(),'public',now());
`);
await db.exec(readFileSync(new URL('../supabase/deploy/core_2027_event_information_groups_REVIEW.sql',import.meta.url),'utf8'));
await db.exec(`ALTER TABLE public.kombax_eventos_publicos ADD COLUMN creado_por uuid, ADD COLUMN creador_tipo text, ADD COLUMN creador_club_id uuid, ADD COLUMN creador_perfil_directo_id uuid;
UPDATE public.kombax_eventos_publicos SET creado_por='${id(10)}',creador_tipo='club',creador_club_id='${id(20)}' WHERE id='${id(1)}';
CREATE TABLE kx_event_work_r321.self_activated_events(event_id uuid,creator uuid,subject_type text,subject_id uuid);
CREATE FUNCTION kx_event_work_r321.adult(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT kx_event_information_private.adult($1)$$;
CREATE FUNCTION kx_event_work_r321.event_open(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT $1='${id(1)}'::uuid$$;
CREATE FUNCTION kx_event_work_r321.eligible_creator_20233(uuid,uuid,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT $1='${id(1)}'::uuid AND $2='${id(10)}'::uuid AND $3='club' AND $4='${id(20)}'::uuid$$;`);
await db.exec(`CREATE SCHEMA kombax_commercial;
CREATE TABLE public.kombax_solicitudes_alta(club_id uuid,tipo text,estado text);
CREATE TABLE public.kombax_entitlements(sujeto_tipo text,sujeto_id uuid,capacidad_clave text,activa boolean,inicia_en timestamptz,termina_en timestamptz);
CREATE TABLE public.fixture_event_plan(subject uuid,plan text,punctual uuid);
CREATE FUNCTION kombax_commercial.active_plan_r64(text,uuid) RETURNS text LANGUAGE sql STABLE AS $$SELECT plan FROM public.fixture_event_plan WHERE subject=$2$$;
CREATE FUNCTION kombax_commercial.unconsumed_event_publication_entitlement_r64(text,uuid) RETURNS uuid LANGUAGE sql STABLE AS $$SELECT punctual FROM public.fixture_event_plan WHERE subject=$2$$;`);
const migration=readFileSync(new URL('../supabase/deploy/core_2027_event_inbox_subject_20234_REVIEW.sql',import.meta.url),'utf8');
// Fixture substitutes the audited production dependencies; the immutable preflight
// checks exact source hashes in production. Only the preflight is omitted here.
assert.match(migration,/EVENT_INBOX_CONTRACT_CHANGED/);
await db.exec(migration.replace(/DO \$\$ BEGIN[\s\S]*?END \$\$;/,''));
const subjectIndex=async(subject=id(20))=>(await db.query("select * from public.app_kx_event_inbox_subject_20234('club',$1)",[subject])).rows;
const as=async n=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id(n)]);await db.exec('set role authenticated')};
const call=async(action,p={},event=1)=>(await db.query('select public.app_kx_event_information_v1($1,$2,$3) d',[id(event),action,p])).rows[0].d;
const index=async()=>(await db.query('select * from public.app_kx_event_information_index_v1()')).rows;
const scope={subject_type:'club',subject_id:id(20)};
await as(11);assert.deepEqual(await call('status'),{available:false,joined:false,manager:false,enabled:false});await assert.rejects(call('enable',scope),/MANAGE_REQUIRED/);await assert.rejects(call('join',{consent:'event-info-v1'}),/UNAVAILABLE/);
await as(10);await assert.rejects(call('enable',{...scope,subject_id:id(21)}),/MANAGE_REQUIRED/);await assert.rejects(call('enable',scope,2),/MANAGE_REQUIRED/);assert.equal((await call('enable',scope)).ok,true);assert.deepEqual(await subjectIndex(),[{event_id:id(1),title:'OPEN',work:true,information:true}]);assert.equal((await subjectIndex(id(21))).length,0);assert.equal((await call('status',scope)).manager,true);
await as(11);assert.equal((await subjectIndex()).length,0);assert.equal((await call('status',{},2)).available,false);await assert.rejects(call('join'),/CONSENT_REQUIRED/);await assert.rejects(call('history'),/JOIN_REQUIRED/);assert.equal((await call('join',{consent:'event-info-v1'})).ok,true);assert.equal((await index()).length,1);
const msg={body:'Question',request_id:id(100)};const first=await call('send',msg);assert.equal((await call('send',msg)).id,first.id);await assert.rejects(call('send',{...msg,body:'Changed'}),/REQUEST_REUSED/);await assert.rejects(call('send',{body:'Spam',request_id:id(101)}),/RATE_LIMIT/);
let history=await call('history');assert.equal(history.length,1);assert.equal(history[0].mine,true);assert.equal(history[0].organizer,false);assert.ok(!('actor' in history[0]));await assert.rejects(call('hide',{...scope,message_id:first.id}),/MANAGE_REQUIRED/);
await as(12);await assert.rejects(call('history'),/JOIN_REQUIRED/);assert.equal((await index()).length,0);await call('join',{consent:'event-info-v1'});assert.equal((await call('history'))[0].mine,false);await assert.rejects(call('history',{},3),/UNAVAILABLE/);
await as(10);await call('join',{consent:'event-info-v1'});const reply=await call('send',{...scope,body:'Response',request_id:id(102)});assert.equal((await call('history')).find(x=>x.id===reply.id).organizer,true);await call('hide',{...scope,message_id:first.id});assert.equal((await call('history')).length,1);await call('close',scope);await assert.rejects(call('history'),/UNAVAILABLE/);
await as(12);assert.equal((await index()).length,0);assert.equal((await call('leave')).ok,true);await as(10);await call('enable',scope);await as(12);assert.equal((await call('status')).joined,false);await assert.rejects(call('history'),/JOIN_REQUIRED/);
for(const n of [13,14,15,16]){await as(n);await assert.rejects(call('join',{consent:'event-info-v1'}),/REQUIRED|UNAVAILABLE/);assert.equal((await index()).length,0);}
await as(11);await db.exec('reset role');await db.exec("update kx_public_explorer_r316.modes set enabled=false where kind='events'");await as(11);assert.equal((await call('status')).available,false);assert.equal((await index()).length,0);await assert.rejects(call('history'),/UNAVAILABLE/);await assert.rejects(call('join',{consent:'event-info-v1'}),/UNAVAILABLE/);
await db.exec('reset role');await db.exec("update kx_public_explorer_r316.modes set enabled=true where kind='events'; update public.kombax_eventos_publicos set fecha_inicio=null where id='"+id(1)+"'");await as(11);assert.equal((await call('status')).available,false);assert.equal((await index()).length,0);await assert.rejects(call('history'),/UNAVAILABLE/);await assert.rejects(call('send',{body:'Blocked',request_id:id(105)}),/UNAVAILABLE/);
await db.exec('reset role');await db.exec("update public.kombax_eventos_publicos set fecha_inicio=now() where id='"+id(1)+"'; update auth.users set email_confirmed_at=null where id='"+id(11)+"'");await as(11);assert.equal((await index()).length,0);await assert.rejects(call('history'),/ADULT_REQUIRED/);assert.equal((await call('leave')).ok,true);
await db.exec('reset role');await db.exec("update auth.users set email_confirmed_at=now() where id='"+id(11)+"'");await as(11);await call('join',{consent:'event-info-v1'});assert.equal((await index()).length,1);
await as(11);await db.exec('reset role');await db.exec("update public.kombax_eventos_publicos set estado='cancelado' where id='"+id(1)+"'");await as(11);assert.equal((await index()).length,0);await assert.rejects(call('history'),/UNAVAILABLE/);
await db.exec('set role anon');await assert.rejects(subjectIndex(),/permission denied/);await assert.rejects(call('status'),/permission denied/);await assert.rejects(index(),/permission denied/);await db.exec('set role service_role');await assert.rejects(index(),/permission denied/);await db.exec('set role authenticated');await assert.rejects(db.query('select * from kx_event_information_private.messages'),/permission denied/);
console.log('PASS information room exact event+organizer, opt-in, adult active auth, shared message history, replay and rate, hide/close/leave, cancellation, private scope, mode OFF, no date, unconfirmed email, withdrawal, RLS/no direct DML, anonymous/service denial');
}finally{await db.close()}
