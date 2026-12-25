/** Scope-safe projection of the existing Brand Business RPC; no new authority. */
export const brandSections=Object.freeze(['overview','campaigns','discovery','proposals','sponsorships','team','analytics']);
export function brandFocus(value){
 const key=String(value||'').replace(/^brand_/,'');
 return ({business:'overview',collaborations:'proposals'})[key]||(brandSections.includes(key)?key:'overview');
}
const metricKeys=['campaigns_total','campaigns_active','campaigns_open','proposals_total','proposals_pending','proposals_accepted','proposals_completed'];
export const brandCount=value=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:typeof value==='string'&&/^\d+$/.test(value)&&Number.isSafeInteger(Number(value))?Number(value):null;
export function brandWorkspaceProjection(profileId,data){
 if(!profileId||String(data?.profile?.id)!==String(profileId))throw Error('KX_BRAND_CONTEXT_MISMATCH');
 const rows=(key)=>{const a=data[key];if(!Array.isArray(a)||a.some(r=>!r?.id||String(r.brand_profile_id)!==String(profileId)))throw Error('KX_BRAND_CONTEXT_MISMATCH');return a;};
 return {...data,campaigns:rows('campaigns'),proposals:rows('proposals'),analytics:Object.fromEntries(metricKeys.map(k=>[k,brandCount(data.analytics?.[k])]))};
}
export function brandAccess(profileId,ops,edit,admin){
 const matched=String(ops?.profile_id||'')===String(profileId)&&ops?.type==='marca';
 return {edit:edit===true,admin:admin===true,active:matched&&ops.active_service===true};
}
const normalize=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function brandFilter(rows,{query='',status='',type=''}={},kind='campaigns'){
 const q=normalize(query);
 const fields=kind==='campaigns'?['title','campaign_type','territory','description']:['message','terms_summary','campaign_title','target_type','source'];
 return rows.filter(r=>(!status||r.status===status)&&(!type||(kind==='campaigns'?r.campaign_type:r.target_type)===type)&&(!q||fields.some(k=>normalize(r[k]).includes(q))));
}
// An outgoing invitation cannot be accepted by the sending brand. Inbound campaign
// applications are accepted by the brand, and completed only after acceptance.
export function brandProposalActions(row){
 if(['declined','withdrawn','completed'].includes(row.status))return [];
 if(row.status==='accepted')return ['completed'];
 const actions=['in_review','declined'];
 if(row.source==='open_campaign_application')actions.splice(1,0,'accepted');
 return actions;
}
export function brandDistribution(rows,key,allowed){
 const present=new Map();
 for(const r of rows){const v=allowed.includes(r[key])?r[key]:'unknown';present.set(v,(present.get(v)||0)+1);}
 return [...present].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
}
