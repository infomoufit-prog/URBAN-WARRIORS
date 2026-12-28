import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {releaseReady} from '../core/release-readiness.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {eventOrganizerScope} from '../core/event-creation-model.js';
import {isManagedWorkspaceActive,usageWorkspaceContext} from './personal-navigation.js';
import {esc} from '../core/utils.js';
import {openDetail} from './components.js';
import {sponsorWorkspaceCopy as C} from '../i18n/event-sponsor-workspace-copy.js';

const RPC='app_kx_event_sponsor_workspace_v1',uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses=['draft','submitted','changes_requested','approved','archived'];
const editable=p=>!p||['draft','changes_requested'].includes(p.status);
const dateLocal=v=>{if(!v)return '';const d=new Date(v);return Number.isFinite(d.getTime())?new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16):''};
const iso=v=>{if(!v)return null;const d=new Date(v);if(!Number.isFinite(d.getTime()))throw Error(C('needsDetails'));return d.toISOString()};
export const sponsorWorkspaceEnabled=()=>releaseReady('eventPromotions2027')&&releaseReady('eventSponsorWorkspace2027')&&!state.session?.support_mode&&Boolean(state.session?.id);
export function sponsorProposalPayload(values,existing){
 const p={title:String(values.title||'').trim(),proposal:String(values.proposal||'').trim(),creative:String(values.creative||'').trim(),deliverable:String(values.deliverable||'').trim(),starts_at:iso(values.starts_at),due_at:iso(values.due_at)};
 if(p.title.length<3||p.title.length>160||['proposal','creative','deliverable'].some(k=>p[k].length>3000)||(p.starts_at&&p.due_at&&Date.parse(p.due_at)<Date.parse(p.starts_at)))throw Error(C('needsDetails'));
 if(existing){if(!uuid.test(existing.id)||!Number.isInteger(existing.revision)||existing.revision<1||!editable(existing))throw Error(C('conflict'));p.id=existing.id;p.revision=existing.revision}
 return p;
}
export function sponsorWorkspaceProjection(response,{mode,actor,event=null,entity=null}){
 const row=p=>uuid.test(p?.id)&&p.entity_id===entity&&Number.isInteger(p.revision)&&p.revision>0&&statuses.includes(p.status);
 if(mode==='brand_open'){
  if(response?.brand_id!==actor||response?.event_id!==event||response?.entity_id!==entity||!Array.isArray(response.proposals)||!response.proposals.every(row))throw Error(C('conflict'));
  return response.proposals;
 }
 if((mode==='brand_list'?response?.brand_id!==actor:response?.actor_id!==actor||response?.event_id!==event)||!Array.isArray(response.links))throw Error(C('conflict'));
 if(response.links.some(x=>!uuid.test(x.entity_id)||!uuid.test(x.event_id)||!uuid.test(x.brand_id)||(mode==='brand_list'?x.brand_id!==actor:x.event_id!==event||typeof x.enabled!=='boolean'||!Number.isInteger(x.revision)||!Array.isArray(x.proposals)||x.proposals.some(p=>!uuid.test(p.id)||p.entity_id!==x.entity_id||!Number.isInteger(p.revision)||!['submitted','changes_requested','approved'].includes(p.status)))))throw Error(C('conflict'));
 return response.links;
}
export async function openEventSponsorWorkspace({event=null,brandId=null}={}){
 if(!sponsorWorkspaceEnabled())return;
 const mode=brandId?'brand':'org',organizer=mode==='org'?eventOrganizerScope(state.session,usageWorkspaceContext()):null;
 if(mode==='brand'&&(!uuid.test(brandId)||!isManagedWorkspaceActive(brandId)||usageWorkspaceContext()?.type!=='marca'))return;
 if(mode==='org'&&(!uuid.test(event?.id)||event?.can_manage!==true||!organizer||!uuid.test(organizer.id)))return;
 const actor=mode==='brand'?{type:'perfil_directo',id:brandId}:organizer,context=captureCommerceContext({anchor:null});
 const validScope=()=>context()&&sponsorWorkspaceEnabled()&&(mode==='brand'?isManagedWorkspaceActive(brandId)&&usageWorkspaceContext()?.type==='marca':eventOrganizerScope(state.session,usageWorkspaceContext())?.id===actor.id&&eventOrganizerScope(state.session,usageWorkspaceContext())?.type===actor.type);
 if(!document.getElementById('kx-sponsor-space-css')){const link=document.createElement('link');link.rel='stylesheet';link.id='kx-sponsor-space-css';link.href=new URL('../../css/event-sponsor-workspace.css',import.meta.url).href;document.head.appendChild(link);}
 const modal=openDetail({title:C('title'),subtitle:C(mode==='brand'?'brand':'organizer'),body:'<p role="status">'+esc(C('loading'))+'</p>',width:'890px',closeMode:'back',className:'kx-sponsor-workspace'});
 const host=modal.wrap.querySelector('.detail-modal-body');let closed=false,busy=false,uncertain=false,links=[],selected=null,items=[],editing=null;
 modal.wrap.addEventListener('kx:modal-before-close',()=>{closed=true;},{once:true});bindCommerceViewGuard(validScope,modal);
 const valid=()=>!closed&&validScope()&&modal.wrap.isConnected;
 const call=(action,link=null,payload={})=>{if(!valid())throw Error(C('conflict'));return backend.globalWriteRpc(RPC,{p_action:action,p_actor_type:actor.type,p_actor_id:actor.id,p_event_id:mode==='org'?event.id:link?.event_id||null,p_entity_id:link?.entity_id||null,p_payload:payload},valid);};
 const readCall=(action,link=null)=>{if(!valid())throw Error(C('conflict'));return backend.globalReadRpc(RPC,{p_action:action,p_actor_type:actor.type,p_actor_id:actor.id,p_event_id:mode==='org'?event.id:link?.event_id||null,p_entity_id:link?.entity_id||null,p_payload:{}});};
 const error=(message)=>{const a=host.querySelector('[data-sponsor-error]');if(a){a.textContent=message;a.focus()}};
 const disable=on=>{busy=on;host.querySelectorAll('button,input,textarea').forEach(x=>{x.disabled=on||(uncertain&&!x.matches('[data-sponsor-refresh]'))});};
 const btn=(action,label,id='')=>'<button type="button" class="btn btn-ghost btn-sm" data-sponsor-action="'+action+'" data-id="'+esc(id)+'">'+esc(C(label))+'</button>';
 const value=(key,type='text')=>'<label class="field"><span>'+esc(C(key==='starts_at'?'start':key==='due_at'?'due':key==='title'?'titleField':key))+'</span><input name="'+key+'" type="'+type+'" '+(key==='title'?'maxlength="160" minlength="3" required':'')+' value="'+esc(type==='datetime-local'?dateLocal(editing?.[key]):editing?.[key]||'')+'"></label>';
 const area=key=>'<label class="field"><span>'+esc(C(key))+'</span><textarea rows="3" maxlength="3000" name="'+key+'">'+esc(editing?.[key]||'')+'</textarea></label>';
 const details=p=>'<p class="kx-sponsor-text">'+esc(p.proposal||'')+'</p><dl><dt>'+esc(C('creative'))+'</dt><dd>'+esc(p.creative||'—')+'</dd><dt>'+esc(C('deliverable'))+'</dt><dd>'+esc(p.deliverable||'—')+'</dd><dt>'+esc(C('start'))+'</dt><dd>'+esc(p.starts_at?new Date(p.starts_at).toLocaleString():'—')+'</dd><dt>'+esc(C('due'))+'</dt><dd>'+esc(p.due_at?new Date(p.due_at).toLocaleString():'—')+'</dd></dl>'+(p.review_note?'<p>'+esc(C('reviewNote'))+': '+esc(p.review_note)+'</p>':'');
 const row=(p,org=false)=>'<article class="card kx-sponsor-proposal"><header><strong>'+esc(p.title)+'</strong><span class="badge">'+esc(C(p.status))+'</span></header>'+details(p)+'<div class="row-actions">'+(org&&p.status==='submitted'?'<label class="field"><span>'+esc(C('reviewNote'))+'</span><textarea data-review-note="'+esc(p.id)+'" maxlength="1000" rows="2"></textarea></label>'+btn('approve','approve',p.id)+btn('changes','changes',p.id):!org&&editable(p)?btn('edit','draft',p.id)+btn('submit','submit',p.id)+btn('archive','archive',p.id):'')+'</div></article>';
 function render(){
  if(!valid())return;
  host.innerHTML='<section class="card kx-sponsor-intro"><p>'+esc(C('private'))+'</p><p class="muted">'+esc(C('noMetrics'))+'</p><button class="btn btn-ghost" type="button" data-sponsor-refresh>'+esc(C('refresh'))+'</button><p role="alert" tabindex="-1" data-sponsor-error></p></section>'+
   (mode==='org'?links.map(x=>'<section class="card kx-sponsor-link"><header><div><h3>'+esc(x.brand_name)+'</h3><span class="badge">'+esc(C(x.enabled?'enabled':'disabled'))+'</span></div>'+btn(x.enabled?'revoke':'grant',x.enabled?'disable':'enable',x.entity_id)+'</header>'+x.proposals.map(p=>row(p,true)).join('')+'</section>').join(''):
    '<section class="kx-sponsor-links">'+links.map(x=>'<article class="card"><strong>'+esc(x.event_name)+'</strong>'+btn('open','choose',x.entity_id)+'</article>').join('')+'</section>'+
    (selected?'<section class="card"><h3>'+esc(selected.event_name)+'</h3><p>'+esc(C('noMedia'))+'</p><form data-sponsor-form><div class="form-grid">'+value('title')+area('proposal')+area('creative')+area('deliverable')+value('starts_at','datetime-local')+value('due_at','datetime-local')+'</div><div class="row-actions"><button class="btn btn-primary" type="submit">'+esc(C('save'))+'</button>'+btn('new','new')+'</div></form></section>'+items.map(p=>row(p)).join(''):'')
   )+(!links.length?'<p>'+esc(C('empty'))+'</p>':'');
  host.querySelector('[data-sponsor-refresh]').onclick=()=>void refresh();
  host.querySelectorAll('[data-sponsor-action]').forEach(b=>b.onclick=()=>void action(b));
  const form=host.querySelector('[data-sponsor-form]');if(form)form.onsubmit=e=>{e.preventDefault();if(busy||uncertain||!valid())return;try{void write('brand_save',selected,sponsorProposalPayload(Object.fromEntries(new FormData(form)),editing));}catch(e){error(e.message)}};
  disable(false);
 }
 async function refresh(){
  if(!valid()||busy)return;disable(true);
  try{
   const next=await readCall(mode==='org'?'org_list':'brand_list');if(!valid())return;
   links=sponsorWorkspaceProjection(next,{mode:mode==='org'?'org_list':'brand_list',actor:actor.id,event:event?.id});
   if(mode==='brand'&&selected){selected=links.find(x=>x.entity_id===selected.entity_id)||null;items=selected?sponsorWorkspaceProjection(await readCall('brand_open',selected),{mode:'brand_open',actor:actor.id,event:selected.event_id,entity:selected.entity_id}):[];}
   if(valid()){editing=null;uncertain=false;render();}
  }catch{if(valid()){links=[];items=[];selected=null;editing=null;uncertain=true;render();error(C('unavailable'));}}finally{if(valid())disable(false)}
 }
 async function write(op,link,payload){
  if(!valid()||busy||uncertain||!link)return;disable(true);
  try{const response=await call(op,link,payload);if(!valid())return;
   if(response?.entity_id!==link.entity_id||!Number.isInteger(response.revision)||response.revision<1||(payload.id&&response.id!==payload.id)||(payload.revision!==undefined&&response.revision!==payload.revision+1))throw Error(C('conflict'));
   if(op==='org_grant'||op==='org_revoke'){if(response.enabled!==(op==='org_grant')||response.event_id!==event.id||response.brand_id!==link.brand_id)throw Error(C('conflict'));}
   else if(!uuid.test(response.id)||response.status!==({brand_save:'draft',brand_submit:'submitted',brand_archive:'archived',org_review:payload.status}[op]))throw Error(C('conflict'));
   disable(false);await refresh();
   if(valid()&&!uncertain){
    const readLink=links.find(x=>x.entity_id===link.entity_id);
    const readProposal=(mode==='org'?readLink?.proposals:items)?.find(x=>x.id===response.id);
    const matches=op==='org_grant'||op==='org_revoke'?readLink?.revision===response.revision&&readLink?.enabled===response.enabled:op==='brand_archive'?!readProposal:readProposal?.revision===response.revision&&readProposal?.status===response.status;
    if(!matches)throw Error(C('conflict'));
   }
  }catch{if(valid()){uncertain=true;error(C('conflict'));}}finally{if(valid())disable(false)}
 }
 async function action(b){
  if(!valid()||busy||uncertain)return;
  const a=b.dataset.sponsorAction,id=b.dataset.id;
  if(mode==='org'){
   if(['grant','revoke'].includes(a)){const link=links.find(x=>x.entity_id===id);if(link&&window.confirm(C(a==='grant'?'confirmEnable':'confirmDisable')))await write('org_'+a,link,{revision:link.revision});return;}
   const link=links.find(x=>x.proposals.some(p=>p.id===id));const p=link?.proposals.find(x=>x.id===id);if(!p||p.status!=='submitted')return;
   const note=String(host.querySelector('[data-review-note="'+id+'"]')?.value||'').trim();if(a==='changes'&&!note){error(C('reviewNote'));return;}
   if(['approve','changes'].includes(a)&&window.confirm(C('confirmReview')))await write('org_review',link,{id:p.id,revision:p.revision,status:a==='approve'?'approved':'changes_requested',note});return;
  }
  if(a==='open'){selected=links.find(x=>x.entity_id===id)||null;await refresh();return;}
  if(a==='new'){editing=null;render();return;}
  const p=items.find(x=>x.id===id);if(!selected||!p||!editable(p))return;
  if(a==='edit'){editing=p;render();return;}
  if(a==='submit'&&(!p.proposal||!p.deliverable||!p.due_at)){error(C('needsDetails'));return;}
  if(['submit','archive'].includes(a)&&window.confirm(C(a==='submit'?'confirmSubmit':'confirmArchive')))await write('brand_'+a,selected,{id:p.id,revision:p.revision});
 }
 await refresh();
}
