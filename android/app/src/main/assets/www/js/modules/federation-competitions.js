import {federationBoutCopy as B} from '../i18n/federation-bout-validation-copy.js';
import {federationBoutValidationVisible,openFederationBoutValidation} from './federation-bout-validation.js';
import {federationEventTransferVisible} from './federation-event-transfer.js';
import {federationEventTransferCopy as transferCopy} from '../i18n/federation-event-transfer-copy.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {isManagedWorkspaceActive,workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {releaseReady} from '../core/release-readiness.js';
import {esc} from '../core/utils.js';
import {openDetail} from '../ui/components.js';
import {localizeSystemText} from '../i18n/legacy-runtime.js';
import {federationCompetitionCopy as copy} from '../i18n/federation-competitions-copy.js';
import {emptyCompetitionDraft,validCompetitionResponse,filterFederationCompetitions,competitionIndicators,competitionDateField,competitionISODate,competitionPage} from '../core/federation-competition-model.js';
const formats=['','bracket','round_robin','individual','custom'];
const formatKey={'':'blank',bracket:'bracket',round_robin:'roundRobin',individual:'individual',custom:'custom'};
const statusLabel={borrador:'Borrador',publicado:'Publicado',inscripciones_abiertas:'Inscripciones abiertas',inscripciones_cerradas:'Inscripciones cerradas',proximo:'Próximo',en_curso:'En curso',finalizado:'Finalizado',cancelado:'Cancelado'};
const fmt=v=>{if(!v)return '—';try{return new Date(v).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});}catch{return '—';}};
const val=v=>v==null?'—':String(v);
const text=(key)=>esc(copy(key));
function metric(label,value){return `<article class="kx-fedcomp-stat"><small>${esc(label)}</small><strong>${esc(val(value))}</strong></article>`;}
export async function openFederationCompetitions({profileId,name='',isCurrent=()=>true,planning=false,eventId=null}={}){
 if(!releaseReady('federationCompetitions')||!profileId)return;
 const user=state.session?.id,context=accountContextKey(state.session);
 const inScope=()=>Boolean(user&&!state.session?.support_mode&&!state.session?.club_id&&state.session?.id===user&&accountContextKey(state.session)===context&&isCurrent()&&isManagedWorkspaceActive(profileId));
 if(!inScope())return;
 // One federation entry: the authorized competition view leads, the existing draft
 // planner is reached from Calendar, not a second summary. Preserve fallback when OFF.
 if(releaseReady('federationCompetitionScope20250')&&!planning){
  const {openFederationCompetitionScope}=await import('./federation-competition-scope.js');if(!inScope())return;
  return openFederationCompetitionScope({profileId,name,isCurrent:inScope,
   onOpenCanonical:async id=>{if(!inScope())return;const events=await import('./kombax-events.js');if(inScope())await events.openEvent(id)},
   onPlan:id=>inScope()&&openFederationCompetitions({profileId,name,isCurrent:inScope,planning:true,eventId:id||null}),
   onReview:(id,eventName)=>inScope()&&federationBoutValidationVisible()&&openFederationBoutValidation({profileId,eventId:id,eventName,isCurrent:inScope})});
 }
 const modal=openDetail({title:copy('title'),subtitle:name,width:'1080px',className:'kx-fedcomp-modal',...(planning?{closeMode:'back'}:{}),body:'<section class="kx-fedcomp-panel" aria-live="polite"><div class="loading-card">…</div></section>'});
 const host=modal.wrap.querySelector('.kx-fedcomp-panel');let closed=false,busy=false,data=null,selected=eventId,page=1,query='',phase='all',request=null;const editorDrafts=new Map();
 const current=()=>!closed&&modal.wrap.isConnected&&inScope();
 const cleanup=()=>{closed=true;window.removeEventListener(workspaceIdentityChanged,onContext);window.removeEventListener(accountContextChanged,onContext);};
 const onContext=()=>{if(!inScope()&&modal.wrap.isConnected){host.replaceChildren();modal.close();cleanup();}};
 window.addEventListener(workspaceIdentityChanged,onContext);window.addEventListener(accountContextChanged,onContext);modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
 function error(key='unavailable'){
   if(!current())return;let el=host.querySelector('[data-fedcomp-error]');if(!el){el=document.createElement('p');el.setAttribute('role','alert');el.className='alert alert-error';el.dataset.fedcompError='';host.prepend(el);}el.textContent=copy(key);
   if(!data){host.querySelector('.loading-card')?.remove();const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=copy('refresh');b.onclick=()=>void invoke('list');host.append(b);}
 }
 async function invoke(action,event=null,payload=null,key=null){
  if(!current()||busy)return;busy=true;const controls=[...host.querySelectorAll('button,input,textarea,select')].map(e=>[e,e.disabled]);controls.forEach(([e])=>e.disabled=true);
  try{
   const args={p_federation_id:profileId,p_action:action,p_event_id:event?.id||null,p_expected_revision:event?(event.plan?.revision||0):null,p_request_key:key,p_payload:payload};
   const response=await (action==='list'?backend.globalReadRpc('app_kx_fed_competitions_v1',args):backend.globalWriteRpc('app_kx_fed_competitions_v1',args));
   if(!current())return;if(!validCompetitionResponse(response,profileId))throw Error('COMPETITION_SCOPE');data=response;request=null;if(action!=='list'&&event)editorDrafts.delete(event.id);
   if(selected&&!data.events.some(e=>e.id===selected)){if(planning&&eventId){selected=null;host.replaceChildren();error('unavailable');return;}selected=null;}draw();if(action!=='list'){const n=document.createElement('p');n.className='kx-fedcomp-notice';n.setAttribute('role','status');n.textContent=copy(action==='archive'?'archived':'saved');host.prepend(n);}
  }catch{if(current())error(action==='list'?'unavailable':'conflict');controls.forEach(([el,d])=>{if(el.isConnected)el.disabled=d;});}
  finally{busy=false;}
 }
 async function openCanonical(eventId=null){
  if(!current()||busy||eventId&&!data?.events.some(e=>e.id===eventId))return;busy=true;
  try{const events=await import('./kombax-events.js');if(!current())return;modal.close();cleanup();if(eventId)await events.openEvent(eventId);else await events.renderMyEventsCenter();}
  catch{if(current())error();}
  finally{busy=false;}
 }
 const button=(key,action,cls='btn-ghost')=>`<button type="button" class="btn ${cls}" data-fedcomp-action="${esc(action)}">${text(key)}</button>`;
 const numberField=(key,name,value,min,max,step='1')=>`<label>${text(key)}<input name="${esc(name)}" type="number" min="${min}" max="${max}" step="${step}" value="${esc(value??'')}"></label>`;
 const dateField=(key,name,value)=>`<label>${text(key)}<input name="${esc(name)}" type="datetime-local" value="${esc(competitionDateField(value))}"></label>`;
 const renderCategory=(c={},i=0)=>`<article class="kx-fedcomp-category" data-fedcomp-category><label>${text('category')} ${i+1}<input data-cat="label" maxlength="64" required value="${esc(c.label||'')}"></label><label>${text('minKg')}<input data-cat="min_kg" type="number" min="0.01" max="300" step="0.01" value="${esc(c.min_kg??'')}"></label><label>${text('maxKg')}<input data-cat="max_kg" type="number" min="0.01" max="300" step="0.01" value="${esc(c.max_kg??'')}"></label><label>${text('capacity')}<input data-cat="capacity" type="number" min="1" max="5000" step="1" value="${esc(c.capacity??'')}"></label><button type="button" class="btn btn-ghost" data-fedcomp-remove="${i}">${text('remove')}</button></article>`;
 function readCategories(form){return [...form.querySelectorAll('[data-fedcomp-category]')].map(row=>{const get=k=>row.querySelector(`[data-cat="${k}"]`)?.value||'';return {label:get('label').trim(),min_kg:get('min_kg')===''?null:Number(get('min_kg')),max_kg:get('max_kg')===''?null:Number(get('max_kg')),capacity:get('capacity')===''?null:Number(get('capacity'))};});}
 function readDraft(form){const f=new FormData(form),n=k=>f.get(k)===''||f.get(k)==null?null:Number(f.get(k));return {format:String(f.get('format')||''),categories:readCategories(form),weigh_start:competitionISODate(f.get('weigh_start')),weigh_end:competitionISODate(f.get('weigh_end')),weigh_location:String(f.get('weigh_location')||'').trim(),review_at:competitionISODate(f.get('review_at')),rings:n('rings'),official_slots:n('official_slots'),ranking_rule:String(f.get('ranking_rule')||'').trim()};}
 const eventCard=e=>`<article class="kx-fedcomp-event ${selected===e.id?'selected':''}"><header><span>${esc(localizeSystemText(e.type))} · ${esc(localizeSystemText(statusLabel[e.status]||e.status))}</span><b>${esc(e.plan?.archived?copy('archived'):e.plan?copy('plan'):copy('newDraft'))}</b></header><h4>${esc(e.name)}</h4><p>${esc(fmt(e.starts_at))}${e.city?' · '+esc(e.city):''}</p><div class="kx-fedcomp-mini"><span>${text('entries')} <b>${esc(val(e.registration_accepted))}</b></span><span>${text('pending')} <b>${esc(val(e.registration_pending))}</b></span><span>${text('official')} <b>${esc(val(e.official_results))}</b></span></div><div class="row-actions"><button class="btn btn-primary" type="button" data-fedcomp-select="${esc(e.id)}">${text('plan')}</button><button class="btn btn-ghost" type="button" data-fedcomp-event="${esc(e.id)}">${text('openEvent')}</button>${federationBoutValidationVisible()?`<button class="btn btn-ghost" type="button" data-fedcomp-verify="${esc(e.id)}">${esc(B('action'))}</button>`:''}${federationEventTransferVisible()?`<button class="btn btn-ghost" type="button" data-fedcomp-transfer="${esc(e.id)}">${esc(transferCopy('inbox'))}</button>`:''}</div></article>`;
 function captureDraft(){const e=data?.events.find(x=>x.id===selected),form=host.querySelector('[data-fedcomp-form]');if(e?.can_edit&&form)try{editorDrafts.set(e.id,{revision:e.plan?.revision||0,draft:readDraft(form)});}catch{}}
 function planner(e){if(!e)return '';const local=editorDrafts.get(e.id),d=local?.revision===(e.plan?.revision||0)?local.draft:e.plan?.draft||emptyCompetitionDraft();const readOnly=!e.can_edit;return `<section class="kx-fedcomp-planner" data-fedcomp-planner><header><div><span class="page-kicker">${text('planning')}</span><h3>${esc(e.name)}</h3></div><span class="kx-fedcomp-chip">${esc(e.plan?.archived?copy('archived'):e.plan?copy('plan'):copy('newDraft'))}</span></header><p class="kx-fedcomp-note">${text('draftOnly')}</p><p class="kx-fedcomp-note">${text('noPersonal')}</p>${readOnly?`<p class="kx-fedcomp-warning">${text('closed')}</p>`:''}<form data-fedcomp-form><fieldset ${readOnly?'disabled':''}><label>${text('format')}<select name="format">${formats.map(f=>`<option value="${f}" ${d.format===f?'selected':''}>${text(formatKey[f])}</option>`).join('')}</select></label><div class="kx-fedcomp-subhead"><h4>${text('categories')}</h4>${button('add','add-category')}</div><div data-fedcomp-categories>${(d.categories||[]).map(renderCategory).join('')}</div><div class="kx-fedcomp-formgrid">${dateField('reviewAt','review_at',d.review_at)}${dateField('weighStart','weigh_start',d.weigh_start)}${dateField('weighEnd','weigh_end',d.weigh_end)}<label>${text('weighLocation')}<input name="weigh_location" maxlength="160" value="${esc(d.weigh_location||'')}"></label>${numberField('rings','rings',d.rings,1,100)}${numberField('officialSlots','official_slots',d.official_slots,0,500)}</div><label>${text('rankingRule')}<textarea name="ranking_rule" maxlength="500" rows="3">${esc(d.ranking_rule||'')}</textarea></label><p class="kx-fedcomp-note">${text('rankingNote')}</p><div class="row-actions"><button class="btn btn-primary" type="submit">${text('save')}</button>${e.plan&&!e.plan.archived?button('archive','archive-prompt'):''}</div><div data-fedcomp-confirm hidden><p>${text('archiveConfirm')}</p>${button('archive','archive','btn-primary')}${button('cancel','archive-cancel')}</div></fieldset></form></section>`;}
 function draw(){
  const totals=competitionIndicators(data.events),filtered=filterFederationCompetitions(data.events,{query,phase}),paging=competitionPage(filtered,page);page=paging.page;const e=data.events.find(x=>x.id===selected)||null;
  host.innerHTML=`<section class="kx-fedcomp-hero"><div><span class="page-kicker">${text('source')}</span><h3>${text('title')}</h3><p>${text('tagline')}</p></div><div class="row-actions"><button class="btn btn-primary" type="button" data-fedcomp-action="events">${text('create')}</button></div></section><div class="kx-fedcomp-stats">${metric(copy('total'),totals.count)}${metric(copy('entries'),totals.registration_accepted)}${metric(copy('pending'),totals.registration_pending)}${metric(copy('matches'),totals.scheduled_matches)}${metric(copy('official'),totals.official_results)}${metric(copy('provisional'),totals.provisional_results)}</div><p class="kx-fedcomp-note">${text('partial')} · ${esc(val(Number(data.total)))}</p><section class="kx-fedcomp-controls"><label>${text('search')}<input type="search" data-fedcomp-query maxlength="120" value="${esc(query)}"></label><nav aria-label="${text('calendar')}">${['all','upcoming','history'].map(p=>`<button type="button" class="btn btn-ghost" data-fedcomp-phase="${p}" aria-pressed="${p===phase}">${text(p)}</button>`).join('')}${button('refresh','refresh')}</nav></section><div class="kx-fedcomp-calendar">${paging.items.length?paging.items.map(eventCard).join(''):`<p class="kx-fedcomp-note">${text('empty')}</p>`}</div><div class="kx-fedcomp-pages" ${paging.pages<=1?'hidden':''}><button class="btn btn-ghost" type="button" data-fedcomp-action="prev" ${page<=1?'disabled':''}>${text('prev')}</button><span>${page} / ${paging.pages}</span><button class="btn btn-ghost" type="button" data-fedcomp-action="next" ${page>=paging.pages?'disabled':''}>${text('next')}</button></div><p class="kx-fedcomp-note">${text('readOnly')}</p>${planner(e)}`;
  if(planning&&eventId&&e){
   for(const node of host.querySelectorAll('.kx-fedcomp-stats,.kx-fedcomp-controls,.kx-fedcomp-calendar,.kx-fedcomp-pages'))node.hidden=true;
  }
  const form=host.querySelector('[data-fedcomp-form]');
  const updateCategories=rows=>{const c=form?.querySelector('[data-fedcomp-categories]');if(!c)return;c.innerHTML=rows.map(renderCategory).join('');};
  host.querySelector('[data-fedcomp-query]')?.addEventListener('input',ev=>{captureDraft();query=ev.target.value;const cursor=ev.target.selectionStart;page=1;draw();const q=host.querySelector('[data-fedcomp-query]');q?.focus();try{q?.setSelectionRange(cursor,cursor);}catch{}});
  host.querySelectorAll('[data-fedcomp-phase]').forEach(b=>b.onclick=()=>{captureDraft();phase=b.dataset.fedcompPhase;page=1;draw();});
  host.querySelectorAll('[data-fedcomp-select]').forEach(b=>b.onclick=()=>{if(!current())return;captureDraft();selected=b.dataset.fedcompSelect;request=null;draw();host.querySelector('[data-fedcomp-planner]')?.scrollIntoView?.({block:'nearest'});});
  host.querySelectorAll('[data-fedcomp-event]').forEach(b=>b.onclick=()=>void openCanonical(b.dataset.fedcompEvent));
  host.querySelectorAll('[data-fedcomp-verify]').forEach(b=>b.onclick=()=>{if(!current()||busy)return;const e=data.events.find(x=>x.id===b.dataset.fedcompVerify);if(e)void openFederationBoutValidation({profileId,eventId:e.id,eventName:e.name,isCurrent:inScope});});
  host.querySelectorAll('[data-fedcomp-transfer]').forEach(b=>b.onclick=async()=>{if(!current()||busy)return;const event=data.events.find(x=>x.id===b.dataset.fedcompTransfer);if(!event)return;captureDraft();const module=await import('./federation-event-transfer.js');if(current())await module.openFederationEventTransfers({side:'federation',subjectId:profileId,eventId:event.id,name,isCurrent:inScope});});
  host.querySelectorAll('[data-fedcomp-action]').forEach(b=>b.onclick=()=>{
    const action=b.dataset.fedcompAction;if(!current()||busy)return;
    if(action==='events')return void openCanonical();if(action==='refresh'){captureDraft();return void invoke('list');}if(action==='prev'){captureDraft();page--;return draw();}if(action==='next'){captureDraft();page++;return draw();}
    if(!e?.can_edit||!form)return;
    if(action==='add-category'){const rows=readCategories(form);if(rows.length<30){rows.push({});updateCategories(rows);}return;}
    if(action==='archive-prompt'||action==='archive-cancel'){form.querySelector('[data-fedcomp-confirm]').hidden=action==='archive-cancel';return;}
    if(action==='archive'&&e.plan&&!e.plan.archived){const sig=`archive:${e.id}:${e.plan.revision}`;if(request?.sig!==sig)request={sig,key:globalThis.crypto?.randomUUID?.()};if(request.key)void invoke('archive',e,null,request.key);else error();}
  });
  form?.addEventListener('click',ev=>{const b=ev.target.closest('[data-fedcomp-remove]');if(!b||!e?.can_edit||!current())return;const rows=readCategories(form);rows.splice(Number(b.dataset.fedcompRemove),1);updateCategories(rows);});
  form?.addEventListener('submit',ev=>{ev.preventDefault();if(!current()||!e?.can_edit||busy)return;try{const draft=readDraft(form);const sig=JSON.stringify({event:e.id,rev:e.plan?.revision||0,draft});if(request?.sig!==sig)request={sig,key:globalThis.crypto?.randomUUID?.()};if(!request.key)return error();void invoke('save',e,draft,request.key);}catch{error('dateInvalid');}});
 }
 await invoke('list');
}
