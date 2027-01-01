import {familyManagerHtml,openFamilyCard} from '../ui/family-card.js';
import {openNutritionCoachReports} from './nutrition-20236.js';
import {nutritionCopy as NC} from '../i18n/nutrition-copy-20236.js';
import {canFederationDocumentIntake,openFederationMemberFiles} from './federation-document-intake.js';
import {federationIntakeCopy} from '../i18n/federation-document-intake-copy.js';
import {getLocale as fedIntakeLocale} from '../i18n/index.js';
import {studentInviteCopy as SI,optionalStudentEmailCopy} from '../i18n/student-invite-copy.js';
import {clubFighterCopy as F} from '../i18n/club-fighter-copy.js';
import {clubFighterDelegationCopy as D} from '../i18n/club-fighter-delegation-copy.js';
import {canPrepareClubFighter} from './sport-card-organizations.js';
import {memberSportCopy as MS} from '../i18n/member-sport-record-copy.js';
import {clubCardManagerEntryHtml,clubCardManagerEntryAvailable,bindClubCardDemoEntry} from '../ui/club-card-entry.js';
import {chusAdminCopy} from '../i18n/chus-admin-copy.js';
import {maskContactEmail} from '../core/admin-display-privacy.js';
import {releaseReady} from '../core/release-readiness.js';
import {listStudentInvites,memberInvitationBadge,studentInvitesPanel,bindStudentInvitePanel,openFutureStudentInvite,openBoundStudentInvite,reviewStudentInvitation} from './student-invites-admin.js';
import { repos } from '../core/repositories.js';
import {backend,client} from '../core/backend.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import { state } from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import { has } from '../core/permissions.js';
import { esc, byName, dateFmt, isoDate, humanError } from '../core/utils.js';
import { pageHeader, progress, quickRow, card, table, empty, badge, openForm, openDetail, discardModalLayer, confirmDialog, toast, setError, setMainHtml } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { clubInviteUrl, studentInviteText, shareInvitation, copyInvitation } from '../core/invitations.js';
import { migrationAssistBanner, openMigrationPreparation } from './customer-operations.js';
import {mountMemberEnrollmentPicker} from '../ui/member-enrollment-picker.js';
import {openMemberClubLinkResolution} from '../ui/club-member-link-resolution.js';
import {bindEnrollmentGroups,validateEnrollmentSelection} from '../core/member-enrollment.js';
import {openEnrollmentSheet,enrollmentSheetAllowed} from './enrollment-sheet-admin.js';
import {enrollmentSheetCopy as ES} from '../i18n/enrollment-sheet-copy.js';

