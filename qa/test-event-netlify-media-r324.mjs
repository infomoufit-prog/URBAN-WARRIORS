import test from 'node:test';
import assert from 'node:assert/strict';
import {eventMediaGateway} from '../server/event-media-r324/netlify-adapter.mjs';
const web='https://preview.example.test',supabase='https://ltsqqpgsjmkyhxtgnsbx.supabase.co';
const prod='https://poggsobhtutbuagjiydc.supabase.co';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1), viewer=id(2), e=id(3),room=id(4), outsider=id(5);
const fn=web+'/.netlify/functions/kx-event-media-r324';
const env={KX_EVENTS_MEDIA_WEB_ORIGIN:web,KX_EVENTS_MEDIA_SUPABASE_URL:supabase,KX_EVENTS_MEDIA_PUBLISHABLE_KEY:'fixture-publishable',KX_EVENTS_MEDIA_SERVICE_ROLE_KEY:'fixture-service',KX_EVENTS_MEDIA_EVENT_IDS:e,KX_EVENTS_MEDIA_ENABLED:'true'};
const png=new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+2y0AAAAASUVORK5CYII=','base64'));
const auth=a=>'Bearer user_fixture_token_'+a;
const json=(x,init)=>Response.json(x,init);
test('same-origin Netlify media: scope, no public signed URLs, same reference revoked, bound and fails closed',async()=>{
 const events=[],blobs=new Map(),posts=new Set(),holds=new Map();let second=true,denyHold=false;
 const fetchImpl=async(url,input)=>{
  events.push({url,auth:input.headers.Authorization});assert.ok(url.startsWith(supabase));
  const pathname=new URL(url).pathname;
  if(pathname==='/auth/v1/user') {
   const a=input.headers.Authorization.split('_').at(-1);
   return json({id:a,email_confirmed_at:a===outsider?null:'2026-12-18T00:00:00Z',is_anonymous:false});
  }
  assert.equal(input.headers.Authorization,'Bearer fixture-service');
  if(pathname.startsWith('/rest/v1/rpc/')){
   const p=JSON.parse(input.body);
   if(p.e!==e||p.r!==room)return json(false);
   if(p.op==='mayUpload')return json(p.a===actor);
   if(p.op==='reserve'){assert.match(pathname,/app_kx_event_media_reserve_r330/);if(denyHold)return json(false);assert.match(p.h,/^[0-9a-f]{64}$/);holds.set(p.i,p.h);return json(true);} if(p.op==='finalize'){assert.equal(holds.get(p.i),p.h);posts.add(p.i);return json(true);}
   if(p.op==='read')return json(posts.has(p.i)&&(p.a===actor||(p.a===viewer&&second)));
  }
  const m=pathname.match(/\/kx-private-event-media-r322\/(.*)$/);
  if(!m)return json(false,{status:404});
  const k=m[1];
  if(input.method==='POST'){blobs.set(k,input.body);return json({});}
  return blobs.has(k)?new Response(blobs.get(k),{headers:{'Content-Type':'image/png'}}):new Response(null,{status:404});
 };
 const codec=async()=>({bytes:png,mime:'image/png',width:1,height:1,frames:1});
 const body=()=>{const f=new FormData();f.append('eventId',e);f.append('room',room);f.append('requestId',id(6));f.append('file',new Blob([png],{type:'image/png'}),'fixture.png');return f;};
 const upload=a=>new Request(fn,{method:'POST',headers:{Authorization:auth(a)},body:body()});
 assert.equal((await eventMediaGateway({...env,KX_EVENTS_MEDIA_SUPABASE_URL:prod},{fetchImpl,codec})(upload(actor))).status,404);
 assert.equal((await eventMediaGateway(env,{fetchImpl})(upload(actor))).status,404);
 const gateway=eventMediaGateway(env,{fetchImpl,codec});
 assert.equal((await gateway(upload(outsider))).status,404);
 assert.equal((await gateway(new Request(fn,{method:'POST',headers:{Authorization:auth(actor),'Content-Type':'multipart/form-data; boundary=a','Content-Length':String(4*1024*1024+1)},body:'x'}))).status,413);
 denyHold=true;assert.equal((await gateway(upload(actor))).status,404);assert.equal(blobs.size,0);denyHold=false;const stored=await gateway(upload(actor));assert.equal(stored.status,200);const obj=await stored.json();assert.deepEqual(Object.keys(obj).sort(),['id','mime']);
 const ref=fn+'?eventId='+e+'&room='+room+'&id='+obj.id;
 const read=(who,url=ref)=>new Request(url,{headers:{Authorization:auth(who)}});
 const known=await gateway(read(viewer));assert.equal(known.status,200);assert.equal(known.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(new Uint8Array(await known.arrayBuffer()),png);
 second=false;assert.equal((await gateway(read(viewer))).status,404);assert.equal((await gateway(read(actor,ref.replace(room,id(999))))).status,404);assert.equal((await gateway(read(actor,ref.replace(web,'https://other.example.test')))).status,404);
 assert.ok(events.every(x=>!x.url.includes('/sign/')));
});
