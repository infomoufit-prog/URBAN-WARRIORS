// Bounded JPEG validation and re-encode, same contract as Sport ID private portrait transport.
const MAX=524288,W=960,H=540;
const fromB64=s=>{
 if(typeof s!=='string'||s.length>Math.ceil(MAX/3)*4||s.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('MEDIA_FORMAT');
 const raw=atob(s);if(raw.length>MAX)throw Error('MEDIA_FORMAT');return Uint8Array.from(raw,x=>x.charCodeAt(0));
};
const validJpeg=b=>b instanceof Uint8Array&&b.length>4&&b.length<=MAX&&b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217;
// Parse JPEG marker lengths and SOF dimensions before decoding; bound work by MAX.
function dimensions(bytes){
 let i=2,found=false;
 while(i<bytes.length-2){
  if(bytes[i++]!==255)throw Error('MEDIA_FORMAT');
  while(bytes[i]===255)i++;
  const marker=bytes[i++];
  if(marker===0xda){if(!found)throw Error('MEDIA_FORMAT');return;}
  if(marker===0xd9||marker===0xd8||marker===0||marker===1||(marker>=0xd0&&marker<=0xd7))throw Error('MEDIA_FORMAT');
  if(i+1>=bytes.length)throw Error('MEDIA_FORMAT');
  const length=(bytes[i]<<8)|bytes[i+1];
  if(length<2||i+length>bytes.length)throw Error('MEDIA_FORMAT');
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
   if(found||length<8||![0xc0,0xc1,0xc2].includes(marker)||bytes[i+2]!==8||((bytes[i+3]<<8)|bytes[i+4])!==H||((bytes[i+5]<<8)|bytes[i+6])!==W)throw Error('MEDIA_DIMENSIONS');
   found=true;
  }
  i+=length;
 }
 throw Error('MEDIA_FORMAT');
}
// Exactly one bounded JPEG is accepted. Client may crop JPG/PNG/WebP; backend
// decodes and RE-encodes the resulting 960x540 JPEG, stripping comments/EXIF.
// Decoder is resource bounded, rejects malformed input, and is version pinned by adapter.
export function sanitizeEventMedia(jpeg,base64){
 const bytes=fromB64(base64);
 if(!validJpeg(bytes))throw Error('MEDIA_FORMAT');
 dimensions(bytes);
 const image=jpeg.decode(bytes,{useTArray:true,formatAsRGBA:true,tolerantDecoding:false,maxResolutionInMP:1,maxMemoryUsageInMB:16});
 if(image.width!==W||image.height!==H||image.data.length!==W*H*4)throw Error('MEDIA_DIMENSIONS');
 const clean=Uint8Array.from(jpeg.encode({width:W,height:H,data:image.data},75).data);
 if(!validJpeg(clean))throw Error('MEDIA_FORMAT');return clean;
}
