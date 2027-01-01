import {familyHolderHtml,openFamilyCard} from '../ui/family-card.js';
import {interclubHolderEntryHtml,bindInterclubHolderEntry} from './interclub-private-20249.js';
import {canFederationShareUI,mountFederationShare} from './federation-document-share.js';
import {federationCardCopy} from '../i18n/federation-card-copy.js';
import {sportPublicationStepsCopy as SPS} from '../i18n/sport-publication-steps-copy-20249.js';
import {personalProfileCopy as PC} from '../i18n/personal-profile-copy-20251.js';
import {holderCredentialCopy as HC} from '../i18n/holder-credential-copy.js';
import {backend} from '../core/backend.js';
import {clubCardCopy} from '../i18n/club-card-copy.js';
import {clubCardPortal} from '../core/club-card-model.js';
import {releaseReady} from '../core/release-readiness.js';
import {customClassName,customClassSummary} from '../core/custom-class-model.js';
import {customClassCopy} from '../i18n/custom-class-copy.js';
import {openCustomClassDetail,customClassViewButton} from '../ui/custom-class.js';
import {portalLocalDateTime,portalSessionPhase} from '../core/portal-session-display.js';
import { t } from '../i18n/index.js';
import { brandHero } from '../ui/brand-hero.js';
import {mountMemberEnrollmentPicker} from '../ui/member-enrollment-picker.js';
import { repos } from '../core/repositories.js';
import { state } from '../core/state.js';
import {validateBirthDate} from '../core/account-birth-date.js';
import {accountContextKey} from '../core/account-context.js';
import {selectApprovedMember,isOwnStudent} from '../core/private-membership-context.js';
import { esc, dateFmt, money, isoDate, weekRange, sortSessionsForWeek, humanError } from '../core/utils.js';
import { pageHeader, hero, metric, card, empty, badge, openForm, openDetail, toast, setError, setMainHtml, profileSwitcher, progress, quickRow, table } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { openKombaxPublicProfile } from './public-profile.js';
import { openAuthenticatedPasswordChange } from './account-security.js';
import { mediaFrameAttrs, openMediaFramingEditor } from '../ui/media-framing.js';
import { renderCompetitionPreparation } from './competition-preparation.js';
import {openNutritionDiary} from './nutrition-20236.js';
import {nutritionCopy as NC} from '../i18n/nutrition-copy-20236.js';
import {bindEnrollmentGroups,validateEnrollmentSelection} from '../core/member-enrollment.js';

const DAYS=['','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
let portalWeekOffset=0,portalWeekScope='';
const portalWeekTitle=(offset,start,end)=>offset===0?'Esta semana':offset===1?'Semana siguiente':offset===-1?'Semana anterior':`${dateFmt(start)} – ${dateFmt(end)}`;
function socialGeneralCardHtml(status){
  if(!status)return '';
  const stateText=status.status==='activa'?'Activada':status.status==='suspendida'?'Suspendida':'No activada';
  const tone=status.status==='activa'?'ok':status.status==='suspendida'?'warn':'neutral';
  const action=status.eligible&&!['activa','suspendida','cerrada'].includes(status.status)?'<button class="btn btn-primary btn-sm" id="activate-general-community">Activar KOMBAX Social</button>':'';
  const rules='<button class="btn btn-ghost btn-sm" id="view-general-community-rules">Ver normas</button>';
  const message=status.status==='activa'?'Tu identidad pública está activa. Ya puedes acceder al feed profesional desde KOMBAX Social.':status.reason||'Este servicio social es opcional y se activa por separado de las funciones del club.';
  return card('KOMBAX Social',`<div class="social-access-card"><div><span class="page-kicker">RED PROFESIONAL GLOBAL · SERVICIO OPCIONAL</span><div class="row-actions social-access-status">${badge(stateText,tone)}</div><p>${esc(message)}</p><small>La edad se comprueba con la fecha de nacimiento validada por el club. El expediente administrativo no se publica y el contacto personal exige 18 años.</small></div><div class="row-actions">${rules}${action}</div></div>`);
}

function showGeneralCommunityRules(rule){
  openDetail({title:'Normas de KOMBAX Social',subtitle:rule?`Versión ${rule.version}`:'Servicio social opcional',width:'760px',body:`<div class="legal-dialog-body">${esc(rule?.cuerpo||'Las normas específicas se mostrarán antes de activar el servicio.').replace(/\n/g,'<br>')}</div>`});
}

const PORTAL_DOC_TYPES=[
  {value:'inscripcion_asociacion',label:'Inscripción a la asociación'},
  {value:'autorizacion',label:'Autorización'},
  {value:'consentimiento',label:'Consentimiento'},
  {value:'certificado',label:'Certificado'},
  {value:'medico',label:'Documento médico'},
  {value:'identidad',label:'Documento identificativo'},
  {value:'otro',label:'Otro documento'}
];
const options=(rows,label=(r)=>r.nombre)=>rows.map(r=>({value:r.id,label:label(r)}));
const portalScope=()=>accountContextKey(state.session);
function portalLoadingGuard(){
 const loading=document.querySelector('#main-view .loading-card'),scope=portalScope();
 const current=()=>Boolean(loading?.isConnected&&scope===portalScope());
 return {current,assert(){if(!current())throw new Error('KOMBAX_CONTEXT_CHANGED');}};
}
const activeMember=(members,guard)=>{
  guard.assert();const selected=selectApprovedMember(members,state.selectedSocioId);
  if(String(state.selectedSocioId||'')!==String(selected?.id||''))state.selectSocio(selected?.id||null);
  return selected;
};
const memberBind=(members,rerender)=>{const scope=portalScope();document.querySelectorAll('#main-view [data-profile-id]').forEach(b=>b.addEventListener('click',()=>{if(scope!==portalScope())return;const member=selectApprovedMember(members,b.dataset.profileId,{explicit:true});if(member){state.selectSocio(member.id);rerender();}}));};
const memberActionGuard=member=>{const scope=portalScope(),id=String(member?.id||'');return ()=>{if(scope!==portalScope()||(id&&id!==String(state.selectedSocioId||'')))throw new Error('KOMBAX_CONTEXT_CHANGED');};};
async function downloadPortalDocument(doc,assertMember){const blob=await repos.documents.download(doc.storage_path);assertMember();const href=URL.createObjectURL(blob);const a=document.createElement('a');a.href=href;a.download=doc.nombre||'documento';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1500);}

