import {clubCardColor,clubCardPalette,clubCardPalettes} from './club-card-model.js';
export const sportIdDesignPresets=clubCardPalettes;
export function sportIdDesign(value){
 if(!value||!clubCardColor(value.primary)||!clubCardColor(value.secondary))return null;
 return Object.freeze({primary:value.primary.toLowerCase(),secondary:value.secondary.toLowerCase()});
}
export function sportIdDesignKey(account,profile){return typeof account==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(account)&&(!profile||typeof profile==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(profile))?'kx-sid-design-v1:'+account+':'+(profile||'account'):null;}
export function readSportIdDesign(key,storage){try{storage??=globalThis.localStorage;return key?sportIdDesign(JSON.parse(storage?.getItem(key)||'null')):null;}catch{return null;}}
export function writeSportIdDesign(key,value,storage){try{storage??=globalThis.localStorage;if(!key)return false;const d=sportIdDesign(value);if(d)storage.setItem(key,JSON.stringify(d));else storage.removeItem(key);return true;}catch{return false;}}
export function sportIdDesignStyle(value){
 const d=sportIdDesign(value);if(!d)return null;const p=clubCardPalette(d.primary,d.secondary);
 return Object.freeze({theme:p.theme,mono:p.mono,css:'--sid-custom-primary:'+p.bgPrimary+';--sid-custom-secondary:'+p.bgSecondary+';--sid-custom-deep:'+p.deep+';--sid-custom-panel:'+p.panel+';--sid-custom-ink:'+p.ink+';--sid-custom-muted:'+p.muted});
}
