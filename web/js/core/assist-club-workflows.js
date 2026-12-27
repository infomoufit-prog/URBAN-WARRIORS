// Assist club operations: deterministic, local-only preparation; no provider/tool payloads.
// This module cannot authorize a tenant or payment. Existing server RPCs enforce authority.
import {PERMISSIONS} from './permissions.js';
import {accountContextKey} from './account-context.js';
import {clubWorkflowCopy as C} from '../i18n/assist-club-workflows-copy.js';

const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const dateRE=/^\d{4}-\d{2}-\d{2}$/;
const dateValid=s=>dateRE.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const timeValid=s=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
const fail=(code,field)=>{throw Object.assign(new Error(code),{code,...(field?{field}:{})});};
const CHARGE=Object.freeze(['direccion','secretaria','economia']); // Actual finance-register shortcut + oneoff policy.
const FINANCE=Object.freeze(['direccion','coordinacion','secretaria','economia']);
const SESSION_DRAFT=Object.freeze(['direccion','secretaria']); // Coordination aliases and monitor assignments require the real form.
const MEMBER=Object.freeze([...PERMISSIONS.member]);
const COMMS_DRAFT=Object.freeze(['direccion','secretaria','comunicacion']);
const ATTENDANCE=Object.freeze([...PERMISSIONS.attendance]);
const field=(key,type,required=false,options={})=>Object.freeze({key,type,required,labelKey:key,...options,...(options.options?{options:Object.freeze([...options.options])}:{})});
const concept=field('concept','text',false,{max:160}),amount=field('amount','decimal',false),member=field('member','text',false,{max:100}),date=field('date','date'),year=field('year','integer',false,{min:2000,max:2200});
const group=field('group','text',true,{max:100,localLookup:true});
const start=field('start','time',true),end=field('end','time');
const title=field('title','text',true,{max:160}),body=field('body','textarea',true,{max:4000}),audience=field('audience','choice',true,{options:['todos','familias','monitores']});
const noticeFields=Object.freeze([title,body,audience]);
const classFields=Object.freeze([group,field('date','date',true),start,end]);
const weeklyFields=Object.freeze([...classFields,field('weekdays','weekdays',true),field('until','date')]);
const specs=[
 {id:'club.charge.oneoff',labelKey:'oneoff',roles:CHARGE,route:'finance',entry:'finance-register-oneoff',mode:'form',fields:[concept,amount,member,date],hintKey:'paymentForm'},
 {id:'club.charge.member',labelKey:'memberCharge',roles:CHARGE,route:'finance',entry:'new-charge',mode:'form',fields:[member,concept,amount,date],hintKey:'paymentForm'},
 {id:'club.charge.recurring',labelKey:'recurringCharge',roles:FINANCE,route:'finance',entry:'fv2-tab-automations',nextEntry:'new-rule',mode:'form',fields:[concept,amount,member,field('frequency','choice',false,{options:['mensual','trimestral','anual']}),date],hintKey:'recurringForm'},
 {id:'club.payment.review',labelKey:'paymentReview',roles:FINANCE,route:'finance',entry:'fv2-tab-payments',mode:'form',fields:[member,concept],hintKey:'paymentReviewForm'},
 {id:'club.student.create',labelKey:'studentCreate',roles:MEMBER,route:'members',entry:'new-member',mode:'form',fields:[],hintKey:'studentForm'},
 {id:'club.notice.draft',labelKey:'notice',roles:COMMS_DRAFT,route:'communications',entry:'new-comm',mode:'draft',fields:[...noticeFields],noticeType:'noticia',hintKey:'noticeDraft'},
 {id:'club.announcement.draft',labelKey:'announcement',roles:COMMS_DRAFT,route:'communications',entry:'new-comm',mode:'draft',fields:[...noticeFields],noticeType:'noticia',hintKey:'noticeDraft'},
 {id:'club.poster.draft',labelKey:'poster',roles:COMMS_DRAFT,route:'communications',entry:'new-comm',mode:'draft',fields:[...noticeFields],noticeType:'cartel',hintKey:'posterDraft'},
 {id:'club.notice.coordinator',labelKey:'notice',roles:['coordinacion'],route:'communications',entry:'new-comm',mode:'form',fields:[],hintKey:'noticeForm'},
 {id:'club.receipt.review',labelKey:'receipt',roles:FINANCE,route:'finance',entry:'fv2-tab-receipts',mode:'form',fields:[concept],hintKey:'receiptForm'},
 {id:'club.report.generate',labelKey:'report',roles:FINANCE,route:'finance',entry:'fv2-tab-reports',nextEntry:'report-new',mode:'form',fields:[year,field('format','choice',false,{options:['executive','detailed']})],hintKey:'reportForm'},
 {id:'club.class.create',labelKey:'classCreate',roles:SESSION_DRAFT,route:'sessions',entry:'new-class',mode:'draft',fields:[...classFields],hintKey:'classDraft'},
 {id:'club.schedule.weekly',labelKey:'weeklySchedule',roles:SESSION_DRAFT,route:'sessions',entry:'new-class',mode:'draft',fields:[...weeklyFields],hintKey:'weeklyDraft'},
 {id:'club.class.coordinator',labelKey:'classCreate',roles:['coordinacion'],route:'sessions',entry:'new-class',mode:'form',fields:[],hintKey:'classForm'},
 {id:'club.class.coach',labelKey:'coachSchedule',roles:['monitor'],route:'sessions',entry:'new-class',mode:'form',fields:[],hintKey:'classForm'},
 {id:'club.attendance.review',labelKey:'attendance',roles:ATTENDANCE,route:'attendance',mode:'form',fields:[date],hintKey:'attendanceForm'},
];