async function loadPortalBase(guard){
  const members=await repos.portal.visibleMembers();guard.assert();
  const socioIds=members.map(x=>x.id);
  const [enrollments,disciplines,grades,groups]=await Promise.all([repos.portal.enrollments({socioIds}),repos.catalog.disciplines(),repos.catalog.grades(),repos.groups.list()]);
  const member=activeMember(members,guard);return {members,member,socioIds,enrollments,disciplines,grades,groups};
}
const portalGroupIds=base=>base.member?[...new Set(base.enrollments.filter(x=>x.socio_id===base.member.id&&x.activa&&x.grupo_id).map(x=>x.grupo_id))]:[];
async function loadPortalDashboard(guard){
  const base=await loadPortalBase(guard);guard.assert();
  const [sessions,reservations,rawProgress,fees,graduations,summaryRows]=await Promise.all([repos.portal.sessions({groupIds:portalGroupIds(base)}),repos.portal.reservations({socioIds:base.socioIds}),repos.progress.list(),repos.portal.fees({socioIds:base.socioIds}),repos.portal.graduations({socioIds:base.socioIds}),repos.notifications.headerSummary().catch(()=>[])]);
  const allowed=new Set(base.socioIds.map(String));
  const progressRows=(rawProgress||[]).filter(x=>allowed.has(String(x.socio_id)));
  const notificationSummary=Array.isArray(summaryRows)?(summaryRows[0]||{}):(summaryRows||{});
  return {...base,sessions,reservations,progressRows,fees,graduations,notificationSummary};
}
async function loadPortalSchedule(guard,range){
  const base=await loadPortalBase(guard);guard.assert();
  const [schedules,sessions,reservations]=await Promise.all([repos.portal.schedules(),repos.portal.sessions({range,groupIds:portalGroupIds(base)}),repos.portal.reservations({socioIds:base.socioIds})]);
  return {...base,schedules,sessions,reservations};
}
async function loadPortalProfile(guard){
  const members=await repos.portal.visibleMembers();guard.assert();
  const socioIds=members.map(x=>x.id);
  const [grades,rawProgress,tracking,documents,graduations]=await Promise.all([repos.catalog.grades(),repos.progress.list(),repos.portal.tracking({socioIds}),repos.portal.documents({socioIds}),repos.portal.graduations({socioIds})]);
  const allowed=new Set(socioIds.map(String));
  const progressRows=(rawProgress||[]).filter(x=>allowed.has(String(x.socio_id)));
  const member=activeMember(members,guard);return {members,member,grades,progressRows,tracking,documents,graduations};
}
function enrollmentSummary(d,member){
  if(!member)return {links:[],primary:null,discipline:null,group:null,grade:null};
  const links=d.enrollments.filter(x=>x.socio_id===member.id&&x.activa);const primary=links[0];
  return {links,primary,discipline:d.disciplines.find(x=>x.id===primary?.disciplina_id),group:d.groups.find(x=>x.id===primary?.grupo_id),grade:d.grades.find(x=>x.id===primary?.grado_id)};
}
function nextSession(d,groupIds){
  const nowKey=portalLocalDateTime();return d.sessions.filter(x=>groupIds.includes(x.grupo_id)&&portalSessionPhase(x,nowKey)==='programada').sort((a,b)=>`${a.fecha} ${a.hora_inicio}`.localeCompare(`${b.fecha} ${b.hora_inicio}`))[0]||null;
}
function feeState(d,member){const list=d.fees.filter(x=>x.socio_id===member?.id);const open=list.find(x=>['vencida','pendiente','parcialmente_pagada'].includes(x.estado));return open||list[0]||null;}

export async function renderPortalDashboard(){
  setMainHtml('<div class="loading-card">Preparando tu espacio…</div>');
  const guard=portalLoadingGuard();
  try{
    const d=await loadPortalDashboard(guard);guard.assert();if(!d.member){setMainHtml(`${pageHeader('Mi espacio','Tu actividad en tu club')}${empty('Todavía no hay un alumno vinculado','Cuando el club apruebe tu inscripción aparecerá aquí. Puedes enviar una nueva solicitud desde Solicitudes.')}`);return;}
    const assertMember=memberActionGuard(d.member);
    const rel=enrollmentSummary(d,d.member);const pr=d.progressRows.find(x=>x.socio_id===d.member.id)||{};const total=Number(pr.asistencias_registradas||0),present=Number(pr.asistencias_presentes||0),pct=total?Math.round(present/total*100):0;const ns=nextSession(d,rel.links.map(x=>x.grupo_id).filter(Boolean));const fee=feeState(d,d.member);const unread=Number(d.notificationSummary?.club_unread_items||0);
    const actions=`<button class="btn btn-primary" data-nav="groups">Ver horarios</button><button class="btn btn-ghost" data-nav="finance">Mensualidades</button>`;
    setMainHtml(`${profileSwitcher(d.members,d.member.id)}
      <div class="profile-hero">${hero({kicker:'Perfil seleccionado',title:`${d.member.nombre} ${d.member.apellidos||''}`,body:`${rel.discipline?.nombre||'Tu club'}${rel.group?` · ${rel.group.nombre}`:''}${pr.grado_actual?` · ${pr.grado_actual}`:''}`,actions,sideValue:`${pct}%`,sideLabel:'asistencia registrada'})}
        <div class="personal-kpis"><div class="personal-kpi"><span>Grado actual</span><strong>${esc(pr.grado_actual||'—')}</strong></div><div class="personal-kpi"><span>Próxima clase</span><strong>${esc(ns?`${dateFmt(ns.fecha)} · ${String(ns.hora_inicio||'').slice(0,5)}`:'—')}</strong></div><div class="personal-kpi"><span>Cuota</span><strong>${esc(fee?.estado||'Al día')}</strong></div><div class="personal-kpi"><span>Avisos</span><strong>${unread}</strong></div></div>
      </div>
      <div style="height:18px"></div>
      ${card('Acciones rápidas',`<div class="action-grid"><button class="action-tile" data-action="portal-checkin"><span>${icon('checkCircle')}</span><strong>Registrar acceso</strong><small>Check-in para una clase de hoy</small></button><button class="action-tile" data-nav="finance"><span>${icon('wallet')}</span><strong>Informar un pago</strong><small>Cuotas y justificantes</small></button><button class="action-tile" data-nav="material"><span>${icon('package')}</span><strong>Solicitar material</strong><small>Catálogo y pedidos</small></button><button class="action-tile" data-nav="requests"><span>${icon('plus')}</span><strong>Nueva solicitud</strong><small>Otro deporte, grupo o menor</small></button><button class="action-tile" data-nav="communications"><span>${icon('megaphone')}</span><strong>Comunicaciones</strong><small>Noticias y eventos del club</small></button><button class="action-tile" data-nav="profile"><span>${icon('chart')}</span><strong>Mi perfil</strong><small>Perfil KOMBAX y progreso privado</small></button></div>`)}
      <div class="grid-2">${card('Progreso',`<div style="display:flex;justify-content:space-between;align-items:end;margin-bottom:10px"><div><small class="muted">ASISTENCIA</small><div style="font-size:30px;font-weight:900;margin-top:5px">${pct}%</div></div><div style="text-align:right"><small class="muted">${present} presentes de ${total}</small></div></div>${progress(pct)}<div class="timeline" style="margin-top:20px">${d.graduations.filter(x=>x.socio_id===d.member.id).slice(0,4).map(g=>`<div class="timeline-item"><strong>Graduación · ${esc(d.grades.find(x=>x.id===g.grado_id)?.nombre||'Nuevo grado')}</strong><small>${dateFmt(g.fecha)}</small></div>`).join('')||'<div class="timeline-item"><strong>Tu evolución empieza aquí</strong><small>Las graduaciones aparecerán en este espacio.</small></div>'}</div>`)}
      ${card('Próxima actividad',ns?quickRow(icon('clock'),customClassName(ns,d.groups.find(g=>g.id===ns.grupo_id)?.nombre||'Clase'),`${dateFmt(ns.fecha)} · ${String(ns.hora_inicio||'').slice(0,5)}${ns.hora_fin?`–${String(ns.hora_fin).slice(0,5)}`:''}`,(()=>{const r=d.reservations.find(x=>x.sesion_id===ns.id&&x.socio_id===d.member.id);const reservation=r?.estado==='confirmada'?`${badge('Asistencia confirmada','ok')}<button class="btn btn-ghost btn-sm" data-action="portal-cancel-next" data-id="${esc(ns.id)}">Cancelar asistencia</button>`:`<button class="btn btn-primary btn-sm" data-action="portal-reserve-next" data-id="${esc(ns.id)}">Confirmar asistencia</button>`;const checkin=String(ns.fecha)===isoDate()?'<button class="btn btn-ghost btn-sm" data-action="portal-checkin">Check-in</button>':'';return `<div class="row-actions">${reservation}${checkin}</div>`;})()):empty('Sin clases próximas','Cuando haya una sesión programada para tus grupos aparecerá aquí.'))}</div>`);
    memberBind(d.members,renderPortalDashboard);bindInternalNav();document.querySelectorAll('[data-action="portal-checkin"]').forEach(b=>b.addEventListener('click',()=>openCheckin(d,d.member)));
    document.querySelector('[data-action="portal-reserve-next"]')?.addEventListener('click',async e=>{const b=e.currentTarget;b.disabled=true;try{assertMember();await repos.portal.reserveSession(b.dataset.id,d.member.id);toast('Asistencia confirmada');await renderPortalDashboard();}catch(error){setError(error);b.disabled=false;}});
    document.querySelector('[data-action="portal-cancel-next"]')?.addEventListener('click',async e=>{const b=e.currentTarget;b.disabled=true;try{assertMember();await repos.portal.cancelSessionReservation(b.dataset.id,d.member.id);toast('Asistencia cancelada');await renderPortalDashboard();}catch(error){setError(error);b.disabled=false;}});
  }catch(e){if(!guard.current())return;setError(e);setMainHtml(`${pageHeader('Mi espacio')} ${empty('No se pudo cargar tu espacio',humanError(e))}`)}
}

