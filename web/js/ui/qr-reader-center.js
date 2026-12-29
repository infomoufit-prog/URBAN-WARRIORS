import {clubFederationSeal} from '../core/club-card-federation-seal-model.js';
import {clubFederationSealCopy as FS} from '../i18n/club-card-federation-seal-copy.js';
import {state} from '../core/state.js';
import {backend,client} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {releaseReady} from '../core/release-readiness.js';
import {qrReaderAvailable,qrReaderModes,qrReaderEventSlug,clubCardLookupAllowed} from '../core/qr-reader-center-model.js';
import {sportQrToken,sportControlUuid} from '../core/event-sport-control-model.js';
import {clubCardDate} from '../core/club-card-model.js';
import {credentialQrControls,bindCredentialQrReader} from './credential-qr-reader.js';
import {clubQrMemberCopy as M} from '../i18n/club-qr-member-copy.js';
import {qrReaderCenterCopy as C} from '../i18n/qr-reader-center-copy.js';
import {clubCardCopy as CC} from '../i18n/club-card-copy.js';
import {sportIdCopy as SID} from '../core/sport-id-model.js';
import {eventTicketCameraCopy as TC} from '../i18n/event-ticket-camera-copy.js';
import {usageWorkspaceContext} from './personal-navigation.js';
import {openDetail,discardModalLayer,card} from './components.js';
import {esc,money} from '../core/utils.js';
import {icon} from './icons.js';
const text=k=>esc(C(k));
const labels={sport_id:'sportId',club_card:'clubCard',event_ticket:'tickets'};
const help={sport_id:'sportHelp',club_card:'clubHelp',event_ticket:'ticketHelp'};
const clubEnabled=()=>releaseReady('privateClubCards')&&releaseReady('privateClubCardWithdrawals');

