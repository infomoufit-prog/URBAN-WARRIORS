import {federatedCompetitionReportCopy as copy} from '../i18n/federated-competition-report-copy.js';
import {competitionReportState,competitionReportGroups,competitionReportMetrics,competitionReportMetricRatio,competitionReportStatus} from './federated-competition-report-model.js';
import {pdfLayoutText} from './private-finance-pdf.js';
import {getLocale} from '../i18n/index.js';
import {localeTag} from '../i18n/formatters.js';
const {draw,split,color}=pdfLayoutText;
export const competitionReportValue=(value,locale=getLocale())=>{if(value==null)return copy('sourceUnavailable',locale);if(typeof value==='number')return new Intl.NumberFormat(localeTag(locale)).format(value);try{return new Intl.DateTimeFormat(localeTag(locale),{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(value))+' UTC';}catch{return copy('sourceUnavailable',locale);}};
export const competitionReportEventRows=data=>[['eventState',competitionReportStatus(data.event.state)],['audience',data.event.audience],['revision',data.event.model_revision],['starts',data.event.starts_at],['ends',data.event.ends_at],['lifecycle',data.event.lifecycle?.operation||'noAction'],...(data.event.lifecycle?[['lastOperation',data.event.lifecycle.at]]:[])];
const W=595.28,H=841.89,M=40,BODY=W-M*2;
const dark=color(.052,.085,.14),ink=color(.10,.15,.23),muted=color(.35,.42,.49),accent=color(.80,.065,.13),light=color(.95,.965,.98),border=color(.85,.89,.93),white=color(1,1,1),green=color(.12,.48,.34),paleRed=color(1,.95,.95);
const sourceKey={registrations:'registration',institution:'institution',licences:'licences',official_weighings:'weighings',sport_control:'sport',control_current:'controlCurrent',matchmaking:'matchmaking',communications_demo:'communications'};
export async function federatedCompetitionReportPdf(raw,scope,{locale=getLocale()}={}){
 const data=competitionReportState(raw,scope,raw.detail),L=key=>copy(key,locale),V=value=>competitionReportValue(value,locale);
 const {PDFDocument,StandardFonts}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
 const pdf=await PDFDocument.create();pdf.setTitle('KOMBAX · '+L('title')+' · '+data.event.name);pdf.setProducer('KOMBAX');pdf.setSubject(L('private'));pdf.setCreator('KOMBAX');
 const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 let page,y,activeSection=null;
 const add=async()=>{page=pdf.addPage([W,H]);page.drawRectangle({x:0,y:H-72,width:W,height:72,color:dark});page.drawRectangle({x:0,y:H-76,width:W,height:4,color:accent});await draw(pdf,page,bold,'KOMBAX · EVENTS',M,H-25,13,white,true);let yy=H-44;for(const ln of split(normal,L('title')+' · '+L(data.detail?'detailed':'executive'),10,BODY,false).slice(0,2)){await draw(pdf,page,normal,ln,M,yy,10,white);yy-=12;}y=H-103;};
 const ensure=async height=>{if(y-height<60){await add();return true;}return false;};
 const paragraph=async(value,{size=10,strong=false,col=muted,gap=8}={})=>{const font=strong?bold:normal;for(const line of split(font,value,size,BODY,strong)){await ensure(size+7);await draw(pdf,page,font,line,M,y,size,col,strong);y-=size+5;}y-=gap;};
 const section=async key=>{activeSection=key;const lines=split(bold,L(key),14,BODY-22,true);await ensure(lines.length*19+34);page.drawRectangle({x:M,y:y-lines.length*19-3,width:4,height:lines.length*19+12,color:accent});let yy=y-1;for(const ln of lines){await draw(pdf,page,bold,ln,M+12,yy,14,ink,true);yy-=19;}y-=lines.length*19+12;};
 const row=async(label,val,idx=0)=>{const labelLines=split(normal,label,10,BODY*.64-12,false),valueLines=split(bold,val,10,BODY*.36-12,true),h=Math.max(labelLines.length,valueLines.length)*15+12;if(await ensure(h)&&activeSection)await section(activeSection);page.drawRectangle({x:M,y:y-h,width:BODY,height:h,color:idx%2?white:light,borderColor:border,borderWidth:.5});let ly=y-16;for(const ln of labelLines){await draw(pdf,page,normal,ln,M+9,ly,10,ink);ly-=15;}let vy=y-16;for(const ln of valueLines){await draw(pdf,page,bold,ln,M+BODY*.64,vy,10,ink,true);vy-=15;}y-=h;};
 await add();await paragraph(L('private'),{size:10,strong:true,col:accent,gap:5});await paragraph(data.event.name,{size:23,strong:true,col:ink,gap:7});await paragraph(L('notOfficial'),{size:10,strong:true,col:ink,gap:2});await paragraph(L('noFinance'),{size:9,gap:2});await paragraph(L('currentSnapshot'),{size:9,gap:12});
 // Progress bars use the accepted/registered denominator only, not a fictional rate.
 for(const metric of competitionReportMetrics(data)){
  const ratio=competitionReportMetricRatio(metric),lines=split(bold,L(metric.key),10,BODY*.72,true),h=lines.length*14+28;await ensure(h);let ly=y;for(const ln of lines){await draw(pdf,page,bold,ln,M,ly,10,ink,true);ly-=14;}
  const val=metric.count===null?L('sourceUnavailable'):V(metric.count)+' / '+V(metric.total)+(ratio===null?'':' · '+V(ratio)+'%');for(const [i,ln] of split(bold,val,9,BODY*.29,true).entries())await draw(pdf,page,bold,ln,M+BODY*.72,y-i*12,9,metric.count===null?muted:green,true);
  page.drawRectangle({x:M,y:y-h+17,width:BODY,height:7,color:border});if(ratio!==null&&ratio>0)page.drawRectangle({x:M,y:y-h+17,width:BODY*ratio/100,height:7,color:green});y-=h;
 }
 y-=8;
 if(data.detail){
  await section('event');for(const [i,[key,val]] of competitionReportEventRows(data).entries()){const translated=['eventState','audience','lifecycle'].includes(key)?L(val):V(val);await row(L(key),translated,i);}
  y-=22;
  for(const group of competitionReportGroups(data)){
   await section(group.key);if(!group.available)await paragraph(L('sourceUnavailable'),{size:10,col:muted,gap:6});else for(const [i,[key,value]] of group.rows.entries())await row(L(key),V(value),i);
   if(group.note){y-=15;await paragraph(L(group.note),{size:9,strong:true,col:group.key==='communications'?accent:muted,gap:7});}y-=22;
  }
  await section('sources');for(const [i,[key,available]] of Object.entries(data.sources).entries())await row(L(sourceKey[key]),available?L('sourceAvailable'):L('sourceUnavailable'),i);
  y-=22;await section('trace');await row(L('generated'),V(data.generated_at),0);await row(L('event'),data.event_id,1);await paragraph(L('fingerprint')+': '+data.snapshot_key,{size:9,col:ink,gap:3});await paragraph(L('notSignature'),{size:9,col:muted,gap:0});
 }else{
  // Executive format intentionally compact: a high-level chart and three
  // operational groups, with the same aggregate data and provenance.
  await paragraph(L('eventState')+': '+L(competitionReportStatus(data.event.state))+' · '+L('audience')+': '+L(data.event.audience)+' · '+L('lifecycle')+': '+L(data.event.lifecycle?.operation||'noAction'),{size:9,strong:true,col:ink,gap:3});
  await paragraph(L('starts')+': '+V(data.event.starts_at)+' · '+L('ends')+': '+V(data.event.ends_at)+' · '+L('revision')+': '+V(data.event.model_revision),{size:8,col:muted,gap:6});
  const control=data.sport_control;
  await paragraph(L('sport')+': '+(control?L('notApt')+': '+V(control.not_apt)+' · '+L('pending')+': '+V(control.pending)+' · '+L('recordedApt')+': '+V(control.recorded_apt)+' · '+L('recordedPending')+': '+V(control.recorded_pending):L('sourceUnavailable')),{size:9,col:muted,gap:7});
  for(const group of competitionReportGroups(data).filter(g=>['institution','matchmaking','communications'].includes(g.key))){
   const titleLines=split(bold,L(group.key),10,BODY-20,true),values=group.available?group.rows.map(([key,v])=>L(key)+': '+V(v)).join('  ·  '):L('sourceUnavailable');
   const valueLines=split(normal,values,9,BODY-20,false),noteLines=group.note?split(normal,L(group.note),8,BODY-20,false):[];
   const height=titleLines.length*14+valueLines.length*13+noteLines.length*12+16;await ensure(height+6);
   page.drawRectangle({x:M,y:y-height,width:BODY,height,color:group.key==='communications'?paleRed:light,borderColor:border,borderWidth:.6});let yy=y-14;
   for(const line of titleLines){await draw(pdf,page,bold,line,M+9,yy,10,group.key==='communications'?accent:ink,true);yy-=14;}
   for(const line of valueLines){await draw(pdf,page,normal,line,M+9,yy,9,ink);yy-=13;}
   for(const line of noteLines){await draw(pdf,page,normal,line,M+9,yy,8,muted);yy-=12;}
   y-=height+8;
  }
  y-=8;await paragraph(L('trace')+' · '+L('generated')+': '+V(data.generated_at)+' · '+L('event')+': '+data.event_id,{size:8,col:ink,gap:1});
  await paragraph(L('fingerprint')+': '+data.snapshot_key,{size:8,col:ink,gap:1});await paragraph(L('notSignature'),{size:8,col:muted,gap:0});
 }
 const pages=pdf.getPages();for(const [i,p] of pages.entries()){
  p.drawLine({start:{x:M,y:45},end:{x:W-M,y:45},color:border,thickness:.8});await draw(pdf,p,normal,'KOMBAX · '+L('private'),M,29,8,muted);await draw(pdf,p,bold,L('page')+' '+(i+1)+' / '+pages.length,W-M-90,29,8,muted,true);
 }
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
