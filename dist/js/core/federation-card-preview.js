// A read-only private preview from the existing permission-filtered licence record.
import {clubCardUuid,clubCardDate} from './club-card-model.js';
const clean=(v,n=160)=>typeof v==='string'?v.trim().slice(0,n):'';
export function federationCardPreview(license,{issuer,issuerName,today=new Date().toISOString().slice(0,10)}={}){
 if(!clubCardUuid(issuer)||!clubCardUuid(license?.id)||!clubCardDate(today)||license.status!=='active'||license.verification_status!=='verified')return null;
 if(license.federation_profile_id&&license.federation_profile_id!==issuer)return null;
 const from=clean(license.valid_from,10),until=clean(license.expires_at,10);
 if(!clubCardDate(from)||!clubCardDate(until)||from>today||until<today||until<from)return null;
 const name=clean(license.holder_name,200),number=clean(license.license_number,100),organization=clean(issuerName,200);
 if(!name||!number||!organization)return null;
 return {name,club_name:organization,discipline:clean(license.discipline),group:clean(license.category),grade:clean(license.season),expires_on:until,licenseNumber:number,clubLabel:clean(license.club_name),revision:0,state:'preview',print_copy:false,portrait_persistent:false,template:{revision:0,style:'diagonal',primary_color:'#23d3ff',secondary_color:'#a8e943',rules:''}};
}
