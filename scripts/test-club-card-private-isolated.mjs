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
 console.log('Private club-card SQL installed in isolated fixture (not production)');
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_flow_status_REVIEW.sql',import.meta.url),'utf8'));
 await as(mgr);await deny(call('consent',C,sA),/CLUB_CARD_DISABLED/);
 await e('reset role;update kx_club_card_private.config set enabled=true');
 await as(mgr,'authenticated','');await deny(call('consent',C,sA));eq(await q(verify(C,'a'.repeat(64))),{valid:false,state:'unavailable'});
 await as(mgr,'authenticated',uidSession(adult));await deny(call('consent',C,sA));
 await as(mgr);await deny('select * from kx_club_card_private.cards',/permission denied/);await deny(call('consent',D,sB));await deny(decide(C,sA,0));await deny(issue(C,sA,enA,0,id(100)),/CONSENT_REQUIRED/);
 let list=await q(`select public.kx_club_cards_list_v1('${C}',50,0) v`);
 eq(list.club_id,C);eq(list.total,2);eq(list.items.length,2);eq(Object.hasOwn(list.items[0],'fecha_nacimiento'),false);
 eq(list.items.every(r=>r.eligibility==='ready'),true);
 eq(list.items.every(r=>!Object.hasOwn(r,'kombax_acceso_estado')&&!Object.hasOwn(r,'perfil_id')),true);
 await e(`reset role;update public.socios set kombax_acceso_estado='sin_activar' where id='${sA}'`);await as(mgr);
 list=await q(`select public.kx_club_cards_list_v1('${C}',50,0) v`);
 eq(list.items.find(r=>r.socio_id===sA).eligibility,'access_required');eq(list.items.find(r=>r.socio_id===sA).can_issue,false);await deny(mine(C,sA));
 await e(`reset role;update public.socios set kombax_acceso_estado='activo',fecha_nacimiento=null where id='${sA}'`);await as(mgr);
 list=await q(`select public.kx_club_cards_list_v1('${C}',50,0) v`);eq(list.items.find(r=>r.socio_id===sA).eligibility,'birth_required');
 await e(`reset role;update public.socios set fecha_nacimiento=(current_date-interval '30 years')::date,fecha_alta=current_date+1 where id='${sA}'`);await as(mgr);
 list=await q(`select public.kx_club_cards_list_v1('${C}',50,0) v`);eq(list.items.find(r=>r.socio_id===sA).eligibility,'membership_required');
 await e(`reset role;update public.socios set fecha_alta=current_date where id='${sA}'`);await as(mgr);
 await deny(`select public.kx_club_cards_list_v1('${D}',50,0)`);await as(mgr,'anon');await deny(`select public.kx_club_cards_list_v1('${C}',50,0)`,/permission denied/);await as(mgr);

 eq((await q(call('consent',C,sA))).can_consent,false);
 await as(other);await deny(call('consent',C,sA));eq(await q(verify(C,'a'.repeat(64))),{valid:false,state:'unavailable'});
 await as(adult);const status=await q(call('consent',C,sA));eq(status.can_consent,true);eq(status.policy_version,'club-card-private-20209-v1');await deny(call('consent_decide',C,sA,0,'old-policy',true,true),/CLUB_CARD_INVALID/);
 eq((await q(decide(C,sA,0,true,false))).print_copy,false);
 await as(mgr);let noPrint=await q(issue(C,sA,enA,0,id(101)));eq(noPrint.token,null);eq(noPrint.card.print_copy,false);eq(noPrint.card.template.style,'diagonal');eq(noPrint.card.portrait_persistent,false);
 await as(adult);await deny(rotate(C,sA,1,id(102)),/PRINT_UNAVAILABLE/);eq((await q(decide(C,sA,1,true,true))).version,2);
 await as(mgr);await deny(issue(C,sA,enKid,1,id(103),true),/ENROLLMENT_INVALID/);await deny(issue(C,sA,enA,1,id(104),false),/STALE/);
 let c=await q(issue(C,sA,enA,1,id(104),true));expectRaw(c);eq(c.card.revision,2);eq(c.club_id,C);eq(c.card.name,'DEMO Adult A');eq(c.card.group,'DEMO group A');
 eq(c.card.portrait_persistent,false);eq(c.card.logo_url,'/assets/demo-a.png');eq(c.card.branding_version,1);eq(Object.hasOwn(c.card,'fecha_nacimiento'),false);eq(Object.hasOwn(c.card,'portrait_url'),false);
 eq((await q(verify(C,c.token))).valid,true);eq((await q(verify(D,c.token))).valid,false);eq((await q(check(C,sA,c,c.token))).valid,true);
 let replay=await q(issue(C,sA,enA,1,id(104),true));eq(replay.replayed,true);eq(replay.token,null);
 eq(Object.hasOwn(await q(mine(C,sA)),'token'),false);await deny(issue(C,sA,enA,2,id(104),true),/STALE/);
 await as(mgrB);eq((await q(verify(D,c.token))).valid,false);await deny(mine(C,sA));await deny(issue(D,sA,enA,0,id(108)));
 await as(adult);eq((await q(verify(C,c.token))).valid,false);eq((await q(check(C,sA,c,c.token))).valid,true);eq((await q(call('consent',D,sB))).state,'missing');
 const r=await q(rotate(C,sA,2,id(109)));expectRaw(r);eq(r.card.revision,3);eq(r.card.template.revision,0);eq((await q(check(C,sA,c,c.token))).valid,false);eq((await q(check(C,sA,r,r.token))).valid,true);eq((await q(rotate(C,sA,2,id(109)))).token,null);
 await as(mgr);eq((await q(verify(C,c.token))).valid,false);eq((await q(verify(C,r.token))).valid,true);
 const tpl=await q(call('template_save',C,0,'classic','#123456','#ABCDEF','DEMO reglas'));eq(tpl.revision,1);await deny(call('template_save',C,1,'classic','#123456','#ABCDEF','<script>'),/INVALID/);await deny(issue(C,sA,enA,3,id(110),true,0),/STALE/);
 c=await q(issue(C,sA,enA,3,id(110),true,1));eq(c.card.template.revision,1);eq(c.card.template.rules,'DEMO reglas');eq((await q(verify(C,r.token))).valid,false);
 // Actual concurrent issuance, same idempotency key and scope; only first response contains token.
 if(secondConnection){
  await secondConnection.query(`set app.actor='${mgr}';set app.session='${uidSession(mgr)}';set role authenticated`);
  await e('begin');const issued=await q(issue(C,sA,enA,4,id(111),true,1));expectRaw(issued);
  const retry=secondConnection.query(issue(C,sA,enA,4,id(111),true,1)).then(x=>x.rows[0].v,e=>({error:e.message}));
  await e('reset role');const locked=await waitForLock(db,secondConnection);await e('commit');await as(mgr);eq(locked,true);
  const replayed=await retry;eq(replayed.replayed,true);eq(replayed.token,null);eq(replayed.card.card_id,issued.card.card_id);c=issued;
 }
 // Staff authority removal is immediately denied without mutating legitimate holder consent.
 await e(`reset role;update public.miembros_club set activo=false where club_id='${C}' and perfil_id='${mgr}' and rol='direccion'`);await as(mgr);
 eq((await q(verify(C,c.token))).valid,false);await deny(mine(C,sA));
 await e(`reset role;update public.miembros_club set activo=true where club_id='${C}' and perfil_id='${mgr}' and rol='direccion'`);await as(mgr);eq((await q(verify(C,c.token))).valid,true);
 // Grade change then restoration invalidates physical snapshot; no resurrection of old QR.
 await e(`reset role;update public.grados set activo=false where id='${gradeA}';update public.grados set activo=true where id='${gradeA}'`);await as(mgr);eq((await q(verify(C,c.token))).valid,false);eq((await q(mine(C,sA))).state,'revoked');
 c=await q(issue(C,sA,enA,c.card.revision,id(112),true,1));expectRaw(c);
 // Only canonical branding assets are included and the previous QR is invalidated on change.
 await e(`reset role;update public.clubes set logo_url='https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/club-public-media/${D}/public-club-logo/demo.png',branding_version=2 where id='${C}'`);await as(mgr);
 eq((await q(verify(C,c.token))).valid,false);c=await q(issue(C,sA,enA,c.card.revision,id(114),true,1));eq(c.card.logo_url,null);eq(c.card.branding_version,2);
 await e(`reset role;update public.clubes set logo_url='https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/club-public-media/${C}/public-club-logo/demo.png',branding_version=3 where id='${C}'`);await as(mgr);
 eq((await q(verify(C,c.token))).valid,false);c=await q(issue(C,sA,enA,c.card.revision,id(115),true,1));eq(c.card.logo_url,'https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/club-public-media/'+C+'/public-club-logo/demo.png');

 // Holder ban and restoration revokes consent, not merely current access.
 await e(`reset role;update auth.users set banned_until=now()+interval '1 day' where id='${adult}';update auth.users set banned_until=null where id='${adult}'`);await as(mgr);
 eq((await q(verify(C,c.token))).valid,false);eq((await q(call('consent',C,sA))).state,'revoked');
 await as(adult);eq((await q(decide(C,sA,2,true,true))).version,3);await as(mgr);c=await q(issue(C,sA,enA,c.card.revision,id(113),true,1));
 // Owner legal review cannot be performed by a non-Owner platform admin.
 await e(`reset role;update public.kombax_platform_admins set nivel='support' where perfil_id='${owner}'`);await as(owner);await deny(call('guardian_queue',50,0));
 await e(`reset role;update public.kombax_platform_admins set nivel='owner' where perfil_id='${owner}'`);
 await as(guardian);await deny(decide(C,sKid,0),/UNAVAILABLE/);await deny(mine(C,sKid));eq((await q(call('guardian_status',C,sKid))).state,'missing');
 let gr=await q(call('guardian_request',C,sKid,id(200)));eq(gr.state,'pending');eq((await q(call('guardian_request',C,sKid,id(200)))).revision,1);
 await as(pickup);await deny(decide(C,sKid,0));const pickupRequest=await q(call('guardian_request',C,sKid,id(201)));eq(pickupRequest.state,'pending');
 await as(minorOwn);await deny(decide(C,sKid,0));await deny(call('guardian_request',C,sKid,id(202)));
 await as(mgr);await deny(call('guardian_review',id(200),1,'approve',id(203),new Date(Date.now()+86400000*30).toISOString().slice(0,10),true));await deny(issue(C,sKid,enKid,0,id(204),false,1),/CONSENT_REQUIRED/);
 await as(owner);const queue=await q(call('guardian_queue',50,0));eq(queue.total,2);eq(Object.hasOwn(queue.items[0],'guardian_user'),false);await deny(mine(C,sKid));
 const later=new Date(Date.now()+86400000*30).toISOString().slice(0,10);
 await deny(call('guardian_review',id(200),1,'approve',null,later,true),/EVIDENCE_REQUIRED/);await deny(call('guardian_review',id(200),1,'approve',id(203),later,false),/INVALID/);
 eq((await q(call('guardian_review',id(200),1,'approve',id(203),later,true))).state,'verified');await deny(call('guardian_review',id(200),1,'approve',id(203),later,true),/STALE/);
 eq((await q(call('guardian_review',id(201),1,'reject',null,null,true))).state,'rejected');
 await as(pickup);await deny(decide(C,sKid,0));
 await as(guardian);eq((await q(call('guardian_status',C,sKid))).state,'verified');eq((await q(decide(C,sKid,0,true,true))).print_copy,true);
 await as(mgr);let kid=await q(issue(C,sKid,enKid,0,id(205),false,1));expectRaw(kid);eq(kid.card.expires_on,later);eq(kid.card.name,'DEMO Kid');eq(Object.hasOwn(kid.card,'guardian_user'),false);
 eq((await q(verify(C,kid.token))).valid,true);await as(guardian);eq((await q(check(C,sKid,kid,kid.token))).valid,true);eq((await q(verify(C,kid.token))).valid,false);eq((await q(mine(C,sKid))).state,'active');
 await as(pickup);await deny(mine(C,sKid));await as(minorOwn);await deny(mine(C,sKid));
 // Remove and restore tutor link; historical grant and credential must be irreversibly invalid.
 await e(`reset role;delete from public.tutores_socios where id='${tutorLink}';insert into public.tutores_socios values('${tutorLink}','${C}','${sKid}','${guardian}','Tutor',true)`);
 await as(mgr);eq((await q(verify(C,kid.token))).valid,false);eq((await q(mine(C,sKid))).state,'revoked');
 await as(guardian);await deny(decide(C,sKid,1));eq((await q(call('guardian_status',C,sKid))).state,'revoked');
 let own=await q(call('my_withdrawals',50,0));eq(own.total,1);eq(own.items[0].socio_id,sKid);eq(Object.hasOwn(own.items[0],'name'),false);
 eq((await q(call('consent_withdraw',C,sKid,1))).state,'revoked');
 // A restored family link does not revive revoked proof. Owner reviews a NEW proof before consent.
 let fresh=await q(call('guardian_request',C,sKid,id(206)));eq(fresh.state,'pending');
 await as(owner);eq((await q(call('guardian_review',id(206),1,'approve',id(207),later,true))).state,'verified');await as(guardian);
 eq((await q(decide(C,sKid,1,true,true))).version,2);await as(mgr);
 let kid2=await q(issue(C,sKid,enKid,1,id(208),true,1));expectRaw(kid2);eq((await q(verify(C,kid.token))).valid,false);eq((await q(verify(C,kid2.token))).valid,true);
 // A second legally reviewed guardian cannot override a newer withdrawal with older evidence.
 await as(pickup);eq((await q(call('guardian_request',C,sKid,id(209)))).state,'pending');
 await as(owner);eq((await q(call('guardian_review',id(209),1,'approve',id(210),later,true))).state,'verified');
 await as(guardian);eq((await q(call('consent_withdraw',C,sKid,2))).state,'revoked');
 await as(pickup);await deny(decide(C,sKid,2,true,true),/GUARDIAN_REVIEW_REQUIRED/);
 await as(owner);eq((await q(call('guardian_review',id(206),2,'revoke',null,null,true))).state,'revoked');await as(mgr);eq((await q(verify(C,kid2.token))).valid,false);
 // Persisted records cannot contain token plaintext, digest must be retained for non-reuse.
 await e('reset role');eq(await q(`select count(*)::int v from kx_club_card_private.cards where token_digest=sha256(convert_to('${kid2.token}','UTF8')) and state='revoked'`),1);eq(await q(`select count(*)::int v from kx_club_card_private.cards c where to_jsonb(c)::text like '%${kid2.token}%'`),0);
 await as(other);eq((await q(call('my_withdrawals',50,0))).total,0);
 // Remove and restore holder role; grant cannot revive.
 await e(`reset role;update public.miembros_club set activo=false where club_id='${C}' and perfil_id='${adult}' and rol='alumno';update public.miembros_club set activo=true where club_id='${C}' and perfil_id='${adult}' and rol='alumno'`);
 await as(mgr);eq((await q(verify(C,c.token))).valid,false);eq((await q(mine(C,sA))).state,'revoked');
 // Service/anon direct execution denied and no storage or public tables accessed.
 await as('', 'anon','');await deny(verify(C,'a'.repeat(64)),/permission denied/);
 await as('', 'service_role','');await deny(call('guardian_queue',50,0),/permission denied/);
 await e('reset role');eq(await q("select count(*)::int v from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='kx_club_card_private' and c.relkind='r' and c.relrowsecurity"),8);
 eq(await q("select count(*)::int v from kx_club_card_private.cards where state='active'"),0);
 // Same account has a distinct membership in club B. No cross-club consent reuse.
 await as(adult);eq((await q(call('consent',D,sB))).state,'missing');eq((await q(decide(D,sB,0,true,true))).version,1);await as(mgrB);
 const bcard=await q(issue(D,sB,enB,0,id(301)));expectRaw(bcard);eq(bcard.card.logo_url,null);eq(bcard.card.branding_version,2);eq((await q(verify(D,bcard.token))).valid,true);eq((await q(verify(C,bcard.token))).valid,false);
 // Per-actor minute rate bucket caps malformed token attempts; reset only test fixture bucket.
 await e(`reset role;delete from kx_club_card_private.rate_limits where actor='${mgrB}' and club_id='${D}'`);await as(mgrB);
 for(let i=0;i<60;i++)eq((await q(verify(D,'invalid'))).valid,false);eq((await q(verify(D,bcard.token))).valid,false);
 await e(`reset role;update public.clubes set activo=false where id='${D}';update public.clubes set activo=true where id='${D}';update kx_club_card_private.config set enabled=false`);
 await as(adult);await deny(mine(D,sB),/DISABLED/);let ownB=await q(call('my_withdrawals',50,0));eq(ownB.items.some(x=>x.socio_id===sB&&x.state==='revoked'),true);eq((await q(call('consent_withdraw',D,sB,1))).state,'revoked');
 await e('reset role;update kx_club_card_private.config set enabled=true');
 // Revoked JWT session must reject despite actor and membership.
 await e(`delete from auth.sessions where user_id='${mgr}'`);await as(mgr);await deny(call('template',C));eq((await q(verify(C,'a'.repeat(64)))).valid,false);
 // Apply additive portrait migration after populated base workflow, existing grants default false.
 const baseChecks=checks;
 await e('reset role');
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_portrait_local_REVIEW.sql',import.meta.url),'utf8'));
 console.log('Local-only portrait SQL installed in isolated fixture (not production)');
 const portraitPolicy='club-card-portrait-local-20209-v1';
 const portrait=(club,socio,rev,ok=true,print=true,local=true,policy=local?portraitPolicy:null)=>call('consent_decide',club,socio,rev,'club-card-private-20209-v1',ok,print,local,policy).replace('consent_decide_v1','consent_decide_v2');
 eq(await q('select count(*)::int v from kx_club_card_private.consents where portrait_local or portrait_policy_version is not null or portrait_policy_digest is not null'),0);
 await e(`insert into auth.sessions values('${uidSession(mgr)}','${mgr}',null); delete from kx_club_card_private.rate_limits`);
 await as(mgr);await deny(portrait(C,sA,2));await deny(portrait(D,sB,1));await as(adult);
 eq((await q(call('consent',D,sB))).portrait_local_allowed,false);
 await deny(portrait(D,sB,1,true,false),/INVALID/);await deny(portrait(D,sB,1,false,false),/INVALID/);await deny(portrait(D,sB,1,true,true,true,'wrong'),/INVALID/);await deny(portrait(D,sB,1,true,true,true,null),/INVALID/);await deny(portrait(D,sB,1,true,true,false,portraitPolicy),/INVALID/);
 let pd=await q(portrait(D,sB,1));eq(pd.version,2);eq(pd.portrait_local_allowed,true);eq(pd.portrait_policy_version,portraitPolicy);eq(pd.portrait_persistent,false);eq(pd.club_id,D);eq(pd.socio_id,sB);eq((await q(call('consent',C,sA))).portrait_local_allowed,false);
 await as(mgrB);let pc=await q(issue(D,sB,enB,1,id(400),true));expectRaw(pc);eq(pc.card.portrait_local_allowed,true);eq(pc.card.portrait_persistent,false);eq(Object.hasOwn(pc.card,'portrait_url'),false);eq(Object.hasOwn(pc.card,'photo'),false);eq(Object.hasOwn(pc.card,'fecha_nacimiento'),false);
 eq(await q(check(D,sB,pc,pc.token)),{valid:true,club_id:D,socio_id:sB,revision:pc.card.revision,portrait_local_allowed:true});eq(await q(check(D,sA,pc,pc.token)),{valid:false,portrait_local_allowed:false});
 await as(mgr);eq(await q(check(C,sA,pc,pc.token)),{valid:false,portrait_local_allowed:false});await as(adult);eq((await q(check(D,sB,pc,pc.token))).portrait_local_allowed,true);
 // While a prior print preview is open revoke via old client or v2 without portrait; old token fails.
 pd=await q(portrait(D,sB,2,true,true,false));eq(pd.version,3);eq(pd.portrait_local_allowed,false);eq(pd.print_copy,true);eq(await q(check(D,sB,pc,pc.token)),{valid:false,portrait_local_allowed:false});
 await as(mgrB);eq((await q(verify(D,pc.token))).valid,false);let pc2=await q(issue(D,sB,enB,pc.card.revision,id(401),true));expectRaw(pc2);eq(pc2.card.portrait_local_allowed,false);eq((await q(check(D,sB,pc2,pc2.token))).portrait_local_allowed,false);eq((await q(check(D,sB,pc2,pc2.token))).valid,true);eq(pc.token===pc2.token,false);
 await as(adult);pd=await q(portrait(D,sB,3));eq(pd.portrait_local_allowed,true);pd=await q(decide(D,sB,4));eq(pd.portrait_local_allowed,false);eq(pd.version,5);
 // Minor: neither own minor account nor pickup-only guardian can grant. Legal guardian re-reviewed.
 await as(minorOwn);await deny(portrait(C,sKid,2));await as(pickup);await deny(portrait(C,sKid,2),/GUARDIAN_REVIEW_REQUIRED/);
 await as(guardian);await deny(portrait(C,sKid,2));eq((await q(call('guardian_request',C,sKid,id(402)))).state,'pending');
 await as(owner);eq((await q(call('guardian_review',id(402),1,'approve',id(403),later,true))).state,'verified');await as(guardian);eq((await q(decide(C,sKid,2))).portrait_local_allowed,false);
 await as(mgr);let minorNo=await q(issue(C,sKid,enKid,2,id(404),true,1));eq(minorNo.card.portrait_local_allowed,false);eq((await q(check(C,sKid,minorNo,minorNo.token))).portrait_local_allowed,false);
 await as(guardian);pd=await q(portrait(C,sKid,3));eq(pd.portrait_local_allowed,true);await as(mgr);eq((await q(verify(C,minorNo.token))).valid,false);
 let minorYes=await q(issue(C,sKid,enKid,minorNo.card.revision,id(405),true,1));eq(minorYes.card.portrait_local_allowed,true);await as(guardian);eq((await q(check(C,sKid,minorYes,minorYes.token))).portrait_local_allowed,true);
 // Legal consent photo revoked while another preview is open, still print permission true.
 if(secondConnection)await e('begin');
 pd=await q(portrait(C,sKid,4,true,true,false));eq(pd.portrait_local_allowed,false);eq(pd.print_copy,true);
 if(secondConnection){
  await secondConnection.query(`reset role;set app.actor='${mgr}';set app.session='${uidSession(mgr)}';set role authenticated`);
  const preview=secondConnection.query(check(C,sKid,minorYes,minorYes.token)).then(x=>x.rows[0].v,e=>({error:e.message}));
  await e('reset role');const wait=await waitForLock(db,secondConnection);await e('commit');await as(guardian);eq(wait,true);eq(await preview,{valid:false,portrait_local_allowed:false});
 }
 eq(await q(check(C,sKid,minorYes,minorYes.token)),{valid:false,portrait_local_allowed:false});
 await as(pickup);await deny(portrait(C,sKid,5),/GUARDIAN_REVIEW_REQUIRED/);
 await as(pickup);eq((await q(decide(C,sKid,5))).portrait_local_allowed,false);
 await deny(portrait(C,sKid,6),/GUARDIAN_REVIEW_REQUIRED/);
 await as(mgr);let minorAfter=await q(issue(C,sKid,enKid,minorYes.card.revision,id(406),true,1));eq(minorAfter.card.portrait_local_allowed,false);
 eq((await q(check(C,sKid,minorAfter,minorAfter.token))).valid,true);eq((await q(check(C,sKid,minorAfter,minorAfter.token))).portrait_local_allowed,false);
 // Complete withdrawal is available while module disabled; restoring it does not restore portrait or QR.
 await as(adult);eq((await q(portrait(D,sB,5))).portrait_local_allowed,true);await as(mgrB);
 const finalPortrait=await q(issue(D,sB,enB,pc2.card.revision,id(407),true));eq((await q(check(D,sB,finalPortrait,finalPortrait.token))).portrait_local_allowed,true);
 await e('reset role;update kx_club_card_private.config set enabled=false');await as(adult);
 eq(await q(check(D,sB,finalPortrait,finalPortrait.token)),{valid:false,portrait_local_allowed:false});
 eq((await q(call('consent_withdraw',D,sB,6))).state,'revoked');
 await e('reset role;update kx_club_card_private.config set enabled=true');await as(mgrB);
 eq(await q(check(D,sB,finalPortrait,finalPortrait.token)),{valid:false,portrait_local_allowed:false});eq((await q(verify(D,finalPortrait.token))).valid,false);
 // No actual photo field, storage bucket, permissions or API to submit bytes.
 await as('', 'anon','');await deny(portrait(C,sKid,5),/permission denied/);await as('', 'service_role','');await deny(portrait(C,sKid,5),/permission denied/);
 await as(mgr);await deny('select portrait_local from kx_club_card_private.consents',/permission denied/);await deny('select kx_club_card_private.portrait_policy_text()',/permission denied/);
 await e('reset role');
 eq(await q("select count(*)::int v from information_schema.columns where table_schema='kx_club_card_private' and column_name like 'portrait_%'"),3);
 eq(await q("select count(*)::int v from information_schema.columns where table_schema='kx_club_card_private' and column_name in ('photo','portrait','portrait_url','photo_url','image','image_url','photo_bytes','object_path')"),0);
 eq(await q("select count(*)::int v from kx_club_card_private.audit where action='portrait_local_approved'"),4);eq(await q("select count(*)::int v from kx_club_card_private.audit where action='portrait_local_withdrawn'"),3);
 const portraitChecks=checks;
 await e('reset role');await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_adversarial_REVIEW.sql',import.meta.url),'utf8'));
 console.log('Adversarial hardening installed in isolated fixture (not production)');
 // Security regression: manager loses role after RPC's initial authorization but before advisory lock.
 if(secondConnection){
  await secondConnection.query(`reset role;set app.actor='${mgr}';set app.session='${uidSession(mgr)}';set role authenticated`);
  await e(`reset role;begin;select kx_club_card_private.lock_subject('${C}','${sKid}')`);
  const revocation=secondConnection.query(call('revoke',C,sKid,minorAfter.card.revision,true)).then(x=>x.rows[0].v,e=>({error:e.message}));
  const waiting=await waitForLock(db,secondConnection);
  await e(`update public.miembros_club set activo=false where club_id='${C}' and perfil_id='${mgr}' and rol='direccion';commit`);
  eq(waiting,true);eq((await revocation).error,'CLUB_CARD_UNAVAILABLE');
  await e(`update public.miembros_club set activo=true where club_id='${C}' and perfil_id='${mgr}' and rol='direccion'`);await as(mgr);eq((await q(verify(C,minorAfter.token))).valid,true);
 }
 if(secondConnection){
  // Revocation of manager role while scan waits on existing rate row.
  await secondConnection.query(`reset role;set app.actor='${mgr}';set app.session='${uidSession(mgr)}';set role authenticated`);
  await e(`reset role;begin;select 1 from kx_club_card_private.rate_limits where actor='${mgr}' and club_id='${C}' for update`);
  const scan=secondConnection.query(verify(C,minorAfter.token)).then(x=>x.rows[0].v,e=>({error:e.message}));
  const waiting=await waitForLock(db,secondConnection);
  await e(`update public.miembros_club set activo=false where club_id='${C}' and perfil_id='${mgr}' and rol='direccion';commit`);
  eq(waiting,true);eq(await scan,{valid:false,state:'unavailable'});
  await e(`update public.miembros_club set activo=true where club_id='${C}' and perfil_id='${mgr}' and rol='direccion'`);
 }
 if(secondConnection){
  // Emergency feature shutdown races with a write: config row is serialized, write fails.
  await secondConnection.query(`reset role;set app.actor='${adult}';set app.session='${uidSession(adult)}';set role authenticated`);
  await e('reset role;begin;update kx_club_card_private.config set enabled=false');
  const disabledWrite=secondConnection.query(decide(D,sB,6)).then(x=>x.rows[0].v,e=>({error:e.message}));
  const waiting=await waitForLock(db,secondConnection);await e('commit');
  eq(waiting,true);eq((await disabledWrite).error,'CLUB_CARD_DISABLED');
  await e('update kx_club_card_private.config set enabled=true');
 }
 // Hard delete/reinsert a grantor identity in isolated fixture, preserving source rows to
 // simulate installations with no cascade to public profiles; old grant and token remain revoked.
 await as(mgr);eq((await q(verify(C,minorAfter.token))).valid,true);
 await e(`reset role;delete from auth.users where id='${pickup}';insert into auth.users values('${pickup}',null,now(),false,null)`);
 await as(mgr);eq((await q(verify(C,minorAfter.token))).valid,false);eq((await q(mine(C,sKid))).state,'revoked');
 await as(pickup);eq((await q(call('guardian_status',C,sKid))).state,'revoked');await deny(decide(C,sKid,6));
 // Guardian proof expiration, simulated only in private fixture, denies card and print.
 await as(owner);eq((await q(call('guardian_review',id(402),2,'revoke',null,null,true))).state,'revoked');
 await as(guardian);eq((await q(call('guardian_request',C,sKid,id(451)))).state,'pending');
 await as(owner);eq((await q(call('guardian_review',id(451),1,'approve',id(452),later,true))).state,'verified');
 await as(guardian);eq((await q(portrait(C,sKid,6))).portrait_local_allowed,true);await as(mgr);
 const exp=await q(issue(C,sKid,enKid,minorAfter.card.revision,id(453),true,1));eq((await q(verify(C,exp.token))).valid,true);eq((await q(check(C,sKid,exp,exp.token))).portrait_local_allowed,true);
 await e(`reset role;update kx_club_card_private.guardian_requests set expires_on=current_date-1 where id='${id(451)}'`);
 await as(mgr);eq((await q(verify(C,exp.token))).valid,false);eq(await q(check(C,sKid,exp,exp.token)),{valid:false,portrait_local_allowed:false});
 await as(guardian);eq((await q(call('guardian_status',C,sKid))).state,'expired');await deny(portrait(C,sKid,7));eq((await q(call('guardian_request',C,sKid,id(454)))).state,'pending');
 // Nullable status in a fixture with no NOT NULL constraint still must not resurrect on reactivation.
 await as(adult);const priorC=await q(call('consent',C,sA));const freshC=await q(decide(C,sA,priorC.version));eq(freshC.version,priorC.version+1);await as(mgr);
 const priorCard=await q(mine(C,sA));const nullableCard=await q(issue(C,sA,enA,priorCard.revision,id(450),true,1));eq((await q(verify(C,nullableCard.token))).valid,true);
 await e(`reset role;update public.clubes set activo=null where id='${C}';update public.clubes set activo=true where id='${C}'`);
 await as(mgr);eq((await q(verify(C,nullableCard.token))).valid,false);eq((await q(mine(C,sA))).state,'revoked');
 // Non-owner deployment privilege test: disposable fixture roles, no RLS bypass required
 // to CREATE TRIGGER on an Auth table via scoped privileges. Production owner differs.
 if(secondConnection){
  await e('reset role;create role fixture_auth_owner;create role fixture_migrator;alter table auth.users owner to fixture_auth_owner;grant usage on schema auth,kx_club_card_private to fixture_migrator;grant select,update,trigger on auth.users to fixture_migrator;grant execute on function kx_club_card_private.on_auth_eligibility_change() to fixture_migrator;set role fixture_migrator');
  eq(await q("select (current_user<>pg_get_userbyid(relowner) and has_table_privilege(current_user,'auth.users','TRIGGER')) v from pg_class where oid='auth.users'::regclass"),true);
  await e("begin;select 1 from auth.users limit 1 for share;create trigger fixture_non_owner_auth_delete after delete on auth.users for each row execute function kx_club_card_private.on_auth_eligibility_change();commit");
  await e('reset role');eq(await q("select count(*)::int v from pg_trigger where tgrelid='auth.users'::regclass and tgname='fixture_non_owner_auth_delete'"),1);
  await e('drop trigger fixture_non_owner_auth_delete on auth.users;revoke execute on function kx_club_card_private.on_auth_eligibility_change() from fixture_migrator');
 }
 // Additional indexes and hardening do not grant any new client access.
 await e('reset role');eq(await q("select count(*)::int v from pg_indexes where schemaname='kx_club_card_private' and indexname in ('club_card_guardian_actor_open_idx','club_card_consent_actor_open_idx','club_card_active_enrollment_idx','club_card_audit_scope_idx')"),4);
 await as('', 'anon','');await deny(call('revoke',C,sKid,minorAfter.card.revision,true),/permission denied/);await as('', 'service_role','');await deny(verify(C,minorAfter.token),/permission denied/);
 const adversarialChecks=checks;
 await e('reset role');await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_owner_aal2_REVIEW.sql',import.meta.url),'utf8'));
 await as(owner,'authenticated',uidSession(owner),'aal1');await deny(call('guardian_queue',50,0));await deny(call('guardian_review',id(451),2,'revoke',null,null,true));
 await as(owner,'authenticated',uidSession(owner),'');await deny(call('guardian_queue',50,0));
 await as(mgr,'authenticated',uidSession(mgr),'aal2');await deny(call('guardian_queue',50,0));
 await as(owner,'authenticated',uidSession(owner),'aal2');eq(typeof (await q(call('guardian_queue',50,0))).total,'number');
 await as(owner,'authenticated',id(999),'aal2');await deny(call('guardian_queue',50,0));
 // The release switch is review-only and reverses issuance without altering
 // authorization or deleting historical records. Refuse activation on policy drift.
 const activationChecks=checks;
 const activate=fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_activation_REVIEW.sql',import.meta.url),'utf8');
 const deactivate=fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_deactivation_REVIEW.sql',import.meta.url),'utf8');
 await e('reset role');await e(deactivate);eq(await q('select enabled v from kx_club_card_private.config where singleton'),false);
 const historicalCount=await q('select count(*)::int v from kx_club_card_private.cards');
 await as(mgr);await deny(call('consent',C,sA),/CLUB_CARD_DISABLED/);eq(await q(verify(C,'a'.repeat(64))),{valid:false,state:'unavailable'});
 await as(adult);eq(typeof (await q(call('my_withdrawals',50,0))).total,'number');
 await e('reset role;alter table kx_club_card_private.cards disable row level security');
 await assert.rejects(()=>e(activate),/CLUB_CARD_PRIVATE_PERIMETER_INVALID/);checks++;
 await e('rollback;alter table kx_club_card_private.cards enable row level security');
 eq(await q('select enabled v from kx_club_card_private.config where singleton'),false);
 await e('grant execute on function public.kx_club_card_verify_v1(uuid,text) to anon');
 await assert.rejects(()=>e(activate),/CLUB_CARD_RPC_PERIMETER_INVALID/);checks++;
 await e('rollback;revoke execute on function public.kx_club_card_verify_v1(uuid,text) from anon');
 eq(await q('select enabled v from kx_club_card_private.config where singleton'),false);
 await e(activate);await e(activate);eq(await q('select enabled v from kx_club_card_private.config where singleton'),true);
 eq(await q('select count(*)::int v from kx_club_card_private.cards'),historicalCount);
 await e(deactivate);eq(await q('select enabled v from kx_club_card_private.config where singleton'),false);
 console.log('PASS',checks-activationChecks,'guarded reversible activation assertions');
 console.log(`${baseChecks} base + ${portraitChecks-baseChecks} portrait + ${adversarialChecks-portraitChecks} adversarial + ${activationChecks-adversarialChecks} Owner MFA + ${checks-activationChecks} activation assertions = ${checks} PASS; ${contracts} real SQL → frontend DTO checks`);assert.ok(contracts>=48);
 // Crest design is separate from fingerprint and token, and validates public club-owned Storage paths.
 await e("reset role;update kx_club_card_private.config set enabled=true;create table public.club_branding_history(club_id uuid,snapshot jsonb);create schema storage;create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;create policy fixture_broad_select on storage.objects for select to authenticated using(true);create policy fixture_broad_update on storage.objects for update to authenticated using(true) with check(true);create policy fixture_broad_delete on storage.objects for delete to authenticated using(true)");
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_individual_design_REVIEW.sql',import.meta.url),'utf8'));
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_crests_REVIEW.sql',import.meta.url),'utf8'));
 const prefix='https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/club-public-media/';
 const logoA=prefix+C+'/public-club-logo/demo.png', logoB=prefix+C+'/public-club-logo/demo2.png';
 await e(`insert into storage.objects(bucket_id,name,metadata) values ('club-public-media','${C}/public-club-logo/demo.png','{"mimetype":"image/png"}'),('club-public-media','${C}/public-club-logo/demo2.png','{"mimetype":"image/png"}')`);
 const crestPath=club=>club+'/public-club-card-crest/'+id(777)+'.png';const assetInsert=club=>`insert into storage.objects(bucket_id,name,metadata) values('club-public-media','${crestPath(club)}','{"mimetype":"image/png"}')`;await as(mgr);await e(assetInsert(C));await deny(assetInsert(D),/row-level security/);await as(mgrB);await e(assetInsert(D));await deny(assetInsert(C),/row-level security/);await as(adult);await deny(assetInsert(C),/row-level security/);await deny(`insert into storage.objects(bucket_id,name) values('club-public-media','${C}/public-club-logo/${id(778)}.png')`,/row-level security/);await as(mgr);eq((await q(`with rows as (update storage.objects set metadata='{}' where name='${crestPath(C)}' returning 1) select count(*)::int v from rows`)),0);eq((await q(`with rows as (delete from storage.objects where name='${crestPath(D)}' returning 1) select count(*)::int v from rows`)),0);await as(adult);eq((await q(`with rows as (update storage.objects set metadata='{}' where name='${crestPath(C)}' returning 1) select count(*)::int v from rows`)),0);eq((await q(`with rows as (delete from storage.objects where name='${crestPath(C)}' returning 1) select count(*)::int v from rows`)),0);await as(mgr);
 const crests=(club,rev,urls)=>`select public.kx_club_card_crests_save_v1('${club}',${rev},array[${urls.map(x=>"'"+x+"'").join(',')}]::text[]) v`;
 await as(adult);const previous=await q(call('consent',C,sA));eq((await q(decide(C,sA,previous.version))).state,'approved');await as(mgr);const latest=await q(mine(C,sA));const freshCrestCard=await q(issue(C,sA,enA,latest.revision,id(499),true,1));eq((await q(verify(C,freshCrestCard.token))).valid,true);eq((await q(call('template',C))).crest_revision,0);eq((await q(crests(C,0,[logoA,prefix+crestPath(C)]))).crest_urls,[logoA,prefix+crestPath(C)]);eq((await q(`with rows as (delete from storage.objects where name='${crestPath(C)}' returning 1) select count(*)::int v from rows`)),0);eq((await q(call('crest_orphans',C))).urls,[]);const redesigned=await q(mine(C,sA));eq(redesigned.card.crest_urls,[logoA,prefix+crestPath(C)]);eq(redesigned.card.revision,freshCrestCard.card.revision);eq((await q(verify(C,freshCrestCard.token))).valid,true);eq((await q(check(C,sA,freshCrestCard,freshCrestCard.token))).valid,true);await as(adult);eq((await q(mine(C,sA))).card.crest_urls,[logoA,prefix+crestPath(C)]);await as(mgr);
 await deny(crests(C,0,[]));await deny(crests(C,1,[logoA,logoA]));await deny(crests(C,1,[prefix+D+'/public-club-logo/demo.png']));await deny(crests(C,1,['https://evil.invalid/logo.png']));await deny(crests(C,1,[prefix+C+'/public-club-logo/missing.png']));await deny(crests(D,0,[]));await deny('select * from kx_club_card_private.crest_designs');
 await as(adult);await deny(crests(C,1,[]));await as(mgr,'anon');await deny(crests(C,1,[]));await as(mgr);eq((await q(crests(C,1,[]))).crest_revision,2);eq((await q(call('template',C))).crest_urls,[]);eq((await q(call('crest_orphans',C))).urls,[prefix+crestPath(C)]);await deny(call('crest_orphans',D));await as(adult);await deny(call('crest_orphans',C));await as(mgr);eq((await q(`with rows as (delete from storage.objects where name='${crestPath(C)}' returning 1) select count(*)::int v from rows`)),1);eq((await q(call('crest_orphans',C))).urls,[]);eq((await q(call('crest_exists',C,prefix+crestPath(C)))).exists,false);await deny(call('crest_exists',C,logoA));await deny(call('crest_exists',C,prefix+crestPath(D)));await deny(crests(C,2,[prefix+crestPath(C)]));await as(mgrB);eq((await q(`with rows as (delete from storage.objects where name='${crestPath(D)}' returning 1) select count(*)::int v from rows`)),1);await as(mgr);await e(assetInsert(C));await e('reset role');await e(`insert into public.club_branding_history values('${C}',jsonb_build_object('logo_url','${prefix+crestPath(C)}'))`);await as(mgr);eq((await q(call('crest_orphans',C))).urls,[]);eq((await q(`with rows as (delete from storage.objects where name='${crestPath(C)}' returning 1) select count(*)::int v from rows`)),0);await e('reset role;delete from public.club_branding_history');await as(mgr);
 await e('begin isolation level repeatable read');eq((await q(`with rows as (delete from storage.objects where name='${crestPath(C)}' returning 1) select count(*)::int v from rows`)),0);await e('rollback');await e('begin isolation level repeatable read');await deny(crests(C,2,[prefix+crestPath(C)]),/CLUB_CARD_INVALID/);await e('rollback');
 if(secondConnection){
  // Race A: reference is written first, deletion waits and then sees newly committed ref.
  await e('begin');eq((await q(crests(C,2,[prefix+crestPath(C)]))).crest_revision,3);
  await secondConnection.query(`reset role;set app.actor='${mgr}';set app.session='${uidSession(mgr)}';set role authenticated`);
  const deletion=secondConnection.query(`delete from storage.objects where name='${crestPath(C)}' returning 1`).then(r=>r.rowCount);
  await e('reset role');const blocked=await waitForLock(db,secondConnection);await e('commit');eq(blocked,true);eq(await deletion,0);
  await as(mgr);eq((await q(crests(C,3,[]))).crest_revision,4);
  // Race B: delete wins; waiting save must reject missing object, leaving revision unchanged.
  await e('begin');eq((await q(`with rows as (delete from storage.objects where name='${crestPath(C)}' returning 1) select count(*)::int v from rows`)),1);
  const save=secondConnection.query(crests(C,4,[prefix+crestPath(C)])).then(r=>({result:r.rows[0].v}),e=>({error:e.message}));
  await e('reset role');const waiting=await waitForLock(db,secondConnection);await e('commit');eq(waiting,true);eq((await save).error,'CLUB_CARD_INVALID');await as(mgr);eq((await q(call('template',C))).crest_revision,4);
  console.log('PASS concurrent crest reference and deletion both lock orderings');
 }
 await e('reset role');eq(await q("select has_function_privilege('authenticated','public.kx_club_card_crests_save_v1(uuid,integer,text[])','execute') v"),true);eq(await q("select has_function_privilege('anon','public.kx_club_card_crests_save_v1(uuid,integer,text[])','execute') v"),false);eq(await q("select has_function_privilege('authenticated','kx_club_card_private.card_model(kx_club_card_private.cards)','execute') v"),false);eq(await q("select has_function_privilege('service_role','kx_club_card_private.crest_urls(uuid)','execute') v"),false);eq(await q("select has_function_privilege('anon','public.kx_club_card_crest_delete_allowed_v1(text,text)','execute') v"),false);eq(await q("select has_function_privilege('authenticated','public.kx_club_card_crest_orphans_v1(uuid)','execute') v"),true);eq(await q("select has_function_privilege('anon','public.kx_club_card_crest_exists_v1(uuid,text)','execute') v"),false);eq(await q("select has_function_privilege('authenticated','kx_club_card_private.crest_unreferenced(uuid,text)','execute') v"),false);eq(await q("select relrowsecurity v from pg_class where oid='kx_club_card_private.crest_designs'::regclass"),true);console.log('PASS club crest revision, scope, URL, storage existence, active QR, readback and reset checks');



}finally{await db.close()}
