import {customClassCopy as C} from '../i18n/custom-class-copy.js';
import {CUSTOM_EXERCISE_TYPES,CUSTOM_INTENSITIES,CUSTOM_CLASS_MAX,customClassRole,customExerciseName,customClassName,normalizeCustomPlan,readCustomPlan,customClassError} from '../core/custom-class-model.js';
import {releaseReady} from '../core/release-readiness.js';
import {accountContextKey} from '../core/account-context.js';
import {state} from '../core/state.js';
import {repos} from '../core/repositories.js';
import {esc,dateFmt,isoDate,uuid} from '../core/utils.js';
import {openForm,openDetail,toast} from './components.js';

export const customClassViewButton=s=>readCustomPlan(s)?'<button type="button" class="btn btn-ghost btn-sm" data-kx-custom-plan="'+esc(s.id)+'">'+esc(C('view'))+'</button>':'';
export function openCustomClassDetail(session,groupName){
 const plan=readCustomPlan(session);if(!plan)return;
 const details=plan.exercises.map(e=>{
   const values=[e.duration_min?[C('duration'),e.duration_min]:null,e.rounds?[C('rounds'),e.rounds]:null,e.reps?[C('reps'),e.reps]:null,e.intensity?[C('intensity'),C(e.intensity)]:null].filter(Boolean);
   return '<li><strong>'+esc(customExerciseName(e))+'</strong>'+(values.length?'<div class="kx-custom-class-metrics">'+values.map(([label,value])=>'<span><small>'+esc(label)+'</small><b>'+esc(value)+'</b></span>').join('')+'</div>':'')+'</li>';
 }).join('');
 openDetail({title:customClassName(session,C('title')),subtitle:[session.standalone?C('standalone'):groupName,dateFmt(session.fecha),String(session.hora_inicio||'').slice(0,5)].filter(Boolean).join(' · '),body:'<section class="kx-custom-plan-detail" data-kx-custom-plan-detail><h3>'+esc(C('plan'))+'</h3><ol>'+details+'</ol></section>'});
}

