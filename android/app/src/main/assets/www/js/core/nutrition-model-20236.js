import {nutritionCopy as C} from '../i18n/nutrition-copy-20236.js';
import {getLocale} from '../i18n/index.js';
import {localeTag} from '../i18n/formatters.js';
export const NUTRITION_VERSION='nutrition-20236.1';
export const nutritionRpc=action=>'app_kx_nutrition_'+action+'_20236';
export const validNutritionId=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v||'');
export const validNutritionScope=(k,i)=>['member','competitor','prep'].includes(k)&&validNutritionId(i);
export const nutritionDay=(date=new Date())=>{const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(p=>[p.type,p.value]));return [parts.year,parts.month,parts.day].join('-');};
export const nutritionFromDays=(days,date=new Date())=>{const p=nutritionDay(date),d=new Date(p+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-days);return d.toISOString().slice(0,10);};
export function validNutritionRange(from,to,today=nutritionDay()){
 const valid=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 return valid(from)&&valid(to)&&from<=to&&to<=today&&Date.parse(to)-Date.parse(from)<=61*86400000;
}
export const meals=['breakfast','lunch','dinner','snack','other'];
export const units=['g','kg','ml','l','unit','portion','cup','spoon','other'];
export const intensities=['light','moderate','vigorous','unknown'];
export const nutritionLabel=(key,locale=getLocale())=>C(({unit:'unitCount',presente:'present',retraso:'late'})[key]||key,locale);
export const nutritionDate=(x,locale=getLocale())=>{if(!x)return '—';try{return new Intl.DateTimeFormat(localeTag(locale),{dateStyle:'medium',timeZone:'Europe/Madrid',...(x.includes('T')?{timeStyle:'short'}:{})}).format(new Date(x.includes('T')?x:x+'T12:00:00Z'));}catch{return '—';}};
export const nutritionNumber=(x,locale=getLocale())=>x==null?'—':new Intl.NumberFormat(localeTag(locale),{maximumFractionDigits:3}).format(Number(x));
export function nutritionEntry(input){
 const day=input.day,kind=input.kind;if(!validNutritionRange(day,day))throw Error('NUTRITION_INVALID');
 const trim=x=>String(x??'').trim();
 if(kind==='meal'){
  const meal=input.meal,food=trim(input.food),quantity=Number(input.quantity),unit=input.unit,method=trim(input.method);
  if(!meals.includes(meal)||!food||food.length>160||!Number.isFinite(quantity)||quantity<=0||quantity>100000||Math.abs(quantity*1000-Math.round(quantity*1000))>1e-6||!units.includes(unit)||method.length>180)throw Error('NUTRITION_INVALID');
  return {kind,day,meal,food,quantity,unit,method};
 }
 if(kind==='weight'){
  const weight_kg=Number(input.weight_kg),measurement_time=input.measurement_time;
  if(!Number.isFinite(weight_kg)||weight_kg<15||weight_kg>300||Math.abs(weight_kg*1000-Math.round(weight_kg*1000))>1e-6||!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(measurement_time||''))throw Error('NUTRITION_INVALID');
  return {kind,day,weight_kg,measurement_time};
 }
 if(kind==='training'){
  const activity=trim(input.activity),minutes=Number(input.minutes),intensity=input.intensity;
  if(!activity||activity.length>120||!Number.isInteger(minutes)||minutes<1||minutes>1440||!intensities.includes(intensity))throw Error('NUTRITION_INVALID');
  return {kind,day,activity,minutes,intensity};
 }
 throw Error('NUTRITION_INVALID');
}
export function normalizeNutritionReport(raw,expected={}){
 const r=raw;if(!r||!validNutritionScope(r.scope_kind,r.scope_id)||!validNutritionRange(r.date_from,r.date_to)
 ||(expected.kind!=null&&expected.kind!==r.scope_kind)||(expected.id!=null&&expected.id!==r.scope_id)||(expected.from!=null&&expected.from!==r.date_from)||(expected.to!=null&&expected.to!==r.date_to)
 ||(expected.grant!=null&&expected.grant!==r.grant_id)||!Array.isArray(r.entries)||!Array.isArray(r.weights)||!Array.isArray(r.attendance)||r.entries.length>1800||r.weights.length>500||r.attendance.length>500)throw Error('NUTRITION_READBACK');
 const inRange=day=>day>=r.date_from&&day<=r.date_to&&validNutritionRange(day,day);
 const entries=r.entries.map(row=>{if(!validNutritionId(row.id)||!Number.isInteger(row.revision)||row.revision<1||!inRange(row.day))throw Error('NUTRITION_READBACK');return {...nutritionEntry(row),id:row.id,revision:row.revision};});
 const weights=r.weights.map(row=>{const d=new Date(row.measured_at),weight=Number(row.weight_kg);if(!Number.isFinite(d.valueOf())||!inRange(nutritionDay(d))||!Number.isFinite(weight)||weight<15||weight>300||!['self','team','official'].includes(row.verification))throw Error('NUTRITION_READBACK');return {measured_at:row.measured_at,weight_kg:weight,verification:row.verification};});
 const attendance=r.attendance.map(row=>{const duration=Number(row.scheduled_minutes);if(!inRange(row.day)||!['presente','retraso'].includes(row.attendance)||!Number.isFinite(duration)||duration<=0||duration>1440)throw Error('NUTRITION_READBACK');return {day:row.day,activity:String(row.activity||''),scheduled_minutes:duration,attendance:row.attendance};});
 return {...r,entries,weights,attendance};
}
export function nutritionReportRecords(report,locale=getLocale()){
 const L=k=>C(k,locale),V=x=>nutritionNumber(x,locale),D=x=>nutritionDate(x,locale),E=k=>nutritionLabel(k,locale);
 const rows=[
  ...report.entries.map(x=>x.kind==='meal'?{day:x.day,sourceKind:'meal',source:L('meal'),name:E(x.meal)+' · '+x.food,detail:V(x.quantity)+' '+E(x.unit)+(x.method?' · '+x.method:'')}:x.kind==='weight'?{day:x.day,sourceKind:'personal',source:L('personalWeight'),name:x.measurement_time,detail:V(x.weight_kg)+' kg'}:{day:x.day,sourceKind:'training',source:L('selfTraining'),name:x.activity,detail:V(x.minutes)+' min · '+E(x.intensity)}),
  ...report.attendance.map(x=>({day:x.day,sourceKind:'attendance',source:L('attendance'),name:x.activity||'—',detail:E(x.attendance)+' · '+V(x.scheduled_minutes)+' min · '+L('scheduled')})),
  ...report.weights.map(x=>({day:nutritionDay(new Date(x.measured_at)),sourceKind:'official',source:L('weight'),name:D(x.measured_at),detail:V(x.weight_kg)+' kg · '+E(x.verification)}))
 ];
 return rows.sort((a,b)=>a.day.localeCompare(b.day));
}
export function nutritionReportRows(report,locale=getLocale()){return nutritionReportRecords(report,locale).map(x=>[nutritionDate(x.day,locale),x.source,x.name,x.detail]);}
export function nutritionSummary(r){
 const days=new Map();for(const x of r.entries.filter(x=>x.kind==='training'))days.set(x.day,(days.get(x.day)||0)+x.minutes);
 return {meals:r.entries.filter(x=>x.kind==='meal').length,training:r.entries.filter(x=>x.kind==='training').length,attendance:r.attendance.length,weights:r.weights.length,personalWeights:r.entries.filter(x=>x.kind==='weight').length,trainingDays:[...days].sort((a,b)=>a[0].localeCompare(b[0]))};
}

