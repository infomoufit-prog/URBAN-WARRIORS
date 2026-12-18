import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {Readable,Transform} from 'node:stream';
import {pathToFileURL} from 'node:url';

export const VERSION='n8.1.4-43-gfc652537fd';
export const BASE='ffmpeg-'+VERSION+'-linux64-gpl-8.1';
export const ARCHIVE_URL='https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-12-18-12-47/'+BASE+'.tar.xz';
export const ARCHIVE_SHA256='268c09feb9b8ce794f5d4321a8623de1859f8ab1547a0bdeb70673a080654c6a';
export const MEMBER=BASE+'/bin/ffmpeg';
export const HOSTS=new Set(['github.com','release-assets.githubusercontent.com']);
const ARCHIVE_MAX=75*1024*1024,BINARY_MAX=175*1024*1024;
export const buildEligible=(env=process.env,platform=process.platform,arch=process.arch)=>
 env.KX_EVENT_MEDIA_PROVISION==='1'&&env.NETLIFY==='true'&&platform==='linux'&&arch==='x64'&&(
  ['deploy-preview','branch-deploy'].includes(env.CONTEXT)||
  (env.CONTEXT==='production'&&env.KX_EVENT_MEDIA_PROVISION_PRODUCTION==='1'&&env.KX_ENABLE_EVENT_WORKSPACE_PRODUCTION==='true'&&env.KX_ENABLE_EVENT_MEDIA_RELEASE==='true')
 );
const cap=(max,h=null)=>{let n=0;return new Transform({transform(chunk,_,cb){n+=chunk.length;if(n>max){cb(Error('FFMPEG_SIZE_LIMIT'));return;}if(h)h.update(chunk);cb(null,chunk);}});};
async function download(destination){
 let url=new URL(ARCHIVE_URL),res;
 const abort=AbortSignal.timeout(60000);
 for(let i=0;i<4;i++){
  if(url.protocol!=='https:'||!HOSTS.has(url.hostname)||url.username||url.password||url.port)throw Error('FFMPEG_REDIRECT');
  res=await fetch(url,{signal:abort,redirect:'manual'});
  if(![301,302,303,307,308].includes(res.status))break;
  const next=res.headers.get('location');if(!next)throw Error('FFMPEG_REDIRECT');url=new URL(next,url);
  await res.body?.cancel();
 }
 if(res?.status!==200||!res.body)throw Error('FFMPEG_DOWNLOAD');
 const h=createHash('sha256');
 await pipeline(Readable.fromWeb(res.body),cap(ARCHIVE_MAX,h),createWriteStream(destination,{flags:'wx',mode:0o600}));
 if(h.digest('hex')!==ARCHIVE_SHA256)throw Error('FFMPEG_ARCHIVE_SHA256');
}
async function run(binary,args,{write=null,max=250000,timeout=30000}={}){
 const child=spawn(binary,args,{stdio:['ignore','pipe','pipe'],shell:false});child.stderr.resume();
 const exit=new Promise((ok,no)=>{child.once('error',no);child.once('close',code=>code===0?ok():no(Error('FFMPEG_PROCESS')));});
 const timer=setTimeout(()=>child.kill('SIGKILL'),timeout);
 try{
  let chunks=[];const stream=await import('node:stream');
  await Promise.all([exit,pipeline(child.stdout,cap(max),write?createWriteStream(write,{flags:'wx',mode:0o700}):new stream.Writable({write(chunk,_,cb){chunks.push(chunk);cb();}}))]);
  return Buffer.concat(chunks).toString('utf8');
 }catch(e){child.kill('SIGKILL');throw e;}finally{clearTimeout(timer);}
}
async function provision(){
 if(!buildEligible()){console.log('[Kombax] optional Events native codec skipped');return;}
 const root=await fs.realpath(process.cwd());
 const target=path.join(root,'server','event-media-r324','vendor','linux-x64','ffmpeg');
 const dest=path.dirname(target);await fs.mkdir(dest,{recursive:true});
 // Refuse a joined-path escape through pre-existing workspace symlinks.
 const actual=await fs.realpath(dest);
 if(actual!==dest||!actual.startsWith(root+path.sep))throw Error('FFMPEG_DESTINATION');
 const dir=await fs.mkdtemp(path.join(tmpdir(),'kx-native-codec-'));
 const archive=path.join(dir,BASE+'.tar.xz'),file=path.join(dir,'ffmpeg');
 try{
  await download(archive);
  const names=(await run('tar',['-tJf',archive])).split(/\r?\n/);
  if(names.filter(x=>x===MEMBER).length!==1)throw Error('FFMPEG_ARCHIVE_MEMBER');
  await run('tar',['-xJOf',archive,'--',MEMBER],{write:file,max:BINARY_MAX});
  const h=await fs.open(file,'r');try{const b=Buffer.alloc(64);const {bytesRead}=await h.read(b,0,64,0);if(bytesRead!==64||b.toString('hex',0,4)!=='7f454c46'||b[4]!==2||b[5]!==1||b.readUInt16LE(18)!==62)throw Error('FFMPEG_BINARY_TYPE');}finally{await h.close();}
  const binHash=createHash('sha256');for await(const s of createReadStream(file))binHash.update(s);
  if(binHash.digest('hex')!=='07e582e18d9e44b399a7464bf81b63475ab225e54ed2a4c21f19e2f71dad2a59')throw Error('FFMPEG_EXECUTABLE_SHA256');
  const report=await run(file,['-hide_banner','-version'],{timeout:5000});
  if(!report.split('\n')[0]?.includes(VERSION))throw Error('FFMPEG_BINARY_VERSION');
  await fs.copyFile(file,target,fs.constants.COPYFILE_EXCL);await fs.chmod(target,0o755);
  console.log('[Kombax] verified Linux FFmpeg provisioned in this explicitly enabled build.');
 }finally{await fs.unlink(archive).catch(()=>{});await fs.unlink(file).catch(()=>{});await fs.rmdir(dir).catch(()=>{});}
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)await provision();

