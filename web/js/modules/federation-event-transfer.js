import {federationTransferScopedRpc} from '../core/federation-event-transfer-rpc.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {isManagedWorkspaceActive,usageWorkspaceContext,workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {releaseReady} from '../core/release-readiness.js';
import {esc} from '../core/utils.js';
import {openDetail,discardModalLayer} from '../ui/components.js';
import {federationEventTransferCopy as copy} from '../i18n/federation-event-transfer-copy.js';
import {transferId,transferIndex,transferState,transferSelection,transferAllows,transferReceipt,candidateKey} from '../core/federation-event-transfer-model.js';

const RPC='app_kx_fed_event_transfer_v1';
const clubRoles=new Set(['direccion','secretaria','coordinacion']);
const canSend=()=>releaseReady('federationEventTransfer')&&releaseReady('federationEventTransferWithdrawals');
const canWithdraw=()=>releaseReady('federationEventTransferWithdrawals');
export const federationEventTransferVisible=()=>canSend()||canWithdraw();
const actionReady=action=>['submit','approve'].includes(action)?canSend():['reject','withdraw','cancel'].includes(action)?canWithdraw():false;
const L=k=>esc(copy(k));
const date=v=>{if(!v)return '—';try{return new Date(v).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});}catch{return '—';}};
export function clubTransferScope(clubId){
 return transferId(clubId)&&Boolean(state.session?.id&&!state.session.support_mode&&String(state.session.club_id)===String(clubId)&&clubRoles.has(state.session.rol)&&(!state.session.active_club_role||state.session.active_club_role===state.session.rol));
}
export function eventFederationTransferScope(event){
 if(!federationEventTransferVisible()||!event?.can_manage||!transferId(event.id)||state.session?.support_mode)return null;
 const w=usageWorkspaceContext();
 if(w?.type==='federacion'&&transferId(w.profileId)&&String(event.creador_perfil_directo_id||'')===String(w.profileId)&&['federacion','perfil_directo'].includes(event.creador_tipo)&&isManagedWorkspaceActive(w.profileId))return {side:'federation',subjectId:w.profileId,eventId:event.id,name:w.name||''};
 return null;
}
export async function openFederationEventTransfers({side,subjectId,name='',eventId=null,relationshipId=null,isCurrent=()=>true}={}){
 if(!transferId(subjectId)||!['club','federation'].includes(side)||eventId&&!transferId(eventId)||relationshipId&&!transferId(relationshipId))return;
 const session=state.session,context=accountContextKey(session),frozen=captureCommerceContext(),rollout=JSON.stringify([canSend(),canWithdraw()]),scope={side,subjectId,eventId,relationshipId};
 const inScope=()=>Boolean(frozen()&&rollout===JSON.stringify([canSend(),canWithdraw()])&&session?.id&&state.session===session&&accountContextKey(state.session)===context&&!state.session?.support_mode&&isCurrent()&&(side==='club'?clubTransferScope(subjectId):!session.club_id&&isManagedWorkspaceActive(subjectId)));
 if(!inScope())return;
 const modal=openDetail({title:copy(side==='club'?'share':'inbox'),subtitle:name,width:'1000px',className:'kx-fedtransfer-modal',body:'<section class="kx-fedtransfer" aria-live="polite"><div class="loading-card">…</div></section>'});
 const host=modal.wrap.querySelector('.kx-fedtransfer'),limit=50;
 let closed=false,busy=false,index=null,offset=0,pair=null,data=null,selection=new Set(),preview=false,decision=null,pending=null,notice='',error='',query='',historyMode=!canSend(),assistOpen=false;
 const current=()=>!closed&&modal.wrap.isConnected&&inScope();
 const ready=()=>current()&&federationEventTransferVisible();
 const assertReady=()=>{if(!ready()){contextChanged();throw Error('KX_TRANSFER_SCOPE_CHANGED');}};
 const events=[workspaceIdentityChanged,accountContextChanged,'kombax-identity-changed','uw-kombax-private-context-changed','hashchange','popstate'];
 const cleanup=()=>{if(closed)return;closed=true;index=pair=data=pending=null;selection.clear();observer.disconnect();events.forEach(e=>window.removeEventListener(e,contextChanged));host.replaceChildren();};
 // Closing a context invalidates pending requests even if A -> B -> A.
 const contextChanged=()=>{cleanup();discardModalLayer(modal.wrap);};
 const observer=new MutationObserver(()=>{if(!closed&&!modal.wrap.isConnected){cleanup();discardModalLayer(modal.wrap);}});observer.observe(document.body,{childList:true,subtree:true});
 modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});events.forEach(e=>window.addEventListener(e,contextChanged));
 const header=()=>'<header class="kx-fedtransfer-hero"><span>'+L('heading')+'</span><h3>'+L(side==='club'?'share':'inbox')+'</h3><p>'+L('privacy')+'</p></header>';
 const btn=(action,label,primary=false,attrs='')=>'<button type="button" class="btn '+(primary?'btn-primary':'btn-ghost')+'" data-transfer-action="'+esc(action)+'" '+attrs+'>'+L(label)+'</button>';
 function modeToggle(){
  return canSend()&&canWithdraw()&&!pending?'<div class="row-actions kx-transfer-modes">'+btn(historyMode?'normal-mode':'history-mode',historyMode?'normalMode':'historyMode')+'</div>':'';
 }
 function assistPanel(){
  const verify=[['assistLink',data?.enabled===true],['assistEvent',!!pair&&!!data],['assistPermission',data?.enabled===true&&(side==='club'?data.can_submit:data.can_review)],['assistSelect',side==='club'?selection.size>0:!!decision],['assistConfirm',notice==='done']];
  const next=side==='club'?data?.enabled&&canSend()&&data.can_submit&&data.candidates.length>0:data?.enabled&&data.can_review&&data.proposals.length>0;
  return '<section class="kx-transfer-assist"><button type="button" class="btn btn-ghost" data-transfer-action="assist-toggle" aria-expanded="'+String(assistOpen)+'" aria-controls="kx-transfer-assist-guide">KOMBAX Assist · '+L('assist')+'</button><div id="kx-transfer-assist-guide" '+(assistOpen?'':'hidden')+'><p>'+L('assistIntro')+'</p><ol>'+verify.map(([label,ok])=>'<li><span>'+L(label)+'</span><strong data-assist-check="'+label+'" class="'+(ok?'done':'pending')+'">'+L(ok?'assistVerified':'assistPending')+'</strong></li>').join('')+'</ol>'+(next?btn('assist-next',side==='club'?'assistNext':'assistReview'):'')+'</div></section>';
 }
 function message(){return (notice?'<p role="status" class="kx-transfer-success">'+L(notice)+'</p>':'')+(error?'<p role="alert" class="alert alert-error">'+L(error)+'</p>':'');}
 function pairHeading(){return '<section class="kx-transfer-context"><span>'+L('event')+' · '+esc(!data.withdrawals_only&&pair.event_name||copy('event')+' #'+pair.event_id.slice(-8))+'</span><strong>'+esc(!data.withdrawals_only&&pair.club_name||copy('club'))+' → '+esc(!data.withdrawals_only&&pair.federation_name||copy('federation'))+'</strong><small>'+L(data.enabled?'enabled':data.withdrawals_only?'historyOnly':'blocked')+'</small></section>';}
 function fail(key){error=key;notice='';data=null;selection.clear();preview=false;decision=null;draw();}
 function disable(){host.querySelectorAll('button,input,select').forEach(el=>el.disabled=true);}
 async function loadIndex(){
  if(!ready()||busy)return;busy=true;disable();error=notice='';data=null;pair=null;selection.clear();preview=false;decision=null;
  try{
   const raw=await federationTransferScopedRpc(RPC,{p_relationship_id:null,p_event_id:null,p_side:side,p_action:'index',p_payload:{subject_id:subjectId,limit,offset,...(historyMode||!canSend()?{withdrawals_only:true}:{}),...(eventId?{event_id:eventId}:{})}},session.id,assertReady);
   if(!ready())return;
   index=transferIndex(raw,scope,{offset,limit});if((historyMode||!canSend())&&!index.withdrawals_only)throw Error('KX_TRANSFER_SCOPE');draw();
  }catch{if(current()){index=null;fail('unavailable');}}
  finally{busy=false;}
 }
 async function loadState(r=pair){
  if(!ready()||busy||!r)return;busy=true;disable();error=notice='';data=null;selection.clear();preview=false;decision=null;pair=r;
  try{
   const raw=await federationTransferScopedRpc(RPC,{p_relationship_id:pair.relationship_id,p_event_id:pair.event_id,p_side:side,p_action:'state',p_payload:historyMode||!canSend()||index?.withdrawals_only?{withdrawals_only:true}:{}},session.id,assertReady);
   if(!ready())return;
   data=transferState(raw,{...scope,eventId:pair.event_id,relationshipId:pair.relationship_id,clubId:pair.club_id,federationId:pair.federation_id});if((historyMode||!canSend()||index?.withdrawals_only)&&!data.withdrawals_only)throw Error('KX_TRANSFER_SCOPE');if(!data.enabled&&!data.withdrawals_only){pending=null;error='unavailable';}draw();
  }catch{if(current())fail('unavailable');}
  finally{busy=false;}
 }
 async function write(action,payload,proposalId=null){
  if(!ready()||busy||!pair||!actionReady(action)||data?.withdrawals_only&&['submit','approve'].includes(action))return;
  // A retry is tied to exactly the same scope, payload, action and idempotency key.
  if(['withdraw','reject','cancel'].includes(action)&&(historyMode||!canSend()||data?.withdrawals_only))payload={...payload,withdrawals_only:true};
  const signature=JSON.stringify([pair.relationship_id,pair.event_id,side,action,payload]);
  if(pending&&pending.signature!==signature){error='retry';draw();return;}
  if(!pending){
   if(!globalThis.crypto?.randomUUID){error='invalid';draw();return;}
   pending={signature,key:crypto.randomUUID(),action,payload,proposalId,pair};
  }
  busy=true;disable();notice=error='';
  try{
   const raw=await federationTransferScopedRpc(RPC,{p_relationship_id:pair.relationship_id,p_event_id:pair.event_id,p_side:side,p_action:action,p_payload:{...payload,request_key:pending.key}},session.id,()=>{assertReady();if(!actionReady(action))throw Error('KX_TRANSFER_SCOPE_CHANGED');});
   if(!ready())return;
   const next=transferState(raw,{...scope,eventId:pair.event_id,relationshipId:pair.relationship_id,clubId:pair.club_id,federationId:pair.federation_id});
   if(payload.withdrawals_only===true&&!next.withdrawals_only)throw Error('KX_TRANSFER_SCOPE');
   const receipt=transferReceipt(next,pending.key,action,proposalId,payload.expected_revision);
   const target=next.proposals.find(x=>x.id===receipt.proposal_id);
   const expected={submit:'pending',approve:'approved',reject:'rejected',cancel:'cancelled',withdraw:'withdrawn'}[action];
   if(target&&target.revision===receipt.revision&&target.status!==expected&&target.status!=='stale')throw Error('KX_TRANSFER_RECEIPT');
   data=next;pending=null;selection.clear();preview=false;decision=null;notice=target?.status==='stale'?'stale':'done';draw();
  }catch(e){if(current()){data=null;selection.clear();preview=false;decision=null;const rejected=['KX_FED_TRANSFER_NOT_ELIGIBLE','KX_FED_TRANSFER_SOURCE_CHANGED'].includes(e?.message);if(rejected&&action==='submit')pending=null;error=rejected&&action==='submit'?'sourceChanged':'retry';draw();}}
  finally{busy=false;}
 }
 function renderIndex(){
  if(!index)return btn('index','refresh');
  const q=query.trim().toLocaleLowerCase(),items=index.items.filter(r=>!q||[r.event_name,r.club_name,r.federation_name].some(v=>v.toLocaleLowerCase().includes(q)));
  return '<label class="kx-transfer-search">'+L('search')+'<input type="search" data-transfer-query value="'+esc(query)+'" maxlength="120"></label><section class="kx-transfer-list">'+(items.length?items.map((r)=>'<article><div><span>'+L(r.enabled?'enabled':index.withdrawals_only?'historyOnly':'blocked')+'</span><h4>'+esc(!index.withdrawals_only&&r.event_name||copy('event')+' #'+r.event_id.slice(-8))+'</h4><small>'+esc((!index.withdrawals_only&&(side==='club'?r.federation_name:r.club_name))||copy(side==='club'?'federation':'club'))+'</small></div>'+btn('pair','choose',true,'data-pair-index="'+index.items.indexOf(r)+'"')+'</article>').join(''):'<p class="kx-transfer-note">'+L('empty')+'</p>')+'</section><div class="row-actions">'+btn('index','refresh')+btn('prev','previous',false,offset===0?'disabled':'')+btn('next','next',false,index.has_more?'':'disabled')+'</div>';
 }
 function renderCandidates(){
  if(side!=='club'||!canSend()||!data.can_submit)return '';
  const selected=data.candidates.filter(r=>selection.has(candidateKey(r)));
  if(preview)return '<section class="kx-transfer-preview"><h4>'+L('preview')+' · '+esc(selected.length)+'</h4><p>'+L('review')+'</p><ul>'+selected.map(r=>'<li>'+esc(r.name)+' <small>'+L(r.source==='club_registration'?'clubMember':'eventRegistration')+'</small></li>').join('')+'</ul><p class="kx-transfer-note">'+L('aggregate')+'</p><div class="row-actions">'+btn('send','send',true)+btn('edit','back')+'</div></section>';
  return '<section class="kx-transfer-selection"><h4>'+L('candidates')+'</h4><p>'+L('aggregate')+'</p>'+(data.candidates.length?'<div class="kx-transfer-options">'+data.candidates.map((r,i)=>'<label><input type="checkbox" data-transfer-candidate="'+i+'" '+(selection.has(candidateKey(r))?'checked':'')+'><span><strong>'+esc(r.name)+'</strong><small>'+L(r.source==='club_registration'?'clubMember':'eventRegistration')+'</small></span></label>').join('')+'</div><div class="row-actions"><strong data-transfer-count>'+L('selected')+' '+selection.size+'/100</strong>'+btn('preview','preview',true,selection.size?'':'disabled')+'</div>':'<p class="kx-transfer-note">'+L('noCandidates')+'</p>')+'</section>';
 }
 function renderProposals(readOnly=false){
  const allowed=['approve','reject','cancel','withdraw'];
  return '<section class="kx-transfer-history"><h4>'+L('history')+'</h4>'+(data.proposals.length?data.proposals.map(r=>{
   const actions=readOnly?[]:allowed.filter(a=>actionReady(a)&&transferAllows(data,side,r,a));
   const controls=decision?.id===r.id?'<div class="kx-transfer-confirm"><p>'+L('confirm')+' · '+L(decision.action)+'</p>'+btn('confirm','confirm',true)+btn('cancel-decision','back')+'</div>':actions.map(a=>btn(a,a,a==='approve','data-proposal="'+esc(r.id)+'"')).join('');
   return '<article><header><span data-transfer-status="'+esc(r.status)+'">'+L(r.status)+'</span><small>'+esc(date(r.updated_at||r.created_at))+'</small></header>'+(r.withheld?'<p class="kx-transfer-note">'+L('withheld')+'</p>':'<dl><div><dt>'+L('quantity')+'</dt><dd>'+esc(r.selected_count)+'</dd></div><div><dt>'+L('available')+'</dt><dd>'+esc(r.available_count)+'</dd></div><div><dt>'+L('clubMember')+'</dt><dd>'+esc(r.source_counts.club_registration)+'</dd></div><div><dt>'+L('eventRegistration')+'</dt><dd>'+esc(r.source_counts.event_registration)+'</dd></div></dl>')+'<div class="row-actions">'+controls+'</div></article>';
  }).join(''):'<p class="kx-transfer-note">'+L('noProposals')+'</p>')+'</section>';
 }
 function coordination(){
  return data?.enabled&&releaseReady('federationCoordination')&&!pending&&!selection.size&&!decision?'<div class="row-actions">'+btn('coordination','coordinationOpen')+'</div>':'';
 }
 function renderRegistered(){
  if(side!=='federation'||!canSend()||!data.registered_participants.length)return '';
  return '<section class="kx-transfer-history"><h4>'+L('ownRegistered')+'</h4><p class="kx-transfer-note">'+L('ownRegisteredHelp')+'</p>'+data.registered_participants.map(r=>'<article><strong>'+esc(r.name)+'</strong><small>'+esc([r.discipline,r.category].filter(Boolean).join(' · '))+'</small></article>').join('')+'</section>';
 }
 function draw(){
  if(!current())return;
  if(pending&&(!actionReady(pending.action)||data?.withdrawals_only&&['submit','approve'].includes(pending.action))){pending=null;error='retry';}
  if(!canSend()){selection.clear();preview=false;if(decision&&!actionReady(decision.action))decision=null;}
  host.innerHTML=header()+message()+assistPanel()+modeToggle()+(!federationEventTransferVisible()?'<p role="status" class="kx-transfer-note">'+L('pendingActivation')+'</p>':pending?'<p class="kx-transfer-note">'+L('retry')+'</p>'+(data?.enabled||data?.withdrawals_only?pairHeading()+renderProposals(true):'')+'<div class="row-actions">'+btn('retry','retry',true)+btn('refresh-state','refresh')+'</div>':!pair?renderIndex():!data?'<div class="row-actions">'+btn('refresh-state','refresh')+btn('index','back')+'</div>':pairHeading()+(!canSend()&&!data.withdrawals_only?'<p class="kx-transfer-note">'+L('historyOnly')+'</p>':'')+(data.enabled||data.withdrawals_only?'<p class="kx-transfer-note">'+L('noNominal')+'</p>'+renderCandidates()+renderProposals()+renderRegistered()+'<p class="kx-transfer-note">'+L('communication')+'</p>'+coordination():'')+'<div class="row-actions">'+btn('refresh-state','refresh')+btn('index','back')+'</div>');
  const search=host.querySelector('[data-transfer-query]');search?.addEventListener('input',e=>{query=e.target.value;const cursor=e.target.selectionStart;draw();const q=host.querySelector('[data-transfer-query]');q?.focus();q?.setSelectionRange(cursor,cursor);});
  host.querySelectorAll('[data-transfer-candidate]').forEach(chk=>chk.addEventListener('change',()=>{if(!ready()||busy)return;const r=data?.candidates[Number(chk.dataset.transferCandidate)];if(!r)return;const k=candidateKey(r);if(chk.checked&&selection.size<100)selection.add(k);else if(!chk.checked)selection.delete(k);else chk.checked=false;const count=host.querySelector('[data-transfer-count]'),next=host.querySelector('[data-transfer-action="preview"]');if(count)count.textContent=copy('selected')+' '+selection.size+'/100';if(next)next.disabled=!selection.size;const check=host.querySelector('[data-assist-check="assistSelect"]');if(check){check.className=selection.size?'done':'pending';check.textContent=copy(selection.size?'assistVerified':'assistPending');}}));
  host.querySelectorAll('[data-transfer-action]').forEach(b=>b.onclick=()=>{
   if(!current()||busy)return;
   const action=b.dataset.transferAction;
   if(action==='assist-toggle'){assistOpen=!assistOpen;draw();return;}
   if(!ready())return;
   if(action==='coordination'){if(!data?.enabled||!releaseReady('federationCoordination')||pending||selection.size||decision)return;const exactPair=pair,valid=inScope;void import('./federation-coordination.js').then(m=>{if(ready()&&pair===exactPair&&data?.enabled){discardModalLayer(modal.wrap);if(valid())return m.openFederationCoordination({relationshipId:exactPair.relationship_id,side,subjectId,name:side==='club'?exactPair.federation_name:exactPair.club_name,isCurrent:valid});}});return;}
   if(action==='assist-next'){const target=host.querySelector(side==='club'?'.kx-transfer-selection':'.kx-transfer-history');target?.scrollIntoView?.({block:'nearest'});target?.querySelector('input,button')?.focus();return;}
   if((action==='history-mode'||action==='normal-mode')&&!pending){historyMode=action==='history-mode';offset=0;query='';return void loadIndex();}
   if(action==='retry'&&pending&&actionReady(pending.action)&&(data?.enabled!==false||data?.withdrawals_only)){pair=pending.pair;return void write(pending.action,pending.payload,pending.proposalId);}
   if(action==='refresh-state')return void loadState();
   if(pending)return;
   if(action==='index')return void loadIndex();
   if(action==='prev'){offset=Math.max(0,offset-limit);return void loadIndex();}
   if(action==='next'&&index?.has_more){offset+=limit;return void loadIndex();}
   if(action==='pair'){const r=index?.items[Number(b.dataset.pairIndex)];if(r)return void loadState(r);return;}
   if(!data?.enabled&&!data?.withdrawals_only)return;
   if(action==='edit'){preview=false;return draw();}
   if(action==='preview'&&canSend()&&data.can_submit){try{transferSelection(data.candidates,selection);preview=true;draw();}catch{error='invalid';draw();}return;}
   if(action==='send'&&canSend()&&side==='club'&&data.can_submit&&preview){try{return void write('submit',{selection:transferSelection(data.candidates,selection)});}catch{error='invalid';draw();return;}}
   if(action==='cancel-decision'){decision=null;return draw();}
   if(action==='confirm'&&decision){const row=data.proposals.find(x=>x.id===decision.id);if(actionReady(decision.action)&&transferAllows(data,side,row,decision.action))return void write(decision.action,{proposal_id:row.id,expected_revision:row.revision},row.id);return;}
   const row=data.proposals.find(x=>x.id===b.dataset.proposal);if(actionReady(action)&&transferAllows(data,side,row,action)){decision={id:row.id,action};draw();}
  });
 }
 if(!federationEventTransferVisible())draw();else await loadIndex();
}
