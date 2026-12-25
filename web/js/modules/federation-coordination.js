import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {isManagedWorkspaceActive,workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {releaseReady} from '../core/release-readiness.js';
import {esc} from '../core/utils.js';
import {openDetail} from '../ui/components.js';
import {federationCoordCopy as copy} from '../i18n/federation-coordination-copy.js';
import {formatDateTime} from '../i18n/index.js';
const topics=['licenses','documents','events','coordination'];
const status=s=>['open','answered','closed'].includes(s)?copy(s):'—';
const date=value=>{try{return formatDateTime(value,{dateStyle:'medium',timeStyle:'short'});}catch{return '—';}};
const count=value=>Number.isSafeInteger(Number(value))&&Number(value)>=0?Number(value):0;
function scopeGuard(side,subjectId,isCurrent){
 const user=state.session?.id,context=accountContextKey(state.session);
 return ()=>Boolean(releaseReady('federationCoordination')&&user&&!state.session?.support_mode&&state.session?.id===user&&accountContextKey(state.session)===context&&isCurrent()&&(side==='federation'?isManagedWorkspaceActive(subjectId):String(state.session?.club_id)===String(subjectId)));
}
function scopedPanel({title,subtitle,width='900px',inScope}){
 const modal=openDetail({title,subtitle,width,body:'<section class="kx-coord-panel" aria-live="polite"><div class="loading-card">…</div></section>'});
 const host=modal.wrap.querySelector('.kx-coord-panel');let closed=false;
 const current=()=>!closed&&modal.wrap.isConnected&&inScope();
 const cleanup=()=>{closed=true;host.replaceChildren();window.removeEventListener(workspaceIdentityChanged,contextChanged);window.removeEventListener(accountContextChanged,contextChanged);};
 const contextChanged=()=>{if(!inScope()&&modal.wrap.isConnected){host.replaceChildren();modal.close();cleanup();}};
 window.addEventListener(workspaceIdentityChanged,contextChanged);window.addEventListener(accountContextChanged,contextChanged);
 modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
 return {host,modal,current};
}
function panelError(host,retry){
 host.replaceChildren();
 const error=document.createElement('p');error.className='alert alert-error';error.setAttribute('role','alert');error.textContent=copy('unavailable');
 const button=document.createElement('button');button.type='button';button.className='btn btn-ghost';button.textContent=copy('refresh');button.addEventListener('click',retry);
 host.append(error,button);
}
export async function openFederationCoordination({relationshipId,side,subjectId,name='',isCurrent=()=>true}={}){
 if(!releaseReady('federationCoordination')||!relationshipId||!subjectId||!['federation','club'].includes(side))return;
 const inScope=scopeGuard(side,subjectId,isCurrent);
 if(!inScope())return;
 const {host,current}=scopedPanel({title:copy('title'),subtitle:name,inScope});let busy=false,pendingCreate=null;
 const validate=d=>d&&String(d.relationship_id)===String(relationshipId)&&d.side===side&&String(side==='federation'?d.federation_profile_id:d.club_id)===String(subjectId)&&typeof d.active==='boolean'&&Array.isArray(d.requests);
 async function invoke(action,payload={}){
  if(!current()||busy)return;busy=true;host.querySelectorAll('button,input,textarea,select').forEach(x=>x.disabled=true);
  try{const args={p_relationship_id:relationshipId,p_side:side,p_action:action,p_payload:payload};const d=await (action==='state'?backend.globalReadRpc('app_kx_fed_coord_v1',args):backend.globalWriteRpc('app_kx_fed_coord_v1',args));if(!current())return;if(!validate(d))throw Error('KX_COORD_SCOPE');if(action==='create'&&d.request_id)pendingCreate=null;if(!d.active)pendingCreate=null;draw(d);}
  catch{if(current())panelError(host,()=>void invoke('state'));}
  finally{busy=false;}
 }
 const button=(action,label,primary=false)=>`<button type="button" class="btn ${primary?'btn-primary':'btn-ghost'}" data-coord-action="${esc(action)}">${esc(label)}</button>`;
 function draw(d){
  const own=d.own_enabled===true,other=d.other_enabled===true,active=d.active===true&&own&&other,rows=active?d.requests:[];
  host.innerHTML=`<p class="kx-coord-note">${esc(copy('privacy'))}</p><div class="kx-coord-consent"><div><strong>${esc(copy('mine'))}</strong><span>${own?'✓':'○'}</span></div><div><strong>${esc(copy('theirs'))}</strong><span>${other?'✓':'○'}</span></div></div><section class="kx-coord-status"><strong>${esc(copy(active?'active':'waiting'))}</strong><div class="row-actions">${!own?button('enable',copy('enable'),true):''}${own?button('disable-prompt',copy('disable')):''}${button('state',copy('refresh'))}</div><div data-coord-disable hidden><p>${esc(copy('confirmDisable'))}</p>${button('disable',copy('confirm'),true)}${button('cancel-disable',copy('cancel'))}</div></section>
  ${active?`<section class="kx-coord-create"><h3>${esc(copy('new'))}</h3><p class="kx-coord-note">${esc(copy('noPersonal'))}</p><form data-coord-create><label>${esc(copy('topic'))}<select name="topic" required>${topics.map(t=>`<option value="${t}">${esc(copy(t))}</option>`).join('')}</select></label><label>${esc(copy('subject'))}<input name="subject" required maxlength="160"></label><label>${esc(copy('body'))}<textarea name="body" required maxlength="3000" rows="3"></textarea></label><button class="btn btn-primary" type="submit">${esc(copy('send'))}</button></form></section><section class="kx-coord-list"><h3>${esc(copy('count'))} · ${esc(count(d.total))}</h3>${count(d.total)>rows.length?`<p class="kx-coord-note">${esc(copy('limit'))}</p>`:''}${rows.length?rows.map(r=>`<article><header><span>${esc(copy(r.origin_side===side?'outgoing':'incoming'))} · ${esc(topics.includes(r.topic)?copy(r.topic):'—')}</span><b>${esc(status(r.status))}</b></header><h4>${esc(r.subject)}</h4><small>${esc(date(r.created_at))}</small><p>${esc(r.body)}</p>${r.response?`<blockquote><strong>${esc(copy('answered'))}</strong><p>${esc(r.response)}</p><small>${esc(date(r.answered_at))}</small></blockquote>`:''}${r.origin_side!==side&&r.status==='open'?`<form data-coord-reply="${esc(r.id)}"><label>${esc(copy('reply'))}<textarea name="response" required maxlength="3000" rows="2"></textarea></label><button type="submit" class="btn btn-primary">${esc(copy('reply'))}</button></form>`:''}${r.origin_side===side&&r.status!=='closed'?`<button class="btn btn-ghost" type="button" data-coord-close="${esc(r.id)}">${esc(copy('close'))}</button>`:''}</article>`).join(''):`<p class="kx-coord-note">${esc(copy('empty'))}</p>`}</section>`:''}`;
  if(!globalThis.crypto?.randomUUID)host.querySelector('[data-coord-create] button')?.setAttribute('disabled','');
  host.querySelector('[data-coord-create]')?.addEventListener('submit',e=>{e.preventDefault();if(!current()||!globalThis.crypto?.randomUUID)return;const f=new FormData(e.target);const payload={topic:String(f.get('topic')||''),subject:String(f.get('subject')||'').trim(),body:String(f.get('body')||'').trim()};const signature=JSON.stringify(payload);if(pendingCreate?.signature!==signature)pendingCreate={signature,key:globalThis.crypto.randomUUID()};void invoke('create',{request_key:pendingCreate.key,...payload});});
  host.querySelectorAll('[data-coord-reply]').forEach(form=>form.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(form);void invoke('reply',{id:form.dataset.coordReply,response:f.get('response')});}));
  host.querySelectorAll('[data-coord-close]').forEach(b=>b.addEventListener('click',()=>void invoke('close',{id:b.dataset.coordClose})));
  host.querySelectorAll('[data-coord-action]').forEach(b=>b.addEventListener('click',()=>{if(!current())return;const action=b.dataset.coordAction;if(action==='disable-prompt'||action==='cancel-disable'){host.querySelector('[data-coord-disable]').hidden=action==='cancel-disable';return;}void invoke(action);}));
 }
 await invoke('state');
}

