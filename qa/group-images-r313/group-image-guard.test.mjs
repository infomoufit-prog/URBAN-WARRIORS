import test from 'node:test';import assert from 'node:assert/strict';import {readGroupImage,normalizeGroupImage} from './group-image-guard.mjs';
const request=(content,type,headers={})=>new Request('http://127.0.0.1/image',{method:'POST',headers:{'content-type':type,...headers},body:content});
test('rejects HTML, SVG, type mismatch and forged length',async()=>{
 for(const t of ['image/svg+xml','text/html','image/jpeg','image/png','image/webp'])await assert.rejects(()=>readGroupImage(request('<svg/>',t)),/IMAGE_TYPE/);
 await assert.rejects(()=>readGroupImage(request(new Uint8Array(31),'image/png',{'content-length':'28'})),/IMAGE_SIZE/);
});
test('size bound applies without trusting Content-Length',async()=>{
 await assert.rejects(()=>readGroupImage(request(new Uint8Array(2*1024*1024+1),'image/jpeg')),/IMAGE_SIZE/);
});
test('no installed codec fails closed',async()=>{
 await assert.rejects(()=>normalizeGroupImage(request('anything','image/jpeg')),/IMAGE_CODEC_NOT_CONFIGURED/);
});

