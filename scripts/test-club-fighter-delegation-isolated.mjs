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
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));alter table storage.objects enable row level security;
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
 // Apply the exact additional candidate migration to isolated Postgres before the existing delegation regressions.
 await e(sql('supabase/deploy/core_2027_club_fighter_draft_link_REVIEW.sql'));
 const urbanClub=id(1800),urbanAdult=id(1801),urbanAccount=id(1820),urbanMinor=id(1802);
 await e(`insert into public.clubes(id,nombre,activo) values('${urbanClub}','DEMO · roster sin cuentas',true);
 insert into public.miembros_club(club_id,perfil_id,rol,activo) values('${urbanClub}','${mgr}','direccion',true);
 insert into public.perfiles values('${urbanAccount}','DEMO','ADULT');
 insert into auth.users(id,email_confirmed_at,is_anonymous,email) values('${urbanAccount}',now(),false,'urban-qa@example.invalid');
 insert into auth.sessions values('${uidSession(urbanAccount)}','${urbanAccount}',null);
 insert into public.kombax_account_private_r117 values('${urbanAccount}',current_date-interval '30 years');
 insert into public.socios(id,club_id,perfil_id,nombre,apellidos,fecha_nacimiento,estado,kombax_acceso_estado,kombax_acceso_modo) values('${urbanAdult}','${urbanClub}',null,'DEMO','Adult',current_date-interval '30 years','activo','sin_activar',null);
 insert into public.socios(id,club_id,perfil_id,nombre,apellidos,fecha_nacimiento,estado,kombax_acceso_estado,kombax_acceso_modo)
 select ('10000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'${urbanClub}',null,'DEMO','Menor',current_date-interval '13 years','activo','sin_activar',null from generate_series(1802,1814) n;`);
 const uRows=()=>q(`select public.kx_club_fighter_roster_v1('${urbanClub}','') v`);
 const uPrepare=(name='DEMO deportivo',s=urbanAdult)=>q(`select public.kx_club_fighter_prepare_v1('${urbanClub}','${s}','${name}') v`);
 const uGrant=()=>q(`select public.kx_club_fighter_manager_grant_v1('${urbanClub}','${urbanAdult}') v`);
 const uRow=async()=> (await uRows()).find(x=>x.id===urbanAdult);
 await as(mgr);eq((await uRows()).length,14);eq((await uRows()).filter(x=>x.eligibility==='minor'&&!x.can_propose).length,13);
 eq((await uRow()).eligibility,'link_required');eq((await uRow()).publication_ready,false);eq((await uRow()).can_propose,true);
 const uDraft=await uPrepare();eq(!!uDraft,true);eq((await uRow()).draft_id,uDraft);eq((await uRow()).revision,1);
 eq(await uPrepare(),uDraft);eq((await uRow()).revision,1);eq((await uGrant()).eligible,false);eq((await uGrant()).ready,false);
 await assert.rejects(uPrepare('DEMO menor',urbanMinor),/NOT_AUTHORIZED/);checks++;
 // Linked only in the roster is not a completed canonical student membership.
 await e(`reset role;update public.socios set perfil_id='${urbanAccount}',kombax_acceso_estado='activo',kombax_acceso_modo='alumno' where id='${urbanAdult}'`);
 await as(mgr);eq((await uRow()).can_edit,false);await assert.rejects(uPrepare('DEMO cambio'),/DRAFT_LINK_CHANGED/);checks++;
 await e(`reset role;insert into public.miembros_club(club_id,perfil_id,rol,activo) values('${urbanClub}','${urbanAccount}','alumno',true);
 insert into public.socios(id,club_id,perfil_id,nombre,apellidos,fecha_nacimiento,estado,kombax_acceso_estado,kombax_acceso_modo) values('${id(1819)}','${urbanClub}','${urbanAccount}','DEMO','Duplicado',current_date-interval '30 years','activo','activo','alumno')`);
 await as(mgr);eq((await uRow()).can_edit,false);await assert.rejects(uPrepare('DEMO cambio'),/DRAFT_LINK_CHANGED/);checks++;
 await e(`reset role;delete from public.socios where id='${id(1819)}'`);
 await as(mgr);eq((await uRow()).can_edit,true);eq(await uPrepare('DEMO cambio'),uDraft);eq((await uRow()).revision,2);eq((await uRow()).proposed_name,'DEMO cambio');
 eq(await uPrepare('DEMO cambio'),uDraft);eq((await uRow()).revision,2);
 eq((await uGrant()).eligible,true);eq((await uGrant()).ready,false);eq((await uRow()).publication_ready,false); // identity not yet verified
 await e(`reset role;insert into public.perfiles_kombax_directos values('${id(1821)}','${urbanAccount}','competidor',true,'activo','normal','verificado',current_date-interval '30 years','DEMO SPORT')`);
 await as(mgr);eq((await uGrant()).ready,true);eq((await uGrant()).active,false);eq((await uRow()).publication_ready,true);
 await e(`reset role;update public.miembros_club set activo=false where club_id='${urbanClub}' and perfil_id='${urbanAccount}' and rol='alumno'`);
 await as(mgr);eq((await uRow()).can_edit,false);await assert.rejects(uPrepare('DEMO revoked'),/DRAFT_LINK_CHANGED/);checks++;
 await e(`reset role;update public.socios set perfil_id='${other}' where id='${urbanAdult}'`);
 await as(mgr);eq((await uRow()).can_edit,false);await assert.rejects(uPrepare('DEMO rebound'),/DRAFT_LINK_CHANGED/);checks++;
 eq(await q(`select public.kx_club_fighter_cancel_v1('${urbanClub}','${uDraft}') v`),true);
 eq((await uRow()).can_propose,false);await assert.rejects(uPrepare('DEMO reopen rebound'),/DRAFT_LINK_CHANGED/);checks++;
 // Even a rebound row cannot move the old draft, and there is no public athlete/grant.
 await e('reset role');eq(await q(`select target_account::text v from kx_club_fighter_private.drafts where id='${uDraft}'`),urbanAccount);
 eq(await q(`select count(*)::int v from public.kx_sport_athletes_r280 where account_id='${urbanAccount}'`),0);
 eq(await q(`select count(*)::int v from kx_club_fighter_private.publication_grants where club_id='${urbanClub}'`),0);
 console.log('PASS Urban-shaped roster: 13 minors, one adult private draft, same ID and revision on verified linkage, ambiguous/revoked/rebound link rejected; no public card');

 await e(sql('supabase/deploy/directory_web_portrait_v1_REVIEW.sql'));
 await e('update kx_directory.web_portrait_gate_v1 set enabled=true');
 await e(sql('supabase/deploy/core_2027_club_fighter_portrait_20241_REVIEW.sql'));
 const [a,b,g,h,m]=invited;const version='club-directory-delegation-v1-20261226';
 const accept=(x,allow)=>`select public.kx_club_fighter_accept_invitation_v1('${x.code}','${notice}','${policy}',true,false,false,'${id(950)}','${privacyHash}',${allow},'${version}') v`;
 const getGrant=(club,socio)=>q(`select public.kx_club_fighter_manager_grant_v1('${club}','${socio}') v`);
 const publish=(s,grant,name='DEMO deportivo')=>q(`select public.kx_club_fighter_publish_v1('${C}','${s}','${grant.id}',${grant.revision},'${name}',array['Boxeo','Judo'],'amateur',70) v`);
 const holderGrant=(club,socio)=>q(`select public.kx_club_fighter_grant_v1('${club}','${socio}','${version}',true) v`);
 const revoke=grant=>q(`select public.kx_club_fighter_revoke_v1('${grant.id}') v`);
 const card=slug=>q(`select public.kx_directory_profile_v2('${slug}') v`);
 await as(adult);await assert.rejects(holderGrant(C,sA),/DIRECTORY_DELEGATION_DISABLED/);checks++;
 await e('reset role');await e(sql('supabase/deploy/core_2027_club_fighter_delegation_activation_REVIEW.sql'));
 await as(a.u);eq((await q(accept(a,true))).directory_authorization,'authorized');
 await as(b.u);eq((await q(accept(b,false))).directory_authorization,'not_requested');
 await as(m.u);eq((await q(accept(m,true))).directory_authorization,'needs_review');
 await as(mgr);eq((await getGrant(C,a.s)).active,true);eq((await getGrant(C,b.s)).active,false);eq((await getGrant(C,m.s)).active,false);eq((await getGrant(C,a.s)).ready,false);
 // identity created by titular elsewhere, not by manager
 await e(`reset role;insert into public.perfiles_kombax_directos values('${id(990)}','${a.u}','competidor',true,'activo','normal','verificado',current_date-interval '30 years','DEMO A'),('${id(991)}','${b.u}','competidor',true,'activo','normal','verificado',current_date-interval '30 years','DEMO B');`);
 await as(mgr);const ga=await getGrant(C,a.s);eq(ga.ready,true);const first=await publish(a.s,ga);
 await as(other);await assert.rejects(publish(a.s,ga),/NOT_AUTHORIZED/);checks++;
 await as(mgr);await assert.rejects(publish(a.s,ga),/DIRECTORY_DELEGATION_REQUIRED/);checks++;
 const ga2=await getGrant(C,a.s),second=await publish(a.s,ga2,'DEMO editado');eq(first.id,second.id);eq(first.slug,second.slug);
 await as(other,'anon');const publicCard=await card(first.slug);eq(publicCard.public_name,'DEMO editado');eq(publicCard.full_card.disciplines,['Boxeo','Judo']);eq(publicCard.full_card.age,null);eq(publicCard.full_card.fights,null);eq(publicCard.full_card.history,null);eq(publicCard.full_card.licenses,[]);eq(publicCard.google_indexable,false);eq(publicCard.matching_available,false);
 // Delegation grants card only; photo remains a separate explicit adult-holder action.
 const ownPhotoStatus=()=>q(`select public.kx_directory_web_portrait_status_v1('${id(990)}') v`);
 const publicPhoto=slug=>q(`select public.kx_directory_web_portrait_v1('${slug}') v`);
 eq(await publicPhoto(first.slug),null);await as(mgr);eq((await ownPhotoStatus()).eligible,false);
 await as(a.u);const ps=await ownPhotoStatus();eq(ps.eligible,true);eq(ps.present,false);
 const writePhoto=(actor,st)=>q(`select public.kx_directory_web_portrait_save_v1('${actor}','${uidSession(actor)}','${id(990)}','${st.publication_at}',null,'/9j/2Q==','directory-web-photo-v1') v`);
 await assert.rejects(writePhoto(a.u,ps),/permission denied/);checks++;
 await as(mgr,'service_role');await assert.rejects(writePhoto(mgr,ps),/PORTRAIT_UNAVAILABLE/);checks++;
 await as(a.u,'service_role');eq(await writePhoto(a.u,ps),true);await as(other,'anon');eq(await publicPhoto(first.slug),'/9j/2Q==');
 await e('reset role');await e(sql('supabase/deploy/core_2027_club_fighter_delegation_deactivation_REVIEW.sql'));await as(mgr);await assert.rejects(publish(a.s,ga2),/DIRECTORY_DELEGATION_DISABLED/);checks++;
 await as(a.u);eq(await revoke(ga2),true);await as(other,'anon');eq(await card(first.slug),null);eq(await publicPhoto(first.slug),null);
 await e('reset role');await e(sql('supabase/deploy/core_2027_club_fighter_delegation_activation_REVIEW.sql'));
 await as(mgr);await assert.rejects(publish(a.s,ga2),/DIRECTORY_DELEGATION_REQUIRED/);checks++;
 // Existing signed club document can be attested by manager, not fabricated by issuing.
 const doc=id(992),recorded=id(983),recordedUser=id(981);await e(`reset role;insert into public.documentos_socios values('${doc}','${C}','${recorded}','autorizacion','vigente','activo',current_date),('${id(986)}','${C}','${b.s}','autorizacion','vigente','activo',current_date);`);
 await as(mgr);const attest=()=>q(`select public.kx_club_fighter_attest_v1('${C}','${recorded}','${doc}','${version}',true) v`);
 await assert.rejects(q(`select public.kx_club_fighter_attest_v1('${C}','${b.s}','${id(986)}','${version}',true) v`),/DIRECTORY_HOLDER_REAUTHORIZE/);checks++;
 eq(!!(await attest()),true);const gb=await getGrant(C,recorded);eq(gb.source,'document_attested');const pubB=await publish(recorded,gb);
 {
 const sPhoto=()=>q(`select public.kx_club_fighter_portrait_status_20241('${C}','${recorded}') v`), attPhoto=(ok=true)=>q(`select public.kx_club_fighter_portrait_attest_20241('${C}','${recorded}','${gb.id}',${ok}) v`);
 eq((await sPhoto()).enabled,false);await deny(`select public.kx_club_fighter_portrait_attest_20241('${C}','${recorded}','${gb.id}',true) v`,/CLUB_PORTRAIT_FORBIDDEN/);
 await e('reset role;update kx_club_fighter_private.portrait_config_20241 set enabled=true');await as(mgr);eq((await sPhoto()).eligible,true);eq((await sPhoto()).attested,false);await assert.rejects(attPhoto(false),/CLUB_PORTRAIT_FORBIDDEN/);checks++;
 await as(mgrB);await assert.rejects(attPhoto(),/CLUB_PORTRAIT_FORBIDDEN/);checks++;await as(mgr);const p=await attPhoto();eq(p.attested,true);eq(p.present,false);
 const writeClubPhoto=(actor=mgr,rev=p.revision,club=C,sess=uidSession(actor))=>q(`select public.kx_club_fighter_portrait_save_20241('${actor}','${sess}','${club}','${recorded}','${gb.id}','${p.publication_at}','${rev}','/9j/2Q==') v`);
 await assert.rejects(writeClubPhoto(),/permission denied/);checks++;await as(mgrB,'service_role');await assert.rejects(writeClubPhoto(mgrB),/CLUB_PORTRAIT_FORBIDDEN/);checks++;await as(mgr,'service_role');await assert.rejects(writeClubPhoto(mgr,p.revision,C,id(999)),/CLUB_PORTRAIT_FORBIDDEN/);checks++;
 eq(await writeClubPhoto(),true);await assert.rejects(writeClubPhoto(),/CLUB_PORTRAIT_STALE/);checks++;await as(mgr);const after=await sPhoto();eq(after.present,true);await as(other,'anon');eq(await publicPhoto(pubB.slug),'/9j/2Q==');await assert.rejects(q('select count(*) v from kx_club_fighter_private.portrait_20241'),/permission denied/);checks++;
 await as(recordedUser);const visible=await q(`select public.kx_directory_web_portrait_status_v1('${id(985)}') v`);eq(visible.present,true);await q(`select public.kx_directory_web_portrait_remove_v1('${id(985)}') v`);await as(other,'anon');eq(await publicPhoto(pubB.slug),null);await as(mgr);eq((await sPhoto()).revoked,true);await assert.rejects(attPhoto(),/CLUB_PORTRAIT_FORBIDDEN/);checks++;
 console.log('PASS club portrait: feature gate, exact written scope, cross-club/session denial, service-only save, stale retry, anonymous photo and holder withdrawal');
 }

 await e(`reset role;update public.documentos_socios set estado='archivado' where id='${doc}';`);
 await as(other,'anon');eq(await card(pubB.slug),null);await as(mgr);await assert.rejects(attest(),/DIRECTORY_HOLDER_REAUTHORIZE|DIRECTORY_DOCUMENT_REQUIRED/);checks++;
 // Authority can only be renewed by holder and exact active member.
 await as(recordedUser);eq(!!(await holderGrant(C,recorded)),true);await as(mgr);let gb2=await getGrant(C,recorded);const pubB2=await publish(recorded,gb2);
 await e(`reset role;update public.socios set kombax_acceso_estado='sin_activar' where id='${recorded}';`);await as(other,'anon');eq(await card(pubB2.slug),null);
 await as(mgr);await assert.rejects(publish(recorded,gb2),/NOT_AUTHORIZED|DIRECTORY_DELEGATION_REQUIRED/);checks++;


 // External paperwork, no file and no documentos_socios fake reference; expiry verified by query.
 const external=id(982),externalUser=id(980),extRef=id(987);
 const ext=(ref=extRef,signed='current_date',until='null',allow=true,socio=external)=>q(`select public.kx_club_fighter_external_attest_v1('${C}','${socio}','${ref}',${signed},${until},'${version}',${allow}) v`);
 await as(other);await assert.rejects(ext(),/NOT_AUTHORIZED/);checks++;
 await as(mgr);await assert.rejects(ext(extRef,'current_date+1'),/DIRECTORY_DOCUMENT_REQUIRED/);checks++;
 await assert.rejects(ext(extRef,'current_date-400'),/DIRECTORY_DOCUMENT_REQUIRED/);checks++;
 await assert.rejects(ext(extRef,'current_date','current_date+400'),/DIRECTORY_DOCUMENT_REQUIRED/);checks++;
 await assert.rejects(ext(extRef,'current_date','null',false),/DIRECTORY_DELEGATION_NOTICE_REQUIRED/);checks++;
 await assert.rejects(ext(id(988),'current_date','null',true,b.s),/DIRECTORY_HOLDER_REAUTHORIZE/);checks++;
 const extId=await ext(extRef,'current_date','current_date');eq(!!extId,true);
 const ge=await getGrant(C,external);eq(ge.source,'external_document_attested');await assert.rejects(ext(extRef,'current_date','null',true,sA),/DIRECTORY_DOCUMENT_REQUIRED/);checks++;const pe=await publish(external,ge);
 await as(other,'authenticated');eq(!!(await q(`select public.kx_sport_card_extensions_r280('${pe.id}') v`)),true);
 // An independently opted-in photo ceases to be public when delegated evidence expires.
 await e(`reset role;insert into auth.sessions values('${uidSession(externalUser)}','${externalUser}',null) on conflict do nothing`);
 await as(externalUser);const externalPhotoStatus=await q(`select public.kx_directory_web_portrait_status_v1('${id(984)}') v`);eq(externalPhotoStatus.eligible,true);
 await as(externalUser,'service_role');eq(await q(`select public.kx_directory_web_portrait_save_v1('${externalUser}','${uidSession(externalUser)}','${id(984)}','${externalPhotoStatus.publication_at}',null,'/9j/2Q==','directory-web-photo-v1') v`),true);
 await as(other,'anon');eq(await publicPhoto(pe.slug),'/9j/2Q==');
 // Simulate an already-expired historic grant without mutating production/time source.
 await e(`reset role;update kx_club_fighter_private.publication_grants set document_date=current_date-365,evidence_valid_until=current_date-1 where id='${extId}';`);
 await as(other,'anon');eq(await card(pe.slug),null);eq(await publicPhoto(pe.slug),null);await as(other,'authenticated');eq(await q(`select public.kx_sport_card_extensions_r280('${pe.id}') v`),null);eq((await q(`select public.kx_sport_catalog_geo_r280('DEMO deportivo') v`)).some(x=>x?.id===pe.id),false);
 await as(mgr);await assert.rejects(publish(external,ge),/DIRECTORY_DELEGATION_REQUIRED/);checks++;
 await assert.rejects(ext(),/DIRECTORY_ALREADY_DELEGATED/);checks++;
 await as(externalUser);eq(await revoke(ge),true);await as(mgr);await assert.rejects(ext(id(989)),/DIRECTORY_HOLDER_REAUTHORIZE/);checks++;
 await e('reset role');eq(await q(`select count(*)::int v from public.documentos_socios where id='${extRef}'`),0);
 eq(await q(`select count(*)::int v from kx_club_card_private.consents where socio_id='${external}'`),0);
 // A private personal card with hidden results cannot be published by club delegation.
 await e(`reset role;insert into public.perfiles_kombax_directos values('${id(993)}','${adult}','competidor',true,'activo','normal','verificado',current_date-interval '30 years','DEMO existing');insert into public.kx_sport_athletes_r280(account_id,competitor_id,display_name,visible,fights) values('${adult}','${id(993)}','DEMO private',false,15);`);
 await as(adult);eq(!!(await holderGrant(C,sA)),true);await as(mgr);const gp=await getGrant(C,sA);await assert.rejects(publish(sA,gp),/DIRECTORY_HOLDER_REVIEW_REQUIRED/);checks++;
 await e('reset role');eq(await q(`select visible v from public.kx_sport_athletes_r280 where account_id='${adult}'`),false);
 // Explicit owner replacement preserves their own independent public content when the old grant is withdrawn.
 await as(a.u);eq(!!(await holderGrant(C,a.s)),true);await as(mgr);const ga3=await getGrant(C,a.s);const pa3=await publish(a.s,ga3);
 await as(a.u);const own=await q(`select public.kx_sport_save_publish_v3('${id(990)}','DEMO titular','',true,false,4,3,1,0,false,false,false,'professional','DEMO club',null,array['Judo'],false,false,true,'Judo',75,'directory-public-v3-20261226') v`);
 eq(own.slug,pa3.slug);eq(await revoke(ga3),false);await as(other,'anon');const ownCard=await card(own.slug);eq(ownCard.public_name,'DEMO titular');eq(ownCard.full_card.fights,4);
 await as(mgr);await assert.rejects(publish(a.s,ga3),/DIRECTORY_DELEGATION_REQUIRED/);checks++;
 const clubChecks=checks;
 // Federation is a separate authority, never a club grant. This fixture uses only synthetic accounts and exact r280 licences.
 await e('reset role');
 await e(`create table public.kombax_federation_team_v200(id uuid primary key default gen_random_uuid(),federation_profile_id uuid,perfil_id uuid,role_code text,status text,accepted_at timestamptz,revoked_at timestamptz);
 create table public.kombax_federation_role_capabilities_v200(role_code text,capability_key text,primary key(role_code,capability_key));insert into kombax_federation_role_capabilities_v200 values('presidencia','federation.licenses.approve'),('secretaria','federation.licenses.approve'),('coordinacion','federation.licenses.review');
 `);
 const f1=id(1101),f2=id(1102),fOwner=id(1103),fOther=id(1104),fSecretary=id(1105),fCoach=id(1106),fedRole=id(1107);
 const fTargets=[0,1,2,3,4,5,6,7,8,9,10,11,12].map(i=>({u:id(1200+i),p:id(1300+i),ath:id(1400+i),lic:id(1500+i),ref:id(1600+i)}));
 for(const u of [fOwner,fOther,fSecretary,fCoach,...fTargets.map(x=>x.u)])await e(`insert into auth.users(id,email_confirmed_at,is_anonymous) values('${u}',now(),false);insert into perfiles values('${u}','DEMO','QA');insert into kombax_account_private_r117 values('${u}',current_date-interval '30 years');`);
 await e(`insert into perfiles_kombax_directos values('${f1}','${fOwner}','federacion',true,'activo','normal','verificado',null,'DEMO Federación A'),('${f2}','${fOther}','federacion',true,'activo','normal','verificado',null,'DEMO Federación B');
 insert into kombax_federation_team_v200 values('${fedRole}','${f1}','${fSecretary}','secretaria','active',now(),null),('${id(1108)}','${f1}','${fCoach}','coordinacion','active',now(),null);`);
 for(const [i,t] of fTargets.entries()){
 await e(`insert into perfiles_kombax_directos values('${t.p}','${t.u}','competidor',true,'activo','normal','verificado',current_date-interval '${i===1?17:30} years','DEMO Federation fighter ${i}');
 insert into kx_sport_athletes_r280(id,account_id,competitor_id,display_name,zone,visible,social_opt_in,fights,wins,losses,draws,competition_level,declared_disciplines) values('${t.ath}','${t.u}','${t.p}','DEMO Federation fighter ${i}','PRIVATE ZONE',${i!==2},true,10,7,2,1,'professional',array['Boxeo','PRIVATE DISCIPLINE']);
 insert into kx_sport_licenses_r280(id,athlete_id,issuer_id,external_ref,discipline,category,season,kind,valid_from,valid_until,status) values('${t.lic}','${t.ath}','${i===3?f2:f1}','PRIVATE-LICENSE-${i}','Boxeo','70kg','DEMO','competitor',current_date-30,${i===4?'current_date-1':'current_date+90'},'verified');`);
 }
 await e(`update kombax_account_private_r117 set fecha_nacimiento=current_date-interval '17 years' where perfil_id='${fTargets[1].u}'`);
 await e(sql('supabase/deploy/core_2027_federation_fighter_delegation_REVIEW.sql'));
 const att=(t,fd=f1,ref=t.ref,signed='current_date',until='null',allow=true)=>q(`select public.kx_federation_directory_attest_v1('${fd}','${t.p}','${t.lic}','${ref}',${signed},${until},'federation-directory-document-v1',${allow}) v`);
 const stat=(t,fd=f1)=>q(`select public.kx_federation_directory_status_v1('${fd}','${t.p}','${t.lic}') v`);
 const fedPub=(t,g,fd=f1,rev=g.revision,weight=70)=>q(`select public.kx_federation_directory_publish_v1('${fd}','${t.p}','${t.lic}','${g.id}',${rev},${weight}) v`);
 const fedRevoke=g=>q(`select public.kx_federation_directory_revoke_v1('${g.id}') v`);
 const fedSearch=slug=>q(`select count(*)::int v from public.kx_directory_search_v1(p_slug=>'${slug}')`);
 const [valid,minor,privateCard,mismatch,expired,roleRevoke,sourceRevoke,takeover,documentExpiry,disciplineChange,clubFirst,fedFirst,pendingTakeover]=fTargets;
 // Verify the exact pre-existing personal projection and revoked club projection after the federation migration.
 await as('', 'anon','');eq(await fedSearch(own.slug),1);eq((await card(own.slug)).full_card.fights,4);eq((await card(own.slug)).representation_source,'self_reported');eq(await fedSearch(pubB2.slug),0);

 await as(fOwner);await deny(`select public.kx_federation_directory_attest_v1('${f1}','${valid.p}','${valid.lic}','${valid.ref}',current_date,null,'federation-directory-document-v1',true)`,/FED_DIRECTORY_DISABLED/);
 await e('reset role');await e(sql('supabase/deploy/core_2027_federation_fighter_delegation_activation_REVIEW.sql'));
 await as(fOther);await assert.rejects(att(valid),/NOT_AUTHORIZED/);checks++;
 await as(fCoach);await assert.rejects(att(valid),/NOT_AUTHORIZED/);checks++;
 await as(fOwner);
 for(const t of [minor,privateCard,mismatch,expired]){await assert.rejects(att(t),/FED_DIRECTORY_ELIGIBILITY_REQUIRED/);checks++;}
 await assert.rejects(att(valid,f1,valid.ref,'current_date+1'),/FED_DIRECTORY_DOCUMENT_REQUIRED/);checks++;
 await assert.rejects(att(valid,f1,valid.ref,'current_date','current_date+365'),/FED_DIRECTORY_DOCUMENT_REQUIRED/);checks++;
 await assert.rejects(att(valid,f1,valid.ref,'current_date','null',false),/FED_DIRECTORY_NOTICE_REQUIRED/);checks++;
 const fid=await att(valid);eq(await att(valid),fid);const fg=await stat(valid);eq(fg.active,true);eq(fg.published,false);eq(fg.reason,'ready');
 await as('', 'anon','');eq(await q(`select count(*)::int v from public.kx_directory_search_v1(p_query=>'DEMO Federation fighter 0')`),0);
 await deny(`select * from kx_fed_directory_private.grants`,/permission denied/);
 await deny(`select public.kx_federation_directory_publish_v1('${f1}','${valid.p}','${valid.lic}','${fg.id}',${fg.revision},70)`,/permission denied/);
 await as(fOther);await assert.rejects(fedPub(valid,fg),/NOT_AUTHORIZED/);checks++;
 await as(fOwner);const pubF=await fedPub(valid,fg);await assert.rejects(fedPub(valid,fg),/FED_DIRECTORY_GRANT_REQUIRED/);checks++;
 await as('', 'anon','');eq(await fedSearch(pubF.slug),1);const fc=await card(pubF.slug);eq(fc.representation_source,'federation_confirmed');eq(fc.public_name,'DEMO Federation fighter 0');eq(fc.issuer,'DEMO Federación A');eq(fc.training_region,null);eq(fc.public_club,null);eq(fc.full_card.disciplines,['Boxeo']);eq(fc.full_card.fights,null);eq(fc.full_card.age,null);eq(fc.full_card.history,null);eq(fc.full_card.licenses,[]);eq(fc.google_indexable,false);eq(fc.matching_available,false);eq(await publicPhoto(pubF.slug),null);assert.ok(!JSON.stringify(fc).includes('PRIVATE'));checks++;
 await e('reset role');await e(sql('supabase/deploy/core_2027_federation_fighter_delegation_deactivation_REVIEW.sql'));
 await as(fOwner);await assert.rejects(fedPub(valid,fg),/FED_DIRECTORY_DISABLED/);checks++;
 await as('', 'anon','');eq(await fedSearch(pubF.slug),1);
 await e(`reset role;insert into auth.sessions values('${uidSession(valid.u)}','${valid.u}',null) on conflict do nothing`);
 await as(valid.u);eq((await q('select public.kx_federation_directory_mine_v1() v')).length,1);
 const fedPhoto=await q(`select public.kx_directory_web_portrait_status_v1('${valid.p}') v`);eq(fedPhoto.eligible,true);eq(fedPhoto.present,false);
 await as(fOwner,'service_role');await assert.rejects(q(`select public.kx_directory_web_portrait_save_v1('${fOwner}','${uidSession(valid.u)}','${valid.p}','${fedPhoto.publication_at}',null,'/9j/2Q==','directory-web-photo-v1') v`),/PORTRAIT_UNAVAILABLE/);checks++;
 await as(valid.u,'service_role');eq(await q(`select public.kx_directory_web_portrait_save_v1('${valid.u}','${uidSession(valid.u)}','${valid.p}','${fedPhoto.publication_at}',null,'/9j/2Q==','directory-web-photo-v1') v`),true);
 await as('', 'anon','');eq(await publicPhoto(pubF.slug),'/9j/2Q==');await as(valid.u);eq(await fedRevoke(fg),true);await as('', 'anon','');eq(await card(pubF.slug),null);eq(await fedSearch(pubF.slug),0);eq(await publicPhoto(pubF.slug),null);
 await e('reset role');await e(sql('supabase/deploy/core_2027_federation_fighter_delegation_activation_REVIEW.sql'));await as(fOwner);await assert.rejects(att(valid),/FED_DIRECTORY_HOLDER_REVIEW_REQUIRED/);checks++;eq((await stat(valid)).reason,'holder_review_required');
 // Revoking the grant does not alter the athlete's own existing authenticated card.
 await e('reset role');eq(await q(`select visible v from kx_sport_athletes_r280 where id='${valid.ath}'`),true);
 // Authority revoked: read denies immediately and cannot silently reactivate when role is restored.
 await as(fSecretary);await att(roleRevoke);const gr=await stat(roleRevoke),pr=await fedPub(roleRevoke,gr);
 await e(`reset role;update kombax_federation_team_v200 set status='revoked',revoked_at=now() where id='${fedRole}'`);
 await as('', 'anon','');eq(await card(pr.slug),null);eq(await fedSearch(pr.slug),0);
 await e(`reset role;update kombax_federation_team_v200 set status='active',revoked_at=null where id='${fedRole}'`);
 await as(fSecretary);await assert.rejects(att(roleRevoke),/FED_DIRECTORY_HOLDER_REVIEW_REQUIRED/);checks++;
 // License revoked, even if subsequently restored, cannot resurrect the projection.
 await as(fOwner);await att(sourceRevoke);const gs=await stat(sourceRevoke),psrc=await fedPub(sourceRevoke,gs);
 await e(`reset role;update kx_sport_licenses_r280 set status='revoked' where id='${sourceRevoke.lic}'`);
 await as('', 'anon','');eq(await card(psrc.slug),null);eq(await fedSearch(psrc.slug),0);eq(await publicPhoto(psrc.slug),null);
 await e(`reset role;update kx_sport_licenses_r280 set status='verified' where id='${sourceRevoke.lic}'`);
 await as(fOwner);await assert.rejects(att(sourceRevoke),/FED_DIRECTORY_HOLDER_REVIEW_REQUIRED/);checks++;
 // Holder can take over, preserving the slug but revoking only the federation grant.
 await att(takeover);const gt=await stat(takeover),pt=await fedPub(takeover,gt);
 await as(takeover.u);const selfFed=await q(`select public.kx_sport_save_publish_v3('${takeover.p}','DEMO titular federado','',true,false,4,3,1,0,false,false,false,'professional',null,null,array['Boxeo'],false,false,false,null,null,'directory-public-v3-20261226') v`);
 eq(selfFed.slug,pt.slug);eq(await fedRevoke(gt),false);
 await as('', 'anon','');eq((await card(pt.slug)).public_name,'DEMO titular federado');eq((await card(pt.slug)).full_card.fights,4);
 await as(fOwner);await assert.rejects(fedPub(takeover,gt),/FED_DIRECTORY_GRANT_REQUIRED/);checks++;
 // A stale documentary expiry also hides without a cron job.
 await att(documentExpiry);const gd=await stat(documentExpiry),pd=await fedPub(documentExpiry,gd);
 await e(`reset role;update kx_fed_directory_private.grants set signed_on=current_date-20,valid_until=current_date-1 where id='${gd.id}'`);
 await as('', 'anon','');eq(await card(pd.slug),null);eq(await fedSearch(pd.slug),0);
 await as(fOwner);await assert.rejects(fedPub(documentExpiry,gd),/FED_DIRECTORY_GRANT_REQUIRED/);checks++;
 await att(disciplineChange);const gx=await stat(disciplineChange),px=await fedPub(disciplineChange,gx,f1,gx.revision,'null');
 await as('', 'anon','');eq(await q(`select count(*)::int v from public.kx_directory_search_v1(p_slug=>'${px.slug}',p_discipline=>'Boxeo')`),1);
 eq(await q(`select count(*)::int v from public.kx_directory_search_v1(p_slug=>'${px.slug}',p_discipline=>'PRIVATE DISCIPLINE')`),0);
 await e(`reset role;update kx_sport_licenses_r280 set discipline='Judo' where id='${disciplineChange.lic}'`);
 await as('', 'anon','');eq(await card(px.slug),null);
 await e(`reset role;update kx_sport_licenses_r280 set discipline='Boxeo' where id='${disciplineChange.lic}'`);
 await as(fOwner);await assert.rejects(att(disciplineChange),/FED_DIRECTORY_HOLDER_REVIEW_REQUIRED/);checks++;
  // Cross-organisation grant exclusivity, checked after the same account lock.
 await e(`reset role;insert into socios(id,club_id,perfil_id,nombre,apellidos,fecha_nacimiento,estado,kombax_acceso_estado,kombax_acceso_modo) values('${id(1700)}','${C}','${clubFirst.u}','DEMO','Club first',current_date-interval '30 years','activo','activo','alumno'),('${id(1701)}','${C}','${fedFirst.u}','DEMO','Fed first',current_date-interval '30 years','activo','activo','alumno')`);
 await as(clubFirst.u);eq(!!(await holderGrant(C,id(1700))),true);await as(fOwner);await assert.rejects(att(clubFirst),/FED_DIRECTORY_HOLDER_REVIEW_REQUIRED/);checks++;
 // A fresh club publication after the federation migration still works through the original exact RPC.
 await as(mgr);const clubAfterFed=await getGrant(C,id(1700));const projectedClub=await publish(id(1700),clubAfterFed,'DEMO club after federation');
 await as('', 'anon','');eq(await fedSearch(projectedClub.slug),1);const afterClubCard=await card(projectedClub.slug);eq(afterClubCard.representation_source,'club_confirmed');eq(afterClubCard.full_card.disciplines,['Boxeo','Judo']);eq(afterClubCard.full_card.fights,null);
 await as(clubFirst.u);eq(await revoke(clubAfterFed),true);await as('', 'anon','');eq(await fedSearch(projectedClub.slug),0);
 await as(fOwner);

 await att(fedFirst);await as(fedFirst.u);await assert.rejects(holderGrant(C,id(1701)),/DIRECTORY_ALREADY_DELEGATED/);checks++;
 await as(fOwner);await att(pendingTakeover);const gpnd=await stat(pendingTakeover);
 await as(pendingTakeover.u);const fromPending=await q(`select public.kx_sport_save_publish_v3('${pendingTakeover.p}','DEMO titular pendiente','',true,false,2,2,0,0,false,false,false,'professional',null,null,array['Boxeo'],false,false,false,null,null,'directory-public-v3-20261226') v`);
 eq(await fedRevoke(gpnd),false);await as('', 'anon','');eq((await card(fromPending.slug)).full_card.fights,2);await as(fOwner);eq((await stat(pendingTakeover)).reason,'holder_review_required');
  await as(fOwner,'service_role');await deny(`select public.kx_federation_directory_status_v1('${f1}','${fedFirst.p}','${fedFirst.lic}')`,/permission denied/);
 await as('', 'anon','');await deny(`select public.kx_federation_directory_mine_v1()`,/permission denied/);
  console.log('RESULT '+clubChecks+' PASS exact existing directory, proposal, onboarding, club delegation; '+(checks-clubChecks)+' PASS separate federation delegation');

}finally{await db.close();}
