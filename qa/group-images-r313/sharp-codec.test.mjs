import test from 'node:test';import assert from 'node:assert/strict';import sharp from 'sharp';import {normalizeGroupImage} from './group-image-guard.mjs';import {sharpCodec} from './sharp-codec.mjs';
const rgb={create:{width:120,height:160,channels:3,background:'#536d83'}};
const req=(type,bytes)=>new Request('http://127.0.0.1/image',{method:'POST',headers:{'content-type':type},body:bytes});
test('three fictional portrait formats, bounded WebP, metadata stripped and forged JPEG rejected',async()=>{
 for(const format of ['jpeg','png','webp']){
  const bytes=await sharp(rgb).withMetadata({orientation:1}).toFormat(format).toBuffer();const out=await normalizeGroupImage(req('image/'+format,bytes),sharpCodec);const m=await sharp(out.bytes).metadata();assert.equal(m.format,'webp');assert.equal(m.width,120);assert.equal(m.height,160);assert.equal(m.exif,undefined);assert.equal(m.icc,undefined);assert.ok(out.bytes.length<=2097152);
 }
 await assert.rejects(()=>normalizeGroupImage(req('image/png',Buffer.from('<svg></svg>')),sharpCodec));
 const oversized=await sharp({create:{width:4097,height:1,channels:3,background:'#000'}}).png().toBuffer();await assert.rejects(()=>normalizeGroupImage(req('image/png',oversized),sharpCodec));
});
import handler from '../../netlify/functions/kx-group-images-r313.mjs';
test('Netlify entrypoint fails closed with no activation, no provider call',async()=>{const saved=process.env.KX_GROUP_IMAGES_R313_ENABLED;delete process.env.KX_GROUP_IMAGES_R313_ENABLED;try{const result=await handler(new Request('https://local.invalid/.netlify/functions/kx-group-images-r313?action=download'));assert.equal(result.status,404);assert.equal(result.headers.get('cache-control'),'private, no-store');}finally{if(saved!==undefined)process.env.KX_GROUP_IMAGES_R313_ENABLED=saved;}});
