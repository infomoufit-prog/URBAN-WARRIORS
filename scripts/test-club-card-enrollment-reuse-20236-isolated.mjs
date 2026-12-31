import fs from 'node:fs';
import assert from 'node:assert/strict';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
import {assertClubCardContract} from './club-card-contract-assertions.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-enrollment-card-reuse'});
const identificationTest=process.env.KX_CLUB_CARD_IDENTIFICATION_TEST==='1';
let contracts=0;
const e=sql=>db.exec(sql),q=async(sql)=>{const value=(await db.query(sql)).rows[0].v; if(assertClubCardContract(sql,value))contracts++; return value;};
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++},deny=async(sql,pattern=/CLUB_CARD_|CLUB_PORTRAIT_|permission denied/)=>{await assert.rejects(()=>db.query(sql),pattern);checks++};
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

 await e(sql('supabase/deploy/core_2027_club_card_qr_persist_20235_REVIEW.sql'));
 await e(`alter table public.clubes add column cif text; alter table public.socios add column telefono text,add column email text,add column contacto_emergencia text,add column telefono_emergencia text,add column tarifa_id uuid;
 create table public.tarifas(id uuid,club_id uuid,nombre text,importe numeric,periodicidad text,matricula numeric);
 create schema if not exists kx_event_publication_private; create schema if not exists kx_fed_event_transfer_private;
 create function kx_event_publication_private.session_live() returns boolean language sql stable as $$select kx_club_card_private.session_valid()$$;
 create function kx_event_publication_private.owner_live() returns boolean language sql stable as $$select false$$;
 create function kx_fed_event_transfer_private.active_account(uuid) returns boolean language sql stable as $$select $1 is not null$$;`);
 await e(sql('supabase/deploy/core_2027_member_enrollment_sheet_20235_REVIEW.sql'));
 const settings={title:'DEMO',controller:'Club Demo',contact:'demo@example.invalid',address:'',terms:'Condiciones de prueba',retention:'Durante la relación de prueba',recipients:'Personal autorizado del club',fee:'',public_channels:'',guardian_expected:'Madre Demo'};
 const strokes=[[[.1,.2],[.4,.7],[.9,.2]]];let n=3010;
 const prepare=async(s)=>{const i=id(n++),tok=(n+'a'.repeat(64)).slice(0,64),hash=(await db.query("select encode(sha256(convert_to($1,'UTF8')),'hex') v",[tok])).rows[0].v;await as(mgr);const r=(await db.query('select public.app_kx_enrollment_sheet_prepare_20235($1,$2,$3,$4,$5::jsonb,true,true) v',[C,s,i,hash,JSON.stringify(settings)])).rows[0].v;return {r,tok,i};};
 const sign=async(x,name,rel,photo)=>{await as('','anon','');return (await db.query('select public.app_kx_enrollment_sheet_sign_20235($1,$2,$3,$4,true,true,$5,false,$6::jsonb,true) v',[x.tok,x.r.snapshot_hash,name,rel,photo,JSON.stringify(strokes)])).rows[0].v;};
 const old=await prepare(invited[4].s);await sign(old,'Madre Demo','madre',true);await e('reset role');await e(sql('supabase/deploy/core_2027_club_card_enrollment_reuse_20236_REVIEW.sql'));
 if(identificationTest){await e('alter table public.clubes add column telefono text');await e(sql('docs/review/private-club-card-identification-20248_REVIEW.sql'));}
 const pregate=await prepare(invited[0].s);eq(pregate.r.snapshot.version,'ES-20235.1');eq(pregate.r.snapshot.terms.includes('QR opaco'),false);await e('reset role');await e('update kx_enrollment_sheet_private.card_scope_gate_20236 set enabled=true');
 await e(`update kx_club_card_private.portrait_config_v1 set enabled=true;update kx_club_card_private.portrait_maintenance_config_v2 set enabled=true;insert into kx_club_card_private.portrait_maintenance_runs_v2(jti_hash,expires_at,finished_at,purged,failed,probe_required,probe_ok) values(repeat('a',64),now()+interval '5 minutes',now(),0,0,true,true)`);
 await e(sql('supabase/deploy/core_2027_club_card_roster_portrait_activation_REVIEW.sql'));
 const evidence=s=>call('enrollment_evidence',C,s),save=s=>call('save_from_enrollment',C,s,null,0,0,id(n++),false,'#123456','#abcdef');
 await as(mgr);eq((await q(evidence(invited[4].s))).available,false);await deny(save(invited[4].s));
 const a=invited[0],b=invited[1];
 await e('reset role');await e(sql('supabase/deploy/core_2027_enrollment_pending_signature_20236_REVIEW.sql'));await as(mgr);
 const pendingId=id(n++);const pending=(await db.query('select public.app_kx_enrollment_sheet_draft_20236($1,$2,$3,$4::jsonb,$5::uuid,true) v',[C,b.s,pendingId,JSON.stringify(settings),null])).rows[0].v;
 eq(pending.snapshot.version,'ES-20235.2');eq(pending.state,'pending');eq(pending.link_active,false);eq(pending.signer,null);eq(pending.evidence_hash,null);eq((await q(evidence(b.s))).available,false);await deny(save(b.s));
 const pa=await prepare(a.s);eq(pa.r.snapshot.version,'ES-20235.2');eq(pa.r.snapshot.terms.includes('QR opaco'),true);await sign(pa,'DEMO ALUMNO','titular',false);
 const pb=await prepare(b.s);await sign(pb,'DEMO ALUMNO','titular',true);
 await as(mgrB);await deny(evidence(a.s));await deny(save(a.s));await as(mgr);eq((await q(evidence(a.s))).photo,false);let card;if(identificationTest){await deny(`select public.kx_club_card_issue_identification_from_enrollment_20248('${C}','${a.s}',0,0,'${id(n++)}',false,'#123456','#abcdef','Boxeo') v`);await e('reset role;update kx_club_card_private.identification_config_20248 set enabled=true');await as(mgr);const req=id(n++);card=await q(`select public.kx_club_card_issue_identification_from_enrollment_20248('${C}','${a.s}',0,0,'${req}',false,'#123456','#abcdef','Boxeo') v`);eq((await q(`select public.kx_club_card_identification_status_20248('${C}','${a.s}','${card.card.card_id}',1) v`)).discipline,'Boxeo');await deny(`select public.kx_club_card_issue_identification_from_enrollment_20248('${C}','${a.s}',0,0,'${req}',false,'#123456','#abcdef','Muay Thai') v`);eq((await q(mine(C,a.s))).revision,1);}else card=await q(save(a.s));eq(card.token,null);eq((await q(call('consent',C,a.s))).state,'approved');eq((await q(call('portrait_permission_status',C,a.s).replace('_v1','_v2'))).approved,false);eq((await q(evidence(a.s))).photo_choice,'denied');
 card=await q(save(b.s));eq(card.token,null);eq((await q(call('portrait_permission_status',C,b.s).replace('_v1','_v2'))).approved,true);eq((await q(evidence(b.s))).photo_choice,'approved');const denial=await prepare(b.s);await sign(denial,'DEMO ALUMNO','titular',false);await as(mgr);eq((await q(call('portrait_permission_status',C,b.s).replace('_v1','_v2'))).approved,false);eq((await q(mine(C,b.s))).state,'active');eq((await q(evidence(b.s))).photo_choice,'denied');const positiveAgain=await prepare(b.s);await sign(positiveAgain,'DEMO ALUMNO','titular',true);await as(mgr);eq((await q(call('portrait_permission_status',C,b.s).replace('_v1','_v2'))).approved,false);eq((await q(evidence(b.s))).available,false);await deny(save(b.s));
 for(const c of [invited[2],invited[3]]){const p=await prepare(c.s);await sign(p,'Madre Demo','madre',c===invited[2]);await as(mgr);eq((await q(evidence(c.s))).photo,c===invited[2]);await q(save(c.s));}
 if(identificationTest){
  const {clubCardIdentification}=await import('../web/js/core/club-card-identification.js');
  const idStatus=(cl,s,card,rev)=>`select public.kx_club_card_identification_status_20248('${cl}','${s}',${card?`'${card}'`:'null'},${rev}) v`;
  const idSave=(cl,s,card,rev,exp,consent,d,mode,ref,ageOk,phone,phoneOk)=>{const a=[cl,s,card,rev,exp,consent,d,mode,ref,ageOk,phone,phoneOk];return `select public.kx_club_card_identification_save_20248(${a.map(v=>v===null?'null':typeof v==='string'?`'${v.replaceAll("'","''")}'`:String(v)).join(',')}) v`;};
  await e(`reset role;update public.clubes set telefono='+34 900 000 000' where id='${D}';update public.socios set telefono='+34 699 999 999',telefono_emergencia='+34 688 888 888' where id='${sB}'`);
  await as(adult);await q(decide(D,sB,0,true,true));await as(mgrB);let m=await q(idStatus(D,sB,null,0));eq(m.can_edit,true);eq(m.revision,0);eq(m.age,null);eq(m.phone_suggestion,'+34 900 000 000');eq(clubCardIdentification(m,{club:D,socio:sB,card:null,revision:0,consentVersion:1},{manager:true})?.can_edit,true);
  await deny(idSave(D,sB,null,0,0,1,'Boxeo','exact','DEMO ref',false,null,false));await deny(idSave(D,sB,null,0,0,1,'Boxeo','none',null,false,'+34 900 000 000',false));await deny(idSave(D,sB,null,0,0,1,'<script>','none',null,false,null,false));await deny(idSave(D,sB,null,0,0,1,'Boxeo','none',null,false,'1      2',true));
  m=await q(idSave(D,sB,null,0,0,1,'Muay Thai','range','DEMO ref',true,'+34 900 000 000',true));eq(m.age,'adult');eq(m.discipline,'Muay Thai');eq(m.revision,1);eq(m.institutional_phone,'+34 900 000 000');await deny(idSave(D,sB,null,0,0,1,'Judo','none',null,false,null,false));await deny(idSave(D,sB,null,0,1,2,'Judo','none',null,false,null,false));
  const plain=await q(call('save_simple',D,sB,null,0,0,id(n++),false,'#123456','#abcdef'));eq(plain.card.discipline,null);eq(plain.card.group,null);const cardId=plain.card.card_id;m=await q(idStatus(D,sB,cardId,1));eq(m.discipline,'Muay Thai');eq(m.revision,1);eq(m.card_id,cardId);
  await as(adult);const holder=await q(idStatus(D,sB,cardId,1));eq(holder.can_edit,false);eq(holder.age,'adult');eq(holder.discipline,'Muay Thai');eq('age_scope_ref' in holder,false);eq('phone_suggestion' in holder,false);eq(JSON.stringify(holder).includes('699 999 999'),false);eq(JSON.stringify(holder).includes('688 888 888'),false);await deny(idSave(D,sB,cardId,1,1,1,'Judo','none',null,false,null,false));
  await as(mgr);await deny(idStatus(D,sB,cardId,1));await deny(idSave(D,sB,cardId,1,1,1,'Judo','none',null,false,null,false));await as(mgrB);await deny(idStatus(D,sB,cardId,2));await deny(idStatus(D,sB,null,1));
  m=await q(idSave(D,sB,cardId,1,1,1,'Judo','exact','DEMO ref',true,'+34 900 000 000',false));eq(m.age,30);eq(m.revision,2);eq((await q(mine(D,sB))).card.card_id,cardId);const qr=await q(call('qr_copy',D,sB,cardId,1,true,false));eq(qr.state,'ready');eq((await q(idStatus(D,sB,cardId,1))).discipline,'Judo');const verified=await q(verify(D,qr.token));eq(verified.valid,true);eq(JSON.stringify(verified).includes('900 000 000'),false);eq(JSON.stringify(verified).includes('DEMO ref'),false);eq(JSON.stringify(verified).includes('Judo'),false);
  await as(mgrB,'anon');await deny(idStatus(D,sB,cardId,1),/permission denied/);await as(mgrB,'service_role');await deny(idStatus(D,sB,cardId,1),/permission denied/);await as(mgrB);await deny(`select * from kx_club_card_private.identification_20248`,/permission denied/);
  await e('reset role');await e(sql('docs/review/private-club-card-identification-20248_ROLLBACK.sql'));await as(mgrB);await deny(idStatus(D,sB,cardId,1));eq((await q(verify(D,qr.token))).valid,true);await e('reset role;update kx_club_card_private.identification_config_20248 set enabled=true');await as(mgrB);eq((await q(idStatus(D,sB,cardId,1))).discipline,'Judo');
  await as(adult);await q(call('consent_withdraw',D,sB,1));await deny(idStatus(D,sB,cardId,1));await as(mgrB);eq((await q(verify(D,qr.token))).valid,false);await deny(idStatus(D,sB,cardId,1));await as(adult);await q(decide(D,sB,1,true,false));await as(mgrB);const revised=await q(idStatus(D,sB,null,1));eq(revised.revision,0);eq(revised.discipline,null);eq(revised.age,null);eq(revised.age_available,false);await deny(idSave(D,sB,null,1,0,revised.consent_version,'Judo','exact','DEMO ref',true,null,false));
  const minor=invited[2].s;await as(mgr);const mc=(await q(mine(C,minor))).card;const mi=await q(idStatus(C,minor,mc.card_id,mc.revision));eq(mi.age,null);const ms=await q(idSave(C,minor,mc.card_id,mc.revision,mi.revision,mi.consent_version,'Karate','range','DEMO tutor ref',true,null,false));eq(ms.age,'under18');eq(ms.institutional_phone,null);await as(other);await deny(idStatus(C,minor,mc.card_id,mc.revision));
  // The actual signed-evidence authorization is initial-only: later calls cannot mint another consent. Normal renewal keeps same scoped metadata.
  await as(mgr);const aCard=(await q(mine(C,a.s))).card;const aMeta=await q(idStatus(C,a.s,aCard.card_id,aCard.revision));
  const aFull=await q(idSave(C,a.s,aCard.card_id,aCard.revision,aMeta.revision,aMeta.consent_version,'Boxeo','range','DEMO age scope',true,'+34 900 000 111',true));
  eq(aFull.age,'adult');eq(aFull.institutional_phone,'+34 900 000 111');
  await deny(`select public.kx_club_card_issue_identification_from_enrollment_20248('${C}','${a.s}',0,${aCard.revision},'${id(n++)}',true,'#123456','#abcdef','Judo') v`,/CLUB_CARD_ENROLLMENT_EVIDENCE_REQUIRED/);
  eq((await q(idStatus(C,a.s,aCard.card_id,aCard.revision))).institutional_phone,aFull.institutional_phone);
  const renewed=await q(call('save_simple',C,a.s,null,0,aCard.revision,id(n++),true,'#123456','#abcdef'));eq(renewed.card.revision,aCard.revision+1);eq(renewed.token,null);
  const renewedMeta=await q(idStatus(C,a.s,renewed.card.card_id,renewed.card.revision));eq(renewedMeta.consent_version,aFull.consent_version);eq(renewedMeta.revision,aFull.revision);eq(renewedMeta.discipline,'Boxeo');eq(renewedMeta.age,'adult');eq(renewedMeta.age_scope_ref,'DEMO age scope');eq(renewedMeta.institutional_phone,aFull.institutional_phone);
  console.log('PASS initial-only signed issuance, repeated denial intact and actual same-consent renewal preserves optional metadata');
  console.log('PASS identification private manager/holder, optional data, exact scope/revision, age evidence, institution-only, no QR leak, signed atomic issue, reissue + gate rollback');
 }
 // Two real PostgreSQL sessions: a concurrent issuer must wait on template before acquiring subject/member locks.
 if(secondConnection){const race=id(2080);await e(`reset role;insert into public.socios(id,club_id,perfil_id,nombre,apellidos,fecha_nacimiento,estado,kombax_acceso_estado) values ('${race}','${C}',null,'DEMO','Race',current_date-interval '31 years','activo','sin_activar')`);const rp=await prepare(race);await sign(rp,'DEMO Race','titular',false);await e('reset role;begin');
  await db.query(`select pg_advisory_xact_lock(hashtextextended('club-card-template:${C}',0))`);
  await secondConnection.query(`set app.actor='${mgr}';set app.session='${uidSession(mgr)}';set app.aal='aal1';set role authenticated;set lock_timeout='5s';`);
  const pending=secondConnection.query(save(race));pending.catch(()=>{});
  try{eq(await waitForLock(db,secondConnection),true);await db.query(`select 1 from public.socios where club_id='${C}' and id='${race}' for update nowait`);checks++;}finally{await e('commit');}
  const result=(await pending).rows[0].v;eq(result.card.revision,1);await as(mgr);await deny(save(race));console.log('PASS actual concurrent template→member ordering and duplicate prevention');
 }
 const linked=await prepare(sA);await sign(linked,'DEMO Adult A','titular',true);await as(mgr);const linkedCard=await q(save(sA));expectRaw(linkedCard);eq((await q(evidence(sA))).photo_choice,'approved');const portrait=(name,...args)=>call(name,...args).replace('kx_club_card_','kx_cc_portrait_'),scope=[mgr,uidSession(mgr),C,sA,linkedCard.card.card_id,linkedCard.card.revision];await as(mgr,'service_role');eq((await q(portrait('read',...scope))).can_write,true);const epoch=await q(portrait('epoch',...scope));const pic=await q(portrait('reserve',...scope,id(n++),null,'club-card-persistent-portrait-v1','a'.repeat(64),100,epoch));await deny(portrait('attach',...scope,pic.id),/CLUB_PORTRAIT_STORAGE_REQUIRED/);await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${pic.key}','{"mimetype":"image/jpeg","size":100}');`);await as(mgr,'service_role');eq((await q(portrait('attach',...scope,pic.id))).state,'attached');eq((await q(portrait('read',...scope))).portrait.id,pic.id);await as(mgrB,'service_role');await deny(portrait('read',mgrB,uidSession(mgrB),C,sA,linkedCard.card.card_id,linkedCard.card.revision));await as(mgr);eq((await q(verify(C,linkedCard.token))).valid,true);await as(mgrB);eq((await q(verify(D,linkedCard.token))).valid,false);await as(adult);await q(call('consent_withdraw',C,sA,1));await as(mgr);eq((await q(verify(C,linkedCard.token))).valid,false);await deny(save(sA));
 await as(mgr,'anon');await deny(evidence(a.s),/permission denied/);await deny(save(a.s),/permission denied/);await e('reset role');eq(await q(`select count(*)::int v from kx_enrollment_sheet_private.records where state='signed' and snapshot->>'version'='ES-20235.1'`),1);
 console.log('PASS '+checks+' signed evidence reuse, negative photo, distinct guardian records, private linked QR and withdrawal');
}finally{await db.close()}
