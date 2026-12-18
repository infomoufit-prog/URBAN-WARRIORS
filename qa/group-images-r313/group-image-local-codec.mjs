import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./group-image-pillow.py',import.meta.url));
export function makeLocalPillowCodec(python){
 if(!python)throw Error('IMAGE_CODEC_NOT_CONFIGURED');
 return (bytes,{mime})=>new Promise((resolve,reject)=>{
  const child=spawn(python,['-I',script,mime],{windowsHide:true,stdio:['pipe','pipe','ignore']});
  let chunks=[],length=0;
  let timer=setTimeout(()=>{child.kill();reject(Error('IMAGE_CODEC_TIMEOUT'));},3500);
  child.once('error',()=>{clearTimeout(timer);reject(Error('IMAGE_CODEC_NOT_CONFIGURED'));});
  child.stdout.on('data',data=>{
    length+=data.length;if(length>2097160){child.kill();reject(Error('IMAGE_CODEC_OUTPUT'));return;}chunks.push(data);
  });
  child.stdin.on('error',()=>{});
  child.once('close',code=>{
    clearTimeout(timer);
    if(code!==0||length<28||length>2097160){reject(Error('IMAGE_DECODE_FAILED'));return;}
    const b=Buffer.concat(chunks);resolve({width:b.readUInt32BE(0),height:b.readUInt32BE(4),frames:1,bytes:b.subarray(8)});
  });
  child.stdin.end(bytes);
 });
}
