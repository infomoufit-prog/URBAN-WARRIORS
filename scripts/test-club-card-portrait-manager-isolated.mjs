import fs from 'node:fs';
import assert from 'node:assert/strict';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
import {assertClubCardContract} from './club-card-contract-assertions.mjs';
import jpeg from 'jpeg-js';
import {createClubPortraitTransport} from '../supabase/functions/club-card-portrait-v1/transport.mjs';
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

 // Same complete source-schema fixture as documentary issuance, no remote access.
 await e(`create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,unique(bucket_id,name));alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated,service_role;grant select,insert,update,delete on storage.objects to anon,authenticated;create policy deliberately_broad_fixture on storage.objects for all to anon,authenticated using(true) with check(true);`);
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_persistent_portrait_REVIEW.sql',import.meta.url),'utf8'));
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_portrait_manager_REVIEW.sql',import.meta.url),'utf8'));
 const portrait=(name,...args)=>`select public.kx_cc_portrait_${name}_v1(${args.map(a=>a===null?'null':typeof a==='boolean'||typeof a==='number'?String(a):"'"+a.replaceAll("'","''")+"'").join(',')}) v`;
 const policyCheck=(await db.query("select relrowsecurity from pg_class where oid='kx_club_card_private.portrait_manager_permissions_v2'::regclass")).rows[0];eq(policyCheck.relrowsecurity,true);
 for(const role of ['anon','authenticated','service_role'])eq((await db.query("select has_table_privilege('"+role+"','kx_club_card_private.portrait_manager_permissions_v2','SELECT,INSERT,UPDATE,DELETE') v")).rows[0].v,false);
 const policy='club-card-persistent-portrait-v1',hash='a'.repeat(64),n=20;
 const denied=sql=>deny(sql,/CLUB_PORTRAIT_|CLUB_CARD_|permission denied|row-level security/);
 await as(adult);await q(decide(C,sA,0,true,true));await as(mgr);const a=await q(issue(C,sA,enA,0,id(6000)));
 const scope=(u,c=a,club=C,socio=sA,session=uidSession(u))=>[u,session,club,socio,c.card.card_id,c.card.revision];
 const read=(...args)=>portrait('read',...args),epoch=(...args)=>portrait('epoch',...args);
 const reserve=(sc,request,expected,ep)=>portrait('reserve',...sc,request,expected,policy,hash,n,ep);
 const attach=(sc,photo)=>portrait('attach',...sc,photo);
 const remove=(u,expected,club=C,socio=sA)=>portrait('remove',u,uidSession(u),club,socio,expected);
 await as(adult,'service_role');await denied(read(...scope(adult)));
 await e('reset role;update kx_club_card_private.portrait_config_v1 set enabled=true');
 await as(adult);await denied(read(...scope(adult)));await as(adult,'anon');await denied(read(...scope(adult)));
 await as(adult,'service_role');eq(await q(read(...scope(adult))),{can_write:true,portrait:null});
 eq(await q(read(...scope(mgr))),{can_write:false,portrait:null});
 await denied(read(...scope(mgrB)));await denied(read(...scope(other)));await denied(read(...scope(adult,a,C,sA,uidSession(other))));
 await denied(epoch(...scope(mgr)));await denied(read(...scope(adult,a,D,sB)));
 const ep=await q(epoch(...scope(adult)));eq(ep,null);
 const rs=await q(reserve(scope(adult),id(6001),null,ep));eq(rs.state,'reserved');
 eq(await q(reserve(scope(adult),id(6001),null,ep)),rs);await denied(attach(scope(adult),rs.id));
 await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${rs.key}',jsonb_build_object('mimetype','image/jpeg','size',${n}))`);
 await as(adult);eq((await db.query("select count(*)::int v from storage.objects where bucket_id='kx-club-card-portrait-v1'")).rows[0].v,0);
 await denied("insert into storage.objects(bucket_id,name) values('kx-club-card-portrait-v1','attacker')");
 await as(adult,'service_role');eq((await q(attach(scope(adult),rs.id))).state,'attached');
 eq((await q(read(...scope(mgr)))).portrait.id,rs.id);await denied(remove(mgr,rs.id));
 // The explicit holder-only withdrawal advances epoch and rejects stale uploads.
 eq(await q(remove(adult,rs.id)),true);eq((await q(read(...scope(adult)))).portrait,null);
 await denied(reserve(scope(adult),id(6002),null,ep));const fresh=await q(epoch(...scope(adult)));assert.notEqual(fresh,ep);checks++;
 const pending=await q(reserve(scope(adult),id(6003),null,fresh));eq(await q(remove(adult,null)),true);await denied(attach(scope(adult),pending.id));
 // Manager scope requires independently recorded persistent permission; existing local print is not sufficient.
 const authz=(club,socio,rev,ref=null,date=null,confirm=true)=>`select public.kx_club_card_portrait_permission_record_v2('${club}','${socio}',${rev},'club-card-persistent-manager-v2',${ref?"'"+ref+"'":'null'},${date?"'"+date+"'":'null'},${confirm}) v`;
 const authStatus=(club,socio)=>`select public.kx_club_card_portrait_permission_status_v2('${club}','${socio}') v`;
 const revokeAuth=(club,socio,rev)=>`select public.kx_club_card_portrait_permission_revoke_v2('${club}','${socio}',${rev}) v`;
 const today=new Date().toISOString().slice(0,10);
 await e("reset role;update kx_club_card_private.config set documentary_enabled=true");
 // The earlier v1 holder withdrawal in this fixture must block documentary re-authorization.
 await as(mgr);eq((await q(authStatus(C,sA))).can_record,false);
 await denied(authz(C,sA,1,id(7001),today));await denied(authz(D,sB,1,id(7001),today));
 await as(other);await denied(authStatus(C,sA));await denied(authz(C,sA,1,id(7001),today));
 await as(adult,'anon');await denied(authStatus(C,sA));
 await as(adult,'service_role');await denied(authStatus(C,sA));
 await as(adult);eq((await q(authz(C,sA,1))).approved,true);
 await as(mgr);await denied(authz(C,sA,1,id(7002),today));
 // Manager's independently signed evidence, exact other club and member.
 await as(adult);await q(decide(D,sB,0,true,true));
 await as(mgrB);const bcard=await q(issue(D,sB,enB,0,id(7201)));
 eq(bcard.card.print_copy,true);eq(bcard.card.portrait_local_allowed,false);
 eq((await q(check(D,sB,bcard,bcard.token))).valid,true);eq((await q(check(D,sB,bcard,bcard.token))).portrait_local_allowed,false);
 eq((await q(authStatus(D,sB))).can_record,true);
 await denied(authz(D,sB,1,id(7001),today,false));await denied(authz(D,sB,1));await denied(authz(D,sB,2,id(7001),today));await denied(authz(C,sA,1,id(7001),today));
 eq((await q(authz(D,sB,1,id(7001),today))).approved,true);
 await as(mgrB,'service_role');const bscope=scope(mgrB,bcard,D,sB),bres=await q(reserve(bscope,id(7202),null,await q(epoch(...bscope))));
 await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${bres.key}',jsonb_build_object('mimetype','image/jpeg','size',${n}))`);
 await as(mgrB,'service_role');eq((await q(attach(bscope,bres.id))).state,'attached');
 eq((await q(read(...bscope))).portrait.id,bres.id);
 await denied(read(...scope(mgr,bcard,D,sB)));
 await as(mgrB);const unchanged=await q(mine(D,sB));eq(unchanged.card.card_id,bcard.card.card_id);eq(unchanged.card.revision,bcard.card.revision);eq(unchanged.card.portrait_local_allowed,false);eq((await q(check(D,sB,bcard,bcard.token))).valid,true);eq((await q(check(D,sB,bcard,bcard.token))).portrait_local_allowed,false);

 await as(adult);eq(await q(revokeAuth(D,sB,1)),true);
 await as(mgrB,'service_role');eq((await q(read(...bscope))).portrait,null);await denied(epoch(...bscope));
 await as(mgr,'service_role');eq((await q(read(...scope(mgr)))).can_write,true);
 const mep=await q(epoch(...scope(mgr))),mr=await q(reserve(scope(mgr),id(7003),null,mep));
 await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${mr.key}',jsonb_build_object('mimetype','image/jpeg','size',${n}))`);
 const identity=(await db.query(`select grantor,uploader from kx_club_card_private.portraits_v1 where id='${mr.id}'`)).rows[0];eq(identity,{grantor:adult,uploader:mgr});
 await as(adult,'service_role');await denied(attach(scope(adult),mr.id));await denied(reserve(scope(adult),id(7003),null,mep));
 await as(mgr,'service_role');eq((await q(attach(scope(mgr),mr.id))).state,'attached');
 eq((await q(read(...scope(adult)))).portrait.id,mr.id);
 // A manager can remove their club's photo but cannot revoke the holder's permission.
 await as(mgr);await denied(revokeAuth(C,sA,1));
 await as(mgr,'service_role');eq(await q(remove(mgr,mr.id)),true);eq((await q(read(...scope(mgr)))).can_write,true);
 const upload=await q(reserve(scope(mgr),id(7004),null,await q(epoch(...scope(mgr)))));
 // Permission stays valid for replacements until holder withdrawal; withdrawal aborts in-flight upload.
 await as(adult);eq(await q(revokeAuth(C,sA,1)),true);
 await as(mgr);eq((await q(authStatus(C,sA))).can_record,false);await denied(authz(C,sA,1,id(7005),today));
 await as(mgr,'service_role');eq((await q(read(...scope(mgr)))).can_write,false);await denied(attach(scope(mgr),upload.id));await denied(epoch(...scope(mgr)));
 // Only the holder can reauthorize after revocation, online and with an explicit scope.
 await as(adult);eq((await q(authz(C,sA,1))).approved,true);
 await as(mgr,'service_role');eq((await q(read(...scope(mgr)))).can_write,true);
 // Role removal prevents another upload despite the registered permission.
 await e(`reset role;update public.miembros_club set activo=false where club_id='${C}' and perfil_id='${mgr}'`);
 await as(mgr,'service_role');await denied(epoch(...scope(mgr)));
 await e(`reset role;update public.miembros_club set activo=true where club_id='${C}' and perfil_id='${mgr}'`);
  // A verified tutor can write only for the corresponding child.
 await as(guardian);const gr=await q(call('guardian_request',C,sKid,id(6100)));
 await as(owner);await q(call('guardian_review',gr.request_id,gr.revision,'approve',id(6101),new Date(Date.now()+60*86400000).toISOString().slice(0,10),true));
 await as(guardian);await q(decide(C,sKid,0,true,true));
 await as(mgr);const kid=await q(issue(C,sKid,enKid,0,id(6102)));
 const ks=scope(guardian,kid,C,sKid);
 await as(guardian,'service_role');eq((await q(read(...ks))).can_write,true);await denied(epoch(...scope(pickup,kid,C,sKid)));await denied(epoch(...scope(guardian)));
 await as(mgr);eq((await q(authz(C,sKid,1,id(7100),today))).approved,true);
 await as(mgrB);await denied(authStatus(C,sKid));
 await as(mgr,'service_role');const km=scope(mgr,kid,C,sKid),kmp=await q(reserve(km,id(7101),null,await q(epoch(...km))));
 await as(guardian);eq(await q(revokeAuth(C,sKid,1)),true);
 await as(mgr,'service_role');await denied(attach(km,kmp.id));
 await as(guardian,'service_role');
 const kr=await q(reserve(ks,id(6103),null,await q(epoch(...ks))));
 await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${kr.key}',jsonb_build_object('mimetype','image/jpeg','size',${n}))`);
 await as(guardian,'service_role');await q(attach(ks,kr.id));
 await as(guardian);await q(call('consent_withdraw',C,sKid,1));
 await as(guardian,'service_role');await denied(read(...ks));await denied(attach(ks,kr.id));
 // Retired storage is private until a bounded cleanup confirms physical deletion.
 await e("reset role;update kx_club_card_private.portraits_v1 set changed_at=now()-interval '16 minutes' where state='purge'");
 await as(adult,'service_role');const candidates=await q(portrait('cleanup_candidates',25));assert.ok(candidates.some(x=>x.id===rs.id)&&candidates.some(x=>x.id===kr.id));checks++;
 eq(await q(portrait('cleanup_confirm',rs.id)),false);await e(`reset role;delete from storage.objects where name='${rs.key}'`);
 await as(adult,'service_role');eq(await q(portrait('cleanup_confirm',rs.id)),true);
 // Actual byte transport, SQL RPCs and private storage metadata in the same fixture.
 const memory=new Map();let edgeEnabled=true;
 const literals=v=>v===null?'null':typeof v==='boolean'||typeof v==='number'?String(v):"'"+String(v).replaceAll("'","''")+"'";
 const api=createClubPortraitTransport({enabled:()=>edgeEnabled,origins:new Set(['https://kombax.es']),codec:jpeg,
 authenticate:async request=>{const key=request.headers.get('authorization');return [mgr,adult,mgrB,other].includes(key)?{id:key,session:uidSession(key)}:null;},
 rpc:async(name,args)=>{assert.match(name,/^kx_cc_portrait_[a-z_]+_v1$/);await as(args.p_actor||adult,'service_role');return (await db.query('select public.'+name+'('+Object.entries(args).map(([k,v])=>k+' => '+literals(v)).join(',')+') v')).rows[0].v;},
 storage:{
  putIfAbsent:async(key,bytes)=>{if(memory.has(key))throw Error('immutable');memory.set(key,Uint8Array.from(bytes));await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1',${literals(key)},jsonb_build_object('mimetype','image/jpeg','size',${bytes.length}))`);},
  read:async(key)=>{if(!memory.has(key))throw Error('missing');return memory.get(key);},
  remove:async(key)=>{memory.delete(key);await e(`reset role;delete from storage.objects where bucket_id='kx-club-card-portrait-v1' and name=${literals(key)}`);return true;}
 },maintenanceAuthorized:async req=>req.headers.get('x-kx-cc-photo-maintenance')==='fixture-only'});
 const W=360,H=460,rgba=new Uint8Array(W*H*4).fill(127);for(let i=3;i<rgba.length;i+=4)rgba[i]=255;
 const jpegRaw=Buffer.from(jpeg.encode({width:W,height:H,data:rgba},86).data);
 // Add a small EXIF marker; backend decoder/re-encoder must strip it.
 const tagged=Buffer.concat([jpegRaw.subarray(0,2),Buffer.from([255,225,0,8,69,120,105,102,0,0]),jpegRaw.subarray(2)]).toString('base64');
 const request=(actor,body,origin='https://kombax.es',extra={})=>new Request('https://fixture.invalid/club-card-portrait-v1',{method:'POST',headers:{'content-type':'application/json',...(origin?{origin}:{}),...(actor?{authorization:actor}:{}),...extra},body:JSON.stringify(body)});
 const body={club:C,socio:sA,card:a.card.card_id,revision:a.card.revision};
 const saveBody={...body,action:'save',expected:null,requestId:id(7300),consent:true,consentVersion:policy,jpeg:tagged};
 const bad=await api(request(mgrB,saveBody));eq(bad.status,409);
 eq((await api(request(mgr,saveBody,'https://evil.invalid'))).status,403);
 eq((await api(request(null,saveBody))).status,401);
 eq((await api(request(mgr,{...saveBody,jpeg:'bad-image'}))).status,400);
 const saved=await api(request(mgr,saveBody));eq(saved.status,200);const savedData=await saved.json();eq(savedData.ok,true);
 const get=await api(request(adult,{...body,action:'read'}));eq(get.status,200);eq(get.headers.get('cache-control'),'private, no-store');const got=await get.json();eq(got.id,savedData.id);eq(Object.keys(got).sort(),['can_write','id','ok','photo']);
 const clean=Buffer.from(got.photo,'base64');eq(clean.includes(Buffer.from('Exif')),false);const dec=jpeg.decode(clean);eq([dec.width,dec.height],[360,460]);eq(memory.size,1);
 // New base consent version invalidates the old reusable permission and all old photo references.
 await as(adult);const c2=await q(decide(C,sA,1,true,true));eq(c2.version,2);eq((await q(authStatus(C,sA))).approved,false);
 eq((await api(request(mgr,{...body,action:'read'}))).status,409);
 // Purge is callable with the explicit maintenance secret only, even when the photo feature is OFF.
 edgeEnabled=false;
 await e("reset role;update kx_club_card_private.portraits_v1 set changed_at=now()-interval '16 minutes' where state='purge'");
 eq((await api(request(null,{action:'maintenance'},null))).status,403);
 const cleanup=await api(request(null,{action:'maintenance'},null,{'x-kx-cc-photo-maintenance':'fixture-only'}));eq(cleanup.status,200);eq((await cleanup.json()).ok,true);eq(memory.size,0);
 await e('reset role');eq((await db.query(`select count(*)::int v from storage.objects where name like '${C}/${sA}/%'`)).rows[0].v,0);
 // Holder withdrawal remains possible after losing the link and when the feature is disabled.
 await as(adult);eq((await q(authz(C,sA,2))).approved,true);
 await e(`reset role;update public.miembros_club set activo=false where club_id='${C}' AND perfil_id='${adult}';update kx_club_card_private.portrait_config_v1 set enabled=false`);
 await as(adult);eq(await q(revokeAuth(C,sA,2)),true);
 await denied(authStatus(C,sA));
 await e("reset role;update kx_club_card_private.portrait_config_v1 set enabled=false");
 await as(adult,'service_role');await denied(read(...scope(adult)));
 console.log('PASS '+checks+' isolated private portrait + reusable manager permission SQL assertions; includes generated JPEG bytes through actual Edge transport, synthetic storage metadata, no remote data.');
}finally{await db.close();}
