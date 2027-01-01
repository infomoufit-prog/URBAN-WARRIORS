import {createClassTimerRoutine} from '../core/class-timer-routine.js';
import {openRoundTimer} from '../ui/round-timer.js';
import {timerCopy as TimerCopy} from '../i18n/round-timer-copy.js';
import { t } from '../i18n/index.js';
import { repos } from '../core/repositories.js';
import { state } from '../core/state.js';
import { selectAttendanceSessions, canRecordAttendance, canRecordClassCheckin, attendanceStateLabel, attendanceStartKey, localAttendanceClock,calendarSessionStatus } from '../core/tester-fixes-r337.js';
import { accountContextKey } from '../core/account-context.js';
import { has } from '../core/permissions.js';
import { esc, dateFmt, isoDate, uuid, weekRange, sortSessionsForWeek, humanError } from '../core/utils.js';
import { pageHeader, card, table, empty, badge, openForm, confirmDialog, toast, setError, setMainHtml } from '../ui/components.js';
import {releaseReady} from '../core/release-readiness.js';
import {customClassCopy as C} from '../i18n/custom-class-copy.js';
import {customClassRole,customClassName,customClassSummary,readCustomPlan,customClassTimerSuggestion,customClassTimerExercises} from '../core/custom-class-model.js';
import {openCustomClass,openCustomClassDetail,customClassViewButton} from '../ui/custom-class.js';


const bind=(selector,fn)=>document.querySelectorAll(selector).forEach(el=>el.addEventListener('click',()=>fn(el.dataset.id,el)));
let trackingLimit=100;
const options=(rows,label=(r)=>r.nombre)=>rows.map(r=>({value:r.id,label:label(r)}));
let sessionWeekOffset=0,sessionWeekScope='',trainingRenderGeneration=0;
function trainingRenderScope(route){
 const generation=++trainingRenderGeneration,context=accountContextKey(state.session),session=state.session;
 return ()=>generation===trainingRenderGeneration&&state.route===route&&state.session===session&&accountContextKey(state.session)===context;
}
const weekTitle=(offset,start,end)=>offset===0?'Esta semana':offset===1?'Semana siguiente':offset===-1?'Semana anterior':`${dateFmt(start)} – ${dateFmt(end)}`;

