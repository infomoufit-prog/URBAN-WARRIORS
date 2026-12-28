// Canonical, identity-scoped Club training and event actions. No model-facing IDs,
// payments, publishing, sending messages, permissions or inferred consent.
import {accountContextKey} from './account-context.js';
import {canRecordAttendance,localAttendanceClock} from './tester-fixes-r337.js';
import {trainingEventCopy as C} from '../i18n/assist-training-event-copy.js';
const U=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i,H=/^[a-f0-9]{64}$/i;
const staff=['direccion','secretaria']; // DB native helper explicitly requires these roles, or monitor with a real assignment.
const sessionStaff=[...staff,'monitor'];
const federatedStaff=[...staff,'coordinacion'];
const fail=(code='ASSIST_TRAINING_DENIED')=>{throw Error(code);};
const f=(key,type,required=true,options)=>Object.freeze({key,type,required,labelKey:key,...(options?{options:Object.freeze(options)}:{})});
const training=[f('group','entity'),f('date','date'),f('start','time'),f('end','time',false),f('coach','text',false)];
const eventFields=[f('title','text'),f('date','date'),f('start','time',false),f('end','time',false),f('location','text',false),f('description','text',false)];
const rows=[
 {id:'club.class.create',labelKey:'classCreate',roles:sessionStaff,route:'sessions',fields:training},
 {id:'club.schedule.weekly',labelKey:'weekly',roles:staff,route:'sessions',fields:[...training,f('weekdays','weekdays'),f('until','date',false)]},
 {id:'club.attendance.record',labelKey:'attendance',roles:sessionStaff,route:'attendance',fields:[f('session','entity'),f('member','entity'),f('attendanceState','choice',true,['presente','ausente','retraso','ausencia_justificada'])]},
 {id:'club.event.internal.create',labelKey:'internalCreate',roles:staff,route:'events',fields:eventFields},
 {id:'club.registration.propose',labelKey:'registration',roles:federatedStaff,route:'my-events',fields:[f('event','entity'),f('license','entity'),f('weight','decimal')]}
];
export const trainingEventConversationWorkflows=Object.freeze(rows.map(x=>Object.freeze({...x,mode:'draft',contexts:Object.freeze(['club']),roles:Object.freeze(x.roles),fields:Object.freeze(x.fields)})));
const specBy=id=>trainingEventConversationWorkflows.find(x=>x.id===id);
export function trainingEventScope(id,{session:s,workspace:w,tenantRef}={}){
 const spec=specBy(id);if(!spec||!U.test(s?.id||'')||!U.test(s?.club_id||'')||tenantRef!=='club:'+s.club_id||s.support_mode||s.platform_legal_required||s.birth_date_required||['kombax','platform-admin','owner-support'].includes(s.scope)||w?.profileId||s.active_club_role&&s.active_club_role!==s.rol||!spec.roles.includes(s.rol))return null;
 return Object.freeze({club:s.club_id,actor:s.id,role:s.rol,key:accountContextKey(s),tenantRef});
}
const same=(a,b)=>a&&b&&['club','actor','role','key','tenantRef'].every(k=>a[k]===b[k]);
const guard=(id,ctx)=>{const s=trainingEventScope(id,ctx);if(!s||ctx.isCurrent?.()!==true)fail();return s;};
const check=(id,ctx,s)=>{if(ctx.isCurrent?.()!==true||!same(s,trainingEventScope(id,ctx)))fail('ASSIST_TRAINING_CONTEXT_CHANGED');return true;};
export const availableTrainingEventWorkflows=ctx=>trainingEventConversationWorkflows.filter(x=>trainingEventScope(x.id,ctx));
export const trainingEventWorkflowAvailable=(id,ctx)=>Boolean(trainingEventScope(id,ctx));
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const time=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const trimTime=v=>String(v||'').slice(0,5)||null;
const txt=(v,max=180)=>{if(typeof v!=='string'||v.length>max||/[\u0000-\u001f\u007f]/.test(v)||!v.trim())fail('ASSIST_TRAINING_INVALID');return v.trim();};
const asRows=(v,max=500)=>{if(!Array.isArray(v)||v.length>max)fail('ASSIST_TRAINING_UNVERIFIED');return v;};
const one=(items,id)=>{if(!U.test(id||''))fail('ASSIST_TRAINING_INVALID');const matches=items.filter(x=>x.id===id);if(matches.length!==1)fail('ASSIST_TRAINING_UNAVAILABLE');return matches[0];};
const zone=ctx=>ctx.session?.club?.zona_horaria||ctx.session?.zona_horaria||'Europe/Madrid';
const today=ctx=>localAttendanceClock(new Date(),zone(ctx)).slice(0,10);
const tableColumns=Object.freeze({grupos:'id,club_id,nombre,activo,monitor_principal_id',sesiones_entrenamiento:'id,club_id,grupo_id,fecha,hora_inicio,hora_fin,monitor_nombre,estado,ciclo_estado',series_sesiones:'id,club_id,grupo_id,fecha_inicio,fecha_fin,dias_semana,hora_inicio,hora_fin,monitor_nombre,activa',socios:'id,club_id,nombre,apellidos,estado',socio_disciplinas:'id,club_id,socio_id,grupo_id,activa',asistencias:'id,club_id,sesion_id,socio_id,estado,ciclo_estado,observacion,registrado_en',eventos_competicion:'id,club_id,nombre,fecha,hora_inicio,hora_fin,lugar,descripcion,organizador,disciplina_id,fecha_limite_inscripcion,estado,edad_min,edad_max,peso_min,peso_max,categoria_texto,grado_minimo_texto,documentacion_requerida,autorizacion_requerida,cuota_inscripcion,observaciones_requisitos,ciclo_estado,actualizado_en'});
// Use transport that enforces the same account before AND after token refresh.
// No retries under a changed user; no raw identifiers accepted from free/model text.
async function nativeTransport(id,ctx,s){
 const {client,backend}=await import('./backend.js');const {releaseReady}=await import('./release-readiness.js');
 const active=()=>check(id,ctx,s)&&client.session?.user?.id===s.actor&&!!client.session.access_token;
 if(!active())fail();await backend.contract();if(!active())fail();
 const release=window.UW_CONFIG?.release;if(!/^app_mutate_v[0-9]+$/.test(release?.mutationEndpoint||''))fail();
 const rpc=async(name,args)=>{if(!active())fail();const res=await client.rpc(name,args,active);if(!active())fail();return res;};
 return {select:async(table,filters={})=>{if(!Object.hasOwn(tableColumns,table)||!active())fail();const query=new URLSearchParams({select:tableColumns[table],club_id:'eq.'+s.club,limit:'500',...filters});const res=await client.request('/rest/v1/'+table+'?'+query,{method:'GET',assertCurrent:active});if(!active())fail();return res;},
   mutate:async(operation,payload,requestId)=>{if(!['sesion.guardar','sesion.serie.guardar','asistencia.guardar','evento.guardar'].includes(operation))fail();const res=await rpc(release.mutationEndpoint,{p_operation:operation,p_payload:{...payload,club_id:s.club},p_request_id:requestId});if(res?.ok!==true||res.backend_version!==release.backendVersion||res.operation!==operation||res.request_id!==requestId||!U.test(res.data?.id||''))fail('ASSIST_TRAINING_UNVERIFIED');const {invalidateCache}=await import('./query-cache.js');invalidateCache(s.club+':'+s.actor+':');return res.data;},
   registrationReady:()=>releaseReady('eventClubRegistration')&&releaseReady('eventClubRegistrationWithdrawals'),registration:(event,action,payload)=>rpc('app_kx_event_club_registration_v1',{p_event_id:event,p_subject_type:'club',p_subject_id:s.club,p_action:action,p_payload:payload})};
}
async function adapter(id,ctx,s){
 const t=ctx.testTransport||await nativeTransport(id,ctx,s);
 const select=async(table,filters={})=>{check(id,ctx,s);const data=asRows(await t.select(table,filters));check(id,ctx,s);if(data.some(r=>r?.club_id!==s.club||!U.test(r?.id||'')))fail('ASSIST_TRAINING_SCOPE');return data;};
 const groups=async()=>{const data=await select('grupos',{activo:'eq.true',order:'nombre.asc,id.asc'});return data.filter(r=>r.activo===true&&(s.role!=='monitor'||r.monitor_principal_id===s.actor));};
 const sessions=async(filters={})=>{const [rs,gs]=await Promise.all([select('sesiones_entrenamiento',{ciclo_estado:'eq.activo',order:'fecha.desc,hora_inicio.asc,id.asc',...filters}),groups()]);return rs.filter(r=>r.ciclo_estado==='activo'&&r.estado!=='cancelada'&&gs.some(g=>g.id===r.grupo_id)).map(r=>({...r,groupName:gs.find(g=>g.id===r.grupo_id)?.nombre}));};
 const members=async(sid)=>{const session=one(await sessions({id:'eq.'+sid}),sid);const [ms,es]=await Promise.all([select('socios',{estado:'eq.activo',order:'apellidos.asc,nombre.asc,id.asc'}),select('socio_disciplinas',{grupo_id:'eq.'+session.grupo_id,activa:'eq.true'})]);return ms.filter(m=>m.estado==='activo'&&es.some(e=>e.activa===true&&e.grupo_id===session.grupo_id&&e.socio_id===m.id));};
 const events=async(filters={})=>(await select('eventos_competicion',{ciclo_estado:'eq.activo',estado:'eq.borrador',order:'fecha.desc,id.asc',...filters})).filter(x=>x.estado==='borrador'&&x.ciclo_estado==='activo');
 const registrations=async(event=null)=>{if(t.registrationReady?.()!==true)fail('ASSIST_TRAINING_UNAVAILABLE');check(id,ctx,s);const r=await t.registration(event,event?'state':'index',{});check(id,ctx,s);if(r?.enabled!==true||r.subject_type!=='club'||r.subject_id!==s.club||event&&r.event_id!==event||!Array.isArray(r.items)||event&&!Array.isArray(r.candidates))fail('ASSIST_TRAINING_UNAVAILABLE');return r;};
 return {t,select,groups,sessions,members,events,registrations};
}
const option=(r,label)=>Object.freeze({value:r.id,label});
const memberName=r=>[r.nombre,r.apellidos].filter(Boolean).join(' ');
const sessionName=r=>r.fecha+' · '+trimTime(r.hora_inicio)+' · '+r.groupName;
function distinct(options){const counts=new Map();for(const x of options)counts.set(x.label,(counts.get(x.label)||0)+1);return options.map((x,i)=>counts.get(x.label)>1?Object.freeze({...x,label:x.label+' · #'+(i+1)}):x);}
export async function trainingEventOptions(id,key,ctx,fields={}){
 const s=guard(id,ctx),a=await adapter(id,ctx,s);let results;
 if(key==='group')results=(await a.groups()).map(r=>option(r,r.nombre));
 else if(key==='session'&&id==='club.attendance.record')results=(await a.sessions()).map(r=>option(r,sessionName(r)));
 else if(key==='member'&&id==='club.attendance.record')results=(await a.members(fields.session)).map(r=>option(r,memberName(r)));
 else if(key==='event'&&id==='club.registration.propose')results=(await a.registrations()).items.filter(r=>U.test(r.event_id)&&typeof r.event_name==='string').map(r=>option({id:r.event_id},r.event_name));
 else if(key==='license'&&id==='club.registration.propose'){const response=await a.registrations(fields.event);results=response.candidates.filter(r=>U.test(r.license_id)&&H.test(r.source_version)&&Number.isFinite(r.weight_min)&&Number.isFinite(r.weight_max)).map(r=>option({id:r.license_id},r.name+' · '+r.discipline+' · '+r.category+' · '+r.weight_min+'–'+r.weight_max+' kg'));}
 else fail('ASSIST_TRAINING_INVALID');
 check(id,ctx,s);return distinct(results);
}
const pending=new WeakMap();
function normalize(id,fields,ctx){
 const spec=specBy(id),out={};if(!fields||typeof fields!=='object'||Array.isArray(fields)||Object.keys(fields).some(k=>!spec.fields.some(f=>f.key===k)))fail('ASSIST_TRAINING_INVALID');
 for(const field of spec.fields){const v=fields[field.key];if(v==null||v===''){if(field.required)fail('ASSIST_TRAINING_INVALID');continue;}if(field.type==='entity'){if(!U.test(v))fail('ASSIST_TRAINING_INVALID');out[field.key]=v;}else if(field.type==='date'){if(!date(v))fail('ASSIST_TRAINING_INVALID');out[field.key]=v;}else if(field.type==='time'){if(!time(v))fail('ASSIST_TRAINING_INVALID');out[field.key]=v;}else if(field.type==='choice'){if(!field.options.includes(v))fail('ASSIST_TRAINING_INVALID');out[field.key]=v;}else if(field.type==='weekdays'){if(!Array.isArray(v)||!v.length||v.length>7||v.some(x=>!Number.isInteger(x)||x<1||x>7)||new Set(v).size!==v.length)fail('ASSIST_TRAINING_INVALID');out[field.key]=Object.freeze([...v].sort((a,b)=>a-b));}else if(field.type==='decimal'){if(!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(String(v))||Number(String(v).replace(',','.'))<=0)fail('ASSIST_TRAINING_INVALID');out[field.key]=Number(String(v).replace(',','.'));}else out[field.key]=txt(v,field.key==='description'?4000:field.key==='location'?240:180);}
 if(out.end&&(!out.start||out.end<=out.start))fail('ASSIST_TRAINING_INVALID');if(out.date&&out.date<today(ctx))fail('ASSIST_TRAINING_INVALID');if(out.until&&out.until<out.date)fail('ASSIST_TRAINING_INVALID');return Object.freeze(out);
}
async function resolve(id,ctx,s,v){
 const a=await adapter(id,ctx,s);let payload,operation,checkSaved,privateData={},labels={};
 const sameTime=(r,date,start,end)=>r.fecha===date&&trimTime(r.hora_inicio)===start&&trimTime(r.hora_fin)===(end||null);
 if(id==='club.class.create'||id==='club.schedule.weekly'){
  const group=one(await a.groups(),v.group);labels.group=group.nombre;
  if(id==='club.class.create'){
   const existing=await a.sessions({grupo_id:'eq.'+group.id,fecha:'eq.'+v.date});if(existing.some(r=>sameTime(r,v.date,v.start,v.end)))fail('ASSIST_TRAINING_DUPLICATE');
   operation='sesion.guardar';payload={id:null,grupo_id:group.id,fecha:v.date,hora_inicio:v.start,hora_fin:v.end||null,monitor_nombre:v.coach||'',estado:'programada',observacion_general:'',codigo_acceso:''};
   checkSaved=async saved=>{const r=one(await a.sessions({id:'eq.'+saved}),saved);return r.grupo_id===group.id&&sameTime(r,v.date,v.start,v.end)&&r.estado==='programada'&&(r.monitor_nombre||'')===(v.coach||'');};
  }else{
   const weekdays=v.weekdays;const sameSeries=r=>r.grupo_id===group.id&&r.fecha_inicio===v.date&&(r.fecha_fin||null)===(v.until||null)&&trimTime(r.hora_inicio)===v.start&&trimTime(r.hora_fin)===(v.end||null)&&JSON.stringify([...(r.dias_semana||[])].sort((a,b)=>a-b))===JSON.stringify(weekdays)&&r.activa===true;
   if((await a.select('series_sesiones',{grupo_id:'eq.'+group.id,activa:'eq.true'})).some(sameSeries))fail('ASSIST_TRAINING_DUPLICATE');
   operation='sesion.serie.guardar';payload={id:null,grupo_id:group.id,dias_semana:[...weekdays],fecha_inicio:v.date,fecha_fin:v.until||null,hora_inicio:v.start,hora_fin:v.end||null,monitor_nombre:v.coach||'',sala:'',codigo_acceso:'',activa:true};
   checkSaved=async saved=>sameSeries(one(await a.select('series_sesiones',{id:'eq.'+saved}),saved));
  }
 }else if(id==='club.attendance.record'){
  const session=one(await a.sessions({id:'eq.'+v.session}),v.session),member=one(await a.members(session.id),v.member);if(!canRecordAttendance(session,v.attendanceState,new Date(),zone(ctx)))fail('ASSIST_TRAINING_ATTENDANCE_TIME');labels.session=sessionName(session);labels.member=memberName(member);
  const old=await a.select('asistencias',{sesion_id:'eq.'+session.id,socio_id:'eq.'+member.id,ciclo_estado:'eq.activo'});if(old.length>1)fail('ASSIST_TRAINING_UNVERIFIED');if(old[0]?.estado===v.attendanceState)fail('ASSIST_TRAINING_DUPLICATE');privateData.previous=old[0]?.estado||null;privateData.previousId=old[0]?.id||null;privateData.previousRevision=old[0]?.registrado_en||null;
  operation='asistencia.guardar';payload={sesion_id:session.id,socio_id:member.id,estado:v.attendanceState,observacion:old[0]?.observacion||null};
  checkSaved=async saved=>{const r=one(await a.select('asistencias',{id:'eq.'+saved}),saved);return r.sesion_id===session.id&&r.socio_id===member.id&&r.estado===v.attendanceState&&r.ciclo_estado==='activo'&&(r.observacion||null)===(payload.observacion||null);};
 }else if(id==='club.event.internal.create'){
  if((await a.events({fecha:'eq.'+v.date})).some(r=>r.nombre.trim().toLocaleLowerCase()===v.title.toLocaleLowerCase()))fail('ASSIST_TRAINING_DUPLICATE');
  payload={id:null,nombre:v.title,fecha:v.date,hora_inicio:v.start||null,hora_fin:v.end||null,lugar:v.location||'',descripcion:v.description||'',estado:'borrador',autorizacion_requerida:false,cuota_inscripcion:null};operation='evento.guardar';
  checkSaved=async saved=>{const r=one(await a.events({id:'eq.'+saved}),saved);return r.nombre===v.title&&r.fecha===v.date&&trimTime(r.hora_inicio)===(v.start||null)&&trimTime(r.hora_fin)===(v.end||null)&&(r.lugar||'')===(v.location||'')&&(r.descripcion||'')===(v.description||'')&&r.estado==='borrador';};
 }else if(id==='club.registration.propose'){
  const indexed=await a.registrations(),event=one(indexed.items.filter(x=>U.test(x.event_id)).map(x=>({...x,id:x.event_id})),v.event),data=await a.registrations(v.event),candidate=one(data.candidates.map(c=>({...c,id:c.license_id})),v.license);
  if(!H.test(candidate.source_version)||!Number.isFinite(candidate.weight_min)||!Number.isFinite(candidate.weight_max)||v.weight<candidate.weight_min||v.weight>candidate.weight_max)fail('ASSIST_TRAINING_INVALID');
  labels.event=event.event_name;labels.license=candidate.name+' · '+candidate.discipline+' · '+candidate.category;privateData.version=candidate.source_version;operation='registration';payload={license_id:candidate.id,source_version:candidate.source_version,declared_weight:v.weight};
 }else fail();
 check(id,ctx,s);return {a,operation,payload,checkSaved,privateData,labels};
}
export async function prepareTrainingEventWorkflow(id,ctx){
 const s=guard(id,ctx),v=normalize(id,ctx.fields,ctx),r=await resolve(id,ctx,s,v);check(id,ctx,s);
 const preview=Object.entries(v).map(([key,value])=>Object.freeze({key,label:C(key,ctx.locale),value:r.labels[key]||(key==='attendanceState'?C(value,ctx.locale):Array.isArray(value)?value.join(', '):String(value))}));
 if(id==='club.attendance.record'&&r.privateData.previous)preview.push(Object.freeze({key:'previous',label:C('previous',ctx.locale),value:C(r.privateData.previous,ctx.locale)}));
 const prepared=Object.freeze({actionId:id,summary:C(specBy(id).labelKey,ctx.locale),preview:Object.freeze(preview),hint:C(id==='club.registration.propose'?'registrationHint':id.startsWith('club.event.internal')?'draftHint':'saveHint',ctx.locale),route:specBy(id).route});
 pending.set(prepared,{s,v,r,used:false});return prepared;
}
export async function executeTrainingEventWorkflow({ctx,prepared,consumeConfirmation}={}){
 const id=prepared?.actionId,record=pending.get(prepared);if(!record||record.used||typeof consumeConfirmation!=='function')fail('ASSIST_TRAINING_CONFIRM_REQUIRED');const s=guard(id,ctx);if(!same(s,record.s))fail();
 const confirmed=await consumeConfirmation(prepared);if(confirmed!==true||record.used)fail('ASSIST_TRAINING_CONFIRM_REQUIRED');record.used=true;check(id,ctx,s);
 const r=await resolve(id,ctx,s,record.v);if(JSON.stringify(r.payload)!==JSON.stringify(record.r.payload)||JSON.stringify(r.privateData)!==JSON.stringify(record.r.privateData))fail('ASSIST_TRAINING_CHANGED');const requestId=crypto.randomUUID();check(id,ctx,s);
 if(r.operation==='registration'){
  const out=await r.a.t.registration(record.v.event,'propose',{...r.payload,request_id:requestId});check(id,ctx,s);
  const receipt=out?.receipt;if(out.subject_id!==s.club||out.subject_type!=='club'||out.event_id!==record.v.event||receipt?.request_id!==requestId||receipt.operation!=='propose'||!U.test(receipt.proposal_id||''))fail('ASSIST_TRAINING_UNVERIFIED');
  const verified=await r.a.registrations(record.v.event);const row=one(verified.items,receipt.proposal_id);if(row.status!=='pending'||row.revision!==receipt.revision||Number(row.declared_weight)!==record.v.weight)fail('ASSIST_TRAINING_UNVERIFIED');
  return Object.freeze({ok:true,verified:true,status:'pending',message:C('pendingRegistration',ctx.locale)});
 }
 const out=await r.a.t.mutate(r.operation,r.payload,requestId);check(id,ctx,s);if(!U.test(out?.id||'')||r.payload.id&&r.payload.id!==out.id||!await r.checkSaved(out.id))fail('ASSIST_TRAINING_UNVERIFIED');check(id,ctx,s);
 return Object.freeze({ok:true,verified:true,status:'saved',message:C('verified',ctx.locale),...(id==='club.event.internal.create'?{eventId:out.id}:{})});
}
