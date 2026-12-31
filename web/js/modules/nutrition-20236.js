import {releaseReady} from '../core/release-readiness.js';
import {mountNutritionReportExplorer} from './nutrition-report-explorer.js';
import {nutritionCopy as C} from '../i18n/nutrition-copy-20236.js';
import {NUTRITION_VERSION,nutritionRpc,validNutritionScope,validNutritionId,nutritionDay,nutritionFromDays,validNutritionRange,meals,units,intensities,nutritionLabel,nutritionDate,nutritionNumber,nutritionEntry,normalizeNutritionReport,nutritionSummary,nutritionGoal,normalizeNutritionGoals,goalKinds,goalStatuses} from '../core/nutrition-model-20236.js';
import {nutritionReportPdf,nutritionPdfSources,selectNutritionPdf} from '../core/nutrition-pdf-20236.js';
import {mountPrivatePdfViewer,printPrivateA4Report} from '../core/private-pdf-viewer.js';
import {client} from '../core/backend.js';
import {state} from '../core/state.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {esc} from '../core/utils.js';
import {openDetail,discardModalLayer} from '../ui/components.js';

const e=esc,L=C;
const date=nutritionDate,num=nutritionNumber,enumLabel=nutritionLabel;
const btn=(key,action,id='',primary=false)=>'<button type="button" class="btn '+(primary?'btn-primary':'btn-ghost')+' btn-sm" data-nut-action="'+e(action)+'" data-id="'+e(id)+'">'+e(L(key))+'</button>';
const shiftDay=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
const baseArgs=(kind,id)=>({p_kind:kind,p_id:id});
const bind=(valid,modal)=>{modal.discard=()=>discardModalLayer(modal.wrap);bindCommerceViewGuard(valid,modal);};
const check=valid=>{if(!valid())throw Error('NUTRITION_CONTEXT');};
const rpc=async(action,args,valid)=>{check(valid);const data=await client.rpc(nutritionRpc(action),args,()=>valid()===true);check(valid);return data;};
function scopeCurrent(extra){
 const session=state.session,base=captureCommerceContext({anchor:null});return ()=>Boolean(releaseReady('nutrition20236')&&session?.id&&!session.support_mode&&base()&&state.session===session&&client.session?.user?.id===session.id&&(!extra||extra()===true));
}
const section=(title,body)=>'<section class="nut-card"><h3>'+e(title)+'</h3>'+body+'</section>';
const field=(key,name,value='',{type='text',required=true,max=160,min,step,full=false}={})=>'<label class="'+(full?'nut-full':'')+'">'+e(L(key))+'<input type="'+type+'" name="'+e(name)+'" value="'+e(value??'')+'" '+(required?'required ':'')+(type==='text'?'maxlength="'+max+'" ':'')+(min!=null?'min="'+min+'" ':'')+(max!=null&&type!=='text'?'max="'+max+'" ':'')+(step?'step="'+step+'" ':'')+'></label>';
const select=(key,name,values,value='')=>'<label>'+e(L(key))+'<select name="'+e(name)+'" required>'+values.map(v=>'<option value="'+e(v)+'" '+(v===value?'selected':'')+'>'+e(enumLabel(v))+'</option>').join('')+'</select></label>';
function statusText(el,value){if(el)el.textContent=value;}
function rowTitle(x){return date(x.day)+' · '+(x.kind==='meal'?enumLabel(x.meal)+' · '+x.food:x.kind==='weight'?L('personalWeight'):L('selfTraining')+' · '+x.activity);}
function rowDetails(x){return x.kind==='meal'?num(x.quantity)+' '+enumLabel(x.unit)+(x.method?' · '+x.method:''):x.kind==='weight'?num(x.weight_kg)+' kg · '+x.measurement_time:num(x.minutes)+' min · '+enumLabel(x.intensity);}
function ownDataRows(r,day,kindFilter=null,limit=null){
 const list0=r.entries.filter(x=>(!day||x.day===day)&&(!kindFilter||x.kind===kindFilter)),list=limit==null?list0:list0.slice(0,limit);return list.length?list.map(x=>'<article class="nut-row nut-log '+(x.kind==='meal'?'is-meal':x.kind==='weight'?'is-weight':'is-training')+'"><strong>'+e(rowTitle(x))+'</strong><span>'+e(rowDetails(x))+'</span><div class="nut-actions">'+btn('edit','edit',x.id)+btn('delete','delete',x.id)+'</div></article>').join(''):'<p class="nut-muted">'+e(L('empty'))+'</p>';
}
function coachDataRows(r){return r.entries.length?r.entries.map(x=>'<article class="nut-row"><strong>'+e(rowTitle(x))+'</strong><span>'+e(rowDetails(x))+'</span></article>').join(''):'<p class="nut-muted">'+e(L('empty'))+'</p>';}
function weightChart(r,personal=false){
 const data=personal?r.entries.filter(x=>x.kind==='weight').map(x=>({measured_at:x.day+'T'+x.measurement_time+':00Z',label:date(x.day)+' · '+x.measurement_time,weight_kg:x.weight_kg})):r.weights;
 if(!data.length)return '<p class="nut-muted">'+e(L(personal?'noData':'noWeights'))+'</p>';
 const W=320,H=150,LX=48,RX=12,top=14,bottom=30,rows=[...data].sort((a,b)=>a.measured_at.localeCompare(b.measured_at));
 const values=rows.map(x=>x.weight_kg),lo=Math.min(...values),hi=Math.max(...values),span=Math.max(.2,hi-lo),axisLo=lo-(span-(hi-lo))*.5,axisHi=axisLo+span,start=Date.parse(r.date_from+'T00:00:00Z'),end=Date.parse(r.date_to+'T23:59:59Z');
 const p=rows.map(x=>({x:LX+Math.min(1,Math.max(0,(Date.parse(x.measured_at)-start)/Math.max(1,end-start)))*(W-LX-RX),y:H-bottom-(x.weight_kg-axisLo)/span*(H-top-bottom),item:x}));
 const pointText=p.map(x=>x.x.toFixed(1)+','+x.y.toFixed(1)).join(' ');
 return '<div class="nut-chart" role="img" aria-label="'+e(L(personal?'personalWeightSeries':'weightSeries')+' · '+rows.map(x=>(x.label||date(x.measured_at))+' '+num(x.weight_kg)+' kg').join('; '))+'"><svg viewBox="0 0 '+W+' '+H+'"><line x1="'+LX+'" y1="'+top+'" x2="'+LX+'" y2="'+(H-bottom)+'"/><line x1="'+LX+'" y1="'+(H-bottom)+'" x2="'+(W-RX)+'" y2="'+(H-bottom)+'"/><line class="nut-gridline" x1="'+LX+'" y1="'+top+'" x2="'+(W-RX)+'" y2="'+top+'"/><text x="2" y="'+(top+10)+'">'+e(num(axisHi)+' kg')+'</text><text x="2" y="'+(H-bottom-4)+'">'+e(num(axisLo)+' kg')+'</text>'+(p.length>1?'<polyline points="'+pointText+'"/>':'')+p.map(x=>'<circle cx="'+x.x.toFixed(1)+'" cy="'+x.y.toFixed(1)+'" r="4.3"><title>'+e((x.item.label||date(x.item.measured_at))+' · '+num(x.item.weight_kg)+' kg')+'</title></circle>').join('')+'<text x="'+LX+'" y="'+(H-12)+'">'+e(date(r.date_from))+'</text><text text-anchor="end" x="'+(W-RX)+'" y="'+(H-12)+'">'+e(date(r.date_to))+'</text></svg><p class="nut-muted">'+e(L('noMedicalChart'))+'</p></div>';
}
function weightAttendanceHtml(r){
 const weights=r.weights.slice(-8).reverse().map(x=>'<article class="nut-row"><strong>'+e(date(x.measured_at))+'</strong><span>'+e(num(x.weight_kg)+' kg · '+enumLabel(x.verification))+'</span></article>').join('');
 const attendance=r.attendance.slice(-8).reverse().map(x=>'<article class="nut-row"><strong>'+e(date(x.day)+' · '+(x.activity||'—'))+'</strong><span>'+e(enumLabel(x.attendance)+' · '+num(x.scheduled_minutes)+' min')+'</span></article>').join('');
 const personal=r.entries.filter(x=>x.kind==='weight').slice(-8).reverse().map(x=>'<article class="nut-row"><strong>'+e(date(x.day)+' · '+x.measurement_time)+'</strong><span>'+e(num(x.weight_kg)+' kg · '+L('personalWeight'))+'</span></article>').join('');
 return section(L('personalWeightSeries'),'<p class="nut-muted">'+e(L('weightPrivacy'))+'</p>'+weightChart(r,true)+personal)+(r.scope_kind==='prep'?section(L('weight'),'<p class="nut-muted">'+e(L('actualWeights'))+'</p>'+weightChart(r)+weights):'')+section(L('attendance'),'<p class="nut-muted">'+e(L('scheduled')+' '+L('attendanceContext'))+'</p>'+(attendance||'<p class="nut-muted">'+e(L('noData'))+'</p>'));
}
function summaryHtml(r,includeChart=true){
 const s=nutritionSummary(r),max=Math.max(1,...s.trainingDays.map(([,v])=>v));
 const stats='<div class="nut-stat-grid">'+[['mealCount',s.meals],['trainingCount',s.training],['attendanceCount',s.attendance],['personalWeight',s.personalWeights],...(r.scope_kind==='prep'?[['weightCount',s.weights]]:[])].map(([k,v])=>'<div class="nut-stat"><small>'+e(L(k))+'</small><strong>'+e(num(v))+'</strong></div>').join('')+'</div>';
 const chart=s.trainingDays.length?section(L('recentTraining'),s.trainingDays.slice(-7).map(([day,n])=>'<div class="nut-row"><span>'+e(date(day)+' · '+num(n)+' min')+'</span><div class="nut-bar" role="presentation" aria-hidden="true"><span style="width:'+Math.min(100,n*100/max).toFixed(2)+'%"></span></div></div>').join('')):'';
 return includeChart?stats+chart:stats;
}
function trainingChart(r){const s=nutritionSummary(r),max=Math.max(1,...s.trainingDays.map(([,v])=>v));return s.trainingDays.length?section(L('recentTraining'),s.trainingDays.slice(-7).map(([d,n])=>'<div class="nut-row"><span>'+e(date(d)+' · '+num(n)+' min')+'</span><div class="nut-bar" aria-hidden="true"><span style="width:'+Math.min(100,n*100/max).toFixed(2)+'%"></span></div></div>').join('')):'';}
function goalEditor(row=null){
 const kind=row?.goal_kind||'qualitative',numeric=kind!=='qualitative';
 return section(L(row?'edit':'goalAdd'),'<form class="nut-grid" data-nut-goal-form>'+field('goalTitle','title',row?.title||'',{max:120,full:true})+select('goalType','goal_kind',goalKinds,kind)+select('goalStatus','status',goalStatuses,row?.status||'active')+field('goalStart','starts_on',row?.starts_on||nutritionDay(),{type:'date',max:null})+field('goalEnd','ends_on',row?.ends_on||shiftDay(nutritionDay(),29),{type:'date',max:null})+'<div data-nut-goal-count '+(numeric?'':'hidden')+'>'+field('goalCount','goal_count',row?.goal_count??'',{type:'number',required:numeric,min:1,max:100,step:1})+'</div>'+field('goalNotes','notes',row?.notes||'',{max:250,required:false,full:true})+'<div class="nut-full nut-actions"><button class="btn btn-primary" type="submit">'+e(L('save'))+'</button>'+btn('back','goal-cancel')+'</div></form>');
}
function goalCard(g){
 const hasCount=g.goal_kind!=='qualitative',pct=hasCount?Math.min(100,g.progress/g.goal_count*100):0;
 const progress=hasCount?'<div class="nut-goal-progress"><span>'+e(L('goalProgress'))+'</span><strong>'+e(num(g.progress)+' / '+num(g.goal_count))+'</strong></div><div class="nut-bar" role="presentation" aria-hidden="true"><span style="width:'+pct.toFixed(2)+'%"></span></div><p class="nut-muted">'+e(L('goalExactProgress'))+'</p>':'<p class="nut-muted">'+e(L('goalManual'))+'</p>';
 return '<article class="nut-card nut-goal"><div class="nut-goal-heading"><div><small>'+e(L(g.goal_kind))+'</small><h3>'+e(g.title)+'</h3></div><span class="nut-goal-state is-'+e(g.status)+'">'+e(L(g.status))+'</span></div><p class="nut-muted">'+e(date(g.starts_on)+' – '+date(g.ends_on))+'</p>'+progress+(g.notes?'<p>'+e(g.notes)+'</p>':'')+'<div class="nut-actions">'+btn('edit','goal-edit',g.id)+(g.status==='active'?btn('goalPause','goal-pause',g.id):g.status==='paused'?btn('goalResume','goal-resume',g.id):'')+(g.status!=='completed'?btn('goalComplete','goal-complete',g.id):'')+btn('goalDelete','goal-delete',g.id)+'</div></article>';
}
function createEditor(kind,row=null){
 const meal=kind==='meal',weight=kind==='weight',today=nutritionDay();
 const fields=field('date','day',row?.day||today,{type:'date',max:today})+(meal?select('mealType','meal',meals,row?.meal||'breakfast')+field('food','food',row?.food||'',{full:true})+field('quantity','quantity',row?.quantity??'',{type:'number',min:'.001',step:'.001',max:100000})+select('unit','unit',units,row?.unit||'g')+field('method','method',row?.method||'',{required:false,max:180,full:true}):weight?field('weightKg','weight_kg',row?.weight_kg??'',{type:'number',min:15,max:300,step:'.001'})+field('measurementTime','measurement_time',row?.measurement_time||'',{type:'time',max:null,step:60}):field('activity','activity',row?.activity||'',{max:120})+field('minutes','minutes',row?.minutes??'',{type:'number',min:1,step:1,max:1440})+select('intensity','intensity',intensities,row?.intensity||'unknown'));
 return section(meal?L('addMeal'):weight?L('logWeight'):L('addTraining'),'<form class="nut-grid" data-nut-editor>'+fields+'<div class="nut-full nut-actions"><button type="submit" class="btn btn-primary">'+e(L('save'))+'</button>'+btn('back','cancel-edit')+'</div></form>');
}
const reportSignature=r=>JSON.stringify([r.scope_kind,r.scope_id,r.grant_id||null,r.date_from,r.date_to,r.subject_name,r.label,r.entries,r.weights,r.attendance]);
function pdfOptionsHtml(r,coach=false){
 const choices=nutritionPdfSources(r).map(([k,label])=>'<label class="nut-check"><input type="checkbox" name="pdf-source" value="'+e(k)+'" checked><span>'+e(L(label))+'</span></label>').join('');
 const dates=coach?'<div class="nut-grid">'+field('from','pdf-from',r.date_from,{type:'date',min:r.date_from,max:r.date_to})+field('to','pdf-to',r.date_to,{type:'date',min:r.date_from,max:r.date_to})+'</div>':'';
 return '<details class="nut-pdf-options"><summary>'+e(L('adaptPdf'))+'</summary><p class="nut-muted">'+e(L('adaptPdfHelp'))+'</p>'+dates+'<fieldset><legend>'+e(L('reportFilterSource'))+'</legend><div class="nut-pdf-source-grid">'+choices+'</div></fieldset><fieldset><legend>'+e(L('pdfLayout'))+'</legend><div class="nut-pdf-source-grid"><label class="nut-check"><input type="checkbox" name="pdf-calendar" checked><span>'+e(L('calendarSummary'))+'</span></label><label class="nut-check"><input type="checkbox" name="pdf-charts" checked><span>'+e(L('evolutionTab'))+'</span></label></div></fieldset></details>';
}
function readPdfOptions(host,r){
 const panel=host.querySelector('.nut-pdf-options');if(!panel)return null;
 const options={sources:[...panel.querySelectorAll('input[name=pdf-source]:checked')].map(x=>x.value),calendar:panel.querySelector('[name=pdf-calendar]').checked,charts:panel.querySelector('[name=pdf-charts]').checked,from:panel.querySelector('[name=pdf-from]')?.value??r.date_from,to:panel.querySelector('[name=pdf-to]')?.value??r.date_to};
 selectNutritionPdf(r,options);return options;
}
async function previewReport(record,valid,refresh,mode='detail',onInvalid=()=>{},options=null){
 check(valid);const modal=openDetail({title:L(mode==='summary'?'reportSummary':'reportDetail'),subtitle:L(record.grant_id?'coachPrivate':'private'),width:'820px',closeMode:'back',body:'<div class="kx-nutrition"><div role="status" data-nut-pdf-status>'+e(L('loading'))+'</div><div class="nut-actions">'+btn('downloadPdf','download')+btn('printPdf','print')+'</div><div data-nut-pdf></div></div>'});
 const live=()=>valid()&&(modal.wrap.isConnected||modal.wrap.hasAttribute('data-kx-modal-suspended'));bind(live,modal);
 const status=modal.wrap.querySelector('[data-nut-pdf-status]'),host=modal.wrap.querySelector('[data-nut-pdf]');let dispose,blob,busy=false,popup,invalid=false;
 const controls=Array.from(modal.wrap.querySelectorAll('[data-nut-action]'));controls.forEach(b=>b.disabled=true);
 const close=()=>{dispose?.();try{popup?.close()}catch{}popup=null;};modal.wrap.addEventListener('kx:modal-before-close',close,{once:true});
 // Only compare allowed normalized fields. An already authorized PDF can be
 // downloaded/printed only if new scoped readback is still identical.
 const expected=reportSignature(record);
 const labels=new Map([['Descargar PDF','downloadPdf'],['Anterior','pdfPrevious'],['Siguiente','pdfNext'],['Cargando vista PDF…','pdfLoading'],['No se puede mostrar la vista previa.','pdfError']]);
 try{blob=await nutritionReportPdf(record,undefined,mode,options);check(live);status.textContent=L('copyWarning');dispose=mountPrivatePdfViewer(host,blob,{filename:'KOMBAX-nutrition-report.pdf',valid:live,downloadEnabled:false,L:key=>L(labels.get(key)||'pdfError')});controls.forEach(b=>b.disabled=false);}
 catch{if(live())status.textContent=L('error');return;}
 modal.wrap.addEventListener('click',async ev=>{
  const button=ev.target.closest('[data-nut-action]');if(!button||!controls.includes(button)||busy||invalid||!live())return;const action=button.dataset.nutAction;busy=true;controls.forEach(b=>b.disabled=true);
  try{
   if(action==='print'){popup=window.open('','_blank');if(!popup)throw Error('NUTRITION_POPUP');}
   const latest=await refresh();check(live);if(reportSignature(latest)!==expected)throw Error('NUTRITION_STALE');
   if(action==='print'){await printPrivateA4Report(popup,blob,{title:L(mode==='summary'?'reportSummary':'reportDetail'),valid:live});popup=null;}
   else if(action==='download'){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='KOMBAX-nutrition-'+mode+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1500);}
   if(live())status.textContent=L('copyWarning');
  }catch(err){try{popup?.close()}catch{}popup=null;if(live()){status.textContent=L(err?.message==='KX_PRINT_PAGE_LIMIT'?'pdfPrintLimit':'pdfChanged');if(err?.message!=='KX_PRINT_PAGE_LIMIT'){invalid=true;dispose?.();onInvalid();}}}
  finally{busy=false;if(live()&&!invalid)controls.forEach(b=>b.disabled=false);}
 });
}