function bindInternalNav(){document.querySelectorAll('#main-view [data-nav]').forEach(b=>b.addEventListener('click',()=>document.querySelector(`.nav-item[data-nav="${b.dataset.nav}"]`)?.click()||document.querySelector(`.bottom-nav [data-nav="${b.dataset.nav}"]`)?.click()));}
function openCheckin(d,member){
  const assertMember=memberActionGuard(member);
  const rel=enrollmentSummary(d,member);const today=d.sessions.filter(x=>x.fecha===isoDate()&&rel.links.some(l=>l.grupo_id===x.grupo_id)&&!['cancelada','finalizada'].includes(portalSessionPhase(x)));
  if(!today.length){toast('No hay una clase disponible hoy para este alumno','error');return;}
  openForm({title:'Registrar acceso',subtitle:`${member.nombre} · check-in del día`,fields:[{name:'sesion_id',label:'Clase',type:'select',required:true,options:today.map(s=>({value:s.id,label:`${d.groups.find(g=>g.id===s.grupo_id)?.nombre||'Clase'} · ${String(s.hora_inicio||'').slice(0,5)}`}))},{name:'codigo',label:'Código de acceso',help:'Déjalo vacío si esta clase no requiere código.'}],submitText:'Registrar acceso',onSubmit:async v=>{assertMember();await repos.portal.checkin(v.sesion_id,member.id,v.codigo||'');toast('Acceso registrado');await renderPortalDashboard();}});
}

