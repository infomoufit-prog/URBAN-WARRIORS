// Local diagnostic, not a deployment/bootstrap script. No network or hosted credentials.
import fs from 'node:fs/promises';import path from 'node:path';import {createRequire} from 'node:module';
const home=path.resolve(import.meta.dirname,'..');const require=createRequire(path.join(process.env.KX_QA_DEPS||home,'package.json'));
const {PGlite}=require('@electric-sql/pglite');const {pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto');
const db=new PGlite({extensions:{pgcrypto}});
const mode=process.argv[2]||'059', operator=process.argv.includes('--synthetic-operator');if(!['059','324'].includes(mode))throw Error('Use 059 or 324');
const dir=path.join(home,'supabase/migration_archive/R306_no_ejecutar');
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create role authenticator;create role supabase_admin;
 create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}',created_at timestamptz,updated_at timestamptz,deleted_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $q$select nullif(current_setting('fixture.uid',true),'')::uuid$q$;
 create function auth.jwt() returns jsonb language sql stable as $q$select coalesce((select jsonb_build_object('sub',u.id,'email',u.email,'role','authenticated','user_metadata',u.raw_user_meta_data,'app_metadata',u.raw_app_meta_data) from auth.users u where u.id=auth.uid()),'{}'::jsonb)$q$;
 create function auth.role() returns text language sql stable as $q$select current_user::text$q$;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner uuid,owner_id text,metadata jsonb,created_at timestamptz,updated_at timestamptz,last_accessed_at timestamptz,version text, user_metadata jsonb);
 create function storage.foldername(text) returns text[] language sql immutable as $q$select string_to_array($1,'/')[1:1]$q$;
 alter table storage.objects enable row level security;`.replace("string_to_array($1,'/')[1:1]","(string_to_array($1,'/'))[1:1]"));
 const files=(await fs.readdir(dir)).filter(f=>/^\d{3}_.*\.sql$/.test(f)&&f.slice(0,3)<=mode).sort();
 let n=0;
 for(const f of files){
  if(process.argv.includes('--investigate-fresh-023')&&f.startsWith('023_')){
   const check=(await db.query("select pg_get_functiondef('public.app_mutate_v160(text,jsonb,uuid)'::regprocedure) v")).rows[0].v;
   if(!['notificacion.leer_grupo','notificacion.leer_todas','notificaciones.preferencias','comunidad.publicar'].every(x=>check.includes(x)))throw Error('Fresh branch does not already have RC10 operations');
   console.log('DIAGNOSTIC only: skipped forward repair 023; active 022 contains required RC10 operations.');continue;
  }
  try{
   if(operator&&f.startsWith('020_'))await db.exec(`insert into public.clubes(id,nombre,slug) values('30000000-0000-4000-8000-000000000001','Club de QA','kqa-replay');insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values('30000000-0000-4000-8000-000000000002','operator@example.invalid',now(),'{"nombre":"QA"}');insert into public.miembros_club(club_id,perfil_id,rol) values('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','direccion');select set_config('fixture.uid','30000000-0000-4000-8000-000000000002',false);`);
   let source=await fs.readFile(path.join(dir,f),'utf8');
if(process.argv.includes('--investigate-fresh-057')&&f.startsWith('057_')){
 const old='public.app_guardar_asistencia(p_sesion_id uuid,p_socio_id uuid,p_estado public.estado_asistencia,p_observacion text)';
 if(source.split(old).length!==2)throw Error('Fresh 057 signature did not match exactly once');
 source=source.replace(old,old.replace('p_observacion text)','p_observacion text default null)'));
 console.log('DIAGNOSTIC only: local 057 preserves historic p_observacion default null.');
}
await db.exec(source);n++;console.log('PASS '+f);}
  catch(error){console.error(JSON.stringify({kind:'replay_blocked',passed:n,file:f,code:error.code,message:error.message,where:error.where},null,2));process.exitCode=1;break;}
 }
 if(!process.exitCode){
  const sql=(await fs.readFile(path.join(home,'supabase/verification/preflight_student_invite_schema_r306.sql'),'utf8')).replace(/begin read only;|rollback;/gi,'');
  const summary=await db.query(sql);console.log(JSON.stringify(summary.rows[0],null,2));
 }
 if(!process.exitCode)console.log(JSON.stringify({pass:n,stop:mode,invitationReady:(await db.query("select to_regprocedure('public.app_kombax_invitacion_crear_v059(uuid,text,text,text,text,integer)') is not null v")).rows[0].v}));
}finally{await db.close();}
