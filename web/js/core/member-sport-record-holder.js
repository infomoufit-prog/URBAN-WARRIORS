const slugPattern=/^(?:km|kx)-[a-f0-9]{32}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const holderSportArguments=(club=null,member=null)=>((club===null&&member===null)||(uuid.test(club||'')&&uuid.test(member||'')))?{p_club:club,p_socio:member}:null;
export function holderSportRecordDto(v,args){
 if(!v||!args||v.club_id!==args.p_club||v.member_id!==args.p_socio||!['member','canonical'].includes(v.source)||!v.record)return null;
 const r=v.record;
 if(typeof r.sporting_name!=='string'||!r.sporting_name.trim()||r.sporting_name.length>200||r.discipline!=null&&(typeof r.discipline!=='string'||r.discipline.length>1000))return null;
 const values={sporting_name:r.sporting_name,discipline:r.discipline||null,category_kg:null,fights:null,wins:null,losses:null,draws:null,no_contests:null};
 for(const k of ['fights','wins','losses','draws','no_contests']){if(r[k]!=null){if(!Number.isSafeInteger(r[k])||r[k]<0||r[k]>99999)return null;values[k]=r[k];}}
 if(r.category_kg!=null){if(typeof r.category_kg!=='number'||r.category_kg<=0||r.category_kg>400)return null;values.category_kg=r.category_kg;}
 const slug=typeof v.slug==='string'&&slugPattern.test(v.slug)?v.slug:null;
 return {source:v.source,record:values,slug};
}
export function holderSportPublicHref(slug){return slugPattern.test(slug||'')?'/directorio-deportivo.html?carnet='+encodeURIComponent(slug):null;}