export async function renderPortalSchedule(){
  setMainHtml('<div class="loading-card">Cargando horarios…</div>');
  const guard=portalLoadingGuard();
  try{
    const scope=portalScope();if(scope!==portalWeekScope){portalWeekScope=scope;portalWeekOffset=0;}
    const range=weekRange(portalWeekOffset);const d=await loadPortalSchedule(guard,range);guard.assert();if(!d.member){setMainHtml(`${pageHeader('Horarios')} ${empty('Sin alumno vinculado')}`);return;}
    const assertMember=memberActionGuard(d.member);
    const rel=enrollmentSummary(d,d.member);const gids=new Set(rel.links.map(x=>x.grupo_id));const sched=d.schedules.filter(x=>gids.has(x.grupo_id));const sessions=sortSessionsForWeek(d.sessions.filter(x=>gids.has(x.grupo_id)&&String(x.fecha)>=range.start&&String(x.fecha)<=range.end&&x.estado!=='cancelada'),portalWeekOffset);
    const scheduleRows=sched.map(h=>`<tr><td><strong>${esc(d.groups.find(g=>g.id===h.grupo_id)?.nombre||'Grupo')}</strong></td><td>${esc(DAYS[h.dia_semana]||'—')}</td><td>${esc(String(h.hora_inicio||'').slice(0,5))}–${esc(String(h.hora_fin||'').slice(0,5))}</td></tr>`);
    const nowKey=portalLocalDateTime();
    const phaseLabel=s=>{const phase=portalSessionPhase(s,nowKey);if(phase==='finalizada'&&s.estado!=='completada')return customClassCopy('calendarElapsed');return {programada:'Programada',en_curso:'En curso',finalizada:'Finalizada',cancelada:'Cancelada'}[phase];};
    const sessionAttendanceAction=(s)=>{const r=d.reservations.find(x=>x.sesion_id===s.id&&x.socio_id===d.member.id);const confirmed=r?.estado==='confirmada';const phase=portalSessionPhase(s,nowKey);if(phase==='finalizada')return badge(phaseLabel(s),'neutral');if(phase!=='programada')return badge(phaseLabel(s),'neutral');return confirmed?`${badge('Asistencia confirmada','ok')}<button class="btn btn-ghost btn-sm cancel-reservation" data-id="${esc(s.id)}">Cancelar asistencia</button>`:`<button class="btn btn-primary btn-sm reserve-session" data-id="${esc(s.id)}">Confirmar asistencia</button>`;};
    const upcoming=d.sessions.filter(s=>gids.has(s.grupo_id)&&portalSessionPhase(s,nowKey)==='programada').sort((a,b)=>`${a.fecha} ${a.hora_inicio}`.localeCompare(`${b.fecha} ${b.hora_inicio}`));
    const next=upcoming[0]||null;
    const nextCard=next?card('Próxima sesión',quickRow(String(next.fecha).slice(8,10),customClassName(next,d.groups.find(g=>g.id===next.grupo_id)?.nombre||'Clase'),`${dateFmt(next.fecha)} · ${String(next.hora_inicio||'').slice(0,5)}${next.hora_fin?`–${String(next.hora_fin).slice(0,5)}`:''} · ${phaseLabel(next)}${customClassSummary(next)?' · '+customClassSummary(next):''}`,`<div class="row-actions">${customClassViewButton(next)}${sessionAttendanceAction(next)}${next.fecha===isoDate()?`<button class="btn btn-ghost btn-sm check-session" data-id="${esc(next.id)}">Check-in</button>`:''}</div>`)):empty('Sin próximas sesiones','Cuando el club programe una sesión para tus grupos aparecerá aquí.');
    const sessionRows=sessions.map(s=>{const future=['programada','en_curso'].includes(portalSessionPhase(s,nowKey));const actions=`<div class="row-actions">${customClassViewButton(s)}${sessionAttendanceAction(s)}${future&&s.fecha===isoDate()?`<button class="btn btn-ghost btn-sm check-session" data-id="${esc(s.id)}">Check-in</button>`:''}</div>`;return quickRow(String(s.fecha).slice(8,10),customClassName(s,d.groups.find(g=>g.id===s.grupo_id)?.nombre||'Clase'),`${dateFmt(s.fecha)} · ${String(s.hora_inicio||'').slice(0,5)}${s.hora_fin?`–${String(s.hora_fin).slice(0,5)}`:''} · ${phaseLabel(s)}${customClassSummary(s)?' · '+customClassSummary(s):''}`,actions)}).join('');
    const weekActions=`<div class="week-nav"><button class="btn btn-ghost btn-sm" id="portal-week-prev">← Semana anterior</button><button class="btn btn-ghost btn-sm" id="portal-week-current" ${portalWeekOffset===0?'disabled':''}>Esta semana</button><button class="btn btn-ghost btn-sm" id="portal-week-next">Semana siguiente →</button></div>`;
    const weekSummary=`<div class="week-summary"><strong>${esc(portalWeekTitle(portalWeekOffset,range.start,range.end))}</strong><span>${dateFmt(range.start)} – ${dateFmt(range.end)} · ${sessions.length} ${sessions.length===1?'sesión':'sesiones'}</span></div>`;
    setMainHtml(`${profileSwitcher(d.members,d.member.id)}${pageHeader('Horarios y asistencia','Consulta tus clases por semana, confirma a cuál asistirás y realiza el check-in al llegar','<button class="btn btn-primary" id="checkin-now">Registrar acceso</button>','Mi actividad')}${card('Horario habitual',scheduleRows.length?table(['Grupo','Día','Hora'],scheduleRows):empty('Sin horario asignado'))}${nextCard}${weekSummary}${card('Sesiones de la semana',sessionRows||empty('Sin sesiones esta semana','Tu próxima sesión seguirá visible arriba. Usa Semana anterior / siguiente para consultar otras semanas.'),weekActions)}`);
    memberBind(d.members,renderPortalSchedule);document.getElementById('checkin-now')?.addEventListener('click',()=>openCheckin(d,d.member));
    document.querySelectorAll('#main-view [data-kx-custom-plan]').forEach(button=>button.addEventListener('click',()=>{
      if(!button.isConnected)return;try{assertMember();const row=[...sessions,...(next?[next]:[])].find(x=>x.id===button.dataset.kxCustomPlan&&gids.has(x.grupo_id));if(row)openCustomClassDetail(row,d.groups.find(g=>g.id===row.grupo_id)?.nombre);}catch(error){setError(error);}
    }));

    document.getElementById('portal-week-prev')?.addEventListener('click',()=>{portalWeekOffset-=1;renderPortalSchedule();});document.getElementById('portal-week-current')?.addEventListener('click',()=>{portalWeekOffset=0;renderPortalSchedule();});document.getElementById('portal-week-next')?.addEventListener('click',()=>{portalWeekOffset+=1;renderPortalSchedule();});
    document.querySelectorAll('.reserve-session').forEach(b=>b.addEventListener('click',async()=>{b.disabled=true;try{assertMember();const out=await repos.portal.reserveSession(b.dataset.id,d.member.id);toast(`Asistencia confirmada${out?.confirmados!=null?` · ${out.confirmados} confirmados`:''}`);await renderPortalSchedule();}catch(e){setError(e);b.disabled=false;}}));
    document.querySelectorAll('.cancel-reservation').forEach(b=>b.addEventListener('click',async()=>{b.disabled=true;try{assertMember();await repos.portal.cancelSessionReservation(b.dataset.id,d.member.id);toast('Asistencia cancelada');await renderPortalSchedule();}catch(e){setError(e);b.disabled=false;}}));
    document.querySelectorAll('.check-session').forEach(b=>b.addEventListener('click',()=>openForm({title:'Check-in',subtitle:d.groups.find(g=>g.id===d.sessions.find(s=>s.id===b.dataset.id)?.grupo_id)?.nombre||'',fields:[{name:'codigo',label:'Código de acceso'}],submitText:'Registrar',onSubmit:async v=>{assertMember();await repos.portal.checkin(b.dataset.id,d.member.id,v.codigo||'');toast('Acceso registrado');await renderPortalSchedule();}})));
  }catch(e){if(!guard.current())return;setError(e);setMainHtml(`${pageHeader('Horarios')} ${empty('No se pudieron cargar los horarios',humanError(e))}`)}
}

