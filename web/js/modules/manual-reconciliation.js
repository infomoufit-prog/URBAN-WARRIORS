import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {releaseReady} from '../core/release-readiness.js';
import {canUseClubChargeShortcut} from '../core/kombax-quick-access.js';
import {esc,money,dateFmt} from '../core/utils.js';
import {collectionCopy as C} from '../i18n/oneoff-collection-copy.js';
import {financeWorkspaceCopy as W} from '../i18n/finance-workspace-copy.js';
import {manualReconciliationCopy as L} from '../i18n/manual-reconciliation-copy.js';
import {openForm,closeModal} from '../ui/components.js';
import {bindFinanceModal} from './finance-navigation-layout.js';
const PAGE=20,states=['open','paid','all'],sources=['oneoff','counter'],due=['pending','scheduled','overdue','paid'];
export const reconciliationAllowed=()=>releaseReady('manualReconciliation')&&canUseClubChargeShortcut(state.session);
export const manualReconciliationHost=()=>reconciliationAllowed()?'<section id="kx-manual-reconciliation" class="card kx-manual-reconciliation" aria-live="polite"></section>':'';
const labelState=(r)=>C(r.status==='reported'&&r.due_status==='pending'?'reported':r.due_status);
const mayConfirm=r=>r.status!=='paid'&&r.due_status!=='scheduled'&&['pending','reported'].includes(r.status)&&sources.includes(r.source);
const escMoney=v=>money(Number(v)/100);
const ref=v=>v==null||v===''?'—':String(v);
export function mountManualReconciliation(root,{active=()=>true}={}){
 if(!root||!reconciliationAllowed())return ()=>{};
 const session=state.session,club=session.club_id,key=accountContextKey(session);
 let filter='open',offset=0,seq=0,disposed=false,dialog=null,confirming=false,feedback='';
 const valid=()=>!disposed&&root.isConnected&&active()&&state.session===session&&key===accountContextKey(state.session)&&reconciliationAllowed();
 const guard=()=>{if(!valid())throw Error('KOMBAX_CONTEXT_CHANGED')};
 const observe=new MutationObserver(()=>{if(!root.isConnected)dispose()});
 const dispose=()=>{
  if(disposed)return;disposed=true;seq++;observe.disconnect();window.removeEventListener(accountContextChanged,dispose);
  root.replaceChildren();
  // The dialog belongs to this queue, including any nested modal it spawned.
  if(dialog){dialog.replaceChildren();closeModal();dialog=null;}
 };
 window.addEventListener(accountContextChanged,dispose);
 observe.observe(document.body,{childList:true,subtree:true});
 const read=async()=>{
  guard();const requestedState=filter,requestedOffset=offset;
  const response=await backend.readRpc('app_kx_manual_reconciliation_v2',{p_club:club,p_state:requestedState,p_limit:PAGE,p_offset:requestedOffset});
  guard();if(requestedState!==filter||requestedOffset!==offset)throw Error('FINANCE_RECONCILIATION_STALE');
  if(!response||response.club_id!==club||response.basis!=='manual_collection_reconciliation'||response.state!==requestedState||!Array.isArray(response.rows)||!Number.isSafeInteger(response.total)||response.total<0||response.rows.length>Math.min(PAGE,Math.max(0,response.total-requestedOffset)))throw Error('FINANCE_RECONCILIATION_RESULT');
  const rows=response.rows;
  if(rows.some(r=>!r||!sources.includes(r.source)||!['cash','bank_transfer'].includes(r.method)||r.source==='counter'&&r.method!=='bank_transfer'||!due.includes(r.due_status)||!['pending','reported','paid'].includes(r.status)||r.source==='counter'&&r.status==='reported'||(r.status==='paid')!==(r.due_status==='paid')||requestedState==='open'&&r.status==='paid'||requestedState==='paid'&&r.status!=='paid'||!Number.isSafeInteger(Number(r.amount_minor))||Number(r.amount_minor)<=0||typeof r.id!=='string'||!r.id))throw Error('FINANCE_RECONCILIATION_RESULT');
  return response;
 };
 const displayFeedback=(message,error=false)=>{if(!valid())return;const el=root.querySelector('[data-reconcile-feedback]');if(el){el.setAttribute('role',error?'alert':'status');el.textContent=message;el.hidden=false;}};
 const confirm=async row=>{
  if(confirming||dialog||!valid())return;confirming=true;
  try{
   guard();const opener=document.activeElement,hasParent=!!document.getElementById('modal-layer');
   const fresh=(await read()).rows.find(x=>x.id===row.id&&x.source===row.source);
   if(!fresh||!mayConfirm(fresh)||String(fresh.amount_minor)!==String(row.amount_minor)||fresh.status!==row.status||fresh.method!==row.method)throw Error('FINANCE_RECONCILIATION_STALE');
   const {wrap}=openForm({title:fresh.method==='cash'?C('confirm'):L('check'),subtitle:[fresh.buyer_name,fresh.concept,escMoney(fresh.amount_minor)].filter(Boolean).join(' · '),fields:[
    ...(fresh.method==='bank_transfer'?[{name:'reference',label:L('bankRef'),required:true,maxLength:120}]:[]),
    {name:'confirmed',label:fresh.method==='cash'?C('received'):L('confirmedCheck'),type:'checkbox',value:false,full:true}
   ],submitText:C('confirm'),formatError:e=>/FINANCE_TRANSFER_REFERENCE_ALREADY_USED/.test(String(e?.code||e?.message||e))?L('duplicate'):/FINANCE_RECONCILIATION_STALE|KOMBAX_CONTEXT_CHANGED/.test(String(e?.message||e))?L('changed'):/FINANCE_RECONCILIATION_CONFIRM_REQUIRED/.test(String(e?.message||e))?(fresh.method==='cash'?C('received'):L('required')):L('error'),onSubmit:async values=>{
    guard();const reference=String(values.reference||'').trim();if(values.confirmed!==true||fresh.method==='bank_transfer'&&(reference.length<3||reference.length>120))throw Error('FINANCE_RECONCILIATION_CONFIRM_REQUIRED');
    // Re-fetch is not a settlement proof. The manager must independently check the bank.
    const latest=(await read()).rows.find(x=>x.id===fresh.id&&x.source===fresh.source);
    if(!latest||!mayConfirm(latest)||String(latest.amount_minor)!==String(fresh.amount_minor)||latest.status!==fresh.status||latest.method!==fresh.method)throw Error('FINANCE_RECONCILIATION_STALE');
    guard();
    if(latest.source==='oneoff')await backend.writeRpc('app_kx_collection_action_v1',{p_club_id:club,p_id:latest.id,p_action:'confirm',p_confirm:true,p_reference:latest.method==='cash'?null:reference});
    else if(latest.source==='counter')await backend.writeRpc('app_kx_counter_transfer_verify_r282',{p_club_id:club,p_sale_id:latest.id,p_bank_reference:reference});
    else throw Error('FINANCE_RECONCILIATION_STALE');
    guard();feedback=latest.method==='cash'?C('done'):L('registered');await draw();
   }});dialog=wrap;wrap.addEventListener('kx:modal-before-close',()=>{if(dialog===wrap)dialog=null},{once:true});bindFinanceModal({wrap,opener,hasParent});
  }catch(e){displayFeedback(L('changed'),true)}finally{confirming=false;}
 };
 async function draw(){
  const localSeq=++seq;if(!valid())return;
  root.innerHTML=`<h3>${esc(L('title'))}</h3><p>${esc(L('notice'))}</p><p role="status">${esc(C('loading'))}</p>`;
  try{
   const data=await read();if(!valid()||seq!==localSeq)return;
   const rows=data.rows;
   root.innerHTML=`<h3>${esc(L('title'))}</h3><p>${esc(L('notice'))}</p><p data-reconcile-feedback role="status" ${feedback?'':'hidden'}>${esc(feedback)}</p><div class="kx-reconcile-filters" role="group">${states.map(s=>`<button class="btn btn-ghost" type="button" data-reconcile-filter="${s}" aria-pressed="${s===filter}">${esc(L(s))}</button>`).join('')}<button class="btn btn-ghost" type="button" data-reconcile-refresh>${esc(C('refresh'))}</button></div><div class="kx-reconcile-list">${rows.map((r,i)=>`<article class="card kx-reconcile-row"><header><strong data-user-content>${esc(r.buyer_name||'—')}</strong><b>${esc(escMoney(r.amount_minor))}</b></header><p data-user-content>${esc(r.concept||'—')}</p><small>${esc(r.source==='oneoff'?W('oneoff'):L('counter'))} · ${esc(C(r.method))} · ${esc(labelState(r))} · ${esc(dateFmt(r.paid_at||r.due_on||r.created_at))}</small>${r.method==='bank_transfer'?`<dl><div><dt>${esc(L('declared'))}</dt><dd data-user-content>${esc(ref(r.declared_reference))}</dd></div><div><dt>${esc(L('confirmed'))}</dt><dd data-user-content>${esc(ref(r.confirmed_reference))}</dd></div></dl>`:''}${mayConfirm(r)?`<button class="btn btn-ghost" type="button" data-reconcile-confirm="${i}">${esc(r.method==='cash'?C('confirm'):L('check'))}</button>`:''}</article>`).join('')||`<p>${esc(L('empty'))}</p>`}</div><div class="kx-reconcile-filters"><span>${esc(L('records'))}: ${Number(data.total)}</span><button class="btn btn-ghost" type="button" data-reconcile-prev ${offset===0?'disabled':''}>${esc(L('previous'))}</button><button class="btn btn-ghost" type="button" data-reconcile-next ${offset+PAGE>=Number(data.total)?'disabled':''}>${esc(L('next'))}</button></div>`;
   feedback='';root.querySelectorAll('[data-reconcile-filter]').forEach(b=>b.onclick=()=>{if(!valid())return;filter=b.dataset.reconcileFilter;offset=0;void draw()});
   root.querySelector('[data-reconcile-refresh]').onclick=()=>void draw();
   root.querySelector('[data-reconcile-prev]').onclick=()=>{if(valid()){offset=Math.max(0,offset-PAGE);void draw()}};
   root.querySelector('[data-reconcile-next]').onclick=()=>{if(valid()&&offset+PAGE<Number(data.total)){offset+=PAGE;void draw()}};
   root.querySelectorAll('[data-reconcile-confirm]').forEach(b=>b.onclick=()=>{if(valid())void confirm(rows[Number(b.dataset.reconcileConfirm)])});
  }catch(e){if(valid()&&seq===localSeq){root.innerHTML=`<h3>${esc(L('title'))}</h3><p role="alert">${esc(L('unavailable'))}</p><button class="btn btn-ghost" data-reconcile-retry type="button">${esc(C('refresh'))}</button>`;root.querySelector('[data-reconcile-retry]').onclick=()=>void draw()}}
 }
 void draw();
 return dispose;
}
