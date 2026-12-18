import {normalizeGroupImage} from './group-image-guard.mjs';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const objectKey=(room,id)=>[room,id].every(x=>typeof x==='string'&&uuid.test(x))?room+'/'+id+'.webp':null;
const deny=()=>new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
export function createImageHandler({authenticate,ledger,storage,codec}){
 if([authenticate,ledger?.mayPost,ledger?.reserve,ledger?.finalize,ledger?.visible,storage?.putIfAbsent,storage?.read].some(f=>typeof f!=='function'))throw Error('IMAGE_SERVICE_NOT_CONFIGURED');
 return {
  async upload(request,{roomId,requestId}){
    if(!uuid.test(roomId)||!uuid.test(requestId))return deny();
    try{
      const actor=await authenticate(request);if(!actor)return deny();
      // No decoder work before room-write permission; reserve and finalize recheck.
      if(!await ledger.mayPost(actor,roomId))return deny();
      const {bytes,...normalized}=await normalizeGroupImage(request,codec); const meta={...normalized,sizeBytes:bytes.length};
      const row=await ledger.reserve(actor,roomId,requestId,meta);
      if(!row||row.roomId!==roomId)return deny();
      if(row.state==='ready')return Response.json({id:row.id,messageId:row.messageId},{headers:{'Cache-Control':'private, no-store'}});
      const key=objectKey(roomId,row.id);if(!key||row.state!=='reserved')return deny();
      const stored=await storage.putIfAbsent(key,bytes,meta.digest);
      if(stored?.digest!==meta.digest)return deny();
      const confirmed=await ledger.finalize(actor,roomId,row.id,meta);
      if(!confirmed?.messageId)return deny();
      return Response.json({id:row.id,messageId:confirmed.messageId},{headers:{'Cache-Control':'private, no-store'}});
    }catch(error){if(/^IMAGE_(TYPE|DECODE_FAILED|SIZE|EMPTY)$/.test(error?.message||''))return new Response(null,{status:422});return deny();}
  },
  async download(request,{roomId,id}){
    if(!objectKey(roomId,id))return deny();
    try{
      const actor=await authenticate(request);if(!actor)return deny();
      const row=await ledger.visible(actor,roomId,id);
      if(!row||row.state!=='ready'||row.roomId!==roomId||row.id!==id)return deny();
      const object=await storage.read(objectKey(roomId,id));
      if(!object||object.digest!==row.digest||object.bytes.length!==row.sizeBytes)return deny();
      if(!await ledger.visible(actor,roomId,id))return deny(); // A second ACL check after fetching.
      return new Response(object.bytes,{headers:{'Content-Type':'image/webp','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}});
    }catch{return deny();}
  }
 };
}


