import {eventFedCredentialCopy as C} from '../i18n/event-federation-credential-copy.js';
import {eventSportControlCopy as SC} from '../i18n/event-sport-control-copy.js';
import {federationEventQrToken,federationEventCredentialDto,eventSealIssuerDto} from '../core/event-federation-credential-model.js';
import {createSportQrCamera} from '../core/event-sport-qr-camera.js';
import {esc} from '../core/utils.js';
import {client} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
const issuerMethods=new Set(['kx_federation_event_seal_recognitions_20239','kx_federation_event_seal_recognize_20239']);
export async function eventFederationRecognitionRpc(name,args,guard){
 if(!issuerMethods.has(name)||typeof guard!=='function')throw Error('EVENT_CREDENTIAL_SCOPE');
 guard();const actor=client.session?.user?.id;if(!actor||!client.session?.access_token)throw Error('EVENT_CREDENTIAL_SCOPE');
 await client.fresh();guard();if(client.session?.user?.id!==actor||!client.session?.access_token)throw Error('EVENT_CREDENTIAL_SCOPE');
 const response=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+client.session.access_token},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 guard();if(!response.ok)throw Error('EVENT_CREDENTIAL_UNCONFIRMED');const value=await response.json();guard();return value;
}
export function mountEventFedCredential(root,{isCurrent,verify,cameraEnabled=false}){
 let disposed=false,busy=false,camera=null,epoch=0;
 const live=()=>!disposed&&root.isConnected&&isCurrent()&&releaseReady('eventFederationCredential20239')&&navigator.onLine&&!document.hidden;
 if(!live())return ()=>{};
 root.innerHTML='<section class="kx-sc-review" data-fed-event-check><h3>'+esc(C(0))+'</h3><p>'+esc(C(1))+'</p><label><span>'+esc(C(0))+'</span><select data-fed-event-kind><option value="federation_card">'+esc(C(2))+'</option><option value="club_seal">'+esc(C(3))+'</option></select></label><label><span>'+esc(C(4))+'</span><input data-fed-event-token autocomplete="off" spellcheck="false" maxlength="160"></label><div class="kx-sc-actions"><button type="button" class="btn btn-primary" data-fed-event-verify>'+esc(C(5))+'</button>'+(cameraEnabled?'<button type="button" class="btn btn-ghost" data-fed-event-camera>'+esc(SC('camera'))+'</button><button type="button" class="btn btn-ghost" data-fed-event-stop>'+esc(SC('cameraStop'))+'</button>':'')+'</div><video data-fed-event-video hidden playsinline muted style="width:100%;max-height:180px"></video><p role="status" data-fed-event-camera-status></p><div role="status" data-fed-event-result></div></section>';
 const mode=root.querySelector('[data-fed-event-kind]'),input=root.querySelector('[data-fed-event-token]'),button=root.querySelector('[data-fed-event-verify]'),result=root.querySelector('[data-fed-event-result]'),video=root.querySelector('video'),cameraState=root.querySelector('[data-fed-event-camera-status]');
 const stop=()=>{camera?.stop();camera=null;};const clear=()=>{epoch++;stop();input.value='';result.replaceChildren();};
 mode.onchange=clear;
 root.querySelector('[data-fed-event-camera]')?.addEventListener('click',()=>{if(!live()||busy||camera?.running)return;clear();const m=mode.value;const scanner=createSportQrCamera({video,method:m==='club_seal'?'club_card':'federation_card',isCurrent:()=>live()&&!busy&&camera===scanner&&mode.value===m,onState:k=>{if(live())cameraState.textContent=SC(k);},onCandidate:t=>{if(live()&&mode.value===m){input.value=t;button.focus();}}});camera=scanner;void scanner.start();});
 root.querySelector('[data-fed-event-stop]')?.addEventListener('click',()=>{stop();input.value='';});
 button.onclick=async()=>{if(!live()||busy)return;stop();const kind=mode.value,t=federationEventQrToken(kind,input.value);input.value='';result.replaceChildren();if(!t){result.textContent=C(6);return;}const ticket=++epoch;busy=true;mode.disabled=button.disabled=true;try{const value=federationEventCredentialDto(await verify(kind,t),kind);if(!live()||epoch!==ticket)return;if(!value){result.textContent=C(6);return;}result.innerHTML='<strong>'+esc(C(7))+' · '+esc(value.federation_name)+'</strong><p>'+esc(C(8))+' '+esc(value.expires_on)+'</p><p>'+esc(C(9))+' · '+esc(value.discipline)+' · '+esc(value.category)+'</p>'+(value.slug?'<a class="btn btn-ghost" rel="noopener noreferrer" target="_blank" href="/directorio-deportivo.html?carnet='+encodeURIComponent(value.slug)+'">'+esc(C(10))+'</a>':'');}catch{if(live()&&epoch===ticket)result.textContent=C(6);}finally{busy=false;if(live()){mode.disabled=button.disabled=false;}}};
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();button.click();}};
 const clearOnHidden=()=>{if(document.hidden||!navigator.onLine)clear();else if(live()&&!busy){mode.disabled=button.disabled=false;}};document.addEventListener('visibilitychange',clearOnHidden);window.addEventListener('offline',clearOnHidden);
 return ()=>{disposed=true;clear();document.removeEventListener('visibilitychange',clearOnHidden);window.removeEventListener('offline',clearOnHidden);root.replaceChildren();};
}
export async function mountIssuerEventRecognition(root,{federation,license,isCurrent,rpc}){
 const live=()=>root.isConnected&&isCurrent()&&releaseReady('eventFederationCredential20239');
 const guard=()=>{if(!live())throw Error('EVENT_CREDENTIAL_SCOPE');};const args={p_federation:federation,p_license:license};
 let busy=false;
 const read=async()=>eventSealIssuerDto(await rpc('kx_federation_event_seal_recognitions_20239',args,guard),federation,license);
 function render(v,message=''){if(!live())return;root.innerHTML='<section class="kxfc-consent"><h3>'+esc(C(11))+'</h3><p>'+esc(C(12))+'</p><p role="status">'+esc(message)+'</p>'+v.items.map((row,i)=>'<article data-event-seal-row="'+i+'"><strong>'+esc(row.event_name)+'</strong><p>'+esc(C(({missing:17,approved:18,revoked:19,stale:20})[row.state]))+'</p>'+(row.can_approve||row.can_revoke?'<label><input type="checkbox" data-event-seal-confirm> '+esc(C(15))+'</label><div class="kxfc-actions">'+(row.can_approve?'<button class="btn btn-primary" data-event-seal-action="approve" disabled>'+esc(C(13))+'</button>':'')+(row.can_revoke?'<button class="btn btn-ghost" data-event-seal-action="revoke" disabled>'+esc(C(14))+'</button>':'')+'</div>':'')+'</article>').join('')+(v.items.length?'':'<p>'+esc(C(16))+'</p>')+'</section>';
 for(const el of root.querySelectorAll('[data-event-seal-row]')){const row=v.items[Number(el.dataset.eventSealRow)],check=el.querySelector('[data-event-seal-confirm]');if(!row||!check)continue;check.onchange=()=>el.querySelectorAll('button').forEach(b=>b.disabled=busy||!check.checked);
 for(const b of el.querySelectorAll('[data-event-seal-action]'))b.onclick=async()=>{const action=b.dataset.eventSealAction,expected=action==='approve'?'approved':'revoked';if(!live()||busy||!check.checked||!(action==='approve'?row.can_approve:row.can_revoke))return;busy=true;root.querySelectorAll('input,button').forEach(x=>x.disabled=true);try{const result=await rpc('kx_federation_event_seal_recognize_20239',{...args,p_event:row.event_id,p_registration:row.registration_id,p_seal:row.seal_id,p_revision:row.revision,p_action:action,p_confirm:true},guard);guard();const fresh=await read();guard();const matched=fresh?.items.find(x=>x.event_id===row.event_id&&x.registration_id===row.registration_id&&x.seal_id===row.seal_id);if(result?.event_id!==row.event_id||result.registration_id!==row.registration_id||result.seal_id!==row.seal_id||result.revision!==row.revision+1||result.state!==expected||matched?.revision!==result.revision||matched.state!==expected)throw Error();busy=false;render(fresh,C(action==='approve'?18:19));}catch{busy=false;if(live()){try{const fresh=await read();if(fresh&&live())render(fresh,C(21));else if(live())root.textContent=C(21);}catch{if(live())root.textContent=C(21);}}}};}
 }
 try{const v=await read();if(live()&&v)render(v);}catch{if(live())root.textContent=C(21);}
}