export async function renderSessions(confirmedMessage=null){
  const current=trainingRenderScope('sessions');if(!current())return;
  const scope=accountContextKey(state.session);if(scope!==sessionWeekScope){sessionWeekScope=scope;sessionWeekOffset=0;}
  setMainHtml('<div class="loading-card">Cargando sesiones…</div>');
  try{
    const range=weekRange(sessionWeekOffset),clock=localAttendanceClock();
    const [sessions,groups,reservations,series]=await Promise.all([
      repos.sessions.list(range),repos.groups.list(),repos.sessions.reservations(),repos.sessions.series().catch(()=>[])
    ]);
    if(!current())return;
    const can=has(state.session,'session');
    const timerAllowed=()=>current()&&!!customClassRole(state.session)&&has(state.session,'session');
    const canCustom=Boolean(customClassRole(state.session)&&releaseReady('customClasses20236'));
    let standalone=[],standaloneMonitors=[],standaloneReady=false;
    if(canCustom){try{[standalone,standaloneMonitors]=await Promise.all([repos.sessions.listStandaloneCustom(range.start,range.end,{assertCurrent:current}),repos.sessions.standaloneMonitors({assertCurrent:current})]);standaloneReady=true;}catch{standalone=[];standaloneMonitors=[];}if(!current())return;}
    const dayName=n=>({1:'Lun',2:'Mar',3:'Mié',4:'Jue',5:'Vie',6:'Sáb',7:'Dom'})[Number(n)]||String(n);
    const seriesRows=series.map(sr=>{
      const g=groups.find(x=>x.id===sr.grupo_id);
      const actions=can&&sr.activa?`<div class="row-actions"><button class="btn btn-ghost btn-sm edit-series" data-id="${esc(sr.id)}">Editar serie</button><button class="btn btn-ghost btn-sm end-series" data-id="${esc(sr.id)}">Finalizar</button></div>`:'';
      return `<tr><td><strong>${esc(g?.nombre||'—')}</strong></td><td>${(sr.dias_semana||[]).map(dayName).join(' · ')}</td><td>${esc(String(sr.hora_inicio||'').slice(0,5))}${sr.hora_fin?'–'+esc(String(sr.hora_fin).slice(0,5)):''}</td><td>${esc(sr.monitor_nombre||'—')}</td><td>${badge(sr.activa?'Activa':'Finalizada',sr.activa?'ok':'neutral')}</td><td>${actions}</td></tr>`;
    });
    const weekSessions=sortSessionsForWeek(sessions.filter(se=>String(se.fecha)>=range.start&&String(se.fecha)<=range.end),sessionWeekOffset);
    const statusLabel=st=>C(({programada:'standaloneScheduled',en_curso:'standaloneRunning',completada:'standaloneDone',cancelada:'standaloneCancelled',elapsed:'calendarElapsed'})[st]||'standaloneStatus');
    const statusBadge=se=>{const shown=calendarSessionStatus(se,clock);return badge(statusLabel(shown),shown==='completada'?'ok':shown==='cancelada'?'danger':['en_curso','elapsed'].includes(shown)?'warn':'neutral');};
    const rows=weekSessions.map(se=>{
      const g=groups.find(x=>x.id===se.grupo_id);const confirmed=reservations.filter(r=>r.sesion_id===se.id&&r.estado==='confirmada').length;
      const plan=readCustomPlan(se),title=customClassName(se,g?.nombre||'—');
      let actions=customClassViewButton(se);
      if(timerAllowed()&&['programada','en_curso'].includes(se.estado))actions+='<button type="button" class="btn btn-ghost btn-sm" data-kx-class-timer="'+esc(se.id)+'">'+esc(TimerCopy('training'))+'</button>';
      if(can){if(plan){if(canCustom&&g?.activo&&['programada','en_curso'].includes(se.estado))actions+='<button type="button" class="btn btn-ghost btn-sm" data-kx-custom-edit="'+esc(se.id)+'">'+esc(C('edit'))+'</button>';}else if(!se.serie_id)actions+=`<button class="btn btn-ghost btn-sm edit-session" data-id="${esc(se.id)}">Editar</button>`;actions+=`<button class="btn btn-ghost btn-sm exception-session" data-id="${esc(se.id)}">Cambios / cancelar</button><button class="btn btn-danger btn-sm delete-session" data-id="${esc(se.id)}">Eliminar</button>`;}
      if(actions)actions='<div class="row-actions">'+actions+'</div>';
      return `<tr><td>${dateFmt(se.fecha)}<br><small>${esc(String(se.hora_inicio||'').slice(0,5))}${se.hora_fin?'–'+esc(String(se.hora_fin).slice(0,5)):''}</small></td><td><strong>${esc(title)}</strong>${plan?'<br><small>'+esc([g?.nombre,customClassSummary(se)].filter(Boolean).join(' · '))+'</small>':''}${se.serie_id?'<br><small>Recurrente</small>':''}</td><td>${esc(se.monitor_nombre||'—')}${se.sala?'<br><small>'+esc(se.sala)+'</small>':''}</td><td>${statusBadge(se)}</td><td><strong>${confirmed}</strong>${g?.plazas?' / '+esc(g.plazas):''}<br><small>confirmados</small></td><td>${actions}</td></tr>`;
    });
    const canTimeStandalone=se=>se?.can_edit===true||customClassRole(state.session)==='monitor'&&se?.monitor_id===state.session?.id;
    const standaloneRows=standalone.map(se=>`<tr data-kx-standalone-row="${esc(se.id)}"><td>${dateFmt(se.fecha)}<br><small>`+esc(String(se.hora_inicio||'').slice(0,5))+(se.hora_fin?'–'+esc(String(se.hora_fin).slice(0,5)):'')+'</small></td><td><strong>'+esc(customClassName(se,C('title')))+'</strong><br><small>'+esc(C('standalone'))+' · '+esc(customClassSummary(se))+'</small></td><td>'+esc(se.monitor_nombre||C('noMonitor'))+'</td><td>'+statusBadge(se)+'</td><td><div class="row-actions"><button type="button" class="btn btn-ghost btn-sm" data-kx-standalone-view="'+esc(se.id)+'">'+esc(C('view'))+'</button>'+(timerAllowed()&&canTimeStandalone(se)&&['programada','en_curso'].includes(se.estado)?'<button type="button" class="btn btn-ghost btn-sm" data-kx-class-timer="'+esc(se.id)+'">'+esc(TimerCopy('training'))+'</button>':'')+(se.can_edit===true?'<button type="button" class="btn btn-ghost btn-sm" data-kx-standalone-edit="'+esc(se.id)+'">'+esc(C('edit'))+'</button><button type="button" class="btn btn-ghost btn-sm" data-kx-standalone-cancel="'+esc(se.id)+'">'+esc(C('cancelStandalone'))+'</button>':'')+'</div></td></tr>');
    const standaloneCard=canCustom?card(C('standaloneCalendar'),'<p class="muted">'+esc(C('standaloneNoAttendance'))+'</p>'+(standaloneReady?(standaloneRows.length?table([C('date'),C('title'),C('monitor'),C('standaloneStatus'),C('view')],standaloneRows):empty(C('standaloneEmpty'))):empty(C('standaloneUnavailable'))),''):'';
    const headerActions=`${can?'<button class="btn btn-primary" id="new-class">Crear clase</button>':''}${canCustom?'<button type="button" class="btn btn-ghost" id="new-custom-class">'+esc(C('title'))+'</button>':''}${timerAllowed()?'<button type="button" class="btn btn-ghost" id="kx-class-timer">'+esc(TimerCopy('training'))+'</button>':''}<a class="btn btn-ghost" href="#archive">Histórico</a>`;
    const weekActions=`<div class="week-nav"><button class="btn btn-ghost btn-sm" id="session-week-prev">← Semana anterior</button><button class="btn btn-ghost btn-sm" id="session-week-current" ${sessionWeekOffset===0?'disabled':''}>Esta semana</button><button class="btn btn-ghost btn-sm" id="session-week-next">Semana siguiente →</button></div>`;
    const weekSummary=`<div class="week-summary"><strong>${esc(weekTitle(sessionWeekOffset,range.start,range.end))}</strong><span>${dateFmt(range.start)} – ${dateFmt(range.end)} · ${weekSessions.length} ${weekSessions.length===1?'sesión':'sesiones'}</span></div>`;
    setMainHtml(`${pageHeader('Clases','Programa una clase puntual o un horario semanal',headerActions)}${typeof confirmedMessage==='string'&&confirmedMessage?'<div role="status" class="card compact" data-kx-class-confirmed><strong>'+esc(confirmedMessage)+'</strong></div>':''}${card('Clases semanales',seriesRows.length?table(['Grupo','Días','Hora','Monitor','Estado','Acciones'],seriesRows):empty('Sin series recurrentes','Crea una clase semanal y KOMBAX mantendrá 12 semanas futuras generadas automáticamente.'))}${weekSummary}${card('Clases de la semana',rows.length?table(['Fecha','Grupo','Monitor / sala','Estado','Reservas','Acciones'],rows):empty('Sin sesiones esta semana','Usa Semana anterior / siguiente para revisar otras semanas.'),weekActions)}${standaloneCard}`);

    const fields=[{name:'grupo_id',label:'Grupo',type:'select',required:true,options:options(groups.filter(g=>g.activo))},{name:'fecha',label:'Fecha',type:'date',required:true,value:localAttendanceClock().slice(0,10)},{name:'hora_inicio',label:'Inicio',type:'time',required:true},{name:'hora_fin',label:'Fin',type:'time'},{name:'monitor_nombre',label:'Monitor/a'},{name:'estado',label:'Estado',type:'select',required:true,options:['programada','en_curso','completada','cancelada'].map(x=>({value:x,label:x}))},{name:'codigo_acceso',label:'Código de acceso'},{name:'observacion_general',label:'Observación',type:'textarea',full:true}];
    const reload=(message=null)=>current()?renderSessions(message):undefined;
    const customEditor=(existing=null)=>{if(current()&&canCustom)openCustomClass({groups,monitors:standaloneMonitors,allowStandalone:standaloneReady,existing,isCurrent:current,onSaved:reload});};
    document.getElementById('kx-class-timer')?.addEventListener('click',()=>{if(timerAllowed())openRoundTimer({kind:'training',scopeId:'classes',isCurrent:timerAllowed});});
    document.querySelectorAll('[data-kx-class-timer]').forEach(button=>button.addEventListener('click',()=>{const row=weekSessions.find(se=>se.id===button.dataset.kxClassTimer)||standalone.find(se=>se.id===button.dataset.kxClassTimer&&canTimeStandalone(se));if(row&&timerAllowed()&&['programada','en_curso'].includes(row.estado)){const valid=()=>timerAllowed()&&button.isConnected;const routine=createClassTimerRoutine(row,{isCurrent:valid});openRoundTimer({kind:'training',scopeId:row.id,isCurrent:valid,sessionPlan:customClassTimerSuggestion(row),sessionExercises:customClassTimerExercises(row),routine});}}));
    document.getElementById('new-custom-class')?.addEventListener('click',()=>customEditor());
    document.querySelectorAll('[data-kx-custom-edit]').forEach(button=>button.addEventListener('click',()=>{const row=sessions.find(x=>x.id===button.dataset.kxCustomEdit);if(row&&current())customEditor(row);}));
    document.querySelectorAll('[data-kx-standalone-view]').forEach(button=>button.addEventListener('click',()=>{const row=standalone.find(x=>x.id===button.dataset.kxStandaloneView);if(row&&current())openCustomClassDetail(row);}));
    document.querySelectorAll('[data-kx-standalone-edit]').forEach(button=>button.addEventListener('click',()=>{const row=standalone.find(x=>x.id===button.dataset.kxStandaloneEdit&&x.can_edit===true);if(row&&current())customEditor(row);}));
    document.querySelectorAll('[data-kx-standalone-cancel]').forEach(button=>button.addEventListener('click',()=>{const row=standalone.find(x=>x.id===button.dataset.kxStandaloneCancel&&x.can_edit===true);if(!row||!current())return;const requestId=uuid();confirmDialog(C('cancelStandalone'),C('cancelStandaloneConfirm'),async()=>{if(!current())return;await repos.sessions.saveStandaloneCustom({...row,estado:'cancelada'},{requestId,assertCurrent:current});if(current())await reload(C('cancelledStandalone'));},{confirmText:C('cancelStandalone')});}));
    document.querySelectorAll('[data-kx-custom-plan]').forEach(button=>button.addEventListener('click',()=>{const row=sessions.find(x=>x.id===button.dataset.kxCustomPlan);if(row&&current())openCustomClassDetail(row,groups.find(g=>g.id===row.grupo_id)?.nombre);}));

    const openSession=(se={fecha:localAttendanceClock().slice(0,10),estado:'programada'})=>openForm({title:se.id?'Editar sesión':'Nueva sesión puntual',fields,initial:se,onSubmit:async v=>{await repos.sessions.save({...se,...v,id:se.id||null});toast('Sesión guardada');await reload();}});
    const openSeries=(sr={})=>{
      const f=[{name:'grupo_id',label:'Grupo',type:'select',required:true,options:options(groups.filter(g=>g.activo))},{name:'fecha_inicio',label:'Inicio de la serie',type:'date',required:true,value:sr.fecha_inicio||localAttendanceClock().slice(0,10)},{name:'fecha_fin',label:'Fin opcional',type:'date'},{name:'hora_inicio',label:'Hora de inicio',type:'time',required:true},{name:'hora_fin',label:'Hora de fin',type:'time'},{name:'monitor_nombre',label:'Monitor/a'},{name:'sala',label:'Sala'}];
      ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'].forEach((label,i)=>f.push({name:`d${i+1}`,label,type:'checkbox',value:(sr.dias_semana||[]).includes(i+1)}));
      openForm({title:sr.id?'Editar serie semanal':'Nueva serie semanal',subtitle:'Los cambios de una fecha concreta no alteran el resto de la serie.',width:'780px',fields:f,initial:{...sr,...Object.fromEntries([1,2,3,4,5,6,7].map(d=>[`d${d}`,(sr.dias_semana||[]).includes(d)]))},submitText:'Guardar serie',onSubmit:async v=>{const dias=[1,2,3,4,5,6,7].filter(d=>v[`d${d}`]);if(!dias.length)throw new Error('Selecciona al menos un día de la semana.');await repos.sessions.saveSeries({...sr,...v,dias_semana:dias,id:sr.id||null});toast('Serie semanal guardada y próximas sesiones generadas');await reload();}});
    };
    const openClass=()=>{
      const active=groups.filter(g=>g.activo);
      if(!active.length)return toast('Crea o activa un grupo antes de programar una clase.','warning');
      const openedIn={id:state.session?.id,club:state.session?.club_id,role:state.session?.rol};
      const dayFields=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'].map((label,i)=>({name:'d'+(i+1),label,type:'checkbox',value:false}));
      const {form}=openForm({
        title:'Crear clase',subtitle:'Elige el grupo y programa una clase puntual o varias cada semana.',submitText:'Crear clase',width:'680px',
        initial:{grupo_id:active.length===1?active[0].id:'',monitor_nombre:active.length===1?active[0].monitor_nombre||'':'',sala:active.length===1?active[0].sala||'':''},
        fields:[
          {name:'frecuencia',label:'Frecuencia',type:'select',required:true,value:'puntual',options:[{value:'puntual',label:'Una sola vez'},{value:'semanal',label:'Cada semana'},...(canCustom?[{value:'personalizada',label:C('title')}]:[])]},
          {name:'grupo_id',label:'Grupo',type:'select',required:true,options:options(active)},
          {name:'inicio',label:'Fecha',type:'date',required:true,value:localAttendanceClock().slice(0,10)},
          {name:'hora_inicio',label:'Hora de inicio',type:'time',required:true},{name:'hora_fin',label:'Hora de fin (opcional)',type:'time'},
          ...dayFields,
          {name:'fecha_fin',label:'Repetir hasta (opcional)',type:'date'},
          {name:'monitor_nombre',label:'Monitor/a'},
          {name:'sala',label:'Sala'},
          {name:'codigo_acceso',label:'Código de acceso (opcional)'},
          {name:'observacion_general',label:'Observación (opcional)',type:'textarea',full:true}
        ],
        onSubmit:async v=>{
          const live=state.session;
          if(!has(live,'session')||live.id!==openedIn.id||live.club_id!==openedIn.club||live.rol!==openedIn.role)throw Object.assign(new Error('Cambiaste de espacio. Vuelve a abrir el formulario.'),{code:'KX_CLASS_CONTEXT'});
          if(!active.some(g=>g.id===v.grupo_id)||!v.inicio||!v.hora_inicio)throw Object.assign(new Error('Completa el grupo, la fecha y la hora.'),{code:'KX_CLASS_REQUIRED'});
          if(v.hora_fin&&v.hora_fin<=v.hora_inicio)throw Object.assign(new Error('La hora de fin debe ser posterior al inicio.'),{code:'KX_CLASS_HOURS'});
          const common={grupo_id:v.grupo_id,hora_inicio:v.hora_inicio,hora_fin:v.hora_fin,monitor_nombre:v.monitor_nombre,codigo_acceso:v.codigo_acceso};
          if(v.frecuencia==='semanal'){
            const dias=[1,2,3,4,5,6,7].filter(d=>v['d'+d]);
            if(!dias.length)throw Object.assign(new Error('Selecciona al menos un día de la semana.'),{code:'KX_CLASS_DAYS'});
            if(v.fecha_fin&&v.fecha_fin<v.inicio)throw Object.assign(new Error('La fecha de fin no puede ser anterior a la de inicio.'),{code:'KX_CLASS_END'});
            if(v.fecha_fin){
              const first=new Date(v.inicio+'T12:00:00Z'),weekday=first.getUTCDay()||7;
              first.setUTCDate(first.getUTCDate()+Math.min(...dias.map(d=>(d-weekday+7)%7)));
              if(first.toISOString().slice(0,10)>v.fecha_fin)throw Object.assign(new Error('No hay clases en las fechas elegidas. Amplía el intervalo o cambia los días.'),{code:'KX_CLASS_NO_DATES'});
            }
            await repos.sessions.saveSeries({...common,dias_semana:dias,fecha_inicio:v.inicio,fecha_fin:v.fecha_fin,sala:v.sala});
            toast('Clase semanal creada');
          }else if(v.frecuencia==='puntual'){
            await repos.sessions.save({...common,fecha:v.inicio,estado:'programada',observacion_general:v.observacion_general});
            toast('Clase creada');
          }else throw Object.assign(new Error('Elige una frecuencia válida.'),{code:'KX_CLASS_FREQUENCY'});
          await reload();
        }
      });
      const field=name=>form.elements.namedItem(name);
      const grid=form.querySelector('.form-grid');
      const days=document.createElement('fieldset');
      days.className='kx-class-days field full';
      days.innerHTML='<legend>Días de clase</legend><div></div><small>Marca todos los días que comparten este horario.</small>';
      const weekdayGrid=days.querySelector('div');
      field('d1').closest('.field').before(days);
      dayFields.forEach(d=>weekdayGrid.append(field(d.name).closest('.field')));
      const more=document.createElement('details');
      more.className='kx-class-options field full';more.innerHTML='<summary>Más opciones</summary><div></div>';
      grid.append(more);
      ['monitor_nombre','sala','codigo_acceso','observacion_general'].forEach(name=>more.querySelector('div').append(field(name).closest('.field')));
      let lastSuggested=field('monitor_nombre').value,lastRoom=field('sala').value;
      field('grupo_id').addEventListener('change',()=>{
        const group=active.find(g=>g.id===field('grupo_id').value);
        const monitor=field('monitor_nombre'),room=field('sala');
        if(!monitor.value||monitor.value===lastSuggested)monitor.value=group?.monitor_nombre||'';
        if(!room.value||room.value===lastRoom)room.value=group?.sala||'';
        lastSuggested=group?.monitor_nombre||'';lastRoom=group?.sala||'';
      });
      const toggle=(name,visible)=>{field(name).disabled=!visible;field(name).closest('.field').hidden=!visible;};
      const refresh=()=>{
        const weekly=field('frecuencia').value==='semanal';
        days.hidden=!weekly;days.disabled=!weekly;
        toggle('fecha_fin',weekly);toggle('sala',weekly);toggle('observacion_general',!weekly);
        form.querySelector('label[for="f-inicio"]').textContent=weekly?'Repetir desde':'Fecha';
        form.querySelector('#modal-submit').textContent=weekly?'Crear clase semanal':'Crear clase';
      };
      field('frecuencia').addEventListener('change',()=>{if(canCustom&&field('frecuencia').value==='personalizada'){field('frecuencia').value='puntual';refresh();customEditor();return;}refresh();});refresh();
    };
    document.getElementById('new-class')?.addEventListener('click',openClass);
    document.getElementById('session-week-prev')?.addEventListener('click',()=>{sessionWeekOffset-=1;renderSessions();});document.getElementById('session-week-current')?.addEventListener('click',()=>{sessionWeekOffset=0;renderSessions();});document.getElementById('session-week-next')?.addEventListener('click',()=>{sessionWeekOffset+=1;renderSessions();});
    bind('.edit-session',id=>openSession(sessions.find(x=>x.id===id)));bind('.edit-series',id=>openSeries(series.find(x=>x.id===id)));
    bind('.end-series',id=>confirmDialog('Finalizar serie','No se crearán nuevas sesiones después de hoy. Las sesiones ya generadas conservan su histórico.',async()=>{await repos.sessions.endSeries(id);toast('Serie finalizada');await reload();},{confirmText:'Finalizar serie'}));
    bind('.exception-session',id=>{const se=sessions.find(x=>x.id===id);openForm({title:'Cambio en esta sesión',subtitle:'Afecta solo a esta fecha y se notificará a alumnos/familias del grupo.',fields:[{name:'estado',label:'Estado',type:'select',required:true,value:se.estado,options:['programada','en_curso','completada','cancelada'].map(x=>({value:x,label:x}))},{name:'monitor_nombre',label:'Monitor/a',value:se.monitor_nombre||''},{name:'hora_inicio',label:'Hora inicio',type:'time',value:String(se.hora_inicio||'').slice(0,5)},{name:'hora_fin',label:'Hora fin',type:'time',value:String(se.hora_fin||'').slice(0,5)},{name:'sala',label:'Sala',value:se.sala||''},{name:'motivo',label:'Motivo / aviso',type:'textarea',full:true,placeholder:'Salud, sustitución, festivo, cambio de sala…'}],submitText:'Guardar y notificar',onSubmit:async v=>{await repos.sessions.exception({sesion_id:id,...v});toast('Cambio guardado y notificado');await reload();}})});
    bind('.delete-session',id=>confirmDialog('Eliminar sesión','Solo se elimina si todavía no tiene reservas, asistencia ni check-ins. Si ya tuvo actividad, usa Cambios / cancelar y conserva su histórico.',async()=>{await repos.sessions.delete(id);toast('Sesión eliminada');await reload();},{confirmText:'Eliminar',danger:true}));
  }catch(e){if(!current())return;setError(e);setMainHtml(`${pageHeader('Sesiones')} ${empty('No se pudieron cargar las sesiones',humanError(e))}`)}
}

