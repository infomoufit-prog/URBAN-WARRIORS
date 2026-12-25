import assert from 'node:assert/strict';import fs from 'node:fs/promises';import vm from 'node:vm';
const base=new URL('../',import.meta.url);
const read=p=>fs.readFile(new URL(p,base),'utf8');
const [css,html,worker,notify]=await Promise.all(['web/css/kombax-pwa-shell-r336.css','web/index.html','web/service-worker.js','supabase/functions/notification-dispatch/index.ts'].map(read));
assert.match(css,/flex-direction:column!important/);assert.match(css,/grid-template-rows:auto auto/);assert.match(css,/notification-count:not\(\[hidden\]\)/);
assert.match(html,/app\.css\?v=\d+-assist-r297-reglas-pwa-r338/);assert.match(html,/kombax-pwa-shell-r336\.css\?v=\d+-pwa-r338/);assert.match(html,/kombax-assist\.css\?v=\d+-assist-r338/);assert.match(worker,/kombax-assist\.css\?v=\$\{cssBuild\}-assist-r338/);
const entries=new Map();let failing=false,wrongType=false;const cache={match:async r=>entries.get(r.url)?.clone(),put:async(r,s)=>entries.set(r.url,s.clone())};const events={};
const origin='https://kombax.test';
const ctx={URL,Request,Response,caches:{open:async()=>cache,keys:async()=>[],delete:async()=>true},fetch:async r=>{if(failing)throw Error('offline');return new Response(wrongType?'<!doctype html>':'body{}',{headers:{'content-type':wrongType?'text/html':'text/css'}})},self:{location:{origin},registration:{scope:origin+'/'},addEventListener:(n,f)=>events[n]=f,skipWaiting:async()=>{},clients:{claim:async()=>{}}}};
vm.runInNewContext(worker,ctx);
const request=new Request(origin+'/css/app.css?v=20199-assist-r297-reglas-pwa-r338');
const fetchThrough=r=>{let response;events.fetch({request:r,respondWith:p=>response=p});return response};
assert.equal(await (await fetchThrough(request)).text(),'body{}');failing=true;assert.equal(await (await fetchThrough(request)).text(),'body{}');await assert.rejects(fetchThrough(new Request(origin+'/css/app.css?v=other')));
failing=false;wrongType=true;assert.equal(await (await fetchThrough(request)).text(),'body{}');
// Revocable Netlify media and private responses never enter the static cache.
let privateMediaRevoked=false,requests=0;
ctx.fetch=async (req,opts)=>{requests++;const path=new URL(req.url).pathname;if(path.startsWith('/.netlify/functions/')){assert.equal(opts?.cache,'no-store');return new Response(privateMediaRevoked?'':'fixture',{status:privateMediaRevoked?404:200,headers:{'content-type':'image/webp','cache-control':'private,no-store'}})}return new Response('asset',{headers:{'content-type':'image/webp','cache-control':path.includes('private')?'private, no-store':'public,max-age=60'}})};
for(const name of ['kx-public-explorer-media-r316','kx-event-media-r324','kx-group-images-r313']){const media=new Request(origin+'/.netlify/functions/'+name+'?id=fixture');assert.equal((await fetchThrough(media)).status,200);assert.equal(entries.has(media.url),false);privateMediaRevoked=true;assert.equal((await fetchThrough(media)).status,404);privateMediaRevoked=false;}
const pub=new Request(origin+'/assets/public.webp'),priv=new Request(origin+'/assets/private.webp');await fetchThrough(pub);assert.equal(entries.has(pub.url),true);await fetchThrough(priv);assert.equal(entries.has(priv.url),false);
const auth=new Request(origin+'/assets/protected.webp',{headers:{authorization:'Bearer fixture'}});await fetchThrough(auth);assert.equal(entries.has(auth.url),false);
assert.match(notify,/notification\.club_id==null&&!validUuid\(notification\.perfil_id\)/);assert.match(notify,/conflicts\.has\(d\.token\)/);
console.log('PASS R336: shell fallback, exact CSS cache, wrong-MIME rejection, notification guards');
