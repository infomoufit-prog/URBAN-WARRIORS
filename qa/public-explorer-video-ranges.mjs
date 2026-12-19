import assert from 'node:assert/strict'; import {readFile} from 'node:fs/promises'; import {createPublicMediaHandler} from '../netlify/functions/kx-public-explorer-media-r316.mjs';
const id='11111111-2222-4333-8444-555555555555', url='https://kombax.test/media?id='+id;const sample=await readFile(new URL('./r315/fixture-public-video.mp4',import.meta.url));let permitted=true;
const handler=createPublicMediaHandler({enabled:true,base:'https://fixture.supabase.co/',serviceKey:'fixture-only',fetcher:async route=>route.includes('/rpc/')?Response.json(permitted?[{media_key:id+'.mp4',kind:'video'}]:[]):new Response(sample,{headers:{'Content-Type':'video/mp4','Content-Length':String(sample.length)}})});
let r=await handler(new Request(url,{headers:{Range:'bytes=0-31'}}));assert.equal(r.status,206);assert.equal(r.headers.get('Content-Range'),'bytes 0-31/'+sample.length);assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(Buffer.from(await r.arrayBuffer()),sample.subarray(0,32));
r=await handler(new Request(url,{headers:{Range:'bytes=-5'}}));assert.equal(r.status,206);assert.deepEqual(Buffer.from(await r.arrayBuffer()),sample.subarray(-5));
r=await handler(new Request(url,{headers:{Range:'bytes=999999-'}}));assert.equal(r.status,416);
r=await handler(new Request(url));assert.equal(r.status,200);assert.equal((await r.arrayBuffer()).byteLength,sample.length);
permitted=false;r=await handler(new Request(url,{headers:{Range:'bytes=0-7'}}));assert.equal(r.status,404);
console.log('PASS: reproducción por rangos, vídeo entero, sin caché pública y retirada respetada.');
