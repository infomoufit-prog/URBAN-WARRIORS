import fs from 'node:fs';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {assertClubCardContract} from './club-card-contract-assertions.mjs';
const db=new PGlite(),secondConnection=null;
let contracts=0;
const e=sql=>db.exec(sql),q=async(sql)=>{const value=(await db.query(sql)).rows[0].v; if(assertClubCardContract(sql,value))contracts++; return value;};
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++},deny=async(sql,pattern=/CLUB_CARD_|permission denied/)=>{await assert.rejects(()=>db.query(sql),pattern);checks++};
const id=n=>'10000000-0000-0000-0000-'+String(n).padStart(12,'0'),
 C=id(1),D=id(2),mgr=id(10),mgrB=id(11),adult=id(12),guardian=id(13),other=id(14),owner=id(15),pickup=id(16),minorOwn=id(17),sA=id(20),sB=id(21),sKid=id(22),
 enA=id(30),enB=id(31),enKid=id(32),discA=id(40),discB=id(41),groupA=id(42),gradeA=id(43),tutorLink=id(50),pickupLink=id(51),minorLink=id(52);
const uidSession=u=>u.replace('10000000','90000000'),as=async(u,role='authenticated',session=uidSession(u),aal=u===owner?'aal2':'aal1')=>e(`reset role;set app.actor='${u}';set app.session='${session}';set app.aal='${aal}';set role ${role}`);
const call=(name,...args)=>`select public.kx_club_card_${name}_v1(${args.map(a=>a===null?'null':typeof a==='boolean'||typeof a==='number'?String(a):"'"+a.replaceAll("'","''")+"'").join(',')}) v`;
const issue=(club,socio,en,version,req,confirm=false,tpl=0)=>call('issue',club,socio,en,tpl,version,req,confirm);
const decide=(club,socio,rev,ok=true,print=true)=>call('consent_decide',club,socio,rev,'club-card-private-20209-v1',ok,print);
const rotate=(club,socio,rev,req)=>call('print_rotate',club,socio,rev,req,true);
const verify=(club,t)=>call('verify',club,t);
const check=(club,socio,c,t)=>call('print_check',club,socio,c.card.card_id,c.card.revision,t);
const mine=(club,socio)=>call('mine',club,socio);
const expectRaw=(response)=>{assert.match(response.token,/^[0-9a-f]{64}$/);checks++;};
try{
 await e(`create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.actor',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('session_id',nullif(current_setting('app.session',true),''),'aal',nullif(current_setting('app.aal',true),'')) $$;
 create table public.clubes(id uuid primary key,nombre text not null,activo boolean,color_primario text,color_secundario text,branding_version integer default 1,logo_url text);
 create table public.miembros_club(id uuid primary key default gen_random_uuid(),club_id uuid,perfil_id uuid,rol text,activo boolean not null,coordinacion boolean not null default false,unique(club_id,perfil_id,rol));
 create table public.socios(id uuid primary key,club_id uuid references public.clubes(id) on delete cascade,perfil_id uuid,nombre text,apellidos text,fecha_nacimiento date,estado text,fecha_alta date default current_date,fecha_baja date,kombax_acceso_estado text,kombax_acceso_modo text,unique(club_id,id));
 create table public.tutores_socios(id uuid primary key,club_id uuid,socio_id uuid,tutor_perfil_id uuid,parentesco text,autorizado_recogida boolean default true,unique(club_id,tutor_perfil_id,socio_id),foreign key(club_id,socio_id) references public.socios(club_id,id) on delete cascade);
 create table public.disciplinas(id uuid primary key,club_id uuid,nombre text,activa boolean);
 create table public.grupos(id uuid primary key,club_id uuid,disciplina_id uuid,nombre text,activo boolean,temporada_inicio date,temporada_fin date);
 create table public.grados(id uuid primary key,club_id uuid,disciplina_id uuid,nombre text,activo boolean);
 create table public.socio_disciplinas(id uuid primary key,club_id uuid,socio_id uuid,disciplina_id uuid,grupo_id uuid,grado_id uuid,fecha_inicio date default current_date,fecha_fin date,activa boolean);
 create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
 create table public.kombax_platform_admins(perfil_id uuid primary key,activo boolean,nivel text);
 create function public.app_kombax_es_platform_admin_v055() returns boolean language sql stable security definer as $$select exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo)$$;
 insert into auth.users select x::uuid,null,now(),false,null from unnest(array['${mgr}','${mgrB}','${adult}','${guardian}','${other}','${owner}','${pickup}','${minorOwn}']) x;
 insert into auth.sessions select replace(id::text,'10000000','90000000')::uuid,id,null from auth.users;
 insert into public.kombax_account_private_r117 select id,case when id='${minorOwn}' then (current_date-interval '12 years')::date else (current_date-interval '30 years')::date end from auth.users;
 insert into public.kombax_platform_admins values('${owner}',true,'owner');
 insert into public.clubes values('${C}','DEMO Club A',true,'#FF0000','#101010',1,'/assets/demo-a.png'),('${D}','DEMO Club B',true,'#0000FF','#101010',2,'https://evil.invalid/logo.png');
 insert into public.miembros_club(club_id,perfil_id,rol,activo,coordinacion) values
 ('${C}','${mgr}','direccion',true,false),('${D}','${mgrB}','monitor',true,true),
 ('${C}','${adult}','alumno',true,false),('${D}','${adult}','alumno',true,false),
 ('${C}','${guardian}','familia',true,false),('${C}','${pickup}','familia',true,false),('${C}','${minorOwn}','alumno',true,false),
 ('${C}','${other}','alumno',true,true);
 insert into public.socios(id,club_id,perfil_id,nombre,apellidos,fecha_nacimiento,estado,kombax_acceso_estado,kombax_acceso_modo) values
 ('${sA}','${C}','${adult}','DEMO','Adult A',(current_date-interval '30 years')::date,'activo','activo','alumno'),
 ('${sB}','${D}','${adult}','DEMO','Adult B',(current_date-interval '30 years')::date,'activo','activo','alumno'),
 ('${sKid}','${C}',null,'DEMO','Kid',(current_date-interval '12 years')::date,'activo','activo','tutor');
 insert into public.tutores_socios values('${tutorLink}','${C}','${sKid}','${guardian}','Tutor',true),('${pickupLink}','${C}','${sKid}','${pickup}','Recogida',true);
 insert into public.disciplinas values('${discA}','${C}','DEMO discipline A',true),('${discB}','${D}','DEMO discipline B',true);
 insert into public.grupos values('${groupA}','${C}','${discA}','DEMO group A',true,null,null);
 insert into public.grados values('${gradeA}','${C}','${discA}','DEMO grade A',true);
 insert into public.socio_disciplinas(id,club_id,socio_id,disciplina_id,grupo_id,grado_id,activa) values
 ('${enA}','${C}','${sA}','${discA}','${groupA}','${gradeA}',true),
 ('${enB}','${D}','${sB}','${discB}',null,null,true),
 ('${enKid}','${C}','${sKid}','${discA}','${groupA}',null,true);`);
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_private_REVIEW.sql',import.meta.url),'utf8'));

 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_flow_status_REVIEW.sql',import.meta.url),'utf8'));
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_portrait_local_REVIEW.sql',import.meta.url),'utf8'));
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_adversarial_REVIEW.sql',import.meta.url),'utf8'));
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_owner_aal2_REVIEW.sql',import.meta.url),'utf8'));
 await e('update kx_club_card_private.config set enabled=true');
 await e(`alter table auth.users add column email text;
 create table public.perfiles(id uuid primary key,nombre text,apellidos text);
 alter table public.socios add column kombax_acceso_email text,add column kombax_acceso_actualizado_en timestamptz,add column kombax_vinculado_en timestamptz;
 alter table public.tutores_socios add column contacto_principal boolean default false; alter table public.tutores_socios alter column id set default gen_random_uuid();
 create table public.invitaciones_club(id uuid primary key,club_id uuid not null,socio_id uuid,email text,codigo text,estado text,tipo_invitacion text,expira_en timestamptz,aceptado_por uuid,aceptado_en timestamptz);
 create table public.preinscripciones(club_id uuid,estado text,kombax_activacion_estado text,kombax_invitacion_id uuid,target_socio_id_r120 uuid);
 create table public.textos_legales(id uuid primary key,club_id uuid,tipo text,version text,cuerpo text,vigente boolean,creado_en timestamptz default now());
 insert into public.textos_legales values('${id(950)}','${C}','privacidad','fixture-v1','DEMO privacy notice',true,now());
 `);
 const source=fs.readFileSync('supabase/deploy/r333_club_enrollment_integrity_REVIEW.sql','utf8').match(/CREATE OR REPLACE FUNCTION public\.app_kombax_alumno_aceptar_r59[\s\S]*?\$function\$;/)[0];
 await e(source);
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_onboarding_REVIEW.sql',import.meta.url),'utf8'));
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_documentary_REVIEW.sql',import.meta.url),'utf8'));
 const invited=[{u:id(1000),s:id(1010),i:id(1020),en:id(1030),email:'adult1@example.invalid',code:'ALU-0000000001',age:30},{u:id(1001),s:id(1011),i:id(1021),en:id(1031),email:'adult2@example.invalid',code:'ALU-0000000002',age:30},{u:id(1002),s:id(1012),i:id(1022),en:id(1032),email:'guardian1@example.invalid',code:'ALU-0000000003',age:12,tutor:true},{u:id(1003),s:id(1013),i:id(1023),en:id(1033),email:'guardian2@example.invalid',code:'ALU-0000000004',age:11,tutor:true},{u:id(1004),s:id(1014),i:id(1024),en:id(1034),email:'minor@example.invalid',code:'ALU-0000000005',age:17}];
 for(const x of invited){await e(`insert into auth.users(id,email_confirmed_at,is_anonymous,email) values('${x.u}',now(),false,'${x.email}');insert into auth.sessions values('${uidSession(x.u)}','${x.u}',null);insert into public.kombax_account_private_r117 values('${x.u}',(current_date-interval '${x.tutor?30:x.age} years')::date);
 insert into public.socios(id,club_id,perfil_id,nombre,apellidos,fecha_nacimiento,estado,kombax_acceso_estado,kombax_acceso_modo) values('${x.s}','${C}',null,'DEMO','ALUMNO',(current_date-interval '${x.age} years')::date,'activo','invitacion_pendiente',null);
 insert into public.invitaciones_club values('${x.i}','${C}','${x.s}','${x.email}','${x.code}','pendiente','alumno',now()+interval '1 day',null,null);
 insert into public.socio_disciplinas(id,club_id,socio_id,disciplina_id,grupo_id,grado_id,activa) values('${x.en}','${C}','${x.s}','${discA}',null,null,true);`);}
 const notice='club-link-privacy-card-20217-v1',policy='club-card-private-20209-v1'; const privacyHash=(await db.query("select encode(sha256(convert_to('DEMO privacy notice','UTF8')),'hex') v")).rows[0].v;

 await e(`create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,publico boolean,estado text,moderacion_estado text,verificacion_estado text,fecha_nacimiento_verificada date,nombre_publico text);
 create table public.kombax_social_perfiles(id uuid primary key,perfil_directo_id uuid,visible boolean,estado text);
 create table public.documentos_socios(id uuid primary key,club_id uuid,socio_id uuid,tipo text,estado text,ciclo_estado text,fecha_documento date);
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,unique(bucket_id,name));alter table storage.objects enable row level security;
 insert into public.perfiles select id,'DEMO','QA' from auth.users on conflict do nothing;
 insert into auth.users(id,email_confirmed_at,is_anonymous,email) values('${id(980)}',now(),false,'external@example.invalid'),('${id(981)}',now(),false,'recorded@example.invalid');
 insert into public.perfiles values('${id(980)}','DEMO','External'),('${id(981)}','DEMO','Recorded');
 insert into public.kombax_account_private_r117 values('${id(980)}',current_date-interval '30 years'),('${id(981)}',current_date-interval '30 years');
 insert into public.socios(id,club_id,perfil_id,nombre,apellidos,fecha_nacimiento,estado,kombax_acceso_estado,kombax_acceso_modo) values('${id(982)}','${C}','${id(980)}','DEMO','External',current_date-interval '30 years','activo','activo','alumno'),('${id(983)}','${C}','${id(981)}','DEMO','Recorded',current_date-interval '30 years','activo','activo','alumno');
 insert into public.perfiles_kombax_directos values('${id(984)}','${id(980)}','competidor',true,'activo','normal','verificado',current_date-interval '30 years','DEMO EXTERNAL'),('${id(985)}','${id(981)}','competidor',true,'activo','normal','verificado',current_date-interval '30 years','DEMO RECORDED');
 `);
 const sql=f=>fs.readFileSync(f==='supabase/deploy/directory_web_portrait_v1_REVIEW.sql'&&process.env.KX_TEST_PHOTO_OVERLAY?process.env.KX_TEST_PHOTO_OVERLAY+'/'+f:f,'utf8');
 for(const f of ['20261215171000_kombax_sport_directory_r280.sql','20261215195500_kombax_sport_card_v2_r280.sql','20261215200600_kombax_sport_geo_filters_r280.sql','20261215202100_kombax_carnet_links_r280.sql','20261217192500_kx_sport_card_proposals_r287.sql','20261217143000_kx_public_sports_directory.sql'])await e(sql('supabase/migration_archive/R306_no_ejecutar/'+f));
 await e(sql('supabase/deploy/directory_self_consent_v1_REVIEW.sql'));await e('alter table public.kx_sport_athletes_r280 add column withdrawn_at timestamptz');await e(sql('supabase/deploy/directory_full_card_v2_REVIEW.sql'));
 const life=sql('supabase/deploy/sport_lifecycle_v1_REVIEW.sql');await e(life.slice(life.indexOf('create or replace function public.kx_sport_digital_lifecycle_v1'),life.indexOf('create or replace function kx_sport_id_private.self_revoke')));
 await e(sql('supabase/deploy/directory_save_publish_v3_REVIEW.sql'));
 await e(sql('supabase/deploy/core_2027_club_fighter_drafts_REVIEW.sql'));
 await e(sql('supabase/deploy/core_2027_club_fighter_delegation_REVIEW.sql'));
 await e(sql('supabase/deploy/directory_web_portrait_v1_REVIEW.sql'));
 await e('update kx_directory.web_portrait_gate_v1 set enabled=true');

 await e(sql('supabase/deploy/core_2027_club_card_individual_design_REVIEW.sql'));
 await e(sql('supabase/deploy/core_2027_club_card_persistent_portrait_REVIEW.sql'));
 await e(sql('supabase/deploy/core_2027_club_card_portrait_manager_REVIEW.sql'));
 await e(sql('supabase/deploy/core_2027_club_card_onboarding_photo_REVIEW.sql'));
 await e("ALTER TABLE storage.buckets ADD COLUMN versioning_status text NOT NULL DEFAULT 'DISABLED'");
 await e(sql('supabase/deploy/core_2027_club_card_portrait_maintenance_gate_REVIEW.sql'));
 await e(sql('supabase/deploy/core_2027_club_fighter_delegation_activation_REVIEW.sql'));
 await e('update kx_club_card_private.config set documentary_enabled=true');

 await e(sql('supabase/deploy/core_2027_club_card_simple_print_REVIEW.sql'));
 const guard=sql('supabase/deploy/core_2027_club_card_roster_document_REVIEW.sql');for(const m of guard.matchAll(/to_regprocedure\('([^']+)'\)\) IS DISTINCT FROM '([^']+)'/g)){const actual=await q(`select md5(prosrc) v from pg_proc where oid=to_regprocedure('${m[1]}')`);if(actual!==m[2])console.log('DRIFT',m[1],m[2],actual);};await e(guard);

 const photoMigration=sql('supabase/deploy/core_2027_club_card_roster_portrait_REVIEW.sql');
 for(const m of photoMigration.matchAll(/to_regprocedure\('([^']+)'\)\) IS DISTINCT FROM '([^']+)'/g)){const actual=await q(`select md5(prosrc) v from pg_proc where oid=to_regprocedure('${m[1]}')`);if(actual!==m[2])console.log('DRIFT',m[1],m[2],actual);}
 await e(photoMigration);
 const a=invited[0],b=invited[1];
 const roster=(s,ref)=>call('roster_document_record',C,s,ref,'2026-01-01','club-card-roster-document-20234-v1',true,true,false,true);
 const save=(s,req)=>call('save_simple',C,s,null,0,0,req,false,'#123456','#abcdef');
 const grant=(s,ref,print=true)=>call('roster_portrait_record',C,s,1,'club-card-roster-portrait-20234-v1',ref,'2026-01-01',print,true);
 const status=s=>call('portrait_permission_status',C,s).replace('_v1','_v2');
 const portrait=(name,...args)=>call(name,...args).replace('kx_club_card_','kx_cc_portrait_');
 const scope=(u,s,c)=>[u,uidSession(u),C,s,c.card.card_id,c.card.revision];
 await as(mgr);await q(roster(a.s,id(2000)));let card=await q(save(a.s,id(2001)));
 eq((await q(status(a.s))).can_record,false);await deny(grant(a.s,id(2002)),/CLUB_PORTRAIT_/);
 await e('reset role');await assert.rejects(()=>e(sql('supabase/deploy/core_2027_club_card_roster_portrait_activation_REVIEW.sql')),/ACTIVATION_BLOCKED/);checks++;await e('ROLLBACK');await e(`update kx_club_card_private.portrait_config_v1 set enabled=true;update kx_club_card_private.portrait_maintenance_config_v2 set enabled=true;insert into kx_club_card_private.portrait_maintenance_runs_v2(jti_hash,expires_at,finished_at,purged,failed,probe_required,probe_ok) values(repeat('a',64),now()+interval '5 minutes',now(),0,0,true,true)`);
 eq(await q('select kx_club_card_private.portrait_maintenance_ready_v2() v'),true);await e(sql('supabase/deploy/core_2027_club_card_roster_portrait_activation_REVIEW.sql'));
 await as(mgr);eq((await q(status(a.s))).can_record,true);await as(mgrB);await deny(grant(a.s,id(2002)));await as(adult);await deny(grant(a.s,id(2002)));await as(mgr);eq((await q(grant(a.s,id(2002)))).approved,true);
 await deny(grant(a.s,id(2003)),/CLUB_PORTRAIT_/);eq((await q(mine(C,a.s))).card.portrait_local_allowed,true);
 await as(mgr);await deny(portrait('read',...scope(mgr,a.s,card)),/permission denied/);
 await as(mgr,'service_role');eq((await q(portrait('read',...scope(mgr,a.s,card)))).portrait,null);await deny(portrait('read',...scope(mgrB,a.s,card)),/CLUB_PORTRAIT_/);
 let epoch=await q(portrait('epoch',...scope(mgr,a.s,card)));
 let first=await q(portrait('reserve',...scope(mgr,a.s,card),id(2004),null,'club-card-persistent-portrait-v1','a'.repeat(64),100,epoch));
 await deny(portrait('attach',...scope(mgr,a.s,card),first.id),/CLUB_PORTRAIT_STORAGE_REQUIRED/);
 await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${first.key}','{"mimetype":"image/jpeg","size":100}');`);
 await as(mgr,'service_role');eq((await q(portrait('attach',...scope(mgr,a.s,card),first.id))).state,'attached');eq((await q(portrait('read',...scope(mgr,a.s,card)))).portrait.id,first.id);eq((await q(portrait('cleanup_candidates',25))).length,0);eq((await q(portrait('read',...scope(mgr,a.s,card)))).portrait.id,first.id);
 await e('reset role');eq(await q(`select (grantor is null and roster_document_ref='${id(2002)}' and uploader='${mgr}') v from kx_club_card_private.portraits_v1 where id='${first.id}'`),true);
 await as(mgr,'service_role');let next=await q(portrait('reserve',...scope(mgr,a.s,card),id(2005),first.id,'club-card-persistent-portrait-v1','b'.repeat(64),101,epoch));
 await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${next.key}','{"mimetype":"image/jpeg","size":101}');`);
 await as(mgr,'service_role');eq((await q(portrait('attach',...scope(mgr,a.s,card),next.id))).state,'attached');eq((await q(portrait('read',...scope(mgr,a.s,card)))).portrait.id,next.id);
 await e('reset role');eq(await q(`select state v from kx_club_card_private.portraits_v1 where id='${first.id}'`),'purge');
 await as(mgr);eq((await q(call('print_plain',C,a.s,card.card.card_id,card.card.revision,card.card.appearance_revision))).portrait_local_allowed,true);
 await e('reset role;update kx_club_card_private.config set roster_portrait_enabled=false');await as(mgr);eq((await q(status(a.s))).approved,true);eq((await q(status(a.s))).can_revoke,true);eq((await q(call('portrait_availability',C,a.s).replace('_v1','_v2'))).storage_enabled,false);await as(mgr,'service_role');await deny(portrait('read',...scope(mgr,a.s,card)),/CLUB_PORTRAIT_/);
 await as(mgr);await q(call('roster_portrait_revoke',C,a.s,1));await deny(grant(a.s,id(2006)),/CLUB_PORTRAIT_/);await e('reset role');await e(sql('supabase/deploy/core_2027_club_card_roster_portrait_activation_REVIEW.sql'));
 await as(mgr,'service_role');await deny(portrait('read',...scope(mgr,a.s,card)),/CLUB_PORTRAIT_/);await deny(portrait('reserve',...scope(mgr,a.s,card),id(2007),next.id,'club-card-persistent-portrait-v1','c'.repeat(64),100,epoch),/CLUB_PORTRAIT_/);
 await e('reset role');eq(await q(`select state v from kx_club_card_private.portraits_v1 where id='${next.id}'`),'purge');
 await e(`update kx_club_card_private.portraits_v1 set changed_at=now()-interval '16 minutes' where id in ('${first.id}','${next.id}')`);
 await as(mgr,'service_role');eq((await q(portrait('cleanup_candidates',25))).length,2);eq(await q(portrait('cleanup_confirm',next.id)),false);await e(`reset role;delete from storage.objects where name='${next.key}'`);await as(mgr,'service_role');eq(await q(portrait('cleanup_confirm',next.id)),true);
 await as(mgr);await q(roster(b.s,id(2010)));card=await q(save(b.s,id(2011)));await q(grant(b.s,id(2012),false));eq((await q(mine(C,b.s))).card.portrait_local_allowed,false);
 await as(mgr,'service_role');epoch=await q(portrait('epoch',...scope(mgr,b.s,card)));let bPhoto=await q(portrait('reserve',...scope(mgr,b.s,card),id(2014),null,'club-card-persistent-portrait-v1','d'.repeat(64),100,epoch));
 await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${bPhoto.key}','{"mimetype":"image/jpeg","size":100}');`);await as(mgr,'service_role');eq((await q(portrait('attach',...scope(mgr,b.s,card),bPhoto.id))).state,'attached');
 // Existing linked authority must still support a genuine holder, no nullable shortcut.
 await as(adult);await q(decide(C,sA,0,true,true));await as(mgr);let linked=await q(save(sA,id(2013)));
 await as(adult);eq((await q(call('portrait_permission_record',C,sA,1,'club-card-persistent-manager-v2',null,null,true).replace('_v1','_v2'))).approved,true);
 await as(mgr,'service_role');eq((await q(portrait('read',...scope(mgr,sA,linked)))).can_write,true);
 epoch=await q(portrait('epoch',...scope(mgr,sA,linked)));const linkedPhoto=await q(portrait('reserve',...scope(mgr,sA,linked),id(2015),null,'club-card-persistent-portrait-v1','e'.repeat(64),100,epoch));
 await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${linkedPhoto.key}','{"mimetype":"image/jpeg","size":100}');`);await as(mgr,'service_role');eq((await q(portrait('attach',...scope(mgr,sA,linked),linkedPhoto.id))).state,'attached');await e('reset role');eq(await q(`select (grantor='${adult}' and roster_document_ref is null and uploader='${mgr}') v from kx_club_card_private.portraits_v1 where id='${linkedPhoto.id}'`),true);
 await as(adult);eq(await q(call('portrait_permission_revoke',C,sA,1).replace('_v1','_v2')),true);await e('reset role');eq(await q(`select state v from kx_club_card_private.portraits_v1 where id='${linkedPhoto.id}'`),'purge');
 
 // Linking revokes offline permission and invalidates prior card/photo; no manager pretending to be holder.
 await e(`reset role;update public.socios set perfil_id='${b.u}',kombax_acceso_estado='activo',kombax_acceso_modo='alumno' where id='${b.s}';insert into public.miembros_club(club_id,perfil_id,rol,activo) values ('${C}','${b.u}','alumno',true)`);
 await as(mgr);eq((await q(mine(C,b.s))).state,'revoked');await as(mgr,'service_role');await deny(portrait('read',...scope(mgr,b.s,card)),/CLUB_PORTRAIT_/);await e('reset role');eq(await q(`select state v from kx_club_card_private.portraits_v1 where id='${bPhoto.id}'`),'purge');eq(await q(`select state v from kx_club_card_private.roster_portrait_permissions_v1 where socio_id='${b.s}'`),'revoked');
 console.log('PASS '+checks+' offline portrait / linked isolation checks / '+contracts+' DTO contracts (synthetic metadata only)');
}finally{await db.close();}
