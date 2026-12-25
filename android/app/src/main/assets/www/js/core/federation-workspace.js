// Presentation helpers for the permission-filtered federation API. Never grant a role from profile entitlements.
export const federationCapabilityKeys=Object.freeze(['federation.federates.read','federation.licenses.read','federation.licenses.review','federation.licenses.approve','federation.clubs.read','federation.clubs.manage','federation.team.manage','federation.team.communications','federation.team.finance']);
export async function effectiveFederationAccess(profileId,read,keys=federationCapabilityKeys){
  const pairs=await Promise.all(keys.map(async key=>{
    try{return [key,(await read('app_kombax_federation_team_has_capability_v200',{p_federation_profile_id:profileId,p_capability:key}))===true];}
    catch{return [key,false];}
  }));
  return new Set(pairs.filter(([,ok])=>ok).map(([key])=>key));
}
export const federationReadKeys=Object.freeze(['federation.federates.read','federation.licenses.read','federation.clubs.read']);
export const pendingLicenseStates=Object.freeze(['submitted','under_review','needs_information','pending']);
const normalize=v=>String(v??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase().trim();
const day=v=>{const s=String(v??'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:null;};
export function federationLicenseDue(row,today=new Date().toISOString().slice(0,10)){
  const date=day(row?.expires_at),now=day(today);if(date===null||now===null||row?.status!=='active')return null;
  const days=(date-now)/86400000;return days<0?'past':days<=30?'soon':'later';
}
export function filterFederationLicenses(rows=[],{query='',status='',season='',discipline='',category='',club='',due='',sort='updated'}={},today){
  const q=normalize(query);
  return rows.filter(r=>{
    if(status==='pending_queue'?!pendingLicenseStates.includes(r.status):status&&r.status!==status)return false;
    if(season&&String(r.season??'')!==season||discipline&&String(r.discipline??'')!==discipline||category&&String(r.category??'')!==category||club&&String(r.club_id??'')!==club)return false;
    if(due&&federationLicenseDue(r,today)!==due)return false;
    return !q||normalize([r.holder_name,r.club_name,r.discipline,r.category,r.season,r.license_number].filter(Boolean).join(' ')).includes(q);
  }).sort((a,b)=>sort==='name'?String(a.holder_name??'').localeCompare(String(b.holder_name??''),undefined,{sensitivity:'base'}):sort==='expiry'?((day(a.expires_at)??Infinity)-(day(b.expires_at)??Infinity)||String(a.id).localeCompare(String(b.id))):String(b.updated_at??'').localeCompare(String(a.updated_at??'')));
}
export function federationMatches(query,values){const q=normalize(query);return !q||normalize(values.filter(Boolean).flat().join(' ')).includes(q);}
export function federationReviewStates(access){
  return [...(access.has('federation.licenses.review')?['under_review','needs_information']:[]),...(access.has('federation.licenses.approve')?['active','rejected','suspended','expired','cancelled']:[])];
}
export function federationKpi(data,access,key){
  const capability=key==='federates_active'?'federation.federates.read':key==='clubs_active'?'federation.clubs.read':'federation.licenses.read';
  const value=data?.kpis?.[key],number=typeof value==='number'?value:typeof value==='string'&&/^\d+$/.test(value)?Number(value):null;
  return access.has(capability)&&Number.isSafeInteger(number)&&number>=0?number:null;
}
export function maskFederationEmail(value){const s=String(value??'');const at=s.lastIndexOf('@');return at>0?s.slice(0,1)+'•••'+s.slice(at):'•••';}
export function federationPage(rows,page=1,size=30){
  const perPage=Math.min(100,Math.max(1,Math.floor(Number(size)||30))),pages=Math.max(1,Math.ceil(rows.length/perPage)),index=Math.min(pages,Math.max(1,Math.floor(Number(page)||1)));
  return {page:index,pages,items:rows.slice((index-1)*perPage,index*perPage)};
}

// A next step is a recommendation, not an authorization or an invented SLA.
export function federationLicenseNext(row,today){
 const status=String(row?.status||''),due=federationLicenseDue(row,today);
 if(status==='draft'||status==='pending')return {step:'prepare',responsible:'club',deadline:null,action:null};
 if(status==='submitted'||status==='under_review')return {step:'review',responsible:'federation',deadline:null,action:'review'};
 if(status==='needs_information')return {step:'documents',responsible:'club',deadline:null,action:'docs'};
 if(status==='expired'||due==='past'||due==='soon')return {step:'renew',responsible:'federation',deadline:day(row?.expires_at)===null?null:row.expires_at,action:'renew'};
 if(status==='active')return {step:'monitor',responsible:'federation',deadline:day(row?.expires_at)===null?null:row.expires_at,action:null};
 return {step:'closed',responsible:'federation',deadline:null,action:null};
}