function customError(code){return Object.assign(new Error(code),{code});}
function numberInput(label,name,value,max){
 return '<label>'+esc(C(label))+'<input type="number" min="1" max="'+max+'" step="1" data-exercise-field="'+name+'" value="'+esc(value??'')+'"></label>';
}
export function openCustomClass({groups=[],monitors=[],allowStandalone=true,existing=null,isCurrent=()=>true,onSaved=()=>{}}={}){
 const actor=state.session,context=accountContextKey(actor),role=customClassRole(actor),active=groups.filter(g=>g.activo);
 const initialPlan=existing?readCustomPlan(existing):null,standaloneAllowed=Boolean(allowStandalone&&role),existingStandalone=existing?.standalone===true;
 if(!releaseReady('customClasses20236')||!role||!isCurrent())return;
 if(!active.length&&!standaloneAllowed){toast(C('noGroups'),'warning');return;}
 if(existing&&(!initialPlan||(existingStandalone?(!standaloneAllowed||existing.can_edit!==true):!active.some(g=>g.id===existing.grupo_id))||!['programada','en_curso'].includes(existing.estado))){toast(C('stale'),'warning');return;}
 const selected=existing?(existing.grupo_id||''):standaloneAllowed?'':(active.length===1?active[0].id:'');
 const startingGroup=active.find(g=>g.id===selected);
 let form,wrap,list,add,requestSignature=null,requestId=null;
 const live=()=>!!wrap?.isConnected&&state.session===actor&&context===accountContextKey(state.session)&&customClassRole(state.session)===role&&releaseReady('customClasses20236')&&isCurrent();
 const collect=()=>Array.from(list.querySelectorAll('[data-kx-exercise-row]')).map(row=>{
   const f=name=>row.querySelector('[data-exercise-field="'+name+'"]').value;
   return {kind:f('kind'),name:f('name'),duration_min:f('duration_min'),rounds:f('rounds'),reps:f('reps'),intensity:f('intensity')};
 });
 ({form,wrap}=openForm({
   title:existing?C('edit'):C('title'),subtitle:C(standaloneAllowed?'standaloneHint':'groupHint'),submitText:C('save'),formatError:customClassError,closeOnlyOwned:true,width:'760px',
   fields:[
     {name:'grupo_id',label:C(standaloneAllowed?'optionalGroup':'group'),type:'select',required:!standaloneAllowed,value:selected,placeholder:standaloneAllowed?C('standalone'):undefined,options:active.map(g=>({value:g.id,label:g.nombre}))},
     {name:'title',label:C('name'),value:initialPlan?.title||'',maxLength:100},
     {name:'fecha',label:C('date'),type:'date',required:true,value:existing?.fecha||isoDate()},
     {name:'hora_inicio',label:C('start'),type:'time',required:true,value:String(existing?.hora_inicio||'').slice(0,5)},
     {name:'hora_fin',label:C('end'),type:'time',value:String(existing?.hora_fin||'').slice(0,5)},
     {name:'monitor_nombre',label:C('monitor'),value:existing?.monitor_nombre??startingGroup?.monitor_nombre??'',maxLength:100},
     {name:'monitor_id',label:C('standaloneMonitor'),type:'select',value:role==='monitor'?actor.id:existing?.monitor_id||'',placeholder:C('noMonitor'),options:monitors.map(m=>({value:m.id,label:m.name}))},
     {name:'observacion_general',label:C('notes'),type:'textarea',full:true,value:existing?.observacion_general||'',maxLength:1000},
     {name:'codigo_acceso',label:C('code'),value:existing?.codigo_acceso||'',maxLength:60}
   ],
   onSubmit:async v=>{
     if(!live())throw customError('CUSTOM_CLASS_CONTEXT');
     const group=existing?(existing.grupo_id||null):(v.grupo_id||null);
     if(group&&!active.some(g=>g.id===group)||!group&&!standaloneAllowed)throw customError('CUSTOM_CLASS_GROUP_REQUIRED');
     const monitorId=group?null:role==='monitor'?actor.id:v.monitor_id||null;
     if(monitorId&&role!=='monitor'&&!monitors.some(m=>m.id===monitorId))throw customError('CUSTOM_CLASS_NOT_AUTHORIZED');
     if(!v.fecha||!v.hora_inicio||v.hora_fin&&v.hora_fin<=v.hora_inicio)throw customError('CUSTOM_CLASS_INVALID');
     const plan=normalizeCustomPlan({version:1,title:v.title,exercises:collect()});
     const payload={id:existing?.id||null,grupo_id:group,fecha:v.fecha,hora_inicio:v.hora_inicio,hora_fin:v.hora_fin||null,monitor_nombre:group?v.monitor_nombre||'':'',monitor_id:monitorId,estado:existing?.estado||'programada',observacion_general:v.observacion_general||'',codigo_acceso:v.codigo_acceso||'',custom_plan_revision:existing?.custom_plan_revision||0,custom_plan:plan};
     const signature=JSON.stringify(payload);
     // Keep the request ID across the same ambiguous retry; never create a new class silently.
     if(requestSignature&&requestSignature!==signature)throw customError('CUSTOM_CLASS_RETRY');
     requestSignature=signature;if(!requestId)requestId=uuid();
     const saved=await (group?repos.sessions.saveCustom(payload,{requestId,assertCurrent:live}):repos.sessions.saveStandaloneCustom(payload,{requestId,assertCurrent:live}));
     if(!live())return;
     if(!saved?.id)throw customError('CUSTOM_CLASS_UNCONFIRMED');
     toast(C('saved'));await onSaved();
   }
 }));
 if(existing){form.elements.grupo_id.disabled=true;if(existingStandalone)form.elements.grupo_id.closest('.field').hidden=true;}
 const toggleMode=()=>{const hasGroup=Boolean(form.elements.grupo_id.value);for(const name of ['codigo_acceso','monitor_nombre']){const field=form.elements[name];field.closest('.field').hidden=!hasGroup;field.disabled=!hasGroup;}const monitor=form.elements.monitor_id;monitor.closest('.field').hidden=hasGroup;monitor.disabled=hasGroup||role==='monitor';};toggleMode();
 let suggested=startingGroup?.monitor_nombre||'';
 form.elements.grupo_id.addEventListener('change',()=>{
   const next=active.find(g=>g.id===form.elements.grupo_id.value)?.monitor_nombre||'';
   if(!form.elements.monitor_nombre.value||form.elements.monitor_nombre.value===suggested)form.elements.monitor_nombre.value=next;
   suggested=next;toggleMode();
 });
 const schedule=document.createElement('p');schedule.className='muted field full';schedule.setAttribute('aria-live','polite');schedule.dataset.kxCustomSchedule='';
 form.elements.hora_fin.closest('.field').after(schedule);
 const showSchedule=()=>{const f=form.elements;const d=f.fecha.value,t=f.hora_inicio.value,end=f.hora_fin.value;schedule.textContent=C('localSchedule')+(d?' · '+dateFmt(d):'')+(t?' · '+t+(end?'–'+end:''):'');};
 for(const name of ['fecha','hora_inicio','hora_fin'])form.elements[name].addEventListener('change',showSchedule);showSchedule();
 const container=document.createElement('fieldset');container.className='field full kx-custom-class-editor';
 container.innerHTML='<legend>'+esc(C('exercises'))+'</legend><div data-kx-exercise-list></div><div class="row-actions"><button type="button" class="btn btn-ghost" data-kx-add-exercise>'+esc(C('add'))+'</button><small>'+esc(C('limit'))+'</small></div>';
 form.elements.observacion_general.closest('.field').before(container);list=container.querySelector('[data-kx-exercise-list]');add=container.querySelector('[data-kx-add-exercise]');
 function refresh(){
   const rows=Array.from(list.children);
   rows.forEach((row,i)=>{row.querySelector('[data-exercise-index]').textContent=C('exercise')+' '+(i+1);row.querySelector('[data-kx-remove-exercise]').disabled=rows.length===1;});
   add.disabled=rows.length>=CUSTOM_CLASS_MAX;
 }
 function append(exercise={kind:'jump_rope'}){
   if(list.children.length>=CUSTOM_CLASS_MAX)return;
   const row=document.createElement('article');row.dataset.kxExerciseRow='';
   row.innerHTML='<div class="kx-custom-class-row-head"><strong data-exercise-index></strong><button type="button" class="btn btn-ghost btn-sm" data-kx-remove-exercise>'+esc(C('remove'))+'</button></div><div class="kx-custom-class-inputs"><label>'+esc(C('exercise'))+'<select data-exercise-field="kind" required>'+CUSTOM_EXERCISE_TYPES.map(kind=>'<option value="'+kind+'" '+(exercise.kind===kind?'selected':'')+'>'+esc(C(kind))+'</option>').join('')+'</select></label><label data-kx-custom-name>'+esc(C('customName'))+'<input type="text" data-exercise-field="name" maxlength="80" value="'+esc(exercise.name||'')+'"></label>'+numberInput('duration','duration_min',exercise.duration_min,240)+numberInput('rounds','rounds',exercise.rounds,50)+numberInput('reps','reps',exercise.reps,1000)+'<label>'+esc(C('intensity'))+'<select data-exercise-field="intensity"><option value="">'+esc(C('optional'))+'</option>'+CUSTOM_INTENSITIES.map(v=>'<option value="'+v+'" '+(exercise.intensity===v?'selected':'')+'>'+esc(C(v))+'</option>').join('')+'</select></label></div>';
   const kind=row.querySelector('[data-exercise-field="kind"]'),name=row.querySelector('[data-exercise-field="name"]'),label=row.querySelector('[data-kx-custom-name]');
   const toggle=()=>{const custom=kind.value==='custom';label.hidden=!custom;name.disabled=!custom;name.required=custom;};
   kind.addEventListener('change',toggle);toggle();
   row.querySelector('[data-kx-remove-exercise]').addEventListener('click',()=>{if(list.children.length>1){row.remove();refresh();}});
   list.append(row);refresh();
 }
 for(const row of initialPlan?.exercises||[{kind:'jump_rope'}])append(row);
 add.addEventListener('click',()=>append());
}
