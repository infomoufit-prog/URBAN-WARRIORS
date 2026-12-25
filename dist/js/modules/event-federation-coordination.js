import {eventPublicationCopy as ep} from '../i18n/event-publication-copy.js';
import {eventPublicationAvailable,openEventPublication} from './event-publication.js';
import {state} from '../core/state.js';
import {repos} from '../core/repositories.js';
import {transferId} from '../core/federation-event-transfer-model.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {eventOrganizerScope,clubInternalEventAllowed} from '../core/event-creation-model.js';
import {usageWorkspaceContext} from '../ui/personal-navigation.js';
import {releaseReady} from '../core/release-readiness.js';
import {eventModelRpc} from '../core/event-model-rpc.js';
import {openDetail,discardModalLayer} from '../ui/components.js';
import {esc} from '../core/utils.js';
import {eventFederationCoordinationCopy as copy} from '../i18n/event-federation-coordination-copy.js';
const statuses=new Set(['pending','accepted','rejected','withdrawn','cancelled','stale']);
const actions=['accept','reject','withdraw','cancel'];
const L=k=>esc(copy(k));
export const eventFederationCoordinationAvailable=()=>releaseReady('eventFederationCoordination');
export async function openEventFederationCoordination({eventId=null,subjectType,subjectId,name='',isCurrent=()=>true}={}){
 const active=()=>{const x=eventOrganizerScope(state.session,usageWorkspaceContext());return x?.type===subjectType&&String(x?.id)===String(subjectId)&&(!state.session.club_id||(clubInternalEventAllowed(state.session)&&['direccion','coordinacion','secretaria'].includes(state.session.rol)));};
 if(!eventFederationCoordinationAvailable()||!active()||!transferId(subjectId)||eventId&&!transferId(eventId))return;
 const initialEvent=eventId,actorId=state.session.id,valid=captureCommerceContext(),inScope=()=>valid()&&active()&&isCurrent()&&eventFederationCoordinationAvailable();
 const modal=openDetail({title:copy('title'),subtitle:name,width:'900px',closeMode:'back',body:'<section class="kx-event-create-choice" aria-live="polite"></section>'});
 const host=modal.wrap.querySelector('section'),current=()=>inScope()&&modal.wrap.isConnected;
 bindCommerceViewGuard(inScope,{wrap:modal.wrap,discard:()=>discardModalLayer(modal.wrap)});
 let items=[],offset=0,more=false,data=null,pending=null,busy=false,error='',notice='',targets=[];
 const rpc=(action,payload={},id=eventId)=>eventModelRpc({p_event_id:id,p_subject_type:subjectType,p_subject_id:subjectId,p_action:action,p_payload:payload},actorId,current,'app_kx_event_federation_coord_v1');
 const exact=o=>o&&o.subject_type===subjectType&&o.subject_id===subjectId;
 const stateExact=o=>exact(o)&&o.event_id===eventId&&typeof o.enabled==='boolean'&&typeof o.can_request_aval==='boolean'&&typeof o.can_invite_club==='boolean'&&Array.isArray(o.invitations)&&o.invitations.every(r=>transferId(r.id)&&transferId(r.target_id)&&['aval','club_participation'].includes(r.kind)&&statuses.has(r.status)&&Number.isInteger(r.revision)&&r.revision>0&&actions.every(a=>typeof r['can_'+a]==='boolean'));
 async function read(append=false){
  if(!current()||busy)return;busy=true;error='';notice='';draw();
  try{if(eventId){const out=await rpc('state');if(!stateExact(out))throw Error('scope');data=out;
      if(data.enabled&&(data.can_request_aval||data.can_invite_club)){const [f,c]=await Promise.all([data.can_request_aval?repos.federationLicenses.directory('',100):[],data.can_invite_club?repos.kombaxSocial.directory('',50):[]]);if(!current())return;targets=[...(Array.isArray(f)?f:[]).filter(r=>transferId(r.id)).map(r=>({kind:'aval',id:r.id,name:r.nombre_publico||r.name||r.nombre||r.id})),...(Array.isArray(c)?c:[]).filter(r=>r.perfil_tipo==='club'&&transferId(r.club_id)).map(r=>({kind:'club',id:r.club_id,name:r.nombre_publico||r.club_id}))];}
      else targets=[];
    }else{const out=await rpc('index',{limit:30,offset:append?offset:0},null);if(!exact(out)||!Array.isArray(out.items)||out.items.some(r=>!transferId(r.event_id)))throw Error('scope');items=append?[...items,...out.items]:out.items;offset=items.length;more=out.has_more===true;}
  }catch{if(current()){data=null;error=copy('error');}}finally{busy=false;if(current())draw();}
 }
 function draw(){
  if(!current())return;
  const btn=(act,label,attrs='')=>`<button type="button" class="btn btn-ghost" data-act="${act}" ${attrs} ${busy?'disabled':''}>${L(label)}</button>`;
  const msg=`${error?`<p role="alert">${esc(error)}</p>`:''}${notice?`<p role="status">${esc(notice)}</p>`:''}`;
  if(pending){host.innerHTML=`<p>${L('privacy')}</p>${msg}<strong>${L('confirm')} · ${L(pending.label)} · ${esc(pending.name)}</strong><div class="row-actions">${btn('confirm','confirm')}${btn('dismiss','back')}</div>`;}
  else if(!eventId){host.innerHTML=`<p>${L('privacy')}</p>${msg}<div class="kx-event-create-grid">${items.map(r=>`<article><strong>${esc(r.name||r.event_id)}</strong><small>${L(r.status)}</small>${btn('event','select','data-id="'+esc(r.event_id)+'"')}</article>`).join('')||'<p>'+L('empty')+'</p>'}</div>${more?btn('more','more'):''}${btn('refresh','refresh')}`;}
  else {const option=(kind)=>targets.filter(r=>r.kind===kind).map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');host.innerHTML=`<p>${L('privacy')}</p>${msg}${data?`${data.event_class==='federated'?`<strong>${L(data.publication_ready===true?'ready':'notReady')}</strong>${data.publication_ready!==true&&Array.isArray(data.publication_blockers)?`<ul>${data.publication_blockers.filter(x=>['officials_unverified','insurance_review_required','license_policy_unverified','aval_required','registered_license_unverified','audience_required'].includes(x)).map(x=>`<li>${esc(ep(x))}</li>`).join('')}</ul>`:''}`:''}<div class="kx-event-create-grid">${data.invitations.map(r=>`<article><strong>${esc(r.target_name||r.target_id)}</strong><small>${L(r.status)}</small>${r.capacity!=null?`<span>${L('capacity')}: ${esc(r.capacity)}</span>`:''}${r.responsible_confirmed===true?`<span>${L('responsible')}</span>`:''}<div class="row-actions">${actions.filter(a=>r['can_'+a]).map(a=>btn(a,a==='accept'?'approve':a,'data-id="'+esc(r.id)+'"')).join('')}</div></article>`).join('')||'<p>'+L('empty')+'</p>'}</div>${data.enabled&&data.can_request_aval?`<label>${L('request')}<select id="kx-coord-fed"><option value="">${L('select')}</option>${option('aval')}</select></label>${btn('request_aval','request')}`:''}${data.enabled&&data.can_invite_club?`<label>${L('invite')}<select id="kx-coord-club"><option value="">${L('select')}</option>${option('club')}</select></label><label>${L('capacity')}<input id="kx-coord-cap" type="number" min="1" max="1000" value="10"></label>${btn('invite_club','invite')}`:''}`:''}<div class="row-actions">${!initialEvent?btn('back','back'):''}${btn('refresh','refresh')}</div>`;}
  if(data?.event_class==='federated'&&data.enabled&&eventPublicationAvailable()&&!pending)host.insertAdjacentHTML('beforeend',`<button type="button" class="btn btn-primary" id="kx-coord-publication">${esc(ep('title'))}</button>`);
  host.querySelector('#kx-coord-publication')?.addEventListener('click',()=>{if(current())void openEventPublication({eventId,subjectType,subjectId,name,isCurrent:inScope});});
  host.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>void click(b.dataset.act,b.dataset.id));
 }
 async function click(action,id){
  if(!current()||busy)return;
  if(action==='refresh'||action==='more')return read(action==='more');
  if(action==='back'){eventId=null;data=null;return read();}
  if(action==='event'&&items.some(r=>r.event_id===id)){eventId=id;return read();}
  if(action==='dismiss'){pending=null;error='';return read();}
  if(action==='confirm'&&pending){const snapshot=pending;busy=true;draw();try{const out=await rpc(snapshot.action,snapshot.payload);if(!stateExact(out)||out.receipt?.request_id!==snapshot.payload.request_id||out.receipt?.operation!==snapshot.action||!transferId(out.receipt?.invitation_id)||snapshot.payload.invitation_id&&(out.receipt.invitation_id!==snapshot.payload.invitation_id||out.receipt.revision!==snapshot.payload.expected_revision+1))throw Error('unverified');data=out;pending=null;error='';notice=copy('registered');}catch{if(current())error=copy('error');}finally{busy=false;if(current())draw();}return;}
  if(!data||pending)return;
  const row=data.invitations.find(r=>r.id===id);
  if(actions.includes(action)&&row?.['can_'+action]===true)pending={action,label:action==='accept'?'approve':action,name:row.target_name,payload:{request_id:crypto.randomUUID(),invitation_id:row.id,expected_revision:row.revision}};
  else if(action==='request_aval'&&data.enabled&&data.can_request_aval){const t=targets.find(r=>r.kind==='aval'&&r.id===host.querySelector('#kx-coord-fed')?.value);if(t)pending={action,label:'request',name:t.name,payload:{request_id:crypto.randomUUID(),target_id:t.id}};}
  else if(action==='invite_club'&&data.enabled&&data.can_invite_club){const t=targets.find(r=>r.kind==='club'&&r.id===host.querySelector('#kx-coord-club')?.value),capacity=Number(host.querySelector('#kx-coord-cap')?.value);if(t&&Number.isInteger(capacity)&&capacity>=1&&capacity<=1000)pending={action,label:'invite',name:t.name,payload:{request_id:crypto.randomUUID(),target_id:t.id,capacity}};}
  draw();
 }
 await read();
}
