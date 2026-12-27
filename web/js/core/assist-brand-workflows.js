// Typed local Assist catalogue. No LLM-generated operation/RPC, no implicit
// publication, message, purchase, transfer or payment. Backend is authoritative.
import {accountContextKey} from './account-context.js';
import {brandWorkspaceProjection,brandAccess,brandCampaignPayload,brandCampaignAcknowledged,brandCampaignPersisted} from './brand-workspace.js';

const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const isId=x=>typeof x==='string'&&UUID.test(x);
const text=(v,max=140)=>{if(typeof v!=='string'||v.trim().length>max)throw Error('KX_ASSIST_FIELD_INVALID');return v.trim();};
const fail=()=>{throw Error('KX_ASSIST_SCOPE_OR_PERMISSION');};
const rowList=v=>{if(!Array.isArray(v))throw Error('KX_ASSIST_RESPONSE_INVALID');return v;};
const count=v=>Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):null;
const campaignTypes=['ambassadors','fighters','clubs','events','launch','content','other'];
const roleList=Object.freeze(['owner','admin','editor','gestor','manager']);
const brandContext=Object.freeze(['marca']);
const buyerContext=Object.freeze(['personal','espectador','buyer']);
const buyerRoles=Object.freeze(['account','espectador']);
const fs=(key,type='text',required=false,other={})=>Object.freeze({key,type,required,labelKey:'brandAssist.field.'+key,...other});
const frozenFields=items=>Object.freeze(items);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const safeObject=o=>o&&typeof o==='object'&&!Array.isArray(o)&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const uiDrafts=new WeakMap();

