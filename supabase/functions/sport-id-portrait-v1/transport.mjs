// Pure transport contract. Dependencies are injected for isolated tests. No public image URL.
export const CONSENT='sid-photo-private-adult-v1';
const MAX=524288,BODY_MAX=720000,W=360,H=460;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const keyValid=(k,card,id)=>uuid(card)&&uuid(id)&&k===`${card}/${id}.jpg`;
const validRevision=v=>typeof v==='string'&&v.length<64&&Number.isFinite(Date.parse(v));
const bytesOf=async stream=>{
 const chunks=[];let total=0;const reader=stream?.getReader();if(!reader)throw Error('BODY_REQUIRED');
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>BODY_MAX){await reader.cancel();throw Error('BODY_LIMIT');}chunks.push(value);}}finally{reader.releaseLock();}
 const out=new Uint8Array(total);let at=0;for(const value of chunks){out.set(value,at);at+=value.length;}
 return out;
};
const fromB64=s=>{
 if(typeof s!=='string'||s.length>Math.ceil(MAX/3)*4||s.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('PHOTO_FORMAT');
 const raw=atob(s);if(raw.length>MAX)throw Error('PHOTO_FORMAT');return Uint8Array.from(raw,x=>x.charCodeAt(0));
};
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
export const sha256=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
const validJpeg=b=>b instanceof Uint8Array&&b.length>4&&b.length<=MAX&&b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217;
// Parse JPEG marker lengths and SOF dimensions before decoding; bound work by MAX.
function dimensions(bytes){
 let i=2,found=false;
 while(i<bytes.length-2){
  if(bytes[i++]!==255)throw Error('PHOTO_FORMAT');
  while(bytes[i]===255)i++;
  const marker=bytes[i++];
  if(marker===0xda){if(!found)throw Error('PHOTO_FORMAT');return;}
  if(marker===0xd9||marker===0xd8||marker===0||marker===1||(marker>=0xd0&&marker<=0xd7))throw Error('PHOTO_FORMAT');
  if(i+1>=bytes.length)throw Error('PHOTO_FORMAT');
  const length=(bytes[i]<<8)|bytes[i+1];
  if(length<2||i+length>bytes.length)throw Error('PHOTO_FORMAT');
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
   if(found||length<8||![0xc0,0xc1,0xc2].includes(marker)||bytes[i+2]!==8||((bytes[i+3]<<8)|bytes[i+4])!==H||((bytes[i+5]<<8)|bytes[i+6])!==W)throw Error('PHOTO_DIMENSIONS');
   found=true;
  }
  i+=length;
 }
 throw Error('PHOTO_FORMAT');
}
// Exactly one bounded JPEG is accepted. Client may crop JPG/PNG/WebP; backend
// decodes and RE-encodes the resulting 360x460 JPEG, stripping comments/EXIF.
// Decoder is resource bounded, rejects malformed input, and is version pinned by adapter.
export function sanitizePortrait(jpeg,base64){
 const bytes=fromB64(base64);
 if(!validJpeg(bytes))throw Error('PHOTO_FORMAT');
 dimensions(bytes);
 const image=jpeg.decode(bytes,{useTArray:true,formatAsRGBA:true,tolerantDecoding:false,maxResolutionInMP:1,maxMemoryUsageInMB:16});
 if(image.width!==W||image.height!==H||image.data.length!==W*H*4)throw Error('PHOTO_DIMENSIONS');
 const clean=Uint8Array.from(jpeg.encode({width:W,height:H,data:image.data},86).data);
 if(!validJpeg(clean))throw Error('PHOTO_FORMAT');return clean;
}
const samePhoto=(row,other)=>row?.id===other?.id&&row?.key===other?.key&&row?.sha256===other?.sha256&&row?.size===other?.size;
export function createPortraitTransport({enabled,origins,authenticate,rpc,storage,codec,maintenanceAuthorized,writeReady=async()=>true}){
 return async request=>{
  const origin=request.headers.get('origin')||'',allowed=!origin||origins.has(origin);
  const headers={'cache-control':'private, no-store','content-type':'application/json; charset=utf-8','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; frame-ancestors 'none'",vary:'Origin'};
  if(origin&&allowed)Object.assign(headers,{'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type, x-client-info'});
  const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers});
  if(!allowed)return json({ok:false,error:'unavailable'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return json({ok:false,error:'unavailable'},405);
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return json({ok:false,error:'invalid_input'},415);
  if(Number(request.headers.get('content-length')||0)>BODY_MAX)return json({ok:false,error:'invalid_input'},413);
  let body;try{body=JSON.parse(new TextDecoder().decode(await bytesOf(request.body)));}catch{return json({ok:false,error:'invalid_input'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({ok:false,error:'invalid_input'},400);
  if(body.action==='maintenance'){
   if(origin||!await maintenanceAuthorized(request))return json({ok:false,error:'unavailable'},403);
   try{
    const candidates=await rpc('kx_sid_portrait_cleanup_candidates_v1',{p_limit:25});let purged=0,failed=0;
    for(const row of Array.isArray(candidates)?candidates.slice(0,25):[]){
     if(!uuid(row.id)||typeof row.key!=='string'||!keyValid(row.key,row.key.split('/')[0],row.id)){failed++;continue;}
     try{if(await storage.remove(row.key)&&await rpc('kx_sid_portrait_cleanup_confirm_v1',{p_id:row.id})===true)purged++;else failed++;}catch{failed++;}
    }
    return json({ok:failed===0,purged,failed},failed?503:200);
   }catch{return json({ok:false,error:'unavailable'},503);}
  }
  if(body.action==='withdraw_account'){
   // No caller-supplied actor or credential identifier is accepted.
   if(Object.keys(body).some(k=>k!=='action'))return json({ok:false,error:'invalid_input'},400);
   let actor;try{actor=await authenticate(request);}catch{actor=null;}
   if(!uuid(actor?.id)||!uuid(actor?.session))return json({ok:false,error:'unavailable'},401);
   try{const ok=await rpc('kx_sid_portrait_withdraw_account_v1',{p_actor:actor.id,p_session:actor.session});if(ok!==true)throw Error('UNAVAILABLE');return json({ok:true});}catch{return json({ok:false,error:'unavailable'},409);}
  }
  if(!['read','save','remove'].includes(body.action)||!uuid(body.card)||!uuid(body.token)||!validRevision(body.revision))return json({ok:false,error:'invalid_input'},400);
  // The disabled feature must not prevent a previously authorized holder's withdrawal.
  let actor;try{actor=await authenticate(request);}catch{actor=null;}
  if(!uuid(actor?.id)||!uuid(actor?.session))return json({ok:false,error:'unavailable'},401);
  if(body.action!=='remove'){try{if(await enabled()!==true)return json({ok:false,error:'unavailable'},503);}catch{return json({ok:false,error:'unavailable'},503);}}
  const stillAuthenticated=async()=>{const current=await authenticate(request);return current?.id===actor.id&&current?.session===actor.session;};
  const args={p_actor:actor.id,p_session:actor.session,p_card:body.card,p_token:body.token,p_revision:body.revision};
  const read=()=>rpc('kx_sid_portrait_read_v1',args);
  const verifyBytes=async(row)=>{
   if(!row||!keyValid(row.key,body.card,row.id)||!Number.isInteger(row.size)||row.size<1||row.size>MAX||typeof row.sha256!=='string')throw Error('UNAVAILABLE');
   const bytes=await storage.read(row.key);
   if(!validJpeg(bytes)||bytes.length!==row.size||await sha256(bytes)!==row.sha256)throw Error('UNAVAILABLE');
   return bytes;
  };
  try{
   if(body.action==='read'){
    const write_ready=await writeReady().catch(()=>false);const row=await read();if(row===null)return json({ok:true,id:null,photo:null,write_ready});
    let bytes;try{bytes=await verifyBytes(row);}catch{if(!samePhoto(row,await read())||!await stillAuthenticated()||!samePhoto(row,await read()))throw Error('UNAVAILABLE');return json({ok:true,id:row.id,photo:null,unavailable:true,write_ready});}
    // Fresh permission/scope/consent check AFTER private Storage read; never serve stale row.
    if(!samePhoto(row,await read())||!await stillAuthenticated())throw Error('UNAVAILABLE');
    if(!samePhoto(row,await read()))throw Error('UNAVAILABLE');
    return json({ok:true,id:row.id,photo:b64(bytes),write_ready});
   }
   if(body.expected!==null&&!uuid(body.expected))return json({ok:false,error:'invalid_input'},400);
   if(body.action==='remove'){
    const ok=await rpc('kx_sid_portrait_remove_v1',{...args,p_expected:body.expected});if(ok!==true)throw Error('UNAVAILABLE');
    return json({ok:true,id:null,photo:null});
   }
   // Explicit affirmative, versioned consent. A checkbox on another scope is not reused.
   if(body.consent!==true||body.consentVersion!==CONSENT||!uuid(body.requestId))return json({ok:false,error:'consent_required'},400);
   if(!await writeReady())return json({ok:false,error:'maintenance_unavailable'},503);
   const epoch=await rpc('kx_sid_portrait_save_epoch_v1',args); // authorization + withdrawal generation before decoding
   if(epoch!==null&&!uuid(epoch))throw Error('UNAVAILABLE');
   let bytes;try{bytes=sanitizePortrait(codec,body.jpeg);}catch{return json({ok:false,error:'invalid_image'},400);}
   const digest=await sha256(bytes);
   const reserved=await rpc('kx_sid_portrait_reserve_epoch_v1',{...args,p_request:body.requestId,p_expected:body.expected,p_consent:CONSENT,p_sha256:digest,p_size:bytes.length,p_epoch:epoch});
   if(!reserved||!keyValid(reserved.key,body.card,reserved.id)||reserved.sha256!==digest||reserved.size!==bytes.length||!['reserved','attached'].includes(reserved.state))throw Error('UNAVAILABLE');
   if(reserved.state==='reserved'){
    // Immutable random key. On ambiguous upload response, prove identical persisted bytes;
    // never overwrite or delete a newer/possibly attached photograph.
    try{await storage.putIfAbsent(reserved.key,bytes);}catch{/* verify via read */}
    await verifyBytes(reserved);
   }else await verifyBytes(reserved);
   if(!await stillAuthenticated())throw Error('UNAVAILABLE');
   const attached=await rpc('kx_sid_portrait_attach_v1',{...args,p_id:reserved.id});if(attached?.id!==reserved.id)throw Error('UNAVAILABLE');
   if(!samePhoto(reserved,await read()))throw Error('UNAVAILABLE');
   // Never echo raw bytes/key in a mutation response; read freshly for the preview.
   return json({ok:true,id:attached.id});
  }catch{return json({ok:false,error:'unavailable'},409);}
 };
}
