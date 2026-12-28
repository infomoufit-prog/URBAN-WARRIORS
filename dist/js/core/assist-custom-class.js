import {customClassRole,normalizeCustomPlan,CUSTOM_EXERCISE_TYPES} from './custom-class-model.js';
import {customClassCopy} from '../i18n/custom-class-copy.js';
import {releaseReady} from './release-readiness.js';
import {accountContextKey} from './account-context.js';
const fail=()=>{throw Error('CUSTOM_CLASS_CONTEXT');};
const norm=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase();
const U=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const assistCustomClassIntent=q=>{const s=norm(q);return !/\b(?:no|nunca|y luego|despues|tambien|elimina|borra|cancela)\b/.test(s)&&/^(?:crea\w*|prepara\w*|programa\w*|create|prepare|schedule)\b/.test(s)&&/\b(?:clase|sesion|class|session)\b/.test(s)&&/\b(?:personalizada|personalizado|individual|independiente|custom|personalized|standalone)\b/.test(s);};
export function parseAssistExercises(value,locale='es'){
 const raw=String(value||'').trim();if(!raw||raw.length>1500)fail();
 return normalizeCustomPlan({version:1,title:null,exercises:raw.split(';').map(s=>{
  const [name,...parts]=s.trim().split('|').map(x=>x.trim());const kind=CUSTOM_EXERCISE_TYPES.filter(k=>k!=='custom').find(k=>[k,customClassCopy(k,locale)].map(norm).includes(norm(name)))||'custom';const row={kind,name};
  for(const field of parts){const [k,v,...rest]=field.split('=').map(x=>x.trim());if(rest.length||!['duration_min','rounds','reps','intensity'].includes(k)||Object.hasOwn(row,k))fail();row[k]=v;}
  return row;
 })}).exercises;
}
export function createAssistCustomClass({getContext,isCurrent,repos,client,locale='es'}){
 const ctx=getContext(),actor=ctx.session,role=customClassRole(actor),key=accountContextKey(actor);
 const live=()=>isCurrent()&&releaseReady('customClasses20236')&&!!role&&getContext().session===actor&&accountContextKey(getContext().session)===key&&getContext().tenantRef==='club:'+actor.club_id&&!getContext().workspace?.profileId&&client.session?.user?.id===actor.id;
 const guard=()=>{if(!live())fail();};
 const groups=async()=>{guard();const p=new URLSearchParams();p.set('select',['id','club_id','nombre','activo','monitor_principal_id','monitor_nombre'].join(','));p.set('club_id',['eq',actor.club_id].join('.'));p.set('activo','eq.true');p.set('limit','500');p.set('order',['nombre','id'].map(field=>field+'.asc').join(','));const rows=await client.request('/rest/v1/grupos?'+p,{method:'GET',assertCurrent:live});guard();if(!Array.isArray(rows)||rows.some(r=>r.club_id!==actor.club_id||!U.test(r.id)))fail();return rows.filter(r=>r.activo===true&&(role!=='monitor'||r.monitor_principal_id===actor.id));};
 const monitors=async()=>{guard();const rows=await repos.sessions.standaloneMonitors({assertCurrent:live});guard();return rows;};
 const one=(list,id)=>{const a=list.filter(r=>r.id===id);if(a.length!==1)fail();return a[0];};let used=false;
 return {live,groups,monitors,role,actor:actor?.id,async prepare(v){guard();const g=v.group&&v.group!=='none'?one(await groups(),v.group):null;const selected=g||role==='monitor'||!v.monitor||v.monitor==='none'?null:one(await monitors(),v.monitor);const m=g?null:role==='monitor'?actor.id:selected?.id||null;if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||new Date(v.date+'T00:00:00Z').toISOString().slice(0,10)!==v.date||!/^\d{2}:\d{2}$/.test(v.start)||v.end&&v.end<=v.start)fail();
 const plan=normalizeCustomPlan({version:1,title:v.title||null,exercises:parseAssistExercises(v.exercises,locale)});return Object.freeze({group:g?.id||null,groupName:g?.nombre||null,monitor:m,monitorName:g?.monitor_nombre||selected?.name||null,plan,date:v.date,start:v.start,end:v.end||null});},async execute(prepared,confirmed){guard();if(used||confirmed!==true)fail();used=true;const g=prepared.group?one(await groups(),prepared.group):null;if(g&&(g.monitor_nombre||null)!==prepared.monitorName)fail();if(!g&&prepared.monitor&&role!=='monitor'&&one(await monitors(),prepared.monitor).name!==prepared.monitorName)fail();guard();const payload={id:null,grupo_id:prepared.group,fecha:prepared.date,hora_inicio:prepared.start,hora_fin:prepared.end,monitor_nombre:g?.monitor_nombre||'',monitor_id:prepared.monitor,estado:'programada',observacion_general:'',codigo_acceso:'',custom_plan_revision:0,custom_plan:prepared.plan};const row=await (g?repos.sessions.saveCustom(payload,{requestId:crypto.randomUUID(),assertCurrent:live}):repos.sessions.saveStandaloneCustom(payload,{requestId:crypto.randomUUID(),assertCurrent:live}));guard();if(!U.test(row?.id)||row.club_id!==actor.club_id)fail();return row;}};
}
