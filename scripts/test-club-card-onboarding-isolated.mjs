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
 const invited=[{u:id(1000),s:id(1010),i:id(1020),en:id(1030),email:'adult1@example.invalid',code:'ALU-0000000001',age:30},{u:id(1001),s:id(1011),i:id(1021),en:id(1031),email:'adult2@example.invalid',code:'ALU-0000000002',age:30},{u:id(1002),s:id(1012),i:id(1022),en:id(1032),email:'guardian1@example.invalid',code:'ALU-0000000003',age:12,tutor:true},{u:id(1003),s:id(1013),i:id(1023),en:id(1033),email:'guardian2@example.invalid',code:'ALU-0000000004',age:11,tutor:true},{u:id(1004),s:id(1014),i:id(1024),en:id(1034),email:'minor@example.invalid',code:'ALU-0000000005',age:17}];
 for(const x of invited){await e(`insert into auth.users(id,email_confirmed_at,is_anonymous,email) values('${x.u}',now(),false,'${x.email}');insert into auth.sessions values('${uidSession(x.u)}','${x.u}',null);insert into public.kombax_account_private_r117 values('${x.u}',(current_date-interval '${x.tutor?30:x.age} years')::date);
 insert into public.socios(id,club_id,perfil_id,nombre,apellidos,fecha_nacimiento,estado,kombax_acceso_estado,kombax_acceso_modo) values('${x.s}','${C}',null,'DEMO','ALUMNO',(current_date-interval '${x.age} years')::date,'activo','invitacion_pendiente',null);
 insert into public.invitaciones_club values('${x.i}','${C}','${x.s}','${x.email}','${x.code}','pendiente','alumno',now()+interval '1 day',null,null);
 insert into public.socio_disciplinas(id,club_id,socio_id,disciplina_id,grupo_id,grado_id,activa) values('${x.en}','${C}','${x.s}','${discA}',null,null,true);`);}
 const notice='club-link-privacy-card-20217-v1',policy='club-card-private-20209-v1'; const privacyHash=(await db.query("select encode(sha256(convert_to('DEMO privacy notice','UTF8')),'hex') v")).rows[0].v;
 const accept=(x,allow=true,print=true,version=notice)=>`select public.kx_club_card_accept_invitation_v1('${x.code}','${version}','${policy}',true,${allow},${print},'${id(950)}','${privacyHash}') v`;
 const info=x=>`select public.kx_club_card_onboarding_info_v1('${x.code}') v`;
 const [a,b,g,h,m]=invited;
 await as(a.u);eq((await q(info(a))).mode,'adult');await deny(info(b),/INVITATION_INVALID/);await deny(accept(a,true,true,'old'),/ONBOARDING_INVALID/);await deny(accept(a).replace(privacyHash,'0'.repeat(64)),/CLUB_PRIVACY_CHANGED/);await deny(accept(a,false,true),/ONBOARDING_INVALID/);
 eq((await q(accept(a))).card_authorization,'authorized');await deny(accept(a),/INVITATION_INVALID/);
 await as(mgr);eq((await q(call('consent',C,a.s))).state,'approved');const issued=await q(issue(C,a.s,a.en,0,id(1100)));expectRaw(issued);eq(issued.card.portrait_local_allowed,false);eq((await q(verify(C,issued.token))).valid,true);
 await as(b.u);eq((await q(accept(b,false,false))).card_authorization,'not_requested');await as(mgr);eq((await q(call('consent',C,b.s))).state,'missing');await deny(issue(C,b.s,b.en,0,id(1101)),/CONSENT_REQUIRED/);
 await as(g.u);eq((await q(info(g))).mode,'guardian');eq((await q(accept(g))).card_authorization,'pending_guardian');
 const pending=await q('select public.kx_club_card_onboarding_pending_v1(30,0) v');eq(pending.total,1);const gReq=pending.items[0].guardian_request_id;eq(pending.items[0].invitation_id,g.i);await as(mgr);await deny(issue(C,g.s,g.en,0,id(1102)),/CONSENT_REQUIRED/);
 await as(owner,'authenticated',uidSession(owner),'aal1');await deny(call('guardian_review',gReq,1,'approve',id(999),new Date(Date.now()+8640000*100).toISOString().slice(0,10),true));
 await as(owner);eq((await q(call('guardian_review',gReq,1,'approve',id(999),new Date(Date.now()+86400000*90).toISOString().slice(0,10),true))).state,'verified');
 await as(g.u);eq((await q('select public.kx_club_card_onboarding_pending_v1(30,0) v')).total,0);eq((await q(call('consent',C,g.s))).state,'approved');eq((await q(call('consent',C,g.s))).portrait_local_allowed,false);
 await as(mgr);const kidCard=await q(issue(C,g.s,g.en,0,id(1103)));expectRaw(kidCard);eq((await q(verify(C,kidCard.token))).valid,true);
 await as(h.u);eq((await q(accept(h))).card_authorization,'pending_guardian');const hp=await q('select public.kx_club_card_onboarding_pending_v1(30,0) v');const hReq=hp.items[0].guardian_request_id;
 await as(g.u);await deny(`select public.kx_club_card_onboarding_withdraw_v1('${h.i}') v`);await e('reset role;update kx_club_card_private.config set enabled=false');await as(h.u);eq((await q(`select public.kx_club_card_onboarding_withdraw_v1('${h.i}') v`)).state,'withdrawn');eq((await q('select public.kx_club_card_onboarding_pending_v1(30,0) v')).total,0);await e('reset role;update kx_club_card_private.config set enabled=true');await as(owner);eq((await q(call('guardian_review',hReq,1,'approve',id(998),new Date(Date.now()+86400000*90).toISOString().slice(0,10),true))).state,'verified');
 await as(mgr);eq((await q(call('consent',C,h.s))).state,'missing');await deny(issue(C,h.s,h.en,0,id(1104)),/CONSENT_REQUIRED/);
 await as(m.u);eq((await q(info(m))).mode,'minor_requires_guardian');await deny(accept(m),/ONBOARDING_UNAVAILABLE/);eq((await q(accept(m,false,false))).card_authorization,'not_requested');
 await as('', 'anon','');await deny(info(a),/permission denied/);await deny('select * from kx_club_card_onboarding_private.notices',/permission denied/);
 await as('', 'service_role','');await deny(info(a),/permission denied/);
 await e('reset role');eq(await q('select count(*)::int v from kx_club_card_onboarding_private.notices'),5);
 eq(await q("select count(*)::int v from kx_club_card_onboarding_private.notices where card_state='authorized'"),2);
 eq(await q("select count(*)::int v from kx_club_card_private.consents where socio_id in ('"+h.s+"','"+m.s+"','"+b.s+"')"),0);
 console.log('PASS '+checks+' onboarding assertions: exact invite, adults opt-in/decline, guardian pending/MFA/withdrawal, no minor self-consent, QR, roles, private evidence.');
}finally{await db.close()}
