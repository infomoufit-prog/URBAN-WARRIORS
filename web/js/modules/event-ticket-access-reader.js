import {state} from '../core/state.js';
import {releaseReady} from '../core/release-readiness.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {createSportQrCamera} from '../core/event-sport-qr-camera.js';
import {sportControlUuid} from '../core/event-sport-control-model.js';
import {ticketCheckinRequest,ticketCheckinOutcome} from '../core/event-ticket-camera-model.js';
import {ticketCameraScopedRpc} from '../core/event-ticket-camera-rpc.js';
import {eventTicketCameraCopy as C} from '../i18n/event-ticket-camera-copy.js';
import {eventSportControlCopy as SC} from '../i18n/event-sport-control-copy.js';
import {esc} from '../core/utils.js';
import {openDetail,toast,discardModalLayer} from '../ui/components.js';
import {icon} from '../ui/icons.js';
const label=k=>esc(C(k));
export async function openTicketAccessReader({eventId,eventName,dashboardHtml,isLaunchCurrent=()=>true}){
 const actor=state.session?.id,valid=captureCommerceContext();
 if(!actor||!sportControlUuid(eventId)||!valid()||!isLaunchCurrent()||!navigator.onLine){toast(C('offline'),'warning');return;}
 const initial=()=>{if(!valid()||!isLaunchCurrent()||!navigator.onLine)throw Error('TICKET_CONTEXT_CHANGED');};
 const rpc=(name,args,guard=initial)=>ticketCameraScopedRpc(name,args,actor,guard);
 let access;try{access=await rpc('app_kombax_event_ticket_access_status_r6252',{p_event_id:eventId});}catch{if(valid()&&isLaunchCurrent())toast(C('denied'),'warning');return;}
 if(!valid()||!isLaunchCurrent())return;if(access?.can_checkin!==true){toast(C('denied'),'warning');return;}
 let dashboard=null;try{dashboard=await rpc('app_kombax_event_ticket_dashboard_r6252',{p_event_id:eventId});}catch{}
 if(!valid()||!isLaunchCurrent())return;
 const allowCamera=releaseReady('eventTicketCamera20212'),modal=openDetail({title:C('title'),subtitle:eventName,width:'900px',className:'kx-event-checkin-modal',body:`<div data-checkin-dashboard>${dashboard?dashboardHtml(dashboard):''}</div><section class="kx-checkin-reader"><div class="kx-checkin-camera" data-checkin-camera hidden><video id="kx-checkin-video" playsinline muted hidden></video><div class="kx-checkin-frame"><span></span><small>${label('focus')}</small></div></div><div class="kx-checkin-controls"><p>${label('instructions')}</p><label><span>${label('manual')}</span><input id="kx-checkin-code" autocomplete="off" maxlength="160" spellcheck="false" autocapitalize="off" placeholder="KXEVT:… / KXT-… / KXFREE:…"></label><div><button type="button" class="btn btn-primary" id="kx-checkin-manual">${label('confirm')}</button>${allowCamera?`<button type="button" class="btn btn-ghost" id="kx-checkin-camera-start">${label('start')}</button><button type="button" class="btn btn-ghost" id="kx-checkin-camera-stop" disabled>${esc(SC('cameraStop'))}</button>`:''}</div><p role="status" id="kx-checkin-status">${allowCamera?label('privacy'):''}</p></div></section><div id="kx-checkin-result" aria-live="assertive"></div>`});
 modal.discard=()=>discardModalLayer(modal.wrap);
 const host=modal.wrap,q=s=>host.querySelector(s),video=q('#kx-checkin-video'),cameraWrap=q('[data-checkin-camera]'),input=q('#kx-checkin-code'),confirm=q('#kx-checkin-manual'),start=q('#kx-checkin-camera-start'),stop=q('#kx-checkin-camera-stop'),status=q('#kx-checkin-status'),result=q('#kx-checkin-result'),dash=q('[data-checkin-dashboard]');
 const live=()=>valid()&&host.isConnected;
 const assert=()=>{if(!live()||!navigator.onLine||document.hidden)throw Error('TICKET_CONTEXT_CHANGED');};
 let scanner=null,busy=false,closed=false,observer=null,mutationEpoch=0,recoveryNeeded=false;
 function ui(){const blocked=busy||!navigator.onLine||document.hidden||!live();input.disabled=blocked;confirm.disabled=blocked||!!scanner?.running||!input.value.trim();if(start)start.disabled=blocked||!!scanner?.running;if(stop)stop.disabled=!scanner?.running;cameraWrap.hidden=!scanner?.running;host.querySelector('.kx-checkin-reader')?.classList.toggle('camera-active',!!scanner?.running);}
 function clear(){input.value='';ui();}
 function stopScan(){const s=scanner;scanner=null;s?.stop();cameraWrap.hidden=true;ui();}
 function setResult(outcome,data={}){if(!live())return;const tone=outcome==='valid'?'ok':outcome==='already_used'?'warn':'danger';const detail=outcome==='invalid'&&data.reason==='FREE_CHECKIN_NOT_OPEN'?C('scanWindow'):'';result.innerHTML=`<section class="kx-checkin-result ${tone}"><span>${icon(tone==='ok'?'checkCircle':'alert',{size:28})}</span><div><strong>${label(outcome)}</strong>${detail?`<p>${esc(detail)}</p>`:''}${['valid','already_used','refunded','cancelled'].includes(outcome)&&typeof data.ticket_code==='string'?`<small>${esc(data.ticket_code.slice(0,80))}</small>`:''}</div></section>`;}
 function resetForVisibility(){if(document.hidden||!navigator.onLine||!host.isConnected){if(busy)recoveryNeeded=true;mutationEpoch++;stopScan();clear();result.replaceChildren();if(!navigator.onLine)status.textContent=C('offline');}else{if(recoveryNeeded&&live()){recoveryNeeded=false;setResult('uncertain');status.textContent='';}ui();}}
 function cleanup(){if(closed)return;closed=true;mutationEpoch++;stopScan();clear();result.replaceChildren();observer?.disconnect();document.removeEventListener('visibilitychange',resetForVisibility);window.removeEventListener('offline',resetForVisibility);window.removeEventListener('online',resetForVisibility);window.removeEventListener('pagehide',cleanup);}
 host.addEventListener('kx:modal-before-close',cleanup,{once:true});document.addEventListener('visibilitychange',resetForVisibility);window.addEventListener('offline',resetForVisibility);window.addEventListener('online',resetForVisibility);window.addEventListener('pagehide',cleanup,{once:true});
 observer=new MutationObserver(()=>{if(!live())cleanup();});observer.observe(document.body,{childList:true,subtree:true});bindCommerceViewGuard(valid,modal);
 async function register(){
  if(!live()||busy||!navigator.onLine||document.hidden)return;
  const request=ticketCheckinRequest(eventId,input.value);stopScan();clear();result.replaceChildren();if(!request){setResult('invalid');return;}
  busy=true;recoveryNeeded=false;const epoch=++mutationEpoch;status.textContent=C('checking');ui();
  try{const response=await rpc(request.name,request.args,assert);if(!live()||epoch!==mutationEpoch)return;const outcome=ticketCheckinOutcome(response,request.free);setResult(outcome,response);status.textContent='';if(start)start.textContent=C('next');
   const fresh=await rpc('app_kombax_event_ticket_dashboard_r6252',{p_event_id:eventId},assert).catch(()=>null);if(fresh&&live()&&epoch===mutationEpoch)dash.innerHTML=dashboardHtml(fresh);
  }catch{if(live()&&epoch===mutationEpoch){setResult('uncertain');status.textContent='';}}finally{busy=false;if(live())ui();}
 }
 function activate(){
  if(!allowCamera||!releaseReady('eventTicketCamera20212')||!live()||busy||scanner?.running||!navigator.onLine||document.hidden)return;
  stopScan();clear();result.replaceChildren();const instance=createSportQrCamera({video,method:'event_ticket',isCurrent:()=>!closed&&live()&&scanner===instance&&releaseReady('eventTicketCamera20212')&&navigator.onLine&&!document.hidden,onState:code=>{if(scanner!==instance||!live())return;status.textContent=code==='cameraRead'?C('read'):SC(code);ui();},onCandidate:token=>{if(scanner!==instance||!live()||busy||!navigator.onLine||document.hidden)return;input.value=token;status.textContent=C('read');ui();confirm.focus();}});
  scanner=instance;void instance.start();ui();
 }
 input.addEventListener('input',ui);input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!confirm.disabled)void register();}});confirm.addEventListener('click',()=>void register());start?.addEventListener('click',activate);stop?.addEventListener('click',()=>{stopScan();clear();status.textContent=SC('cameraStopped');});ui();
}