export function openQrReaderCenter({initialMode=null}={}){
 const captured=captureCommerceContext(),valid=()=>captured()&&qrReaderAvailable(state.session,usageWorkspaceContext()),modes=qrReaderModes(state.session,clubEnabled(),usageWorkspaceContext());
 if(!valid()||!modes.length)return;
 const modal=openDetail({title:C('title'),subtitle:C('intro'),width:'720px',closeMode:'back',body:`<div class="row-actions" role="group" aria-label="${text('title')}">${modes.map(mode=>`<button class="btn btn-ghost" type="button" aria-pressed="false" data-kx-qr-mode="${mode}">${icon(mode==='event_ticket'?'checkin':'idCard',{size:17})} ${text(labels[mode])}</button>`).join('')}</div><div data-kx-qr-content></div>`});
 modal.discard=()=>discardModalLayer(modal.wrap);
 const host=modal.wrap,content=host.querySelector('[data-kx-qr-content]');
 let epoch=0,mode=null,disposeReader=()=>{},busy=false;
 const live=()=>valid()&&host.isConnected;
 const current=ticket=>live()&&ticket===epoch;
 const available=type=>qrReaderModes(state.session,clubEnabled(),usageWorkspaceContext()).includes(type);
 function clear(){epoch++;disposeReader();disposeReader=()=>{};busy=false;content.replaceChildren();}
 host.addEventListener('kx:modal-before-close',clear,{once:true});
 document.addEventListener('visibilitychange',onVisibility);
 window.addEventListener('offline',onVisibility);
 function onVisibility(){if((document.hidden||!navigator.onLine)&&host.isConnected){clear();host.querySelectorAll('[data-kx-qr-mode]').forEach(x=>{x.setAttribute('aria-pressed','false');x.classList.remove('btn-primary');x.classList.add('btn-ghost');});mode=null;}}
 host.addEventListener('kx:modal-before-close',()=>{document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('offline',onVisibility);},{once:true});
 bindCommerceViewGuard(valid,modal);
 function credential(type,ticket){
  const controls=credentialQrControls(),club=state.session?.club_id;
  content.innerHTML=card(C(labels[type]),`<p>${type==='club_card'?esc(M('intro')):text(help[type])}</p><form data-kx-qr-check><label class="field"><span>${esc(CC('code'))}</span><input name="token" autocomplete="off" spellcheck="false" autocapitalize="off" maxlength="160" required></label><div class="row-actions"><button class="btn btn-primary" type="submit">${esc(CC('verify'))}</button></div>${controls||`<p>${text('noCamera')}</p>`}</form><p data-kx-qr-result role="status" aria-live="polite"></p><div data-kx-qr-member></div>`);
  const form=content.querySelector('form'),input=form.elements.token,submit=form.querySelector('button[type=submit]'),result=content.querySelector('[data-kx-qr-result]'),member=content.querySelector('[data-kx-qr-member]');
  const check=()=>current(ticket)&&available(type)&&navigator.onLine&&!document.hidden;
  disposeReader=bindCredentialQrReader(form,{method:type,input,submit,isCurrent:()=>current(ticket)&&available(type),canStart:()=>!busy,autoLookup:type==='club_card'});
  form.querySelector('[data-credential-start]')?.addEventListener('click',()=>{result.textContent='';member.replaceChildren();});
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(!check()||busy)return;
   const token=sportQrToken(type,type==='club_card'?input.value.trim().toLowerCase():input.value);input.value='';result.textContent='';member.replaceChildren();if(!token){result.textContent=CC('invalid');return;}
   busy=true;submit.disabled=true;result.textContent=CC('loading');form.dispatchEvent(new Event('kx-credential-ready'));
   try{
    let value,verified=false;
    if(type==='club_card'){
     const {clubCardAuthenticatedRpc}=await import('./club-card.js');
     const assertCurrent=()=>{if(!check()||!clubCardLookupAllowed(state.session)||state.session.club_id!==club)throw Error('QR_CONTEXT_CHANGED');};
     assertCurrent();value=await clubCardAuthenticatedRpc('kx_club_card_scan_member_20234',{p_club:club,p_token:token,p_role:state.session.rol},assertCurrent);assertCurrent();
     verified=value?.valid===true&&value.club_id===club&&value.state==='active'&&clubCardDate(value.expires_on);
    }else{
     value=await client.request('/rest/v1/rpc/kx_sport_id_verify_v1',{method:'POST',useAuth:false,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',timeoutMs:10000,body:JSON.stringify({p_token:token})},false);
     verified=value?.valid===true;
    }
    if(!check())return;
    result.textContent=verified?(type==='club_card'?CC('valid')+' · '+value.expires_on:SID('active')):CC('invalid');
    if(verified&&type==='club_card'&&sportControlUuid(value.member_id)&&typeof value.member_name==='string'&&value.member_state==='activo'){
     const f=value.finance, label=f&&['clear','overdue','pending'].includes(f.status)?M(f.status==='clear'?'accountClear':f.status):M('restricted');
     const safeAmount=n=>Number.isSafeInteger(n)&&n>=0?money(n/100):'—';
     const safeCount=n=>Number.isSafeInteger(n)&&n>=0?String(n):'—';
     member.innerHTML=card(M('member'),`<div class="detail-grid"><div><small>${esc(M('member'))}</small><h3>${esc(value.member_name)}</h3></div><div><small>${esc(M('noAdmission'))}</small><strong class="badge ${f?.status==='overdue'?'badge-danger':f?.status==='clear'?'badge-ok':'badge-neutral'}">${esc(label)}</strong></div>${f?.amounts_visible===true?`<div><small>${esc(M('overdueAmount'))}</small><strong>${esc(safeAmount(f.overdue_minor))}</strong></div><div><small>${esc(M('pendingAmount'))}</small><strong>${esc(safeAmount(f.pending_minor))}</strong></div><div><small>${esc(M('reported'))}</small><strong>${esc(safeCount(f.reported_count))}</strong></div>`:''}</div>${value.can_open_record===true&&['direccion','secretaria','coordinacion'].includes(state.session.rol)?`<button data-kx-qr-open-member type="button" class="btn btn-primary">${esc(M('record'))}</button>`:''}`);
     const seal=releaseReady('privateClubCardFederationSeal20238')?clubFederationSeal(value.federation_seal):null;
     if(seal){const panel=document.createElement('section');panel.dataset.kxQrFederationSeal='';panel.innerHTML=`<strong>${esc(FS(4)+' · '+seal.federation_name)}</strong><p>${esc(FS(6)+' '+seal.expires_on+' · '+FS(5))}</p>`;member.append(panel);}
     const button=member.querySelector('[data-kx-qr-open-member]');
     button?.addEventListener('click',async()=>{
      if(!check()||button.disabled)return;
      button.disabled=true;
      try{
       const {openMemberRecordFromQr}=await import('../modules/groups-members.js');
       if(!check())return;
       if(!await openMemberRecordFromQr(value.member_id,club,check)&&check())result.textContent=M('failed');
      }catch{if(check())result.textContent=M('failed');}
      finally{if(check())button.disabled=false;}
     });
    }

   }catch{if(check())result.textContent=C('unavailable');}
   finally{if(current(ticket)){busy=false;submit.disabled=false;form.dispatchEvent(new Event('kx-credential-ready'));}}
  });
 }
 async function tickets(ticket){
  content.innerHTML=card(C('tickets'),`<p>${text('ticketHelp')}</p><form data-kx-qr-event-form><label class="field"><span>${text('event')}</span><select name="event" disabled><option value="">${text('loading')}</option></select></label><p data-kx-qr-events-status role="status"></p><label class="field"><span>${text('eventLink')}</span><input name="link" type="url" autocomplete="off" maxlength="512" placeholder="https://kombax.es/?event=…"></label><p>${text('eventHelp')}</p><button class="btn btn-primary" type="submit" disabled>${text('openReader')}</button></form><p data-kx-qr-event-status role="status" aria-live="polite"></p>`);
  const form=content.querySelector('form'),select=form.elements.event,link=form.elements.link,status=content.querySelector('[data-kx-qr-event-status]'),loadStatus=content.querySelector('[data-kx-qr-events-status]'),submit=form.querySelector('button[type=submit]');
  form.addEventListener('submit',e=>e.preventDefault());
  const rows=new Map(),session=state.session,club=session.club_id,direct=usageWorkspaceContext()?.profileId;
  const context={type:club?'club':direct?'perfil_directo':null,id:club||direct||null};
  const check=()=>current(ticket)&&available('event_ticket')&&!document.hidden&&navigator.onLine;
  let events=[];
  try{if(context.id)events=await repos.kombaxEvents.myManagedEventsLifecycle(150,context);}catch{if(check())loadStatus.textContent=C('unavailable');}
  if(!check())return;
  for(const item of Array.isArray(events)?events:[]){if(!sportControlUuid(item?.id)||typeof item?.nombre!=='string')continue;rows.set(item.id,item.nombre); }
  select.replaceChildren(new Option(C('chooseEvent'),''));
  rows.forEach((value,id)=>select.add(new Option(value,id)));
  select.disabled=!rows.size;submit.disabled=false;if(!rows.size&&!loadStatus.textContent)loadStatus.textContent=C('none');
  select.addEventListener('change',()=>{if(select.value)link.value='';});link.addEventListener('input',()=>{if(link.value)select.value='';});
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(!check()||busy)return;
   busy=true;submit.disabled=true;status.textContent=C('loading');
   try{
    let eventId=select.value,eventName=rows.get(eventId);
    if(link.value.trim()){
     const slug=qrReaderEventSlug(link.value);if(!slug)throw Error('QR_EVENT_LINK_INVALID');
     const value=await backend.publicRpc('app_kombax_evento_slug_v253',{p_slug:slug});if(!check())return;
     eventId=value?.event?.id;eventName=value?.event?.nombre;
    }
    if(!sportControlUuid(eventId)||typeof eventName!=='string'||!check())throw Error('QR_EVENT_UNKNOWN');
    link.value='';select.value='';
    const {openTicketAccessReader}=await import('../modules/event-ticket-access-reader.js');if(!check())return;
    status.textContent='';
    await openTicketAccessReader({eventId,eventName,isLaunchCurrent:check,dashboardHtml:data=>`<section class="kx-ticket-dashboard"><article><small>${esc(TC('title'))}</small><strong>${Number.isSafeInteger(data?.used)?data.used:'—'}</strong></article></section>`});
   }catch{if(check())status.textContent=C('unavailable');}
   finally{if(ticket===epoch&&valid()){busy=false;submit.disabled=false;}}
  });
 }
 host.querySelectorAll('[data-kx-qr-mode]').forEach(button=>button.addEventListener('click',()=>{
  const selected=button.dataset.kxQrMode;if(!live()||!available(selected))return;
  clear();mode=selected;
  host.querySelectorAll('[data-kx-qr-mode]').forEach(x=>{x.setAttribute('aria-pressed',String(x===button));x.classList.toggle('btn-primary',x===button);x.classList.toggle('btn-ghost',x!==button);});
  if(mode==='event_ticket')void tickets(epoch);else credential(mode,epoch);
 }));
 if(modes.includes(initialMode))host.querySelector(`[data-kx-qr-mode="${initialMode}"]`)?.click();
 return modal;
}
