import {withdrawSportIdAccountScoped,sportIdPortraitScoped} from './support-privacy-rpc.js';
import {sportIdActive,sportIdUuid} from './sport-id-model.js';
export const SPORT_ID_PHOTO_CONSENT='sid-photo-private-adult-v1';
const MAX=524288;
const jpegData=/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/;
export const sportIdPhotoPayload=photo=>{
 const m=typeof photo==='string'&&photo.match(jpegData);
 if(!m||m[1].length>Math.ceil(MAX/3)*4||m[1].length%4!==0)return '';
 try{const b=atob(m[1]);return b.length>4&&b.length<=MAX&&b.charCodeAt(0)===255&&b.charCodeAt(1)===216&&b.charCodeAt(b.length-2)===255&&b.charCodeAt(b.length-1)===217?m[1]:'';}catch{return '';}
};
// v3 server response marks adult can_share_public; this is UI gating only, never authorization.
export const sportIdPhotoAdultReady=card=>sportIdActive(card)&&card.can_share_public===true&&typeof card.updated_at==='string'&&Number.isFinite(Date.parse(card.updated_at));
function args(card,action){if(!sportIdPhotoAdultReady(card))throw Error('SID_PHOTO_UNAVAILABLE');return {action,card:card.id,token:card.token,revision:card.updated_at};}
export function sportIdPhotoSameCard(a,b){return !!(a&&b&&a.id===b.id&&a.token===b.token&&a.updated_at===b.updated_at&&(a.profile_id??null)===(b.profile_id??null)&&a.role===b.role);}
export async function readSportIdPortrait(card,assertCurrent){
 const value=await sportIdPortraitScoped(args(card,'read'),assertCurrent);
 if(value?.ok!==true)throw Error('SID_PHOTO_UNAVAILABLE');
 if(value.id===null&&value.photo===null)return {id:null,photo:'',writeReady:value.write_ready===true};
 if(sportIdUuid(value.id)&&value.photo===null&&value.unavailable===true)return {id:value.id,photo:'',unavailable:true,writeReady:value.write_ready===true};
 const photo='data:image/jpeg;base64,'+String(value.photo||'');
 if(!sportIdUuid(value.id)||!sportIdPhotoPayload(photo))throw Error('SID_PHOTO_UNAVAILABLE');return {id:value.id,photo,writeReady:value.write_ready===true};
}
export async function saveSportIdPortrait(card,photo,expected,consent,requestId,assertCurrent){
 const jpeg=sportIdPhotoPayload(photo);if(!jpeg||consent!==true||(expected!==null&&!sportIdUuid(expected))||!sportIdUuid(requestId))throw Error('SID_PHOTO_INPUT');
 const value=await sportIdPortraitScoped({...args(card,'save'),jpeg,expected,requestId,consent:true,consentVersion:SPORT_ID_PHOTO_CONSENT},assertCurrent);
 if(value?.ok!==true||!sportIdUuid(value.id))throw Error('SID_PHOTO_UNAVAILABLE');return value.id;
}
export async function removeSportIdPortrait(card,expected,assertCurrent){
 if(!sportIdUuid(expected))throw Error('SID_PHOTO_INPUT');
 const value=await sportIdPortraitScoped({...args(card,'remove'),expected},assertCurrent);
 if(value?.ok!==true||value.id!==null)throw Error('SID_PHOTO_UNAVAILABLE');return true;
}

// Account-level privacy withdrawal deliberately has no card/token/identity selector.
export async function withdrawAllSportIdPortraits(assertCurrent){
 const value=await withdrawSportIdAccountScoped(assertCurrent);
 if(value?.ok!==true||Object.keys(value).length!==1)throw Error('SID_PHOTO_UNAVAILABLE');
 return true;
}
