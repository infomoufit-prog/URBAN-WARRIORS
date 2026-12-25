import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {isManagedWorkspaceActive,workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {releaseReady} from '../core/release-readiness.js';
import {esc} from '../core/utils.js';
import {openDetail} from '../ui/components.js';
import {federationAffiliationCopy as copy} from '../i18n/federation-affiliations-copy.js';

const statusKeys=new Set(['pending','accepted','rejected','cancelled','expired','active','scheduled','renewed','withdrawn','relationship_changed','unavailable','legacy']);
const statusLabel=s=>statusKeys.has(s)?copy(s):'—';
const date=value=>{if(!value)return '—';try{const d=new Date(/^\d{4}-\d{2}-\d{2}$/.test(value)?value+'T12:00:00Z':value);return Number.isNaN(+d)?'—':d.toLocaleDateString(undefined,{dateStyle:'medium'});}catch{return '—';}};
const tone=s=>['accepted','active'].includes(s)?'good':['pending','scheduled','legacy'].includes(s)?'warn':'neutral';
const button=(action,label,primary=false,id='')=>`<button type="button" class="btn ${primary?'btn-primary':'btn-ghost'}" data-aff-action="${esc(action)}"${id?` data-aff-id="${esc(id)}"`:''}>${esc(label)}</button>`;
const pill=s=>`<span class="kx-aff-status ${tone(s)}">${esc(statusLabel(s))}</span>`;
export function federationAffiliationViewModel(data,side){
 const requests=Array.isArray(data?.requests)?data.requests:[],terms=Array.isArray(data?.terms)?data.terms:[],legacy=Array.isArray(data?.legacy)?data.legacy:[];
 return {requests,terms,legacy,counts:{incoming:requests.filter(r=>r.status==='pending'&&r.origin_side!==side).length,outgoing:requests.filter(r=>r.status==='pending'&&r.origin_side===side).length,active:terms.filter(t=>t.state==='active').length,history:(terms.filter(t=>!['active','scheduled'].includes(t.state)).length)}};
}
export function canActAffiliationRequest(row,side,action){return row?.status==='pending'&&(action==='cancel'?row.origin_side===side: ['accept','reject'].includes(action)&&row.origin_side!==side&&row.can_decide===true);}

/** Context-bound. The server independently checks role and counterpart, never trust UI flags. */
export async function openFederationAffiliations({side,subjectId,name='',isCurrent=()=>true}={}){
 if(!releaseReady('federationAffiliations')||!subjectId||!['club','federation'].includes(side))return;
 const user=state.session?.id,context=accountContextKey(state.session);
 const inScope=()=>Boolean(user&&state.session?.id===user&&!state.session?.support_mode&&accountContextKey(state.session)===context&&isCurrent()&&(side==='federation'?isManagedWorkspaceActive(subjectId):String(state.session?.club_id)===String(subjectId)));
 if(!inScope())return;
 const modal=openDetail({title:copy('title'),subtitle:name,width:'980px',body:'<section class="kx-aff-panel" aria-live="polite"><div class="loading-card">…</div></section>'});
 const host=modal.wrap.querySelector('.kx-aff-panel');let closed=false,busy=false,data=null,tab='requests',targets=[],searchQuery='',draft=null,confirmAction=null,notice='';
 const current=()=>!closed&&modal.wrap.isConnected&&inScope();
 const cleanup=()=>{closed=true;window.removeEventListener(workspaceIdentityChanged,contextChanged);window.removeEventListener(accountContextChanged,contextChanged);};
 const contextChanged=()=>{if(!inScope()&&modal.wrap.isConnected){host.replaceChildren();modal.close();cleanup();}};
 modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});window.addEventListener(workspaceIdentityChanged,contextChanged);window.addEventListener(accountContextChanged,contextChanged);
 const scopeValid=d=>d&&String(d.subject_id)===String(subjectId)&&d.side===side;
 async function invoke(action,payload={}){
  if(!current()||busy)return;busy=true;notice='';host.querySelectorAll('button,input,textarea,select').forEach(x=>x.disabled=true);
  try{const args={p_subject_id:subjectId,p_side:side,p_action:action,p_payload:payload};const d=await (['state','search'].includes(action)?backend.globalReadRpc('app_kx_fed_aff_v1',args):backend.globalWriteRpc('app_kx_fed_aff_v1',args));if(!current())return;if(!scopeValid(d))throw new Error('KX_AFF_SCOPE');
   if(action==='search'){if(!Array.isArray(d.targets))throw Error('KX_AFF_SCOPE');targets=d.targets;}
   else{if(!Array.isArray(d.requests)||!Array.isArray(d.terms)||!Array.isArray(d.legacy))throw Error('KX_AFF_SCOPE');data=d;if(action!=='state'){notice=copy('done');draft=null;confirmAction=null;tab=action==='withdraw'?'terms':'requests';}}
   draw();
  }catch{if(current()){notice=copy('error');draw();}}
  finally{busy=false;}
 }
 function startDraft(target,kind='affiliation',label=''){
  if(!target?.id||!target?.name||!globalThis.crypto?.randomUUID){notice=copy('invalid');draw();return;}
  draft={id:String(target.id),name:String(target.name),kind,key:crypto.randomUUID(),duration:12,label:label||copy('affiliation'),message:'',preview:false};confirmAction=null;tab='new';draw();
 }
 function selectTab(next){if(!['requests','terms','new'].includes(next)||busy)return;tab=next;confirmAction=null;draw();}
 function renderRequest(r){
  const incoming=r.origin_side!==side;const actionButtons=[...(['accept','reject'].filter(a=>canActAffiliationRequest(r,side,a)).map(a=>button(a,copy(a),a==='accept',r.id))),...(canActAffiliationRequest(r,side,'cancel')?[button('cancel',copy('cancel'),false,r.id)]:[])].join('');
  return `<article class="kx-aff-record"><header><small>${esc(copy(incoming?'incoming':'outgoing'))} · ${esc(copy(r.kind==='renewal'?'renewal':'affiliation'))}</small>${pill(r.status)}</header><h4>${esc(r.counterpart||'—')}</h4><div class="kx-aff-facts"><span>${esc(r.relationship_label||'—')}</span><span>${esc(copy('proposedDuration'))}: ${esc(r.duration_months||'—')} ${esc(copy('months'))}</span><span>${esc(copy('requested'))}: ${esc(date(r.created_at))}</span></div>${r.shared_message?`<p>${esc(r.shared_message)}</p>`:''}${r.status==='pending'?`<small>${esc(copy('responseDeadline'))}: ${esc(date(r.expires_at))}</small>`:''}${r.decided_at?`<small>${esc(date(r.decided_at))}</small>`:''}${incoming&&r.status==='pending'&&r.can_decide!==true?`<small>${esc(copy('independent'))}</small>`:''}${actionButtons?`<div class="kx-aff-actions">${actionButtons}</div>`:''}</article>`;
 }
 function renderTerm(t){return `<article class="kx-aff-record"><header><small>${esc(copy('affiliation'))}</small>${pill(t.state)}</header><h4>${esc(t.counterpart||'—')}</h4><div class="kx-aff-facts"><span>${esc(t.relationship_label||'—')}</span><span>${esc(copy('validity'))}: ${esc(date(t.valid_from))} – ${esc(date(t.valid_until))}</span></div>${t.can_manage===true?`<div class="kx-aff-actions">${button('renew',copy('renew'),true,t.id)}${button('withdraw',copy('withdraw'),false,t.id)}</div>`:''}</article>`;}
 function renderLegacy(l){return `<article class="kx-aff-record legacy"><header><small>${esc(copy('legacy'))}</small>${pill('legacy')}</header><h4>${esc(l.counterpart||'—')}</h4><p>${esc(copy('legacyText'))}</p>${button('formalize',copy('formalize'),true,l.counterpart_id)}</article>`;}
 function renderNew(){
  if(draft?.preview){return `<section class="kx-aff-form"><h3>${esc(copy('preview'))} · ${esc(copy(draft.kind==='renewal'?'renewal':'affiliation'))}</h3><p>${esc(copy('review'))}</p><dl><div><dt>${esc(copy('selected'))}</dt><dd>${esc(draft.name)}</dd></div><div><dt>${esc(copy('duration'))}</dt><dd>${esc(draft.duration)} ${esc(copy('months'))}</dd></div><div><dt>${esc(copy('label'))}</dt><dd>${esc(draft.label)}</dd></div>${draft.message?`<div><dt>${esc(copy('message'))}</dt><dd>${esc(draft.message)}</dd></div>`:''}</dl><p class="kx-aff-note">${esc(copy('sendText'))}</p><div class="kx-aff-actions">${button('confirm-request',copy('send'),true)}${button('edit-draft',copy('back'))}</div></section>`;}
  if(draft){return `<section class="kx-aff-form"><header><h3>${esc(copy(draft.kind==='renewal'?'renewal':'new'))}</h3><strong>${esc(draft.name)}</strong></header><form data-aff-draft><label>${esc(copy('duration'))}<input type="number" min="1" max="24" name="duration" value="${esc(draft.duration)}" required></label><label>${esc(copy('label'))}<input name="label" maxlength="80" value="${esc(draft.label)}" required></label><label>${esc(copy('message'))}<textarea name="message" maxlength="800" rows="3">${esc(draft.message)}</textarea></label><small>${esc(copy('messageHint'))}</small><div class="kx-aff-actions"><button class="btn btn-primary" type="submit">${esc(copy('preview'))}</button>${button('discard-draft',copy('back'))}</div></form></section>`;}
  return `<section class="kx-aff-form"><h3>${esc(copy('search'))}</h3><p>${esc(copy('searchHint'))}</p><form data-aff-search><label><input type="search" name="query" value="${esc(searchQuery)}" minlength="3" maxlength="80" required aria-label="${esc(copy('search'))}"></label><button class="btn btn-primary" type="submit">${esc(copy('search'))}</button></form><div class="kx-aff-results">${targets.map(t=>`<article><div><strong>${esc(t.name)}</strong><small>${esc(t.slug||'')}</small></div>${button('choose',copy('choose'),true,t.id)}</article>`).join('')|| (searchQuery?`<p>${esc(copy('noTargets'))}</p>`:'')}</div></section>`;
 }
 function draw(){
  if(!current())return;
  if(!data){host.innerHTML=`${notice?`<p role="alert" class="alert alert-error">${esc(notice)}</p>`:''}${button('state',copy('refresh'))}`;bind();return;}
  const m=federationAffiliationViewModel(data,side);
  const stats=`<div class="kx-aff-kpis"><article><small>${esc(copy('incoming'))} · ${esc(copy('pending'))}</small><strong>${m.counts.incoming}</strong></article><article><small>${esc(copy('outgoing'))} · ${esc(copy('pending'))}</small><strong>${m.counts.outgoing}</strong></article><article><small>${esc(copy('active'))}</small><strong>${m.counts.active}</strong></article><article><small>${esc(copy('history'))}</small><strong>${m.counts.history}</strong></article></div>`;
  const tabs=`<nav class="kx-aff-tabs" aria-label="${esc(copy('title'))}">${[['requests','requests'],['terms','terms'],['new','new']].map(([key,label])=>`<button type="button" data-aff-tab="${key}" aria-current="${tab===key?'page':'false'}">${esc(copy(label))}</button>`).join('')}</nav>`;
  const content=tab==='requests'?`<div class="kx-aff-list">${m.requests.map(renderRequest).join('')||`<p class="kx-aff-empty">${esc(copy('noRequests'))}</p>`}</div>`:tab==='terms'?`<div class="kx-aff-list">${m.terms.map(renderTerm).join('')}${m.legacy.map(renderLegacy).join('')}${!m.terms.length&&!m.legacy.length?`<p class="kx-aff-empty">${esc(copy('noTerms'))}</p>`:''}</div>`:renderNew();
  const confirmation=confirmAction?`<section class="kx-aff-confirm"><strong>${esc(copy(confirmAction.action))}</strong><p>${esc(copy(confirmAction.action+'Text'))}</p><div class="kx-aff-actions">${button('confirm-action',copy('confirm'),true)}${button('discard-confirm',copy('back'))}</div></section>`:'';
  host.innerHTML=`<p class="kx-aff-intro">${esc(copy('intro'))}</p>${stats}${tabs}${notice?`<p class="kx-aff-notice" role="status">${esc(notice)}</p>`:''}${confirmation}${content}<p class="kx-aff-note">${esc(copy('limit'))}</p>${button('state',copy('refresh'))}`;
  bind();
 }
 function bind(){
  host.querySelectorAll('[data-aff-tab]').forEach(b=>b.onclick=()=>selectTab(b.dataset.affTab));
  host.querySelector('[data-aff-search]')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.target);searchQuery=String(f.get('query')||'').trim();if(searchQuery.length<3||searchQuery.length>80){notice=copy('invalid');draw();return;}void invoke('search',{query:searchQuery});});
  host.querySelector('[data-aff-draft]')?.addEventListener('submit',e=>{e.preventDefault();if(!draft||!current())return;const f=new FormData(e.target),duration=Number(f.get('duration')),label=String(f.get('label')||'').trim(),message=String(f.get('message')||'').trim();if(!Number.isInteger(duration)||duration<1||duration>24||!label||label.length>80||message.length>800){notice=copy('invalid');draw();return;}Object.assign(draft,{duration,label,message,preview:true});draw();});
  host.querySelectorAll('[data-aff-action]').forEach(b=>b.onclick=()=>{
   if(!current()||busy)return;const action=b.dataset.affAction,id=String(b.dataset.affId||'');
   if(action==='state')return void invoke('state');
   if(action==='choose'){const t=targets.find(x=>String(x.id)===id);if(t)startDraft(t);return;}
   if(action==='formalize'){const t=data?.legacy.find(x=>String(x.counterpart_id)===id);if(t)startDraft({id:t.counterpart_id,name:t.counterpart},'affiliation',t.relationship_label);return;}
   if(action==='renew'){const t=data?.terms.find(x=>String(x.id)===id&&x.can_manage===true);if(t)startDraft({id:t.counterpart_id,name:t.counterpart},'renewal',t.relationship_label);return;}
   if(action==='discard-draft'){draft=null;draw();return;}
   if(action==='edit-draft'&&draft){draft.preview=false;draw();return;}
   if(action==='confirm-request'&&draft?.preview){return void invoke('request',{target_id:draft.id,kind:draft.kind,duration_months:draft.duration,relationship_label:draft.label,shared_message:draft.message,request_key:draft.key});}
   if(['accept','reject','cancel'].includes(action)&&data?.requests.some(r=>String(r.id)===id&&canActAffiliationRequest(r,side,action))||action==='withdraw'&&data?.terms.some(t=>String(t.id)===id&&t.can_manage===true)){confirmAction={action,id};draw();host.querySelector('.kx-aff-confirm')?.scrollIntoView({block:'nearest'});return;}
   if(action==='discard-confirm'){confirmAction=null;draw();return;}
   if(action==='confirm-action'&&confirmAction){const c=confirmAction;void invoke(c.action,{id:c.id});}
  });
 }
 await invoke('state');
}
