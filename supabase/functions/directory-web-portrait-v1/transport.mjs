import {sanitizePortrait} from './sanitize.mjs';
export const CONSENT='directory-web-photo-v1';
const MAX=720000,OUTPUT_MAX=131072;
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
async function bodyOf(request){const reader=request.body?.getReader();if(!reader)throw Error('BODY');const chunks=[];let total=0;try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>MAX){await reader.cancel();throw Error('LIMIT');}chunks.push(value);}}finally{reader.releaseLock();}const out=new Uint8Array(total);let at=0;for(const value of chunks){out.set(value,at);at+=value.length;}return JSON.parse(new TextDecoder().decode(out));}
export function createWebPortraitTransport({enabled,origins,authenticate,preflight,rpc,codec}){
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
  const club=p&&Object.keys(p).sort().join(',')==='club,consentVersion,expectedRevision,grant,jpeg,member,publicationAt'&&uuid(p.club)&&uuid(p.member)&&uuid(p.grant)&&p.consentVersion==='club-directory-photo-20241';
  const member=p&&Object.keys(p).sort().join(',')==='club,consentVersion,expectedRevision,jpeg,member'&&uuid(p.club)&&uuid(p.member)&&p.consentVersion==='member-private-photo-20241';
  const fed=p&&Object.keys(p).sort().join(',')==='consentVersion,directory,expectedRevision,federation,grant,jpeg'&&uuid(p.federation)&&uuid(p.directory)&&uuid(p.grant)&&p.consentVersion==='federation-portrait-document-v1';
  const self=p&&Object.keys(p).sort().join(',')==='competitor,consentVersion,expectedRevision,jpeg,publicationAt'&&uuid(p.competitor)&&p.consentVersion===CONSENT;
  if((!club&&!self&&!member&&!fed)||!(p.expectedRevision===null||uuid(p.expectedRevision))||(!member&&!fed&&(typeof p.publicationAt!=='string'||p.publicationAt.length>64||!Number.isFinite(Date.parse(p.publicationAt)))))return json({ok:false},400);
  try{
   const status=await preflight(request,club||member||fed?p:p.competitor);
   if(status?.eligible!==true||(club&&(status.attested!==true||status.grant!==p.grant))||(member&&(status.attested!==true||status.member!==p.member))||(fed&&(status.attested!==true||status.grant!==p.grant||status.directory!==p.directory))||(!member&&!fed&&status.publication_at!==p.publicationAt)||(status.revision??null)!==p.expectedRevision)return json({ok:false},409);
  }catch{return json({ok:false},409);}
  let clean;try{clean=sanitizePortrait(codec,p.jpeg);if(clean.length>OUTPUT_MAX)throw Error('LIMIT');}catch{return json({ok:false},422);}
  try{
   const fresh=await authenticate(request);
   if(fresh?.id!==actor.id||fresh?.session!==actor.session)return json({ok:false},401);
   const ok=fed?await rpc('kx_federation_portrait_save_20250',{p_actor:actor.id,p_session:actor.session,p_fed:p.federation,p_directory:p.directory,p_grant:p.grant,p_expected_revision:p.expectedRevision,p_jpeg:b64(clean)}):member?await rpc('kx_member_sport_portrait_save_20241',{p_actor:actor.id,p_session:actor.session,p_club:p.club,p_socio:p.member,p_expected_revision:p.expectedRevision,p_jpeg:b64(clean)}):club?await rpc('kx_club_fighter_portrait_save_20241',{p_actor:actor.id,p_session:actor.session,p_club:p.club,p_socio:p.member,p_grant:p.grant,p_publication_at:p.publicationAt,p_expected_revision:p.expectedRevision,p_jpeg:b64(clean)}):await rpc('kx_directory_web_portrait_save_v1',{p_actor:actor.id,p_session:actor.session,p_competitor:p.competitor,p_publication_at:p.publicationAt,p_expected_revision:p.expectedRevision,p_jpeg:b64(clean),p_consent_version:CONSENT});
   return ok===true?json({ok:true}):json({ok:false},409);
  }catch{return json({ok:false},409);}finally{clean.fill(0);}
 };
}
