import {sanitizeEventMedia} from './sanitize.mjs';
export const NOTICE_VERSION='internal-nonpersonal-v1';
const MAX=720000,OUTPUT_MAX=262144;
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
async function bodyOf(request){const reader=request.body?.getReader();if(!reader)throw Error('BODY');const chunks=[];let total=0;try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>MAX){await reader.cancel();throw Error('LIMIT');}chunks.push(value);}}finally{reader.releaseLock();}const out=new Uint8Array(total);let at=0;for(const value of chunks){out.set(value,at);at+=value.length;}try{return JSON.parse(new TextDecoder().decode(out));}finally{out.fill(0);for(const chunk of chunks)chunk.fill(0);}}
export function createClubEventMediaTransport({enabled,origins,authenticate,preflight,rpc,codec}){
 return async request=>{
  const origin=request.headers.get('origin')||'',allowed=!origin||origins.has(origin);
  const headers={'cache-control':'private, no-store','content-type':'application/json; charset=utf-8','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; frame-ancestors 'none'",vary:'Origin'};
  if(origin&&allowed)Object.assign(headers,{'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type, x-client-info'});
  const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers});
  if(!allowed)return json({ok:false},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST'||!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return json({ok:false},415);
  if(!enabled())return json({ok:false},503);
  if(Number(request.headers.get('content-length')||0)>MAX)return json({ok:false},413);
  let actor;try{actor=await authenticate(request);}catch{actor=null;}
  if(!uuid(actor?.id)||!uuid(actor?.session))return json({ok:false},401);
  let p;try{p=await bodyOf(request);}catch{return json({ok:false},400);}
  if(!p||Object.keys(p).sort().join(',')!=='club,confirm,epoch,event,expectedRevision,jpeg,noticeVersion,requestId,slot'||![p.club,p.event,p.epoch,p.requestId].every(uuid)||!Number.isInteger(p.slot)||p.slot<0||p.slot>30||p.confirm!==true||!(p.expectedRevision===null||uuid(p.expectedRevision))||p.noticeVersion!==NOTICE_VERSION||typeof p.jpeg!=='string')return json({ok:false},400);
  try{const status=await preflight(request,p);if(status?.club!==p.club||status?.event!==p.event||status?.epoch!==p.epoch||status.can_manage!==true)return json({ok:false},409);}catch{return json({ok:false},409);}
  let clean;try{clean=sanitizeEventMedia(codec,p.jpeg);p.jpeg='';if(clean.length>OUTPUT_MAX)throw Error('LIMIT');}catch{p.jpeg='';clean?.fill(0);return json({ok:false},422);}
  try{
   const fresh=await authenticate(request);
   if(fresh?.id!==actor.id||fresh?.session!==actor.session)return json({ok:false},401);
   const result=await rpc('kx_club_event_media_upload_next',{p_actor:actor.id,p_session:actor.session,p_club:p.club,p_event:p.event,p_slot:p.slot,p_epoch:p.epoch,p_expected:p.expectedRevision,p_request:p.requestId,p_notice:p.noticeVersion,p_confirm:true,p_jpeg:b64(clean)});
   if(result?.ok!==true||result.slot!==p.slot||!uuid(result.revision)||typeof result.replayed!=='boolean')return json({ok:false},409);
   return json({ok:true,slot:result.slot,revision:result.revision,replayed:result.replayed});
  }catch{return json({ok:false},409);}finally{clean.fill(0);}
 };
}