// Read-only agenda for all bilateral relationships of exactly the active entity.
export async function openFederationCoordinationInbox({side,subjectId,name='',isCurrent=()=>true}={}){
 if(!releaseReady('federationCoordination')||!subjectId||!['federation','club'].includes(side))return;
 const inScope=scopeGuard(side,subjectId,isCurrent);if(!inScope())return;
 const {host,modal,current}=scopedPanel({title:copy('inbox'),subtitle:name,inScope});let busy=false,offset=0;const limit=50;
 async function load(){
  if(!current()||busy)return;busy=true;host.querySelectorAll('button').forEach(x=>x.disabled=true);
  try{const d=await backend.globalReadRpc('app_kx_fed_coord_inbox_v1',{p_subject_id:subjectId,p_side:side,p_limit:limit,p_offset:offset});
   if(!current())return;if(!d||d.side!==side||String(d.subject_id)!==String(subjectId)||!Array.isArray(d.requests)||Number(d.offset)!==offset||Number(d.limit)!==limit)throw Error('KX_COORD_SCOPE');
   const total=count(d.total);if(offset>0&&offset>=total){offset=Math.max(0,Math.floor(Math.max(0,total-1)/limit)*limit);busy=false;return load();}
   const metrics=['incoming_open','outgoing_open','outgoing_answered','active_relationships'],labels=['incomingPending','outgoingPending','outgoingAnswered','activeLinks'];
   host.innerHTML=`<p class="kx-coord-note">${esc(copy('privacy'))}</p><p class="kx-coord-note">${esc(copy('inboxScope'))}</p><div class="kx-coord-inbox-metrics">${metrics.map((k,i)=>`<article><small>${esc(copy(labels[i]))}</small><strong>${esc(count(d[k]))}</strong></article>`).join('')}</div><div class="row-actions"><button type="button" class="btn btn-ghost" data-inbox-refresh>${esc(copy('refresh'))}</button></div><section class="kx-coord-list"><h3>${esc(copy('count'))} · ${esc(total)}</h3>${d.requests.length?d.requests.map((r,i)=>`<article><header><span>${esc(copy(r.origin_side===side?'outgoing':'incoming'))} · ${esc(topics.includes(r.topic)?copy(r.topic):'—')}</span><b>${esc(status(r.status))}</b></header><strong>${esc(r.counterpart||'—')}</strong><h4>${esc(r.subject)}</h4><small>${esc(date(r.closed_at||r.answered_at||r.created_at))}</small><button type="button" class="btn btn-ghost" data-inbox-open="${i}">${esc(copy('view'))}</button></article>`).join(''):`<p class="kx-coord-note">${esc(copy('empty'))}</p>`}</section><div class="row-actions"><button type="button" class="btn btn-ghost" data-inbox-prev ${offset===0?'disabled':''}>${esc(copy('previous'))}</button><button type="button" class="btn btn-ghost" data-inbox-next ${offset+limit>=total?'disabled':''}>${esc(copy('next'))}</button></div>`;
   host.querySelector('[data-inbox-refresh]')?.addEventListener('click',()=>void load());
   host.querySelector('[data-inbox-prev]')?.addEventListener('click',()=>{offset=Math.max(0,offset-limit);void load();});
   host.querySelector('[data-inbox-next]')?.addEventListener('click',()=>{offset+=limit;void load();});
   host.querySelectorAll('[data-inbox-open]').forEach(b=>b.addEventListener('click',()=>{if(!current()||busy)return;const r=d.requests[Number(b.dataset.inboxOpen)];if(!r?.relationship_id)return;modal.close();void openFederationCoordination({side,subjectId,relationshipId:r.relationship_id,name:r.counterpart||'',isCurrent});}));
  }catch{if(current())panelError(host,()=>void load());}finally{busy=false;}
 }
 await load();
}
