import {openRoundTimer,roundTimerDashboardMarkup} from '../ui/round-timer.js';
import {timerCopy as TimerCopy} from '../i18n/round-timer-copy.js';
import { repos } from '../core/repositories.js';
import { state } from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {releaseReady} from '../core/release-readiness.js';
import {mountManualFinanceProjection} from './manual-finance-projection.js';
import { accessCopy } from '../i18n/r281-access-copy.js';
import { clubQuickActions } from '../core/kombax-quick-access.js';
import {localAttendanceClock,upcomingCalendarSessions,calendarSessionStatus} from '../core/tester-fixes-r337.js';
import {customClassCopy as C} from '../i18n/custom-class-copy.js';
import { roleLabel, has } from '../core/permissions.js';
import { esc, byName, money, dateFmt, isoDate, humanError } from '../core/utils.js';
import { pageHeader, hero, metric, progress, quickRow, card, table, empty, badge, openForm, confirmDialog, toast, setError, setMainHtml } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { migrationAssistBanner, openMigrationPreparation } from './customer-operations.js';
import { t } from '../i18n/index.js';
import { WORKSPACE_DEFAULT_BANNER } from '../core/workspace-visuals.js';

const btn=(id,label,cls='btn btn-ghost btn-sm')=>`<button type="button" class="${cls}" data-id="${esc(id)}">${esc(label)}</button>`;
const bind=(selector,fn)=>document.querySelectorAll(selector).forEach(el=>el.addEventListener('click',()=>fn(el.dataset.id,el)));

