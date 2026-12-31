import {clubCardRevision} from './club-card-model.js';
import {clubCardIdentificationCopy as I} from '../i18n/club-card-identification-copy.js';
export const cleanIdentificationText=(v,max=64)=>typeof v==='string'&&v.trim().length<=max&&!/[<>\x00-\x1f\x7f]/.test(v)?v.trim():null;
export const validInstitutionalPhone=v=>typeof v==='string'&&v.length>=6&&v.length<=24&&/^\+?[0-9][0-9 ()-]*[0-9]$/.test(v)&&v.replace(/\D/g,'').length>=6;
export function clubCardIdentification(value,scope,{manager=false}={}){
 if(!value||value.club_id!==scope.club||value.socio_id!==scope.socio||value.card_id!==(scope.card??null)||value.card_revision!==scope.revision||value.consent_version!==scope.consentVersion||!clubCardRevision(value.revision)||value.can_edit!==manager||!['none','range','exact'].includes(value.age_mode))return null;
 if(value.discipline!==null&&(!cleanIdentificationText(value.discipline)||cleanIdentificationText(value.discipline)!==value.discipline)||value.institutional_phone!==null&&!validInstitutionalPhone(value.institutional_phone))return null;
 if(value.age_mode==='none'&&value.age!==null||value.age_mode==='range'&&!['under18','adult'].includes(value.age)||value.age_mode==='exact'&&(!Number.isInteger(value.age)||value.age<0||value.age>120))return null;
 if(manager&&(typeof value.age_available!=='boolean'||value.age_scope_ref!==null&&(!cleanIdentificationText(value.age_scope_ref,80)||value.age_scope_ref.length<3)||value.phone_suggestion!==null&&!validInstitutionalPhone(value.phone_suggestion)))return null;
 return {can_edit:value.can_edit,revision:value.revision,discipline:value.discipline,age_mode:value.age_mode,age:value.age,institutional_phone:value.institutional_phone,...(manager?{age_available:value.age_available,age_scope_ref:value.age_scope_ref,phone_suggestion:value.phone_suggestion}:{})};
}
export function cardWithIdentification(card,meta){
 if(!card||!meta)return card;
 return {...card,discipline:meta.discipline||card.discipline,identification:{age:meta.age_mode==='exact'?String(meta.age):meta.age_mode==='range'?I(meta.age==='under18'?16:17):'',phone:meta.institutional_phone||''}};
}
export function clubCardIdentificationFields(card,C){return [[C('discipline'),card.discipline],[C('group'),card.group],[C('grade'),card.grade],[I(18),card.identification?.age],[I(19),card.identification?.phone],[C('validUntil'),card.expires_on]].filter(([,v])=>v);}
