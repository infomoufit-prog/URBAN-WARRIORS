import test from 'node:test';import assert from 'node:assert/strict';import sharp from 'sharp';import {execFileSync} from 'node:child_process';import fs from 'node:fs/promises';import {tmpdir} from 'node:os';import path from 'node:path';import {netlifyEventCodec} from '../server/event-media-r324/codec.mjs';
const binary=process.env.KX_TEST_FFMPEG,codec=netlifyEventCodec(binary);
test('Sharp-native JPEG PNG WebP roundtrip, metadata stripped',async()=>{
 for(const t of ['jpeg','png','webp']){const f=await sharp({create:{width:20,height:30,channels:3,background:'#8899aa'}})[t]().toBuffer();const out=await codec(f,'image/'+t);const meta=await sharp(out.bytes).metadata();assert.equal(meta.format,'webp');assert.equal(meta.width,20);assert.equal(meta.height,30);assert.equal(meta.exif,undefined);}
});
test('native FFmpeg reencodes MP4 and WebM, rejects video above 15 seconds',async()=>{
 const d=await fs.mkdtemp(path.join(tmpdir(),'kx-video-fixture-'));
 async function fixture(t,s){const f=path.join(d,t+s+'.'+t);
  execFileSync(binary,['-nostdin','-v','error','-f','lavfi','-i','color=blue:s=64x64:r=24','-t',String(s),'-c:v',t==='mp4'?'libx264':'libvpx-vp9','-threads','1',f]);
  return fs.readFile(f);
 }
 try{
  for(const t of ['mp4','webm']){const out=await codec(await fixture(t,1),'video/'+t);assert.equal(out.mime,'video/mp4');assert.ok(out.seconds>=.9&&out.seconds<=1.1);assert.equal(out.width,720);assert.equal(out.height,720);await fs.writeFile(path.join(d,'readback.mp4'),out.bytes);}
  execFileSync(binary,['-nostdin','-v','error','-xerror','-i',path.join(d,'readback.mp4'),'-f','null','-']);
  await assert.rejects(async()=>codec(await fixture('mp4',16),'video/mp4'),/MEDIA_VIDEO_DURATION_OR_SIZE/);
 }finally{for(const n of await fs.readdir(d))await fs.unlink(path.join(d,n));await fs.rmdir(d);}
});
