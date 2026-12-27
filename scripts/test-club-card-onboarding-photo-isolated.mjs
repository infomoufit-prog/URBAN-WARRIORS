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
 await e(sql('supabase/deploy/core_2027_club_fighter_delegation_activation_REVIEW.sql'));
 await e('update kx_club_card_private.config set documentary_enabled=true');
 const [a,b,g,h,m]=invited;
 const version='club-directory-delegation-v1-20261226',photoVersion='club-link-photo-20226-v2';
 const info=x=>`select public.kx_club_card_onboarding_info_v2('${x.code}') v`;
 const params=(x,hash,card=true,print=true,photo=true,photoPrint=true,dir=false,pub=false)=>`select public.kx_club_card_accept_invitation_v2('${x.code}','${notice}','${policy}',true,${card},${print},'${id(950)}','${privacyHash}',${dir},'${version}','${photoVersion}','${hash}',${photo},${photoPrint},${pub}) v`;
 const status=(club,socio)=>`select public.kx_club_card_portrait_permission_status_v2('${club}','${socio}') v`;
 const minePhoto='select public.kx_club_card_photo_choices_mine_v2() v';
 const revoke=(x,scope)=>`select public.kx_club_card_photo_choice_withdraw_v2('${x.i}','${scope}') v`;
 await as(a.u);const ia=await q(info(a));const hash=ia.photo_digest;eq(hash.length,64);eq(ia.photo_version,photoVersion);
 await deny(info(b),/INVITATION_INVALID/);await deny(params(a,'0'.repeat(64)),/PHOTO_ONBOARDING_INVALID/);
 await deny(params(a,hash,false,false,true,false),/PHOTO_ONBOARDING_INVALID/);await deny(params(a,hash,true,false,true,true),/PHOTO_ONBOARDING_INVALID/);
 await deny(params(a,hash,true,true,true,true,false,true),/PHOTO_ONBOARDING_INVALID/);
 const linked=await q(params(a,hash,true,true,true,true,true,true));eq(linked.photo_authorization,'authorized');eq(linked.directory_authorization,'authorized');eq(linked.public_image_intent,true);
 eq((await q(minePhoto)).length,1);eq((await q(minePhoto))[0].private_state,'authorized');eq((await q(minePhoto))[0].public_image_intent,true);await deny(params(a,hash),/INVITATION_INVALID/);
 await as(mgr);eq((await q(status(C,a.s))).approved,true);eq((await q(call('consent',C,a.s))).portrait_local_allowed,true);eq((await q(minePhoto)).length,0);
 const issued=await q(issue(C,a.s,a.en,0,id(1100)));expectRaw(issued);eq(issued.card.portrait_local_allowed,true);
 await as(mgrB);await deny(status(C,a.s));await deny(revoke(a,'private'));
 await as(b.u);eq((await q(params(b,hash,true,true,false,false))).photo_authorization,'not_requested');eq((await q(minePhoto))[0].private_state,'not_requested');
 await as(mgr);eq((await q(status(C,b.s))).can_record,false);eq((await q(status(C,b.s))).approved,false);
 await as(g.u);eq((await q(info(g))).mode,'guardian');eq((await q(params(g,hash))).photo_authorization,'pending_guardian');const gp=await q('select public.kx_club_card_onboarding_pending_v1(30,0) v');const gReq=gp.items[0].guardian_request_id;
 await as(mgr);eq((await q(status(C,g.s))).approved,false);await deny(issue(C,g.s,g.en,0,id(1101)),/CONSENT_REQUIRED/);
 await as(owner,'authenticated',uidSession(owner),'aal1');await deny(call('guardian_review',gReq,1,'approve',id(999),new Date(Date.now()+8640000*100).toISOString().slice(0,10),true));
 await as(owner);eq((await q(call('guardian_review',gReq,1,'approve',id(999),new Date(Date.now()+86400000*90).toISOString().slice(0,10),true))).state,'verified');
 await as(g.u);eq((await q(minePhoto))[0].private_state,'authorized');await as(mgr);eq((await q(status(C,g.s))).approved,true);eq((await q(call('consent',C,g.s))).portrait_local_allowed,true);
 await as(h.u);eq((await q(params(h,hash))).photo_authorization,'pending_guardian');const hp=await q('select public.kx_club_card_onboarding_pending_v1(30,0) v');const hReq=hp.items[0].guardian_request_id;eq(await q(revoke(h,'private')),true);
 await as(owner);eq((await q(call('guardian_review',hReq,1,'approve',id(998),new Date(Date.now()+86400000*90).toISOString().slice(0,10),true))).state,'verified');await as(mgr);eq((await q(status(C,h.s))).approved,false);eq((await q(status(C,h.s))).can_record,false);
 await as(m.u);eq((await q(info(m))).mode,'minor_requires_guardian');await deny(params(m,hash),/PHOTO_ONBOARDING_UNAVAILABLE/);await deny(params(m,hash,false,false,false,false,true,true),/PHOTO_ONBOARDING_UNAVAILABLE/);eq((await q(params(m,hash,false,false,false,false))).photo_authorization,'not_requested');
 await as(a.u);eq(await q(revoke(a,'public_intent')),true);eq((await q(minePhoto))[0].public_image_intent,false);eq((await q(status(C,a.s))).approved,true);
 await e('reset role;update kx_club_card_private.config set enabled=false');await as(a.u);eq(await q(revoke(a,'private')),true);eq((await q(minePhoto))[0].private_state,'withdrawn');eq(await q(revoke(a,'private')),true);
 await e('reset role;update kx_club_card_private.config set enabled=true');await as(mgr);eq((await q(status(C,a.s))).approved,false);eq((await q(status(C,a.s))).can_record,false);eq((await q(call('consent',C,a.s))).portrait_local_allowed,false);eq((await q(verify(C,issued.token))).valid,true);
 for(const role of ['anon','service_role']){await as(a.u,role);await deny(minePhoto,/permission denied/);await deny(info(a),/permission denied/);await deny(revoke(a,'private'),/permission denied/);}
 await as(a.u);await deny('select * from kx_club_card_onboarding_private.photo_choices_v2',/permission denied/);await deny(revoke(b,'private'));
 await e('reset role');eq(await q('select count(*)::int v from kx_club_card_onboarding_private.photo_choices_v2'),5);eq(await q("select count(*)::int v from kx_club_card_private.portrait_manager_permissions_v2 where state='approved'"),1);
 console.log('PASS '+checks+' exact invitation, private photo+print independent, adult/guardian/MFA, post-withdrawal denial, public intent not publication, QR intact, role and RLS assertions');
}finally{await db.close()}
