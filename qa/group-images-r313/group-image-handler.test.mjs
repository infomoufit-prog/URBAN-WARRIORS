import test from 'node:test';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';
import {createImageHandler} from './group-image-handler.mjs';import {makeLocalPillowCodec} from './group-image-local-codec.mjs';import {normalizeGroupImage} from './group-image-guard.mjs';
const python=process.env.KX_PILLOW_PYTHON;
const codec=makeLocalPillowCodec(python);
const create=(mode,width,height)=>execFileSync(python,['-I','-c',`import sys;from PIL import Image;Image.new('RGB',(${width},${height}),'red').save(sys.stdout.buffer,'${mode}')`]);
const request=(a,type,bytes)=>new Request('http://127.0.0.1/image',{method:bytes?'POST':'GET',headers:{'x-test-actor':a,...type&&{'content-type':type}},...bytes&&{body:bytes}});
test('real Pillow normalization of three formats; strict size and format gate',async()=>{
 for(const [type,mode] of [['image/jpeg','JPEG'],['image/png','PNG'],['image/webp','WEBP']]){
  const result=await normalizeGroupImage(request('A',type,create(mode,8,6)),codec);assert.equal(result.mime,'image/webp');assert.equal(result.width,8);assert.equal(result.height,6);
 }
 await assert.rejects(()=>normalizeGroupImage(request('A','image/png',create('PNG',4097,1)),codec),/DECODE_FAILED/);
});
test('handler contract prevents reads before finalization, from another room/account, or after revoked membership',async()=>{
 const roomId='00000000-0000-4000-8000-000000000001', requestId='00000000-0000-4000-8000-000000000002', id='00000000-0000-4000-8000-000000000003', room2='00000000-0000-4000-8000-000000000004';
 const members=new Set(['A','B']);let row,object,writes=0,fail=true,revokeAfterRead=false;
 const service=createImageHandler({codec,authenticate:r=>r.headers.get('x-test-actor'),ledger:{
    mayPost:(u,r)=>u==='A'&&members.has(u)&&r===roomId,
    reserve:(u,r,q,m)=>{if(!row)row={roomId:r,id,digest:m.digest,sizeBytes:m.size_bytes??m.bytes??m.length,state:'reserved'};if(row.digest!==m.digest)throw Error();return row;},
    finalize:(u,r,id,m)=>{if(fail)throw Error();row={...row,state:'ready',messageId:'synthetic-message',sizeBytes:object.bytes.length};return row;},
    visible:(u,r,id)=>members.has(u)&&roomId===r&&row?.id===id&&row.state==='ready'?row:null
 },storage:{
    putIfAbsent:(key,bytes,digest)=>{if(!object){object={bytes,digest,key};writes++;}return object;},
    read:key=>{if(revokeAfterRead)members.delete('B');return object?.key===key?object:null;}
 }});
 const png=create('PNG',8,6);const upload=()=>service.upload(request('A','image/png',png),{roomId,requestId});
 const read=(who,room=roomId)=>service.download(request(who),{roomId:room,id});
 assert.equal((await upload()).status,404);assert.equal((await read('B')).status,404);
 fail=false;assert.equal((await upload()).status,200);assert.equal((await upload()).status,200);assert.equal(writes,1);
 const result=await read('B');assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'private, no-store');assert.equal(result.headers.get('content-type'),'image/webp');
 assert.equal((await read('C')).status,404);assert.equal((await read('B',room2)).status,404);
 revokeAfterRead=true;assert.equal((await read('B')).status,404);assert.equal((await read('B')).status,404);
});
