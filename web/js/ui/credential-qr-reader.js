import {createSportQrCamera} from '../core/event-sport-qr-camera.js';
import {releaseReady} from '../core/release-readiness.js';
import {eventSportControlCopy as SC} from '../i18n/event-sport-control-copy.js';
import {esc} from '../core/utils.js';

const enabled=()=>releaseReady('credentialCamera20233');
export function credentialQrControls(){
 if(!enabled())return '';
 return `<fieldset class="kx-credential-reader" data-credential-reader><legend>${esc(SC('camera'))}</legend><p>${esc(SC('cameraPrivacy'))}</p><video data-credential-video playsinline muted hidden style="width:100%;max-width:320px;max-height:38vh;object-fit:contain"></video><div class="kxcc-actions"><button type="button" class="btn btn-ghost" data-credential-start>${esc(SC('camera'))}</button><button type="button" class="btn btn-ghost" data-credential-stop disabled>${esc(SC('cameraStop'))}</button></div><p role="status" data-credential-status aria-live="polite"></p></fieldset>`;
}
// Decoder receives camera pixels only on an explicit click. No credential RPC
// or navigation is executed by default. Only the explicit private member lookup
// may request its read-only submit automatically after one valid decoded code.
export function bindCredentialQrReader(form,{method,input,submit,isCurrent,canStart=()=>true,autoLookup=false}){
 const host=form?.querySelector('[data-credential-reader]');
 if(!host||!input||!submit||!enabled()||!['sport_id','club_card'].includes(method))return ()=>{};
 const video=host.querySelector('video'),start=host.querySelector('[data-credential-start]'),stop=host.querySelector('[data-credential-stop]'),status=host.querySelector('[data-credential-status]');
 let scanner=null,closed=false;
 const live=()=>!closed&&form.isConnected&&isCurrent()&&enabled();
 const ui=()=>{start.disabled=!!scanner?.running||!live()||!navigator.onLine||document.hidden||submit.disabled||!canStart();stop.disabled=!scanner?.running;input.readOnly=!!scanner?.running;};
 const clear=()=>{input.value='';};
 const halt=()=>{const old=scanner;scanner=null;old?.stop();clear();ui();};
 const visibility=()=>{if(document.hidden||!navigator.onLine)halt();else ui();};
 const dispose=()=>{if(closed)return;closed=true;halt();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('offline',visibility);window.removeEventListener('online',visibility);window.removeEventListener('pagehide',dispose);window.removeEventListener('hashchange',halt);window.removeEventListener('popstate',halt);form.removeEventListener('submit',beforeSubmit,true);form.removeEventListener('kx-credential-ready',ui);observer.disconnect();};
 const beforeSubmit=e=>{if(scanner?.running){e.preventDefault();e.stopImmediatePropagation();return;}const old=scanner;scanner=null;old?.stop();ui();};
 const observer=new MutationObserver(()=>{if(!live())dispose();else ui();});observer.observe(document.body,{childList:true,subtree:true});
 start.addEventListener('click',()=>{if(start.disabled||!live()||!canStart())return;halt();status.textContent='';const instance=createSportQrCamera({video,method,isCurrent:()=>live()&&scanner===instance&&canStart(),onState:code=>{if(scanner!==instance||!live())return;status.textContent=code==='cameraRead'?'QR ✓':SC(code);ui();},onCandidate:value=>{if(scanner!==instance||!live()||document.hidden||!navigator.onLine||!canStart())return;input.value=value;ui();if(method==='club_card'&&autoLookup===true&&!submit.disabled)form.requestSubmit(submit);else submit.focus();}});scanner=instance;void instance.start();ui();});
 stop.addEventListener('click',()=>{halt();status.textContent=SC('cameraStopped');});
 document.addEventListener('visibilitychange',visibility);window.addEventListener('offline',visibility);window.addEventListener('online',visibility);window.addEventListener('pagehide',dispose,{once:true});window.addEventListener('hashchange',halt);window.addEventListener('popstate',halt);form.addEventListener('submit',beforeSubmit,true);form.addEventListener('kx-credential-ready',ui);ui();
 return dispose;
}