// Context must be obtained by the dispatcher from the actual live session and
// workspace (never supplied by the language model). Personal buyer scope uses
// the account-based repositories; no role or profile is impersonated.
export function brandWorkflowScope(session,workspace,tenantRef,contexts){
 if(!isId(session?.id)||session.support_mode||session.platform_legal_required||session.birth_date_required||['platform-admin','owner-support'].includes(session.scope)||session.club_id)return null;
 const profile=workspace?.profileId;
 if(profile){
   if(!isId(profile)||tenantRef!==`profile:${profile}`||!contexts.includes(workspace.type))return null;
   if(workspace.type==='marca')return {kind:'marca',id:profile,actor:session.id,account:accountContextKey(session),key:tenantRef,label:workspace.name||'Mi Marca'};
   if(!['espectador','personal','buyer'].includes(workspace.type))return null;
 }else if(!contexts.some(x=>buyerContext.includes(x))||tenantRef&&tenantRef!==`account:${session.id}`)return null;
 return {kind:'buyer',id:session.id,actor:session.id,account:accountContextKey(session),key:tenantRef||'',label:'KOMBAX'};
}
const same=(a,b)=>a&&b&&a.kind===b.kind&&a.id===b.id&&a.actor===b.actor&&a.account===b.account&&a.key===b.key;
const ensure=(ctx)=>{if(typeof ctx.assertCurrent!=='function'||ctx.assertCurrent()!==true)fail();};
const scopeFor=(spec,ctx)=>{ensure(ctx);const s=brandWorkflowScope(ctx.session,ctx.workspace,ctx.tenantRef,spec.contexts);if(!s)fail();return s;};
async function readAccess(ctx,scope,needEdit=false){
 const r=ctx.repos?.kombaxProfiles,b=ctx.backend;
 if(!r?.operationsAccess||!b?.globalReadRpc)fail();
 const [ops,edit,admin]=await Promise.all([r.operationsAccess(scope.id),b.globalReadRpc('app_kombax_puede_gestionar_perfil_v070',{p_perfil_directo_id:scope.id,p_scope:'edit'}),b.globalReadRpc('app_kombax_puede_gestionar_perfil_v070',{p_perfil_directo_id:scope.id,p_scope:'admin'})]);
 ensure(ctx);const access=brandAccess(scope.id,ops,edit,admin);
 if(String(ops?.profile_id)!==scope.id||ops?.type!=='marca'||(needEdit&&!access.edit))fail();return access;
}
async function provider(ctx,scope,{commerce=false}={}){
 const row=await ctx.backend.globalReadRpc('app_kx_brand_showcase_provider_v1',{p_profile_id:scope.id});ensure(ctx);
 if(!isId(row?.id)||row.perfil_directo_id!==scope.id||row.sujeto_tipo!=='marca'||row.estado!=='publicada'||row.verificada!==true||(commerce&&row.can_manage_commerce!==true))fail();
 return row;
}
async function workspaceRead(ctx,scope){
 const v=brandWorkspaceProjection(scope.id,await ctx.repos.brandBusiness.workspace(scope.id));ensure(ctx);return v;
}
async function exactPublicProduct(ctx,id){
 if(!isId(id))throw Error('KX_ASSIST_FIELD_INVALID');
 const rows=await ctx.backend.publicRpc('app_kx_public_showcase_browse_v3',{p_id:id,p_query:'',p_categoria:null,p_cursor:null,p_cursor_id:null,p_limit:1});ensure(ctx);
 if(!Array.isArray(rows)||rows.length!==1||rows[0].id!==id||rows[0].demo===true||rows[0].can_continue!==true)fail();
 const item=await ctx.repos.kombaxShowcase.exactDetail(id);ensure(ctx);
 if(item?.id!==id||item.demo===true||/(?:\bDEMO\b|\[QA(?:\s+TEST)?\])/i.test([item.nombre,item.slug,item.marca_nombre].join(' ')))fail();
 return {id,name:text(item.nombre||'',180),seller:text(item.marca_nombre||'',180),saved:item.guardado===true,mode:rows[0].commercial_mode};
}
const safeData=(fields,spec)=>{
 if(!safeObject(fields))throw Error('KX_ASSIST_FIELD_INVALID');
 if(Object.keys(fields).some(k=>!spec.fields.some(f=>f.key===k)))throw Error('KX_ASSIST_FIELD_INVALID');
 const result={};
 for(const f of spec.fields){
  if(!own(fields,f.key)||fields[f.key]===undefined||fields[f.key]===null||fields[f.key]===''){if(f.required)throw Error('KX_ASSIST_FIELD_REQUIRED');continue;}
  const v=fields[f.key];
  if(f.type==='uuid'){if(!isId(v))throw Error('KX_ASSIST_FIELD_INVALID');result[f.key]=v;}
  else if(f.type==='select'){if(typeof v!=='string'||!f.options.includes(v))throw Error('KX_ASSIST_FIELD_INVALID');result[f.key]=v;}
  else if(f.type==='number'){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<f.min||v>f.max)throw Error('KX_ASSIST_FIELD_INVALID');result[f.key]=v;}
  else{result[f.key]=text(v,f.max||140);if(f.required&&!result[f.key])throw Error('KX_ASSIST_FIELD_REQUIRED');}
 }
 return Object.freeze(result);
};
const summary=(spec,scope,preview,normalized={},actionId=spec.id)=>Object.freeze({summary:spec.labelKey,scopeLabel:scope.label,preview:Object.freeze(preview),normalized:Object.freeze(normalized),actionId,route:spec.route,mode:spec.mode});
const basic=(id,labelKey,contexts,roles,route,mode,fields=[],extra={})=>({id,labelKey:'brandAssist.action.'+labelKey,contexts,roles,route,mode,fields:frozenFields(fields),...extra});
const brand=(id,label,route,mode,fields=[],extra={})=>basic(id,label,brandContext,roleList,route,mode,fields,extra);
const buyer=(id,label,route,mode,fields=[],extra={})=>basic(id,label,buyerContext,buyerRoles,route,mode,fields,extra);
const specs=[
 brand('brand.campaign.draft','campaignDraft','brand_campaigns','draft',[fs('title','text',true,{max:140}),fs('campaign_type','select',true,{options:Object.freeze(campaignTypes)}),fs('description','textarea',false,{max:2000}),fs('territory','text',false,{max:140})],{mutation:true}),
 brand('brand.campaigns.list','campaigns','brand_campaigns','draft'),
 brand('brand.collaboration.prepare','collaboration','brand_collaborations','form',[fs('message','textarea',false,{max:1000})]),
 brand('brand.sponsorship.prepare','sponsorship','brand_sponsorships','form',[fs('message','textarea',false,{max:1000})]),
 brand('brand.discovery.open','discovery','brand_discovery','form'),
 brand('brand.team.open','team','brand_team','form'),
 brand('brand.settings.open','settings','brand_business','form'),
 brand('brand.analytics.summary','analytics','brand_analytics','draft'),
 brand('brand.report.open','report','brand_analytics','form'),
 brand('brand.finance.open','finance','organization_finance','form'),
 brand('brand.catalog.list','catalog','brand_catalog','draft'),
 brand('brand.catalog.product','productDraft','brand_catalog','form',[fs('title','text',false,{max:140}),fs('description','textarea',false,{max:2000})]),
 brand('brand.catalog.media','media','brand_catalog','form'),
 brand('brand.catalog.import','import','migration_guide','form'),
 brand('brand.catalog.stock','stock','brand_catalog','form'),
 brand('brand.catalog.reviews','reviews','seller_center','form'),
 brand('brand.orders.summary','orders','brand_orders','draft'),
 brand('brand.orders.manage','orderManage','brand_orders','form'),
 brand('brand.showcase.inquiries','sellerInquiries','seller_center','form'),
 brand('brand.showcase.finance','sellerFinance','seller_center','form'),
 brand('brand.showcase.report','sellerReport','seller_center','form'),
 brand('brand.seller.activation','sellerActivation','seller_center','form'),
 brand('brand.archive.open','archive','profile_archive','form'),
 brand('brand.events.open','events','organizer_events','form'),
 buyer('buyer.showcase.explore','explore','showcase','form'),
 buyer('buyer.showcase.save','save','showcase','draft',[fs('productId','uuid',true),fs('state','select',true,{options:Object.freeze(['save','remove'])})],{mutation:true}),
 buyer('buyer.showcase.saved','saved','showcase','draft'),
 buyer('buyer.showcase.inquiry','inquiry','showcase','form',[fs('productId','uuid',true),fs('message','textarea',false,{max:1000})]),
 buyer('buyer.showcase.basket','basket','showcase','form'),
 buyer('buyer.showcase.buy','buy','showcase','form',[fs('productId','uuid',true)]),
 buyer('buyer.orders.summary','buyerOrders','showcase','draft'),
 buyer('buyer.orders.inquiries','buyerInquiries','showcase','draft'),
 buyer('buyer.events.tickets','tickets','events','draft'),
 buyer('buyer.events.explore','eventExplore','events','form')
];
const byId=new Map(specs.map(s=>[s.id,s]));
const statusRows=(rows,names)=>rowList(rows).slice(0,200).map(r=>Object.freeze(Object.fromEntries(names.map(k=>[k,k==='quantity'?count(r[k]):typeof r[k]==='string'?r[k].slice(0,180):null]))));
async function build(spec,context){
 const scope=scopeFor(spec,context),v=safeData(context.fields||{},spec),{repos}=context;
 let preview={kind:'handoff',route:spec.route,fields:v},normalized=v;
 if(scope.kind==='marca'){
  // All private reads and even handoffs start with real scope permission.
  await readAccess(context,scope,spec.mutation===true);
  if(spec.id==='brand.campaign.draft'){
   const payload=brandCampaignPayload(scope.id,null,{...v,visibility:'private',status:'draft'});
   normalized=payload;preview={kind:'privateDraft',title:payload.title,type:payload.campaign_type,description:payload.description,territory:payload.territory,visibility:'private',status:'draft'};
  }else if(spec.id==='brand.campaigns.list'||spec.id==='brand.analytics.summary'){
   const w=await workspaceRead(context,scope);preview=spec.id==='brand.campaigns.list'?{kind:'read',count:w.campaigns.length,rows:statusRows(w.campaigns,['title','status','visibility','campaign_type'])}:{kind:'read',metrics:w.analytics};normalized={};
  }else if(spec.id==='brand.catalog.list'){
   const p=await provider(context,scope),rows=rowList(await repos.kombaxShowcase.myItems(p.id,60));ensure(context);
   if(rows.some(r=>r.marca_id!==p.id))fail();preview={kind:'read',count:rows.length,rows:statusRows(rows,['nombre','estado','product_type']),capacity:p.catalog_unlimited===true?'unlimited':count(p.limite_visible)};normalized={};
  }else if(spec.id==='brand.orders.summary'){
   const p=await provider(context,scope,{commerce:true}),rows=rowList(await repos.payments.sellerOrders(p.id,100));ensure(context);
   if(rows.some(r=>r.seller_provider_id!==p.id))fail();preview={kind:'read',count:rows.length,rows:statusRows(rows,['order_number','status','created_at'])};normalized={};
  }
 }else{
  if(['buyer.showcase.save','buyer.showcase.inquiry','buyer.showcase.buy'].includes(spec.id)){
   const item=await exactPublicProduct(context,v.productId);
   if(spec.id==='buyer.showcase.buy'&&item.mode!=='sale')fail();
   if(spec.id==='buyer.showcase.save'){normalized={productId:item.id,state:v.state,saved:item.saved};preview={kind:'favorite',product:item.name,seller:item.seller,state:v.state,already:item.saved};}
   else preview={kind:'handoff',route:spec.route,fields:v,product:item.name,seller:item.seller,commercialMode:item.mode};
  }else if(spec.id==='buyer.showcase.saved'){
   const rows=rowList(await repos.kombaxShowcase.saved(100));ensure(context);preview={kind:'read',count:rows.length,rows:statusRows(rows,['nombre','marca_nombre'])};normalized={};
  }else if(spec.id==='buyer.orders.summary'){
   const rows=rowList(await repos.payments.myOrders(100));ensure(context);preview={kind:'read',count:rows.length,rows:statusRows(rows,['order_number','seller','status','created_at'])};normalized={};
  }else if(spec.id==='buyer.orders.inquiries'){
   const rows=rowList(await repos.kombaxShowcase.myInquiries(100));ensure(context);preview={kind:'read',count:rows.length,rows:statusRows(rows,['producto_nombre','marca_nombre','estado','actualizada_en'])};normalized={};
  }else if(spec.id==='buyer.events.tickets'){
   const rows=rowList(await repos.kombaxEvents.myTickets(100));ensure(context);
   preview={kind:'read',count:rows.length,rows:rows.slice(0,100).map(row=>Object.freeze({event_name:typeof row.event_name==='string'?row.event_name.slice(0,180):null,status:row.test_mode===true?'demo':row.status==='paid'&&row.payment_verified!==true?'unverified':String(row.status||'').slice(0,60),quantity:count(row.quantity)}))};normalized={};
  }
 }
 ensure(context);
 const draft=summary(spec,scope,preview,normalized);
 if(spec.mutation===true)uiDrafts.set(draft,{scope,actionId:spec.id,normalized:structuredClone(normalized),expiresAt:Date.now()+5*60*1000});
 return draft;
}
export const brandWorkflows=Object.freeze(specs.map(spec=>Object.freeze({...spec,prepare:context=>build(spec,context)})));

