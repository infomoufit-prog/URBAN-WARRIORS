import assert from 'node:assert/strict';import test from 'node:test';import {createEventMediaTransport} from '../supabase/functions/event-private-media-r322/transport.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1), viewer=id(2), eventId=id(3),room=id(4),requestId=id(5);
const token='Bearer fixture-only-token-';const url='http://127.0.0.1/event-media';
const jpg=new Uint8Array([255,216,255,1,255,217]),mp4=new TextEncoder().encode('0000ftypisom0000');
test('R322 real transport dispatch, mocked Auth/RPC/codec and Storage',async()=>{
 const objects=new Map(),posts=new Set(),actors=new Set([actor,viewer]);let writes=0,len=10,revoke=false;
 const conf={enabled:true,eventAllowed:e=>e===eventId,auth:h=>h===token+'actor'?actor:h===token+'viewer'?viewer:null,
 scope:({e,r,a,op,i})=>e===eventId&&r===room&&actors.has(a)&&(op==='read'?posts.has(i):a===actor&&(op!=='commit'||(posts.add(i),true))),
 codec:async(bytes,mime)=>({bytes,mime,width:128,height:72,frames:1,seconds:len}),
 storage:{putIfAbsent:(k,bytes,mime)=>{if(objects.has(k))return objects.get(k).mime===mime;objects.set(k,{bytes,mime});writes++;return true;},read:k=>{if(revoke)actors.delete(viewer);return objects.get(k);}}};
 const handler=createEventMediaTransport(conf);
 const make=(bytes,mime,opts={})=>{const f=new FormData();for(const [k,v] of Object.entries({eventId,room,requestId,...opts}))f.set(k,v);
 f.set('file',new Blob([bytes],{type:mime}),'fixture');return new Request(url,{method:'POST',body:f,headers:{Authorization:token+'actor'}});};
 const read=(id,as='viewer')=>new Request(url+'?'+new URLSearchParams({eventId,room,id}),{headers:{Authorization:token+as}});
 const p=await handler(make(jpg,'image/jpeg'));assert.equal(p.status,200);const payload=await p.json();assert.equal(payload.mime,'image/jpeg');
 assert.deepEqual(await (await handler(make(jpg,'image/jpeg'))).json(),payload);assert.equal(writes,1);
 const v=await handler(make(mp4,'video/mp4',{requestId:id(6)}));assert.equal(v.status,200);assert.equal((await v.json()).mime,'video/mp4');
 len=16;assert.equal((await handler(make(mp4,'video/mp4',{requestId:id(7)}))).status,415);
 assert.equal((await handler(make(jpg,'image/jpeg',{eventId:id(8)}))).status,404);
 assert.equal((await handler(make(jpg,'image/svg+xml'))).status,415);
 assert.equal((await handler(read(payload.id,'outsider'))).status,404);
 const ok=await handler(read(payload.id));assert.equal(ok.status,200);assert.equal(ok.headers.get('cache-control'),'private, no-store');
 revoke=true;assert.equal((await handler(read(payload.id))).status,404);
 assert.equal((await createEventMediaTransport({...conf,codec:null})(make(jpg,'image/jpeg'))).status,503);
 assert.equal((await createEventMediaTransport({...conf,enabled:false})(make(jpg,'image/jpeg'))).status,404);
});

