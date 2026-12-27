import {PGlite} from '@electric-sql/pglite';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
try{
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema kombax_moderation;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',coalesce(current_setting('request.jwt.claim.anon',true),'false'))$$;
create table public.kombax_eventos_publicos(id uuid,nombre text,fecha_inicio timestamptz,estado text,visibilidad text,publicado_en timestamptz,mode text);
create table public.kombax_evento_interes(evento_id uuid,perfil_id uuid,estado text,actualizado_en timestamptz);
create table public.kombax_evento_participantes_publicos(evento_id uuid,competidor_social_profile_id uuid,origen text,estado_inscripcion text,actualizado_en timestamptz);
create table public.kombax_social_perfiles(id uuid,sujeto_tipo text,perfil_directo_id uuid,identidad_social_id uuid);
create table public.perfiles_kombax_directos(id uuid,perfil_id uuid);create table public.identidades_sociales(id uuid,perfil_id uuid);
create table kombax_moderation.content_state(channel text,content_id uuid,state text);
create function public.app_kombax_event_visibility_mode_v236(uuid) returns text language sql stable as $$select mode from public.kombax_eventos_publicos where id=$1$$;
insert into public.kombax_eventos_publicos values ('${id(1)}','OPEN',now(),'publicado','publico',now(),'public'),('${id(2)}','PRIVATE',now(),'publicado','publico',now(),'club'),('${id(3)}','HIDDEN',now(),'cancelado','publico',now(),'public'),('${id(4)}','FOREIGN',now(),'publicado','publico',now(),'public');

insert into public.kombax_evento_interes values('${id(1)}','${id(10)}','interesado',now()),('${id(2)}','${id(10)}','asistire',now()),('${id(3)}','${id(10)}','interesado',now()),('${id(4)}','${id(11)}','interesado',now());
insert into public.perfiles_kombax_directos values('${id(20)}','${id(10)}'),('${id(21)}','${id(11)}');insert into public.identidades_sociales values('${id(22)}','${id(10)}');
insert into public.kombax_social_perfiles values('${id(30)}','perfil_directo','${id(20)}',null),('${id(31)}','perfil_directo','${id(21)}',null),('${id(32)}','miembro',null,'${id(22)}');
insert into public.kombax_evento_participantes_publicos values('${id(1)}','${id(30)}','kombax','pendiente',now()),('${id(4)}','${id(31)}','kombax','aceptada',now()),('${id(1)}','${id(32)}','kombax','aceptada',now()),('${id(1)}','${id(30)}','externa','retirada',now());
`);
await db.exec(readFileSync(new URL('../supabase/deploy/core_2027_my_events_activity_REVIEW.sql',import.meta.url),'utf8'));
await db.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${id(10)}',false)`);
const list=async(limit=200)=>(await db.query('select * from public.app_kx_my_events_activity_v1($1)',[limit])).rows;
let rows=await list();assert.equal(rows.length,5);assert.equal(rows.filter(x=>x.available).length,3);assert.equal(rows.filter(x=>x.registration_status==='pendiente').length,1);assert.equal(rows.filter(x=>x.registration_status==='aceptada').length,1);
for(const r of rows.filter(x=>!x.available))for(const k of ['name','event_id','start_at','event_status'])assert.equal(r[k],null);
assert.ok(!rows.some(x=>x.name==='FOREIGN'||x.registration_status==='retirada'));assert.equal((await list(1)).length,1);
await db.exec(`select set_config('request.jwt.claim.sub','${id(11)}',false)`);assert.equal((await list()).length,2);assert.ok((await list()).every(x=>x.name==='FOREIGN'));
await db.exec("select set_config('request.jwt.claim.anon','true',false)");assert.equal((await list()).length,0);
await db.exec("select set_config('request.jwt.claim.anon','false',false);select set_config('request.jwt.claim.sub','',false)");assert.equal((await list()).length,0);
await db.exec('set role anon');await assert.rejects(list(),/permission denied/);
await db.exec('set role service_role');await assert.rejects(list(),/permission denied/);
console.log('PASS account Events activity: own favorites/direct+member registrations, foreign and external exclusion, private/cancelled redaction, limit, anon/service deny');
}finally{await db.close()}
