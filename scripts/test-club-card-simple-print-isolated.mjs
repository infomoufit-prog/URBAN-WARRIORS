import fs from 'node:fs';
import assert from 'node:assert/strict';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
import {assertClubCardContract} from './club-card-contract-assertions.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-club-card-simple-print'});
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

 for(const name of ['flow_status','portrait_local','individual_design'])await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_'+name+'_REVIEW.sql',import.meta.url),'utf8'));
 await e('update kx_club_card_private.config set enabled=true');
 await as(adult);await q(decide(C,sA,0,true,true));
 await as(mgr);const legacy=await q(issue(C,sA,enA,0,id(700)));expectRaw(legacy);
 await e('reset role');await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_simple_print_REVIEW.sql',import.meta.url),'utf8'));
 const simple=(club,socio,en,ver,req,confirm=false)=>call('save_simple',club,socio,en,0,ver,req,confirm,'#123456','#abcdef');
 const plain=(club,socio,c,appearance=c.card.appearance_revision)=>call('print_plain',club,socio,c.card.card_id,c.card.revision,appearance);
 await as(mgr);eq((await q(verify(C,legacy.token))).valid,true);eq((await q(plain(C,sA,legacy))).valid,true);
 await deny(simple(C,sA,null,1,id(701),false),/STALE/);
 await deny(simple(C,sA,enKid,1,id(702),true),/ENROLLMENT_INVALID/);
 await deny(simple(C,sKid,null,0,id(703)),/CONSENT_REQUIRED/);
 await as(mgrB);await deny(simple(C,sA,null,1,id(704),true));
 await as(adult);await deny(simple(C,sA,null,1,id(705),true));
 await as(mgr);const card=await q(simple(C,sA,null,1,id(706),true));
 eq(card.token,null);eq(card.card.discipline,null);eq(card.card.group,null);eq(card.card.revision,2);
 eq(card.card.template.primary_color,'#123456');eq((await q(mine(C,sA))).card.card_id,card.card.card_id);
 eq((await q(plain(C,sA,card))).valid,true);eq((await q(plain(C,sA,card,99))).valid,false);
 eq((await q(verify(C,legacy.token))).valid,false);eq((await q(check(C,sA,card,'a'.repeat(64)))).valid,false);
 const replay=await q(simple(C,sA,null,1,id(706),true));eq(replay.replayed,true);eq(replay.token,null);
 await as(mgrB);eq((await q(plain(C,sA,card))).valid,false);
 await as(other);eq((await q(plain(C,sA,card))).valid,false);await as(adult);eq((await q(plain(C,sA,card))).valid,true);
 await as(mgr,'anon');await deny(plain(C,sA,card),/permission denied/);await as(mgr,'service_role');await deny(plain(C,sA,card),/permission denied/);
 await as(mgr);const rotated=await q(rotate(C,sA,2,id(707)));expectRaw(rotated);eq(rotated.card.group,null);eq((await q(verify(C,rotated.token))).valid,true);eq((await q(plain(C,sA,card))).valid,false);
 await as(adult);await q(decide(C,sA,1,true,false));await as(mgr);const noprint=await q(simple(C,sA,null,3,id(708),true));eq(noprint.card.print_copy,false);eq((await q(plain(C,sA,noprint))).valid,false);
 await as(adult);await q(decide(D,sB,0,true,true));await e(`reset role;delete from public.socio_disciplinas where id='${enB}'`);
 await as(mgrB);const list=await q(`select public.kx_club_cards_list_v1('${D}',50,0) v`);eq(list.items.find(x=>x.socio_id===sB).can_issue,true);
 const noEnrollment=await q(simple(D,sB,null,0,id(709)));eq(noEnrollment.card.group,null);eq(noEnrollment.token,null);eq((await q(plain(D,sB,noEnrollment))).valid,true);
 await as(adult);await q(call('consent_withdraw',D,sB,1));await as(mgrB);eq((await q(plain(D,sB,noEnrollment))).valid,false);
 console.log('PASS '+checks+' assertions: optional enrollment, no QR save, print authorization, legacy QR, rotation, scope, withdrawal.');
}finally{await db.close();}