export async function renderPortalRequests(){
  setMainHtml('<div class="loading-card">Cargando solicitudes…</div>');
  const guard=portalLoadingGuard();
  try{
    const members=await repos.portal.visibleMembers();guard.assert();
    const socioIds=members.map(x=>x.id);
    const [disciplines,groups,tariffs,enrollments,notifs]=await Promise.all([repos.catalog.disciplines(),repos.groups.list(),repos.tariffs.list(),repos.portal.enrollments({socioIds}),repos.portal.notifications()]);const member=activeMember(members,guard);const assertMember=memberActionGuard(member);const family=state.session?.rol==='familia';
    const active=enrollments.filter(x=>x.activa).map(x=>{const m=members.find(s=>s.id===x.socio_id);return quickRow(icon('checkCircle'),`${m?.nombre||'Alumno'} · ${disciplines.find(d=>d.id===x.disciplina_id)?.nombre||'Disciplina'}`,groups.find(g=>g.id===x.grupo_id)?.nombre||'Sin grupo',badge('Activa','ok'))}).join('');
    const requestNotifs=notifs.filter(n=>n.tipo==='inscripcion').slice(0,12).map(n=>quickRow(icon('userPlus'),n.titulo,n.cuerpo||'',badge(n.leida?'Revisada':'Nueva',n.leida?'neutral':'warn'))).join('');
    setMainHtml(`${members.length?profileSwitcher(members,member?.id):''}${pageHeader('Solicitudes','Amplía tu actividad o añade un menor',`${member?'<button class="btn btn-primary" id="request-sport">'+esc(PC(9))+'</button>':''}${family?'<button class="btn btn-ghost" id="request-minor">'+esc(PC(7))+'</button>':''}`,'Mi cuenta')}${card('Matrículas activas',active||empty('Sin matrículas activas'))}${card('Estado y avisos de solicitudes',requestNotifs||empty('Sin novedades','Las resoluciones y cambios de estado de las solicitudes se muestran mediante notificaciones del club.'))}`);
    memberBind(members,renderPortalRequests);
    // The existing pre-enrollment contract permits unassigned sport/group/tariff.
    const requestClub=String(state.session?.club_id||''),requestScope=portalScope();
    const availableDiscipline=disciplines.filter(d=>d.activa&&String(d.club_id)===requestClub),availableGroup=groups.filter(g=>g.activo&&String(g.club_id)===requestClub),availableTariff=tariffs.filter(t=>t.activa&&String(t.club_id)===requestClub);
    const relationFields=[{name:'disciplina_id',label:'Disciplina',type:'select',placeholder:PC(13),options:options(availableDiscipline)},{name:'grupo_id',label:'Grupo',type:'select',placeholder:PC(13),options:[]},{name:'tarifa_id',label:'Tarifa',type:'select',placeholder:PC(13),options:options(availableTariff,t=>`${t.nombre} · ${money(t.importe)}`)}];
    document.getElementById('request-sport')?.addEventListener('click',()=>{
      if(!member)return;let selection=()=>[];
      const modal=openForm({title:'Solicitar disciplinas y grupos',subtitle:`${member.nombre} ${member.apellidos||''} · solo para este alumno. Cada solicitud requiere aprobación del club.`,fields:[{name:'tarifa_id',label:'Tarifa',type:'select',options:options(tariffs.filter(t=>t.activa))}],submitText:'Enviar solicitudes',onSubmit:async v=>{
        assertMember();const chosen=selection();if(!chosen.length)throw new Error('Marca al menos un nuevo grupo.');
        await repos.portal.requestEnrollmentBatch(member.id,chosen,v.tarifa_id);toast('Solicitudes enviadas al club para este alumno');await renderPortalRequests();
      }});
      selection=mountMemberEnrollmentPicker(modal.form,{disciplines,groups,enrollments,memberId:member.id});
    });
    document.getElementById('request-minor')?.addEventListener('click',()=>{
      if(requestScope!==portalScope()||state.session?.rol!=='familia')return;
      const modal=openForm({title:PC(7),subtitle:PC(8),fields:[{name:'nombre',label:'Nombre del menor',required:true},{name:'apellidos',label:'Apellidos',required:true},{name:'fecha_nacimiento',label:'Fecha de nacimiento',type:'date',required:true,max:isoDate()},{name:'parentesco',label:'Parentesco',required:true},{name:'telefono',label:'Teléfono de contacto',required:true,value:state.session?.telefono||''},...relationFields,{name:'observaciones',label:'Observaciones',type:'textarea',full:true}],submitText:'Enviar solicitud',closeOnlyOwned:true,onSubmit:async v=>{
        assertMember();if(requestScope!==portalScope()||state.session?.rol!=='familia')throw new Error('KOMBAX_CONTEXT_CHANGED');
        const birth=validateBirthDate(v.fecha_nacimiento);if(birth.age>=16)throw new Error(PC(14));
        const discipline=v.disciplina_id||null,group=v.grupo_id||null,tariff=v.tarifa_id||null;
        if((discipline&&!availableDiscipline.some(d=>d.id===discipline))||(group&&!availableGroup.some(g=>g.id===group&&g.disciplina_id===discipline))||(tariff&&!availableTariff.some(t=>t.id===tariff)))throw new Error(PC(16));
        await repos.portal.requestMinor({...v,fecha_nacimiento:birth.value,disciplina_id:discipline,grupo_id:group,tarifa_id:tariff,tutor_nombre:`${state.session?.nombre||''} ${state.session?.apellidos||''}`.trim(),tutor_email:state.session?.email||''});
        if(requestScope!==portalScope()||state.session?.rol!=='familia')return;toast(PC(15));await renderPortalRequests();
      }});
      const discipline=modal.form.elements.disciplina_id,group=modal.form.elements.grupo_id;
      const refreshGroups=()=>{const previous=group.value,rows=availableGroup.filter(g=>g.disciplina_id===discipline.value);group.replaceChildren(new Option(PC(13),''));rows.forEach(g=>group.add(new Option(g.nombre,g.id)));group.disabled=!discipline.value||!rows.length;if(rows.some(g=>g.id===previous))group.value=previous;};
      discipline.addEventListener('change',refreshGroups);refreshGroups();
    });
  }catch(e){if(!guard.current())return;setError(e);setMainHtml(`${pageHeader('Solicitudes')} ${empty('No se pudieron cargar las solicitudes',humanError(e))}`)}
}

// The sidebar opens the same private diary, never an organizational or family scope.
export async function renderPortalNutrition(){
  const permitted=()=>releaseReady('nutrition20236')&&state.session?.rol==='alumno'&&state.session?.id&&state.session?.club_id&&!state.session.support_mode;
  if(!permitted()){setMainHtml(`${pageHeader(NC('title'))}${empty(NC('adult'))}`);return;}
  setMainHtml(`<div class="loading-card">${esc(NC('loading'))}</div>`);
  const guard=portalLoadingGuard();
  try{
    const members=await repos.portal.visibleMembers();guard.assert();
    const member=activeMember(members,guard);
    if(!isOwnStudent(state.session,member)||String(member.club_id)!==String(state.session?.club_id)||!permitted()){
      setMainHtml(`${pageHeader(NC('title'))}${empty(NC('adult'))}`);return;
    }
    const assertMember=memberActionGuard(member);
    setMainHtml(`${pageHeader(NC('title'),NC('private'))}${card(NC('title'),quickRow(icon('activity'),NC('personalScope'),NC('adult'),'<button type="button" class="btn btn-primary btn-sm" id="portal-nutrition-reopen">'+esc(NC('title'))+'</button>'))}`);
    const button=document.getElementById('portal-nutrition-reopen');
    const valid=()=>{try{assertMember();return Boolean(button?.isConnected&&permitted()&&isOwnStudent(state.session,member));}catch{return false;}};
    let opening=false;
    const open=async()=>{if(opening||!valid())return;opening=true;button.disabled=true;try{await openNutritionDiary({kind:'member',id:member.id,isCurrent:valid});}finally{opening=false;if(button.isConnected)button.disabled=false;}};
    button.addEventListener('click',()=>void open());await open();
  }catch(e){if(guard.current())setError(e);}
}

