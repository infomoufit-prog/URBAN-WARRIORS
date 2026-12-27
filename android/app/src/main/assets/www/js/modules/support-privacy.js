import {clubCardPhotoPrivacyMarkup,bindClubCardPhotoPrivacy} from '../ui/club-card-photo-onboarding-privacy.js';
import {eventSportControlCopy as SC} from '../i18n/event-sport-control-copy.js';
import {supportPrivacyCopy as P} from '../i18n/support-privacy-copy.js';
import {clubCardCopy} from '../i18n/club-card-copy.js';
import {accountContextKey,accountContextChanged,createContextClock} from '../core/account-context.js';
import {releaseReady} from '../core/release-readiness.js';
import {client} from '../core/backend.js';
import { repos } from '../core/repositories.js';
import { state } from '../core/state.js';
import { esc, dtFmt } from '../core/utils.js';
import { card, quickRow, openDetail, discardModalLayer, toast, setError } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { openCustomerOperationsCenter } from './customer-operations.js';
import {usageWorkspaceContext,workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {sportIdPhotoPrivacyAccount,sportIdPhotoPrivacyMarkup,bindSportIdPhotoPrivacy} from '../ui/sport-id-portrait-privacy.js';

export const SUPPORT_EMAIL='soporte@kombax.es';

const SUBJECT_LABEL={club:'club',direct_profile:'perfil KOMBAX',account:'cuenta'};
const SCOPE_LABEL={
  'support.read':'Consultar configuración y datos necesarios para soporte',
  'support.write':'Aplicar correcciones autorizadas',
  'finance.read':'Consultar Finanzas',
  'documents.read':'Consultar documentos privados',
  'minors.read':'Consultar datos de menores'
};
const statusTone=s=>s==='active'?'ok':s==='claimed'?'warn':'neutral';
const statusLabel=s=>({active:'Disponible',claimed:'En uso',revoked:'Revocado',expired:'Caducado'})[s]||s;

export function supportContactMarkup({compact=false}={}){
  const body=`<div class="kx-support-contact-copy"><strong>Soporte KOMBAX</strong><p><strong>KOMBAX Assist</strong> es el copiloto de gestión. <strong>Soporte KOMBAX</strong> es el canal humano para incidencias técnicas, cuenta, facturación de KOMBAX, privacidad, seguridad y asuntos legales. El contacto general comienza en <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>. Si soporte necesita consultar información privada, te pedirá una autorización temporal.</p><small>La moderación de contenido público y las funciones administrativas de seguridad/cumplimiento son independientes del soporte ordinario.</small></div>`;
  return compact?body:card('Privacidad y soporte',body);
}

function authorizationRows(rows=[]){
  if(!rows.length)return '<div class="empty-card compact"><strong>Sin accesos de soporte</strong><p>No has concedido ninguna autorización temporal.</p></div>';
  return `<div class="kx-support-auth-list">${rows.map(r=>`<article class="kx-support-auth-row"><div><span class="badge ${statusTone(r.status)}">${esc(statusLabel(r.status))}</span><strong>${esc((r.scopes||[]).map(s=>SCOPE_LABEL[s]||s).join(' · '))}</strong><small>${r.ticket_ref?`Caso ${esc(r.ticket_ref)} · `:''}Creado ${dtFmt(r.created_at)} · expira ${dtFmt(r.expires_at)}${r.claimed_by?` · ${esc(r.claimed_by)}`:''}</small></div>${['active','claimed'].includes(r.status)?`<button class="btn btn-ghost btn-sm" data-kx-revoke-support="${esc(r.id)}">Revocar</button>`:''}</article>`).join('')}</div>`;
}

function supportPolicyNotice(){
  return `<div class="kx-support-policy-note">${icon('shieldCheck',{size:20})}<div><strong>Tus datos no se comparten con otros clubes.</strong><p>El soporte ordinario solo usa una autorización temporal y con alcance definido por ti. El Administrador General de KOMBAX conserva una vía privilegiada independiente para seguridad, moderación, cumplimiento legal e incidencias críticas; ese acceso se audita por separado.</p></div></div>`;
}

const subjectTypes=new Set(['account','club','direct_profile']);
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
const readScope=()=>{const workspace=usageWorkspaceContext();return JSON.stringify([accountContextKey(state.session,client.session?.user?.id),client.session?.user?.id||'',Boolean(client.session?.access_token),workspace?.profileId||'',workspace?.type||'',state.session?.rol||'',state.selectedSocioId||'',state.route||'',location.pathname+location.search+location.hash]);};
function authorizedSubject(subjectType,id){
 const session=state.session,workspace=usageWorkspaceContext();
 if(!session?.id||(!client.session?.access_token||client.session?.user?.id!==session.id)||!subjectTypes.has(subjectType)||!uuid(id)||session.support_mode||session.scope==='platform-admin'||session.scope==='owner-support')return false;
 if(subjectType==='account')return id===session.id;
 if(subjectType==='club')return !workspace?.profileId&&(!session.club_id||session.club_id===id&&['direccion','coordinacion'].includes(session.rol)&&(!session.active_club_role||session.active_club_role===session.rol));
 return !session.club_id&&(!workspace?.profileId||workspace.profileId===id);
}
function verifyRows(rows,subjectType,id){
 if(!Array.isArray(rows)||new Set(rows.map(r=>r?.id)).size!==rows.length||rows.some(r=>!r||r.subject_type!==subjectType||r.subject_id!==id||!uuid(r.id)||!Array.isArray(r.scopes)||r.scopes.some(s=>!Object.hasOwn(SCOPE_LABEL,s))||!['active','claimed','revoked','expired'].includes(r.status)))throw Error('SUPPORT_AUTHORIZATION_SCOPE_INVALID');
 return rows;
}
let pendingSupportOpening=null;
// Modal owned by this invocation. Context events invalidate even A → B → A,
// and an unrelated modal opened during the await must never be replaced.
function supportInvocation(subjectType,id){
 const initialModal=document.getElementById('modal-layer'),initialFocus=document.activeElement;
 const clock=createContextClock(readScope),ticket=clock.snapshot(),layers=new Set();
 let revoked=false,opening=true;
 const valid=()=>!revoked&&clock.current(ticket);
 const anchored=()=>valid()&&document.getElementById('modal-layer')===initialModal&&(!initialFocus||initialFocus===document.body||initialFocus.isConnected);
 const active=wrap=>valid()&&layers.has(wrap)&&document.getElementById('modal-layer')===wrap;
 const stop=()=>{observer.disconnect();window.removeEventListener(accountContextChanged,invalidate);window.removeEventListener(workspaceIdentityChanged,invalidate);window.removeEventListener('hashchange',invalidate);window.removeEventListener('popstate',invalidate);};
 function invalidate(){if(revoked)return;revoked=true;clock.invalidate();stop();for(const layer of [...layers]){layer.replaceChildren();discardModalLayer(layer);}layers.clear();}
 const observer=new MutationObserver(()=>{if(!valid()||(opening&&!anchored())){invalidate();return;}for(const layer of [...layers])if(!layer.isConnected&&!layer.dataset.kxModalSuspended){layer.replaceChildren();layers.delete(layer);}if(!opening&&!layers.size){revoked=true;stop();}});
 observer.observe(document.body,{childList:true,subtree:true});
 window.addEventListener(accountContextChanged,invalidate);window.addEventListener(workspaceIdentityChanged,invalidate);window.addEventListener('hashchange',invalidate);window.addEventListener('popstate',invalidate);
 function own(wrap){opening=false;layers.add(wrap);wrap.addEventListener('kx:modal-before-close',()=>{layers.delete(wrap);wrap.replaceChildren();if(!layers.size){revoked=true;stop();}},{once:true});return wrap;}
 return {valid,anchored,active,own,owns:wrap=>valid()&&layers.has(wrap),invalidate,canManage:()=>valid()&&authorizedSubject(subjectType,id)};
}
const supportError=()=>P('loadFailed');
const fieldsMarkup=()=>`<form id="kx-support-auth-form"><p class="modal-error" role="alert" data-support-form-error hidden></p><div class="form-grid">
 <div class="field"><label for="kx-support-ticket">Referencia del caso (opcional)</label><input id="kx-support-ticket" name="ticket_ref" maxlength="120" placeholder="Ej. KX-2026-0042"><small>Puedes obtenerla escribiendo a ${SUPPORT_EMAIL}.</small></div>
 <div class="field"><label for="kx-support-duration">Duración</label><select id="kx-support-duration" name="duration_minutes" required><option value="30">30 minutos</option><option value="120" selected>2 horas</option><option value="480">8 horas</option><option value="1440">24 horas</option></select></div>
 ${[['support.read','Permitir consulta para soporte',true],['support.write','Permitir correcciones técnicas',false],['finance.read','Permitir consultar Finanzas',false],['documents.read','Permitir consultar documentos privados',false],['minors.read','Permitir consultar datos de menores',false]].map(([scope,label,checked])=>`<div class="field checkbox-field full"><label><input type="checkbox" name="scopes" value="${scope}" ${checked?'checked':''}><span>${label}</span></label></div>`).join('')}
 </div><div class="modal-actions"><button type="button" class="btn btn-ghost" id="kx-support-auth-cancel">Cancelar</button><button type="submit" class="btn btn-primary" id="kx-support-auth-submit">Generar autorización</button></div></form>`;

export async function openSupportPrivacyCenter({subjectType='account',subjectId=null,title='Privacidad y soporte',canAuthorize=true}={}){
 const id=subjectId||(subjectType==='account'?state.session?.id:null);if(!id||!subjectTypes.has(subjectType)){toast('No se pudo identificar la cuenta.','error');return;}
 pendingSupportOpening?.invalidate();const invocation=supportInvocation(subjectType,id);pendingSupportOpening=invocation;
 const openingContext=accountContextKey(state.session);let rows=[],allowed=false,listFailed=false;
 if(canAuthorize&&invocation.canManage()){
  try{const response=await repos.supportPrivacy.list(subjectType,id,25,()=>{if(!invocation.anchored()||!invocation.canManage())throw Error('SUPPORT_CONTEXT_CHANGED');});if(!invocation.anchored()){invocation.invalidate();if(pendingSupportOpening===invocation)pendingSupportOpening=null;return;}rows=verifyRows(response,subjectType,id);allowed=true;}
  catch{if(!invocation.anchored()){invocation.invalidate();if(pendingSupportOpening===invocation)pendingSupportOpening=null;return;}listFailed=true;}
 }
 if(!invocation.anchored()){invocation.invalidate();if(pendingSupportOpening===invocation)pendingSupportOpening=null;return;}
 pendingSupportOpening=null;
 const {wrap}=openDetail({title,subtitle:`Privacidad y canales de soporte de este ${SUBJECT_LABEL[subjectType]||'perfil'}`,width:'820px',closeMode:'back',body:`
    <div class="kx-support-center">
      ${supportPolicyNotice()}
      ${subjectType==='account'&&id===state.session?.id&&authorizedSubject(subjectType,id)&&openingContext===accountContextKey(state.session)&&!state.session?.support_mode&&state.session?.scope!=='platform-admin'&&state.session?.scope!=='owner-support'&&releaseReady('privateClubCardWithdrawals')?`<section class="kx-support-contact-card"><div><h3>${esc(clubCardCopy('consent'))} · ${esc(clubCardCopy('title'))}</h3><p>${esc(clubCardCopy('nothingPublic'))}</p></div><button class="btn btn-ghost" type="button" id="kx-club-card-withdrawals">${esc(clubCardCopy('withdraw'))}</button></section>`:''}
      <section class="kx-support-contact-card"><div><span>SOPORTE HUMANO</span><h3>Soporte KOMBAX</h3><p>Canal separado del agente de gestión. Atiende plataforma, cuenta, facturación KOMBAX, privacidad, seguridad y cuestiones legales.</p></div><button class="btn btn-primary" id="kx-open-customer-ops">Ver canales de soporte</button></section>
      <section class="kx-support-contact-card"><div><span>CANAL DE ENTRADA</span><h3>${SUPPORT_EMAIL}</h3><p>${esc(P('emailHelp'))}</p></div><a class="btn btn-ghost" href="mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Soporte KOMBAX')}">${icon('mail',{size:16})} Escribir a soporte</a></section>
      ${allowed?`<section><div class="section-title"><div><span>ACCESO TEMPORAL</span><h3>Autorizaciones de soporte</h3></div><div class="row-actions"><button type="button" class="btn btn-ghost btn-sm" id="kx-refresh-support-auth">Actualizar</button><button type="button" class="btn btn-primary btn-sm" id="kx-create-support-auth">Autorizar soporte</button></div></div><p data-kx-support-status role="status" aria-live="polite"></p><div data-kx-support-rows>${authorizationRows(rows)}</div></section>`:canAuthorize?`<p role="alert">${esc(listFailed?supportError():P('denied'))}</p>`:''}
      ${subjectType==='account'&&id===state.session?.id&&authorizedSubject(subjectType,id)&&openingContext===accountContextKey(state.session)&&releaseReady('privateClubCardPhotoChoicesWithdrawals20226')?clubCardPhotoPrivacyMarkup():''}
      ${sportIdPhotoPrivacyAccount(subjectType,id)&&authorizedSubject(subjectType,id)&&openingContext===accountContextKey(state.session)&&state.session?.scope!=='platform-admin'&&state.session?.scope!=='owner-support'?sportIdPhotoPrivacyMarkup():''}
      ${subjectType==='account'&&id===state.session?.id&&!state.session?.club_id&&authorizedSubject(subjectType,id)&&openingContext===accountContextKey(state.session)&&releaseReady('eventSportControlWithdrawals')?`<section class="kx-support-contact-card"><div><h3>${esc(SC('withdrawAll'))}</h3><p>${esc(SC('withdrawAllNote'))}</p><p data-kx-event-qr-withdraw-status role="status" aria-live="polite"></p></div><button type="button" class="btn btn-ghost" id="kx-event-qr-withdraw-all">${esc(SC('withdraw'))}</button></section>`:''}
      <section class="kx-support-legal-copy"><strong>Qué significa esta autorización</strong><p>No concede propiedad ni convierte a KOMBAX en miembro de tu equipo. Solo crea una credencial temporal, con código de un solo uso y fecha de caducidad, para que el canal de soporte pueda validar el alcance autorizado.</p></section>
    </div>`});
 invocation.own(wrap);
 const live=()=>invocation.active(wrap),manage=()=>live()&&invocation.canManage()&&allowed;
 const status=wrap.querySelector('[data-kx-support-status]'),list=wrap.querySelector('[data-kx-support-rows]'),createButton=wrap.querySelector('#kx-create-support-auth'),refreshButton=wrap.querySelector('#kx-refresh-support-auth');
 const notice=(message,error=false)=>{if(!invocation.owns(wrap)||!status)return;status.textContent=message;status.setAttribute('role',error?'alert':'status');};
 wrap.querySelector('#kx-club-card-withdrawals')?.addEventListener('click',()=>{if(!live()||!authorizedSubject(subjectType,id)||state.session?.id!==id||!releaseReady('privateClubCardWithdrawals'))return;void import('../ui/club-card.js').then(m=>{if(live()&&authorizedSubject(subjectType,id)&&state.session?.id===id&&releaseReady('privateClubCardWithdrawals')){m.openClubCardWithdrawals();const child=document.getElementById('modal-layer');if(child&&child!==wrap)invocation.own(child);}}).catch(error=>{if(live())setError(error);});});
 wrap.querySelector('#kx-open-customer-ops')?.addEventListener('click',()=>{if(live()){void openCustomerOperationsCenter(subjectType==='direct_profile'&&subjectId&&allowed&&authorizedSubject(subjectType,id)?{profileId:subjectId}:{});const child=document.getElementById('modal-layer');if(child&&child!==wrap)invocation.own(child);}});
 bindSportIdPhotoPrivacy(wrap,subjectType,id,openingContext);
 const photoChoicesLive=()=>live()&&subjectType==='account'&&authorizedSubject(subjectType,id)&&state.session?.id===id&&openingContext===accountContextKey(state.session)&&releaseReady('privateClubCardPhotoChoicesWithdrawals20226');
 bindClubCardPhotoPrivacy(wrap,{live:photoChoicesLive,rpc:(name,args)=>{if(!photoChoicesLive())throw Error('CLUB_CARD_PHOTO_CHOICE_SCOPE');return client.rpc(name,args);}});
 const withdrawSportQr=wrap.querySelector('#kx-event-qr-withdraw-all');
 const withdrawSportLive=()=>live()&&subjectType==='account'&&id===state.session?.id&&!state.session.club_id&&authorizedSubject(subjectType,id)&&releaseReady('eventSportControlWithdrawals');
 withdrawSportQr?.addEventListener('click',async()=>{if(!withdrawSportLive()||withdrawSportQr.disabled||!window.confirm(SC('withdrawAllConfirm'))||!withdrawSportLive())return;withdrawSportQr.disabled=true;const status=wrap.querySelector('[data-kx-event-qr-withdraw-status]');try{const m=await import('./event-sport-control.js');if(!withdrawSportLive())return;await m.withdrawAllSportControlConsents(withdrawSportLive);if(withdrawSportLive())status.textContent=SC('withdrawAllDone');}catch{if(withdrawSportLive())status.textContent=SC('uncertain');}finally{if(withdrawSportLive())withdrawSportQr.disabled=false;}});

 if(!allowed)return;
 let revision=0,mutating=false;
 async function refresh(){
  if(!invocation.owns(wrap)||!invocation.canManage())return;
  const seq=++revision;allowed=false;list.replaceChildren();createButton.disabled=true;refreshButton.disabled=true;
  try{const response=await repos.supportPrivacy.list(subjectType,id,25,()=>{if(!invocation.owns(wrap)||!invocation.canManage())throw Error('SUPPORT_CONTEXT_CHANGED');});if(!invocation.owns(wrap)||seq!==revision)return;rows=verifyRows(response,subjectType,id);allowed=true;list.innerHTML=authorizationRows(rows);createButton.disabled=false;bindRows();}
  catch{if(invocation.owns(wrap)&&seq===revision)notice(supportError(),true);}
  finally{if(invocation.owns(wrap)&&seq===revision)refreshButton.disabled=false;}
 }
 function bindRows(){list.querySelectorAll('[data-kx-revoke-support]').forEach(button=>button.addEventListener('click',async()=>{
  if(mutating||!manage()||!button.isConnected)return;
  const row=rows.find(r=>r.id===button.dataset.kxRevokeSupport&&['active','claimed'].includes(r.status));if(!row)return;
  if(!window.confirm(P('revokeConfirm'))||!manage()||mutating)return;
  mutating=true;button.disabled=true;createButton.disabled=true;refreshButton.disabled=true;
  try{const response=await repos.supportPrivacy.revoke(row.id,()=>{if(!manage())throw Error('SUPPORT_CONTEXT_CHANGED');});if(!invocation.owns(wrap)||!invocation.canManage())return;if(response?.id!==row.id||response?.status!=='revoked')throw Error('SUPPORT_AUTHORIZATION_RESPONSE');notice('Autorización revocada');await refresh();}
  catch(error){if(invocation.owns(wrap)&&invocation.canManage()){notice(P('revokeUnknown'),true);await refresh();}}
  finally{mutating=false;}
 }));}
 bindRows();
 refreshButton.addEventListener('click',()=>{if(live()&&!mutating)void refresh();});
 createButton.addEventListener('click',()=>{
  if(mutating||!manage())return;
  const formLayer=invocation.own(openDetail({title:'Autorizar soporte KOMBAX',subtitle:'El código se mostrará una sola vez. Compártelo únicamente dentro de tu caso de soporte.',width:'720px',closeMode:'back',body:fieldsMarkup()}).wrap);
  const form=formLayer.querySelector('#kx-support-auth-form'),button=form.querySelector('#kx-support-auth-submit'),errorBox=form.querySelector('[data-support-form-error]');
  let submitted=false;
  const validForm=()=>invocation.active(formLayer)&&invocation.canManage();
  form.querySelector('#kx-support-auth-cancel').onclick=()=>{if(invocation.active(formLayer))discardModalLayer(formLayer);};

  form.addEventListener('submit',async event=>{
   event.preventDefault();if(!validForm()||!allowed||submitted||!form.reportValidity())return;
   const data=new FormData(form),scopes=data.getAll('scopes').filter(s=>Object.hasOwn(SCOPE_LABEL,s));
   if(!scopes.length||![30,120,480,1440].includes(Number(data.get('duration_minutes')))){errorBox.hidden=false;errorBox.textContent=P('invalidFields');return;}
   submitted=true;mutating=true;createButton.disabled=true;refreshButton.disabled=true;button.disabled=true;errorBox.hidden=true;let response;
   try{
    response=await repos.supportPrivacy.create({subject_type:subjectType,subject_id:id,ticket_ref:String(data.get('ticket_ref')||'').trim(),duration_minutes:Number(data.get('duration_minutes')),scopes},()=>{if(!validForm()||!allowed)throw Error('SUPPORT_CONTEXT_CHANGED');});
    if(!validForm()){if(invocation.owns(formLayer)){errorBox.hidden=false;errorBox.textContent=P('hiddenResult');}return;}
    if(!response||!uuid(response.id)||!Array.isArray(response.scopes)||response.scopes.length!==scopes.length||!scopes.every(scope=>response.scopes.includes(scope))||!/^\d{6}$/.test(String(response.code||''))||response.status!=='active'||!Number.isFinite(Date.parse(response.expires_at)))throw Error('SUPPORT_AUTHORIZATION_RESPONSE');
    // Replace our own form in place: no global modal close timer can close another dialog.
    formLayer.querySelector('.modal-head h2').textContent='Autorización creada';formLayer.querySelector('.modal-head p').textContent='Este código solo se muestra ahora';
    const body=formLayer.querySelector('.detail-modal-body');body.innerHTML=`<div class="kx-support-code"><span>CÓDIGO TEMPORAL</span><strong>${esc(response.code)}</strong><p>Válido hasta ${dtFmt(response.expires_at)}.</p><small>Envíalo únicamente dentro de tu conversación con ${SUPPORT_EMAIL}. Puedes revocarlo en cualquier momento desde Privacidad y soporte.</small></div><button type="button" class="btn btn-ghost" id="kx-support-copy-code">${esc(P('copyCode'))}</button>`;
    body.querySelector('#kx-support-copy-code').onclick=async()=>{if(!validForm())return;try{await navigator.clipboard.writeText(String(response.code));if(validForm())toast('Código copiado');}catch{}};
   }catch(error){if(invocation.owns(formLayer)){errorBox.hidden=false;errorBox.textContent=P('createUnknown');}}
   finally{mutating=false;if(invocation.owns(wrap)){notice(P('checkBeforeCreate'));void refresh();}}
  });
 });
}

export function supportQuickRow({subjectType='account',subjectId=null,canAuthorize=true}={}){
  const mailSubject=encodeURIComponent('Soporte KOMBAX');
  return quickRow(icon('shieldCheck'),'Privacidad y soporte',`Soporte KOMBAX es el canal humano para plataforma, cuenta, privacidad, seguridad y cuestiones formales. Contacto general: ${SUPPORT_EMAIL}. KOMBAX Assist queda separado como copiloto de gestión.`,`<a class="btn btn-primary btn-sm" href="mailto:${SUPPORT_EMAIL}?subject=${mailSubject}">${icon('mail',{size:15})} Escribir correo</a><button type="button" class="btn btn-ghost btn-sm" data-kx-open-support-privacy="${esc(subjectType)}" data-kx-support-subject-id="${esc(subjectId||'')}">Privacidad y acceso</button>`);
}
