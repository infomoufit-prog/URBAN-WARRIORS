import assert from 'node:assert/strict';
import {brandWorkflows,brandWorkflowScope,executeBrandWorkflow,cancelBrandWorkflow} from '../web/js/core/assist-brand-workflows.js';
import {brandAssistCopy} from '../web/js/i18n/assist-brand-workflows-copy.js';
const id=n=>`d3c4bcdc-abcd-4567-8012-${String(n).padStart(12,'0')}`;
const [actor,brand,other,provider,product,campaign]=[1,2,3,4,5,6].map(id);
let valid=true,edit=true,access=true,saved=false,catalogScope=provider,orderScope=provider,publicOK=true,demo=false,sale='sale',mutationCalls=[],buyerWrite=[],campaignRows=[],paymentsRead=0,provide=true;
const baseSession={id:actor,scope:'kombax'};
const workspace={profileId:brand,type:'marca',verified:true,name:'Marca de prueba'};
const repos={
 kombaxProfiles:{operationsAccess:async()=>({profile_id:access?brand:other,type:'marca',active_service:true})},
 brandBusiness:{workspace:async()=>({profile:{id:brand},campaigns:campaignRows,proposals:[],analytics:{campaigns_total:campaignRows.length}}),mutate:async(op,payload)=>{mutationCalls.push([op,payload]);campaignRows.push({...payload,id:campaign});return {ok:true,campaign_id:campaign};}},
 kombaxShowcase:{myItems:async()=>[{id:product,marca_id:catalogScope,nombre:'Guante',estado:'borrador',private:'SECRET'}],exactDetail:async()=>({id:product,nombre:'Guantes',marca_nombre:'Proveedor',guardado:saved}),toggleSaved:async(id,desired)=>{buyerWrite.push([id,desired]);saved=desired;},saved:async()=>[{id:product,nombre:'Guante',marca_nombre:'Proveedor',private:'SECRET'}],myInquiries:async()=>[{producto_nombre:'Guante',marca_nombre:'Proveedor',estado:'abierta',mensaje:'SECRET'}],inquiryRequest:()=>assert.fail('never send')},
 payments:{sellerOrders:async()=>{paymentsRead++;return [{seller_provider_id:orderScope,order_number:'P-1',status:'shipped',buyer_email:'SECRET',shipping_address:'SECRET',amount_total:23}];},myOrders:async()=>[{order_number:'P-1',seller:'Proveedor',status:'paid',secret:'SECRET'}]},
 kombaxEvents:{myTickets:async()=>[{event_name:'Velada',status:'paid',payment_verified:false,quantity:1,qr:'SECRET',tickets:[{token:'SECRET'}]},{event_name:'Otra',status:'paid',test_mode:true,quantity:2}]}
};
const backend={globalReadRpc:async(name,args)=>{
 if(name==='app_kombax_puede_gestionar_perfil_v070'){assert.equal(args.p_perfil_directo_id,brand);return args.p_scope==='edit'?edit:false;}
 if(name==='app_kx_brand_showcase_provider_v1')return provide?{id:provider,perfil_directo_id:brand,sujeto_tipo:'marca',estado:'publicada',verificada:true,can_manage_commerce:true,limite_visible:30}:null;
 assert.fail(name);
},publicRpc:async(name,args)=>{assert.equal(name,'app_kx_public_showcase_browse_v3');return publicOK?[{id:args.p_id,can_continue:!demo,demo,commercial_mode:sale}]:[];}};
const ctx=(extra={})=>({session:baseSession,workspace,tenantRef:'profile:'+brand,fields:{},repos,backend,assertCurrent:()=>valid,...extra});
const buyCtx=(extra={})=>ctx({workspace:null,tenantRef:undefined,...extra});
const workflow=id=>{const x=brandWorkflows.find(w=>w.id===id);assert.ok(x,id);return x;};
let n=0;
const check=(v,m)=>{assert.ok(v,m);n++;};
const rejects=async(p,m)=>{await assert.rejects(p,m);n++;};
const prepare=(id,context)=>workflow(id).prepare(context);
check(brandWorkflows.length===34,'catalogue coverage');
for(const w of brandWorkflows){for(const locale of ['es','fr','en','it','pt','de','th','fil']){check(brandAssistCopy(w.labelKey,locale),w.labelKey);for(const field of w.fields)check(brandAssistCopy(field.labelKey,locale),field.labelKey);}}
for(const session of [{...baseSession,support_mode:true},{...baseSession,birth_date_required:true},{...baseSession,platform_legal_required:true},{...baseSession,scope:'platform-admin'},{...baseSession,club_id:id(15)},{id:'invalid'},null]){
 check(!brandWorkflowScope(session,workspace,'profile:'+brand,['marca']),'deny context');
 await rejects(prepare('brand.campaigns.list',ctx({session})),/SCOPE/);
}
await rejects(prepare('brand.campaigns.list',ctx({tenantRef:'profile:'+other})),/SCOPE/);
await rejects(prepare('brand.campaigns.list',ctx({workspace:{...workspace,type:'club'}})),/SCOPE/);
await rejects(prepare('brand.campaigns.list',buyCtx()),/SCOPE/);
await rejects(prepare('buyer.events.tickets',ctx()),/SCOPE/);
access=false;await rejects(prepare('brand.campaigns.list',ctx()),/SCOPE/);access=true;
edit=false;await rejects(prepare('brand.campaign.draft',ctx({fields:{title:'Campaña',campaign_type:'launch'}})),/SCOPE/);edit=true;
const campaignFields={title:'Campaña de marketing',campaign_type:'launch',description:'Preparación',territory:'Girona'};
const draft=await prepare('brand.campaign.draft',ctx({fields:campaignFields}));check(mutationCalls.length===0,'preview only');
check(draft.preview.visibility==='private'&&draft.preview.status==='draft','draft locked');
await rejects(executeBrandWorkflow({...draft},ctx({confirmed:true})),/SCOPE/);
const unconfirmed=await prepare('brand.campaign.draft',ctx({fields:campaignFields}));await rejects(executeBrandWorkflow(unconfirmed,ctx()),/SCOPE/);
const cancelled=await prepare('brand.campaign.draft',ctx({fields:campaignFields}));cancelBrandWorkflow(cancelled);await rejects(executeBrandWorkflow(cancelled,ctx({confirmed:true})),/SCOPE/);
await rejects(prepare('brand.campaign.draft',ctx({fields:{...campaignFields,status:'active'}})),/FIELD_INVALID/);
await rejects(prepare('brand.campaign.draft',ctx({fields:{...campaignFields,brand_profile_id:other}})),/FIELD_INVALID/);
const switched=await prepare('brand.campaign.draft',ctx({fields:campaignFields}));valid=false;await rejects(executeBrandWorkflow(switched,ctx({confirmed:true})),/SCOPE/);valid=true;
const result=await executeBrandWorkflow(draft,ctx({confirmed:true}));check(result.ok&&result.status==='draft'&&mutationCalls.length===1,'confirmed exact draft writes once');
await rejects(executeBrandWorkflow(draft,ctx({confirmed:true})),/SCOPE/);
check(mutationCalls[0][1].brand_profile_id===brand&&mutationCalls[0][1].status==='draft'&&mutationCalls[0][1].visibility==='private','server exact draft');
const stale=await prepare('brand.campaign.draft',ctx({fields:campaignFields}));edit=false;await rejects(executeBrandWorkflow(stale,ctx({confirmed:true})),/SCOPE/);edit=true;
check((await prepare('brand.campaigns.list',ctx())).preview.rows[0].title===campaignFields.title,'verified draft list');
check((await prepare('brand.analytics.summary',ctx())).preview.metrics.campaigns_total===1,'real stats');
check(!JSON.stringify(await prepare('brand.catalog.list',ctx())).includes('SECRET'),'catalog minimized');
catalogScope=other;await rejects(prepare('brand.catalog.list',ctx()),/SCOPE/);catalogScope=provider;
provide=false;await rejects(prepare('brand.orders.summary',ctx()),/SCOPE/);check(paymentsRead===0,'no order read before provider');provide=true;
check(!JSON.stringify(await prepare('brand.orders.summary',ctx())).includes('SECRET'),'orders minimized');
orderScope=other;await rejects(prepare('brand.orders.summary',ctx()),/SCOPE/);orderScope=provider;
const favoriteFields={state:'save',productId:product};
const f=await prepare('buyer.showcase.save',buyCtx({fields:favoriteFields}));check(buyerWrite.length===0,'favorite preview only');
const done=await executeBrandWorkflow(f,buyCtx({confirmed:true}));check(done.saved&&buyerWrite.length===1,'favorite exact persisted');
await rejects(executeBrandWorkflow(f,buyCtx({confirmed:true})),/SCOPE/);
demo=true;await rejects(prepare('buyer.showcase.inquiry',buyCtx({fields:{productId:product}})),/SCOPE/);demo=false;
publicOK=false;await rejects(prepare('buyer.showcase.save',buyCtx({fields:favoriteFields})),/SCOPE/);publicOK=true;
sale='sale_pending';await rejects(prepare('buyer.showcase.buy',buyCtx({fields:{productId:product}})),/SCOPE/);sale='sale';
const inquiry=await prepare('buyer.showcase.inquiry',buyCtx({fields:{productId:product,message:'¿Tienen talla M?'}}));check(inquiry.mode==='form'&&inquiry.preview.product==='Guantes','query handoff');await rejects(executeBrandWorkflow(inquiry,buyCtx({confirmed:true})),/SCOPE/);
const ticket=await prepare('buyer.events.tickets',buyCtx());check(ticket.preview.rows[0].status==='unverified'&&ticket.preview.rows[1].status==='demo'&&!JSON.stringify(ticket).includes('SECRET'),'tickets no QR, demo and payment status honest');
for(const action of ['buyer.showcase.saved','buyer.orders.summary','buyer.orders.inquiries'])check(!JSON.stringify(await prepare(action,buyCtx())).includes('SECRET'),'buyer data minimized');
for(const action of ['brand.catalog.product','brand.catalog.import','brand.catalog.media','brand.report.open','brand.collaboration.prepare','brand.seller.activation','brand.showcase.finance']){const d=await prepare(action,ctx());check(d.mode==='form','real handoff');await rejects(executeBrandWorkflow(d,ctx({confirmed:true})),/SCOPE/);}
check(mutationCalls.length===1&&buyerWrite.length===1,'no hidden effects');
console.log(`PASS ${n}: 34 typed workflows, 8 locale copies, scoped reads, private draft/favorite only confirmed, context/role/identity/product checks, stale or demo checkout denied, no contact, payment or QR exposure.`);
