import {nutritionCopy as C} from '../i18n/nutrition-copy-20236.js';
import {getLocale} from '../i18n/index.js';
import {financePdf,pdfLayoutText} from './private-finance-pdf.js';
import {nutritionDate,nutritionDay,nutritionSummary,nutritionReportRows,nutritionNumber,normalizeNutritionReport,validNutritionRange} from './nutrition-model-20236.js';
const {draw,split,color}=pdfLayoutText;
const W=595.28,H=841.89,M=42,ink=color(.08,.15,.19),muted=color(.25,.36,.4),white=color(1,1,1),accent=color(.10,.45,.36),pale=color(.94,.97,.96),line=color(.79,.86,.86),violet=color(.37,.29,.60),blue=color(.14,.34,.57),brand=color(.70,.10,.18),brandDark=color(.075,.085,.11);
const shift=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
export function nutritionReportDays(r){
 const days=[];for(let d=r.date_from;d<=r.date_to;d=shift(d,1)){if(days.length>=62)throw Error('NUTRITION_RANGE');
  const entries=r.entries.filter(e=>e.day===d),train=entries.filter(e=>e.kind==='training');
  days.push({day:d,meals:entries.filter(e=>e.kind==='meal').length,training:train.length,minutes:train.reduce((sum,e)=>sum+e.minutes,0),personal:entries.filter(e=>e.kind==='weight').length,official:r.weights.filter(e=>nutritionDay(new Date(e.measured_at))===d).length,attendance:r.attendance.filter(e=>e.day===d).length});
 }return days;
}
export const nutritionPdfSources=r=>[['meal','meal'],['training','selfTraining'],['personal','personalWeight'],...(r.scope_kind==='prep'?[['official','weight']]:[]),['attendance','attendance']];
// Only narrow the already authorized normalized report. Never add, infer or query data.
export function selectNutritionPdf(record,options=null){
 const r=normalizeNutritionReport(record),allowed=nutritionPdfSources(r).map(([k])=>k);
 const sourceList=options?.sources??allowed,from=options?.from??r.date_from,to=options?.to??r.date_to;
 if(!Array.isArray(sourceList)||sourceList.length===0||sourceList.some(k=>!allowed.includes(k))||!validNutritionRange(from,to)||from<r.date_from||to>r.date_to)throw Error('NUTRITION_INVALID');
 const sources=allowed.filter(k=>sourceList.includes(k)),has=k=>sources.includes(k),inRange=d=>d>=from&&d<=to;
 const calendar=options?.calendar!==false,charts=options?.charts!==false;
 return {r:{...r,date_from:from,date_to:to,entries:r.entries.filter(x=>has(x.kind==='weight'?'personal':x.kind)&&inRange(x.day)),weights:r.weights.filter(x=>has('official')&&inRange(nutritionDay(new Date(x.measured_at)))),attendance:r.attendance.filter(x=>has('attendance')&&inRange(x.day))},sources,calendar,charts,custom:sources.length!==allowed.length||from!==r.date_from||to!==r.date_to||!calendar||!charts};
}
export async function nutritionReportPdf(record,locale=getLocale(),mode='detail',options=null){
 if(!['summary','detail'].includes(mode))throw Error('NUTRITION_INVALID');
 const {r,sources,calendar,charts,custom}=selectNutritionPdf(record,options),has=k=>sources.includes(k),L=k=>C(k,locale),V=x=>nutritionNumber(x,locale),D=x=>nutritionDate(x,locale),s=nutritionSummary(r),days=nutritionReportDays(r);
 const {PDFDocument,StandardFonts}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
 const pdf=await PDFDocument.create(),normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const privacy=L(r.grant_id?'coachPrivate':'private');
 const title=L('report')+' · '+L('title'),subtitle=[r.subject_name,r.label,D(r.date_from)+' – '+D(r.date_to)].filter(Boolean).join(' · ');
 pdf.setTitle(title);pdf.setProducer('KOMBAX');let page;
 const txt=(v,x,y,size=10,fg=ink,strong=false)=>draw(pdf,page,strong?bold:normal,v,x,y,size,fg,strong);
 const lines=async(v,x,y,max,size=10,fg=ink,strong=false)=>{for(const t of split(strong?bold:normal,v,size,max,strong)){await txt(t,x,y,size,fg,strong);y-=size+4;}return y;};
 const start=async(label)=>{page=pdf.addPage([W,H]);page.drawRectangle({x:0,y:H-97,width:W,height:97,color:brandDark});page.drawRectangle({x:0,y:H-6,width:W,height:6,color:brand});await txt('KOMBAX',M,H-30,11,color(.96,.80,.83),true);await lines(label,M,H-56,W-2*M,21,white,true);};
 const block=async(title,x,y,w,h,body)=>{page.drawRectangle({x,y:y-h,width:w,height:h,color:pale,borderColor:line,borderWidth:.6});let a=await lines(title,x+11,y-15,w-22,9,muted,true);await txt(body,x+11,a-9,19,ink,true);};
 const plot=async(label,points,unit,fg,asBars=false,height=102)=>{
  y-=10;if(y<180){await start(L('evolutionTab'));y=H-120;}
  y=await lines(label,M,y,W-2*M,12,ink,true);
  if(!points.length){y=await lines(L('noData'),M,y-5,W-2*M,9,muted);return;}
  const left=M+40,right=W-M-14,top=y-15,bottom=top-height,low=asBars?0:Math.min(...points.map(p=>p.value)),rawHigh=Math.max(0,...points.map(p=>p.value)),high=asBars&&unit===''?Math.max(2,Math.ceil(rawHigh/2)*2):rawHigh,span=Math.max(asBars?1:.2,high-low),lo=asBars?0:low-(span-(high-low))*.5,hi=lo+span;
  for(let i=0;i<3;i++){const p=bottom+(top-bottom)*i/2;page.drawLine({start:{x:left,y:p},end:{x:right,y:p},color:line,thickness:.6});await txt(V(lo+span*i/2)+(unit?' '+unit:''),M,p-2,7,muted);}
  const index=d=>Math.max(0,Math.min(days.length-1,days.findIndex(k=>k.day===d))),x=d=>left+(index(d)+.5)*(right-left)/days.length,yy=v=>bottom+(v-lo)/span*(top-bottom);
  let prev=null;for(const p of points){const px=x(p.day),py=yy(p.value);if(asBars)page.drawRectangle({x:px-Math.max(1,(right-left)/days.length*.28),y:bottom,width:Math.max(2,(right-left)/days.length*.56),height:Math.max(0,py-bottom),color:fg});else {if(prev)page.drawLine({start:prev,end:{x:px,y:py},color:fg,thickness:1});page.drawCircle({x:px,y:py,size:2.9,color:fg});prev={x:px,y:py};}}
  await txt(D(r.date_from),left,bottom-13,8,muted);await txt(D(r.date_to),right-90,bottom-13,8,muted);
  y=bottom-28;
 };

 await start(title);
 let y=await lines(subtitle,M,H-120,W-2*M,10,muted,true);y=await lines(privacy+' · '+L('copyWarning'),M,y-5,W-2*M,9,accent);y=await lines(custom?L('reportSelectedScope'):L('reportFullScope'),M,y-3,W-2*M,8,muted);y-=7;
 const kpis=[['mealCount',s.meals,'meal'],['trainingCount',s.training,'training'],['attendanceCount',s.attendance,'attendance'],['personalWeight',s.personalWeights,'personal'],['weightCount',s.weights,'official']].filter(x=>has(x[2]));
 const cw=(W-2*M-16)/3;for(let i=0;i<kpis.length;i++)await block(L(kpis[i][0]),M+(i%3)*(cw+8),y-Math.floor(i/3)*68,cw,60,V(kpis[i][1]));y-=Math.ceil(kpis.length/3)*68+16;
 if(calendar){
 y=await lines(L('calendarSummary'),M,y,W-2*M,14,ink,true);y=await lines(custom?nutritionPdfSources(r).filter(([k])=>has(k)).map(([k,label])=>L(label)).join(' · '):L('calendarLegend'),M,y-2,W-2*M,8,muted);y-=5;
 const cellW=(W-2*M-6*4)/7,cellH=29;
 for(let i=0;i<days.length;i++){const d=days[i],x=M+(i%7)*(cellW+4),top=y-Math.floor(i/7)*(cellH+4);page.drawRectangle({x,y:top-cellH,width:cellW,height:cellH,color:(d.meals||d.training||d.personal||d.official||d.attendance)?pale:white,borderColor:line,borderWidth:.5});await txt(D(d.day).split(' ').slice(0,2).join(' '),x+4,top-9,7,muted,true);const marks=[[d.meals,accent],[d.minutes,blue],[d.personal,violet],[d.official,ink],[d.attendance,muted]];for(let j=0;j<marks.length;j++)if(marks[j][0]>0)page.drawCircle({x:x+7+j*10,y:top-21,size:2.8,color:marks[j][1]});}
 y-=Math.ceil(days.length/7)*(cellH+4)+15;
 y=await lines(L('calendarExplanation'),M,Math.max(y,70),W-2*M,8,muted);
 }
 const foodPoints=days.filter(d=>d.meals>0).map(d=>({day:d.day,value:d.meals}));
 let foodPlotted=false;
 if(charts&&has('meal')&&y>245){await plot(L('foodChart'),foodPoints,'',accent,true);foodPlotted=true;}
 if(charts&&((has('meal')&&!foodPlotted)||has('training')||has('personal')||has('official'))){
 await start(L('evolutionTab')+' · '+L('report'));
 y=await lines(D(r.date_from)+' – '+D(r.date_to),M,H-120,W-2*M,10,muted);
 const compact=has('meal')&&!foodPlotted&&has('training')&&has('personal')&&has('official'),chartHeight=compact?75:102;
 if(has('meal')&&!foodPlotted)await plot(L('foodChart'),foodPoints,'',accent,true,chartHeight);
 if(has('training'))await plot(L('chart'),days.filter(d=>d.minutes>0).map(d=>({day:d.day,value:d.minutes})),'min',blue,true,chartHeight);
 if(has('personal'))await plot(L('personalWeightSeries'),r.entries.filter(e=>e.kind==='weight').sort((a,b)=>(a.day+a.measurement_time).localeCompare(b.day+b.measurement_time)).map(e=>({day:e.day,value:e.weight_kg})),'kg',violet,false,chartHeight);
 if(has('official'))await plot(L('weightSeries'),r.weights.slice().sort((a,b)=>a.measured_at.localeCompare(b.measured_at)).map(e=>({day:nutritionDay(new Date(e.measured_at)),value:e.weight_kg})),'kg',accent,false,chartHeight);
 if(y<90){await start(L('evolutionTab'));y=H-120;}
 await lines(L('noMedicalChart')+(has('attendance')?' '+L('scheduled'):'')+((has('personal')||has('official'))?' '+L('weightPrivacy'):''),M,y,W-2*M,8,muted);
 }
 if(mode==='detail'){
  const detail=await financePdf({footer:false,title:L('reportDetail'),subtitle,notice:privacy+' · '+L('copyWarning'),provenance:(has('attendance')?L('scheduled')+' ':'')+((has('personal')||has('official'))?L('weightPrivacy')+' ':'')+L('noMedicalChart'),tableHeaders:[L('date'),L('source'),L('activity'),L('details')],tableKeys:[17,25,26,32],rows:nutritionReportRows(r,locale).length?nutritionReportRows(r,locale):[['—',L('noData'),'—','—']]});
  const doc=await PDFDocument.load(await detail.arrayBuffer());for(const p of await pdf.copyPages(doc,doc.getPageIndices()))pdf.addPage(p);
 }
 const pages=pdf.getPages();for(let i=0;i<pages.length;i++){page=pages[i];await txt('KOMBAX · '+L('scopeLabel'),M,18,8,muted);await txt((i+1)+' / '+pages.length,W-M-43,18,8,muted);}
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
