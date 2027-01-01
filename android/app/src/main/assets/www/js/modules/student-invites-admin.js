import {invitationRecipientStatus,requireInvitationRecipient,invitationHistoryRecipient} from '../core/invitation-recipient.js';
import {maskContactEmail} from '../core/admin-display-privacy.js';
import {releaseReady,requireRelease} from '../core/release-readiness.js';
import {t} from '../i18n/index.js';
import {repos} from '../core/repositories.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {studentInviteCopy as S} from '../i18n/student-invite-copy.js';
import {esc} from '../core/utils.js';
import {getLocale} from '../i18n/index.js';
import {badge,card,table,openForm,openDetail,confirmDialog,toast,setError} from '../ui/components.js';
import {clubInviteUrl,copyInvitation} from '../core/invitations.js';

const labels={pending:'Pendiente de envío',sent:'Enviada · sin aceptar',accepted:'Aceptada',expired:'Caducada',revoked:'Revocada'};
const roleCanSend=()=>Boolean(state.session?.id&&!state.session.support_mode&&['direccion','coordinacion','secretaria'].includes(state.session.rol));
const date=x=>{const d=new Date(x||'');return Number.isFinite(d.getTime())?new Intl.DateTimeFormat(getLocale(),{dateStyle:'medium',timeStyle:'short'}).format(d):'—'};
const alive=x=>{const n=Date.parse(x||'');return Number.isFinite(n)&&n>Date.now()};
const norm=x=>String(x||'').trim().toLowerCase();
const inviteContextError='STUDENT_INVITE_CONTEXT_CHANGED';
const captureInviteContext=()=>{const clubId=state.session?.club_id,key=accountContextKey(state.session);return ()=>{if(key!==accountContextKey(state.session))throw new Error(inviteContextError);current(clubId);};};
// Only declared invitation errors, not raw database detail, can be shown.
export function studentInviteFormError(error){
 const codes={INVITATION_EMAIL_RESERVED:'reservedEmail',STUDENT_INVITATION_INVALID_EMAIL:'emailRequired',KOMBAX_STUDENT_EMAIL_REQUIRED:'emailRequired',STUDENT_INVITE_NOT_AUTHORIZED:'permission',KOMBAX_MEMBER_INVITE_FORBIDDEN:'permission',AUTH_REQUIRED:'permission',KOMBAX_STUDENT_NOT_FOUND:'context',KOMBAX_STUDENT_NOT_ACTIVE:'inactive',KOMBAX_STUDENT_ALREADY_LINKED:'linked',STUDENT_INVITATION_ACTIVE_CONFLICT:'conflict',STUDENT_INVITE_CONTEXT_CHANGED:'context',STUDENT_INVITE_TUTOR_REQUIRED:'tutor',STUDENT_INVITE_REVIEW_REQUIRED:'review'};
 const words=[error?.message,error?.code].filter(Boolean).join(' ').split(/[^a-z0-9_]+/i);const code=Object.keys(codes).find(c=>words.includes(c));return S(code?codes[code]:'unknown');
}
const byEmail=(rows,email)=>rows.find(r=>norm(r.email)===email&&['pending','sent'].includes(r.status)&&alive(r.expires_at));
function current(id){requireRelease('studentInvites');if(!roleCanSend()||state.session?.club_id!==id)throw new Error('Vuelve a abrir Alumnos desde el club correcto para gestionar esta invitación.')}
export async function listStudentInvites(){
 if(!roleCanSend()||!releaseReady('studentInvites'))return {rows:[],available:false,canRevoke:false};
 const clubId=state.session.club_id, context=accountContextKey(state.session);
 const fresh=()=>context===accountContextKey(state.session)&&roleCanSend()&&releaseReady('studentInvites');
 try{
  let rows,canRevoke=true;
  try{rows=await backend.readRpc('app_kombax_student_invites_list_r281',{p_club_id:clubId});}
  catch(e){
   // During a rolling installation, the old read contract remains available;
   // never fall back on permission, validation or other runtime failures.
   if(!fresh()||!['PGRST202','42883'].includes(String(e?.code||'')))throw e;
   canRevoke=false;rows=await backend.readRpc('app_kombax_student_invites_list_r280',{p_club_id:clubId});
  }
  if(!fresh())return {rows:[],available:false,canRevoke:false};
  const valid=Array.isArray(rows)&&rows.every(r=>r?.id&&Object.hasOwn(labels,r.status));
  // r281 returns at most 100 records; absence from a full/truncated or old
  // result is not proof of expiry, revocation or lack of an invitation.
  return {rows:Array.isArray(rows)?rows.filter(r=>r?.id&&Object.hasOwn(labels,r.status)):[],available:Array.isArray(rows),canRevoke:canRevoke&&Array.isArray(rows),completeHistory:canRevoke&&valid&&rows.length<100};
 }catch{return {rows:[],available:false,canRevoke:false}}
}
// Presentation only: an invitation is not a membership or a verified account.
// Never infer an invitation for a pupil from email; the same tutor may have several
// pupils, and future-member invitations have no bound pupil ID.
export function memberInvitationBadge(member,model,now=Date.now()){
 if(member?.kombax_acceso_estado!=='invitacion_pendiente')return null;
 const unknown={label:'Estado de acceso sin confirmar',tone:'warn'};
 if(!member.id||!model?.available||!Array.isArray(model.rows))return unknown;
 const bound=model.rows.filter(r=>r.socio_id===member.id);
 const evaluated=bound.map(row=>({row,...invitationHistoryRecipient(row,now)}));
 if(evaluated.some(x=>x.canDeliver))return {label:'Invitación pendiente',tone:'warn'};
 const blocked=evaluated.find(x=>x.live&&x.blocked);
 if(blocked)return {label:S(blocked.labelKey),tone:'warn'};
 if(model.completeHistory!==true||!evaluated.length||evaluated.some(x=>x.row.status==='accepted'))return unknown;
 if(evaluated.every(x=>x.row.status==='revoked'))return {label:S('revoked'),tone:'neutral'};
 if(evaluated.every(x=>x.row.status==='revoked'||x.row.status==='expired'||x.expired))
  return {label:labels.expired,tone:'neutral'};
 return unknown;
}
export function studentInvitesPanel(model){
 if(!roleCanSend())return '';
 if(!releaseReady('studentInvites'))return '';
 if(!model.available)return card('Invitaciones de alumnos y familias','<p class="muted">No se puede consultar el seguimiento en este momento.</p>');
 if(!model.rows.length)return card('Invitaciones de alumnos y familias','<p class="muted">Aún no hay invitaciones. Usa «Invitar alumno por email» o la acción de la ficha.</p>');
 const rows=model.rows.map(r=>{
  const eligibility=invitationHistoryRecipient(r),active=eligibility.live;
  const resend=eligibility.canDeliver&&r.delivery_status!=='unconfirmed'?'<button class="btn btn-ghost btn-sm" data-student-mail="'+esc(r.id)+'">'+(r.status==='sent'?'Reenviar':'Enviar correo')+'</button>':'';
  const deliveryNote=eligibility.blocked?' <small class="muted">'+esc(S('historyStudentFix'))+'</small>'+(r.delivery_status==='failed'?' <small>'+esc(S('deliveryRejected'))+'</small>':''):r.delivery_status==='unconfirmed'?' <small class="muted">Envío sin confirmar</small>':'';
  const copy=eligibility.canDeliver?'<button class="btn btn-ghost btn-sm" data-student-copy="'+esc(r.id)+'">Copiar enlace privado</button>':'';
  const revoke=active&&model.canRevoke===true?'<button type="button" class="btn btn-danger btn-sm" data-student-revoke="'+esc(r.id)+'">'+esc(S('revoke'))+'</button>':'';
  const renew=(eligibility.expired||['expired','revoked'].includes(r.status))?'<button class="btn btn-ghost btn-sm" data-student-renew="'+esc(r.id)+'">'+esc(invitationRecipientStatus(r.email)==='ok'?'Crear invitación nueva':S('historyNewReal'))+'</button>':'';
  const inviteKind=r.socio_id?'Activación de ficha':'Futuro miembro';
  return '<tr><td>'+esc(maskContactEmail(r.email))+'</td><td>'+esc(inviteKind)+'</td><td>'+badge(eligibility.blocked?S(eligibility.labelKey):r.status==='revoked'?S('revoked'):eligibility.expired?labels.expired:r.status==='pending'&&r.delivery_status==='failed'?S('deliveryRejected'):labels[r.status],r.status==='accepted'?'ok':eligibility.blocked||eligibility.expired||['expired','revoked'].includes(r.status)||r.delivery_status==='failed'?'warn':'neutral')+deliveryNote+'</td><td>'+esc(date(r.expires_at))+'</td><td><details class="kx-invite-actions"><summary>Acciones</summary><div class="row-actions">'+resend+copy+revoke+renew+'</div></details></td></tr>';
 });
 return card('Invitaciones de alumnos y familias','<p class="muted">Enviada significa que el proveedor aceptó el mensaje, no que la familia lo haya leído.</p><p class="muted">'+esc(S('emailHelp'))+'</p>'+(model.canRevoke===false?'<p role="status" class="muted">'+esc(S('migrationPending'))+'</p>':'')+table(['Correo','Tipo','Estado','Caduca','Acciones'],rows));
}
export function memberInviteEmailFields(member,needsTutor){
 return [{name:'email',label:needsTutor?'Correo del tutor responsable':'Correo de acceso del alumno',type:'email',required:true,value:needsTutor?'':invitationRecipientStatus(member?.kombax_acceso_email||member?.email)==='ok'?(member?.kombax_acceso_email||member?.email):'',help:S(needsTutor?'tutorEmailHelp':'activationEmailHelp')},...(needsTutor?[{name:'confirmed_tutor',type:'checkbox',label:'Confirmo que el correo pertenece al tutor autorizado, no al menor.',value:false,required:true,full:true}]:[])];
}
export function validateSenderEmail(form,needsTutor){
 const email=norm(form.email);
 requireInvitationRecipient(email);
 if(needsTutor&&form.confirmed_tutor!==true)throw new Error('STUDENT_INVITE_TUTOR_REQUIRED');
 return email;
}
export function studentMailFeedback(out,error=null){
 if(out?.ok===true){
  if(out.tracking_pending===true||out.tracking_updated===false||out.tracking_recorded===false||out.status==='sent_tracking_pending'||out.status==='accepted_tracking_pending')return {accepted:true,uncertain:true,text:'El proveedor aceptó el correo, pero el historial aún no se ha actualizado. No lo reenvíes por ahora.'};
  if(out.status==='already_sent'||out.deduped===true)return {accepted:true,uncertain:false,text:'La invitación ya se había enviado. No se envió otro correo.'};
  if(out.status==='sent'||out.status==='provider_accepted')return {accepted:true,uncertain:false,text:'Correo enviado. El destinatario aún debe aceptar la invitación.'};
 }
 const messages={
  invite_recipient_reserved:{uncertain:false,text:S('reservedEmail')},
  email_recipient_rejected:{uncertain:false,text:S('recipientRejected')},
  email_not_configured:{uncertain:false,text:'No se ha enviado el correo. El proveedor de correo no está configurado. [email_not_configured]'},
  tracking_not_configured:{uncertain:false,text:'No se ha enviado el correo. Falta configurar el seguimiento seguro. [tracking_not_configured]'},
  tracking_unavailable:{uncertain:true,text:'No se ha iniciado el envío: el seguimiento seguro no está disponible. Revisa la invitación antes de reenviar. [tracking_unavailable]'},
  web_not_configured:{uncertain:false,text:'No se ha enviado el correo. El enlace de acceso no está configurado. [web_not_configured]'},
  backend_not_configured:{uncertain:false,text:'No se ha enviado el correo. El servicio de invitaciones no está configurado. [backend_not_configured]'},
  delivery_unconfirmed:{uncertain:true,text:'El envío no está confirmado. No reenvíes hasta revisar el historial.'},
  invite_expired:{uncertain:false,text:'La invitación ha caducado. Crea una nueva desde el listado.'},
  invite_not_pending:{uncertain:false,text:'La invitación ya no está pendiente. Actualiza el listado.'},
  retry_requires_confirmation:{uncertain:false,text:'El intento anterior fue rechazado. Confirma el reenvío desde el listado.'},
  resend_too_soon:{uncertain:false,text:'Espera dos minutos antes de volver a reenviar.'},
  email_send_failed:{uncertain:false,text:'El proveedor rechazó el correo. Revisa el destinatario y el estado antes de reenviar.'},
  invite_not_authorized:{uncertain:false,text:'No tienes permiso para enviar esta invitación desde el espacio actual.'}
 };
 // Show only known codes; raw provider or database errors can contain private details.
 const raw=[out?.error,error?.code,error?.message].filter(Boolean).join(' ');
 const code=Object.keys(messages).find(key=>raw.split(/[^a-z0-9_]+/i).includes(key));
 if(code)return {accepted:false,...messages[code]};
 return {accepted:false,uncertain:true,text:'No se pudo confirmar el envío. Revisa el estado antes de reenviar.'};
}
async function send(id,resend=false){
 try{return studentMailFeedback(await repos.users.sendStudentInvitation(id,{resend}));}
 catch(error){return studentMailFeedback(null,error)}
}
export async function futureInvite(clubId,email,nombre){
 current(clubId);requireInvitationRecipient(email);
 const out=await backend.writeRpc('app_kombax_student_invite_get_or_create_r280',{p_club_id:clubId,p_email:email,p_nombre:String(nombre||'').trim()||null,p_expira_horas:168});
 if(!out?.id)throw new Error('No se pudo confirmar la creación de la invitación.');
 return out;
}
async function copyPrivate(id,expectedEmail,clubId){
 current(clubId);requireInvitationRecipient(expectedEmail);const check=captureInviteContext();
 const row=await backend.readRpc('app_kombax_invitacion_email_payload_v059',{p_invitacion_id:id});
 check();requireInvitationRecipient(row?.email);if(row?.tipo!=='alumno'||row.club_id!==clubId||row.estado!=='pendiente'||!alive(row.expira_en)||norm(row.email)!==expectedEmail||!/^ALU-[A-Z0-9]{10}$/.test(row.codigo||''))throw new Error('La invitación ya no está disponible. Actualiza la lista.');
 const url=clubInviteUrl({clubSlug:row.club_slug,type:'alumnos',code:row.codigo});
 if(!url)throw new Error('No se pudo confirmar el enlace del club.');
 check();await copyInvitation('Invitación personal de Kombax. Usa el mismo correo al que fue enviada.',url);
 toast('Enlace privado copiado. Compártelo solo con la persona invitada.');
}
function resultDetail(id,email,message,clubId){
 const detail=openDetail({title:'Invitación de alumno o familia',subtitle:email,body:'<p>'+esc(message)+'</p><div class="row-actions"><button type="button" class="btn btn-ghost" data-result-copy>Copiar enlace privado</button></div>'});
 detail.wrap.querySelector('[data-result-copy]')?.addEventListener('click',()=>copyPrivate(id,email,clubId).catch(setError));
}
export function openFutureStudentInvite(model,reload,prefillEmail=''){
 requireRelease('studentInvites');if(!model?.available)throw new Error(t('errors.generic'));
 const clubId=state.session?.club_id,check=captureInviteContext();
 openForm({title:'Invitar alumno o familia por email',subtitle:S('futureHelp')+' '+S('scopeHelp'),formatError:studentInviteFormError,fields:[
  {name:'email',label:'Correo electrónico del alumno o tutor',type:'email',required:true,value:invitationRecipientStatus(prefillEmail)==='ok'?norm(prefillEmail):'',help:S('emailHelp')},
  {name:'confirmed_tutor',type:'checkbox',label:'Confirmo quién recibirá este correo. Si el alumno es menor de 16 años, el destinatario es su tutor autorizado.',value:false,required:true,full:true},
  {name:'nombre',label:'Nombre del destinatario (opcional)'}],
 submitText:'Crear y enviar invitación',onSubmit:async v=>{
  check();const email=validateSenderEmail(v,true);
  const existing=byEmail(model.rows,email);
  if(existing){setTimeout(()=>{try{check();resultDetail(existing.id,email,'Ya hay una invitación vigente para este correo. No se creó ni se envió otra. Puedes reenviar la existente desde el listado.',clubId);}catch{}},320);return}
  const out=await futureInvite(clubId,email,v.nombre);check();
  if(out.reused){setTimeout(()=>{try{check();resultDetail(out.id,email,'Ya hay una invitación vigente para este correo. No se creó ni se envió otra.',clubId);}catch{}},320);await reload();return}
  const feedback=await send(out.id);check();
  setTimeout(()=>{try{check();resultDetail(out.id,email,feedback.text,clubId);}catch{}},320);await reload();
 }});
}
export function openBoundStudentInvite(member,needsTutor,model,reload){
 requireRelease('studentInvites');
 const clubId=state.session?.club_id,check=captureInviteContext();
 openForm({title:(needsTutor?'Invitar a su tutor':'Activar ficha existente')+' · '+[member.nombre,member.apellidos].filter(Boolean).join(' '),
  subtitle:S(needsTutor?'boundTutorHelp':'boundHelp')+' '+S('scopeHelp'),formatError:studentInviteFormError,fields:memberInviteEmailFields(member,needsTutor),submitText:'Crear y enviar activación',onSubmit:async v=>{
   check();
   if(!model.available)throw new Error('STUDENT_INVITE_REVIEW_REQUIRED');
   const email=validateSenderEmail(v,needsTutor);
   const active=byEmail(model.rows,email);
   if(active){
    if(active.socio_id!==member.id)throw new Error('STUDENT_INVITATION_ACTIVE_CONFLICT');
    setTimeout(()=>{try{check();resultDetail(active.id,email,'Esta ficha ya tiene una invitación vigente. Usa Reenviar en el listado si hace falta.',clubId);}catch{}},320);return;
   }
   const latest=await listStudentInvites();check();
   if(!latest.available)throw new Error('STUDENT_INVITE_REVIEW_REQUIRED');
   if(byEmail(latest.rows,email))throw new Error('STUDENT_INVITATION_ACTIVE_CONFLICT');
   const invitation=await backend.writeRpc('app_kombax_student_invite_get_or_create_bound_r280',{p_club_id:clubId,p_socio_id:member.id,p_email:email});check();
   if(!invitation?.id)throw new Error('No se pudo confirmar la creación de la invitación.');
   if(invitation.reused){setTimeout(()=>{try{check();resultDetail(invitation.id,email,'Ya hay una invitación vigente para esta ficha. Usa Reenviar en el listado si hace falta.',clubId);}catch{}},320);await reload();return}
   const feedback=await send(invitation.id);check();
   setTimeout(()=>{try{check();resultDetail(invitation.id,email,feedback.text,clubId);}catch{}},320);await reload();
  }});
}
// Review an already-issued personal invitation without creating or replacing it.
export async function reviewStudentInvitation({id,memberId,clubId,actorId},reload){
 const context=()=>{current(clubId);if(state.session?.id!==actorId)throw new Error(t('errors.generic'));};
 context();
 const model=await listStudentInvites();context();
 if(!model.available)throw new Error(t('errors.generic'));
 const row=model.rows.find(r=>r.id===id&&r.socio_id===memberId);
 if(!row||!['pending','sent'].includes(row.status)||!alive(row.expires_at))return false;
 if(row.delivery_status==='unconfirmed'){toast(studentMailFeedback({error:'delivery_unconfirmed'}).text,'warn');return true;}
 const email=norm(row.email);if(invitationRecipientStatus(email)!=='ok'){toast(S('reservedEmail'),'warn');return true;}
 confirmDialog(row.status==='sent'?'Reenviar el mismo enlace':'Enviar invitación','No se creará otra invitación. Comprueba el destinatario: '+email,async()=>{
  context();const latest=await listStudentInvites();context();
  const fresh=latest.available&&latest.rows.find(r=>r.id===id&&r.socio_id===memberId&&norm(r.email)===email);
  if(!fresh||!['pending','sent'].includes(fresh.status)||!alive(fresh.expires_at))throw new Error(t('errors.generic'));
  requireInvitationRecipient(fresh.email);if(fresh.delivery_status==='unconfirmed'){toast(studentMailFeedback({error:'delivery_unconfirmed'}).text,'warn');return;}
  const feedback=await send(id,fresh.status==='sent'||fresh.delivery_status==='failed');
  if(state.session?.id===actorId&&state.session?.club_id===clubId){toast(feedback.text,feedback.accepted?'ok':'warn');await reload();}
 },{confirmText:row.status==='sent'?'Reenviar':'Enviar correo'});
 return true;
}
export async function revokeStudentInvitation(row,context,reload){
 const verify=()=>{current(context.clubId);if(context.key!==accountContextKey(state.session))throw Error(t('errors.generic'));};
 verify();
 if(context.canRevoke!==true||!row?.id||!['pending','sent'].includes(row.status)||!alive(row.expires_at))throw Error(S('revokeFailed'));
 let out;
 try{
  out=await backend.writeRpc('app_kombax_student_invite_revoke_r281',{p_club_id:context.clubId,p_invitation_id:row.id});
  if(out?.ok!==true||out.id!==row.id||out.status!=='revoked')throw Error(S('revokeFailed'));
 }catch{
  if(context.key===accountContextKey(state.session)&&roleCanSend())await reload();
  throw Error(S('revokeFailed'));
 }
 // Do not display or reload a previous club/account after an in-flight write.
 if(context.key!==accountContextKey(state.session)||!roleCanSend())return false;
 toast(S('revokedOk'),'ok');await reload();return true;
}
export function bindStudentInvitePanel(model,members,ageFromDob,reload){
 const clubId=state.session?.club_id,context={clubId,key:accountContextKey(state.session),canRevoke:model.canRevoke===true};
 const sameContext=()=>context.key===accountContextKey(state.session)&&roleCanSend();
 const bind=(attr,handler)=>document.querySelectorAll('['+attr+']').forEach(el=>el.addEventListener('click',()=>{const row=model.rows.find(r=>r.id===el.getAttribute(attr));if(row&&sameContext())handler(row)}));
 bind('data-student-copy',r=>{if(!invitationHistoryRecipient(r).canDeliver)return;return confirmDialog('Copiar enlace privado','Solo la persona invitada debe recibir este enlace.',()=>{if(!sameContext())throw Error(t('errors.generic'));return copyPrivate(r.id,norm(r.email),clubId);},{confirmText:'Copiar enlace'});});
 bind('data-student-mail',r=>{if(!invitationHistoryRecipient(r).canDeliver||r.delivery_status==='unconfirmed')return;return confirmDialog(r.status==='sent'?'Reenviar el mismo enlace':'Enviar invitación','No se creará otra invitación. Comprueba el destinatario: '+r.email,async()=>{
  if(!sameContext())throw Error(t('errors.generic'));current(clubId);requireInvitationRecipient(r.email);const feedback=await send(r.id,r.status==='sent'||r.delivery_status==='failed');toast(feedback.text,feedback.accepted?'ok':'warn');await reload();
 },{confirmText:r.status==='sent'?'Reenviar':'Enviar correo'});});
 bind('data-student-revoke',r=>{if(context.canRevoke&&['pending','sent'].includes(r.status)&&alive(r.expires_at))confirmDialog(S('revokeTitle'),S('revokeBody'),()=>revokeStudentInvitation(r,context,reload),{confirmText:S('revoke'),danger:true});});
 bind('data-student-renew',r=>{
  if(r.socio_id){const member=members.find(m=>m.id===r.socio_id);const age=ageFromDob(member?.fecha_nacimiento);if(!member||age==null||['baja','suspendido'].includes(member.estado)){toast('No se puede invitar desde esta ficha. Revisa su estado y fecha de nacimiento.','error');return}openBoundStudentInvite(member,age<16,model,reload);return}
  openFutureStudentInvite(model,reload,invitationRecipientStatus(r.email)==='ok'?r.email:'');
 });
}