const DAYS=['','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const DOC_TYPES=[['inscripcion_asociacion','Inscripción asociación'],['contrato_alta','Ficha / contrato de alta'],['autorizacion','Autorización'],['consentimiento','Consentimiento'],['tutor','Documentación tutor/a'],['certificado','Certificado'],['medico','Documento médico'],['identidad','Identidad'],['otro','Otro']];
const bind=(selector,fn)=>document.querySelectorAll(selector).forEach(el=>el.addEventListener('click',()=>fn(el.dataset.id,el)));
const options=(rows,label=(r)=>r.nombre)=>rows.map(r=>({value:r.id,label:label(r)}));
const ageFromDob=(dob)=>{if(!dob)return null;const d=new Date(`${String(dob).slice(0,10)}T00:00:00`);if(Number.isNaN(d.getTime()))return null;const now=new Date();let age=now.getFullYear()-d.getFullYear();const m=now.getMonth()-d.getMonth();if(m<0||(m===0&&now.getDate()<d.getDate()))age--;return age;};

// Name tokens are order-independent and accent-insensitive; a match is never a selection.
const memberSearchKey=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().trim();
const memberMatches=(text,query)=>memberSearchKey(query).split(/\s+/).every(word=>memberSearchKey(text).includes(word));
const memberGroupMatches=(ids,group)=>!group||(group==='none'?!ids.length:ids.includes(group));
const memberGroupLabel=g=>g.nombre+(g.activo?'':' (archivado)');
const memberGroupOptions=groups=>'<option value="">Todos los grupos</option><option value="none">Sin grupo asignado</option>'+groups.map(g=>'<option value="'+esc(g.id)+'">'+esc(memberGroupLabel(g))+'</option>').join('');
function openEnrollmentMemberSelector({members,groups,activeLinks,current,onExisting,onNew}){
  if(!current()||!enrollmentSheetAllowed())return;
  const session=state.session,context=accountContextKey(session),scopeValid=captureCommerceContext();
  const modal=openDetail({title:'Crear inscripción',subtitle:'Elige una ficha existente para reutilizar sus datos. Solo crea un alumno si no está registrado.',width:'740px',closeMode:'back',body:
    '<section class="kx-enrollment-sheet es-guided-brand"><div class="es-panel"><div class="es-grid"><label>Buscar por nombre o apellidos<input type="search" data-enrollment-search autocomplete="off"></label><label>Grupo<select data-enrollment-group>'+memberGroupOptions(groups)+'</select></label></div><p data-enrollment-count role="status" class="es-muted"></p><div data-enrollment-results></div><div class="es-actions"><button type="button" class="btn btn-ghost" data-enrollment-more hidden>Ver más</button></div></div><section class="es-panel"><h3>¿No existe la ficha?</h3><p class="es-muted">Comprueba los nombres parecidos antes de crear otro alumno. Podrás completar sus datos y preparar su inscripción al guardar.</p><button class="btn btn-primary" type="button" data-enrollment-new>Crear alumno e inscripción</button></section></section>'});
  modal.discard=()=>discardModalLayer(modal.wrap);
  const valid=()=>current()&&scopeValid()&&state.session===session&&accountContextKey(state.session)===context&&enrollmentSheetAllowed();
  bindCommerceViewGuard(valid,modal);
  const host=modal.wrap.querySelector('[data-enrollment-results]'), count=modal.wrap.querySelector('[data-enrollment-count]'),search=modal.wrap.querySelector('[data-enrollment-search]'),group=modal.wrap.querySelector('[data-enrollment-group]'),more=modal.wrap.querySelector('[data-enrollment-more]');
  const names=new Map(groups.map(g=>[g.id,g.nombre]));let limit=30,matched=[];
  const refresh=()=>{
    if(!valid())return;
    matched=members.filter(m=>memberMatches([m.nombre,m.apellidos].join(' '),search.value)&&memberGroupMatches((activeLinks.get(m.id)||[]).map(l=>l.grupo_id).filter(Boolean),group.value));
    count.textContent=matched.length+' fichas encontradas';more.hidden=matched.length<=limit;
    host.innerHTML=matched.slice(0,limit).map(m=>{
      const labels=[...new Set((activeLinks.get(m.id)||[]).map(l=>names.get(l.grupo_id)).filter(Boolean))].join(', ')||'Sin grupo asignado';
      const nameLabel=[m.nombre,m.apellidos].join(' ');
      return '<div class="es-record es-member-option"><strong>'+esc(nameLabel)+'</strong><span class="es-muted">'+esc(labels+' · '+(m.estado||'')+' · Alta: '+dateFmt(m.fecha_alta)+' · Ref. '+String(m.id).slice(-8))+'</span><button type="button" class="btn btn-ghost" data-enrollment-member="'+esc(m.id)+'">Usar esta ficha</button></div>';
    }).join('')||'<p class="es-muted">No hay alumnos que coincidan. Revisa los filtros antes de crear una ficha.</p>';
  };
  search.addEventListener('input',()=>{limit=30;refresh();});group.addEventListener('change',()=>{limit=30;refresh();});more.addEventListener('click',()=>{limit+=30;refresh();});
  host.addEventListener('click',ev=>{const b=ev.target.closest('[data-enrollment-member]');if(!b||!valid())return;const m=matched.find(r=>r.id===b.dataset.enrollmentMember);if(!m)return;modal.back();if(valid())onExisting(m.id);});
  modal.wrap.querySelector('[data-enrollment-new]').addEventListener('click',()=>{if(!valid())return;if(!window.confirm('¿Has comprobado que este alumno no existe, también sin filtros? Si ya tiene ficha, vuelve y úsala.'))return;modal.back();if(valid())onNew();});
  refresh();
}

function groupFields(disciplines,schedules=[]){
  const rows=[0,1,2,3,4,5,6].map(i=>schedules[i]||{});
  const f=[
    {name:'disciplina_id',label:'Disciplina',type:'select',required:true,options:options(disciplines.filter(d=>d.activa))},
    {name:'nombre',label:'Nombre',required:true},{name:'monitor_nombre',label:'Monitor/a'},{name:'sala',label:'Sala'},
    {name:'edad_min',label:'Edad mínima',type:'number',min:0},{name:'edad_max',label:'Edad máxima',type:'number',min:0},{name:'plazas',label:'Plazas',type:'number',min:1},{name:'activo',label:'Grupo activo',type:'checkbox',value:true}
  ];
  rows.forEach((r,i)=>{const n=i+1;f.push({name:`dia_${n}`,label:`Horario ${n} · día`,type:'select',options:DAYS.slice(1).map((d,j)=>({value:j+1,label:d})),value:r.dia_semana||''});f.push({name:`inicio_${n}`,label:`Horario ${n} · inicio`,type:'time',value:r.hora_inicio?.slice(0,5)||''});f.push({name:`fin_${n}`,label:`Horario ${n} · fin`,type:'time',value:r.hora_fin?.slice(0,5)||''});});
  return f;
}
function collectSchedules(v){const out=[];for(let i=1;i<=7;i++){if(v[`dia_${i}`]&&v[`inicio_${i}`]&&v[`fin_${i}`])out.push({dia_semana:Number(v[`dia_${i}`]),hora_inicio:v[`inicio_${i}`],hora_fin:v[`fin_${i}`]});}return out;}

export async function renderGroups(){
  setMainHtml('<div class="loading-card">Cargando grupos…</div>');
  try{
    const [allGroups,schedules,disciplines,enrollments]=await Promise.all([repos.groups.list(),repos.groups.schedules(),repos.catalog.disciplines(),repos.members.enrollments()]);
    const groups=allGroups;groups.sort(byName);const can=has(state.session,'group');
    const cards=groups.map(g=>{const d=disciplines.find(x=>x.id===g.disciplina_id);const hs=schedules.filter(h=>h.grupo_id===g.id).map(h=>`${DAYS[h.dia_semana]} ${String(h.hora_inicio).slice(0,5)}–${String(h.hora_fin).slice(0,5)}`);const count=new Set(enrollments.filter(e=>e.grupo_id===g.id&&e.activa).map(e=>e.socio_id)).size;const cap=Number(g.plazas||0),pct=cap?Math.min(100,Math.round(count/cap*100)):0;return `<section class="card brand-card"><div class="card-head"><div><div class="page-kicker">${esc(d?.nombre||'Disciplina')}</div><h2 style="font-size:20px">${esc(g.nombre)}</h2></div><div class="row-actions">${badge(g.activo?'Activo':'Archivado',g.activo?'ok':'neutral')}${can?`<button class="btn btn-ghost btn-sm edit-group" data-id="${esc(g.id)}">${icon('edit',{size:14})} Editar</button><button class="btn btn-ghost btn-sm archive-group" data-id="${esc(g.id)}">${g.activo?'Archivar':'Reactivar'}</button><button class="btn btn-danger btn-sm delete-group" data-id="${esc(g.id)}">${icon('trash',{size:14})} Eliminar</button>`:''}</div></div><div class="grid-2" style="gap:12px"><div><small class="muted">HORARIOS</small><p style="line-height:1.7;margin:8px 0 0">${hs.length?hs.map(esc).join('<br>'):'—'}</p></div><div><small class="muted">MONITOR / SALA</small><p style="line-height:1.7;margin:8px 0 0">${esc(g.monitor_nombre||'Sin asignar')}<br>${esc(g.sala||'—')}</p></div></div><div style="margin-top:18px;display:flex;justify-content:space-between;align-items:end"><div><small class="muted">OCUPACIÓN</small><strong style="display:block;font-size:24px;margin-top:4px">${count}/${g.plazas||'—'}</strong></div><span class="muted">${pct}%</span></div>${progress(pct)}</section>`}).join('');
    setMainHtml(`${pageHeader(state.session?.rol==='monitor'?'Mis grupos':'Grupos y horarios',state.session?.rol==='monitor'?'Grupos asignados a tu perfil':'Clases regulares, ocupación y responsables',can?'<button class="btn btn-primary" id="new-group">Nuevo grupo</button>':'','Club')}<div class="grid-2">${cards||empty('Sin grupos')}</div>`);
    const reload=()=>renderGroups();
    const open=(g={})=>openForm({title:g.id?'Editar grupo':'Nuevo grupo',fields:groupFields(disciplines,schedules.filter(h=>h.grupo_id===g.id)),initial:g,onSubmit:async v=>{await repos.groups.save({...g,...v,id:g.id||null,horarios:collectSchedules(v)});toast('Grupo guardado');await reload();},width:'840px'});
    document.getElementById('new-group')?.addEventListener('click',()=>open());bind('.edit-group',id=>open(groups.find(x=>x.id===id)));
    bind('.archive-group',id=>{const g=groups.find(x=>x.id===id);confirmDialog(g.activo?'Archivar grupo':'Reactivar grupo',g.activo?'El grupo dejará de ofrecerse para nuevas matrículas, pero conservará su histórico.':'El grupo volverá a estar activo.',async()=>{await repos.groups.save({...g,activo:!g.activo,horarios:schedules.filter(h=>h.grupo_id===g.id).map(h=>({dia_semana:h.dia_semana,hora_inicio:String(h.hora_inicio).slice(0,5),hora_fin:String(h.hora_fin).slice(0,5)}))});toast(g.activo?'Grupo archivado':'Grupo reactivado');await reload();},{confirmText:g.activo?'Archivar':'Reactivar'});});
    bind('.delete-group',id=>confirmDialog('Eliminar grupo','Solo se elimina si no tiene matrículas ni sesiones relacionadas. Si ya tuvo actividad, archiva el grupo para conservar el histórico.',async()=>{await repos.groups.delete(id);toast('Grupo eliminado');await reload();},{confirmText:'Eliminar',danger:true}));
  }catch(e){setError(e);setMainHtml(`${pageHeader('Grupos y horarios')} ${empty('No se pudieron cargar los grupos',humanError(e))}`)}
}

async function loadMemberRelations(){const [disciplines,grades,groups,tariffs]=await Promise.all([repos.catalog.disciplines(),repos.catalog.grades(),repos.groups.list(),repos.tariffs.list()]);return {disciplines,grades,groups,tariffs};}
function memberFields(r,m={}){return [
  {name:'fecha_alta',label:'Fecha de incorporación al club',type:'date',help:'Puede ser anterior al registro en KOMBAX. No cambia la fecha de creación de la cuenta.'},
  {name:'nombre',label:'Nombre',required:true},{name:'apellidos',label:'Apellidos',required:true},{name:'fecha_nacimiento',label:'Fecha de nacimiento',type:'date'},
  {name:'telefono',label:'Teléfono'},{name:'email',label:'Email',type:'email',help:optionalStudentEmailCopy()},{name:'tutor_nombre',label:'Tutor/a'},
  {name:'disciplina_id',label:'Disciplina · opcional',type:'select',options:options(r.disciplines.filter(d=>d.activa)),help:'La ficha puede guardarse sin disciplina y completarse después.'},{name:'grupo_id',label:'Grupo · opcional',type:'select',options:options(r.groups.filter(g=>g.activo)),help:'No es necesario asignar grupo para registrar al alumno.'},
  {name:'grado_id',label:'Grado',type:'select',options:options(r.grades.filter(g=>g.activo),g=>`${r.disciplines.find(d=>d.id===g.disciplina_id)?.nombre||''} · ${g.nombre}`)},
  {name:'tarifa_id',label:ES.tariff,type:'select',options:options(r.tariffs.filter(t=>t.activa||t.id===m.tarifa_id),t=>[t.nombre,t.importe==null?null:Number(t.importe).toFixed(2)+' €',t.periodicidad,t.matricula==null?null:ES.entryFee+': '+Number(t.matricula).toFixed(2)+' €'].filter(Boolean).join(' · ')),help:ES.tariffSelectionHelp},
  {name:'estado',label:'Estado',type:'select',required:true,options:['prealta','activo','baja','suspendido'].map(x=>({value:x,label:x}))},
  {name:'contacto_emergencia',label:'Contacto de emergencia'},{name:'telefono_emergencia',label:'Teléfono emergencia'},{name:'notas_internas',label:'Notas internas',type:'textarea',full:true}
]}

async function renderMonitorMembers(){
  setMainHtml('<div class="loading-card">Cargando tus alumnos…</div>');
  try{
    const members=await repos.scopes.students();
    const rows=(members||[]).map(m=>`<tr data-member-row data-search="${esc(`${m.nombre||''} ${m.apellidos||''} ${m.email||''} ${m.telefono||''} ${m.disciplinas||''} ${m.grupos||''}`.toLowerCase())}" data-status="${esc(m.estado||'')}"><td><strong>${esc(m.apellidos||'')}, ${esc(m.nombre||'')}</strong></td><td>${m.edad==null?'—':`${Number(m.edad)} años`}</td><td>${esc(m.disciplinas||'—')}<br><small>${esc(m.grupos||'')}</small></td><td>${m.email||m.telefono?`${esc(maskContactEmail(m.email))}${m.email&&m.telefono?'<br>':''}<small>${esc(m.telefono||'')}</small>`:'<span class="muted">Privado</span>'}</td><td>${badge(m.estado||'—',m.estado==='activo'?'ok':m.estado==='suspendido'?'warn':'neutral')}</td>${releaseReady('nutrition20236')?`<td><button class="btn btn-ghost btn-sm" data-nut-coach-member="${esc(m.id)}">${esc(NC('report'))}</button></td>`:''}</tr>`);
    setMainHtml(`${pageHeader('Mis alumnos','Solo alumnos asignados a tus ámbitos o grupos. Los datos administrativos, familiares, documentales y financieros permanecen separados.','','Privacidad')}
      <div class="alert alert-info"><strong>Acceso por ámbito</strong><span>Si un alumno pertenece a otro monitor no aparecerá aquí. El contacto solo se muestra cuando el Gestor lo autoriza expresamente.</span></div>
      <div class="filter-bar"><input id="member-search" type="search" placeholder="Buscar por alumno, disciplina o grupo…"><select id="member-status"><option value="">Todos los estados</option>${['activo','prealta','suspendido','baja'].map(x=>`<option value="${x}">${x}</option>`).join('')}</select><span class="badge badge-neutral" id="member-count" role="status" aria-live="polite">${members.length} alumnos</span></div>
      ${card('Alumnos asignados',rows.length?table(['Alumno','Edad','Actividad','Contacto','Estado',...(releaseReady('nutrition20236')?[NC('report')]:[])],rows):empty('Sin alumnos asignados','Pide al Gestor o Coordinación que te asigne un ámbito, alumnos o grupos.'))}`);
    const monitorContext=accountContextKey(state.session),monitorClub=state.session?.club_id;document.querySelectorAll('[data-nut-coach-member]').forEach(b=>b.addEventListener('click',()=>{const valid=()=>state.session?.rol==='monitor'&&accountContextKey(state.session)===monitorContext&&state.session?.club_id===monitorClub;if(valid())openNutritionCoachReports({clubId:monitorClub,kind:'member',id:b.dataset.nutCoachMember,isCurrent:valid});}));
    const applyFilter=()=>{const q=String(document.getElementById('member-search')?.value||'').trim().toLowerCase(),st=document.getElementById('member-status')?.value||'';let visible=0;document.querySelectorAll('[data-member-row]').forEach(row=>{const show=(!q||row.dataset.search.includes(q))&&(!st||row.dataset.status===st);row.hidden=!show;if(show)visible++;});const c=document.getElementById('member-count');if(c)c.textContent=`${visible} alumnos`;};
    document.getElementById('member-search')?.addEventListener('input',applyFilter);document.getElementById('member-status')?.addEventListener('change',applyFilter);
  }catch(e){setError(e);setMainHtml(`${pageHeader('Mis alumnos')} ${empty('No se pudieron cargar tus alumnos',humanError(e))}`)}
}

const memberSportEntryAllowed=(m,session=state.session)=>Boolean(releaseReady('memberSportRecord20237')&&canPrepareClubFighter(session)&&client.session?.user?.id===session?.id&&(!session.active_club_role||session.active_club_role===session.rol)&&m?.club_id===session.club_id&&m?.estado==='activo'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(m?.id||''));
async function openMemberSportEntry(m,isCurrent,anchor){
 const session=state.session,context=accountContextKey(session),scope=captureCommerceContext({anchor});
 const current=()=>isCurrent()&&scope()&&state.session===session&&accountContextKey(state.session)===context&&memberSportEntryAllowed(m,session);
 if(!current())return;try{const mod=await import('./member-sport-record.js');if(current())return mod.openMemberSportRecord(m.club_id,m.id);}catch(e){if(current())setError(e);}
}
function openMemberEditor(m,relations,enrollments,reload,{prepareSheet=false,returnToEnrollment=false,isCurrent=()=>true}={}){
      const openedIn=accountContextKey(state.session);let stale=false;const invalidate=()=>{stale=true;};
      let selection=()=>[],sheetAfter=null;
      const modal=openForm({title:m.id?'Editar alumno y matrículas':prepareSheet?'Nuevo alumno e inscripción':'Nuevo alumno',subtitle:'Una sola ficha. Puedes añadir varias disciplinas y varios grupos sin sustituir las matrículas anteriores.',fields:[...memberFields(relations,m).filter(f=>!['disciplina_id','grupo_id','grado_id'].includes(f.name)),...(enrollmentSheetAllowed()&&!returnToEnrollment?[{name:'enrollment_sheet_after',label:ES.openAfter,type:'checkbox',value:prepareSheet,full:true}]:[])],initial:m,onSubmit:async v=>{
        if(stale||!isCurrent()||openedIn!==accountContextKey(state.session)||!has(state.session,'member'))throw Error('KOMBAX_CONTEXT_CHANGED');
        const {enrollment_sheet_after,...memberValues}=v;const result=await repos.members.saveBatch({...m,...memberValues,id:m.id||null},selection());if(!/^[-0-9a-f]{36}$/i.test(result?.socio_id||'')||(m.id&&result.socio_id!==m.id))throw Error('No se pudo confirmar la ficha guardada. Actualiza el listado antes de volver a intentarlo.');if(enrollment_sheet_after&&enrollmentSheetAllowed()&&openedIn===accountContextKey(state.session))sheetAfter=result.socio_id;toast('Ficha y matrículas guardadas');await reload();
      },width:'900px',popOnSave:returnToEnrollment});
      window.addEventListener(accountContextChanged,invalidate);modal.wrap.addEventListener('kx:modal-before-close',()=>{window.removeEventListener(accountContextChanged,invalidate);const id=sheetAfter;sheetAfter=null;if(id&&!stale&&openedIn===accountContextKey(state.session)&&enrollmentSheetAllowed())queueMicrotask(()=>openEnrollmentSheet(id));},{once:true});
      selection=mountMemberEnrollmentPicker(modal.form,{...relations,enrollments,memberId:m.id,allowWithoutGroup:true});
      if(memberSportEntryAllowed(m)){
       const row=document.createElement('div');row.className='field full';const btn=document.createElement('button');btn.type='button';btn.className='btn btn-ghost';btn.dataset.memberSportEdit='';btn.textContent=MS('entry');row.append(btn);modal.form.querySelector('.form-grid')?.append(row);
       btn.addEventListener('click',()=>openMemberSportEntry(m,()=>!stale&&modal.wrap.isConnected&&openedIn===accountContextKey(state.session),btn));
      }
      modal.form.querySelector('.form-grid')?.insertAdjacentHTML('beforeend',`<div class="field full alert alert-info"><span>${esc(SI('identityHelp'))}</span></div>`);
      return modal;
    }
// The QR reader opens the same member editor, not a second member database.
export async function openMemberRecordFromQr(memberId,clubId,isCurrent=()=>true,{returnToEnrollment=false,onSaved=()=>{}}={}){
  const session=state.session,context=accountContextKey(session),scopeValid=captureCommerceContext();
  const current=()=>client.session?.user?.id===session?.id&&scopeValid()&&isCurrent()&&state.session===session&&accountContextKey(state.session)===context&&state.session?.club_id===clubId&&has(state.session,'member');
  if(!current()||!/^[-0-9a-f]{36}$/i.test(memberId)||!/^[-0-9a-f]{36}$/i.test(clubId))return false;
  const [rows,relations,enrollments]=await Promise.all([
    backend.select('socios','select=*&club_id=eq.'+encodeURIComponent(clubId)+'&id=eq.'+encodeURIComponent(memberId)+'&limit=1'),
    loadMemberRelations(),
    backend.select('socio_disciplinas','select=*&club_id=eq.'+encodeURIComponent(clubId)+'&socio_id=eq.'+encodeURIComponent(memberId))
  ]);
  if(!current()||!Array.isArray(rows)||rows.length!==1||rows[0].id!==memberId||rows[0].club_id!==clubId)return false;
  const editor=openMemberEditor(rows[0],relations,enrollments,onSaved,{returnToEnrollment,isCurrent:current});
  editor.discard=()=>discardModalLayer(editor.wrap);
  bindCommerceViewGuard(()=>scopeValid()&&client.session?.user?.id===session.id&&has(state.session,'member'),editor);
  return true;
}

let memberRenderSequence=0;
export async function renderMembers(){
  const sequence=++memberRenderSequence,session=state.session,context=accountContextKey(session),route=state.route;
  const current=()=>sequence===memberRenderSequence&&state.session===session&&accountContextKey(state.session)===context&&state.route===route;
  if(state.session?.rol==='monitor')return renderMonitorMembers();
  setMainHtml('<div class="loading-card">Cargando alumnos…</div>');
  try{
    const can=has(state.session,'member');const canCodes=['direccion','coordinacion'].includes(state.session?.rol);const [members,enrollments,relations,documents,accessCodes,claims,interests,studentInvites]=await Promise.all([repos.members.list(),repos.members.enrollments(),loadMemberRelations(),repos.documents.list().catch(()=>[]),canCodes?repos.accessCodes.get():Promise.resolve(null),can?repos.members.claims().catch(()=>[]):Promise.resolve([]),can?repos.members.interests().catch(()=>[]):Promise.resolve([]),can?listStudentInvites():Promise.resolve({rows:[],available:false})]);
    if(!current())return;
    const groupByMember=(rows)=>{const index=new Map();for(const row of rows){const key=row.socio_id;if(!index.has(key))index.set(key,[]);index.get(key).push(row);}return index;};
    const activeLinks=groupByMember(enrollments.filter(x=>x.activa));
    const activeDocs=groupByMember(documents.filter(d=>d.estado!=='archivado'&&d.estado!=='sustituido'));
    const disciplineNames=new Map(relations.disciplines.map(d=>[d.id,d.nombre]));
    const groupNames=new Map(relations.groups.map(g=>[g.id,g.nombre]));
    const accessLabel={sin_activar:'Sin activar',invitacion_pendiente:'Invitación pendiente',vinculacion_pendiente:'Vinculación pendiente',activo:'Activo en KOMBAX'};
    const rowFor=(m)=>{const links=activeLinks.get(m.id)||[];const names=[...new Set(links.map(l=>disciplineNames.get(l.disciplina_id)).filter(Boolean))].join(', ');const groups=links.map(l=>groupNames.get(l.grupo_id)).filter(Boolean).join(', ');const docs=activeDocs.get(m.id)||[];const access=m.kombax_acceso_estado||(m.perfil_id?'activo':'sin_activar');const age=ageFromDob(m.fecha_nacimiento);const needsTutor=age!=null&&age<16;const noAccessEmail=!String(m.kombax_acceso_email||m.email||'').trim();const invitationBadge=memberInvitationBadge(m,studentInvites);const displayAccess=invitationBadge?.label||(access==='sin_activar'&&noAccessEmail?(needsTutor?'Tutor pendiente':'Falta email'):accessLabel[access]||access);const tone=invitationBadge?.tone||(access==='activo'?'ok':access==='vinculacion_pendiente'||access==='invitacion_pendiente'||(access==='sin_activar'&&noAccessEmail)?'warn':'neutral');return `<tr data-member-row data-group-ids="${esc(JSON.stringify(links.map(l=>l.grupo_id).filter(Boolean)))}" data-search="${esc(`${m.nombre} ${m.apellidos} ${m.email||''} ${m.telefono||''} ${names} ${groups}`.toLowerCase())}" data-status="${esc(m.estado)}"><td><strong>${esc(m.apellidos)}, ${esc(m.nombre)}</strong><br><small>${esc(m.email?maskContactEmail(m.email):(m.telefono||''))}</small></td><td>${esc(names||'—')}<br><small>${esc(groups||'')}</small></td><td>${badge(m.estado,m.estado==='activo'?'ok':m.estado==='suspendido'?'warn':m.estado==='baja'?'neutral':'warn')}</td><td>${badge(displayAccess,tone)}<br><small>${esc(m.kombax_acceso_modo==='tutor'?'Acceso mediante tutor':maskContactEmail(m.kombax_acceso_email)||(needsTutor?'El menor de 16 no necesita email propio':''))}</small></td><td>${dateFmt(m.fecha_alta)}</td><td>${badge(`${docs.length} docs`,docs.length?'ok':'warn')}</td><td>${can?`<div class="row-actions"><button class="btn btn-ghost btn-sm edit-member" data-id="${esc(m.id)}">Editar</button>${memberSportEntryAllowed(m,session)?`<button type="button" class="btn btn-ghost btn-sm member-sport-record" data-id="${esc(m.id)}">${esc(MS('entry'))}</button>`:''}${studentInvites.available&&access!=='activo'&&m.estado!=='baja'&&m.estado!=='suspendido'?`<button class="btn btn-primary btn-sm activate-kombax-member" data-id="${esc(m.id)}">${needsTutor?'Vincular tutor':noAccessEmail?SI('addEmailAndActivate'):'Activar KOMBAX'}</button>`:''}<button class="btn btn-ghost btn-sm enroll-member" data-id="${esc(m.id)}">Matrícula</button>${links.length?`<button class="btn btn-ghost btn-sm deactivate-enrollment" data-id="${esc(m.id)}">Baja matrícula</button>`:''}<button class="btn btn-ghost btn-sm graduate-member" data-id="${esc(m.id)}">Graduación</button><button class="btn btn-ghost btn-sm document-member" data-id="${esc(m.id)}">Documento</button>${canFederationDocumentIntake(session?.club_id)?`<button class="btn btn-ghost btn-sm federation-member-files" data-id="${esc(m.id)}">${esc(federationIntakeCopy('docs',fedIntakeLocale()))}</button>`:''}${enrollmentSheetAllowed()?'<button class="btn btn-ghost btn-sm enrollment-sheet-member" data-id="'+esc(m.id)+'">'+esc(ES.title)+'</button>':''}${m.estado!=='baja'?`<button class="btn btn-ghost btn-sm archive-member" data-id="${esc(m.id)}">Dar de baja</button>`:''}<button class="btn btn-danger btn-sm delete-member" data-id="${esc(m.id)}">Eliminar</button></div>`:''}</td></tr>`};
    const claimRows=(claims||[]).map(c=>quickRow(icon('link'),`${c.nombre} ${c.apellidos}`,`Cuenta verificada: ${maskContactEmail(c.account_email)||'—'}`,`<div class="row-actions"><button class="btn btn-primary btn-sm approve-member-claim" data-id="${esc(c.claim_id)}">Aprobar vínculo</button><button class="btn btn-ghost btn-sm reject-member-claim" data-id="${esc(c.claim_id)}">Rechazar</button></div>`)).join('');
    const interestRows=(interests||[]).map(item=>{const family=item.request_kind==='family';return quickRow(icon('userPlus'),item.account_name||maskContactEmail(item.account_email)||'',`${family?'Familiar / tutor':'Miembro / Practicante'} · ${maskContactEmail(item.account_email)||''} · ${item.message||''}`,`<div class="row-actions"><button class="btn btn-primary btn-sm approve-club-link" data-id="${esc(item.thread_id)}" data-kind="${family?'family':'member'}">${family?'Vincular a alumno':'Autorizar miembro'}</button><button class="btn btn-ghost btn-sm reject-club-link" data-id="${esc(item.thread_id)}">Rechazar</button></div><small>No hace falta código: la autorización del club puede completar la vinculación.</small>`)}).join('');
    const headerActions=(can||canCodes)?`<div class="row-actions">${can&&studentInvites.available?'<button class="btn btn-primary" id="student-email-invite">Invitar alumno por email</button>':''}${canCodes?'<button class="btn btn-ghost" id="student-access-code">Código alumnos/familias</button>':''}${enrollmentSheetAllowed()?'<button class="btn btn-primary" id="create-enrollment">Crear inscripción</button>':''}${can?'<button class="btn btn-ghost" id="new-member">Nuevo alumno</button>':''}</div>`:'';setMainHtml(`${pageHeader(state.session?.rol==='monitor'?'Mis alumnos':'Alumnos','Fichas, matrículas, grados y expediente documental',headerActions,'Gestión')}${clubCardManagerEntryHtml(state.session)}${familyManagerHtml(state.session)}${canPrepareClubFighter(state.session)?'<section class="card"><h3>'+esc(F('title'))+'</h3><p>'+esc(releaseReady('memberSportRecord20237')&&releaseReady('memberSportPublication20237')?MS('memberPublicationHeading'):releaseReady('clubFighterDelegation20220')?D('managerFlow'):F('entryHint'))+'</p><button class="btn btn-ghost" id="club-fighter-drafts">'+esc(F('entry'))+'</button></section>':''}${claimRows?card(`Solicitudes de vinculación · ${claims.length}`,claimRows):''}${interestRows?card(`Consultas de acceso · ${interests.length}`,interestRows):''}<div class="filter-bar"><input id="member-search" type="search" aria-label="Buscar alumnos" placeholder="Buscar por nombre, email, disciplina o grupo…"><select id="member-group" aria-label="Filtrar por grupo">${memberGroupOptions(relations.groups)}</select><select id="member-status" aria-label="Filtrar por estado"><option value="">Todos los estados</option>${['activo','prealta','suspendido','baja'].map(x=>`<option value="${x}">${x}</option>`).join('')}</select><span class="badge badge-neutral" id="member-count" role="status" aria-live="polite">${members.length} alumnos</span></div>${card('Alumnos',members.length?table(['Alumno','Actividad','Estado','Acceso KOMBAX','Alta','Expediente','Acciones'],members.map(rowFor)):empty('Sin alumnos'))}${can?studentInvitesPanel(studentInvites):''}`);
    document.querySelectorAll('[data-member-row] td:last-child .row-actions').forEach(actions=>{
      const buttons=[...actions.children].filter(node=>node.tagName==='BUTTON');if(buttons.length<=3)return;
      const more=document.createElement('details');more.className='kx-member-more';more.open=!window.matchMedia('(max-width:600px)').matches;
      more.innerHTML='<summary>Más acciones</summary><div class="kx-member-more-grid"></div>';
      buttons.slice(2).forEach(button=>more.lastElementChild.appendChild(button));actions.appendChild(more);
    });
    document.getElementById('club-fighter-drafts')?.addEventListener('click',()=>{if(!canPrepareClubFighter(state.session))return;const openingContext=accountContextKey(state.session);void import('./sport-card-organizations.js').then(m=>{if(openingContext===accountContextKey(state.session))return m.openClubFighterDrafts(state.session.club_id);}).catch(setError);});

    bindClubCardDemoEntry(document,setError);
    document.getElementById('club-private-card')?.addEventListener('click',()=>{if(!clubCardManagerEntryAvailable(state.session))return;const openingContext=accountContextKey(state.session);void import('../ui/club-card.js').then(m=>{if(openingContext===accountContextKey(state.session)&&clubCardManagerEntryAvailable(state.session))m.openClubCards('manager');}).catch(setError);});
    const headerNode=document.querySelector('#main-view .page-header');
    headerNode?.insertAdjacentHTML('afterend',migrationAssistBanner({title:'¿Ya tienes tus alumnos en Excel, CSV o fichas?',body:'Súbelos a KOMBAX Migrations y revisa la propuesta de importación antes de crear o actualizar fichas.'}));
    document.querySelector('#main-view [data-family-manager]')?.addEventListener('click',()=>openFamilyCard({manager:true}));
    document.querySelector('#main-view [data-kx-migration-assist]')?.addEventListener('click',openMigrationPreparation);
    const applyFilter=()=>{const q=document.getElementById('member-search')?.value||'',st=document.getElementById('member-status')?.value||'',group=document.getElementById('member-group')?.value||'';let visible=0;document.querySelectorAll('[data-member-row]').forEach(row=>{const show=memberMatches(row.dataset.search,q)&&(!st||row.dataset.status===st)&&memberGroupMatches(JSON.parse(row.dataset.groupIds||'[]'),group);row.hidden=!show;if(show)visible++;});const c=document.getElementById('member-count');if(c)c.textContent=visible+' alumnos';};
    document.getElementById('member-search')?.addEventListener('input',applyFilter);document.getElementById('member-status')?.addEventListener('change',applyFilter);document.getElementById('member-group')?.addEventListener('change',applyFilter);
    const reload=()=>current()?renderMembers():undefined;const openMember=(m={estado:'activo'},opts={})=>openMemberEditor(m,relations,enrollments,reload,opts);
    document.getElementById('create-enrollment')?.addEventListener('click',()=>openEnrollmentMemberSelector({members,groups:relations.groups,activeLinks,current,onExisting:id=>openEnrollmentSheet(id),onNew:()=>openMember({estado:'activo'},{prepareSheet:true})}));

    document.getElementById('student-email-invite')?.addEventListener('click',()=>openFutureStudentInvite(studentInvites,reload));
    if(can)bindStudentInvitePanel(studentInvites,members,ageFromDob,reload);
    document.getElementById('new-member')?.addEventListener('click',()=>openMember());
    document.getElementById('student-access-code')?.addEventListener('click',()=>{const code=accessCodes?.alumnos?.codigo||'—';const clubName=state.session?.club?.nombre||'Urban Warriors';const slug=state.session?.club?.slug||window.UW_CONFIG?.clubSlug||'';const url=clubInviteUrl({clubSlug:slug,type:'alumnos',code});const text=studentInviteText({clubName,code});const detail=openDetail({title:'Invitar alumno / familia',subtitle:'Comparte la invitación completa o únicamente el código. El alumno o la familia completará el alta desde su propia cuenta.',body:`<div class="detail-grid"><div><small>Código de alumnos/familias</small><h3><code id="student-general-code-display">•••••</code></h3><button type="button" class="btn btn-ghost btn-sm" id="show-student-code">${esc(chusAdminCopy(2))}</button></div><div><small>Uso</small><p>Alumnos adultos y padres, madres o tutores. Los menores siguen siempre el flujo de tutor.</p></div></div><div id="student-invite-preview" hidden></div><div class="row-actions"><button class="btn btn-primary" id="share-student-invitation">Compartir invitación</button><button class="btn btn-ghost" id="copy-student-invitation">Copiar invitación</button><button class="btn btn-ghost" id="copy-student-access-code">Copiar solo código</button><button class="btn btn-ghost" id="rotate-student-access-code">Cambiar código</button></div>`});detail.wrap.querySelector('#show-student-code')?.addEventListener('click',()=>{const preview=detail.wrap.querySelector('#student-invite-preview');detail.wrap.querySelector('#student-general-code-display').textContent=code;if(preview){preview.hidden=false;preview.textContent=text;}detail.wrap.querySelector('#show-student-code').remove();});detail.wrap.querySelector('#share-student-invitation')?.addEventListener('click',async()=>{try{const result=await shareInvitation({title:`${clubName} · Invitación al club`,text,url});if(result==='copied')toast('Invitación copiada')}catch(e){setError(e)}});detail.wrap.querySelector('#copy-student-invitation')?.addEventListener('click',async()=>{await copyInvitation(text,url);toast('Invitación copiada')});detail.wrap.querySelector('#copy-student-access-code')?.addEventListener('click',async()=>{try{await copyInvitation(code);toast('Código copiado')}catch{prompt('Copia el código',code)}});detail.wrap.querySelector('#rotate-student-access-code')?.addEventListener('click',()=>openForm({title:'Cambiar código de alumnos/familias',subtitle:'Escribe 4 o 5 dígitos o déjalo vacío para generar automáticamente uno nuevo de 5 dígitos.',fields:[{name:'codigo',label:'Nuevo código',placeholder:'Ej. 31415',help:'Solo números · 4 o 5 dígitos'}],submitText:'Cambiar código',onSubmit:async v=>{const value=String(v.codigo||'').trim();if(value&&!/^\d{4,5}$/.test(value))throw new Error('El código debe tener 4 o 5 dígitos numéricos.');await repos.accessCodes.rotate('alumnos',value);toast('Código de alumnos/familias actualizado');await renderMembers();}}));});
    bind('.activate-kombax-member',id=>{const m=members.find(x=>x.id===id);if(!m)return;const age=ageFromDob(m.fecha_nacimiento);if(age==null){setError(new Error('Completa la fecha de nacimiento antes de activar KOMBAX.'));return;}openBoundStudentInvite(m,age<16,studentInvites,reload);});
    bind('.approve-member-claim',id=>confirmDialog('Aprobar vinculación','La cuenta KOMBAX verificada quedará vinculada a esta ficha administrativa del club. El histórico no se duplica ni se mueve.',async()=>{await repos.members.resolveClaim(id,true);toast('Cuenta vinculada a la ficha');await reload();},{confirmText:'Aprobar vínculo'}));
    bind('.reject-member-claim',id=>confirmDialog('Rechazar vinculación','La solicitud se cerrará y la ficha seguirá sin activar en KOMBAX.',async()=>{await repos.members.resolveClaim(id,false);toast('Solicitud rechazada');await reload();},{confirmText:'Rechazar'}));
    bind('.approve-club-link',(id,el)=>{const kind=el.dataset.kind||'member';if(kind==='family'){openForm({title:'Autorizar acceso familiar',subtitle:'Selecciona el alumno/a al que esta cuenta tendrá acceso como familiar o tutor.',fields:[{name:'socio_id',label:'Alumno/a',type:'select',required:true,options:members.filter(m=>m.estado==='activo').map(m=>({value:m.id,label:`${m.nombre} ${m.apellidos}${m.email?` · ${m.email}`:''}`}))}],submitText:'Autorizar vínculo familiar',onSubmit:async v=>{await repos.kombaxMemberships.resolveClubLink(id,true,v.socio_id);toast('Acceso familiar autorizado');await reload();}});}else{const request=interests.find(item=>item.thread_id===id&&item.request_kind==='member');if(request)openMemberClubLinkResolution(request,reload);}});
    bind('.reject-club-link',id=>confirmDialog('Rechazar solicitud','La cuenta conservará su perfil público KOMBAX, pero no tendrá acceso privado a este club.',async()=>{await repos.kombaxMemberships.resolveClubLink(id,false,null);toast('Solicitud rechazada');await reload();},{confirmText:'Rechazar'}));
    bind('.edit-member',id=>openMember(members.find(x=>x.id===id)));
    bind('.member-sport-record',(id,el)=>{const m=members.find(x=>x.id===id&&x.club_id===session.club_id&&x.estado==='activo');if(m&&current()&&el.isConnected&&!el.closest('tr')?.hidden)void openMemberSportEntry(m,()=>current()&&el.isConnected&&!el.closest('tr')?.hidden,el);});
    bind('.enrollment-sheet-member',id=>{if(current()&&members.some(m=>m.id===id))openEnrollmentSheet(id);});
    bind('.enroll-member',id=>{
      const member=members.find(m=>m.id===id);let selection=()=>[];
      const modal=openForm({title:'Añadir disciplinas y grupos',subtitle:'Alta administrativa: selecciona varios grupos y disciplinas. Los anteriores permanecen activos.',fields:[],submitText:'Añadir matrículas',onSubmit:async()=>{
        const chosen=selection();if(!chosen.length)throw new Error('Marca al menos una nueva disciplina o grupo.');
        await repos.members.saveBatch(member,chosen);toast('Matrículas añadidas a la misma ficha');await reload();
      }});
      selection=mountMemberEnrollmentPicker(modal.form,{...relations,enrollments,memberId:id,allowWithoutGroup:true});
    });
    bind('.deactivate-enrollment',id=>{const links=enrollments.filter(x=>x.socio_id===id&&x.activa);openForm({title:'Desactivar matrícula',fields:[{name:'matricula_id',label:'Matrícula',type:'select',required:true,options:links.map(l=>({value:l.id,label:`${relations.disciplines.find(d=>d.id===l.disciplina_id)?.nombre||'Disciplina'} · ${relations.groups.find(g=>g.id===l.grupo_id)?.nombre||'Grupo'}`}))}],submitText:'Desactivar',onSubmit:async v=>{await repos.members.deactivateEnrollment(v.matricula_id);toast('Matrícula desactivada');await reload();}})});
    bind('.graduate-member',id=>openForm({title:'Registrar graduación',subtitle:members.find(x=>x.id===id)?.nombre||'',fields:[{name:'disciplina_id',label:'Disciplina',type:'select',required:true,options:options(relations.disciplines.filter(d=>d.activa))},{name:'grado_id',label:'Nuevo grado',type:'select',required:true,options:options(relations.grades.filter(g=>g.activo),g=>`${relations.disciplines.find(d=>d.id===g.disciplina_id)?.nombre||''} · ${g.nombre}`)},{name:'fecha',label:'Fecha',type:'date',required:true,value:isoDate()},{name:'examinador',label:'Examinador/a'},{name:'nota',label:'Nota',type:'textarea',full:true}],onSubmit:async v=>{await repos.members.graduation({...v,socio_id:id});toast('Graduación registrada');await reload();}}));
    bind('.federation-member-files',id=>{const m=members.find(x=>x.id===id);if(m&&current())openFederationMemberFiles(session.club_id,m.id,`${m.nombre} ${m.apellidos||''}`,current);});
    bind('.document-member',id=>openForm({title:'Subir al expediente',subtitle:'Documentación privada del alumno',fields:[{name:'tipo',label:'Tipo',type:'select',required:true,options:DOC_TYPES.map(([value,label])=>({value,label}))},{name:'nombre',label:'Nombre del documento'},{name:'fecha_documento',label:'Fecha del documento',type:'date'},{name:'firmado',label:'Documento firmado',type:'checkbox',value:true},{name:'archivo',label:'Archivo',type:'file',required:true,accept:'.pdf,.jpg,.jpeg,.png,.webp',help:'PDF o imagen · máximo 10 MB'},{name:'visible_familia',label:'Visible para familia',type:'checkbox',value:true},{name:'observaciones',label:'Observaciones',type:'textarea',full:true}],onSubmit:async v=>{await repos.documents.upload(id,v.archivo,{...v,nombre:v.nombre||v.archivo.name});toast('Documento guardado en el expediente');await reload();}}));
    bind('.archive-member',id=>openForm({title:'Dar de baja al alumno',subtitle:'Se conserva todo su histórico de asistencia, pagos, recibos y documentación.',fields:[{name:'fecha_baja',label:'Fecha de baja',type:'date',value:isoDate(),required:true},{name:'motivo',label:'Motivo',type:'textarea',full:true,required:true}],submitText:'Dar de baja',onSubmit:async v=>{await repos.members.archive(id,v.motivo,v.fecha_baja);toast('Alumno dado de baja');await reload();}}));
    bind('.delete-member',id=>confirmDialog('Eliminar alumno','Solo se elimina si no tiene actividad histórica. Si ya entrenó, tuvo cuotas, documentos o movimientos, utiliza Dar de baja y conserva su expediente histórico.',async()=>{await repos.members.delete(id);toast('Alumno eliminado');await reload();},{confirmText:'Eliminar',danger:true}));
  }catch(e){if(!current())return;setError(e);setMainHtml(`${pageHeader(state.session?.rol==='monitor'?'Mis alumnos':'Alumnos')} ${empty('No se pudieron cargar los alumnos',humanError(e))}`)}
}

export async function renderEnrollments(){
  setMainHtml('<div class="loading-card">Cargando preinscripciones…</div>');
  try{
    const clubId=state.session?.club_id,actorId=state.session?.id;
    const [items,relations]=await Promise.all([repos.preenrollments.list(),loadMemberRelations()]);if(state.session?.club_id!==clubId||state.session?.id!==actorId)return;const can=has(state.session,'enrollmentManage');
    const canReview=can&&releaseReady('studentInvites')&&['direccion','coordinacion','secretaria'].includes(state.session?.rol);
    const groups=[{key:'enviada',label:'Nuevas'},{key:'en_revision',label:'En revisión'},{key:'pendiente_documentacion',label:'Documentación'},{key:'lista_espera',label:'Lista de espera'},{key:'aprobada',label:'Aprobadas'}];
    const canChangeReview=can&&['direccion','secretaria'].includes(state.session?.rol);
    const reviewActions=p=>canChangeReview?(p.estado==='enviada'||p.estado==='pendiente_documentacion'?`<button class="btn btn-ghost btn-sm start-review-pre" data-id="${esc(p.id)}">En revisión</button>`:p.estado==='en_revision'?`<button class="btn btn-ghost btn-sm document-pre" data-id="${esc(p.id)}">Documentación</button>`:''):'';
    const actions=(p)=>can?`<div class="row-actions">${reviewActions(p)}${['enviada','en_revision','pendiente_documentacion','lista_espera'].includes(p.estado)?`<button class="btn btn-primary btn-sm approve-pre" data-id="${esc(p.id)}">Aprobar</button><button class="btn btn-ghost btn-sm wait-pre" data-id="${esc(p.id)}">Espera</button><button class="btn btn-ghost btn-sm reject-pre" data-id="${esc(p.id)}">Rechazar</button>`:''}${canReview&&p.estado==='aprobada'&&p.kombax_activacion_estado!=='activa'&&p.target_socio_id_r120?`<button class="btn btn-primary btn-sm review-pre" data-id="${esc(p.id)}">Revisar invitación</button>`:''}${p.estado!=='aprobada'&&p.estado!=='cancelada'?`<button class="btn btn-ghost btn-sm cancel-pre" data-id="${esc(p.id)}">Cancelar</button>`:''}${['borrador','enviada','rechazada','cancelada'].includes(p.estado)?`<button class="btn btn-danger btn-sm delete-pre" data-id="${esc(p.id)}">Eliminar</button>`:''}</div>`:'';
    const activationStatus=(p)=>{
      if(p.estado!=='aprobada')return '';
      const status=String(p.kombax_activacion_estado||'');
      const labels={activa:'Acceso activo',pendiente_email:'Pendiente de correo de acceso',pendiente_alta:'Pendiente de alta en KOMBAX',invitacion_pendiente:'Invitación pendiente de aceptación'};
      const label=labels[status]||'Estado de acceso sin confirmar';
      const note=status==='pendiente_email'?'Completa el correo desde la ficha del alumno.':status==='pendiente_alta'||status==='invitacion_pendiente'?'Revisa la invitación desde esta solicitud.':'';
      return '<small class="muted">Acceso KOMBAX: '+esc(label)+(note?' · '+esc(note):'')+'</small>';
    };
    const col=(g)=>`<section class="pipeline-col"><h3>${esc(g.label)} · ${items.filter(x=>x.estado===g.key).length}</h3>${items.filter(x=>x.estado===g.key).map(p=>`<div class="pipeline-card"><strong>${esc(p.nombre)} ${esc(p.apellidos)}</strong><small>${esc(p.tipo_solicitud==='menor'?'Menor · acceso tutor':'Adulto')} · ${esc(maskContactEmail(p.email_acceso||p.tutor_email)||'Sin email')}<br>${esc(relations.disciplines.find(d=>d.id===p.disciplina_id)?.nombre||'Sin disciplina')} · ${dateFmt(p.creado_en)}</small>${p.observaciones?`<p class="muted">${esc(p.observaciones)}</p>`:''}${activationStatus(p)}${actions(p)}</div>`).join('')||'<div class="muted" style="font-size:11px;padding:10px 2px">Sin solicitudes</div>'}</section>`;
    const extras=items.filter(x=>!groups.some(g=>g.key===x.estado));
    setMainHtml(`${pageHeader('Preinscripciones','Pipeline de solicitudes y altas',can?'<button class="btn btn-primary" id="new-pre">Nueva preinscripción</button>':'','Gestión')}<div class="pipeline">${groups.map(col).join('')}</div>${extras.length?card('Otros estados',extras.map(x=>quickRow(icon('userPlus'),`${x.nombre} ${x.apellidos}`,x.estado,actions(x))).join('')):''}`);
    const reload=()=>renderEnrollments();
    document.getElementById('new-pre')?.addEventListener('click',()=>openForm({title:'Nueva preinscripción',subtitle:'Registro progresivo: primero los datos esenciales; disciplina, grupo, tarifa y teléfono pueden completarse después. Menores: tutor responsable.',fields:[{name:'tipo_solicitud',label:'Tipo',type:'select',required:true,value:'adulto',options:[{value:'adulto',label:'Alumno 16+'},{value:'menor',label:'Menor de 16'}]},{name:'nombre',label:'Nombre',required:true},{name:'apellidos',label:'Apellidos',required:true},{name:'fecha_nacimiento',label:'Fecha de nacimiento',type:'date',required:true},{name:'telefono',label:'Teléfono · opcional'},{name:'email_acceso',label:'Email de acceso / tutor',type:'email',help:'Opcional en una preinscripción administrativa de adulto. Para menores se necesita el email del tutor responsable; si existe una cuenta KOMBAX vinculada, se reutiliza.'},{name:'tutor_nombre',label:'Tutor/a (obligatorio si es menor de 16)'},{name:'parentesco',label:'Parentesco'},{name:'disciplina_id',label:'Disciplina · opcional',type:'select',options:options(relations.disciplines.filter(d=>d.activa)),help:'Puede asignarse después.'},{name:'grupo_id',label:'Grupo · opcional',type:'select',options:options(relations.groups.filter(g=>g.activo)),help:'Puede asignarse después.'},{name:'tarifa_id',label:'Tarifa · opcional',type:'select',options:options(relations.tariffs.filter(t=>t.activa))},{name:'observaciones',label:'Observaciones',type:'textarea',full:true}],onSubmit:async v=>{const email=String(v.email_acceso||'').trim().toLowerCase();if(email&&!/^\S+@\S+\.\S+$/.test(email))throw new Error('Indica un correo electrónico válido.');if(v.tipo_solicitud==='menor'&&!email)throw new Error('Indica el correo del tutor responsable.');const age=ageFromDob(v.fecha_nacimiento);if(age==null)throw new Error('La fecha de nacimiento es obligatoria.');if(v.tipo_solicitud==='adulto'&&age<16)throw new Error('Una persona menor de 16 años debe darse de alta mediante el flujo de tutor.');if(v.tipo_solicitud==='menor'&&age>=16)throw new Error('Una persona de 16 años o más debe usar el alta autónoma de alumno.');if(v.tipo_solicitud==='menor'&&!String(v.tutor_nombre||'').trim())throw new Error('Indica el nombre del tutor responsable.');await repos.preenrollments.create({...v,email_acceso:email});toast('Preinscripción creada · acceso KOMBAX preparado');await reload();}}));
    const sameContext=()=>state.session?.id===actorId&&state.session?.club_id===clubId;
    const review=async(invitationId,memberId)=>{
      if(!canReview||!sameContext()||!memberId)return;
      if(invitationId&&await reviewStudentInvitation({id:invitationId,memberId,clubId,actorId},reload))return;
      const [members,model]=await Promise.all([repos.members.list(500),listStudentInvites()]);
      if(!sameContext())return;
      const member=members.find(x=>x.id===memberId&&x.club_id===clubId);
      const age=ageFromDob(member?.fecha_nacimiento);
      if(!member||age==null||!model.available){toast('No se puede invitar desde esta ficha. Revisa su estado y fecha de nacimiento.','error');return;}
      if(['baja','suspendido'].includes(member.estado)||member.kombax_acceso_estado==='activo'){await reload();return;}
      openBoundStudentInvite(member,age<16,model,reload);
    };
    bind('.review-pre',async id=>{try{const p=items.find(x=>x.id===id);if(p&&p.estado==='aprobada')await review(p.kombax_invitacion_id,p.target_socio_id_r120);}catch(e){if(sameContext())setError(e);}});
    const changeReview=(selector,estado)=>bind(selector,async(id,el)=>{if(!sameContext()||!canChangeReview)return;el.disabled=true;try{await repos.preenrollments.reviewState(id,estado);if(sameContext()){toast('Estado actualizado');await reload();}}catch(e){if(sameContext()){setError(e);el.disabled=false;}}});
    changeReview('.start-review-pre','en_revision');changeReview('.document-pre','pendiente_documentacion');
    bind('.approve-pre',async(id,el)=>{el.disabled=true;let out;
      try{out=await repos.preenrollments.approve(id);}catch(e){if(sameContext()){setError(e);el.disabled=false;}return;}
      if(!sameContext())return;
      if(out?.status==='lista_espera'){toast('Lista de espera','warn');await reload();return;}
      if(out?.invitation_id){toast('Preinscripción aprobada. Revisa el destinatario antes de enviar la invitación.');}
      else if(['already_linked','family_linked'].includes(out?.activation)){toast('Preinscripción aprobada · cuenta KOMBAX ya vinculada');}
      else{toast('Preinscripción aprobada');}
      await reload();
      if(sameContext()&&out?.invitation_id&&out?.socio_id){try{await review(out.invitation_id,out.socio_id);}catch(e){if(sameContext())setError(e);}}
    });
    const reasonAction=(selector,title,fn,required=false)=>bind(selector,id=>openForm({title,fields:[{name:'motivo',label:'Motivo',type:'textarea',full:true,required}],onSubmit:async v=>{await fn(id,v.motivo);toast('Estado actualizado');await reload();}}));
    reasonAction('.wait-pre','Pasar a lista de espera',repos.preenrollments.wait);reasonAction('.reject-pre','Rechazar preinscripción',repos.preenrollments.reject,true);reasonAction('.cancel-pre','Cancelar preinscripción',repos.preenrollments.cancel,true);
    bind('.delete-pre',id=>confirmDialog('Eliminar solicitud','Solo se permite borrar solicitudes no aprobadas. La acción es definitiva.',async()=>{await repos.preenrollments.delete(id);toast('Solicitud eliminada');await reload();},{confirmText:'Eliminar',danger:true}));
  }catch(e){setError(e);setMainHtml(`${pageHeader('Preinscripciones')} ${empty('No se pudieron cargar las solicitudes',humanError(e))}`)}
}