export async function renderPortalProfile(){
  setMainHtml('<div class="loading-card">Cargando Mi perfil…</div>');
  const guard=portalLoadingGuard();
  try{
    const d=await loadPortalProfile(guard);guard.assert();if(!d.member){setMainHtml(`${pageHeader('Mi perfil')} ${empty('Sin alumno vinculado')}`);return;}
    const member=d.member,pr=d.progressRows.find(x=>x.socio_id===member.id)||{},total=Number(pr.asistencias_registradas||0),present=Number(pr.asistencias_presentes||0),pct=total?Math.round(present/total*100):0;
    const docs=d.documents.filter(x=>x.socio_id===member.id&&x.estado!=='archivado'&&x.estado!=='sustituido'),tracks=d.tracking.filter(x=>x.socio_id===member.id&&x.visibilidad==='familia'),grads=d.graduations.filter(x=>x.socio_id===member.id);
    const isStudent=isOwnStudent(state.session,member);
    const groupedCredentials=releaseReady('memberSportRecordHolder20238');
    const [avatarUrl,socialStatus,socialRules,sportEligibility]=await Promise.all([state.session?.avatar_path?repos.settings.avatarUrl(state.session.avatar_path).catch(()=> ''):Promise.resolve(''),isStudent?repos.socialGeneral.status().catch(()=>null):Promise.resolve(null),isStudent?repos.socialGeneral.rules().catch(()=>null):Promise.resolve(null),state.session?.id&&!state.session.support_mode?backend.globalReadRpc('kx_sport_id_eligibility_v1',{}).catch(()=>null):Promise.resolve(null)]);
    guard.assert();
    const assertMember=memberActionGuard(member);
    const ai=String(`${state.session?.nombre||''} ${state.session?.apellidos||''}`).split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]?.toUpperCase()).join('')||'UW';
    const personalIdRow=state.session?.id&&!state.session?.support_mode&&sportEligibility?.can_request===true?quickRow(icon('idCard'),isStudent?'KOMBAX Sport ID':PC(4),t('profile.sportId.personalAccess'),`<button type="button" class="btn btn-primary btn-sm" id="portal-sport-id">${esc(t('profile.sportId.manage'))}</button>`):'';
    const personalIdHtml=personalIdRow?card('KOMBAX Sport ID',personalIdRow):'';
    const privateCardMembers=[member];
    const privateClubCardRows=releaseReady('privateClubCards')&&clubCardPortal(state.session)?`<p class="muted">${esc(clubCardCopy('intro'))}</p>`+privateCardMembers.map(child=>quickRow(icon('idCard'),`${child.nombre||''} ${child.apellidos||''}`.trim(),clubCardCopy('title'),`<button type="button" class="btn ${child.id===member.id?'btn-primary':'btn-ghost'} btn-sm" ${child.id===member.id?'id="portal-private-club-card"':''} data-portal-club-card="${esc(child.id)}">${esc(clubCardCopy('title'))}</button>`)).join(''):'';
    const privateClubCardHtml=privateClubCardRows?card(clubCardCopy('cards'),privateClubCardRows):'';
    const federationCardRow=clubCardPortal(state.session)?quickRow(icon('idCard'),federationCardCopy('title'),isStudent?federationCardCopy('private'):`${member.nombre||''} ${member.apellidos||''} · ${federationCardCopy('private')}`,`<button type="button" class="btn btn-ghost btn-sm" id="portal-federation-card">${esc(federationCardCopy('title'))}</button>`):'';
    const federationCardHtml=federationCardRow?card(federationCardCopy('title'),federationCardRow):'';
    const familyOwn=familyHolderHtml(state.session)+personalIdRow;
    const selectedName=`${member.nombre||''} ${member.apellidos||''}`.trim();
    const holderRecord='<div id="portal-holder-sport"></div>';
    const credentialsHtml=groupedCredentials&&clubCardPortal(state.session)?card(HC(0),isStudent?privateClubCardRows+federationCardRow+personalIdRow+holderRecord:`<section class="kx-portal-credential-section"><h3>${esc(PC(1))} ${esc(selectedName)}</h3>${privateClubCardRows}${federationCardRow}${holderRecord}</section>${familyOwn?`<section class="kx-portal-credential-section"><h3>${esc(PC(0))}</h3>${familyOwn}</section>`:''}`):familyHolderHtml(state.session)+personalIdHtml+privateClubCardHtml+federationCardHtml;
    const cardPrivacyRow=isStudent&&releaseReady('privateClubCards')&&clubCardPortal(state.session)?quickRow(icon('lock'),clubCardCopy('holderPrivacy'),clubCardCopy('nothingPublic'),`<button type="button" class="btn btn-ghost btn-sm" id="portal-club-card-privacy">${esc(clubCardCopy('holderPrivacy'))}</button>`):'';
    const privateHtml=`${interclubHolderEntryHtml()}<section class="kx-private-club-context"><div class="kx-private-club-head"><div>${icon('lock',{size:18})}</div><div><strong>Ficha privada · ${esc(member.nombre)} ${esc(member.apellidos||'')}</strong><span>${isStudent?'No forma parte de tu perfil público KOMBAX.':'Estás consultando la ficha del familiar seleccionado. Tu perfil público y tu cuenta de acceso son independientes; cambiar de hijo no modifica ningún perfil Social.'}</span></div></div>
      <div class="metrics">${metric('Asistencia',`${pct}%`,`${present}/${total} registros`)}${metric('Grado actual',pr.grado_actual||'—')}${metric('Graduaciones',grads.length)}${metric('Documentos',docs.length)}</div>
      ${card('Mis competiciones',quickRow(icon('activity'),'Preparación y peso','El seguimiento se activa desde una inscripción concreta a un interclub, open o competición. Tu histórico sigue siendo privado.','<button type="button" class="btn btn-primary btn-sm" id="portal-preparation">Abrir mis competiciones</button>'))}
      ${isStudent&&releaseReady('nutrition20236')?card(NC('title'),quickRow(icon('activity'),NC('private'),NC('adult'),'<button type="button" class="btn btn-primary btn-sm" id="portal-nutrition">'+esc(NC('title'))+'</button>')):''}
      <div class="grid-2">${card('Evolución privada',`${progress(pct)}<div class="timeline" style="margin-top:20px">${grads.slice(0,12).map(g=>`<div class="timeline-item"><strong>${esc(d.grades.find(x=>x.id===g.grado_id)?.nombre||'Graduación')}</strong><small>${dateFmt(g.fecha)}${g.examinador?` · ${esc(g.examinador)}`:''}</small></div>`).join('')||'<div class="timeline-item"><strong>Sin graduaciones registradas</strong></div>'}</div>`)}${card('Seguimiento compartido',tracks.length?`<div class="timeline">${tracks.slice(0,20).map(x=>`<div class="timeline-item"><strong>${esc(x.tipo)}</strong><small>${dateFmt(x.fecha)} · ${esc(x.nota)}</small></div>`).join('')}</div>`:empty('Sin notas compartidas'))}</div>
      ${card('Seguridad y acceso',quickRow(icon('lock'),'Cambiar contraseña','Confirma tu contraseña actual y crea una nueva. La sesión se cerrará por seguridad al terminar.','<button type="button" class="btn btn-primary btn-sm" id="portal-change-password">Cambiar contraseña</button>'))}
      ${card('Expediente privado',`<div class="profile-photo-card"><div class="profile-photo-large">${avatarUrl?`<img ${mediaFrameAttrs(state.session?.avatar_presentation,'avatar')} src="${esc(avatarUrl)}" alt="Foto privada de acceso">`:esc(ai)}</div><div><strong>Cuenta de acceso</strong><small style="display:block;margin-top:4px" class="muted">Esta foto pertenece a tu cuenta privada del club y no crea un segundo perfil público.</small><div class="profile-photo-actions"><button class="btn btn-ghost btn-sm" id="portal-avatar">${state.session?.avatar_path?'Cambiar foto privada':'Subir foto privada'}</button>${state.session?.avatar_path?'<button class="btn btn-ghost btn-sm" id="portal-avatar-frame">Ajustar foto</button><button class="btn btn-ghost btn-sm" id="portal-avatar-remove">Quitar</button>':''}<button class="btn btn-ghost btn-sm" id="upload-portal-doc">${icon('upload',{size:14})} Adjuntar documento</button></div></div></div>${docs.length?docs.map(x=>`<div class="document-row"><div><strong>${esc(x.nombre)}</strong><small>${esc(x.tipo)} · ${dateFmt(x.creado_en)}</small></div><div class="row-actions"><button class="btn btn-ghost btn-sm open-doc" data-id="${esc(x.id)}">Abrir</button><button class="btn btn-ghost btn-sm download-portal-doc" data-id="${esc(x.id)}">${icon('download',{size:14})} Descargar</button></div></div>`).join(''):empty('Sin documentos disponibles')}`)}
    </section>`;
    const bindPrivate=async root=>{
      if(state.session?.id&&!state.session?.support_mode)root.querySelector('#portal-sport-id')?.addEventListener('click',()=>import('../ui/sport-id.js').then(m=>m.openSportId({studentContext:isStudent})).catch(setError));
      root.querySelector('[data-family-holder]')?.addEventListener('click',()=>openFamilyCard({manager:false,anchor:root}));
      bindInterclubHolderEntry(root);const cardScope=portalScope();
      const holderSportHost=root.querySelector('#portal-holder-sport');if(holderSportHost){const current=()=>cardScope===portalScope()&&clubCardPortal(state.session)&&String(state.selectedSocioId)===String(member.id)&&holderSportHost.isConnected;void import('./member-sport-record-holder.js').then(m=>{if(current())return m.mountMemberSportHolder(holderSportHost,{club:member.club_id,member:member.id,isCurrent:current});}).catch(()=>{});}
      const ageAccess=root.querySelector('#portal-sport-age-access');
      if(ageAccess&&isStudent&&!state.session?.support_mode&&releaseReady('clubFighterDelegationWithdrawals20220')&&(releaseReady('memberSportAgeEvidence20237')||releaseReady('memberSportDocumentAge20237'))){
        const current=()=>cardScope===portalScope()&&ageAccess.isConnected&&isOwnStudent(state.session,member)&&String(state.selectedSocioId)===String(member.id)&&!state.session?.support_mode;
        void backend.globalReadRpc('kx_club_fighter_grants_mine_v1',{}).then(data=>{
          if(!current()||data?.version!=='club-directory-delegation-v1-20261226'||!Array.isArray(data.clubs)||!Array.isArray(data.grants)||!data.clubs.some(c=>String(c.club_id)===String(member.club_id)&&String(c.socio_id)===String(member.id))||!data.grants.some(g=>g.active===true&&String(g.club_id)===String(member.club_id)))return;
          ageAccess.innerHTML=card(SPS('holderAgeAccess'),`<button type="button" class="btn btn-ghost btn-sm" data-portal-sport-age-access>${esc(SPS('ageAction'))}</button>`);
          const button=ageAccess.querySelector('[data-portal-sport-age-access]');
          button?.addEventListener('click',async()=>{if(!current()||!button.isConnected||button.disabled)return;button.disabled=true;try{const m=await import('./sport-card-organizations.js');if(current()&&button.isConnected)await m.openClubFighterDelegation({isCurrent:()=>current()&&button.isConnected});}catch(e){if(current())setError(e);}finally{if(button.isConnected)button.disabled=false;}});
        }).catch(()=>{});
      }
      if(isStudent&&canFederationShareUI()){const host=document.createElement('div');root.append(host);mountFederationShare(host,{side:'holder',subjectId:state.session.id,isCurrent:()=>cardScope===portalScope()&&root.isConnected});}
      root.querySelector('#portal-federation-card')?.addEventListener('click',async()=>{const current=()=>cardScope===portalScope()&&clubCardPortal(state.session)&&String(state.selectedSocioId)===String(member.id)&&root.isConnected;try{if(!current())return;const m=await import('../ui/federation-card.js');if(current())m.openFederationCardsForHolder({memberId:member.id,clubId:member.club_id,isCurrent:current});}catch(e){if(current())setError(e);}});

      root.querySelectorAll('[data-portal-club-card]').forEach(button=>button.addEventListener('click',async()=>{if(button.disabled||cardScope!==portalScope()||!button.isConnected||!clubCardPortal(state.session))return;const child=selectApprovedMember(privateCardMembers,button.dataset.portalClubCard,{explicit:true});if(!child)return;button.disabled=true;try{if(String(child.id)!==String(state.selectedSocioId)){state.selectSocio(child.id);await renderPortalProfile();}const current=()=>cardScope===portalScope()&&clubCardPortal(state.session)&&String(state.selectedSocioId)===String(child.id)&&document.getElementById('portal-private-club-card')?.dataset.portalClubCard===String(child.id);if(!current())return;const m=await import('../ui/club-card.js');if(current())m.openClubCards('portal',child.id);}catch(error){if(cardScope===portalScope()&&button.isConnected)setError(error);}finally{if(button.isConnected)button.disabled=false;}}));
      root.querySelector('#portal-club-card-privacy')?.addEventListener('click',async()=>{const current=()=>isStudent&&cardScope===portalScope()&&clubCardPortal(state.session)&&String(state.selectedSocioId)===String(member.id)&&root.isConnected;try{if(!current())return;const m=await import('../ui/club-card.js');if(current())m.openClubCards('portal',member.id,{holderPrivacy:true});}catch(error){if(current())setError(error);}});
      root.querySelectorAll('.open-doc').forEach(b=>b.addEventListener('click',async()=>{try{assertMember();const doc=docs.find(x=>x.id===b.dataset.id);const u=await repos.documents.url(doc.storage_path);assertMember();window.open(u,'_blank','noopener,noreferrer')}catch(e){setError(e)}}));
      root.querySelectorAll('.download-portal-doc').forEach(b=>b.addEventListener('click',async()=>{try{assertMember();const doc=docs.find(x=>x.id===b.dataset.id);await downloadPortalDocument(doc,assertMember);toast('Descarga iniciada')}catch(e){setError(e)}}));
      root.querySelector('#portal-change-password')?.addEventListener('click',()=>openAuthenticatedPasswordChange({onComplete:()=>location.reload()}));
      root.querySelector('#portal-preparation')?.addEventListener('click',()=>renderCompetitionPreparation({socioId:member.id,clubId:member.club_id,title:'Mis competiciones',onBack:renderPortalProfile}));
      root.querySelector('#portal-nutrition')?.addEventListener('click',()=>{if(!isStudent)return;const valid=()=>{try{assertMember();return true;}catch{return false;}};if(valid())openNutritionDiary({kind:'member',id:member.id,isCurrent:valid});});
      root.querySelector('#portal-avatar')?.addEventListener('click',()=>openForm({title:'Foto privada de acceso',fields:[{name:'avatar',label:'Imagen',type:'file',accept:'image/jpeg,image/png,image/webp',required:true,help:'JPG, PNG o WEBP · máximo 5 MB. No sustituye automáticamente tu avatar público KOMBAX.'}],submitText:'Guardar foto',onSubmit:async v=>{assertMember();const out=await repos.settings.uploadAvatar(v.avatar);assertMember();state.session.avatar_path=out?.avatar_path||'';localStorage.setItem('uw2_app_session',JSON.stringify(state.session));window.dispatchEvent(new CustomEvent('uw-profile-avatar-changed'));toast('Foto privada actualizada');await renderPortalProfile();}}));
      root.querySelector('#portal-avatar-frame')?.addEventListener('click',()=>openMediaFramingEditor({title:'Ajustar foto privada',subtitle:'Elige el encuadre que se usará en tu perfil y accesos del club.',src:avatarUrl,initial:state.session?.avatar_presentation,preset:'avatar',onSave:async presentation=>{assertMember();await repos.mediaFraming.set('private_avatar',state.session.id,presentation);assertMember();state.session.avatar_presentation=presentation;localStorage.setItem('uw2_app_session',JSON.stringify(state.session));window.dispatchEvent(new CustomEvent('uw-profile-avatar-changed'));await renderPortalProfile();}}));
      root.querySelector('#portal-avatar-remove')?.addEventListener('click',async()=>{try{assertMember();await repos.settings.removeAvatar();assertMember();state.session.avatar_path='';localStorage.setItem('uw2_app_session',JSON.stringify(state.session));window.dispatchEvent(new CustomEvent('uw-profile-avatar-changed'));toast('Foto privada eliminada');await renderPortalProfile();}catch(e){setError(e)}});
      root.querySelector('#upload-portal-doc')?.addEventListener('click',()=>openForm({title:'Adjuntar documento',subtitle:`${member.nombre} ${member.apellidos||''} · se guardará en su expediente privado`,fields:[{name:'archivo',label:'Archivo',type:'file',required:true,accept:'application/pdf,image/jpeg,image/png,image/webp',help:'PDF, JPG, PNG o WEBP · máximo 10 MB.'},{name:'tipo',label:'Tipo de documento',type:'select',required:true,options:PORTAL_DOC_TYPES},{name:'nombre',label:'Nombre del documento',placeholder:'Ej. Inscripción firmada 2026'},{name:'fecha_documento',label:'Fecha del documento',type:'date'},{name:'firmado',label:'Documento firmado',type:'checkbox',value:false},{name:'observaciones',label:'Observaciones',type:'textarea',full:true,rows:3}],submitText:'Subir al expediente',onSubmit:async v=>{assertMember();await repos.documents.upload(member.id,v.archivo,{tipo:v.tipo,nombre:v.nombre||v.archivo?.name||'Documento',fecha_documento:v.fecha_documento||null,firmado:v.firmado===true,observaciones:v.observaciones||'',visible_familia:true});toast('Documento subido al expediente');await renderPortalProfile();}}));
    };

    // Club member context always shows the private member record. Public profile is a separate explicit action.
    const publicProfileAction=isStudent&&socialStatus?.status==='activa'&&socialStatus?.social_profile_id?'<button type="button" class="btn btn-ghost" id="portal-public-profile">'+esc(t('profile.contextual.publicProfile'))+'</button>':'';

    const activation=isStudent?`<div class="kx-portal-social-note"><strong>${esc(PC(5))}</strong><p>${esc(PC(6))}</p></div>${socialGeneralCardHtml(socialStatus)}`:'';
    setMainHtml(`${pageHeader(isStudent?'Mi perfil':'Mi cuenta y familiares',`${selectedName} · ${state.session?.club?.nombre||'Club KOMBAX'}`,publicProfileAction,'Cuenta')}${isStudent?'':`<section class="kx-portal-family-picker" aria-label="${esc(PC(3))}"><p><strong>${esc(PC(2))}:</strong> ${esc(selectedName)}</p>${profileSwitcher(d.members,member.id)}</section>`}<div class="kx-portal-credentials">${credentialsHtml}</div>${cardPrivacyRow?`<section class="kx-portal-credential-privacy">${cardPrivacyRow}</section>`:''}${isStudent?'<div id="portal-sport-enrollment"></div><div id="portal-sport-age-access"></div>':''}${activation}${brandHero({area:"profile",headline:isStudent?t("navigation.routes.profile"):t("marketing.space.title"),body:t("marketing.space.profile")})}${privateHtml}`);
    document.getElementById('portal-public-profile')?.addEventListener('click',()=>{assertMember();openKombaxPublicProfile(socialStatus.social_profile_id);});
    if(!isStudent)memberBind(d.members,renderPortalProfile);
    document.getElementById('view-general-community-rules')?.addEventListener('click',()=>showGeneralCommunityRules(socialRules));
    document.getElementById('activate-general-community')?.addEventListener('click',()=>openForm({title:'Activar KOMBAX Social',subtitle:PC(6),width:'650px',fields:[{name:'acepta_normas',label:'He leído y acepto las Normas de KOMBAX Social.',type:'checkbox',value:false,required:true,full:true},{name:'acepta_privacidad',label:'Entiendo qué información será pública y qué datos del club seguirán siendo privados.',type:'checkbox',value:false,required:true,full:true}],submitText:'Activar mi perfil KOMBAX',onSubmit:async v=>{assertMember();if(!v.acepta_normas||!v.acepta_privacidad)throw new Error('Debes aceptar las normas y la privacidad antes de activar el servicio.');await repos.socialGeneral.activate(v);toast('Perfil KOMBAX activado');await renderPortalProfile();}}));
    await bindPrivate(document.getElementById('main-view'));
 if(isStudent&&isOwnStudent(state.session,member)){
  const panel=document.getElementById('portal-sport-enrollment');
  // The loading guard expires when setMainHtml replaces its loading card. Guard the actual mounted panel and exact account/member instead.
  const scope=()=>{try{assertMember();return Boolean(panel?.isConnected&&document.getElementById('portal-sport-enrollment')===panel&&isOwnStudent(state.session,member)&&!state.session?.support_mode);}catch{return false;}};
  if(panel&&scope()){const m=await import('./member-sport-enrollment-holder.js');if(panel.isConnected&&scope())await m.mountSportEnrollmentHolder(panel,{club:member.club_id,member:member.id,isCurrent:scope});}
 }
  }catch(e){if(!guard.current())return;setError(e);setMainHtml(`${pageHeader('Mi perfil')} ${empty('No se pudo cargar Mi perfil',humanError(e))}`)}
}