export async function renderAttendance(preferredSessionId=''){
  const current=trainingRenderScope('attendance');if(!current())return;
  const tx=(key)=>t(['club','attendance',key].join('.'));
  const scope=()=>JSON.stringify([state.session?.id,state.session?.club_id,state.session?.rol]);
  const openedScope=scope();
  const zone=state.session?.club?.zona_horaria||state.session?.zona_horaria||'Europe/Madrid';
  const day=localAttendanceClock(new Date(),zone).slice(0,10);
  setMainHtml('<div class="loading-card">'+esc(tx('saving'))+'</div>');
  try{
    const [sessions,groups,members,enrollments,initialAttendance,reservations]=await Promise.all([repos.sessions.attendanceList(day,preferredSessionId),repos.groups.list(),repos.members.list(),repos.members.enrollments(),repos.sessions.attendance(),repos.sessions.reservations()]);
    if(!current()||scope()!==openedScope||state.route!=='attendance')return;
    let attendance=initialAttendance.slice();
    const {options:activeSessions,selected}=selectAttendanceSessions(sessions,preferredSessionId,new Date(),zone);
    const canAttendance=has(state.session,'attendance'),canCheckin=has(state.session,'checkin');
    const statusKeys={presente:'present',ausente:'absent',retraso:'late',ausencia_justificada:'excused',pendiente:'pending'};
    const label=st=>statusKeys[st]?tx(statusKeys[st]):attendanceStateLabel(st);
    const cancelled=ses=>['cancelada','cancelado'].includes(ses?.estado);
    const upcoming=activeSessions.find(s=>!cancelled(s)&&attendanceStartKey(s)>=localAttendanceClock(new Date(),zone));
    const sessionOptions=activeSessions.map(s=>({value:s.id,label:`${String(s.fecha).slice(0,10)} · ${customClassName(s,groups.find(g=>g.id===s.grupo_id)?.nombre||'—')} · ${String(s.hora_inicio||'').slice(0,5)}`}));
    setMainHtml(`<section class="kx-attendance-premium"><header class="kx-attendance-head"><div><h1>${esc(tx('title'))}</h1><p>${esc(tx('subtitle'))}</p></div><button type="button" class="kx-att-help" data-kx-open-assist>${esc(tx('help'))} · Kombax Assist</button></header><section class="kx-att-session"><div id="attendance-summary"></div><label class="kx-att-select" for="attendance-session"><span>${esc(tx('session'))}</span><select id="attendance-session"><option value="">${esc(tx('select'))}</option>${sessionOptions.map(o=>`<option value="${esc(o.value)}" ${o.value===selected?'selected':''}>${esc(o.label)}</option>`).join('')}</select></label></section><div id="attendance-board"></div></section>`);
    const board=document.getElementById('attendance-board'),summary=document.getElementById('attendance-summary'),selector=document.getElementById('attendance-session');
    const alive=()=>current()&&board.isConnected&&scope()===openedScope&&state.route==='attendance';
    const pending=new Set(),key=(sid,mid)=>JSON.stringify([sid,mid]);
    const record=(sid,mid)=>attendance.find(a=>a.sesion_id===sid&&a.socio_id===mid);
    const replaceRecord=(sid,mid,st)=>{attendance=attendance.filter(a=>a.sesion_id!==sid||a.socio_id!==mid);attendance.unshift({sesion_id:sid,socio_id:mid,estado:st});};
    const states=['presente','ausente','retraso','ausencia_justificada'];
    const actionAllowed=(ses,st)=>st==='checkin'?canCheckin&&has(state.session,'checkin')&&canRecordClassCheckin(ses,new Date(),zone):canAttendance&&has(state.session,'attendance')&&canRecordAttendance(ses,st,new Date(),zone);
    const buttonHtml=(ses,mid,st,current)=>`<button type="button" class="kx-att-action ${st==='checkin'?'do-checkin':'set-att'}" data-id="${esc(mid)}" data-status="${st}" ${st==='checkin'?'':`aria-pressed="${st===current}"`} ${(!actionAllowed(ses,st)||pending.has(key(ses.id,mid)))?'disabled aria-disabled="true"':''}>${esc(st==='checkin'?tx('checkin'):label(st))}</button>`;
    function updateCard(sid,mid){
      if(!alive()||selector.value!==sid)return;
      const row=[...board.querySelectorAll('[data-att-member]')].find(el=>el.dataset.attMember===mid);
      const ses=sessions.find(s=>s.id===sid);if(!row||!ses)return;
      const st=record(sid,mid)?.estado||'pendiente',busy=pending.has(key(sid,mid));
      const badgeEl=row.querySelector('[data-att-state]');badgeEl.dataset.state=statusKeys[st]?st:'pendiente';badgeEl.textContent=label(st);
      row.setAttribute('aria-busy',String(busy));
      row.querySelectorAll('button[data-status]').forEach(b=>{const action=b.dataset.status;b.disabled=busy||!actionAllowed(ses,action);b.setAttribute('aria-disabled',String(b.disabled));if(action!=='checkin')b.setAttribute('aria-pressed',String(action===st));});
    }
    function assertAction(ses,st){
      if(!alive())throw new Error(tx('contextChanged'));
      if(!actionAllowed(ses,st))throw new Error(tx(st==='checkin'?!has(state.session,'checkin')?'noPermission':'checkinDayHint':!has(state.session,'attendance')?'noPermission':'blockedHint'));
    }
    async function save(ses,mid,st,payload={}){
      assertAction(ses,st);
      const sid=ses.id,k=key(sid,mid);if(pending.has(k))return;
      pending.add(k);updateCard(sid,mid);
      try{
        if(st==='checkin'){
          await repos.sessions.checkin({sesion_id:sid,socio_id:mid,...payload});
          if(!alive())return;
          try{const rows=await repos.sessions.attendance(800);if(!alive())return;const actual=rows.find(a=>a.sesion_id===sid&&a.socio_id===mid);if(!actual){toast(tx('checkinUnconfirmed'),'warning');return;}replaceRecord(sid,mid,actual.estado);toast(tx('checkinSaved'));}
          catch{if(alive())toast(tx('checkinUnconfirmed'),'warning');}
        }else{
          await repos.sessions.saveAttendance({sesion_id:sid,socio_id:mid,estado:st});
          if(!alive())return;replaceRecord(sid,mid,st);toast(tx('saved'));
        }
      }finally{pending.delete(k);updateCard(sid,mid);}
    }
    const draw=(sid)=>{
      const ses=sessions.find(s=>s.id===sid);if(!ses){summary.innerHTML='';board.innerHTML=empty(tx('noSession'));return;}
      const future=!cancelled(ses)&&!canRecordAttendance(ses,'presente',new Date(),zone);
      const ids=new Set(enrollments.filter(e=>e.grupo_id===ses.grupo_id&&e.activa).map(e=>e.socio_id));const list=members.filter(m=>ids.has(m.id));const confirmedCount=reservations.filter(r=>r.sesion_id===sid&&r.estado==='confirmada').length;const g=groups.find(x=>x.id===ses.grupo_id);
      summary.innerHTML=`<div class="kx-att-session-badges">${upcoming?.id===sid?`<span class="kx-att-next">${esc(tx('next'))}</span>`:''}<span>${esc(tx(cancelled(ses)?'cancelled':future?'future':'current'))}</span></div><div class="kx-att-session-title"><strong>${esc(customClassName(ses,g?.nombre||'—'))}</strong><span>${esc(dateFmt(ses.fecha))} · ${esc(String(ses.hora_inicio||'').slice(0,5))}${ses.hora_fin?' – '+esc(String(ses.hora_fin).slice(0,5)):''}</span></div>${customClassViewButton(ses)}`;
      summary.querySelector('[data-kx-custom-plan]')?.addEventListener('click',()=>{if(alive()&&selector.value===sid)openCustomClassDetail(ses,g?.nombre);});
      const rows=list.map(m=>{const st=record(sid,m.id)?.estado||'pendiente',r=reservations.find(x=>x.sesion_id===sid&&x.socio_id===m.id);const rLabel=r?.estado==='confirmada'?tx('confirmed'):r?.estado==='cancelada'?tx('cancelled'):tx('unconfirmed');return `<article class="kx-att-member" data-att-member="${esc(m.id)}" aria-busy="${pending.has(key(sid,m.id))}"><div class="kx-att-person"><span class="kx-att-avatar" aria-hidden="true">${esc(String(m.nombre||'').slice(0,1)+String(m.apellidos||'').slice(0,1))}</span><strong>${esc([m.nombre,m.apellidos].filter(Boolean).join(' '))}</strong></div><div class="kx-att-facts"><div><small>${esc(tx('reservation'))}</small><span class="kx-att-pill" data-state="${r?.estado==='confirmada'?'presente':r?.estado==='cancelada'?'ausente':'pendiente'}">${esc(rLabel)}</span></div><div><small>${esc(tx('status'))}</small><span class="kx-att-pill" data-att-state data-state="${statusKeys[st]?st:'pendiente'}" aria-live="polite">${esc(label(st))}</span></div></div><div class="kx-att-actions">${canAttendance?states.map(st=>buttonHtml(ses,m.id,st,record(sid,m.id)?.estado)).join(''):''}${canCheckin?buttonHtml(ses,m.id,'checkin'):''}</div></article>`;});
      board.innerHTML=`${future||cancelled(ses)?`<p class="kx-att-note" role="status">${esc(tx(cancelled(ses)?'cancelledHint':'futureHint'))}</p>`:''}${canCheckin&&!canRecordClassCheckin(ses,new Date(),zone)?`<p class="kx-att-note" role="status">${esc(tx('checkinDayHint'))}</p>`:''}<div class="kx-att-metrics"><div><span>${esc(tx('confirmed'))}</span><strong>${confirmedCount}${g?.plazas?'/'+esc(g.plazas):''}</strong></div><div><span>${esc(tx('enrolled'))}</span><strong>${list.length}</strong></div></div><div class="kx-att-list">${rows.length?rows.join(''):empty(tx('noMembers'))}</div>`;
      board.querySelectorAll('.set-att').forEach(b=>b.addEventListener('click',async()=>{try{await save(ses,b.dataset.id,b.dataset.status);}catch(e){if(alive())toast(humanError(e),'error');}}));
      board.querySelectorAll('.do-checkin').forEach(b=>b.addEventListener('click',()=>{try{assertAction(ses,'checkin');openForm({title:tx('checkinTitle'),subtitle:tx('checkinManualHint'),fields:[{name:'codigo',label:tx('code'),help:tx('checkinCodeHelp')},{name:'metodo',label:tx('method'),type:'select',required:true,value:'manual',options:[['manual','manual'],['codigo','codeMethod']].map(([value,label])=>({value,label:tx(label)}))}],onSubmit:v=>save(ses,b.dataset.id,'checkin',v)});}catch(e){if(alive())toast(humanError(e),'error');}}));
    };
    selector.addEventListener('change',e=>draw(e.target.value));draw(selected);
  }catch(e){if(current()&&scope()===openedScope&&state.route==='attendance'){setError(e);setMainHtml(`${pageHeader('Asistencia')} ${empty('No se pudo cargar la asistencia',humanError(e))}`);}}
}

