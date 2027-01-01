import {customClassCopy as C} from '../i18n/custom-class-copy.js';
export const CUSTOM_EXERCISE_TYPES=Object.freeze(['jump_rope','burpees','running','custom']);
export const CUSTOM_INTENSITIES=Object.freeze(['low','moderate','high']);
export const CUSTOM_CLASS_MAX=12;
export const customClassRole=session=>session?.id&&session.club_id&&!session.support_mode&&['direccion','secretaria','coordinacion','monitor'].includes(session.active_club_role||session.rol)?session.active_club_role||session.rol:null;
const invalid=()=>Object.assign(new Error(C('invalid')),{code:'CUSTOM_CLASS_INVALID'});
const text=(value,max,required=false)=>{if(value==null||value===''){if(required)throw invalid();return null;}if(typeof value!=='string')throw invalid();const trimmed=value.trim();if(trimmed.length>max||/[\u0000-\u001f\u007f]/.test(trimmed)||required&&!trimmed)throw invalid();return trimmed||null;};
const integer=(value,max)=>{if(value==null||value==='')return null;if(!/^\d{1,4}$/.test(String(value)))throw invalid();const n=Number(value);if(!Number.isInteger(n)||n<1||n>max)throw invalid();return n;};
export function normalizeCustomPlan(raw){
 if(!raw||raw.version!==1||!Array.isArray(raw.exercises)||raw.exercises.length<1||raw.exercises.length>CUSTOM_CLASS_MAX)throw invalid();
 return {version:1,title:text(raw.title,100),exercises:raw.exercises.map(row=>{
  if(!row||!CUSTOM_EXERCISE_TYPES.includes(row.kind))throw invalid();
  const intensity=row.intensity==null||row.intensity===''?null:row.intensity;if(intensity&&!CUSTOM_INTENSITIES.includes(intensity))throw invalid();
  return {kind:row.kind,name:row.kind==='custom'?text(row.name,80,true):null,duration_min:integer(row.duration_min,240),rounds:integer(row.rounds,50),reps:integer(row.reps,1000),intensity};
 })};
}
export function readCustomPlan(session){try{return Number.isSafeInteger(session?.custom_plan_revision)&&session.custom_plan_revision>0?normalizeCustomPlan(session.custom_plan):null;}catch{return null;}}
export const customExerciseName=e=>e.kind==='custom'?e.name:C(e.kind);
export const customClassName=(session,fallback)=>{const plan=readCustomPlan(session);return plan?(plan.title||C('title')):fallback;};
export function customClassSummary(session){
 const p=readCustomPlan(session);if(!p)return '';
 const names=p.exercises.slice(0,3).map(customExerciseName).join(' · ');
 return names+(p.exercises.length>3?' · +'+(p.exercises.length-3)+' '+C('more'):'');
}
export function customClassError(error){
 const message=String(error?.message||'');
 if(message.includes('CUSTOM_CLASS_NOT_AUTHORIZED'))return C('permission');
 if(message.includes('CUSTOM_CLASS_GROUP_REQUIRED'))return C('groupRequired');
 if(message.includes('CUSTOM_CLASS_INVALID'))return C('invalid');
 if(message.includes('CUSTOM_CLASS_STALE'))return C('stale');
 if(message.includes('CUSTOM_CLASS_REQUEST_REUSED')||message.includes('CUSTOM_CLASS_RETRY'))return C('retry');
 if(message.includes('CUSTOM_CLASS_CONTEXT')||message.includes('KX_ASSIST_CONTEXT_CHANGED'))return C('context');
 return C('unconfirmed');
}

// An explicit, single planned exercise is only a local timing suggestion.
// Never infer a per-round duration from several exercises or write back to the class.
export function customClassTimerSuggestion(session){const plan=readCustomPlan(session);if(!plan||plan.exercises.length!==1)return null;const item=plan.exercises[0];return Number.isInteger(item.rounds)&&item.rounds>=1&&item.rounds<=99&&Number.isInteger(item.duration_min)&&item.duration_min>=1&&item.duration_min<=60?Object.freeze({rounds:item.rounds,work:item.duration_min*60}):null;}

// A validated session plan may supply transient labels for the local timer.
// Labels and selection never become saved timer preferences or server routines.
export function customClassTimerExercises(session){
 const plan=readCustomPlan(session);if(!plan)return [];
 return plan.exercises.map(item=>Object.freeze({label:customExerciseName(item),rounds:item.rounds,work:item.duration_min&&item.duration_min<=60?item.duration_min*60:null}));
}
