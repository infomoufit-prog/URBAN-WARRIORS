// Private club-card portrait transport. All scope and authorization checks are server-side.
import {sanitizePortrait,sha256} from '../sport-id-portrait-v1/transport.mjs';
export const CONSENT='club-card-persistent-portrait-v1';
const MAX=524288,BODY_MAX=720000;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const revision=v=>Number.isSafeInteger(v)&&v>0&&v<=1000000000;
const keyValid=(key,club,socio,id)=>uuid(club)&&uuid(socio)&&uuid(id)&&key===club+'/'+socio+'/'+id+'.jpg';
const validJpeg=b=>b instanceof Uint8Array&&b.length>4&&b.length<=MAX&&b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217;
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
const sameRow=(a,b)=>a===null&&b===null||Boolean(a&&b&&a.id===b.id&&a.key===b.key&&a.size===b.size&&a.sha256===b.sha256&&a.state===b.state);
async function readBody(stream){
 const reader=stream?.getReader();if(!reader)throw Error('BODY_REQUIRED');const parts=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>BODY_MAX){await reader.cancel();throw Error('BODY_LIMIT');}parts.push(value);}}finally{reader.releaseLock();}
 const out=new Uint8Array(total);let at=0;for(const part of parts){out.set(part,at);at+=part.length;}return JSON.parse(new TextDecoder().decode(out));
}
const fields={read:['action','club','socio','card','revision'],save:['action','club','socio','card','revision','expected','requestId','consent','consentVersion','jpeg'],remove:['action','club','socio','expected'],maintenance:['action']};
export function createClubPortraitTransport({enabled,origins,authenticate,rpc,storage,codec,maintenanceAuthorized}){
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
  let body;try{body=await readBody(request.body);}catch{return json({ok:false,error:'invalid_input'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(fields,body.action)||Object.keys(body).some(k=>!fields[body.action].includes(k)))return json({ok:false,error:'invalid_input'},400);
  if(body.action==='maintenance'){
   if(origin||!await maintenanceAuthorized(request))return json({ok:false,error:'unavailable'},403);
   try{const rows=await rpc('kx_cc_portrait_cleanup_candidates_v1',{p_limit:25});let purged=0,failed=0;
    for(const row of Array.isArray(rows)?rows.slice(0,25):[]){
     const parts=String(row.key||'').split('/');
     if(parts.length!==3||!keyValid(row.key,parts[0],parts[1],row.id)){failed++;continue;}
     try{if(await storage.remove(row.key)&&await rpc('kx_cc_portrait_cleanup_confirm_v1',{p_id:row.id})===true)purged++;else failed++;}catch{failed++;}
    }return json({ok:failed===0,purged,failed},failed?503:200);
   }catch{return json({ok:false,error:'unavailable'},503);}
  }
  if(!uuid(body.club)||!uuid(body.socio)||body.action!=='remove'&&(!uuid(body.card)||!revision(body.revision)))return json({ok:false,error:'invalid_input'},400);
  if(body.action!=='remove'&&!enabled())return json({ok:false,error:'unavailable'},503);
  if(body.action!=='read'&&body.expected!==null&&!uuid(body.expected))return json({ok:false,error:'invalid_input'},400);
  let actor;try{actor=await authenticate(request);}catch{actor=null;}
  if(!uuid(actor?.id)||!uuid(actor?.session))return json({ok:false,error:'unavailable'},401);
  const stillAuthenticated=async()=>{const current=await authenticate(request);return current?.id===actor.id&&current?.session===actor.session;};
  const subject={p_actor:actor.id,p_session:actor.session,p_club:body.club.toLowerCase(),p_socio:body.socio.toLowerCase()};
  const args={...subject,p_card:body.card?.toLowerCase(),p_revision:body.revision};
  const read=async()=>{const v=await rpc('kx_cc_portrait_read_v1',args);if(typeof v?.can_write!=='boolean'||!Object.hasOwn(v,'portrait'))throw Error('UNAVAILABLE');return v;};
  const verifyBytes=async row=>{
   if(!row||!keyValid(row.key,subject.p_club,subject.p_socio,row.id)||!Number.isInteger(row.size)||row.size<5||row.size>MAX||!/^[0-9a-f]{64}$/.test(row.sha256))throw Error('UNAVAILABLE');
   const bytes=await storage.read(row.key);if(!validJpeg(bytes)||bytes.length!==row.size||await sha256(bytes)!==row.sha256)throw Error('UNAVAILABLE');return bytes;
  };
  const stillRead=async prior=>{if(!await stillAuthenticated())throw Error('UNAVAILABLE');const latest=await read();if(prior.can_write!==latest.can_write||!sameRow(prior.portrait,latest.portrait))throw Error('UNAVAILABLE');return latest;};
  try{
   if(body.action==='remove'){
    if(await rpc('kx_cc_portrait_remove_v1',{...subject,p_expected:body.expected})!==true)throw Error('UNAVAILABLE');
    return json({ok:true,id:null,photo:null});
   }
   if(body.action==='read'){
    const first=await read(),row=first.portrait;
    if(row===null){await stillRead(first);return json({ok:true,id:null,photo:null,can_write:first.can_write});}
    if(row?.state!=='attached')throw Error('UNAVAILABLE');
    let bytes;try{bytes=await verifyBytes(row);}catch{await stillRead(first);return json({ok:true,id:row.id,photo:null,can_write:first.can_write,unavailable:true});}
    await stillRead(first);return json({ok:true,id:row.id,photo:b64(bytes),can_write:first.can_write});
   }
   if(body.consent!==true||body.consentVersion!==CONSENT||!uuid(body.requestId))return json({ok:false,error:'consent_required'},400);
   const epoch=await rpc('kx_cc_portrait_epoch_v1',args);if(epoch!==null&&!uuid(epoch))throw Error('UNAVAILABLE');
   let bytes;try{bytes=sanitizePortrait(codec,body.jpeg);}catch{return json({ok:false,error:'invalid_image'},400);}
   const digest=await sha256(bytes);
   const reserved=await rpc('kx_cc_portrait_reserve_v1',{...args,p_request:body.requestId,p_expected:body.expected,p_policy:CONSENT,p_sha256:digest,p_size:bytes.length,p_epoch:epoch});
   if(!reserved||!keyValid(reserved.key,subject.p_club,subject.p_socio,reserved.id)||reserved.sha256!==digest||reserved.size!==bytes.length||!['reserved','attached'].includes(reserved.state))throw Error('UNAVAILABLE');
   if(reserved.state==='reserved'){try{await storage.putIfAbsent(reserved.key,bytes);}catch{/* verify immutable bytes after ambiguous response */}}
   await verifyBytes(reserved);if(!await stillAuthenticated())throw Error('UNAVAILABLE');
   const attached=await rpc('kx_cc_portrait_attach_v1',{...args,p_id:reserved.id});if(attached?.id!==reserved.id||attached.state!=='attached')throw Error('UNAVAILABLE');
   const latest=await read();if(!sameRow(attached,latest.portrait))throw Error('UNAVAILABLE');
   await stillRead(latest);return json({ok:true,id:attached.id});
  }catch{return json({ok:false,error:'unavailable'},409);}
 };
}
