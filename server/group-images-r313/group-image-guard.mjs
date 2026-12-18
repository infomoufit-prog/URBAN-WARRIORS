// Pure helper. No Storage access or network operations.
import { createHash } from 'node:crypto';
const LIMIT=2*1024*1024;
const TYPES=new Set(['image/jpeg','image/png','image/webp']);
const ascii=(b,o,l)=>String.fromCharCode(...b.subarray(o,o+l));
function sniff(b){
 if(b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255&&b.at(-2)===255&&b.at(-1)===217)return 'image/jpeg';
 if(b.length>=33&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)&&ascii(b,12,4)==='IHDR'&&ascii(b,b.length-8,4)==='IEND')return 'image/png';
 if(b.length>=20&&ascii(b,0,4)==='RIFF'&&ascii(b,8,4)==='WEBP'&&['VP8 ','VP8L','VP8X'].includes(ascii(b,12,4))&&new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(4,true)===b.length-8)return 'image/webp';
 return null;
}
export async function readGroupImage(request){
 const mime=(request.headers.get('content-type')||'').trim().toLowerCase();
 const size=request.headers.get('content-length');
 if(!TYPES.has(mime))throw Error('IMAGE_TYPE');
 if(size!==null&&(!/^\d+$/.test(size)||Number(size)>LIMIT))throw Error('IMAGE_SIZE');
 const reader=request.body?.getReader();
 if(!reader)throw Error('IMAGE_EMPTY');
 const b=new Uint8Array(LIMIT);let length=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(length+value.length>LIMIT){await reader.cancel();throw Error('IMAGE_SIZE');}b.set(value,length);length+=value.length;}}finally{reader.releaseLock();}
 if(size!==null&&Number(size)!==length)throw Error('IMAGE_SIZE');
 const bytes=b.slice(0,length);if(sniff(bytes)!==mime)throw Error('IMAGE_TYPE');
 return {mime,bytes};
}
// A real, maintained server image decoder/re-encoder is mandatory. Prefix checks alone are not validation.
// Callers cannot supply this dependency remotely. The selected codec must reject animation and enforce pixel/memory limits before decode.
export async function normalizeGroupImage(request,codec){
 if(typeof codec!=='function')throw Error('IMAGE_CODEC_NOT_CONFIGURED');
 const {mime,bytes}=await readGroupImage(request);
 const out=await codec(bytes,{mime,maxPixels:8_000_000,maxSide:4096,animated:false,stripMetadata:true,outputMime:'image/webp',maxOutputBytes:LIMIT});
 if(!(out?.bytes instanceof Uint8Array)||out.bytes.length>LIMIT||sniff(out.bytes)!=='image/webp'||out.frames!==1||
 !Number.isInteger(out.width)||!Number.isInteger(out.height)||out.width<=0||out.height<=0||out.width>4096||out.height>4096||out.width*out.height>8_000_000)
 throw Error('IMAGE_CODEC_OUTPUT');
 const digest=createHash('sha256').update(out.bytes).digest('hex');
 return {mime:'image/webp',width:out.width,height:out.height,digest,bytes:out.bytes};
}

