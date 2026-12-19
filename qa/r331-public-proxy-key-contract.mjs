import assert from 'node:assert/strict';import {createPublicMediaHandler} from '../netlify/functions/kx-public-explorer-media-r316.mjs';
const id='11111111-2222-4333-8444-555555555555',url='https://kombax.test/media?id='+id,webp=Uint8Array.from([1,2,3,4,5]);
for(const mode of ['modern','legacy']){
 const secret=mode==='modern'?'sb_secret_'+['fixture','only','never','real'].join('_'):'legacy.fixture.jwt';let calls=[];let withdrawn=false;
 const handler=createPublicMediaHandler({enabled:true,base:'https://fixture.supabase.co/',serviceKey:secret,fetcher:async(route,opts)=>{
  assert.equal(new URL(route).origin,'https://fixture.supabase.co');assert.equal(opts.headers.apikey,secret);assert.equal(opts.headers.Authorization,mode==='modern'?undefined:'Bearer '+secret);
  assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');calls.push(route);
  if(route.includes('/rpc/'))return Response.json(withdrawn?[]:[{media_key:id+'.webp',kind:'photo'}]);
  assert.match(route,/\/storage\/v1\/object\/authenticated\/kx-public-explorer-r316\//);return new Response(webp,{headers:{'Content-Type':'image/webp','Content-Length':String(webp.length)}});
 }});
 let r=await handler(new Request(url));assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.equal(calls.length,3);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),webp);
 withdrawn=true;r=await handler(new Request(url));assert.equal(r.status,404);
 console.log('PASS '+mode+' key, fixed private bucket, no credential forwarding on redirect, revalidation and withdrawn denial');
}
let contacted=false;const disabled=createPublicMediaHandler({enabled:false,fetcher:()=>{contacted=true;throw Error()}});assert.equal((await disabled(new Request(url))).status,404);assert.equal(contacted,false);
assert.throws(()=>createPublicMediaHandler({enabled:true,base:'https://fixture.supabase.co/',serviceKey:'sb_publishable_fixture'}),/MEDIA_CONFIG/);
console.log('PASS default closed and publishable key rejected for service credential');
