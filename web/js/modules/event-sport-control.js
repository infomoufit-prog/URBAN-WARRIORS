import {state} from '../core/state.js';
import {mountEventFedCredential} from '../ui/event-federation-credential.js';
import {eventSportControlScopedRpc} from '../core/event-sport-control-rpc.js';
import {releaseReady} from '../core/release-readiness.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {usageWorkspaceContext} from '../ui/personal-navigation.js';
import {esc} from '../core/utils.js';
import {openDetail} from '../ui/components.js';
import {eventSportControlCopy as C} from '../i18n/event-sport-control-copy.js';
import {createSportQrCamera} from '../core/event-sport-qr-camera.js';
import {sportControlUuid,sportQrToken,sportControlRow,sportControlRoster,sportControlReady} from '../core/event-sport-control-model.js';
export const sportControlEnabled=()=>releaseReady('eventSportControl');
export const sportControlConsentEnabled=()=>sportControlEnabled()&&releaseReady('eventSportControlWithdrawals');
export const sportControlCameraEnabled=scope=>sportControlConsentEnabled()&&releaseReady('eventSportCamera20212')&&(scope?.source!=='club_event'||releaseReady('privateClubCards')&&releaseReady('privateClubCardWithdrawals'));
export async function withdrawAllSportControlConsents(isCurrent=()=>true){const actor=state.session?.id,context=captureCommerceContext({anchor:null});const assert=()=>{if(!isCurrent()||!context()||!releaseReady('eventSportControlWithdrawals')||!actor||state.session.club_id||state.session.support_mode||!navigator.onLine)throw Error('SPORT_CONTROL_FORBIDDEN');};if(await eventSportControlScopedRpc('app_kx_event_sport_qr_withdraw_all_v1',{},actor,assert)!==true)throw Error('SPORT_CONTROL_UNCONFIRMED');return true;}
export function sportControlScope(scope){
 if(!sportControlEnabled()||!scope||!state.session?.id||state.session.support_mode||!sportControlUuid(scope.event)||!sportControlUuid(scope.actorId))return false;
 if(scope.actorType==='club')return state.session.club_id===scope.actorId&&!['alumno','familia'].includes(state.session.rol)&&['kombax_event','club_event'].includes(scope.source);
 return scope.source==='kombax_event'&&scope.actorType==='perfil_directo'&&!state.session.club_id&&usageWorkspaceContext()?.profileId===scope.actorId&&usageWorkspaceContext()?.verified===true;
}
function ensureStyle(){if(document.getElementById('kx-sport-control-css'))return;const el=document.createElement('link');el.id='kx-sport-control-css';el.rel='stylesheet';el.href='/css/kombax-event-sport-control.css';document.head.append(el);}
const label=k=>esc(C(k)),opts=(vals,current)=>vals.map(([v,k])=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+label(k)+'</option>').join('');
const reviewOptions=[['pending','pending'],['pass','pass'],['fail','fail'],['not_required','notRequired']];
const decisionOptions=[['pending','pending'],['apt','apt'],['not_apt','notApt']];
const badges=(v,good='pass')=>'<span class="kx-sc-badge" data-tone="'+(v===good||v==='not_required'?'good':v==='fail'||v==='not_apt'?'bad':'pending')+'">'+label(({pass:'pass',fail:'fail',not_required:'notRequired',apt:'apt',not_apt:'notApt'})[v]||'pending')+'</span>';
const kg=v=>v==null?label('unknown'):esc(String(v))+' '+label('kg');
const time=v=>v?esc(new Date(v).toLocaleString()):label('pending');
export async function openEventSportControl(scope,{onBack}={}){
 if(!sportControlScope(scope))return;
 ensureStyle();
 const context=captureCommerceContext({anchor:null});const modal=openDetail({title:C('title'),subtitle:C('subtitle'),width:'980px',body:'<div class="kx-sc" data-sc-host></div>'});
 const wrap=modal.wrap,host=wrap.querySelector('[data-sc-host]'),current=()=>context()&&sportControlScope(scope);
 const live=()=>current()&&wrap.isConnected;
 const actor=state.session.id,assert=()=>{if(!live()||offline||!navigator.onLine)throw Error('SPORT_CONTROL_CONTEXT_CHANGED');};
 const requestBase={p_source:scope.source,p_event:scope.event,p_actor_type:scope.actorType,p_actor_id:scope.actorId};
 let roster=null,selected=null,offset=0,busy=false,offline=!navigator.onLine,localCount=0,stale=false,camera=null,msg='',disposeFedCredential=()=>{};
 const stopCamera=()=>{const prior=camera;camera=null;prior?.stop();};
 const cameraStatus=code=>{if(!live())return;const el=host.querySelector('[data-sc-camera-status]');if(el){el.textContent=C(code);el.dataset.cameraState=code;}const opening=code==='cameraOpening'||code==='cameraActive'||code==='cameraMultiple';const start=host.querySelector('[data-sc-camera]'),stop=host.querySelector('[data-sc-camera-stop]');if(start)start.disabled=opening||busy||offline||stale;if(stop)stop.disabled=!opening;const input=host.querySelector('[name=sc-token]'),verify=host.querySelector('[data-sc-qr]');if(input)input.disabled=opening||busy||offline||stale;if(verify)verify.disabled=opening||busy||offline||stale;};
 const clearCameraInput=()=>{stopCamera();const token=host.querySelector('[name=sc-token]');if(token)token.value='';};
 const visibility=()=>{if(document.visibilityState!=='visible'){clearCameraInput();cameraStatus('cameraStopped');}};
 const clearSensitive=()=>{disposeFedCredential();disposeFedCredential=()=>{};stopCamera();host.querySelector('[name=sc-token]')?.setAttribute('value','');const q=host.querySelector('[name=sc-token]');if(q)q.value='';roster=null;selected=null;};
 const cleanup=()=>{clearSensitive();window.removeEventListener('offline',off);window.removeEventListener('online',on);window.removeEventListener('pagehide',clearCameraInput);document.removeEventListener('visibilitychange',visibility);localCount=0;};
 const off=()=>{if(!live())return;offline=true;stale=true;clearSensitive();msg=C('offline');paint();};
 const on=()=>{if(!live())return;offline=false;stale=true;msg=C('reconnect');paint();};
 bindCommerceViewGuard(current,modal);
 wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});const watcher=new MutationObserver(()=>{if(!live()){watcher.disconnect();cleanup();}});watcher.observe(document.body,{childList:true,subtree:true});
 window.addEventListener('offline',off);window.addEventListener('online',on);window.addEventListener('pagehide',clearCameraInput);document.addEventListener('visibilitychange',visibility);
 function paint(){
  if(!live())return;disposeFedCredential();disposeFedCredential=()=>{};stopCamera();
  const row=roster?.rows.find(x=>x.id===selected),can=!!(roster?.can_write&&!offline&&!busy&&!stale),disable=can?'':' disabled';
  const qrVisible=scope.source==='club_event'?releaseReady('privateClubCards'):sportControlConsentEnabled();
  const cameraVisible=qrVisible&&sportControlCameraEnabled(scope);
  host.innerHTML='<header class="kx-sc-top"><p>'+label('notMedical')+'</p><button type="button" class="btn btn-ghost" data-sc-refresh'+(busy||offline?' disabled':'')+'>'+label('refresh')+'</button></header>'+
   (offline||localCount?'<section class="kx-sc-local"><strong>'+label(offline?'offline':'reconnect')+'</strong><p>'+label('localOnly')+'</p><div>'+label('offlineCount')+': <b>'+localCount+'</b></div><div class="kx-sc-actions">'+(offline?'<button type="button" class="btn btn-primary" data-sc-tally>'+label('offlineAdd')+'</button>':'')+'<button type="button" class="btn btn-ghost" data-sc-clear>'+label('offlineReset')+'</button></div></section>':'')+
   '<p role="status" aria-live="polite" data-sc-status>'+esc(msg)+'</p>'+
   (roster&&!offline?'<div class="kx-sc-grid"><section class="kx-sc-list"><h3>'+label('select')+' · '+roster.total+'</h3>'+(!roster.can_write?'<p>'+label('closed')+'</p>':'')+(roster.rows.length?roster.rows.map(x=>'<button type="button" class="kx-sc-person" data-sc-select="'+esc(x.id)+'" aria-pressed="'+(x.id===selected)+'"><strong>'+esc(x.name)+'</strong><small>'+esc(x.category||'')+'</small><span class="kx-sc-badge" data-tone="'+(x.arrived_at?'good':'pending')+'">'+label(x.arrived_at?'arrived':'pending')+'</span>'+badges(x.decision,'apt')+'</button>').join(''):'<p>'+label('empty')+'</p>')+
   '<div class="kx-sc-actions"><button type="button" class="btn btn-ghost" data-sc-prev'+(!offset||busy?' disabled':'')+'>'+label('prev')+'</button><button type="button" class="btn btn-ghost" data-sc-next'+(!roster.has_more||busy?' disabled':'')+'>'+label('next')+'</button></div></section>'+
   (row?'<section class="kx-sc-detail"><h3>'+esc(row.name)+'</h3><div class="kx-sc-metrics"><article><small>'+label('arrival')+'</small><strong>'+time(row.arrived_at)+'</strong></article><article><small>'+label('declared')+'</small><strong>'+kg(row.declared_weight_kg)+'</strong></article><article><small>'+label('official')+'</small><strong>'+kg(row.official_weight_kg)+'</strong></article></div>'+
    (!row.arrived_at?'<section><button type="button" class="btn '+(qrVisible?'btn-ghost':'btn-primary')+'" data-sc-arrive'+disable+'>'+label('manualArrival')+'</button>'+(qrVisible?'<div class="kx-sc-fields"><label><span>'+label(scope.source==='club_event'?'clubCardArrival':'sportIdArrival')+'</span><input name="sc-token" type="password" maxlength="160" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="'+label('qrCode')+'"'+disable+'></label><p>'+label('qrHelp')+'</p>'+(cameraVisible?'<p>'+label('cameraPrivacy')+'</p><div class="kx-sc-camera-preview"><video hidden autoplay playsinline muted aria-hidden="true"></video></div><p data-sc-camera-status role="status" aria-live="polite"></p><div class="kx-sc-actions"><button type="button" class="btn btn-ghost" data-sc-camera'+disable+'>'+label('camera')+'</button><button type="button" class="btn btn-ghost" data-sc-camera-stop disabled>'+label('cameraStop')+'</button></div>':'')+'<div class="kx-sc-actions"><button type="button" class="btn btn-primary" data-sc-qr'+disable+'>'+label('verifyArrival')+'</button></div></div>':'')+'</section>':'')+
    (row.arrived_at&&row.official_weight_kg===null?'<section class="kx-sc-actions"><label><span>'+label('official')+'</span><input name="sc-weight" type="number" inputmode="decimal" min="15" max="300" step="0.01"'+disable+'></label><button type="button" class="btn btn-primary" data-sc-weigh'+disable+'>'+label('weigh')+'</button></section>':'')+
    (scope.source==='kombax_event'&&roster.federation_required&&can&&releaseReady('eventFederationCredential20239')?'<div data-event-fed-credential></div>':'')+'<section class="kx-sc-review"><p>'+label('licenseManual')+'</p>'+(!roster.classification_known?'<p class="kx-sc-badge" data-tone="pending">'+label('classPending')+'</p>':'')+(roster.federation_required?'<p class="kx-sc-badge" data-tone="'+(row.federation_license_ready?'good':'pending')+'">'+label(row.federation_license_ready?'fedVerified':'fedPending')+'</p>':'')+(roster.federation_required&&row.federation_policy_ready!==true&&!row.weight_outside?'<p class="kx-sc-badge" data-tone="pending">'+label('policyPending')+'</p>':'')+(row.decision_recorded==='apt'&&row.decision!=='apt'?'<p class="kx-sc-badge" data-tone="pending">'+label('previousApt')+'</p>':'')+
    '<label><span>'+label('license')+' '+badges(row.license_review)+'</span><select name="sc-license"'+disable+'>'+opts(roster.federation_required?reviewOptions.slice(0,3):reviewOptions,row.license_review)+'</select></label>'+
    '<label><span>'+label('weightReview')+' '+badges(row.weight_review)+'</span><select name="sc-weight-review"'+disable+'>'+opts(reviewOptions.slice(0,3).filter(x=>x[0]!=='pass'||row.official_weight_kg!==null&&!row.weight_outside),row.weight_review)+'</select></label>'+
    (row.weight_outside?'<p class="kx-sc-badge" data-tone="bad">'+label('outside')+'</p>':'')+
    '<label><span>'+label('documents')+' '+badges(row.document_review)+'</span><select name="sc-docs"'+disable+'>'+opts(roster.docs_required?reviewOptions.slice(0,3):reviewOptions,row.document_review)+'</select></label>'+
    '<label><span>'+label('incident')+'</span><select name="sc-incident"'+disable+'>'+opts([['none','none'],['identity','identity'],['license','license'],['weight','weightReview'],['documents','documents'],['other','other']],row.incident_code)+'</select></label><button type="button" class="btn btn-primary" data-sc-review'+disable+'>'+label('saveReview')+'</button></section>'+
    '<section class="kx-sc-review"><label><span>'+label('decision')+' '+badges(row.decision,'apt')+'</span><select name="sc-decision"'+disable+'>'+opts(decisionOptions.filter(x=>x[0]!=='apt'||sportControlReady(row,roster)),row.decision)+'</select></label>'+(!sportControlReady(row,roster)?'<small>'+label('reviewRequired')+'</small>':'')+'<button type="button" class="btn btn-primary" data-sc-decision'+disable+'>'+label('setDecision')+'</button></section></section>':'')+'</div>':'')+(onBack?'<button type="button" class="btn btn-ghost" data-sc-back>'+label('back')+'</button>':'');
  const el=k=>host.querySelector(k),value=k=>el('[name="'+k+'"]')?.value;
  el('[data-sc-refresh]')?.addEventListener('click',()=>load());
  el('[data-sc-tally]')?.addEventListener('click',()=>{if(live()&&offline){localCount=Math.min(9999,localCount+1);paint();}});
  el('[data-sc-clear]')?.addEventListener('click',()=>{localCount=0;paint();});
  el('[data-sc-back]')?.addEventListener('click',()=>{cleanup();modal.close?.();if(current())onBack?.();});
  host.querySelectorAll('[data-sc-select]').forEach(b=>b.onclick=()=>{if(!busy&&live()){selected=b.dataset.scSelect;paint();}});
  el('[data-sc-prev]')?.addEventListener('click',()=>{offset=Math.max(0,offset-40);selected=null;load();});
  el('[data-sc-next]')?.addEventListener('click',()=>{offset+=40;selected=null;load();});
  if(!row||!can)return;
  const fedHost=host.querySelector('[data-event-fed-credential]');if(fedHost){const context=()=>live()&&!offline&&!busy&&!stale&&selected===row.id&&fedHost.isConnected;disposeFedCredential=mountEventFedCredential(fedHost,{isCurrent:context,cameraEnabled:sportControlCameraEnabled(scope),verify:(kind,token)=>eventSportControlScopedRpc('app_kx_event_federation_credential_check_20239',{...requestBase,p_registration:row.id,p_kind:kind,p_token:token},actor,()=>{assert();if(!context())throw Error('SPORT_CONTROL_CONTEXT_CHANGED');})});}
  el('[data-sc-arrive]')?.addEventListener('click',()=>{if(window.confirm(C('confirmArrival')))mutate(row,'arrive',{method:'manual'});});
  el('[data-sc-qr]')?.addEventListener('click',()=>{const method=scope.source==='club_event'?'club_card':'sport_id',input=el('[name=sc-token]'),token=sportQrToken(method,input.value);input.value='';stopCamera();if(!token){msg=C('credentialUnavailable');paint();return;}if(window.confirm(C('confirmArrival')+'\n'+row.name))mutate(row,'arrive',{method,token});});
  el('[data-sc-camera]')?.addEventListener('click',()=>startCamera(row.id));
  el('[data-sc-camera-stop]')?.addEventListener('click',()=>{clearCameraInput();cameraStatus('cameraStopped');el('[data-sc-camera]')?.focus();});
  el('[name=sc-token]')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();el('[data-sc-qr]')?.click();}});
  el('[data-sc-weigh]')?.addEventListener('click',()=>{const raw=value('sc-weight');if(!/^[0-9]{2,3}(\.[0-9]{1,2})?$/.test(raw||'')||Number(raw)<15||Number(raw)>300){msg=C('uncertain');paint();return;}if(window.confirm(C('confirmWeight')))mutate(row,'weigh',{weight_kg:Number(raw)});});
  el('[data-sc-review]')?.addEventListener('click',()=>mutate(row,'review',{license_review:value('sc-license'),weight_review:value('sc-weight-review'),document_review:value('sc-docs'),incident_code:value('sc-incident')}));
  el('[data-sc-decision]')?.addEventListener('click',()=>{const decision=value('sc-decision');if(window.confirm(C('confirmDecision')))mutate(row,'decision',{decision});});
 }
 function startCamera(rosterId){
  if(!live()||offline||busy||stale||!navigator.onLine||!sportControlCameraEnabled(scope)||camera?.running||selected!==rosterId)return;
  clearCameraInput();const video=host.querySelector('video'),input=host.querySelector('[name=sc-token]');
  if(!video||!input)return;
  const method=scope.source==='club_event'?'club_card':'sport_id';
  // This controller owns only this registration/view. Never automatically submit
  // a decoded value, never transfer it into a different selected row.
  const scanner=createSportQrCamera({video,method,isCurrent:()=>live()&&!offline&&!busy&&!stale&&navigator.onLine&&selected===rosterId&&sportControlCameraEnabled(scope)&&video.isConnected&&camera===scanner,
   onState:cameraStatus,onCandidate:token=>{
    if(camera!==scanner||!live()||selected!==rosterId||offline||!navigator.onLine||!input.isConnected)return;
    input.value=token;cameraStatus('cameraRead');host.querySelector('[data-sc-qr]')?.focus();
   }});
  camera=scanner;void scanner.start();
 }
 async function load(){
  if(!live()||offline||busy)return;busy=true;msg='';paint();
  try{const response=await eventSportControlScopedRpc('app_kx_event_sport_roster_v1',{...requestBase,p_limit:40,p_offset:offset},actor,assert);
   if(!live()||offline)return;const next=sportControlRoster(response,scope);if(!next)throw Error();roster=next;stale=false;if(!roster.rows.some(r=>r.id===selected))selected=roster.rows[0]?.id||null;
  }catch{if(live()){clearSensitive();msg=C('unavailable');stale=true;}}finally{busy=false;if(live())paint();}
 }
 async function mutate(row,action,payload){
  if(!live()||offline||busy||stale||!roster?.can_write)return;
  busy=true;msg='';paint();
  try{const res=await eventSportControlScopedRpc('app_kx_event_sport_control_v1',{...requestBase,p_registration:row.id,p_action:action,p_expected_revision:row.revision,p_request_key:crypto.randomUUID(),p_payload:payload},actor,assert);
   if(!live()||offline)return;
   if(res?.ok===false&&res.error==='credential_unavailable'){msg=C('credentialUnavailable');return;}
   const next=sportControlRow(res?.row);if(res?.ok!==true||!next||next.id!==row.id||next.revision!==row.revision+1||roster.federation_required&&next.decision==='apt'&&(next.federation_policy_ready!==true||next.federation_apt_ready!==true))throw Error();
   roster={...roster,rows:roster.rows.map(x=>x.id===row.id?next:x)};msg=C('saved');
  }catch{if(live()){stale=true;msg=C('uncertain');}}finally{busy=false;if(live())paint();}
 }
 paint();if(!offline)await load();
}

