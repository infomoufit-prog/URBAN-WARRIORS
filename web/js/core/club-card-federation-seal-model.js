import {clubCardUuid,clubCardDate,clubCardRevision} from './club-card-model.js';
const name=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=80&&!/[\x00-\x1f\x7f]/.test(x);
const states=['pending','approved','rejected','revoked','withdrawn','invalidated'];
export function clubFederationSeal(v){
 if(!v||v.status!=='convalidated'||!name(v.federation_name)||!clubCardDate(v.expires_on)||!clubCardDate(v.checked_on)||v.expires_on<v.checked_on)return null;
 return {status:v.status,federation_name:v.federation_name,expires_on:v.expires_on,checked_on:v.checked_on};
}
const request=v=>v&&clubCardUuid(v.id)&&clubCardUuid(v.license_id)&&clubCardRevision(v.revision)&&v.revision>0&&states.includes(v.state)?{id:v.id,license_id:v.license_id,revision:v.revision,state:v.state}:null;
export function clubFederationSealStatus(v,args){
 if(!v||v.club_id!==args.p_club||v.socio_id!==args.p_socio||v.card_id!==args.p_card||v.revision!==args.p_revision||typeof v.enabled!=='boolean'||!Array.isArray(v.options)||v.options.length>30)return null;
 if(v.options.some(x=>!clubCardUuid(x.license_id)||x.status!=='verified'||!name(x.federation_name)||!clubCardDate(x.expires_on)))return null;
 const options=v.options.map(x=>({license_id:x.license_id,federation_name:x.federation_name,expires_on:x.expires_on,status:x.status}));
 const row=request(v.request),seal=clubFederationSeal(v.seal);
 if(v.request&&!row||v.seal&&!seal||!v.enabled&&(options.length||row||seal))return null;
 return {enabled:v.enabled,options,request:row,seal};
}
export function federationIssuerSealStatus(v,federation,license){
 if(!v||v.federation_id!==federation||v.license_id!==license||typeof v.enabled!=='boolean'||!Array.isArray(v.items)||v.items.length>30)return null;
 if(v.items.some(x=>!clubCardUuid(x.id)||!clubCardRevision(x.revision)||x.revision<1||!clubCardRevision(x.card_revision)||!states.includes(x.state)||!name(x.club_name)||typeof x.can_approve!=='boolean'||typeof x.can_close!=='boolean'))return null;
 return {enabled:v.enabled,items:v.items.map(x=>({id:x.id,revision:x.revision,card_revision:x.card_revision,state:x.state,club_name:x.club_name,can_approve:x.can_approve,can_close:x.can_close}))};
}
