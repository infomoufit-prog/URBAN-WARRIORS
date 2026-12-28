import assert from 'node:assert/strict';import fs from 'node:fs';import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),u=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=u(10),owner=u(1),adult=u(2),youth=u(3),child=u(4),other=u(11);let n=0;
const ok=(label,v)=>{assert.ok(v,label);console.log('PASS '+(++n)+' '+label);};
const fail=async(label,fn,reason)=>{await assert.rejects(fn,reason);ok(label,true);};
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('qa.uid',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
 create type rol_club as enum('direccion','secretaria','familia','alumno','monitor');create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz);create table perfiles(id uuid primary key,nombre text,apellidos text);create table kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);create table clubes(id uuid primary key,activo boolean,slug text);
 create table miembros_club(club_id uuid,perfil_id uuid,rol rol_club,activo boolean,coordinacion boolean,unique(club_id,perfil_id,rol));create function tiene_rol_club(c uuid,variadic rr text[]) returns boolean language sql stable as $$select exists(select 1 from miembros_club where club_id=c and perfil_id=auth.uid() and activo and rol::text=any(rr))$$;
 create table socios(id uuid primary key default gen_random_uuid(),club_id uuid,perfil_id uuid,nombre text,apellidos text,email text,estado text,creado_en timestamptz default now(),actualizado_en timestamptz,kombax_acceso_estado text,kombax_acceso_email text,kombax_acceso_modo text,kombax_acceso_actualizado_en timestamptz,kombax_vinculado_en timestamptz);
 create table tutores_socios(club_id uuid,tutor_perfil_id uuid,socio_id uuid,parentesco text,contacto_principal boolean,unique(club_id,tutor_perfil_id,socio_id));create table identidades_sociales(perfil_id uuid,estado text,club_origen_id uuid,socio_origen_id uuid,actualizado_en timestamptz);
 create table kombax_club_interest_threads_r58(id uuid primary key default gen_random_uuid(),club_id uuid,account_id uuid,estado text,request_kind text,target_socio_id uuid,resolved_by uuid,resolved_at timestamptz,resolution text,actualizada_en timestamptz,unique(club_id,account_id));create table kombax_club_interest_messages_r58(id uuid primary key default gen_random_uuid(),thread_id uuid,autor_perfil_id uuid,texto text);
 create table notificaciones(club_id uuid,perfil_id uuid,rol_destino rol_club,clave text,tipo text,titulo text,cuerpo text,ruta text,datos jsonb,creada_por uuid,leida boolean,leida_en timestamptz,ciclo_estado text,archivado_en timestamptz,archivado_por uuid,papelera_en timestamptz,papelera_por uuid,creado_en timestamptz);
 create unique index test_noti on notificaciones(club_id,rol_destino,clave) where clave is not null and rol_destino is not null;
 insert into clubes values('${club}',true,'qa-a'),('${other}',true,'qa-b');insert into auth.users values('${owner}','owner@example.invalid',now(),null),('${adult}','adult@example.invalid',now(),null),('${youth}','youth@example.invalid',now(),null);insert into perfiles values('${owner}','Owner','QA'),('${adult}','Adult','QA'),('${youth}','Youth','QA');insert into kombax_account_private_r117 values('${adult}',(current_date-interval '30 years')::date),('${youth}',(current_date-interval '17 years')::date);insert into miembros_club values('${club}','${owner}','direccion',true,false);insert into socios(id,club_id,estado,nombre,apellidos,kombax_acceso_estado) values('${child}','${club}','activo','Child','QA','pendiente');`);

 await db.exec("create role service_role;alter table socios add telefono text,add fecha_nacimiento date;create table qa_history(id uuid primary key,socio_id uuid,kind text);");
 const as=x=>db.query("select set_config('qa.uid',$1,false)",[x]);const q=async(s,p=[]) => (await db.query(s,p)).rows[0]?.v;
 const resolve=(thread,target,approve=true)=>q('select app_kombax_club_link_resolve_r307($1,$2,$3) v',[thread,approve,target]);
 const candidates=(thread,query='',page=0)=>q('select app_kx_club_link_candidates_r20234($1,$2,$3) v',[thread,query,page]);
 const baseline=fs.readFileSync('scripts/fixtures/club-link-resolve-live-r307-20261228.sql','utf8');
 await db.exec(baseline);
 await db.exec("revoke all on function public.app_kombax_club_link_resolve_r307(uuid,boolean,uuid) from public,anon,service_role;grant execute on function public.app_kombax_club_link_resolve_r307(uuid,boolean,uuid) to authenticated;");
 const migration=fs.readFileSync('supabase/deploy/core_2027_club_link_existing_member_REVIEW.sql','utf8');
 // Exact production precondition must pass before any schema change.
 await db.exec(migration);
 ok('existing resolution permission unchanged',await q("select has_function_privilege('authenticated','public.app_kombax_club_link_resolve_r307(uuid,boolean,uuid)','execute') and not has_function_privilege('anon','public.app_kombax_club_link_resolve_r307(uuid,boolean,uuid)','execute') v"));
 ok('unique club/account index present',await q("select count(*)=1 v from pg_indexes where schemaname='public' and indexname='kx_socios_one_account_per_club_r20234'"));
 ok('candidate RPC restricted to authenticated',await q("select has_function_privilege('authenticated','public.app_kx_club_link_candidates_r20234(uuid,text,integer)','execute') and not has_function_privilege('anon','public.app_kx_club_link_candidates_r20234(uuid,text,integer)','execute') and not has_function_privilege('service_role','public.app_kx_club_link_candidates_r20234(uuid,text,integer)','execute') v"));
 const hist=u(99),thread=u(98),t2=u(97),foreign=u(96),inactive=u(95),wrongDOB=u(94),wrongEmail=u(93),otherAccount=u(92),wrongBound=u(91);
 await db.exec(`insert into socios(id,club_id,estado,nombre,apellidos,telefono,kombax_acceso_estado) values('${hist}','${club}','activo','Adult','QA','+34000000123','sin_activar'),('${foreign}','${other}','activo','Outside','QA','+34000000456','sin_activar'),('${inactive}','${club}','baja','Inactive','QA',null,'sin_activar'),('${wrongDOB}','${club}','activo','Mismatch DOB','QA',null,'sin_activar'),('${wrongEmail}','${club}','activo','Mismatch Email','QA',null,'sin_activar'),('${wrongBound}','${club}','activo','Other linked','QA',null,'activo');
 update socios set fecha_nacimiento=current_date-interval '12 years' where id='${wrongDOB}';
 update socios set email='different@fixture-kombax.invalid' where id='${wrongEmail}';
 update socios set perfil_id='${otherAccount}' where id='${wrongBound}';
 insert into kombax_club_interest_threads_r58(id,club_id,account_id,estado,request_kind) values('${thread}','${club}','${adult}','abierta','member'),('${t2}','${club}','${youth}','abierta','member');insert into qa_history values('${u(80)}','${hist}','receipt'),('${u(81)}','${hist}','attendance'),('${u(82)}','${hist}','document');`);
 await as(adult);await fail('requester cannot approve',()=>resolve(thread,hist),/FORBIDDEN/);await fail('requester cannot list club records',()=>candidates(thread),/FORBIDDEN/);
 await as(owner);
 const matches=await candidates(thread,'Adult');
 ok('server returns exact club, thread and masked phone only',matches.club_id===club&&matches.thread_id===thread&&matches.items.length===1&&matches.items[0].id===hist&&matches.items[0].telefono_fin==='0123'&&!('email' in matches.items[0])&&!('telefono' in matches.items[0])&&!('fecha_nacimiento' in matches.items[0])&&!('perfil_id' in matches.items[0]));
 ok('search by phone matches exact record',(await candidates(thread,'00000123')).items[0].id===hist);
 ok('foreign records and inactive/linked other not exposed',(await candidates(thread)).items.every(r=>![foreign,inactive,wrongBound].includes(r.id)));
 await fail('bounded paging',()=>candidates(thread,'',-1),/INVALID/);
 await fail('missing explicit target cannot create a record',()=>resolve(thread,u(89)),/SELECTED_STUDENT_NOT_FOUND/);
 await fail('foreign explicit target denied, no new record',()=>resolve(thread,foreign),/SELECTED_STUDENT_NOT_FOUND/);
 await fail('inactive target denied',()=>resolve(thread,inactive),/NOT_ACTIVE/);
 await fail('wrong DOB denied',()=>resolve(thread,wrongDOB),/BIRTHDATE_MISMATCH/);
 await fail('wrong email denied',()=>resolve(thread,wrongEmail),/EMAIL_MISMATCH/);
 await fail('other profile target denied',()=>resolve(thread,wrongBound),/LINKED_TO_OTHER_ACCOUNT/);
 await fail('new record prevented for plausible duplicate no email, name agrees',()=>resolve(thread,null),/EXPLICIT_EXISTING_STUDENT_REVIEW_REQUIRED/);
 ok('all failed operations preserve open request and no membership',await q("select estado='abierta' v from kombax_club_interest_threads_r58 where id=$1",[thread])&&await q('select count(*)=0 v from socios where club_id=$1 and perfil_id=$2',[club,adult]));
 await db.exec(`insert into socios(id,club_id,estado,nombre,apellidos,email,kombax_acceso_estado) values('${u(88)}','${club}','activo','Different name','QA','adult@example.invalid','sin_activar');`);
 await fail('exact email in another record cannot be ignored to create or mis-link',()=>resolve(thread,hist),/EXPLICIT_EXISTING_STUDENT_REVIEW_REQUIRED/);
 await db.query('update socios set perfil_id=$1 where id=$2',[otherAccount,u(88)]);
 await fail('exact email already attached to other account cannot be mis-linked',()=>resolve(thread,hist),/EMAIL_MISMATCH/);
 await db.query('delete from socios where id=$1',[u(88)]);
 const linked=await resolve(thread,hist);
 ok('existing record linked by its exact id',linked.membership_created===false&&linked.socio_id===hist&&await q('select perfil_id::text v from socios where id=$1',[hist])===adult);
 ok('same historical ficha retains all 3 records and original phone',await q('select count(*)=3 v from qa_history where socio_id=$1',[hist])&&await q('select telefono v from socios where id=$1',[hist])==='+34000000123');
 await fail('repeat approval denied',()=>resolve(thread,hist),/ALREADY_RESOLVED/);
 await assert.rejects(db.exec(`insert into socios(club_id,perfil_id,nombre,apellidos,estado) values('${club}','${adult}','Duplicate','QA','activo')`),/duplicate key/);ok('unique index rejects competing linked record',true);
 await fail('resolved thread candidates denied',()=>candidates(thread),/NOT_FOUND/);
 // Explicit target on request cannot be ignored or changed.
 await db.query('update kombax_club_interest_threads_r58 set target_socio_id=$1 where id=$2',[child,t2]);
 await fail('target-bound request cannot fall back to new',()=>resolve(t2,null),/EXPLICIT_TARGET_REQUIRED/);
 await fail('target-bound request cannot choose a different ficha',()=>resolve(t2,hist),/EXPLICIT_TARGET_REQUIRED/);
 await db.query('update kombax_club_interest_threads_r58 set target_socio_id=null where id=$1',[t2]);
 await db.exec(`insert into socios(id,club_id,estado,nombre,apellidos,email,kombax_acceso_estado) values('${u(87)}','${club}','activo','Youth','QA','verified-other-person@fixture-kombax.invalid','sin_activar');`);
 const created=await resolve(t2,null);
 ok('new ficha allowed for distinct homonym with different email',created.membership_created===true&&created.socio_id!==hist&&await q('select count(*)=1 v from socios where club_id=$1 and perfil_id=$2',[club,youth]));
 // A stale member request after another path has linked the account reuses the same row.
 await db.query("update kombax_club_interest_threads_r58 set estado='abierta',target_socio_id=null where id=$1",[thread]);
 const reused=await resolve(thread,null);
 ok('already-linked account reuses its record even on new selection',reused.membership_created===false&&reused.socio_id===hist);
 // Family flow and minor protection retain the original behavior.
 const tutorThread=u(85);await db.exec(`insert into kombax_club_interest_threads_r58(id,club_id,account_id,estado,request_kind) values('${tutorThread}','${other}','${adult}','abierta','family');insert into miembros_club values('${other}','${owner}','direccion',true,false);`);
 await fail('family continues requiring an explicit target',()=>resolve(tutorThread,null),/FAMILY_EXPLICIT_TARGET_REQUIRED/);
 const family=await resolve(tutorThread,foreign);
 ok('family still links only exact active pupil',family.socio_id===foreign&&await q('select count(*)=1 v from tutores_socios where club_id=$1 and socio_id=$2 and tutor_perfil_id=$3',[other,foreign,adult]));
 console.log('RESULT '+n+'/'+n+' exact r307 base plus migration on synthetic PGlite schema');
}finally{await db.close();}