export async function openSportControlConsent({event,registration,profile}){
 if(!sportControlConsentEnabled()||!sportControlUuid(event)||!sportControlUuid(registration)||!sportControlUuid(profile)||state.session?.support_mode||state.session?.club_id||usageWorkspaceContext()?.profileId!==profile||!navigator.onLine)return;
 ensureStyle();const context=captureCommerceContext({anchor:null});const modal=openDetail({title:C('consentTitle'),subtitle:C('subtitle'),width:'640px',body:'<div class="kx-sc" data-sc-consent></div>'});const host=modal.wrap.querySelector('[data-sc-consent]'),valid=()=>context()&&usageWorkspaceContext()?.profileId===profile&&!state.session?.club_id;
 const live=()=>valid()&&modal.wrap.isConnected;bindCommerceViewGuard(valid,modal);let snapshot=null,busy=false;
 const args={p_event:event,p_registration:registration,p_profile:profile},actor=state.session.id,assert=()=>{if(!live()||!navigator.onLine||!sportControlConsentEnabled())throw Error('SPORT_CONTROL_CONTEXT_CHANGED');};
 const paint=msg=>{if(!live())return;host.innerHTML='<p>'+label('consentBody')+'</p><p role="status">'+esc(msg||C(snapshot?.granted?'consentOn':'consentOff'))+'</p><div class="kx-sc-actions">'+(snapshot?.can_grant&&!snapshot.granted?'<button type="button" class="btn btn-primary" data-sc-grant>'+label('grant')+'</button>':'')+(snapshot?.can_withdraw?'<button type="button" class="btn btn-ghost" data-sc-withdraw>'+label('withdraw')+'</button>':'')+'</div>';for(const action of ['grant','withdraw'])host.querySelector('[data-sc-'+action+']')?.addEventListener('click',()=>{if(live()&&!busy&&navigator.onLine&&window.confirm(C(action==='grant'?'consentConfirm':'withdrawConfirm')))void call(action);});};
 const call=async action=>{if(!live()||busy||!navigator.onLine)return;busy=true;try{const v=await eventSportControlScopedRpc('app_kx_event_sport_qr_consent_v1',{...args,p_action:action,p_expected_revision:action==='read'?null:snapshot.revision,p_policy:action==='grant'?'event-sport-id-qr-v1':null},actor,assert);if(!live())return;if(!Number.isInteger(v?.revision)||typeof v.granted!=='boolean'||typeof v.can_grant!=='boolean'||typeof v.can_withdraw!=='boolean')throw Error();snapshot=v;paint(action==='read'?'':C('saved'));}catch{snapshot=null;paint(C('unavailable'));}finally{busy=false;}};
 await call('read');
}
