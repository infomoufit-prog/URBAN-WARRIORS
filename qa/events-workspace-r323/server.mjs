import http from 'node:http';
import {Readable} from 'node:stream';
import {eventMediaGateway} from '../../server/event-media-r324/netlify-adapter.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
const {PGlite}=await import('./offline-pglite/dist/index.js').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return import('@electric-sql/pglite');});
const project=path.resolve(import.meta.dirname,'../..');
const db=new PGlite(),id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const actor={organizador:id(1),equipo:id(2),competidor:id(3),externo:id(4),invitado:id(5),sin_verificar:id(6)},ev=id(50),ev2=id(51),bytes=new Map();
const mails={organizador:'direccion@example.test',equipo:'alicia@example.test',competidor:'dani@example.test',externo:'otra@example.test',invitado:'nueva@example.test',sin_verificar:'sinverificar@example.test'};
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean not null default false);
create table public.perfiles(id uuid primary key,nombre text,apellidos text);
create table public.kombax_eventos_publicos(id uuid primary key,estado text,creado_por uuid,nombre text not null default 'Kombax Fight Night local',actualizado_en timestamptz not null default now());
create table public.kombax_evento_participantes_publicos(id uuid primary key,evento_id uuid,origen text,competidor_social_profile_id uuid,estado_inscripcion text,actualizado_en timestamptz not null default now());
create table public.kombax_social_perfiles(id uuid primary key,perfil_directo_id uuid,sujeto_tipo text,estado text);
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,nombre_publico text);
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
insert into public.kombax_eventos_publicos(id,estado,creado_por) values('${ev}','proximo','${actor.organizador}'),('${ev2}','borrador','${actor.organizador}');
insert into public.kombax_account_private_r117 values ${Object.values(actor).map(a=>"('"+a+"','1990-01-01')").join(',')};
insert into auth.users(id,email,email_confirmed_at) values ${Object.entries(actor).map(([k,a])=>"('"+a+"','"+mails[k]+"',"+(k==='sin_verificar'?'null':'now()')+")").join(',')};
insert into public.perfiles values('${actor.equipo}','Alicia','Equipo'),('${actor.competidor}','Dani','Competidor'),('${actor.invitado}','Alex','Cuenta Kombax');
insert into public.perfiles_kombax_directos values('${id(60)}','${actor.competidor}','competidor','activo','Dani Competidor');
insert into public.kombax_social_perfiles values('${id(61)}','${id(60)}','perfil_directo','activo');
insert into public.kombax_evento_participantes_publicos(id,evento_id,origen,competidor_social_profile_id,estado_inscripcion) values('${id(62)}','${ev}','kombax','${id(61)}','aceptada');`);
for(const f of ['qa/event-gate-r312/STAGED_event_participant_gate_r312.sql','supabase/deploy/r315_event_participant_chat_STAGED.sql','supabase/deploy/r321_event_workspaces_STAGED.sql','supabase/deploy/r322_event_work_invites_STAGED.sql','supabase/deploy/r323_event_workspace_index_STAGED.sql'])
 await db.exec(await fs.readFile(path.join(project,f),'utf8'));
await db.exec(`insert into kx_event_participant_gate_r312.enabled_events values('${ev}',true);insert into kx_event_chat_r315.enabled_events values('${ev}',true);insert into kx_event_work_r321.enabled_events values('${ev}',true),('${ev2}',true);`);
let queue=Promise.resolve();
function run(role,user,query,params){
 const work=queue.then(async()=>{try{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user||'']);await db.exec(role==='service_role'?'set role service_role':'set role authenticated');return (await db.query(query,params)).rows[0].value;}finally{await db.exec('reset role');}});
 queue=work.catch(()=>{});return work;
}
const call=(a,e,r,op,p={})=>run('authenticated',a,'select public.app_kx_event_workspace_r323($1,$2,$3,$4) value',[e,r,op,JSON.stringify(p)]);
const invite=(a,e,r,op,p={})=>run('authenticated',a,'select public.app_kx_event_invite_r322($1,$2,$3,$4) value',[e,r,op,JSON.stringify(p)]);
const media=(a,e,r,op,i=null,q=null,m=null,n=null)=>run('service_role',null,'select public.app_kx_event_media_r321($1,$2,$3,$4,$5,$6,$7,$8) value',[e,r,a,op,i,q,m,n]);
const workNew=call;
const rooms={};
const grants=(await db.query("select has_function_privilege('anon','public.app_kx_event_work_r321(uuid,uuid,text,jsonb)','execute') as anon_chat,has_function_privilege('authenticated','public.app_kx_event_media_r321(uuid,uuid,uuid,text,uuid,uuid,text,integer)','execute') as browser_media,has_table_privilege('authenticated','kx_event_work_r321.posts','select') as browser_posts")).rows[0];if(Object.values(grants).some(Boolean))throw Error('Unsafe grants');
for(const [kind,title] of [['organization','Organización'],['competitors','Competidores'],['team','Equipo de trabajo'],['collections','Cobros']]){
 const r=rooms[kind]=(await call(actor.organizador,ev,null,'create',{kind,title})).id;
 await call(actor.organizador,ev,r,'send',{requestId:randomUUID(),body:{
 organization:'El sábado abrimos el recinto a las 9:00. Confirmad aquí si podéis llegar antes.',
 competitors:'Publicaremos aquí la hora y el punto de encuentro para el pesaje.',
 team:'Usad este espacio para repartir los turnos y coordinar el montaje.',
 collections:'Revisad el estado de cada cobro en Finanzas. No compartáis datos bancarios en el chat.'
 }[kind]});
}
await db.query("insert into kx_event_work_r321.members(room_id,actor,registration_id,registration_version) select $1,$2,z.registration_id,z.registration_version from kx_event_chat_r315.registration($3,$2) z",[rooms.competitors,actor.competidor,ev]);
await db.query("insert into kx_event_work_r321.members(room_id,actor) values($1,$2)",[rooms.team,actor.equipo]);


const secret='fixture-server-only';
const fakeOrigin='https://qa.example.test';
const fileStore=new Map();
const ffmpeg=process.env.KX_R324_LOCAL_FFMPEG||'';
const parseTestActor=h=>{const key=String(h||'').replace(/^Bearer /,'').replace(/^kx_fixture_token_/,'');return Object.hasOwn(actor,key)?key:null;};
const mediaGateway=ffmpeg?eventMediaGateway({KX_EVENTS_MEDIA_WEB_ORIGIN:fakeOrigin,KX_EVENTS_MEDIA_SUPABASE_URL:'https://ltsqqpgsjmkyhxtgnsbx.supabase.co',KX_EVENTS_MEDIA_PUBLISHABLE_KEY:'fixture-publishable',KX_EVENTS_MEDIA_SERVICE_ROLE_KEY:secret,KX_EVENTS_MEDIA_EVENT_IDS:ev,KX_EVENTS_MEDIA_ENABLED:'true'},{
 codec:(await import('../../server/event-media-r324/codec.mjs')).netlifyEventCodec(ffmpeg),
 fetchImpl:async(url,input)=>{
  if(new URL(url).origin!=='https://ltsqqpgsjmkyhxtgnsbx.supabase.co')throw Error('Fixture tried unknown upstream');
  const at=new URL(url),auth=input.headers.Authorization;
  if(at.pathname==='/auth/v1/user'){
   const k=parseTestActor(auth);return k?Response.json({id:actor[k],email_confirmed_at:k==='sin_verificar'?null:'2026-12-18T00:00:00Z',is_anonymous:false}):new Response(null,{status:401});
  }
  if(auth!=='Bearer '+secret)return new Response(null,{status:403});
  if(at.pathname==='/rest/v1/rpc/app_kx_event_media_r321'){
   const x=JSON.parse(input.body);return Response.json(await media(x.a,x.e,x.r,x.op,x.i,x.q,x.m,x.n));
  }
  const key=at.pathname.match(/\/kx-private-event-media-r322\/(.*)$/)?.[1];
  if(!key)return new Response(null,{status:404});
  if(input.method==='POST'){
   if(fileStore.size>=40)return new Response(null,{status:413});
   if(fileStore.has(key))return new Response(null,{status:409});
   fileStore.set(key,{bytes:input.body,mime:input.headers['Content-Type']});return Response.json({});
  }
  const f=fileStore.get(key);return f?new Response(f.bytes,{headers:{'Content-Type':f.mime}}):new Response(null,{status:404});
 }
}):null;

const port=["5198","5199"].includes(process.env.KX_R324_LOCAL_PORT)?Number(process.env.KX_R324_LOCAL_PORT):5197,origin='http://127.0.0.1:'+port,dist=path.join(project,'dist');
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex,nofollow');res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Security-Policy',"default-src 'self';style-src 'self' 'unsafe-inline';font-src 'self' data:;img-src 'self' blob: data:;media-src 'self' blob:;script-src 'self';connect-src 'self';base-uri 'none';frame-ancestors 'none';object-src 'none'");
 const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json;charset=utf-8'});res.end(JSON.stringify(obj));};
 try{
  if(req.headers.host!=='127.0.0.1:'+port||req.headers['sec-fetch-site']==='cross-site')return send(403,{error:'No disponible'});
  const u=new URL(req.url,origin),key=parseTestActor(req.headers.authorization),a=Object.hasOwn(actor,key)?actor[key]:null;
  if(u.pathname==='/'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':types['.html']});return res.end(await fs.readFile(new URL('./fixture-login.html',import.meta.url)));
  }
  if(u.pathname==='/fixture-login.mjs'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':types['.js']});return res.end(await fs.readFile(new URL('./fixture-login.mjs',import.meta.url)));
  }

  if(u.pathname==='/.netlify/functions/kx-event-media-r324'){
   if(!mediaGateway)return send(404,{error:'No disponible'});
   const headers=new Headers();for(const k of ['authorization','content-type','content-length'])if(req.headers[k])headers.set(k,req.headers[k]);
   if(req.headers.origin&&req.headers.origin!==origin)return send(403,{error:'No disponible'});if(req.headers.origin)headers.set('Origin',fakeOrigin);
   const request=new Request(fakeOrigin+u.pathname+u.search,{method:req.method,headers,...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})});
   const result=await mediaGateway(request);res.writeHead(result.status,Object.fromEntries(result.headers));return res.end(Buffer.from(await result.arrayBuffer()));
  }

  if(u.pathname==='/config.js'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':types['.js']});return res.end("window.UW_CONFIG="+JSON.stringify({supabase:{enabled:true,url:origin,anonKey:'qa-only'},release:{backendCapabilities:{eventWorkspace:true,eventParticipantChat:false,eventWorkspaceMedia:Boolean(mediaGateway)}}})+';');
  }
  if(u.pathname==='/auth/v1/user'&&req.method==='GET')return a?send(200,{id:a,email:mails[key],email_confirmed_at:key==='sin_verificar'?null:'2026-12-18T00:00:00Z',is_anonymous:false}):send(401,{code:'invalid_token'});
  if(u.pathname.startsWith('/rest/v1/rpc/')&&req.method==='POST'){
   if(!a)return send(401,{code:'invalid_token'});let size=0;const chunks=[];for await(const s of req){size+=s.length;if(size>16000)return send(413,{error:'size'});chunks.push(s);}
   const p=JSON.parse(Buffer.concat(chunks).toString()),slug=u.pathname.split('/').at(-1);
   if(slug==='app_kx_event_workspace_index_r323')return send(200,await run('authenticated',a,'select public.app_kx_event_workspace_index_r323($1) value',[p.p_limit]));
   if(slug==='app_kx_event_workspace_r323')return send(200,await workNew(a,p.p_event,p.p_room,p.p_action,p.p));
   if(slug==='app_kx_event_invite_r322')return send(200,await invite(a,p.p_event,p.p_room,p.p_action,p.p));
   return send(404,{error:'No disponible'});
  }
  if(u.pathname==='/fixture-event'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':types['.html']});return res.end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/app.css"><main id="event-fixture"><section id="kx-event-community"></section></main><script src="/config.js"></script><script type="module" src="/fixture-event.mjs"></script>');
  }
  if(u.pathname==='/fixture-event.mjs'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':types['.js']});return res.end("const {state}=await import('/js/core/state.js');const {client}=await import('/js/core/backend.js');const {mountEventParticipantChat}=await import('/js/modules/event-participant-chat-r315.js');state.session={id:client.session?.user?.id,scope:'kombax',rol:'kombax'};await mountEventParticipantChat(document.getElementById('event-fixture'),"+JSON.stringify(ev)+");");
  }

  if(u.pathname==='/fixture-inbox'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':types['.html']});return res.end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/kombax-premium.css"><main id="main-view"></main><script src="/config.js"></script><script type="module" src="/fixture-inbox.mjs"></script>');
  }
  if(u.pathname==='/fixture-inbox.mjs'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':types['.js']});return res.end("const {state}=await import('/js/core/state.js');const {client}=await import('/js/core/backend.js');const {renderEventsInbox}=await import('/js/ui/events-inbox-r318.js');state.session={id:client.session?.user?.id,scope:'kombax',rol:'kombax'};await renderEventsInbox();");
  }
  if(req.method!=='GET'||(!['/event-workspace.html','/'].includes(u.pathname)&&!/^\/(css|js|assets)\//.test(u.pathname)))return send(404,{error:'No disponible'});
  const loc=path.resolve(dist,'.'+(u.pathname==='/'?'/event-workspace.html':u.pathname));
  if(!loc.startsWith(dist+path.sep))return send(404,{error:'No disponible'});
  const data=await fs.readFile(loc);res.writeHead(200,{'Content-Type':types[path.extname(loc)]||'application/octet-stream'});return res.end(data);
 }catch(e){if(e.code!=='42501'&&e.code!=='ENOENT')console.error(e.message);return send(e.code==='42501'?403:404,{code:e.code,error:'No disponible'});}
});
await new Promise(r=>server.listen(port,'127.0.0.1',r));console.log('R323 COMPILED LOCAL FIXTURE '+origin);
