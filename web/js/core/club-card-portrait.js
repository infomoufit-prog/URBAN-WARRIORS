// Device-only portrait processing. No Storage, object URL, cache, analytics or profile fallback.
const maxBytes=8*1024*1024,maxPixels=36000000;
export const clubPortraitMime=Object.freeze(['image/jpeg','image/png','image/webp']);
export function clubPortraitDimensions(buffer,mime){
 const a=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);
 if(!clubPortraitMime.includes(mime)||a.length<24||a.length>maxBytes)return null;
 const d=new DataView(a.buffer,a.byteOffset,a.byteLength);let w=0,h=0;
 const four=(i)=>String.fromCharCode(...a.subarray(i,i+4));
 if(mime==='image/png'){
  if(![137,80,78,71,13,10,26,10].every((v,i)=>a[i]===v)||four(12)!=='IHDR'||d.getUint32(8)!==13)return null;
  w=d.getUint32(16);h=d.getUint32(20);
 }else if(mime==='image/jpeg'){
  if(a[0]!==255||a[1]!==216||a[2]!==255)return null;
  let i=2;
  while(i+8<a.length){
   if(a[i]!==255)return null;while(a[i]===255)i++;const marker=a[i++];
   if(marker===217||marker===218||i+2>a.length)return null;
   if(marker===1||marker>=208&&marker<=215)continue;
   const len=d.getUint16(i);if(len<2||i+len>a.length)return null;
   if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){if(len<8)return null;h=d.getUint16(i+3);w=d.getUint16(i+5);break;}
   i+=len;
  }
 }else{
  if(four(0)!=='RIFF'||four(8)!=='WEBP'||d.getUint32(4,true)+8!==a.length)return null;
  const u24=i=>a[i]+a[i+1]*256+a[i+2]*65536;
  let i=12;
  while(i+8<=a.length){const tag=four(i),len=d.getUint32(i+4,true),b=i+8;if(b+len>a.length)return null;
   if(tag==='ANIM'||tag==='ANMF')return null;
   if(tag==='VP8X'){if(len!==10||a[b]&2)return null;w=u24(b+4)+1;h=u24(b+7)+1;}
   else if(tag==='VP8 '&&!w){if(len<10||a[b+3]!==157||a[b+4]!==1||a[b+5]!==42)return null;w=d.getUint16(b+6,true)&16383;h=d.getUint16(b+8,true)&16383;}
   else if(tag==='VP8L'&&!w){if(len<5||a[b]!==47)return null;const bits=d.getUint32(b+1,true);w=(bits&0x3fff)+1;h=((bits>>>14)&0x3fff)+1;}
   i=b+len+(len%2);
  }
 }
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>maxPixels)return null;
 return {width:w,height:h};
}
export function clubPortraitData(value){return typeof value==='string'&&value.length<=699075&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value)?value:'';}
export async function makeClubPortrait(file,stillCurrent=()=>true){
 if(!file||!clubPortraitMime.includes(file.type)||file.size<24||file.size>maxBytes||!stillCurrent())throw Error('CLUB_PORTRAIT_INVALID');
 let bytes,bitmap,canvas;
 try{
  bytes=new Uint8Array(await file.arrayBuffer());if(!stillCurrent()||!clubPortraitDimensions(bytes,file.type))throw Error('CLUB_PORTRAIT_INVALID');
  bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});if(!stillCurrent()||bitmap.width*bitmap.height>maxPixels||!bitmap.width||!bitmap.height)throw Error('CLUB_PORTRAIT_INVALID');
  canvas=document.createElement('canvas');canvas.width=360;canvas.height=460;const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('CLUB_PORTRAIT_INVALID');
  const ratio=Math.max(360/bitmap.width,460/bitmap.height),w=bitmap.width*ratio,h=bitmap.height*ratio;
  ctx.fillStyle='#111827';ctx.fillRect(0,0,360,460);ctx.drawImage(bitmap,(360-w)/2,(460-h)/2,w,h);
  const sanitized=clubPortraitData(canvas.toDataURL('image/jpeg',.88));if(!sanitized||!stillCurrent())throw Error('CLUB_PORTRAIT_INVALID');
  return sanitized;
 }finally{if(bytes)bytes.fill(0);bitmap?.close();if(canvas){canvas.width=0;canvas.height=0;}}
}