// Use only in an explicit user-confirmation button handler. A copied, JSON,
// old, tampered, cancelled or second-click draft is not executable. Dispatcher
// must invalidate on account/workspace change (including A→B→A).
export function cancelBrandWorkflow(draft){uiDrafts.delete(draft);}
export async function executeBrandWorkflow(draft,context){
 const op=uiDrafts.get(draft);if(!op||context?.confirmed!==true||Date.now()>op.expiresAt){uiDrafts.delete(draft);fail();}
 uiDrafts.delete(draft);const spec=byId.get(op.actionId),scope=scopeFor(spec,context);if(!same(scope,op.scope))fail();
 const {repos}=context;
 if(op.actionId==='brand.campaign.draft'){
  await readAccess(context,scope,true);const payload=structuredClone(op.normalized);ensure(context);
  const saved=await repos.brandBusiness.mutate('campaign.save',payload);ensure(context);
  const id=brandCampaignAcknowledged(saved,payload);if(!isId(id))throw Error('campaignSaveUnconfirmed');
  const row=brandCampaignPersisted(await workspaceRead(context,scope),id,payload);ensure(context);
  return Object.freeze({ok:true,id:row.id,status:'draft',title:row.title});
 }
 if(op.actionId==='buyer.showcase.save'){
  const p=await exactPublicProduct(context,op.normalized.productId);if(p.saved!==op.normalized.saved)throw Error('KX_ASSIST_STALE_PREVIEW');
  const desired=op.normalized.state==='save';if(desired!==p.saved){ensure(context);await repos.kombaxShowcase.toggleSaved(p.id,desired);ensure(context);}
  const after=await exactPublicProduct(context,p.id);if(after.saved!==desired)throw Error('KX_ASSIST_SAVE_UNCONFIRMED');
  return Object.freeze({ok:true,id:p.id,saved:desired});
 }
 fail();
}