export async function renderTracking(){
  const current=trainingRenderScope('tracking');if(!current())return;
  setMainHtml('<div class="loading-card">Cargando seguimiento…</div>');
  try{
    const [items,members]=await Promise.all([repos.tracking.list(trackingLimit),repos.members.list()]);if(!current())return;const can=has(state.session,'tracking');
    const rows=items.map(x=>`<tr><td>${dateFmt(x.fecha)}</td><td><strong>${esc(members.find(m=>m.id===x.socio_id)?.nombre||'—')}</strong></td><td>${esc(x.tipo)}</td><td>${esc(x.nota)}</td><td>${badge(x.visibilidad,'neutral')}</td></tr>`);
    setMainHtml(`${pageHeader('Seguimiento','Notas educativas y evolución',`${can?'<button class="btn btn-primary" id="new-tracking">Nueva nota</button>':''}<a class="btn btn-ghost" href="#archive">Histórico</a>`)}${card('Registros',`${rows.length?table(['Fecha','Alumno','Tipo','Nota','Visibilidad'],rows):empty('Sin registros de seguimiento')}${items.length>=trackingLimit&&trackingLimit<500?'<div class="load-more-wrap"><button class="btn btn-ghost" id="load-more-tracking">Ver historial anterior</button></div>':''}`)}`);
    document.getElementById('load-more-tracking')?.addEventListener('click',()=>{trackingLimit=Math.min(500,trackingLimit+100);renderTracking();});
    document.getElementById('new-tracking')?.addEventListener('click',()=>openForm({title:'Nueva nota de seguimiento',fields:[{name:'socio_id',label:'Alumno',type:'select',required:true,options:options(members,m=>`${m.apellidos}, ${m.nombre}`)},{name:'fecha',label:'Fecha',type:'date',value:isoDate(),required:true},{name:'tipo',label:'Tipo',required:true,placeholder:'progreso, conducta, objetivo…'},{name:'visibilidad',label:'Visibilidad',type:'select',value:'equipo',options:['equipo','direccion_monitor','familia'].map(x=>({value:x,label:x}))},{name:'nota',label:'Nota',type:'textarea',full:true,required:true}],onSubmit:async v=>{await repos.tracking.save(v);toast('Seguimiento guardado');await renderTracking();}}));
  }catch(e){if(!current())return;setError(e);setMainHtml(`${pageHeader('Seguimiento')} ${empty('No se pudo cargar el seguimiento',humanError(e))}`)}
}


export async function renderProgress(){
  const current=trainingRenderScope('progress');if(!current())return;
  setMainHtml('<div class="loading-card">Cargando progreso…</div>');
  try{
    const rowsData=await repos.progress.list();if(!current())return;
    const rows=rowsData.map(x=>{
      const total=Number(x.asistencias_registradas||0),present=Number(x.asistencias_presentes||0);
      const pct=total?Math.round((present/total)*100):0;
      return `<tr><td><strong>${esc(x.apellidos||'')}, ${esc(x.nombre||'')}</strong></td><td>${esc(x.grado_actual||'—')}</td><td>${present}/${total}${total?` · ${pct}%`:''}</td><td>${dateFmt(x.ultima_graduacion)}</td><td>${esc(x.observaciones_seguimiento||0)}</td></tr>`;
    });
    setMainHtml(`${pageHeader('Progreso','Vista calculada desde asistencia, graduaciones y seguimiento')}${card('Evolución',rows.length?table(['Alumno','Grado actual','Asistencia','Última graduación','Observaciones'],rows):empty('Sin datos de progreso'))}`);
  }catch(e){if(!current())return;setError(e);setMainHtml(`${pageHeader('Progreso')} ${empty('No se pudo cargar el progreso',humanError(e))}`)}
}