let disposeDashboardManualProjection=()=>{};
export async function renderDashboard({onNavigate=null,allowedRoutes=[]}={}){
  disposeDashboardManualProjection();disposeDashboardManualProjection=()=>{};
  const dashboardSession=state.session,context=accountContextKey(dashboardSession),route=state.route;
  setMainHtml(`<div class="loading-card">${esc(t('admin.dashboard.loading'))}</div>`);
  const loading=document.querySelector('#main-view .loading-card');
  const currentDashboard=()=>state.session===dashboardSession&&accountContextKey(state.session)===context&&state.route===route&&!!loading?.isConnected;
  try{
    const role=dashboardSession?.rol;const d=await repos.dashboard.load();if(!currentDashboard())return;const clock=localAttendanceClock(),today=clock.slice(0,10);
    const activeMembers=d.members.filter(x=>x.estado==='activo');const activeGroups=d.groups.filter(x=>x.activo);const pendingFees=d.fees.filter(x=>['pendiente','vencida','parcialmente_pagada'].includes(x.estado));const overdue=d.fees.filter(x=>x.estado==='vencida');
    const pendingAmount=pendingFees.reduce((sum,x)=>sum+Number(x.importe||0),0);const future=upcomingCalendarSessions(d.sessions,clock);
    const unreadCount=Number(d.notificationSummary?.club_unread_items||0);const pendingPre=d.pre.filter(x=>['enviada','en_revision','pendiente_documentacion','lista_espera'].includes(x.estado));const pendingPayments=d.payments.filter(x=>x.estado_validacion==='pendiente');
    const occupancy=activeGroups.map(g=>{const enrolled=new Set(d.enrollments.filter(e=>e.grupo_id===g.id&&e.activa).map(e=>e.socio_id)).size;const cap=Number(g.plazas||0);return {...g,enrolled,pct:cap?Math.min(100,Math.round(enrolled/cap*100)):0};}).sort((a,b)=>b.pct-a.pct);
    if(role==='economia'){
      const paid=d.payments.filter(x=>x.estado_validacion==='validado').reduce((sum,x)=>sum+Number(x.importe||0),0);
      setMainHtml(`${hero({kicker:'Tesorería',title:'Control financiero, sin ruido.',body:'Cuotas, cobros y validaciones priorizadas para que la caja del club esté siempre al día.',sideValue:money(paid),sideLabel:'pagos validados visibles'})}
        <div class="metrics">${metric('Pendiente',money(pendingAmount),`${pendingFees.length} cuotas`)}${metric('Vencido',overdue.length,`${money(overdue.reduce((s,x)=>s+Number(x.importe||0),0))}`)}${metric('Pagos por validar',pendingPayments.length)}${metric('Recibos / pagos',d.payments.length)}</div>
        <div class="grid-2">${card('Prioridad de hoy',`${quickRow(icon('wallet'),'Pagos por validar',`${pendingPayments.length} comunicaciones pendientes`,'<button class="btn btn-primary btn-sm" data-nav="finance">Revisar</button>')}${quickRow(icon('bell'),'Cuotas vencidas',`${overdue.length} ${t('admin.dashboard.feesNeedFollowUp')}`,'<button class="btn btn-ghost btn-sm" data-nav="reminders">Avisos</button>')}`)}${card('Últimos movimientos',d.payments.slice(0,6).map(x=>quickRow(icon('creditCard'),money(x.importe),`${dateFmt(x.fecha)} · ${x.estado_validacion}`,badge(x.estado_validacion,x.estado_validacion==='validado'?'ok':x.estado_validacion==='rechazado'?'danger':'warn'))).join('')||empty('Sin pagos'))}</div>`);
    }else if(role==='monitor'){
      const todaySessions=d.sessions.filter(x=>String(x.fecha)===today&&x.estado!=='cancelada').sort((a,b)=>String(a.hora_inicio||'').localeCompare(String(b.hora_inicio||'')));const myGroups=activeGroups;
      setMainHtml(`${hero({kicker:'Hoy',title:`Hola, ${state.session?.nombre||'Warrior'}.`,body:'Tus clases, asistencia y seguimiento en un panel pensado para moverte rápido desde el tatami.',sideValue:String(todaySessions.length),sideLabel:'clases programadas hoy',dark:true})}
        <div class="grid-2">${card('Clases de hoy',todaySessions.length?todaySessions.map(s=>quickRow(String(s.hora_inicio||'').slice(0,5),activeGroups.find(g=>g.id===s.grupo_id)?.nombre||'Clase',`${s.monitor_nombre||'Monitor'} · ${C(({programada:'standaloneScheduled',en_curso:'standaloneRunning',completada:'standaloneDone',elapsed:'calendarElapsed'})[calendarSessionStatus(s,clock)]||'standaloneStatus')}`,'<button class="btn btn-primary btn-sm" data-nav="attendance">Pasar lista</button>')).join(''):empty('Sin clases hoy'))}${card('Mis grupos',myGroups.length?myGroups.slice(0,8).map(g=>{const o=occupancy.find(x=>x.id===g.id)||{enrolled:0,pct:0};return `<div class="occupancy"><div><small>${Number(g.orden)||1}</small><strong>${esc(g.nombre)}</strong><small>${esc(g.monitor_nombre||'')}</small></div><span>${o.enrolled}/${g.plazas||'—'}</span>${progress(o.pct)}</div>`}).join(''):empty('Sin grupos asignados'))}</div>`);
    }else if(role==='comunicacion'){
      setMainHtml(`${hero({kicker:'Comunicación',title:'La voz del club, en una sola bandeja.',body:'Publica noticias, eventos y avisos manteniendo una experiencia coherente para familias, alumnado y equipo.',sideValue:String(unreadCount),sideLabel:'notificaciones sin leer',dark:true})}
        <div class="metrics">${metric('Avisos sin leer',unreadCount)}${metric('Sesiones próximas',future.length)}${metric('Grupos activos',activeGroups.length)}${metric(t('admin.dashboard.activeMembers'),activeMembers.length)}</div>`);
    }else{
      const secretary=role==='secretaria';const coordination=role==='coordinacion';const direction=role==='direccion';const actionItems=[
        {icon:icon('userPlus'),title:t('admin.dashboard.pendingPreRegistrations'),sub:t('admin.dashboard.requestsToReview',{count:pendingPre.length}),nav:'enrollments',count:pendingPre.length},
        {icon:icon('wallet'),title:t('admin.dashboard.preRegistrations'),sub:t('admin.dashboard.pendingReview'),nav:'finance',count:pendingPayments.length},
        {icon:icon('bell'),title:t('admin.dashboard.overdueFees'),sub:`${overdue.length} ${t('admin.dashboard.feesNeedFollowUp')}`,nav:'reminders',count:overdue.length},
        {icon:icon('user'),title:t('admin.dashboard.activeStudents'),sub:t('admin.dashboard.activeRecords',{count:activeMembers.length}),nav:'members',count:activeMembers.length}
      ].sort((a,b)=>b.count-a.count);
      setMainHtml(`${hero({kicker:direction?t('admin.dashboard.managerKicker'):secretary?'Secretaría · Operación diaria':'Coordinación · Gestión operativa',title:direction?t('admin.dashboard.managerTitle'):secretary?'Todo lo pendiente, bajo control.':'Coordina el club desde un único panel.',body:secretary?'Prioriza solicitudes, documentación, matrículas, pagos y clases del día.':coordination?'Alumnos, grupos, sesiones, finanzas, publicaciones y documentación con permisos operativos amplios.':'Inscripciones, clases, asistencia, finanzas y comunicaciones con una visión global del club.',sideValue:String(activeMembers.length),sideLabel:t('admin.dashboard.activeMembers').toLowerCase()})}
        <div class="metrics">${metric(t('admin.dashboard.activeMembers'),activeMembers.length)}${metric(t('admin.dashboard.preRegistrations'),pendingPre.length,t('admin.dashboard.pendingReview'))}${metric(t('admin.dashboard.averageOccupancy'),`${occupancy.length?Math.round(occupancy.reduce((s,x)=>s+x.pct,0)/occupancy.length):0}%`,`${activeGroups.length} ${t('admin.dashboard.activeGroups')}`)}${metric(t('admin.dashboard.overdueFees'),overdue.length,money(overdue.reduce((s,x)=>s+Number(x.importe||0),0)))}</div>
        <div class="grid-2">${card(t('admin.dashboard.pendingActions'),actionItems.map(x=>quickRow(x.icon,x.title,x.sub,`<button class="btn ${x.count?'btn-primary':'btn-ghost'} btn-sm" data-nav="${x.nav}">${esc(t('admin.dashboard.open'))}</button>`)).join(''))}${card(t('admin.dashboard.classesOccupancy'),occupancy.length?occupancy.slice(0,7).map(g=>`<div class="occupancy"><div><small>${Number(g.orden)||1}</small><strong>${esc(g.nombre)}</strong><small>${esc(g.monitor_nombre||t('admin.dashboard.unassignedCoach'))}</small></div><span>${g.enrolled}/${g.plazas||'—'}</span>${progress(g.pct)}</div>`).join(''):empty(t('admin.dashboard.noActiveGroups')))}</div>
        ${card(t('admin.dashboard.upcomingSessions'),future.length?future.slice(0,8).map(x=>quickRow(String(x.fecha).slice(8,10),activeGroups.find(g=>g.id===x.grupo_id)?.nombre||'Clase',`${dateFmt(x.fecha)} · ${String(x.hora_inicio||'').slice(0,5)}`,badge(C('standaloneScheduled'),'neutral'))).join(''):empty(t('admin.dashboard.noUpcomingSessions')))}`);
    }
    if(releaseReady('manualFinanceProjection')&&!dashboardSession?.support_mode&&['direccion','economia'].includes(role)&&dashboardSession?.club_id){
      const main=document.getElementById('main-view'),host=document.createElement('section');host.id='kx-dashboard-manual-projection';main?.append(host);
      disposeDashboardManualProjection=mountManualFinanceProjection(host,{club:dashboardSession.club_id,brand:{name:dashboardSession.club?.nombre||'KOMBAX',logo:dashboardSession.club?.logo_url},compact:true,onOpen:()=>onNavigate?onNavigate('finance'):document.querySelector('.nav-item[data-nav="finance"]')?.click()});
    }
    const managerTimerAllowed=()=>state.session===dashboardSession&&!!state.session?.club_id&&!state.session.support_mode&&['direccion','coordinacion','secretaria'].includes(role)&&(state.session.active_club_role||role)===role&&has(state.session,'session')&&allowedRoutes.includes('sessions');
    if(managerTimerAllowed()){
      document.getElementById('main-view')?.insertAdjacentHTML('beforeend',roundTimerDashboardMarkup());
      const timerCard=document.querySelector('[data-kx-manager-timer-card]'),current=()=>managerTimerAllowed()&&timerCard?.isConnected;
      timerCard?.querySelector('[data-kx-manager-timer-start]')?.addEventListener('click',()=>{if(current())openRoundTimer({kind:'training',scopeId:'classes',isCurrent:current});});
      timerCard?.querySelector('[data-kx-manager-timer-prepare]')?.addEventListener('click',()=>{if(current())void Promise.resolve(onNavigate?.('sessions')).catch(setError);});
    }
    const clubBanner=state.session?.club?.banner_url||WORKSPACE_DEFAULT_BANNER;
    document.querySelector('#main-view .hero')?.insertAdjacentHTML('beforebegin',`<section class="kx-workspace-cover ${clubBanner===WORKSPACE_DEFAULT_BANNER?'is-kombax-default':''}"><img class="kx-workspace-banner" src="${esc(clubBanner)}" alt="" decoding="async"></section>`);
    const shortcuts=clubQuickActions(state.session,allowedRoutes);
    const timerAllowed=()=>state.session===dashboardSession&&!!state.session?.club_id&&!state.session.support_mode&&role==='monitor'&&(state.session.active_club_role||state.session.rol)==='monitor';
    if((shortcuts.length||timerAllowed())&&onNavigate){
      const label=roleLabel(role),club=state.session?.club?.nombre||'';
      const cover=document.querySelector('#main-view .kx-workspace-cover');
      cover?.insertAdjacentHTML('afterend',`<section class="kx-club-quick kx-club-daily-actions" aria-labelledby="kx-club-quick-title"><header><div><h2 id="kx-club-quick-title">${esc(accessCopy('quick'))}</h2><p>${esc([label,club].filter(Boolean).join(' · '))}</p></div></header><div class="kx-club-quick-grid">${shortcuts.map(a=>`<button class="kx-club-quick-link" type="button" data-kx-club-shortcut="${esc(a.id)}"><span aria-hidden="true">${icon(a.glyph,{size:19})}</span><strong>${esc(accessCopy(a.copy))}${a.id==='validate-payments'&&pendingPayments.length?` <span class="badge badge-warn">${pendingPayments.length}</span>`:''}</strong>${icon('chevronRight',{size:16})}</button>`).join('')}${timerAllowed()?'<button type="button" class="kx-club-quick-link" data-kx-monitor-timer><span aria-hidden="true">'+icon('clock',{size:19})+'</span><strong>'+esc(TimerCopy('training'))+'</strong>'+icon('chevronRight',{size:16})+'</button>':''}</div></section>`);
      if(cover){
        const actions=document.querySelector('#main-view .kx-club-daily-actions');
        const title=actions?.querySelector('#kx-club-quick-title');
        cover.insertAdjacentHTML('beforebegin',`<button type="button" class="btn btn-ghost kx-club-skip-actions" data-kx-club-skip-actions aria-controls="kx-club-quick-title">${icon('chevronDown',{size:16})} ${esc(accessCopy('quick'))}</button>`);
        document.querySelector('[data-kx-club-skip-actions]')?.addEventListener('click',()=>{if(state.session!==dashboardSession||!actions?.isConnected||!title)return;title.tabIndex=-1;title.focus({preventScroll:true});actions.scrollIntoView({block:'start',behavior:'auto'});});
      }
      const timerButton=document.querySelector('[data-kx-monitor-timer]');timerButton?.addEventListener('click',()=>{if(timerAllowed()&&timerButton.isConnected)openRoundTimer({kind:'training',scopeId:'classes',isCurrent:()=>timerAllowed()&&timerButton.isConnected});});
      document.querySelectorAll('[data-kx-club-shortcut]').forEach(button=>button.addEventListener('click',()=>{if(state.session===dashboardSession&&button.isConnected&&clubQuickActions(state.session,allowedRoutes).some(a=>a.id===button.dataset.kxClubShortcut))void Promise.resolve(onNavigate(button.dataset.kxClubShortcut)).catch(setError);}));
    }
    if(!['familia','alumno'].includes(role)){
      const heroNode=document.querySelector('#main-view .hero');
      heroNode?.insertAdjacentHTML('afterend',migrationAssistBanner({title:'¿Vienes de otro programa, Excel o fichas en papel?',body:'KOMBAX Migrations te ayuda a trasladar alumnos, grupos, cuotas y documentación mediante chat directo y subida de archivos, con revisión antes de importar.'}));
      document.querySelector('#main-view [data-kx-migration-assist]')?.addEventListener('click',openMigrationPreparation);
    }
    document.querySelectorAll('#main-view [data-nav]').forEach(b=>b.addEventListener('click',()=>(document.querySelector(`.nav-item[data-nav="${b.dataset.nav}"]`)??document.querySelector(`.bottom-nav [data-nav="${b.dataset.nav}"]`))?.click()));
  }catch(e){if(!currentDashboard()||e?.message==='KOMBAX_CONTEXT_CHANGED')return;setError(e);setMainHtml(`${pageHeader('Inicio')} ${empty('No se pudo cargar el panel',humanError(e))}`)}
}

