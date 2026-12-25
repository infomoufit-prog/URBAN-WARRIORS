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
 return {edit:matched&&edit===true,admin:matched&&admin===true,active:matched&&ops.active_service===true};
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

const campaignTypes=['ambassadors','fighters','clubs','events','launch','content','other'];
const campaignStates=['draft','active','paused','closed'];
const campaignVisibility=['private','open'];
const compensationTypes=['product','fee','mixed','other'];
const campaignError=code=>Object.assign(new Error(code),{code});
const trimmed=value=>String(value??'').trim();
const csvFields=value=>trimmed(value).split(',').map(s=>s.trim()).filter(Boolean);
function dateField(value){
 if(!trimmed(value))return null;
 const date=new Date(value);if(!Number.isFinite(date.getTime()))throw campaignError('campaignInvalidDate');
 return date.toISOString();
}
export function brandCampaignPayload(profileId,campaignId,values={}){
 if(!profileId)throw campaignError('campaignAccessDenied');
 const title=trimmed(values.title),campaign_type=trimmed(values.campaign_type)||'ambassadors',visibility=trimmed(values.visibility)||'private',status=trimmed(values.status)||'draft',compensation_type=trimmed(values.compensation_type)||null;
 if(!title)throw campaignError('campaignNameRequired');
 if(title.length>140)throw campaignError('campaignNameTooLong');
 if(!campaignTypes.includes(campaign_type)||!campaignStates.includes(status)||!campaignVisibility.includes(visibility)||(compensation_type&&!compensationTypes.includes(compensation_type)))throw campaignError('campaignInvalidSelection');
 const description=trimmed(values.description),compensation_summary=trimmed(values.compensation_summary),conditions_summary=trimmed(values.conditions_summary);
 if(description.length>2000)throw campaignError('campaignDescriptionTooLong');if(compensation_summary.length>1200)throw campaignError('campaignCompensationTooLong');if(conditions_summary.length>1600)throw campaignError('campaignConditionsTooLong');
 const starts_at=dateField(values.starts_at),ends_at=dateField(values.ends_at);
 if(starts_at&&ends_at&&Date.parse(ends_at)<Date.parse(starts_at))throw campaignError('campaignDateOrder');
 return {brand_profile_id:profileId,campaign_id:campaignId||null,title,campaign_type,visibility,status,territory:trimmed(values.territory),disciplines:csvFields(values.disciplines),audience_types:csvFields(values.audience_types),compensation_type,starts_at,ends_at,description,compensation_summary,conditions_summary};
}
export function brandCampaignAcknowledged(saved,payload){
 const id=typeof saved?.campaign_id==='string'&&saved.campaign_id.trim();
 if(saved?.ok!==true||!id||(payload.campaign_id&&payload.campaign_id!==id))throw campaignError('campaignSaveUnconfirmed');
 return id;
}
export function brandCampaignPersisted(workspace,id,payload){
 const row=workspace?.campaigns?.find(item=>String(item.id)===String(id)&&String(item.brand_profile_id)===String(payload.brand_profile_id));
 if(!row||row.title!==payload.title||row.status!==payload.status||row.visibility!==payload.visibility||row.campaign_type!==payload.campaign_type)throw campaignError('campaignSaveUnconfirmed');
 return row;
}
export function brandCampaignErrorKey(error){
 const code=String(error?.code||'');if(/^campaign(?:NameRequired|NameTooLong|InvalidSelection|InvalidDate|DateOrder|DescriptionTooLong|CompensationTooLong|ConditionsTooLong|AccessDenied|ActivationRequired|NotFound|SaveUnconfirmed|InvalidField|SaveFailed)$/.test(code))return code;
 const message=String(error?.message||error||'');
 if(/KOMBAX_CAMPAIGN_TITLE_REQUIRED/.test(message))return 'campaignNameRequired';
 if(/PROFILE_OPERATIONS_UNAVAILABLE|VERIFIED_ACTIVE_SERVICE_REQUIRED/.test(message))return 'campaignActivationRequired';
 if(/KOMBAX_CAMPAIGN_NOT_FOUND/.test(message))return 'campaignNotFound';
 if(/KOMBAX_BRAND_MANAGE_REQUIRED|PRIVATE_OPERATIONS_REQUIRED|AUTH_REQUIRED|KX_CONTEXT_CHANGED|permission denied|KX_BRAND_CONTEXT_MISMATCH/.test(message)||code==='42501')return 'campaignAccessDenied';
 if(code==='23514'||code==='22007'||code==='23502')return 'campaignInvalidField';
 return 'campaignSaveUnconfirmed';
}
