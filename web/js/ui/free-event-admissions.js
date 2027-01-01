import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {eventComplianceDiagnostic,eventComplianceStatusMarkup,eventComplianceLabel,openEventCompliance} from './event-compliance.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {esc,humanError} from '../core/utils.js';
import {openDetail,openForm,toast} from './components.js';
import {qrSvg} from '../modules/kombax-event-visuals.js';
import {sportIdUuid} from '../core/sport-id-model.js';
import {t} from '../i18n/index.js';
const C=k=>t(['events','freeAdmission',k].join('.'));
const rpc=(name,event)=>backend.globalReadRpc(name,{p_event:event});
const w=(name,event,payload={},guard=null)=>backend.globalWriteRpc(name,{p_event:event,...payload},guard);
const statusLabel=v=>C(v==='used'?'used':v==='cancelled'?'cancelled':'active');
const code=token=>'KXFREE:'+token;
const current=()=>state.session?.id||null;
const live=id=>current()===id&&!state.session?.support_mode;
const freeError=e=>{const s=String(e?.message||'');return s.includes('FREE_EVENT_REQUIREMENTS')?C('requirements'):s.includes('FREE_ADULT_REQUIRED')?C('adult'):s.includes('FREE_SOLD_OUT')?C('soldOut'):s.includes('FREE_CAPACITY_RESERVED')?C('capacityReserved'):s.includes('FREE_EVENT_SEPARATE_INVENTORY')?C('separate'):humanError(e)||C('unavailable');};
export async function checkFreeAdmissionCode(eventId,raw){
 const value=String(raw||'').trim();
 if(!/^KXFREE:/i.test(value))return null;
 const token=value.slice(7);if(!sportIdUuid(eventId)||!sportIdUuid(token))return {outcome:'invalid',message:C('unavailable')};
 const r=await w('kx_free_event_checkin_v1',eventId,{p_token:token});
 return {...r,message:r?.reason==='FREE_CHECKIN_NOT_OPEN'?C('scanWindow'):r?.outcome==='valid'?C('checkedIn'):r?.outcome==='already_used'?C('used'):r?.outcome==='cancelled'?C('cancelled'):C('unavailable')};
}
export async function openFreeEventManager(event){
 const id=current(),scope=captureCommerceContext();if(!id||!sportIdUuid(event?.id)||!live(id)||!scope())return;
 try{
  const [s,diagnostic]=await Promise.all([rpc('kx_free_event_manager_v1',event.id),eventComplianceDiagnostic(event,scope)]);if(!live(id)||!scope())return;
  const {wrap,close}=openDetail({title:C('title'),subtitle:event.nombre||'KOMBAX Events',width:'720px',body:'<p>'+esc(C('separate'))+'</p><p>'+esc(C('requirements'))+'</p>'+eventComplianceStatusMarkup(diagnostic)+'<div class="kx-ticket-manager-summary"><article><small>'+esc(C('reserved'))+'</small><strong>'+Number(s?.reserved||0)+'</strong></article><article><small>'+esc(C('used'))+'</small><strong>'+Number(s?.used||0)+'</strong></article><article><small>'+esc(C('capacity'))+'</small><strong>'+Number(s?.capacity||0)+'</strong></article></div><p role="status">'+esc(s?.ready===true?(s?.enabled?C('enabled'):C('disabled')):C('blockedRequirements'))+'</p><div class="row-actions">'+(s?.ready?'<button type="button" class="btn btn-primary" data-kx-free-config>'+esc(C('configure'))+'</button>':'')+'<button type="button" class="btn btn-ghost" data-kx-event-compliance>'+esc(eventComplianceLabel())+'</button>'+(s?.enabled?'<button type="button" class="btn btn-ghost" data-kx-free-stop>'+esc(C('disable'))+'</button>':'')+'</div>'});
  wrap.querySelector('[data-kx-event-compliance]')?.addEventListener('click',()=>{if(!live(id)||!scope()||!wrap.isConnected)return;close?.();void openEventCompliance(event,{isCurrent:scope,onDone:()=>openFreeEventManager(event)});});
  wrap.querySelector('[data-kx-free-config]')?.addEventListener('click',()=>{if(!live(id)||!scope()||!wrap.isConnected)return;close?.();openForm({title:C('configure'),subtitle:C('separate'),fields:[{name:'label',label:C('category'),required:true,maxLength:90,value:s.label||C('title')},{name:'capacity',label:C('capacity'),type:'number',required:true,min:'1',max:String(s.max_capacity),step:'1',value:s.capacity||s.max_capacity},{name:'confirm',type:'checkbox',label:C('confirmEnable'),required:true,value:false}],submitText:C('configure'),onSubmit:async v=>{if(!live(id)||!scope()||v.confirm!==true)throw Error(C('confirmEnable'));try{await w('kx_free_event_configure_v1',event.id,{p_enabled:true,p_capacity:Number(v.capacity),p_label:String(v.label).trim()},scope);toast(C('enabled'));}catch(e){throw Error(freeError(e));}}});});
  wrap.querySelector('[data-kx-free-stop]')?.addEventListener('click',()=>{if(!live(id)||!scope()||!wrap.isConnected)return;close?.();openForm({title:C('disable'),subtitle:C('disableNote'),fields:[{name:'confirm',type:'checkbox',label:C('disable'),required:true,value:false}],submitText:C('disable'),onSubmit:async v=>{if(!live(id)||!scope()||v.confirm!==true)throw Error(C('disableNote'));await w('kx_free_event_configure_v1',event.id,{p_enabled:false,p_capacity:null,p_label:null},scope);toast(C('disabled'));}});});
 }catch(e){if(live(id))toast(freeError(e),'error');}
}
export async function mountFreeEventAdmissions(root,event){
 if(!root?.isConnected||!sportIdUuid(event?.id))return;
 const id=current();try{
  const s=await backend.publicRpc('kx_free_event_info_v1',{p_event:event.id});if(!root.isConnected||current()!==id||!s?.enabled)return;
  root.querySelector('[data-kx-free-entry]')?.remove();
  const section=document.createElement('section');section.className='card kx-event-experience-card';section.dataset.kxFreeEntry='1';
  const remaining=Math.max(0,Number(s.remaining)||0);
  section.innerHTML='<strong>'+esc(C('title'))+' · 0 €</strong><p>'+esc(s.label)+'</p><p>'+esc(C('remaining'))+': '+remaining+'</p><small>'+esc(C('onePerAccount'))+'</small><div class="row-actions">'+(id?'<button type="button" class="btn btn-primary" data-kx-free-reserve '+(remaining?'':'disabled')+'>'+esc(remaining?C('reserve'):C('soldOut'))+'</button>':'<button type="button" class="btn btn-ghost" data-kx-free-login>'+esc(C('login'))+'</button>')+'</div>';
  const anchor=root.querySelector('#kx-event-info');if(anchor)anchor.insertAdjacentElement('afterend',section);else (root.querySelector('.detail-modal-body')||root).append(section);
  section.querySelector('[data-kx-free-login]')?.addEventListener('click',()=>{const enter=root.querySelector('#kx-public-enter,[data-explorer-engage]');if(enter)enter.click();else toast(C('login'),'warning');});
  section.querySelector('[data-kx-free-reserve]')?.addEventListener('click',()=>{if(!live(id))return;openForm({title:C('reserve'),subtitle:event.nombre+' · 0 €',fields:[{name:'confirm',type:'checkbox',label:C('confirmReserve'),required:true,value:false}],submitText:C('reserve'),onSubmit:async v=>{if(!live(id)||v.confirm!==true)throw Error(C('confirmReserve'));try{const x=await w('kx_free_event_reserve_v1',event.id);if(!sportIdUuid(x?.token))throw Error(C('unavailable'));toast(C('reservedMessage'));if(root.isConnected){section.remove();void mountFreeEventAdmissions(root,event);}}catch(e){throw Error(freeError(e));}}});});
 }catch{/* No free availability is shown when its authoritative lookup fails. */}
}
function ticketMarkup(r){const valid=r?.valid===true&&r.status==='active'&&sportIdUuid(r.token);return '<article class="card kx-ticket-order"><strong>'+esc(r.event_name||'KOMBAX Events')+'</strong><p>'+esc(r.label||C('title'))+' · 0 € · '+esc(statusLabel(r.status))+'</p>'+(r.start_at?'<small>'+esc(String(r.start_at).slice(0,10))+'</small>':'')+(valid?'<div style="width:160px;max-width:100%;margin:12px auto">'+qrSvg(code(r.token),{size:320,margin:4})+'</div><code style="overflow-wrap:anywhere">'+esc(code(r.token))+'</code>':'')+'<div class="row-actions">'+(valid?'<button type="button" class="btn btn-ghost" data-kx-free-print="'+esc(r.id)+'">'+esc(C('print'))+'</button>':'')+(r.status==='active'?'<button type="button" class="btn btn-ghost" data-kx-free-cancel="'+esc(r.id)+'">'+esc(C('cancel'))+'</button>':'')+'</div></article>';}
async function printFree(r,owner){
 const popup=window.open('','_blank','width=620,height=760');if(!popup){toast(C('popup'),'warning');return;}popup.opener=null;
 try{const rows=await backend.globalReadRpc('kx_free_event_mine_v1',{});const fresh=Array.isArray(rows)?rows.find(x=>x.id===r.id):null;if(!live(owner)||!fresh?.valid||fresh.token!==r.token)throw Error(C('unavailable'));
 const d=popup.document;d.open();d.write('<!doctype html><meta charset="utf-8"><title>KOMBAX Events</title><style>@page{size:A4;margin:16mm}body{font:16px Arial;color:#111;background:#fff}.ticket{border:2px solid #222;border-radius:12px;width:90mm;padding:8mm;overflow-wrap:anywhere}svg{width:45mm;height:45mm;display:block;margin:10mm auto}small{display:block}</style><main class="ticket"><h1>KOMBAX EVENTS</h1><h2>'+esc(fresh.event_name||'KOMBAX Events')+'</h2><p>'+esc(fresh.label||C('title'))+' · 0 €</p><p>'+esc(String(fresh.start_at||'').slice(0,10))+'</p>'+qrSvg(code(fresh.token),{size:320,margin:4})+'<small>'+esc(code(fresh.token))+'</small><p>'+esc(C('onePerAccount'))+'</p></main>');d.close();popup.focus();popup.print();
 }catch(e){popup.close();toast(freeError(e),'error');}
}
export async function mountFreeEventWallet(root){
 const id=current();if(!root?.isConnected||!id||!live(id))return;
 try{const rows=await backend.globalReadRpc('kx_free_event_mine_v1',{});if(!root.isConnected||!live(id)||!Array.isArray(rows)||!rows.length)return;
 root.querySelector('[data-kx-free-wallet]')?.remove();
 const section=document.createElement('section');section.dataset.kxFreeWallet='1';section.innerHTML='<h3>'+esc(C('title'))+'</h3>'+rows.filter(r=>sportIdUuid(r.id)).map(ticketMarkup).join('');
 const body=root.querySelector('.detail-modal-body')||root;body.querySelector('.empty-state')?.remove();body.prepend(section);
 section.querySelectorAll('[data-kx-free-print]').forEach(b=>b.onclick=()=>{const r=rows.find(x=>x.id===b.dataset.kxFreePrint);if(r&&live(id))void printFree(r,id);});
 section.querySelectorAll('[data-kx-free-cancel]').forEach(b=>b.onclick=()=>{const r=rows.find(x=>x.id===b.dataset.kxFreeCancel);if(!r||!live(id))return;openForm({title:C('cancel'),subtitle:C('cancelNote'),fields:[{name:'confirm',type:'checkbox',label:C('cancel'),required:true,value:false}],submitText:C('cancel'),onSubmit:async v=>{if(!live(id)||v.confirm!==true)throw Error(C('cancelNote'));await w('kx_free_event_cancel_v1',r.event_id);section.remove();void mountFreeEventWallet(root);toast(C('cancelled'));}});});
 }catch(e){if(live(id))toast(freeError(e),'warning');}
}
