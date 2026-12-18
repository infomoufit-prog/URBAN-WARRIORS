import sharp from 'sharp';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

const MAX_INPUT=4*1024*1024-32768,MAX_IMAGE=2*1024*1024,PX=8_000_000;
const formatMap={'image/jpeg':'jpeg','image/png':'png','image/webp':'webp'};
const videoMap={'video/mp4':'mov','video/webm':'matroska'};
sharp.cache(false);sharp.concurrency(1);
function run(binary,args,{timeout=12000,maxText=98304}={}){
 return new Promise((ok,no)=>{
  const child=spawn(binary,args,{stdio:['ignore','pipe','pipe'],windowsHide:true,shell:false});
  let stdout=[],len=0,settled=false;
  const done=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);error?no(error):ok(result);};
  const timer=setTimeout(()=>{child.kill();done(Error('MEDIA_CODEC_TIMEOUT'));},timeout);
  child.stderr.resume();
  child.stdout.on('data',d=>{len+=d.length;if(len>maxText){child.kill();done(Error('MEDIA_CODEC_OUTPUT'));return;}stdout.push(d);});
  child.once('error',()=>done(Error('MEDIA_CODEC_UNAVAILABLE')));
  child.once('close',code=>code===0?done(null,Buffer.concat(stdout).toString('utf8')):done(Error('MEDIA_DECODE_FAILED')));
 });
}
export function netlifyEventCodec(ffmpeg){
 if(ffmpeg&&!path.isAbsolute(ffmpeg))throw Error('MEDIA_CODEC_PATH');
 let active=0;
 return async (input,mime)=>{
  if(!(input instanceof Uint8Array)||!input.length||input.length>MAX_INPUT)throw Error('MEDIA_INPUT_SIZE');
  if(active>=2)throw Error('MEDIA_BUSY');active++;
  try{
   if(formatMap[mime]){
    if(input.length>MAX_IMAGE)throw Error('MEDIA_INPUT_SIZE');
    const decode=sharp(input,{failOn:'warning',limitInputPixels:PX,animated:true});
    const info=await decode.metadata();
    if(info.format!==formatMap[mime]||!info.width||!info.height||info.width>4096||info.height>4096||info.width*info.height>PX||(info.pages??1)!==1)throw Error('MEDIA_IMAGE_INVALID');
    const out=await decode.rotate().webp({quality:82,effort:2}).toBuffer({resolveWithObject:true});
    if(out.data.length>MAX_IMAGE)throw Error('MEDIA_OUTPUT_SIZE');
    return {bytes:out.data,mime:'image/webp',width:out.info.width,height:out.info.height,frames:1};
   }
   if(!videoMap[mime]||!ffmpeg)throw Error('MEDIA_CODEC_UNAVAILABLE');
   const dir=await fs.mkdtemp(path.join(tmpdir(),'kx-event-media-'));
   try{
    const original=path.join(dir,'source'),normalized=path.join(dir,'normalized.mp4');
    await fs.writeFile(original,input,{flag:'wx',mode:0o600});
    const log=await run(ffmpeg,[
     '-nostdin','-hide_banner','-v','error','-xerror','-max_alloc','67108864',
     '-threads','1','-filter_threads','1','-max_pixels',String(PX),'-protocol_whitelist','file',
     '-f',videoMap[mime],...(mime==='video/mp4'?['-enable_drefs','0','-use_absolute_path','0']:[]),'-i',original,
     '-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1','-sn','-dn',
     '-vf','fps=24,scale=720:720:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:720:(ow-iw)/2:(oh-ih)/2',
     '-t','15.125','-c:v','libx264','-preset','ultrafast','-threads','1','-pix_fmt','yuv420p',
     '-crf','25','-maxrate','1400k','-bufsize','1400k','-c:a','aac','-b:a','80k','-ac','2','-movflags','+faststart',
     '-fs',String(MAX_INPUT),'-progress','pipe:1','-nostats','-f','mp4',normalized
    ]);
    const frames=Array.from(log.matchAll(/^frame=(\d+)\s*$/gm),x=>+x[1]).at(-1);
    const seconds=Array.from(log.matchAll(/^out_time_us=(\d+)\s*$/gm),x=>+x[1]/1e6).at(-1);
    const size=(await fs.stat(normalized)).size;
    if(!log.includes('progress=end')||!Number.isInteger(frames)||frames<1||frames>360||!Number.isFinite(seconds)||seconds<=0||seconds>15||size<1||size>=MAX_INPUT)throw Error('MEDIA_VIDEO_DURATION_OR_SIZE');
    const bytes=await fs.readFile(normalized);
    return {bytes,mime:'video/mp4',width:720,height:720,seconds:Math.max(seconds,frames/24)};
   }finally{
    await Promise.all(['source','normalized.mp4'].map(x=>fs.unlink(path.join(dir,x)).catch(()=>{})));
    await fs.rmdir(dir).catch(()=>{});
   }
  }finally{active--;}
 };
}


// On Netlify point this to a pinned, independently verified Linux ffmpeg build.
export const normalizeEventMedia=netlifyEventCodec(process.env.KX_EVENT_MEDIA_FFMPEG||null);
