import sharp from 'sharp';
export async function sharpCodec(bytes,{mime}){
 const input=sharp(bytes,{limitInputPixels:8_000_000,failOn:'warning',animated:true});
 const m=await input.metadata();
 if(!['jpeg','png','webp'].includes(m.format)||`image/${m.format}`!==mime||(m.pages||1)!==1||!m.width||!m.height||m.width>4096||m.height>4096||m.width*m.height>8_000_000)throw Error('IMAGE_DECODE_FAILED');
 const {data,info}=await input.rotate().webp({quality:82}).toBuffer({resolveWithObject:true});
 return {bytes:data,width:info.width,height:info.height,frames:1};
}
