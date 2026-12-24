import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.KX_PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1), other=id(2),club=id(3),otherClub=id(4),direct=id(5),otherDirect=id(6),event=id(7),social=id(8);
const source=readFileSync('supabase/deploy/core_2027_event_exact_actor_REVIEW.sql','utf8');
const helper=source.slice(source.indexOf('create or replace function kx_event_lifecycle_private.assert_save_actor'),source.indexOf('CREATE OR REPLACE FUNCTION public.app_kombax_eventos_mutate_v160'));
await db.exec(`create role anon;create role authenticated;create schema auth;create schema kx_event_lifecycle_private;
create table auth.users(id uuid,deleted_at timestamptz,is_anonymous bool,banned_until timestamptz);
insert into auth.users(id,is_anonymous) values('${actor}',false),('${other}',false);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create table kx_event_lifecycle_private.actions(event_id uuid,operation text);
create table public.kombax_eventos_publicos(id uuid,creador_tipo text,creador_club_id uuid,creador_perfil_directo_id uuid,estado text);
create table public.kombax_evento_entidades(evento_id uuid,estado text,puede_gestionar bool,social_profile_id uuid);
create function public.app_kombax_eventos_sujeto_puede_organizar_v160(text,uuid) returns bool language sql stable as $$select auth.uid()='${actor}' and (($1='club' and $2 in ('${club}','${otherClub}')) or ($1='perfil_directo' and $2 in ('${direct}','${otherDirect}')))$$;
create function public.app_kombax_eventos_social_subject_v160(uuid) returns table(sujeto_tipo text,sujeto_id uuid) language sql as $$select 'perfil_directo','${direct}'::uuid where $1='${social}'$$;
create function public.app_kombax_eventos_puede_actuar_social_v160(uuid) returns bool language sql as $$select auth.uid()='${actor}' and $1='${social}'$$;
insert into public.kombax_eventos_publicos values('${event}','club','${club}',null,'borrador');
select set_config('app.actor','${actor}',false);`);
await db.exec(helper);
const guard=(e,t,s)=>db.query('select kx_event_lifecycle_private.assert_save_actor($1,$2,$3)',[e,t,s]);
await guard(null,'club',club);await guard(null,'perfil_directo',direct);await guard(event,'club',club);
await assert.rejects(guard(event,'club',otherClub),/EVENT_WORKSPACE_SUBJECT_MISMATCH/);
await assert.rejects(guard(event,'perfil_directo',otherDirect),/EVENT_WORKSPACE_SUBJECT_MISMATCH/);
await db.exec(`insert into public.kombax_evento_entidades values('${event}','pendiente',true,'${social}')`);
await assert.rejects(guard(event,'perfil_directo',direct),/EVENT_WORKSPACE_SUBJECT_MISMATCH/);
await db.exec("update public.kombax_evento_entidades set estado='aceptada'");
await guard(event,'perfil_directo',direct);
await db.exec("update public.kombax_evento_entidades set puede_gestionar=false");
await assert.rejects(guard(event,'perfil_directo',direct),/EVENT_WORKSPACE_SUBJECT_MISMATCH/);
await db.exec(`select set_config('app.actor','${other}',false)`);
await assert.rejects(guard(event,'club',club),/ENTITLEMENT_REQUIRED/);
await db.exec(`select set_config('app.actor','${actor}',false); update auth.users set banned_until=now()+interval '1 day' where id='${actor}'`);
await assert.rejects(guard(null,'club',club),/EVENT_AUTH_INACTIVE/);
await db.exec(`update auth.users set banned_until=null; insert into kx_event_lifecycle_private.actions values('${event}','retire')`);
await assert.rejects(guard(event,'club',club),/EVENTS_MANAGE_DENIED/);
assert.equal((await db.query("select has_function_privilege('authenticated','kx_event_lifecycle_private.assert_save_actor(uuid,text,uuid)','execute') as permitted")).rows[0].permitted,false);
assert.match(source,/MUTATION_REQUEST_ID_REUSED.*end if;\s*perform kx_event_lifecycle_private.assert_save_actor\(v_event_id/s);
// The exact new listing definitions must also preserve the public boundary.
await db.exec(`create schema kx_public_explorer_r316;create table kx_public_explorer_r316.modes(kind text,enabled bool);insert into kx_public_explorer_r316.modes values('events',true);
alter table public.kombax_eventos_publicos add column nombre text,add column tipo text,add column municipio text,add column fecha_inicio timestamptz,add column fecha_fin timestamptz,add column publicado_en timestamptz,add column resumen text,add column visibilidad text,add column mode text;
create function public.app_kombax_event_visibility_mode_v236(uuid) returns text language sql stable as $$select mode from public.kombax_eventos_publicos where id=$1$$;
create function public.app_kombax_event_center_list_r69(integer) returns jsonb language sql stable as $$select coalesce(jsonb_agg(jsonb_build_object('id',id)),'[]') from public.kombax_eventos_publicos$$;
create function kx_event_lifecycle_private.principal(uuid,text,uuid) returns bool language sql stable as $$select exists(select 1 from public.kombax_eventos_publicos e where e.id=$1 and e.creador_tipo=$2 and e.creador_club_id=$3)$$;
create function kx_event_lifecycle_private.linked(uuid) returns bool language sql stable as $$select false$$;
delete from kx_event_lifecycle_private.actions; delete from public.kombax_evento_entidades; delete from public.kombax_eventos_publicos;
insert into public.kombax_eventos_publicos(id,creador_tipo,creador_club_id,estado,nombre,fecha_inicio,publicado_en,visibilidad,mode) values
('${id(10)}','club','${club}','en_curso','Live',now(),now(),'publico','public'),
('${id(11)}','club','${club}','cancelado','Cancelled',now(),now(),'publico','public'),
('${id(12)}','club','${club}','borrador','Draft',now(),null,'publico','public'),
('${id(13)}','club','${club}','publicado','Restricted',now(),now(),'publico','club'),
('${id(14)}','club','${otherClub}','publicado','Sibling',now(),now(),'publico','public');`);
const listing=source.slice(source.indexOf('CREATE OR REPLACE FUNCTION public.app_kx_public_events_explorer_r316'),source.lastIndexOf('commit;'));
await db.exec(listing);
let visible=(await db.query("select id from public.app_kx_public_events_explorer_r316(null,'','',24,0) order by id")).rows.map(x=>x.id);
assert.deepEqual(visible,[id(10),id(14)]);
let own=(await db.query("select kx_event_lifecycle_private.list_events(100,'club',$1) value",[club])).rows[0].value;
assert.deepEqual(own.map(x=>x.id).sort(),[id(10),id(11),id(12),id(13)]);
assert.equal(own.find(x=>x.id===id(10)).discover_visible,true);
assert.equal(own.find(x=>x.id===id(13)).discover_visible,false);
assert.equal(own.find(x=>x.id===id(11)).lifecycle_action,null);
assert.deepEqual((await db.query("select kx_event_lifecycle_private.list_events(100,null,null) value")).rows[0].value,[]);
console.log('PASS exact My Events scope and actual Discover eligibility: live public included; cancelled, draft and effective restricted audience excluded.');
await db.close();console.log('PASS event exact organizer guard: create, principal, sibling identity deny, invited/coorganizer, revoked, banned, retirement, grants, replay guard wired.');
