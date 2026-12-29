import {nutritionCopy as C} from '../i18n/nutrition-copy-20236.js';
import {nutritionDate,nutritionNumber,nutritionReportRecords} from '../core/nutrition-model-20236.js';
import {nutritionReportDays} from '../core/nutrition-pdf-20236.js';
import {esc} from '../core/utils.js';
const e=esc,L=C,D=nutritionDate,N=nutritionNumber;
const sources=[['meal','meal','meals'],['training','selfTraining','training'],['personal','personalWeight','personal'],['official','weight','official'],['attendance','attendance','attendance']];
const reportSource=(id,r)=>sources.find(([k])=>k===id)&&!(id==='official'&&r.scope_kind!=='prep');
const PAGE=25;
export function mountNutritionReportExplorer(host,report,{valid=()=>true,authorize=null,onInvalid=()=>{}}={}){
 if(!host||!valid())return ()=>{};
 const days=nutritionReportDays(report),records=nutritionReportRecords(report),choices=sources.filter(([id])=>reportSource(id,report));
 let selected=null,source='all',page=0,disposed=false,busy=false;
 const live=()=>!disposed&&host.isConnected&&valid();
 const list=()=>records.filter(x=>(!selected||x.day===selected)&&(source==='all'||x.sourceKind===source));
 const dots=d=>choices.filter(([k,,field])=>(source==='all'||source===k)&&d[field]>0).map(([k])=>'<i class="nut-source-dot is-'+k+'" aria-hidden="true"></i>').join('');
 const details=d=>choices.filter(([, ,field])=>d[field]>0).map(([,label,field])=>L(label)+': '+N(d[field])).join(' · ');
 function calendar(){return '<div class="nut-report-calendar">'+days.map(d=>'<button type="button" class="nut-report-day '+(selected===d.day?'is-selected':'')+'" data-nut-report-day="'+e(d.day)+'" aria-pressed="'+(selected===d.day)+'" aria-label="'+e(L('selectReportDay')+' '+D(d.day)+' · '+(details(d)||L('noData')))+'"><span>'+e(d.day.slice(8)+'/'+d.day.slice(5,7))+'</span><span class="nut-source-dots">'+dots(d)+'</span></button>').join('')+'</div>';}
 function chart(){
  const W=320,H=150,left=43,right=8,top=10,bottom=28,base=H-bottom,max=Math.max(1,...days.map(d=>d.minutes)),step=(W-left-right)/days.length,bars=days.map((d,i)=>{const x=left+i*step,hi=(base-top)*d.minutes/max;return (d.day===selected?'<rect class="nut-chart-highlight" x="'+x.toFixed(2)+'" y="'+top+'" width="'+step.toFixed(2)+'" height="'+(base-top)+'"/>':'')+(d.minutes>0?'<rect class="nut-report-bar" x="'+(x+step*.18).toFixed(2)+'" y="'+(base-hi).toFixed(2)+'" width="'+(step*.64).toFixed(2)+'" height="'+hi.toFixed(2)+'"><title>'+e(D(d.day)+' · '+N(d.minutes)+' min')+'</title></rect>':'');}).join('');
  return '<div class="nut-report-chart" role="img" aria-label="'+e(L('chart')+' · '+days.filter(d=>d.minutes>0).map(d=>D(d.day)+' '+N(d.minutes)+' min').join('; '))+'"><svg viewBox="0 0 '+W+' '+H+'"><line x1="'+left+'" y1="'+base+'" x2="'+(W-right)+'" y2="'+base+'"/><line x1="'+left+'" y1="'+top+'" x2="'+(W-right)+'" y2="'+top+'"/><text x="0" y="'+(top+9)+'">'+e(N(max)+' min')+'</text><text x="0" y="'+base+'">0</text>'+bars+'<text x="'+left+'" y="'+(H-9)+'">'+e(D(report.date_from))+'</text><text x="'+(W-right)+'" y="'+(H-9)+'" text-anchor="end">'+e(D(report.date_to))+'</text></svg><p class="nut-muted">'+e(L('trainingChartHelp'))+'</p></div>';
 }
 function table(){
  const rows=list(),last=Math.max(0,Math.ceil(rows.length/PAGE)-1);page=Math.min(page,last);const shown=rows.slice(page*PAGE,page*PAGE+PAGE);
  const headers=['date','source','activity','details'];
  return '<div class="nut-record-count" aria-live="polite">'+e(L('recordPage')+' · '+N(shown.length?1+page*PAGE:0)+'–'+N(page*PAGE+shown.length)+' / '+N(rows.length))+'</div>'+(shown.length?'<table class="nut-report-table"><thead><tr>'+headers.map(k=>'<th scope="col">'+e(L(k))+'</th>').join('')+'</tr></thead><tbody>'+shown.map(x=>'<tr>'+[D(x.day),x.source,x.name,x.detail].map((v,i)=>'<td data-label="'+e(L(headers[i]))+'">'+(i===1?'<i class="nut-source-dot is-'+e(x.sourceKind)+'" aria-hidden="true"></i> ':'')+e(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p class="nut-muted">'+e(L('reportNoRecords'))+'</p>')+(last>0?'<div class="nut-actions"><button type="button" class="btn btn-ghost" data-nut-report-page="-1" '+(page===0?'disabled':'')+'>'+e(L('pdfPrevious'))+'</button><button type="button" class="btn btn-ghost" data-nut-report-page="1" '+(page===last?'disabled':'')+'>'+e(L('pdfNext'))+'</button></div>':'');
 }
 function render(){
  if(!live())return;
  host.innerHTML='<section class="nut-card nut-report-explorer"><div class="nut-report-top"><div><h3>'+e(L('exploreReport'))+'</h3><p class="nut-muted">'+e(D(report.date_from)+' – '+D(report.date_to))+'</p></div><button type="button" class="btn btn-ghost btn-sm" data-nut-report-reset>'+e(L('allReportDates'))+'</button></div><p class="nut-muted">'+e(L('reportExplorerScope'))+'</p><div class="nut-report-legend" aria-label="'+e(L('reportFilterSource'))+'"><button type="button" class="nut-source-filter" data-nut-report-source="all" aria-pressed="'+(source==='all')+'">'+e(L('allSources'))+'</button>'+choices.map(([k,label])=>'<button type="button" class="nut-source-filter" data-nut-report-source="'+k+'" aria-pressed="'+(source===k)+'"><i class="nut-source-dot is-'+k+'" aria-hidden="true"></i>'+e(L(label))+'</button>').join('')+'</div><h4>'+e(L('calendarSummary'))+'</h4>'+calendar()+'<div class="nut-report-selection" aria-live="polite">'+e(selected?L('reportSelectedDay')+' · '+D(selected):L('allReportDates'))+'</div><h4>'+e(L('chart'))+'</h4>'+chart()+'<h4>'+e(L('recordRows'))+'</h4>'+table()+'</section>';
 }
 const click=async ev=>{
  if(!live()||busy)return;const b=ev.target.closest('button');if(!b||!host.contains(b))return;let selector;
  if(b.hasAttribute('data-nut-report-day')){const d=b.dataset.nutReportDay;if(!days.some(x=>x.day===d))return;selected=selected===d?null:d;page=0;selector='[data-nut-report-day="'+d+'"]';}
  else if(b.hasAttribute('data-nut-report-source')){const k=b.dataset.nutReportSource;if(k!=='all'&&!reportSource(k,report))return;source=k;page=0;selector='[data-nut-report-source="'+k+'"]';}
  else if(b.hasAttribute('data-nut-report-reset')){selected=null;source='all';page=0;selector='[data-nut-report-reset]';}
  else if(b.hasAttribute('data-nut-report-page')){const delta=Number(b.dataset.nutReportPage);if(![-1,1].includes(delta))return;page=Math.max(0,page+delta);selector='[data-nut-report-page="'+delta+'"]';}
  else return;
  if(authorize){busy=true;host.querySelectorAll('button').forEach(x=>x.disabled=true);try{if(await authorize()!==true||!live())throw Error('NUTRITION_DENIED');}catch{disposed=true;host.replaceChildren();onInvalid();return;}finally{busy=false;}}
  render();host.querySelector(selector)?.focus({preventScroll:true});
 };
 host.addEventListener('click',click);render();return ()=>{disposed=true;host.removeEventListener('click',click);host.replaceChildren();};
}
