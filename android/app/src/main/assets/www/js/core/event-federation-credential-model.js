import {sportQrToken,sportControlUuid} from './event-sport-control-model.js';
export const federationEventQrToken=(kind,raw)=>kind==='club_seal'?sportQrToken('club_card',raw):kind==='federation_card'?sportQrToken('federation_card',raw):null;
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
export function federationEventCredentialDto(v,kind){
 if(!v||v.valid!==true||v.kind!==kind||!['club_seal','federation_card'].includes(kind)||!text(v.federation_name,80)||!text(v.category,200)||!text(v.discipline,200)||!/^\d{4}-\d{2}-\d{2}$/.test(v.expires_on||''))return null;
 return {kind,federation_name:v.federation_name,category:v.category,discipline:v.discipline,expires_on:v.expires_on,slug:/^kx-[a-f0-9]{32}$/.test(v.public_record_slug||'')?v.public_record_slug:null};
}
export function eventSealIssuerDto(v,f,l){
 if(!v||v.federation_id!==f||v.license_id!==l||typeof v.enabled!=='boolean'||!Array.isArray(v.items)||v.items.length>30)return null;
 return v.items.every(x=>sportControlUuid(x.event_id)&&sportControlUuid(x.registration_id)&&sportControlUuid(x.seal_id)&&Number.isSafeInteger(x.revision)&&x.revision>=0&&text(x.event_name,150)&&['missing','approved','revoked','stale'].includes(x.state)&&typeof x.can_approve==='boolean'&&typeof x.can_revoke==='boolean')?v:null;
}
