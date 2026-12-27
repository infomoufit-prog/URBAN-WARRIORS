import {clubCardUuid,clubCardDate,clubCardColor,clubCardRevision} from './club-card-model.js';
export const federationCardActions=Object.freeze(['mine','get','issue','renew','design','revoke','guardian_allow','guardian_withdraw']);
const STATES=['active','missing','revoked','source_changed','unavailable'];
const FLAGS=['can_issue','can_renew','can_design','can_revoke','can_guardian_allow','can_guardian_withdraw','guardian_required'];
export const federationCardFields=['holder_name','federation_name','discipline','category','license_number','season'];
export function federationCardLogoPath(path,federationId){
 if(!clubCardUuid(federationId)||typeof path!=='string')return '';
 const parts=path.split('/');return parts.length===3&&clubCardUuid(parts[0])&&parts[1]===federationId&&/^[a-z0-9_-]+\.(?:png|jpe?g|webp)$/i.test(parts[2])?path:'';
}
export function federationCardDto(value,{federation,license}={}){
 if(!value||!clubCardUuid(value.license_id)||!clubCardUuid(value.federation_id)||(federation&&federation!==value.federation_id)||(license&&license!==value.license_id)||!clubCardRevision(value.revision)||!STATES.includes(value.state)||!clubCardColor(value.primary_color)||!clubCardColor(value.secondary_color)||FLAGS.some(k=>typeof value[k]!=='boolean'))return null;
 if(federationCardFields.some(k=>value[k]!=null&&(typeof value[k]!=='string'||value[k].length>200)))return null;
 if(value.state==='active'&&(!clubCardUuid(value.token)||!clubCardDate(value.valid_from)||!clubCardDate(value.expires_at)||!value.holder_name||!value.license_number||!value.federation_name))return null;
 if(value.state!=='active'&&value.token!=null)return null;
 return {...value,logo_path:federationCardLogoPath(value.logo_path,value.federation_id)};
}
export function federationCardMine(value){
 if(!Array.isArray(value?.items)||value.items.length>100)return null;
 const cards=value.items.map(x=>federationCardDto(x));return cards.every(Boolean)&&new Set(cards.map(x=>x.license_id)).size===cards.length?cards:null;
}
export function federationCardQr(token){
 return clubCardUuid(token)?'https://kombax.es/federation-card.html#'+token:'';
}
export const federationCardStatusKey=state=>state==='active'?'issued':STATES.includes(state)?state:'unavailable';
