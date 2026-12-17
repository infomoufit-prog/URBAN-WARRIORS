// Run with Node 22 + npm ci, or KX_QA_DEPS pointing to an existing installation of this project's locked dependencies.
import assert from 'node:assert/strict';
import {randomUUID,randomInt} from 'node:crypto';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import net from 'node:net';
import {once} from 'node:events';
import readline from 'node:readline';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {createRequire} from 'node:module';
import * as invite from '../web/js/core/club-invite-entry.js';
async function verify({assert,randomUUID,randomInt,fs,path,tmpdir,net,once,readline,vm,stripTypeScriptTypes,createRequire,invite,root}){
 const deps=createRequire(path.join(process.env.KX_QA_DEPS||root,'package.json'));const {PGlite}=deps('@electric-sql/pglite');
 const read=f=>fs.readFile(path.join(root,f),'utf8'), migration=f=>read('supabase/migration_archive/R306_no_ejecutar/'+f);
 const temp=await fs.mkdtemp(path.join(tmpdir(),'kx-student-e2e-')),pg=path.join(temp,'pgdata');let db=new PGlite(pg);
 const ids=Object.fromEntries(['club','other','ficha','director','existing','stranger'].map((k,i)=>[k,'30000000-0000-4000-8000-00000000000'+(i+1)]));
 const existing='existing@example.invalid',future='future@example.invalid',wrong='wrong@example.invalid',prefix='http://127.0.0.1:57701';
 const v=async(q,p=[]) => (await db.query(q,p)).rows[0]?.v;
 const as=id=>v("select set_config('qa.uid',$1,false) v",[id||'']);
 function extract(src,name){
  const a=src.indexOf('create or replace function public.'+name+'('),b=src.indexOf('end $$;',a);
  assert.ok(a>=0&&b>a,'Missing function '+name);return src.slice(a,b+7);
 }
 const sockets=new Set();let sinkError;
 const smtp=net.createServer(socket=>{
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.setTimeout(5000,()=>socket.destroy());socket.on('error',()=>socket.destroy());
  const say=s=>socket.write(s+'\r\n');say('220 Kombax QA');
  let recipient='',acceptData=false,lines=[];
  void(async()=>{for await(const line of readline.createInterface({input:socket,crlfDelay:Infinity})){
   if(acceptData){
    if(line!=='.'){lines.push(line.startsWith('..')?line.slice(1):line);continue;}
    await db.query('insert into qa_inbox(recipient,body) values($1,$2)',[recipient,lines.join('\n')]);acceptData=false;lines=[];say('250 Stored in QA inbox');continue;
   }
   if(line==='QUIT'){say('221 Done');socket.end();break;}
   if(line==='DATA'&&recipient){acceptData=true;say('354 Enter body');continue;}
   if(/^EHLO |^MAIL FROM:/i.test(line)){say('250 OK');continue;}
   recipient=/^RCPT TO:<([a-z0-9._+-]+@example\.invalid)>$/i.exec(line)?.[1]||'';
   say(recipient?'250 OK':'550 Synthetic recipients only');
  }})().catch(error=>{sinkError=error;socket.destroy();});
 });
 smtp.listen(0,'127.0.0.1');await once(smtp,'listening');
 async function sendMail(to,text){
  assert.match(to,/^[a-z0-9._+-]+@example\.invalid$/i);
  const c=net.createConnection({host:'127.0.0.1',port:smtp.address().port});
  c.setTimeout(5000,()=>c.destroy(new Error('QA SMTP timeout')));
  const r=readline.createInterface({input:c,crlfDelay:Infinity}),it=r[Symbol.asyncIterator]();
  const expect=async code=>assert.equal((await it.next()).value?.slice(0,3),code);
  const say=async(line,code)=>{c.write(line+'\r\n');await expect(code);};
  try{
   await expect('220');await say('EHLO fixture.invalid','250');
   await say('MAIL FROM:<sandbox@example.invalid>','250');await say('RCPT TO:<'+to+'>','250');
   await say('DATA','354');await say('Content-Type: text/plain; charset=UTF-8\r\n\r\n'+text.replace(/\r?\n/g,'\r\n').replace(/^\./gm,'..')+'\r\n.','250');await say('QUIT','221');
  }finally{r.close();c.end();}
 }
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;
  create schema auth;
  create type public.rol_club as enum('direccion','secretaria','economia','comunicacion','monitor','alumno','familia');
  create table auth.users(id uuid primary key,email text unique not null,email_confirmed_at timestamptz,deleted_at timestamptz,user_metadata jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $q$select nullif(current_setting('qa.uid',true),'')::uuid$q$;
  create function auth.jwt() returns jsonb language sql stable as $q$select jsonb_build_object('email',email,'user_metadata',user_metadata) from auth.users where id=auth.uid()$q$;
  create table public.clubes(id uuid primary key,slug text,nombre text,activo boolean);
  create table public.miembros_club(club_id uuid,perfil_id uuid,rol public.rol_club,activo boolean,coordinacion boolean,primary key(club_id,perfil_id,rol));
  create function public.tiene_rol_club(uuid,variadic text[]) returns boolean language sql stable as $q$select exists(select 1 from public.miembros_club m where m.club_id=$1 and m.perfil_id=auth.uid() and m.activo and m.rol::text=any($2))$q$;
  create table public.perfiles(id uuid primary key,nombre text,apellidos text);
  create table public.socios(id uuid primary key,club_id uuid,email text,nombre text,apellidos text,estado text,perfil_id uuid,fecha_nacimiento date,kombax_acceso_estado text,kombax_acceso_email text,kombax_acceso_modo text,kombax_acceso_actualizado_en timestamptz,kombax_vinculado_en timestamptz);
  create table public.tutores_socios(club_id uuid,tutor_perfil_id uuid,socio_id uuid,parentesco text,contacto_principal boolean,primary key(club_id,tutor_perfil_id,socio_id));
  create table public.preinscripciones(id uuid default gen_random_uuid(),club_id uuid,kombax_activacion_estado text,estado text,kombax_invitacion_id uuid,email_acceso text,solicitante_perfil_id uuid);
  create table public.invitaciones_club(id uuid default gen_random_uuid() primary key,club_id uuid,email text,socio_id uuid,expira_en timestamptz,creado_en timestamptz default now(),email_enviado_en timestamptz,aceptado_por uuid,aceptado_en timestamptz,estado text default 'pendiente',tipo_invitacion text,email_estado text default 'pendiente',email_error text,codigo text,rol public.rol_club,invitado_por uuid,coordinacion boolean,nombre_destinatario text);
  create unique index qa_pending on public.invitaciones_club(club_id,lower(email),tipo_invitacion) where estado='pendiente';
  create table public.app_mutation_requests(request_id uuid primary key,user_id uuid,operation text,result jsonb);
  create table qa_inbox(id bigint generated always as identity,recipient text,body text);
  create table qa_confirmation(account_id uuid primary key,code text,used boolean default false);
  create function app_kombax_codigo_validar_seguro_v086(text,text,text) returns jsonb language sql as $q$select '{"valid":false}'::jsonb$q$;
  -- Future enrollment leaf is stubbed; real wrappers enforce the invitation and delegate here.
  create function app_mutate_v160_pre_invites_059(text,jsonb,uuid) returns jsonb language plpgsql as $q$
  declare r jsonb;club uuid;
  begin
   select id into club from public.clubes where slug=$2->>'club_slug' and activo;
   if club is null then raise exception 'Fixture requires an active club';end if;
   insert into public.preinscripciones(club_id,estado,email_acceso,solicitante_perfil_id) values(club,'enviada',auth.jwt()->>'email',auth.uid());
   r:=jsonb_build_object('ok',true,'data','{}'::jsonb,'operation',$1,'request_id',$3);
   insert into public.app_mutation_requests values($3,auth.uid(),$1,r);return r;
  end$q$;`);
  await db.query("insert into clubes values($1,'club-qa','Club de prueba',true),($2,'otro-club','Otro club',true)",[ids.club,ids.other]);
  await db.query("insert into socios(id,club_id,email,nombre,apellidos,estado,fecha_nacimiento) values($1,$2,$3,'Alumno','Existente','activo','1998-01-01')",[ids.ficha,ids.club,existing]);
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'director@example.invalid',now()),($2,$3,now()),($4,$5,now())",[ids.director,ids.existing,existing,ids.stranger,wrong]);
  await db.query("insert into miembros_club values($1,$2,'direccion',true,false)",[ids.club,ids.director]);
  const m59=await migration('059_kombax_invitation_codes.sql'),m58=await migration('249_kombax_identity_memberships_media_r58.sql'),m250=await migration('250_kombax_enrollment_activation_accounts_r59.sql');
  for(const [src,rpc] of [[m59,'app_kombax_invitation_code_v059'],[m59,'app_kombax_invitacion_crear_v059'],[m59,'app_kombax_invitacion_email_payload_v059'],[m58,'app_kombax_alumno_invitar_r58'],[m58,'app_kombax_invitacion_validar_v059'],[m250,'app_kombax_alumno_aceptar_r59']])await db.exec(extract(src,rpc));
  await db.exec(await migration('20261217151000_kx_student_invite_sender.sql'));
  await db.exec(await read('scripts/fixtures/account-code-live-fix16.sql'));
  await db.exec(await read('scripts/fixtures/student-invitation-live-fix16.sql'));
  for(const f of ['20261006213057_family_code_registration_result_fix16.sql','20261006213119_family_registration_variable_fix16.sql','20261006221411_student_personal_invitation_gateway_fix16.sql','20261006221420_student_personal_invitation_slug_fix16.sql'])await db.exec(await migration(f));
  let edge;
  const env={SUPABASE_URL:'http://127.0.0.1:57702',SUPABASE_ANON_KEY:'synthetic-anon',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service-only',RESEND_API_KEY:'synthetic-mail-provider',KOMBAX_WEB_URL:prefix,KOMBAX_INVITE_FROM:'QA <sandbox@example.invalid>'};
  const rpcFetch=async(url,o)=>{
   const u=new URL(String(url)),data=JSON.parse(o.body),bearer=o.headers.authorization;
   if(u.href==='https://api.resend.com/emails'){
    assert.equal(bearer,'Bearer synthetic-mail-provider');assert.equal(data.to.length,1);await sendMail(data.to[0],data.text);return Response.json({id:'local-smtp-only'});
   }
   assert.equal(u.origin,env.SUPABASE_URL);assert.ok(u.pathname.startsWith('/rest/v1/rpc/'));
   const rpc=u.pathname.split('/').at(-1);
   try{
    if(rpc==='app_kombax_invitacion_email_payload_v059'){
     assert.ok(['Bearer qa-operator','Bearer qa-stranger'].includes(bearer));await as(bearer==='Bearer qa-operator'?ids.director:ids.stranger);
     return Response.json(await v('select app_kombax_invitacion_email_payload_v059($1) v',[data.p_invitacion_id]));
    }
    assert.equal(bearer,'Bearer synthetic-service-only');
    if(rpc==='app_kombax_student_invite_claim_email_r280')return Response.json(await v('select app_kombax_student_invite_claim_email_r280($1,$2) v',[data.p_invitation_id,data.p_resend]));
    if(rpc==='app_kombax_student_invite_finish_email_r280')return Response.json(await v('select app_kombax_student_invite_finish_email_r280($1,$2,$3) v',[data.p_invitation_id,data.p_attempt_id,data.p_outcome]));
    throw Error('Unexpected isolated RPC');
   }catch(e){return Response.json({message:e.message},{status:403});}
  };
  const edgeSrc=(await read('supabase/functions/invite-email/index.ts')).replace(/^import .*edge-runtime.*;\r?\n/,'');
  vm.runInNewContext(stripTypeScriptTypes(edgeSrc),{Deno:{serve:f=>edge=f,env:{get:k=>env[k]}},fetch:rpcFetch,Request,Response,URL,URLSearchParams,AbortSignal,console});
  async function send(invitation_id,actor='qa-operator'){
   const r=await edge(new Request(prefix+'/invite-email',{method:'POST',headers:{authorization:'Bearer '+actor},body:JSON.stringify({invitation_id})}));
   return {http:r.status,...await r.json()};
  }
  await as(ids.director);
  const bound=await v('select app_kombax_student_invite_get_or_create_bound_r280($1,$2) v',[ids.club,ids.ficha]);
  const open=await v('select app_kombax_student_invite_get_or_create_r280($1,$2) v',[ids.club,future]);
  assert.equal((await send(bound.id,'qa-stranger')).http,403);
  assert.equal(await v('select count(*)::int v from qa_inbox'),0);
  for(const row of [bound,open]){
   const sent=await send(row.id);assert.equal(sent.status,'sent');assert.equal(sent.tracking_recorded,true);
   assert.equal((await send(row.id)).status,'already_sent');
  }
  assert.equal(await v('select count(*)::int v from qa_inbox'),2);
  async function fromInbox(email){
   const text=await v('select body v from qa_inbox where recipient=$1 order by id limit 1',[email]);
   const url=text.match(/http:\/\/127\.0\.0\.1:57701\/\?\S+/)[0];return {url,entry:invite.readPersonalStudentEntry(url)};
  }
  let form,sessionUser=null,nextStep,url,selectedRole=null;
  const state={session:null};
  const getUser=email=>v('select to_jsonb(u) v from auth.users u where email=$1',[email]);
  const client={session:null,signIn:async email=>{
   const user=await getUser(email);if(!user?.email_confirmed_at)throw Error('Fixture email not confirmed');
   sessionUser=user;client.session={access_token:'synthetic-session-only'};await as(user.id);
  },request:async()=>sessionUser,updateUserMetadata:async patch=>{
   await db.query('update auth.users set user_metadata=user_metadata||$1::jsonb where id=$2',[JSON.stringify(patch),sessionUser.id]);sessionUser=await getUser(sessionUser.email);
  }};
  async function clearSession(){state.session=null;client.session=null;sessionUser=null;await as(null);}
  const backend={
   validateInvitation:(code,email)=>v('select app_kombax_invitacion_validar_v059($1,$2) v',[code,email]),
   switchGlobal:async()=>{state.session={id:sessionUser.id,email:sessionUser.email};},
   registerGlobalAccount:async p=>{
    assert.equal(p.email,future);assert.equal(p.studentInvitationContinuation.code,invite.readPersonalStudentEntry(url).code);
    assert.ok(p.terms&&p.privacy&&p.nombre&&p.apellidos);
    const id=randomUUID(),code=String(randomInt(100000,1000000));
    await db.query('insert into auth.users(id,email,user_metadata) values($1,$2,$3)',[id,p.email,JSON.stringify({nombre:p.nombre,apellidos:p.apellidos,fecha_nacimiento:p.fecha_nacimiento,kombax_student_invitation_continuation:p.studentInvitationContinuation})]);
    await db.query('insert into qa_confirmation(account_id,code) values($1,$2)',[id,code]);
    await sendMail(p.email,'QA verification code: '+code);return {confirmationRequired:true};
   },
   acceptStudentMembership:code=>v('select app_kombax_alumno_aceptar_r59($1) v',[code]),
   switchClub:async(slug,{role})=>{
    assert.equal(await v("select count(*)::int v from miembros_club m join clubes c on c.id=m.club_id where perfil_id=$1 and c.slug=$2 and rol::text=$3 and m.activo",[sessionUser.id,slug,role]),1);
    selectedRole=role;state.session={id:sessionUser.id,email:sessionUser.email,club_id:ids.club,rol:role};
   },
   globalWriteRpc:async(name,p)=>{
    assert.equal(name,'qa-mutation-endpoint');assert.equal(p.p_operation,'cuenta.registrar');
    return v('select app_mutate_v160_pre_lifecycle_133($1,$2,$3) v',[p.p_operation,JSON.stringify(p.p_payload),p.p_request_id]);
   }
  };
  const nodes={querySelector:()=>({prepend(){},insertAdjacentHTML(){},textContent:''}),elements:{email:{value:''}}},noop=()=>{};
  const app=await read('web/js/app.js'),start=app.indexOf('function openPersonalStudentEntry('),end=app.indexOf('function openStudentAccessCode(',start);
  assert.ok(start>=0&&end>start,'missing student UI entrypoints');
  const browser=vm.runInNewContext(app.slice(start,end)+';({openPersonalStudentEntry,resumeConfirmedStudentInvitation});',{
   ...invite,state,client,backend,crypto:{randomUUID},openForm:x=>{form=x;return {form:nodes};},
   window:{UW_CONFIG:{release:{mutationEndpoint:'qa-mutation-endpoint'}},addEventListener:noop},
   document:{getElementById:()=>null,createElement:()=>({addEventListener:noop})},
   location:{get href(){return url;}},history:{replaceState:(_s,_t,relative)=>{url=new URL(relative,url).href;}},
   setTimeout:f=>{nextStep=f;},toast:noop,renderClubSessionOrLegal:noop,renderGlobalHome:noop,renderGatewayRoot:noop,
   validateBirthDate:d=>{assert.match(d,/^\d{4}-\d\d-\d\d$/);return {value:d};}
  });
  const a=await fromInbox(existing);url=a.url;
  browser.openPersonalStudentEntry(a.entry);
  assert.deepEqual(Array.from(form.fields.find(f=>f.name==='mode').options,f=>f.value),['existing','new']);
  const consent={terms:true,privacy:true};
  await assert.rejects(form.onSubmit({...consent,mode:'existing',email:wrong,password:'fixture-only'}),/no es v.lida/);
  await client.signIn(wrong);await backend.switchGlobal();browser.openPersonalStudentEntry(a.entry);
  await assert.rejects(form.onSubmit(consent),/no es v.lida/);
  await assert.rejects(backend.acceptStudentMembership(a.entry.code),/otro correo/);
  assert.equal(await v('select perfil_id v from socios where id=$1',[ids.ficha]),null);
  await clearSession();browser.openPersonalStudentEntry(a.entry);
  await form.onSubmit({...consent,mode:'existing',email:existing,password:'fixture-only'});nextStep();await form.onSubmit({});
  assert.equal(selectedRole,'alumno');assert.equal(await v('select perfil_id v from socios where id=$1',[ids.ficha]),ids.existing);
  await assert.rejects(backend.acceptStudentMembership(a.entry.code),/BOUND_STUDENT_INVITATION_REQUIRED/);
  assert.equal(await v('select count(*)::int v from socios where club_id=$1',[ids.club]),1);
  await clearSession();const b=await fromInbox(future);url=b.url;
  browser.openPersonalStudentEntry(b.entry);nextStep=null;
  await form.onSubmit({...consent,mode:'new',email:future,password:'fixture-only',name:'Nueva',surname:'Persona Ficticia',dob:'2001-01-01'});
  assert.equal(nextStep,null);const newId=(await getUser(future)).id;
  await assert.rejects(client.signIn(future),/not confirmed/);
  await as(newId);
  const premature=await backend.globalWriteRpc('qa-mutation-endpoint',{p_operation:'cuenta.registrar',p_payload:{club_slug:'club-qa',invite_code:b.entry.code},p_request_id:randomUUID()});
  assert.notEqual(premature.ok,true);assert.equal(await v('select count(*)::int v from preinscripciones'),0);
  await as(null);
  const confirmation=(await v('select body v from qa_inbox where recipient=$1 order by id desc limit 1',[future])).match(/QA verification code: (\d{6})/)[1];
  assert.equal(await v('update qa_confirmation set used=true where account_id=$1 and code=$2 and not used returning used v',[newId,'000000']),undefined);
  assert.ok(await v('update qa_confirmation set used=true where account_id=$1 and code=$2 and not used returning used v',[newId,confirmation]));
  await db.query('update auth.users set email_confirmed_at=now() where id=$1',[newId]);
  url=prefix+'/';await client.signIn(future);await backend.switchGlobal();await browser.resumeConfirmedStudentInvitation();
  assert.equal(form.fields[0].disabled,true);await form.onSubmit(consent);nextStep();
  await form.onSubmit({kind:'adulto',name:'Nueva',surname:'Persona Ficticia',dob:'2001-01-01'});
  assert.equal((await getUser(future)).user_metadata.kombax_student_invitation_continuation,null);
  assert.equal(await v("select count(*)::int v from preinscripciones where club_id=$1 and solicitante_perfil_id=$2 and estado='enviada'",[ids.club,newId]),1);
  assert.equal(await v('select count(*)::int v from miembros_club where perfil_id=$1',[newId]),0);
  assert.equal(await v('select count(*)::int v from miembros_club where perfil_id=$1',[ids.stranger]),0);
  await as(ids.director);const list=(await db.query('select status,delivery_status from app_kombax_student_invites_list_r280($1)',[ids.club])).rows;
  assert.equal(list.length,2);assert.ok(list.every(x=>x.status==='accepted'&&x.delivery_status==='provider_accepted'));
  await assert.rejects(db.query('select * from app_kombax_student_invites_list_r280($1)',[ids.other]),/NOT_AUTHORIZED/);
  const stale=await v('select app_kombax_student_invite_get_or_create_r280($1,$2) v',[ids.club,'expired@example.invalid']);
  await db.query("update invitaciones_club set expira_en=now()-interval '1 hour' where id=$1",[stale.id]);
  assert.equal((await send(stale.id)).error,'invite_expired');
  assert.equal(await v('select count(*)::int v from qa_inbox where recipient=$1',['expired@example.invalid']),0);
  assert.ifError(sinkError);await db.close();db=new PGlite(pg);
  assert.equal(await v('select count(*)::int v from qa_inbox'),3);
  assert.equal(await v("select count(*)::int v from invitaciones_club where estado='aceptada'"),2);
  assert.equal(await v('select perfil_id v from socios where id=$1',[ids.ficha]),ids.existing);
  assert.equal(await v("select count(*)::int v from preinscripciones where estado='enviada'"),1);
  console.log('PASS SMTP local + SQL persistente: envío autorizado y sin duplicados; correo distinto rechazado; ficha existente enlazada una vez; cuenta nueva confirma y retoma; solicitud pendiente sin rol; el estado persiste al reiniciar.');
  console.log('Límites: Auth y operación final de alta futura simulados; callbacks reales de la UI sin DOM. Sin buzón externo, Supabase alojado, aprobación real ni asistencia.');
 }finally{
  for(const c of sockets)c.destroy();smtp.close();await db?.close();
  const verified=await fs.realpath(temp),tmp=await fs.realpath(tmpdir());
  if(path.dirname(verified)===tmp&&path.basename(verified).startsWith('kx-student-e2e-'))await fs.rm(verified,{recursive:true,force:true});
 }
}
await verify({assert,randomUUID,randomInt,fs,path,tmpdir,net,once,readline,vm,stripTypeScriptTypes,createRequire,invite,root:path.resolve(import.meta.dirname,'..')});