function disciplineFields(){return [
  {name:'nombre',label:'Nombre',required:true},{name:'orden',label:'Orden',type:'number',value:0},
  {name:'descripcion',label:'Descripción',type:'textarea',full:true},{name:'color',label:'Color',type:'color',value:'#ffffff'},
  {name:'activa',label:'Disciplina activa',type:'checkbox',value:true}
]}
function gradeFields(disciplines){return [
  {name:'disciplina_id',label:'Disciplina',type:'select',required:true,options:disciplines.filter(d=>d.activa).map(d=>({value:d.id,label:d.nombre}))},
  {name:'nombre',label:'Nombre del grado',required:true},{name:'orden',label:'Nivel del grado',type:'number',value:1,min:1,max:32767,step:1,help:'Cada disciplina tiene su propia progresión: por ejemplo, nivel 1 blanco y nivel 2 naranja.'},{name:'color',label:'Color',type:'color',value:'#ffffff'},
  {name:'meses_minimos',label:'Meses mínimos',type:'number',min:0},{name:'activo',label:'Grado activo',type:'checkbox',value:true}
]}

export async function renderCatalog(){
  setMainHtml('<div class="loading-card">Cargando catálogo…</div>');
  try{
    const [disciplines,grades]=await Promise.all([repos.catalog.disciplines(),repos.catalog.grades()]);disciplines.sort(byName);const canD=has(state.session,'discipline'),canG=has(state.session,'grade');
    const cards=disciplines.map(d=>{const gs=grades.filter(g=>g.disciplina_id===d.id).sort((a,b)=>Number(a.orden||0)-Number(b.orden||0));return `<section class="card"><div class="card-head"><div><div class="page-kicker">Disciplina ${d.activa?'activa':'inactiva'}</div><h2 style="font-size:22px">${esc(d.nombre)}</h2></div><div class="row-actions">${badge(d.activa?'Activa':'Inactiva',d.activa?'ok':'neutral')}${canD?btn(d.id,'Editar','btn btn-ghost btn-sm edit-discipline')+btn(d.id,d.activa?'Desactivar':'Activar','btn btn-ghost btn-sm toggle-discipline')+btn(d.id,'Eliminar','btn btn-danger btn-sm delete-discipline'):''}${canG?`<button class="btn btn-primary btn-sm add-grade" data-id="${esc(d.id)}">+ Grado</button>`:''}</div></div><p class="muted" style="margin:0 0 15px;line-height:1.5">${esc(d.descripcion||'Sin descripción')}</p><div style="display:flex;gap:7px;flex-wrap:wrap">${gs.length?gs.map(g=>`<span class="grade-chip-wrap"><button type="button" class="profile-chip ${g.activo?'':'muted'} ${canG?'edit-grade':''}" data-id="${esc(g.id)}"><span style="width:9px;height:9px;border-radius:50%;background:${esc(g.color||'#fff')}"></span><small>${Number(g.orden)||1}</small><strong>${esc(g.nombre)}</strong></button>${canG?`<button type="button" class="icon-btn delete-grade" data-id="${esc(g.id)}" title="Eliminar grado">${icon('trash',{size:14})}</button>`:''}</span>`).join(''):'<span class="muted">Sin grados configurados</span>'}</div></section>`}).join('');
    setMainHtml(`${pageHeader('Disciplinas y grados','Estructura deportiva del club',`${canD?'<button class="btn btn-primary" id="new-discipline">Nueva disciplina</button>':''}${canG?'<button class="btn btn-ghost" id="new-grade">Nuevo grado</button>':''}`,'Club')}${cards||empty('Sin disciplinas')}`);
    const reload=()=>renderCatalog();
    document.getElementById('new-discipline')?.addEventListener('click',()=>openForm({title:'Nueva disciplina',fields:disciplineFields(),onSubmit:async v=>{await repos.catalog.saveDiscipline(v);toast('Disciplina guardada');await reload();}}));
    bind('.edit-discipline',(id)=>{const d=disciplines.find(x=>x.id===id);openForm({title:'Editar disciplina',fields:disciplineFields(),initial:d,onSubmit:async v=>{await repos.catalog.saveDiscipline({...d,...v,id});toast('Disciplina actualizada');await reload();}})});
    bind('.toggle-discipline',async(id,el)=>{const d=disciplines.find(x=>x.id===id);el.disabled=true;try{await repos.catalog.saveDiscipline({...d,activa:!d.activa});toast(d.activa?'Disciplina desactivada':'Disciplina activada');await reload();}catch(e){setError(e);el.disabled=false;}});
    bind('.delete-discipline',id=>confirmDialog('Eliminar disciplina','Solo se elimina si nunca se ha utilizado. Si tiene grupos, matrículas, sesiones o graduaciones, desactívala y conserva el histórico.',async()=>{await repos.catalog.deleteDiscipline(id);toast('Disciplina eliminada');await reload();},{confirmText:'Eliminar',danger:true}));
    const openGrade=(g={})=>openForm({title:g.id?'Editar grado':'Nuevo grado',fields:gradeFields(disciplines).map(f=>f.name==='disciplina_id'&&g.id?{...f,disabled:true}:f),initial:g,onSubmit:async v=>{await repos.catalog.saveGrade({...g,...v,disciplina_id:g.id?g.disciplina_id:v.disciplina_id,id:g.id||null});toast('Grado guardado');await reload();}});
    document.getElementById('new-grade')?.addEventListener('click',()=>openGrade());bind('.edit-grade',id=>openGrade(grades.find(x=>x.id===id)));bind('.add-grade',id=>openGrade({disciplina_id:id,activo:true,orden:Math.max(0,...grades.filter(g=>g.disciplina_id===id).map(g=>Number(g.orden)||0))+1}));bind('.delete-grade',id=>confirmDialog('Eliminar grado','Solo se elimina si nunca se ha utilizado. Si tiene graduaciones asociadas, desactívalo y conserva el histórico.',async()=>{await repos.catalog.deleteGrade(id);toast('Grado eliminado');await reload();},{confirmText:'Eliminar',danger:true}));
  }catch(e){setError(e);setMainHtml(`${pageHeader('Disciplinas y grados')} ${empty('No se pudo cargar el catálogo',humanError(e))}`)}
}
