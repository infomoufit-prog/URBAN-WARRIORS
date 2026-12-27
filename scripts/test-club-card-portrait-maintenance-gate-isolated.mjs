import fs from 'node:fs';
import assert from 'node:assert/strict';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
import {assertClubCardContract} from './club-card-contract-assertions.mjs';
import jpeg from 'jpeg-js';
import {createClubPortraitTransport} from '../supabase/functions/club-card-portrait-v1/transport.mjs';
import {createMaintenanceHandler,verifyGitHubOIDC,githubKeys,ISSUER,AUDIENCE,JWKS_URL,storageObjectAbsent} from '../supabase/functions/club-card-portrait-maintenance-v2/transport.mjs';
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
 await e("ALTER TABLE storage.buckets ADD COLUMN versioning_status text NOT NULL DEFAULT 'DISABLED'");
 await e(fs.readFileSync(new URL('../supabase/deploy/core_2027_club_card_portrait_maintenance_gate_REVIEW.sql',import.meta.url),'utf8'));
 const denied=sql=>deny(sql,/CLUB_PORTRAIT_|CLUB_CARD_|permission denied/);
 const health=()=>q('select kx_club_card_private.portrait_maintenance_health_v2() v');
 const ctl=(n,arg='')=>q('select kx_club_card_private.portrait_'+n+'_v2('+arg+') v');
 const portrait=(name,...args)=>`select public.kx_cc_portrait_${name}_v1(${args.map(a=>a===null?'null':typeof a==='boolean'||typeof a==='number'?String(a):"'"+a.replaceAll("'","''")+"'").join(',')}) v`;
 const avail=(club,socio)=>`select public.kx_club_card_portrait_availability_v2('${club}','${socio}') v`;
 const key='a'.repeat(64),exp=()=>new Date(Date.now()+300000).toISOString();
 const begin=(hash=key,expires=exp())=>`select public.kx_cc_portrait_maintenance_begin_v2('${hash}','${expires}') v`;
 const finish=(hash,purged,failed,probe)=>`select public.kx_cc_portrait_maintenance_finish_v2('${hash}',${purged},${failed},${probe===null?'null':probe}) v`;
 eq((await health()).ready,false);eq((await health()).maintenance_enabled,false);
 await denied('select kx_club_card_private.portrait_activate_v2() v');
 for(const role of ['anon','authenticated','service_role']){
  for(const name of ['portrait_maintenance_runs_v2','portrait_maintenance_config_v2'])eq((await db.query("select has_table_privilege('"+role+"','kx_club_card_private."+name+"','SELECT,INSERT,UPDATE,DELETE') v")).rows[0].v,false);
  await as(adult,role);await denied('select kx_club_card_private.portrait_activate_v2() v');
  if(role!=='service_role')await denied(begin());else eq((await q(begin())).accepted,false);
  await e('reset role');
 }
 await as(adult);await q(decide(C,sA,0,true,true));await as(mgr);const a=await q(issue(C,sA,enA,0,id(6000)));
 const scope=(u)=>[u,uidSession(u),C,sA,a.card.card_id,a.card.revision];
 await as(mgr);eq((await q(avail(C,sA))).storage_enabled,false);eq((await q(avail(C,sA))).uploads_ready,false);await denied(avail(D,sA));
 await as(adult);const p=await q(`select public.kx_club_card_portrait_permission_record_v2('${C}','${sA}',1,'club-card-persistent-manager-v2',null,null,true) v`);eq(p.approved,true);
 await as(mgr);eq((await q(avail(C,sA))).can_remove,true);
 await e('reset role');eq(await ctl('set_maintenance','true'),true);await denied('select kx_club_card_private.portrait_activate_v2() v');
 // Real cryptography: sign fixture JWTs with a generated RSA-2048 private key; test exact GitHub scope.
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);Object.assign(jwk,{kid:'fixture-key',alg:'RS256',use:'sig'});
 const b64=bytes=>Buffer.from(bytes).toString('base64url'),now=Math.floor(Date.now()/1000);
 const claims={iss:ISSUER,aud:AUDIENCE,sub:'repo:infomoufit-prog@313490313/URBAN-WARRIORS@1324270326:environment:club-card-maintenance',repository:'infomoufit-prog/URBAN-WARRIORS',repository_id:'1324270326',repository_owner_id:'313490313',ref:'refs/heads/main',ref_type:'branch',workflow_ref:'infomoufit-prog/URBAN-WARRIORS/.github/workflows/kx-club-card-portrait-maintenance.yml@refs/heads/main',environment:'club-card-maintenance',event_name:'push',runner_environment:'github-hosted',run_id:'101',run_attempt:'1',jti:id(8800),iat:now,nbf:now,exp:now+300};
 const sign=async(p=claims,h={alg:'RS256',kid:'fixture-key',typ:'JWT'})=>{const message=b64(JSON.stringify(h))+'.'+b64(JSON.stringify(p));return message+'.'+b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(message)));};
 const verify=token=>verifyGitHubOIDC(token,{getKeys:async()=>({keys:[jwk]}),now});
 const token=await sign(),identity=await verify(token);eq(identity.jtiHash.length,64);eq(identity.expiresAt,new Date(claims.exp*1000).toISOString());
 const legacy=await sign({...claims,sub:'repo:infomoufit-prog/URBAN-WARRIORS:environment:club-card-maintenance'});eq((await verify(legacy)).jtiHash,identity.jtiHash);
 // GitHub official sample: not-before 600s before issuance; only the 300s actual lifetime is valid.
 const providerTiming=await sign({...claims,nbf:now-600,exp:now+300});eq((await verify(providerTiming)).jtiHash,identity.jtiHash);
 for(const patch of [{nbf:now-601},{nbf:now+31},{iat:now-601,nbf:now-601,exp:now+1},{exp:now+601}]){
  await assert.rejects(verify(await sign({...claims,...patch})),/oidc_time/);checks++;
 }
 const codes=[];const diagnostic=createMaintenanceHandler({verify,rpc:async()=>{throw Error('RPC must not be called on rejected JWT');},storage:{},onReject:c=>codes.push(c)});
 const rejectReq=jwt=>new Request('https://fixture.invalid',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+jwt},body:'{"action":"maintenance"}'});
 for(const [patch,code] of [[{nbf:now-601},'oidc_time'],[{jti:'wrong'},'oidc_run'],[{repository_id:'wrong'},'oidc_scope']]){
  const rejected=await diagnostic(rejectReq(await sign({...claims,...patch})));eq(rejected.status,403);eq(await rejected.json(),{ok:false,error:'unavailable'});eq(codes.at(-1),code);
 }
 for(const [field,value] of Object.entries({iss:'https://evil.invalid',aud:'wrong',sub:'repo:fork/repo:environment:club-card-maintenance',repository_id:'wrong',repository_owner_id:'wrong',ref:'refs/heads/review',ref_type:'tag',workflow_ref:'other.yml@refs/heads/main',environment:'other',event_name:'pull_request',runner_environment:'self-hosted',jti:'wrong',exp:now-1,iat:now+60,nbf:now+60,job_workflow_ref:'other'})){
  await assert.rejects(verify(await sign({...claims,[field]:value})));checks++;
 }
 for(const header of [{alg:'none',kid:'fixture-key'},{alg:'HS256',kid:'fixture-key'},{alg:'RS256',kid:'wrong'},{alg:'RS256',kid:'fixture-key',jku:'https://evil.invalid'},{alg:'RS256',kid:'fixture-key',crit:['b64']}]){await assert.rejects(verify(await sign(claims,header)));checks++;}
 const pieces=token.split('.');await assert.rejects(verify(pieces[0]+'.'+b64(JSON.stringify({...claims,run_id:'123'}))+'.'+pieces[2]));checks++;
 await assert.rejects(verifyGitHubOIDC(token,{getKeys:async()=>{throw Error('network');},now}));checks++;
 await assert.rejects(verifyGitHubOIDC(token,{getKeys:async()=>({keys:[jwk,jwk]}),now}));checks++;
 // Fixed JWKS URL / strict TLS/no redirects; network failure is closed.
 eq((await githubKeys(async(url,opts)=>{eq(url,JWKS_URL);eq(opts.redirect,'error');eq(opts.cache,'no-store');return new Response(JSON.stringify({keys:[jwk]}));})()).keys.length,1);
 for(const [status,body,expected] of [[404,'',true],[404,'{"code":"NoSuchKey"}',true],[400,'{"statusCode":"404","error":"not_found"}',true],[404,'{"code":"NoSuchBucket"}',false],[400,'{"code":"InvalidRequest"}',false],[403,'{"error":"not_found"}',false],[200,'not absent',false]])eq(await storageObjectAbsent(new Response(body,{status})),expected);
 let fetchCount=0,time=1000,networkOK=true;
 const cachedKeys=githubKeys(async()=>{fetchCount++;if(!networkOK)throw Error('network');return new Response(JSON.stringify({keys:[jwk]}));},{clock:()=>time});
 await Promise.all([cachedKeys(),cachedKeys(),cachedKeys()]);eq(fetchCount,1);await cachedKeys();eq(fetchCount,1);
 time+=301000;networkOK=false;await assert.rejects(cachedKeys());checks++;eq(fetchCount,2);await assert.rejects(cachedKeys());checks++;eq(fetchCount,2);
 time+=31000;networkOK=true;await cachedKeys();eq(fetchCount,3);
 // Deadline must finalize a failed aggregate rather than processing unbounded objects.
 let tick=0,receipt=null;
 const boundedHandler=createMaintenanceHandler({verify:async()=>identity,clock:()=>tick===0?(tick++,0):90000,rpc:async(n,args)=>n.includes('begin')?{accepted:true,probe_required:false}:n.includes('candidates')?[{id:id(8900),key:C+'/'+sA+'/'+id(8900)+'.jpg'}]:n.includes('finish')?(receipt=args,true):false,storage:{remove:async()=>{throw Error('must not delete after deadline');}}});
 const boundedReq=new Request('https://fixture.invalid',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:'{"action":"maintenance"}'});
 eq((await boundedHandler(boundedReq)).status,503);eq(receipt.p_failed,1);eq(receipt.p_purged,0);
 // The same SQL-backed handler used by the Edge function. Only local bytes and metadata.
 const memory=new Map(),literals=v=>v===null?'null':typeof v==='number'||typeof v==='boolean'?String(v):"'"+String(v).replaceAll("'","''")+"'";
 const rpc=async(name,args)=>{await as(adult,'service_role');return (await db.query('select public.'+name+'('+Object.entries(args).map(([k,v])=>k+' => '+literals(v)).join(',')+') v')).rows[0].v;};
 let probes=0,probeFail=false;
 const probeKey='__maintenance__/kx-portrait-probe.jpg',synthetic=Uint8Array.from(jpeg.encode({width:1,height:1,data:new Uint8Array([0,0,0,255])},85).data);
 const storage={remove:async key=>{memory.delete(key);await e(`reset role;delete from storage.objects where bucket_id='kx-club-card-portrait-v1' and name=${literals(key)}`);return true;},probe:async()=>{probes++;memory.set(probeKey,synthetic);await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${probeKey}','{}')`);if(probeFail)return false;eq(jpeg.decode(memory.get(probeKey)).width,1);return await storage.remove(probeKey)&&!memory.has(probeKey);}};
 const handler=createMaintenanceHandler({verify,rpc,storage});
 const req=(jwt,body={action:'maintenance'},origin=null)=>new Request('https://fixture.invalid',{method:'POST',headers:{'content-type':'application/json',...(jwt?{authorization:'Bearer '+jwt}:{}),...(origin?{origin}:{})},body:JSON.stringify(body)});
 eq((await handler(req(null))).status,401);eq((await handler(req(token,{action:'maintenance'},'https://evil.invalid'))).status,403);eq((await handler(req(token,{action:'maintenance',object:'x'}))).status,400);
 eq((await health()).ready,false);
 const first=await handler(req(token));eq(first.status,200);eq(await first.json(),{ok:true,purged:0,failed:0});eq(probes,1);eq(memory.size,0);
 await e('reset role');eq((await health()).ready,true);eq((await health()).last_probe_success!==null,true);
 await e("update storage.buckets set versioning_status='ENABLED' where id='kx-club-card-portrait-v1'");eq((await health()).ready,false);await denied('select kx_club_card_private.portrait_activate_v2() v');
 await as(adult,'service_role');eq((await q(begin('c'.repeat(64)))).accepted,false);
 await e("reset role;update storage.buckets set versioning_status='DISABLED' where id='kx-club-card-portrait-v1'");eq((await health()).ready,true);
 await e("alter table storage.objects disable row level security");eq((await health()).ready,false);
 await e("alter table storage.objects enable row level security");eq((await health()).ready,true);

 eq((await handler(req(token))).status,409);
 const token2=await sign({...claims,jti:id(8801),event_name:'schedule'});eq((await handler(req(token2))).status,409);
 await e('reset role');eq(await ctl('activate'),true);
 await as(mgr);eq((await q(avail(C,sA))).uploads_ready,true);
 await as(mgr,'service_role');eq((await q(portrait('read',...scope(mgr)))).can_write,true);
 const ep=await q(portrait('epoch',...scope(mgr)));
 const photo=await q(portrait('reserve',...scope(mgr),id(8990),null,'club-card-persistent-portrait-v1','b'.repeat(64),synthetic.length,ep));
 memory.set(photo.key,synthetic);
 await e(`reset role;insert into storage.objects(bucket_id,name,metadata) values('kx-club-card-portrait-v1','${photo.key}',jsonb_build_object('mimetype','image/jpeg','size',${synthetic.length}))`);
 await as(mgr,'service_role');eq((await q(portrait('attach',...scope(mgr),photo.id))).state,'attached');
 // Missed scheduler: retain read and withdrawal, deny every new write, independently of UI.
 await e("reset role;update kx_club_card_private.portrait_maintenance_runs_v2 set started_at=now()-interval '92 minutes',finished_at=now()-interval '91 minutes'");
 eq((await health()).ready,false);await as(mgr);const av=await q(avail(C,sA));eq(av.uploads_ready,false);eq(av.can_remove,true);
 await as(mgr,'service_role');const stale=await q(portrait('read',...scope(mgr)));eq(stale.can_write,false);eq(stale.portrait.id,photo.id);await denied(portrait('epoch',...scope(mgr)));
 await e('reset role');eq(await ctl('deactivate'),true);await denied("select kx_club_card_private.portrait_set_maintenance_v2(false) v");
 await as(adult,'service_role');eq((await q(portrait('read',...scope(adult)))).portrait.id,photo.id);eq(await q(portrait('remove',adult,uidSession(adult),C,sA,photo.id)),true);
 await e("reset role;update kx_club_card_private.portraits_v1 set changed_at=now()-interval '16 minutes' where state='purge'");
 const cleanup=await handler(req(token2));eq(cleanup.status,200);eq(await cleanup.json(),{ok:true,purged:1,failed:0});eq(probes,1);eq(memory.size,0);
 await e('reset role');eq((await health()).ready,true);eq(await ctl('set_maintenance','false'),true);eq((await health()).ready,false);
 // Re-enable on separate operator instruction, stale weekly proof requires probe. Failed receipt and stale leftover block activation.
 eq(await ctl('set_maintenance','true'),true);
 await e("update kx_club_card_private.portrait_maintenance_runs_v2 set started_at=now()-interval '8 days',finished_at=now()-interval '8 days',expires_at=now()-interval '8 days'");
 const token3=await sign({...claims,jti:id(8802),event_name:'workflow_dispatch'});probeFail=true;
 const failed=await handler(req(token3));eq(failed.status,503);eq(await failed.json(),{ok:false,purged:0,failed:1});
 await e('reset role');eq((await health()).ready,false);await denied('select kx_club_card_private.portrait_activate_v2() v');await denied('select kx_club_card_private.portrait_set_maintenance_v2(false) v');
 // A dishonest success cannot be recorded while probe storage metadata remains.
 await e("update kx_club_card_private.portrait_maintenance_runs_v2 set started_at=now()-interval '6 minutes' where failed=1");
 await as(adult,'service_role');eq((await q(begin(key))).probe_required,true);eq(await q(finish(key,0,0,true)),false);
 await storage.remove(probeKey);await as(adult,'service_role');eq(await q(finish(key,0,1,false)),true);
 await e('reset role');eq((await health()).ready,false);eq(await ctl('set_maintenance','false'),true);
 console.log('PASS '+checks+' maintenance gate assertions · real RSA/JWT signature + SQL/RLS + local synthetic JPEG metadata; no production traffic.');
}finally{await db.close();}
