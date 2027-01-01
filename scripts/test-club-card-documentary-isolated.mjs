import fs from 'node:fs';
import assert from 'node:assert/strict';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
import {assertClubCardContract} from './club-card-contract-assertions.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-club-card-private'});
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
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_individual_design_REVIEW.sql',import.meta.url),'utf8'));
 const issueDesign=(club,socio,en,version,req,confirm,primary,secondary)=>call('issue',club,socio,en,0,version,req,confirm,primary,secondary).replace('issue_v1','issue_v2');
 const design=(club,socio,card,revision,appearance,primary,secondary)=>call('design_save',club,socio,card,revision,appearance,primary,secondary);
 const doc=(club,socio,ref,print=true,photo=false,confirm=true,signed='2026-01-01')=>call('documentary_record',club,socio,ref,signed,'club-card-documentary-attestation-20220-v1',true,print,photo,confirm);
 await as(mgr);eq((await q(call('consent',C,sA))).can_record_document,false);await deny(doc(C,sA,id(5000)));
 await e('reset role');await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_documentary_activation_REVIEW.sql',import.meta.url),'utf8'));await as(mgr);
 eq((await q(call('consent',C,sA))).can_record_document,true);
 await deny(doc(D,sB,id(5001)));await deny(doc(C,sKid,id(5002)));
 await deny(doc(C,sA,id(5003),false,true));await deny(doc(C,sA,id(5003),true,false,false));
 await deny(doc(C,sA,id(5003),true,false,true,'2099-01-01'));await deny(doc(C,sA,id(5003),true,false,true,'2000-01-01'));
 await as(adult);await deny(doc(C,sA,id(5003)));await as(mgr,'anon');await deny(doc(C,sA,id(5003)),/permission denied/);await as(mgr,'service_role');await deny(doc(C,sA,id(5003)),/permission denied/);
 await as(mgr);await deny('select * from kx_club_card_private.consents',/permission denied/);
 let r=await q(doc(C,sA,id(5003),true,true));eq(r.authorization_source,'club_document');eq(r.can_record_document,false);eq(r.portrait_local_allowed,true);eq(r.can_consent,false);eq(Object.hasOwn(r,'document_ref'),false);eq(Object.hasOwn(r,'document_holder'),false);
 await e('reset role');eq((await q(`select jsonb_build_array(actor,document_holder,source_kind,document_ref) v from kx_club_card_private.consents where socio_id='${sA}'`))[0],mgr);
 await as(mgr);await deny(doc(C,sA,id(5004)));let c=await q(issueDesign(C,sA,enA,0,id(5005),false,'#FFFFFF','#000000'));eq(c.card.template.primary_color,'#ffffff');eq(c.card.appearance_revision,1);eq(c.card.portrait_local_allowed,true);const originalToken=c.token, originalId=c.card.card_id;eq((await q(issueDesign(C,sA,enA,0,id(5005),false,'#FFFFFF','#000000'))).token,null);await deny(issueDesign(C,sA,enA,0,id(5005),false,'#111111','#000000'));await as(adult);await deny(design(C,sA,originalId,1,1,'#111111','#222222'));await as(mgrB);await deny(design(C,sA,originalId,1,1,'#111111','#222222'));await as(mgr);await deny(design(C,sA,originalId,1,1,'red','#222222'));let edited=await q(design(C,sA,originalId,1,1,'#112233','#445566'));eq(edited.card.template.primary_color,'#112233');eq(edited.card.appearance_revision,2);eq((await q(mine(C,sA))).card.template.secondary_color,'#445566');eq((await q(verify(C,originalToken))).valid,true);await deny(design(C,sA,originalId,1,1,'#999999','#888888'));eq((await q(call('template',C))).primary_color,'#FF0000');c=await q(rotate(C,sA,1,id(5099)));eq(c.card.template.primary_color,'#112233');eq(c.card.appearance_revision,1);eq((await q(verify(C,originalToken))).valid,false);await deny(design(C,sA,originalId,1,2,'#777777','#888888'));const rotatedToken=c.token;c=await q(issueDesign(C,sA,enA,2,id(5100),true,'#ff0000','#ffffff'));eq(c.card.template.primary_color,'#ff0000');eq(c.card.appearance_revision,1);eq((await q(verify(C,rotatedToken))).valid,false);await e('reset role');eq(await q("select has_function_privilege('anon','public.kx_club_card_design_save_v1(uuid,uuid,uuid,integer,integer,text,text)','execute') v"),false);eq(await q("select has_function_privilege('service_role','public.kx_club_card_issue_v2(uuid,uuid,uuid,integer,integer,uuid,boolean,text,text)','execute') v"),false);eq(await q("select has_column_privilege('authenticated','kx_club_card_private.cards','appearance_primary','update') v"),false);await as(mgr);eq((await q(verify(C,c.token))).valid,true);eq((await q(check(C,sA,c,c.token))).portrait_local_allowed,true);
 await as(mgr);await deny(call('consent_withdraw',C,sA,1));
 await as(adult);eq((await q(call('my_withdrawals',50,0))).total,1);
 await e('reset role');await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_documentary_deactivation_REVIEW.sql',import.meta.url),'utf8'));await e('update kx_club_card_private.config set enabled=false');await as(adult);eq((await q(call('consent_withdraw',C,sA,1))).state,'revoked');
 await e('reset role;update kx_club_card_private.config set enabled=true,documentary_enabled=true');await as(mgr);eq((await q(verify(C,c.token))).valid,false);await deny(doc(C,sA,id(5006)));await deny(issue(C,sA,enA,3,id(5007),true));
 // Dates come from the same authoritative Madrid business-day clock used by
 // the reviewed SQL. Test the real lower/upper boundaries; no wall-date fixture.
 await e('reset role');const guardianDates=await q("select jsonb_build_object('today',kx_club_card_private.today()::text,'past',(kx_club_card_private.today()-1)::text,'future',(kx_club_card_private.today()+30)::text,'over',(kx_club_card_private.today()+interval '1 year'+interval '1 day')::date::text) v");
 await as(guardian);const g=await q(call('guardian_request',C,sKid,id(5010)));await as(owner,'authenticated',uidSession(owner),'aal1');await deny(call('guardian_review',g.request_id,g.revision,'approve',id(5011),guardianDates.future,true));
 await as(owner);await deny(call('guardian_review',g.request_id,g.revision,'approve',id(5011),guardianDates.past,true),/CLUB_CARD_GUARDIAN_EVIDENCE_REQUIRED/);await deny(call('guardian_review',g.request_id,g.revision,'approve',id(5011),guardianDates.over,true),/CLUB_CARD_GUARDIAN_EVIDENCE_REQUIRED/);
 // Equality is intentionally permitted through the current Madrid day. Prove
 // it without changing the persistent fixture, then issue normal future proof.
 await e('begin');try{eq((await q(call('guardian_review',g.request_id,g.revision,'approve',id(5011),guardianDates.today,true))).state,'verified');}finally{await e('rollback');}
 eq((await q(call('guardian_review',g.request_id,g.revision,'approve',id(5011),guardianDates.future,true))).state,'verified');
 await as(mgr);eq((await q(call('consent',C,sKid))).can_record_document,true);r=await q(doc(C,sKid,id(5012),true,false));eq(r.authorization_source,'club_document');eq(r.portrait_local_allowed,false);c=await q(issue(C,sKid,enKid,0,id(5013)));eq(c.card.portrait_local_allowed,false);
 await as(guardian);eq((await q(call('my_withdrawals',50,0))).total,1);eq((await q(call('consent_withdraw',C,sKid,1))).state,'revoked');await as(mgr);eq((await q(verify(C,c.token))).valid,false);await deny(doc(C,sKid,id(5014)));
 // Prior online objection and linkage loss remain ineligible.
 await as(adult);await q(decide(D,sB,0,false,false));await as(mgrB);await deny(doc(D,sB,id(5015)));eq((await q(call('consent',D,sB))).can_record_document,false);

 await e(`reset role;insert into public.socios(id,club_id,perfil_id,nombre,apellidos,fecha_nacimiento,estado,kombax_acceso_estado,kombax_acceso_modo) values ('${id(6000)}','${C}','${adult}','DEMO','C',(current_date-interval '30 years')::date,'activo','activo','alumno'),('${id(6001)}','${C}','${adult}','DEMO','D',(current_date-interval '30 years')::date,'activo','activo','alumno'),('${id(6002)}','${C}','${adult}','DEMO','E',(current_date-interval '30 years')::date,'activo','sin_activar','alumno');
 insert into public.socio_disciplinas(id,club_id,socio_id,disciplina_id,activa) values ('${id(6010)}','${C}','${id(6000)}','${discA}',true);
 insert into kx_club_card_onboarding_private.notices(invitation_id,club_id,socio_id,actor,notice_version,notice_digest,club_privacy_id,club_privacy_version,club_privacy_digest,requested,print_copy,policy_version,policy_digest,card_state)
 values ('${id(6011)}','${C}','${id(6001)}','${adult}','fixture',decode('00','hex'),'${id(950)}','fixture',decode('00','hex'),false,false,'fixture',decode('00','hex'),'not_requested');
 `);
 await as(mgr);await deny(doc(C,id(6001),id(6020)));await deny(doc(C,id(6002),id(6021)));eq((await q(call('consent',C,id(6001)))).can_record_document,false);
 await q(doc(C,id(6000),id(6022)));c=await q(issue(C,id(6000),id(6010),0,id(6023)));
 await e(`reset role;update public.miembros_club set activo=false where club_id='${C}' and perfil_id='${adult}' and rol='alumno';update public.miembros_club set activo=true where club_id='${C}' and perfil_id='${adult}' and rol='alumno'`);
 await as(mgr);eq((await q(verify(C,c.token))).valid,false);await deny(doc(C,id(6000),id(6024)));await deny(issue(C,id(6000),id(6010),1,id(6025),true));
 console.log('PASS '+checks+' documentary authorization checks, '+contracts+' DTO contracts (isolated SQL only)');
}finally{await db.close();}