function scopeFor(spec,{session,workspace=null,tenantRef}={}){
 const id=String(session?.club_id||''),actor=String(session?.id||''),role=String(session?.rol||'');
 if(!spec||!UUID.test(actor)||!UUID.test(id)||tenantRef!==`club:${id}`||session.support_mode||session.platform_legal_required||session.birth_date_required||['kombax','platform-admin','owner-support'].includes(session.scope)||workspace?.profileId||(session.active_club_role&&session.active_club_role!==role)||!spec.roles.includes(role))return null;
 return Object.freeze({type:'club',id,actor,role,tenantRef,key:accountContextKey(session),name:String(session.club?.nombre||'Club').slice(0,180)});
}
const same=(a,b)=>Boolean(a&&b&&a.id===b.id&&a.actor===b.actor&&a.role===b.role&&a.tenantRef===b.tenantRef&&a.key===b.key);
const cleanText=(value,max,key,allowNewline=false)=>{
 if(typeof value!=='string')fail('KX_CLUB_WORKFLOW_INPUT',key);
 const t=value.trim();if(t.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(t)||(!allowNewline&&/[\n\r]/.test(t)))fail('KX_CLUB_WORKFLOW_INPUT',key);return t;
};
function normalizeFields(spec,fields){
 if(!fields||typeof fields!=='object'||Array.isArray(fields)||Object.getPrototypeOf(fields)!==Object.prototype&&Object.getPrototypeOf(fields)!==null)fail('KX_CLUB_WORKFLOW_INPUT');
 const safe={};
 for(const k of Object.keys(fields))if(!spec.fields.some(f=>f.key===k))fail('KX_CLUB_WORKFLOW_INPUT',k);
 for(const f of spec.fields){
   const value=Object.hasOwn(fields,f.key)?fields[f.key]:null;
   if(value==null||typeof value==='string'&&!value.trim()){
    if(f.required)fail('KX_CLUB_WORKFLOW_REQUIRED',f.key);continue;
   }
   if(['text','textarea'].includes(f.type)){const t=cleanText(value,f.max||160,f.key,f.type==='textarea');if(f.required&&!t)fail('KX_CLUB_WORKFLOW_REQUIRED',f.key);safe[f.key]=t;}
   else if(f.type==='date'||f.type==='time'){if(typeof value!=='string'||!(f.type==='date'?dateValid(value):timeValid(value)))fail('KX_CLUB_WORKFLOW_INPUT',f.key);safe[f.key]=value;}
   else if(f.type==='choice'){if(typeof value!=='string'||!f.options.includes(value))fail('KX_CLUB_WORKFLOW_INPUT',f.key);safe[f.key]=value;}
   else if(f.type==='integer'){const v=typeof value==='number'?value:typeof value==='string'&&/^\d{4}$/.test(value)?Number(value):NaN;if(!Number.isSafeInteger(v)||v<f.min||v>f.max)fail('KX_CLUB_WORKFLOW_INPUT',f.key);safe[f.key]=v;}
   else if(f.type==='decimal'){const v=typeof value==='string'?value:typeof value==='number'?String(value):'';if(!/^\d{1,6}(?:[.,]\d{1,2})?$/.test(v)||Number(v.replace(',','.'))<=0)fail('KX_CLUB_WORKFLOW_INPUT',f.key);safe[f.key]=v.replace(',','.');}
   else if(f.type==='weekdays'){if(!Array.isArray(value)||!value.length||value.length>7||value.some(d=>!Number.isInteger(d)||d<1||d>7)||new Set(value).size!==value.length)fail('KX_CLUB_WORKFLOW_INPUT',f.key);safe[f.key]=Object.freeze([...value].sort((a,b)=>a-b));}
   else fail('KX_CLUB_WORKFLOW_INPUT',f.key);
 }
 return Object.freeze(safe);
}
const nameKey=s=>s.normalize('NFKC').trim().toLocaleLowerCase();
function liveAssert(cb){if(typeof cb!=='function'||cb()===false)fail('KX_CLUB_WORKFLOW_CONTEXT');}
async function resolveGroup(repos,scope,raw,assertCurrent){
 // Group name is chosen by user; no supplied UUID or approximate match is accepted.
 if(UUID.test(raw)||typeof repos?.groups?.list!=='function')fail('KX_CLUB_WORKFLOW_GROUP','group');
 liveAssert(assertCurrent);const rows=await repos.groups.list();liveAssert(assertCurrent);
 if(!Array.isArray(rows)||rows.some(r=>r?.club_id!==scope.id||!UUID.test(String(r?.id||''))))fail('KX_CLUB_WORKFLOW_GROUP_SCOPE','group');
 const matches=rows.filter(r=>r.activo===true&&typeof r.nombre==='string'&&nameKey(r.nombre)===nameKey(raw));
 if(matches.length!==1)fail('KX_CLUB_WORKFLOW_GROUP','group');
 return {id:matches[0].id,name:matches[0].nombre};
}
const preparedDrafts=new WeakMap();
function dayNow(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function validateSchedule(safe,weekly,today=dayNow()){
 if(safe.date<today)fail('KX_CLUB_WORKFLOW_INPUT','date');
 if(safe.end&&safe.end<=safe.start)fail('KX_CLUB_WORKFLOW_INPUT','end');
 if(weekly&&safe.until){if(safe.until<safe.date)fail('KX_CLUB_WORKFLOW_INPUT','until');const first=new Date(safe.date+'T12:00:00Z'),weekday=first.getUTCDay()||7;first.setUTCDate(first.getUTCDate()+Math.min(...safe.weekdays.map(d=>(d-weekday+7)%7)));if(first.toISOString().slice(0,10)>safe.until)fail('KX_CLUB_WORKFLOW_INPUT','until');}
}
async function prepare(spec,{session,workspace=null,tenantRef,fields={},repos,assertCurrent,locale='es'}={}){
 const scope=scopeFor(spec,{session,workspace,tenantRef});if(!scope)fail('KX_CLUB_WORKFLOW_SCOPE');liveAssert(assertCurrent);
 const safe=normalizeFields(spec,fields);let resolved=null;
 if(spec.id==='club.class.create'||spec.id==='club.schedule.weekly'){validateSchedule(safe,spec.id==='club.schedule.weekly');resolved=await resolveGroup(repos,scope,safe.group,assertCurrent);}
 liveAssert(assertCurrent);
 const normalized=Object.freeze({...safe,...(resolved?{group:resolved.name}:{})});
 // Only local, bounded user-facing values. Never expose DB UUIDs or raw records in preview.
 const preview=Object.freeze(Object.entries(normalized).map(([key,v])=>Object.freeze({key,label:C(key,locale),value:Array.isArray(v)?v.map(d=>C('day'+d,locale)).join(', '):spec.fields.find(f=>f.key===key)?.type==='choice'?C(String(v),locale):String(v)})));
 const out=Object.freeze({actionId:spec.id,mode:spec.mode,route:spec.route,entry:spec.entry||null,nextEntry:spec.nextEntry||null,summary:C(spec.labelKey,locale),hint:C(spec.hintKey,locale),preview,normalized,scope});
 // No persistent/global token; pointer identity + UI approval + live scope are all necessary.
 if(spec.mode==='draft')preparedDrafts.set(out,{spec,scope,normalized,groupId:resolved?.id||null,used:false});
 return out;
}
export const clubWorkflows=Object.freeze(specs.map(s=>Object.freeze({...s,contexts:Object.freeze(['club']),roles:Object.freeze([...s.roles]),fields:Object.freeze([...s.fields]),prepare:args=>prepare(s,args)})));
export const clubWorkflowById=id=>clubWorkflows.find(s=>s.id===id)||null;
export const clubWorkflowScope=(id,context)=>scopeFor(clubWorkflowById(id),context);
export const sameClubWorkflowScope=same;
export function availableClubWorkflows(context){return clubWorkflows.filter(s=>scopeFor(s,context));}

// Central dispatcher must supply trusted approval/current-generation callbacks; model
// text and form data cannot mint confirmation. A consumed attempt is never replayed.
export async function executeClubWorkflow({prepared,getCurrent,assertConfirmed,assertCurrent,repos}={}){
 const record=preparedDrafts.get(prepared);if(!record||record.used)fail('KX_CLUB_WORKFLOW_UNPREPARED');
 if(typeof getCurrent!=='function'||typeof assertConfirmed!=='function'||assertConfirmed(prepared)!==true)fail('KX_CLUB_WORKFLOW_CONFIRM');
 const ensure=()=>{liveAssert(assertCurrent);if(!same(record.scope,scopeFor(record.spec,getCurrent())))fail('KX_CLUB_WORKFLOW_CONTEXT');};
 record.used=true;ensure();
 const {spec,scope,normalized:v}=record;let response;
 if(spec.noticeType){
   if(typeof repos?.communications?.save!=='function')fail('KX_CLUB_WORKFLOW_UNAVAILABLE');ensure();
   response=await repos.communications.save({id:null,tipo:spec.noticeType,titulo:v.title,cuerpo:v.body,audiencia:v.audience,estado:'borrador',evento_fecha:null,ubicacion:'',imagen_url:''});
 }else if(spec.id==='club.class.create'||spec.id==='club.schedule.weekly'){
   validateSchedule(v,spec.id==='club.schedule.weekly');const group=await resolveGroup(repos,scope,v.group,ensure);
   if(group.id!==record.groupId)fail('KX_CLUB_WORKFLOW_CONTEXT');ensure();
   if(spec.id==='club.class.create'){if(typeof repos?.sessions?.save!=='function')fail('KX_CLUB_WORKFLOW_UNAVAILABLE');response=await repos.sessions.save({id:null,grupo_id:group.id,fecha:v.date,hora_inicio:v.start,hora_fin:v.end||null,estado:'programada'});}
   else {if(typeof repos?.sessions?.saveSeries!=='function')fail('KX_CLUB_WORKFLOW_UNAVAILABLE');response=await repos.sessions.saveSeries({id:null,grupo_id:group.id,fecha_inicio:v.date,fecha_fin:v.until||null,hora_inicio:v.start,hora_fin:v.end||null,dias_semana:[...v.weekdays],activa:true});}
 }else fail('KX_CLUB_WORKFLOW_UNAVAILABLE');
 try{ensure();}catch{fail('KX_CLUB_WORKFLOW_UNKNOWN');}
 // A response without the expected record identifier is indeterminate (never retry).
 if(!response||!UUID.test(String(response.id||''))||(response.club_id!=null&&response.club_id!==scope.id))fail('KX_CLUB_WORKFLOW_UNKNOWN');
 return Object.freeze({status:'saved',actionId:spec.id,route:spec.route});
}