export async function openNutritionDiary({kind,id,coachClub=null,isCurrent=null,onBack=null,personalScope=null,initialTab=null}={}){
 if(!validNutritionScope(kind,id))return;
 const initial=scopeCurrent(isCurrent),allowed=()=>initial();if(!allowed())return;
 // Explicit owner context is always checked by the server, including account age,
 // active linkage and the canonical preparation/registration.
 let context;try{context=await rpc('context',baseArgs(kind,id),allowed);}catch{
  if(!allowed())return;
  if(kind==='prep'&&(state.session?.rol==='monitor'||(!state.session?.club_id&&state.session?.scope==='kombax'))){await openNutritionCoachReports({clubId:coachClub??state.session?.club_id??null,kind,id,isCurrent});return;}
  return unavailableOwner(initial);
 }
 if(context?.scope_id!==id||context.scope_kind!==kind)return unavailableOwner(initial);
 const modal=openDetail({title:L('title'),width:'860px',closeMode:'back',body:'<div class="kx-nutrition"><p data-nut-status role="status"></p><div data-nut-holder></div></div>'});
 const live=()=>allowed()&&(modal.wrap.isConnected||modal.wrap.hasAttribute('data-kx-modal-suspended'));bind(live,modal);
 const root=modal.wrap,holder=root.querySelector('[data-nut-holder]'),status=root.querySelector('[data-nut-status]');
 let from=nutritionFromDays(29),to=nutritionDay(),day=nutritionDay(),tab=initialTab==='weightTab'?'weightTab':'diaryTab',visibleWeights=20,report=null,editor=null,request=null,shareRequest=null,goalDraft=null,goalRequest=null,busy=false;
 const args=()=>baseArgs(kind,id);
 async function reloadContext(){context=await rpc('context',args(),live);if(context.scope_id!==id||context.scope_kind!==kind)throw Error('NUTRITION_CONTEXT');context.goals=normalizeNutritionGoals(context.goals);}
 async function fetchReport(){const r=await rpc('report',{...args(),p_from:from,p_to:to},live);return normalizeNutritionReport(r,{kind,id,from,to});}
 function datesForm(){return '<div class="nut-actions nut-quick-period">'+btn('quick30','period30')+btn('quick60','period60')+'</div><form class="nut-grid" data-nut-period>'+field('from','from',from,{type:'date',max:nutritionDay()})+field('to','to',to,{type:'date',max:nutritionDay()})+'<div class="nut-full nut-actions"><button type="submit" class="btn btn-ghost">'+e(L('refresh'))+'</button></div></form>';}
 function shareHtml(){
  const candidates=Array.isArray(context.candidates)?context.candidates:[],grants=Array.isArray(context.grants)?context.grants:[];
  let body='<p class="nut-muted">'+e(L('copyWarning'))+'</p>';
  if(candidates.length)body+='<form class="nut-grid" data-nut-share><label class="nut-full">'+e(L('coach'))+'<select required name="coach"><option value="">—</option>'+candidates.filter(x=>validNutritionId(x.id)).map(x=>'<option value="'+e(x.id)+'">'+e(x.name)+'</option>').join('')+'</select></label><p class="nut-full nut-muted">'+e(L('sharingPeriod')+' · '+date(from)+' – '+date(to))+'</p><label class="nut-check nut-full"><input type="checkbox" required name="confirmed"><span>'+e(L('shareConfirm')+' '+L('weightSharing'))+'</span></label><div class="nut-full"><button type="submit" class="btn btn-primary">'+e(L('share'))+'</button></div></form>';
  else body+='<p class="nut-muted">'+e(L('noCoaches'))+'</p>';
  body+=grants.length?grants.map(g=>'<article class="nut-row"><strong>'+e(g.name)+'</strong><span>'+e(date(g.date_from)+' – '+date(g.date_to)+' · '+(g.active?L('expires')+' '+date(g.expires_at):L('revoked')))+'</span>'+(g.active?'<div class="nut-actions">'+btn('revoke','revoke',g.id)+'</div>':'')+'</article>').join(''):'<p class="nut-muted">'+e(L('noShares'))+'</p>';
  return section(L('share'),body);
 }
 function render(){
  check(live);
  const hero='<div class="nut-hero"><span class="nut-badge">'+e(L('private'))+'</span><h2>'+e(context.label)+'</h2><p>'+e(L(kind==='prep'?'activePreparation':'personalScope'))+'</p><div class="nut-period-tag">'+e(date(from)+' – '+date(to))+'</div></div>';
  const scope='<p class="nut-muted">'+e(L('scopeLabel')+' · '+context.label)+'</p>';
  if(!context.consented){holder.innerHTML=hero+section(L('private'),scope+'<p>'+e(L('notice')+' '+L('weightPrivacy')+' '+L('goalPrivate'))+'</p><label class="nut-check"><input type="checkbox" data-nut-consent><span>'+e(L('consent'))+'</span></label><div class="nut-actions">'+btn('save','consent','',true)+'</div>');return;}
  const options=Array.isArray(context.preparations)?context.preparations.filter(x=>validNutritionId(x.id)):[];
  const linked=options.length?section(L('preparation'),'<p class="nut-muted">'+e(L('weightLinkedPrep'))+'</p>'+options.map(x=>'<div class="nut-row"><strong>'+e(x.label)+'</strong><div class="nut-actions">'+btn('preparation','prep',x.id)+'</div></div>').join('')):'';
  const validParent=kind==='prep'&&personalScope&&['member','competitor'].includes(personalScope.kind)&&validNutritionId(personalScope.id);
  const goGeneral=validParent?section(L('weightGeneral'),'<p class="nut-muted">'+e(L('weightIndependent'))+'</p>'+btn('weightOpenGeneral','personal-weight','',true)):'';
  const days=[];for(let n=-3;n<=3;n++){const d=shiftDay(day||to,n);if(d>=from&&d<=to)days.push(d);}
  const dayStrip='<div class="nut-day-nav"><button type="button" class="btn btn-ghost btn-sm" aria-label="'+e(L('previousDay'))+'" data-nut-action="day-prev">‹</button><div class="nut-day-strip">'+days.map(d=>'<button type="button" aria-pressed="'+(d===day)+'" class="nut-day-chip '+(d===day?'is-selected':'')+'" data-nut-action="day" data-id="'+e(d)+'"><span>'+e(d.slice(8))+'</span><small>'+e(d===nutritionDay()?L('today'):d.slice(8)+'/'+d.slice(5,7))+'</small></button>').join('')+'</div><button type="button" class="btn btn-ghost btn-sm" aria-label="'+e(L('nextDay'))+'" data-nut-action="day-next">›</button></div><div class="nut-day-select"><label>'+e(L('selectedDay')+' · '+date(day||to))+'<input type="date" data-nut-day value="'+e(day||to)+'" min="'+e(from)+'" max="'+e(to)+'"></label>'+btn('wholePeriod','all-days')+'</div>';
  const diary=section(L('dailyRecords'),dayStrip+'<div class="nut-actions nut-create-actions">'+btn('addMeal','add-meal','',true)+btn('addTraining','add-training')+btn('logWeight','add-weight')+'</div><div data-nut-editor-place></div><div class="nut-log-caption">'+e(day?date(day):L('wholePeriod'))+'</div>'+(report?ownDataRows(report,day):''))+linked;
  const charts=report?trainingChart(report)+weightAttendanceHtml(report):'';
  const navigation='<nav class="nut-tabs">'+['diaryTab','weightTab','evolutionTab','goalsTab','reportTab'].map(k=>'<button type="button" class="nut-tab" data-nut-action="tab" data-id="'+e(k)+'" aria-pressed="'+(k===tab)+'">'+e(L(k))+'</button>').join('')+'</nav>';
  const weightRows=report?[...report.entries.filter(x=>x.kind==='weight')].sort((a,b)=>(b.day+'T'+b.measurement_time).localeCompare(a.day+'T'+a.measurement_time)||b.id.localeCompare(a.id)):[],latest=weightRows[0];
  const weightPanel=section(kind==='prep'?L('personalWeightSeries'):L('weightGeneral'),'<p class="nut-muted">'+e(kind==='prep'?L('weightPrivacy'):L('weightIndependent')+' '+L('weightPrivacy'))+'</p><div class="nut-weight-overview"><div><small>'+e(L('weightPeriodLatest'))+'</small><strong>'+e(latest?num(latest.weight_kg)+' kg':'—')+'</strong><span>'+e(latest?date(latest.day)+' · '+latest.measurement_time:L('noData'))+'</span></div><div><small>'+e(L('weightRecordCount'))+'</small><strong>'+weightRows.length+'</strong><span>'+e(date(from)+' – '+date(to))+'</span></div></div><div class="nut-actions">'+btn('logWeight','add-weight','',true)+btn('reportTab','tab','reportTab')+'</div><div data-nut-editor-place></div>')+section(L('period'),datesForm())+(report?section(L('personalWeightSeries'),weightChart(report,true)):'')+section(L('weightHistory'),ownDataRows({entries:weightRows},null,'weight',visibleWeights)+(weightRows.length>visibleWeights?'<div class="nut-actions">'+btn('weightMore','weight-more')+'</div>':''))+(kind==='prep'&&report?section(L('weight'),'<p class="nut-muted">'+e(L('actualWeights'))+'</p>'+weightChart(report)): '')+goGeneral+linked;
  const main=tab==='weightTab'?'<div class="nut-weight-panel">'+weightPanel+'</div>':tab==='diaryTab'?'<div class="nut-layout"><div>'+diary+'</div><div class="nut-desktop-overview">'+charts+'</div></div>':tab==='evolutionTab'?'<div class="nut-layout nut-evolution"><div>'+(report?trainingChart(report):'')+'</div><div>'+(report?weightAttendanceHtml(report):'')+'</div></div>':tab==='goalsTab'?section(L('goalsTab'),'<p class="nut-muted">'+e(L('goalPrivate'))+'</p><div class="nut-actions">'+btn('goalAdd','goal-add','',true)+'</div><div data-nut-goal-editor></div>')+(context.goals?.length?context.goals.map(goalCard).join(''):'<p class="nut-muted">'+e(L('goalNone'))+'</p>'):
    section(L('periodOptions'),datesForm()+(report?pdfOptionsHtml(report):'')+'<div class="nut-actions">'+btn('reportSummary','pdf-summary','',true)+btn('reportDetail','pdf-detail')+'</div>')+'<div data-nut-report-explorer></div>'+(report?weightAttendanceHtml(report):'')+shareHtml()+
    '<details class="nut-card"><summary>'+e(L('private'))+'</summary><p class="nut-muted">'+e(L('notice')+' '+L('weightPrivacy')+' '+L('goalPrivate'))+'</p><div class="nut-actions">'+btn('eraseScope','erase')+btn('withdraw','withdraw')+'</div></details>';
  holder.innerHTML=hero+(report?summaryHtml(report,false):'')+navigation+main;
  const explorer=holder.querySelector('[data-nut-report-explorer]');if(explorer&&report)mountNutritionReportExplorer(explorer,report,{valid:live});
 }
 async function refresh(){report=await fetchReport();await reloadContext();if(day&&(day<from||day>to))day=to;if(live())render();}
 async function saveRow(form){
  if(!editor)return;const value=nutritionEntry({kind:editor.kind,...Object.fromEntries(new FormData(form))}),payload={...value,id:editor.id,revision:editor.row?.revision||0};
  const key=JSON.stringify(payload);if(!request||request.key!==key)request={key,id:crypto.randomUUID()};
  const out=await rpc('mutate',{...args(),p_operation:'save',p_data:payload,p_request:request.id},live);
  if(out?.id!==editor.id||out?.revision!==(payload.revision+1))throw Error('NUTRITION_READBACK');
  if(value.day<from||value.day>to){from=nutritionFromDays(29,new Date(value.day+'T12:00:00Z'));to=value.day;}
  const fresh=await fetchReport(),found=fresh.entries.find(r=>r.id===payload.id&&r.revision===out.revision);
  if(!found||JSON.stringify(nutritionEntry(found))!==JSON.stringify(value))throw Error('NUTRITION_READBACK');
  report=fresh;day=value.day;editor=null;request=null;await reloadContext();render();statusText(status,L('saved'));
 }
 function beginEdit(k,row=null){editor={kind:k,id:row?.id||crypto.randomUUID(),row};request=null;holder.querySelector('[data-nut-editor-place]').innerHTML=createEditor(k,row||{day:day||to});holder.querySelector('[data-nut-editor-place]').scrollIntoView?.({block:'nearest'});}
 async function share(form){
  const fd=new FormData(form),coach=fd.get('coach');if(!fd.get('confirmed')||!validNutritionId(coach)||!context.candidates.some(x=>x.id===coach))throw Error('NUTRITION_CONFIRM');
  const data={coach_id:coach,date_from:from,date_to:to,confirmed:true},key=JSON.stringify(data);if(!shareRequest||shareRequest.key!==key)shareRequest={key,id:crypto.randomUUID()};
  const out=await rpc('mutate',{...args(),p_operation:'share',p_data:data,p_request:shareRequest.id},live);if(out?.id!==shareRequest.id||out.coach_id!==coach||out.date_from!==from||out.date_to!==to)throw Error('NUTRITION_READBACK');
  await reloadContext();if(!context.grants.some(g=>g.id===out.id&&g.active===true))throw Error('NUTRITION_READBACK');shareRequest=null;render();statusText(status,L('granted'));
 }
 function beginGoal(row=null){goalDraft={id:row?.id||crypto.randomUUID(),row};goalRequest=null;holder.querySelector('[data-nut-goal-editor]').innerHTML=goalEditor(row);}
 async function saveGoal(value,rid,revision){
  const payload={...nutritionGoal(value),id:rid,revision},key=JSON.stringify(payload);if(!goalRequest||goalRequest.key!==key)goalRequest={key,id:crypto.randomUUID()};
  const out=await rpc('mutate',{...args(),p_operation:'goal_save',p_data:payload,p_request:goalRequest.id},live);if(out?.id!==rid||out.revision!==revision+1)throw Error('NUTRITION_READBACK');
  await reloadContext();const g=context.goals.find(x=>x.id===rid&&x.revision===out.revision);if(!g||JSON.stringify(nutritionGoal(g,true))!==JSON.stringify(nutritionGoal(value)))throw Error('NUTRITION_READBACK');
  goalDraft=null;goalRequest=null;render();statusText(status,L('saved'));
 }
 holder.addEventListener('change',ev=>{if(ev.target.name==='goal_kind'&&ev.target.closest('[data-nut-goal-form]')){const box=holder.querySelector('[data-nut-goal-count]'),input=box.querySelector('input'),numeric=ev.target.value!=='qualitative';box.hidden=!numeric;input.required=numeric;}if(ev.target.matches('[data-nut-day]')&&live()&&ev.target.value>=from&&ev.target.value<=to&&validNutritionRange(ev.target.value,ev.target.value)){day=ev.target.value;render();}});
 holder.addEventListener('submit',async ev=>{
  const f=ev.target;if(!f.matches('form[data-nut-period],form[data-nut-editor],form[data-nut-share],form[data-nut-goal-form]'))return;ev.preventDefault();if(!live()||busy||!f.reportValidity())return;
  busy=true;const b=f.querySelector('button[type=submit]');if(b)b.disabled=true;statusText(status,L('loading'));
  try{
   if(f.matches('[data-nut-period]')){const fd=new FormData(f),a=fd.get('from'),b=fd.get('to');if(!validNutritionRange(a,b)){statusText(status,L('rangeError'));return;}from=a;to=b;editor=null;request=null;await refresh();statusText(status,'');}
   else if(f.matches('[data-nut-editor]'))await saveRow(f);
   else if(f.matches('[data-nut-goal-form]')&&goalDraft)await saveGoal(Object.fromEntries(new FormData(f)),goalDraft.id,goalDraft.row?.revision||0);else await share(f);
  }catch{if(live())statusText(status,L('error'));}finally{busy=false;if(live()&&b)b.disabled=false;}
 });
 holder.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-nut-action]');if(!b||!live()||busy)return;const action=b.dataset.nutAction,rid=b.dataset.id;
  busy=true;b.disabled=true;
  try{
   if(action==='consent'){
    if(!holder.querySelector('[data-nut-consent]')?.checked)return;const ok=await rpc('consent',{...args(),p_version:NUTRITION_VERSION,p_confirm:true},live);if(ok!==true)throw Error('NUTRITION_READBACK');await refresh();statusText(status,'');return;
   }
   if(!context.consented)return;
   if(action==='tab'&&['diaryTab','weightTab','evolutionTab','goalsTab','reportTab'].includes(rid)){tab=rid;visibleWeights=20;editor=null;request=null;goalDraft=null;goalRequest=null;render();return;}
   if(action==='goal-add'){beginGoal();return;}
   if(action==='goal-cancel'){goalDraft=null;goalRequest=null;holder.querySelector('[data-nut-goal-editor]').replaceChildren();return;}
   if(action==='goal-edit'){const g=context.goals.find(x=>x.id===rid);if(g)beginGoal(g);return;}
   if(['goal-pause','goal-resume','goal-complete'].includes(action)){const g=context.goals.find(x=>x.id===rid);if(g)await saveGoal({...g,status:action==='goal-pause'?'paused':action==='goal-resume'?'active':'completed'},rid,g.revision);return;}
   if(action==='goal-delete'&&window.confirm(L('goalDeleteConfirm'))){const g=context.goals.find(x=>x.id===rid);if(!g)return;const out=await rpc('mutate',{...args(),p_operation:'goal_delete',p_data:{id:rid,revision:g.revision,confirmed:true},p_request:crypto.randomUUID()},live);if(out?.id!==rid||out.deleted!==true)throw Error('NUTRITION_READBACK');await reloadContext();if(context.goals.some(x=>x.id===rid))throw Error('NUTRITION_READBACK');render();statusText(status,L('saved'));return;}
   if(action==='weight-more'&&tab==='weightTab'){visibleWeights+=20;render();return;}
   if(action==='period30'||action==='period60'){visibleWeights=20;from=nutritionFromDays(action==='period30'?29:59);to=nutritionDay();day=to;await refresh();return;}
   if(action==='day'||action==='day-prev'||action==='day-next'||action==='all-days'){const d=action==='all-days'?null:action==='day'?rid:shiftDay(day||to,action==='day-prev'?-1:1);if(d===null||(d>=from&&d<=to&&validNutritionRange(d,d))){day=d;render();}return;}
   if(action==='add-meal'||action==='add-training'||action==='add-weight'){beginEdit(action==='add-meal'?'meal':action==='add-weight'?'weight':'training');return;}
   if(action==='edit'){const row=report?.entries.find(x=>x.id===rid);if(row)beginEdit(row.kind,row);return;}
   if(action==='cancel-edit'){editor=null;request=null;holder.querySelector('[data-nut-editor-place]').replaceChildren();return;}
   if(action==='delete'&&window.confirm(L('deleteConfirm'))){const row=report.entries.find(x=>x.id===rid);if(!row)return;const out=await rpc('mutate',{...args(),p_operation:'delete',p_data:{id:rid,revision:row.revision,confirmed:true},p_request:crypto.randomUUID()},live);if(out?.id!==rid||out.deleted!==true)throw Error('NUTRITION_READBACK');await refresh();if(report.entries.some(x=>x.id===rid))throw Error('NUTRITION_READBACK');statusText(status,L('saved'));return;}
   if(action==='revoke'){const g=context.grants.find(x=>x.id===rid&&x.active);if(!g||!window.confirm(L('revoke')+' · '+g.name+'?'))return;const out=await rpc('mutate',{...args(),p_operation:'revoke',p_data:{id:rid,confirmed:true},p_request:crypto.randomUUID()},live);if(out?.revoked!==true||out.id!==rid)throw Error('NUTRITION_READBACK');await reloadContext();if(context.grants.some(x=>x.id===rid&&x.active))throw Error('NUTRITION_READBACK');render();statusText(status,L('revoked'));return;}
   if(action==='pdf-summary'||action==='pdf-detail'){const refreshed=await fetchReport();let options;try{options=readPdfOptions(holder,refreshed);}catch{statusText(status,L('adaptPdfInvalid'));return;}statusText(status,'');await previewReport(refreshed,live,fetchReport,action==='pdf-summary'?'summary':'detail',undefined,options);return;}
   if(action==='prep'&&context.preparations?.some(p=>p.id===rid)){await openNutritionDiary({kind:'prep',id:rid,coachClub,isCurrent:()=>live(),personalScope:{kind,id},initialTab:tab==='weightTab'?'weightTab':null,onBack:async()=>{if(!live())return;tab='weightTab';try{await refresh();}catch{if(live())statusText(status,L('error'));}}});return;}
   if(action==='personal-weight'&&kind==='prep'&&personalScope&&['member','competitor'].includes(personalScope.kind)&&validNutritionId(personalScope.id)){if(typeof onBack==='function'){modal.back();await onBack();}else await openNutritionDiary({kind:personalScope.kind,id:personalScope.id,isCurrent:()=>live(),initialTab:'weightTab'});return;}
   if(action==='erase'&&window.confirm(L('eraseConfirm'))){if(await rpc('erase',{...args(),p_confirm:true},live)!==true)throw Error('NUTRITION_READBACK');await refresh();statusText(status,L('erased'));return;}
   if(action==='withdraw'&&window.confirm(L('withdrawConfirm'))){if(await rpc('withdraw',{p_confirm:true},live)!==true)throw Error('NUTRITION_READBACK');report=null;editor=null;request=null;await reloadContext();if(context.consented)throw Error('NUTRITION_READBACK');render();statusText(status,L('erased'));}
  }catch{if(live())statusText(status,L('error'));}finally{busy=false;if(live())b.disabled=false;}
 });
 try{if(context.consented)await refresh();else render();}catch{if(live())statusText(status,L('error'));}
}
function unavailableOwner(initial){
 if(!initial())return;
 const modal=openDetail({title:L('title'),body:'<div class="kx-nutrition"><p>'+e(L('adult'))+'</p><p role="status" data-nut-status></p><div class="nut-actions">'+btn('withdraw','withdraw')+'</div></div>',closeMode:'back'});
 const live=()=>initial()&&modal.wrap.isConnected;bind(live,modal);
 modal.wrap.querySelector('[data-nut-action=withdraw]').onclick=async()=>{if(!live()||!window.confirm(L('withdrawConfirm')))return;try{if(await rpc('withdraw',{p_confirm:true},live)!==true)throw Error('NUTRITION_READBACK');modal.wrap.querySelector('[data-nut-status]').textContent=L('erased');}catch{if(live())modal.wrap.querySelector('[data-nut-status]').textContent=L('error');}};
}
export async function openNutritionCoachReports({clubId=null,kind,id,isCurrent=null}={}){
 if(!['member','prep'].includes(kind)||!validNutritionScope(kind,id)||(clubId!==null&&!validNutritionId(clubId)))return;
 // Selected club context must match. A professional preparation position may
 // only use the null-club grant; never silently hop to another club.
 if((state.session?.club_id||null)!==clubId)return;
 const initial=scopeCurrent(isCurrent);if(!initial())return;
 const modal=openDetail({title:L('report'),subtitle:L('coachPrivate'),width:'860px',closeMode:'back',body:'<div class="kx-nutrition"><p data-nut-status role="status">'+e(L('loading'))+'</p><div data-nut-grants></div><div data-nut-report></div></div>'});
 const live=()=>initial()&&(modal.wrap.isConnected||modal.wrap.hasAttribute('data-kx-modal-suspended'));bind(live,modal);
 const root=modal.wrap,status=root.querySelector('[data-nut-status]'),grantsHolder=root.querySelector('[data-nut-grants]'),reportHolder=root.querySelector('[data-nut-report]'),args={p_club:clubId,p_kind:kind,p_id:id};
 let selected=null,grants=[],disposeExplorer=null;
 const clearReport=()=>{disposeExplorer?.();disposeExplorer=null;reportHolder.replaceChildren();selected=null;statusText(status,L('noGrant'));};
 const getGrantReport=async row=>normalizeNutritionReport(await rpc('coach_report',{...args,p_grant:row.id},live),{kind:row.scope_kind,id:row.scope_id,from:row.date_from,to:row.date_to,grant:row.id});
 try{const raw=await rpc('coach_grants',args,live);grants=Array.isArray(raw)?raw.filter(g=>validNutritionId(g.id)&&validNutritionScope(g.scope_kind,g.scope_id)&&validNutritionRange(g.date_from,g.date_to)):[];statusText(status,grants.length?'':L('noGrant'));
 grantsHolder.innerHTML=grants.map(g=>section(g.subject_name+' · '+g.label,'<p class="nut-muted">'+e(L('sharingPeriod')+' · '+date(g.date_from)+' – '+date(g.date_to)+' · '+L('expires')+' '+date(g.expires_at))+'</p><div class="nut-actions">'+btn('report','read',g.id,true)+'</div>')).join('');}
 catch{if(live())statusText(status,L('noGrant'));return;}
 root.addEventListener('click',async e0=>{const b=e0.target.closest('[data-nut-action]');if(!b||!live())return;b.disabled=true;try{
  if(b.dataset.nutAction==='read'){const row=grants.find(g=>g.id===b.dataset.id);if(!row)return;const r=await getGrantReport(row);selected=row;disposeExplorer?.();reportHolder.innerHTML=section(L('report'),'<p class="nut-muted">'+e(L('notice'))+'</p><p class="nut-warning">'+e(L('copyWarning'))+'</p>'+pdfOptionsHtml(r,true)+'<div class="nut-actions">'+btn('reportSummary','pdf-summary',row.id,true)+btn('reportDetail','pdf-detail',row.id)+'</div>')+summaryHtml(r,false)+'<div data-nut-report-explorer></div>'+weightAttendanceHtml(r);const expected=reportSignature(r);disposeExplorer=mountNutritionReportExplorer(reportHolder.querySelector('[data-nut-report-explorer]'),r,{valid:()=>live()&&selected?.id===row.id,authorize:async()=>reportSignature(await getGrantReport(row))===expected,onInvalid:clearReport});}
  if(['pdf-summary','pdf-detail'].includes(b.dataset.nutAction)&&selected?.id===b.dataset.id){const row=selected,r=await getGrantReport(row);let options;try{options=readPdfOptions(reportHolder,r);}catch{statusText(status,L('adaptPdfInvalid'));return;}statusText(status,'');await previewReport(r,live,()=>getGrantReport(row),b.dataset.nutAction==='pdf-summary'?'summary':'detail',clearReport,options);}
 }catch{if(live())clearReport();}finally{if(live())b.disabled=false;}});
}