export const goalKinds=['training_log','meal_log','qualitative'];
export const goalStatuses=['active','paused','completed'];
export function nutritionGoal(input,read=false){
 const {goal_kind,starts_on,ends_on,status}=input,title=String(input.title||'').trim(),notes=String(input.notes||'').trim(),goal_count=goal_kind==='qualitative'?null:Number(input.goal_count);
 const validDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 if(!goalKinds.includes(goal_kind)||!goalStatuses.includes(status)||!title||title.length>120||notes.length>250||!validDay(starts_on)||!validDay(ends_on)||starts_on>ends_on||Date.parse(ends_on)-Date.parse(starts_on)>365*86400000||(!read&&Math.abs(Date.parse(starts_on)-Date.parse(nutritionDay()))>365*86400000)||(goal_kind!=='qualitative'&&(!Number.isInteger(goal_count)||goal_count<1||goal_count>100)))throw Error('NUTRITION_INVALID');
 return {goal_kind,title,notes,starts_on,ends_on,goal_count,status};
}
export function normalizeNutritionGoals(raw){
 if(!Array.isArray(raw)||raw.length>100)throw Error('NUTRITION_READBACK');
 return raw.map(g=>{const out=nutritionGoal(g,true);if(!validNutritionId(g.id)||!Number.isInteger(g.revision)||g.revision<1||(out.goal_kind==='qualitative'?g.progress!==null:(!Number.isInteger(g.progress)||g.progress<0)))throw Error('NUTRITION_READBACK');return {...out,id:g.id,revision:g.revision,progress:g.progress};});
}
