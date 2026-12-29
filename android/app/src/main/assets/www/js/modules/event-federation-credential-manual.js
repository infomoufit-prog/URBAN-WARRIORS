import {eventFedManualCopy as MC} from '../i18n/event-federation-credential-copy.js';
import {esc} from '../core/utils.js';
import {mountEventFedCredential} from '../ui/event-federation-credential.js';
import {eventSportControlScopedRpc} from '../core/event-sport-control-rpc.js';
import {sportControlUuid} from '../core/event-sport-control-model.js';
import {releaseReady} from '../core/release-readiness.js';
import {state} from '../core/state.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {openDetail} from '../ui/components.js';
export function openManualEventFederationCredential({eventId,registration,actorType,actorId,isCurrent=()=>false}={}){
 const actor=state.session?.id,context=captureCommerceContext({anchor:null});
 const available=()=>!!actor&&!state.session?.support_mode&&state.session?.id===actor&&context()&&isCurrent()&&releaseReady('eventFederationCredentialManual20239');
 if(!available()||![eventId,registration,actorId].every(sportControlUuid)||!['club','perfil_directo'].includes(actorType))return;
 if(!document.getElementById('kx-sport-control-css')){const style=document.createElement('link');style.id='kx-sport-control-css';style.rel='stylesheet';style.href='/css/kombax-event-sport-control.css';document.head.append(style);}
 const modal=openDetail({title:MC(0),subtitle:MC(1),body:'<p class="muted">'+esc(MC(3))+'</p><div class="kx-sc" data-event-manual-credential style="min-width:0;max-width:100%;overflow-wrap:anywhere"><p>'+esc(MC(2))+'</p></div>'});
 const live=()=>available()&&modal.wrap.isConnected;
 const assert=()=>{if(!live()||!navigator.onLine||document.hidden)throw Error('EVENT_CREDENTIAL_SCOPE');};
 const root=modal.wrap.querySelector('[data-event-manual-credential]');
 const dispose=mountEventFedCredential(root,{isCurrent:live,manualOnly:true,cameraEnabled:false,verify:(kind,token)=>eventSportControlScopedRpc('app_kx_event_federation_credential_manual_20239',{p_event:eventId,p_actor_type:actorType,p_actor_id:actorId,p_registration:registration,p_kind:kind,p_token:token},actor,assert)});
 modal.wrap.addEventListener('kx:modal-before-close',dispose,{once:true});bindCommerceViewGuard(available,modal);
}
