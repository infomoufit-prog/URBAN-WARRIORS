import {pdfLayoutText} from './private-finance-pdf.js';
import {ownerInsightSections,ownerReportKind} from './owner-insights-r278.js';
import {localeTag} from '../i18n/formatters.js';
import {localizeSystemText} from '../i18n/legacy-runtime.js';
const {draw,split,color,width}=pdfLayoutText;
const W=595.28,H=841.89,M=38,B=W-2*M;
const ink=color(.055,.105,.17),muted=color(.36,.43,.50),blue=color(.13,.43,.64),cyan=color(.32,.84,.96),silver=color(.89,.92,.95),paper=color(.967,.975,.983),white=color(1,1,1),pale=color(.91,.95,.98),border=color(.78,.83,.88),green=color(.12,.48,.34);
export function ownerReportNumber(value){if(!['number','string'].includes(typeof value)||typeof value==='string'&&!value.trim())return null;const n=Number(value);return Number.isFinite(n)&&n>=0?n:null;}
export function ownerReportSeries(metrics,key){
 const day=86400000,valid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const byDate=new Map();for(const r of Array.isArray(metrics?.daily)?metrics.daily:[]){if(!valid(r?.metric_date))continue;const value=ownerReportNumber(r[key]);byDate.set(r.metric_date,byDate.has(r.metric_date)&&byDate.get(r.metric_date)!==value?null:value);}
 if(!byDate.size)return [];
 const dates=[...byDate.keys()].sort(),last=valid(metrics?.latest?.metric_date)&&metrics.latest.metric_date>=dates.at(-1)?metrics.latest.metric_date:dates.at(-1);
 const end=Date.parse(last+'T00:00:00Z'),start=Math.max(Date.parse(dates[0]+'T00:00:00Z'),end-29*day),out=[];
 for(let at=start;at<=end;at+=day){const date=new Date(at).toISOString().slice(0,10);out.push({date,value:byDate.has(date)?byDate.get(date):null});}return out;
}
export function ownerDashboardSnapshot(metrics){const l=metrics?.latest||{},t=metrics?.period_totals||{};return [['Clubes activos',l.active_clubs],['Cuentas registradas',l.accounts_total],['Alumnos activos',l.active_students],['Sesiones del periodo',t.sessions],['Asistencias del periodo',t.attendance],['Pagos validados',t.payments]].map(([label,v])=>({label,value:ownerReportNumber(v)}));}
// Select charts from collected platform series only. Support/AI have no daily
// dedicated series: their detail comes from the authenticated insights RPC.
export function ownerReportDailyCharts(kind,detail=false){
 const charts={
  executive:[['new_accounts','Altas de cuentas'],['sessions','Sesiones'],['attendance_records','Asistencias'],['social_posts','Publicaciones Social']],
  pilot:[['new_accounts','Altas de cuentas'],['sessions','Sesiones'],['attendance_records','Asistencias'],['invitations_created','Invitaciones creadas']],
  adoption:[['new_accounts','Altas de cuentas'],['invitations_created','Invitaciones creadas'],['accounts_total','Cuentas registradas'],['active_students','Alumnos activos']],
  marketing:[['new_accounts','Altas de cuentas'],['social_posts','Publicaciones Social'],['social_likes','Me gusta Social'],['showcase_leads','Showcase · consultas comerciales']],
  operations:[['audited_actions','Acciones auditadas'],['notifications_created','Notificaciones creadas'],['push_sent','Push enviados'],['invitations_created','Invitaciones creadas']]
 };
 const list=charts[ownerReportKind(kind)]||[];
 return list.slice(detail?2:0,detail?4:2);
}
export async function ownerDashboardPdf({metrics,insights=null,detail=false,kind='executive',locale='es',demo=false}={}){
 if(metrics?.ok!==true)throw Error('OWNER_METRICS_UNAVAILABLE');
 const L=value=>localizeSystemText(value,locale);
 const {PDFDocument,StandardFonts}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
 const pdf=await PDFDocument.create();pdf.setTitle('KOMBAX · Owner · '+L(detail?'Informe detallado':'Resumen ejecutivo'));pdf.setCreator('KOMBAX');pdf.setSubject(L('Privado · métricas agregadas'));
 const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const fmt=n=>n===null?L('No disponible'):new Intl.NumberFormat(localeTag(locale),{maximumFractionDigits:0}).format(n);
 const days=ownerReportNumber(metrics.days),source=metrics.generated_at||metrics.latest?.metric_date||L('No disponible');
 const sourceText=String(source).slice(0,40);
 let page,y;
 async function pageStart(title){page=pdf.addPage([W,H]);page.drawRectangle({x:0,y:0,width:W,height:H,color:paper});page.drawRectangle({x:0,y:H-95,width:W,height:95,color:ink});page.drawRectangle({x:0,y:H-95,width:8,height:95,color:cyan});page.drawCircle({x:W-45,y:H-48,size:29,borderColor:silver,borderWidth:1,opacity:.35});page.drawCircle({x:W-45,y:H-48,size:17,borderColor:cyan,borderWidth:1,opacity:.7});await draw(pdf,page,bold,'KOMBAX  /  OWNER',M,H-30,12,cyan,true);await draw(pdf,page,bold,title,M,H-61,Math.min(23,(B-85)/Math.max(1,width(bold,title,1,true))),white,true);y=H-118;}
 async function footer(){const pages=pdf.getPages();for(let i=0;i<pages.length;i++){const p=pages[i];p.drawLine({start:{x:M,y:35},end:{x:W-M,y:35},color:border,thickness:.8});await draw(pdf,p,normal,L(demo?'DEMO · OWNER · DATOS FICTICIOS':'PRIVADO · OWNER · DATOS AGREGADOS'),M,20,7,muted);await draw(pdf,p,bold,String(i+1)+' / '+String(pages.length),W-M-34,20,8,ink,true);}}
 async function line(text,{size=9,strong=false,space=5,col=muted}={}){const f=strong?bold:normal;for(const s of split(f,text,size,B,strong)){if(y<size+54)await pageStart(L('Continuación del informe'));await draw(pdf,page,f,s,M,y,size,col,strong);y-=size+space;}}
 async function title(text){if(y<100)await pageStart(L('Continuación del informe'));await draw(pdf,page,bold,text,M,y,13,ink,true);y-=22;}
 async function kpis(){const gap=10,cw=(B-gap*2)/3,cardH=66,rows=ownerDashboardSnapshot(metrics);for(let i=0;i<rows.length;i++){const m=rows[i],x=M+(i%3)*(cw+gap),top=y-Math.floor(i/3)*(cardH+gap);page.drawRectangle({x,y:top-cardH,width:cw,height:cardH,color:white,borderColor:border,borderWidth:.6});page.drawRectangle({x,y:top-cardH,width:3,height:cardH,color:i<3?blue:green});const label=L(m.label);await draw(pdf,page,normal,label,x+10,top-18,Math.min(8,(cw-20)/Math.max(1,width(normal,label,1,false))),muted);const val=fmt(m.value),fontSize=Math.min(19,(cw-20)/Math.max(1,width(bold,val,1,true)));await draw(pdf,page,bold,val,x+10,top-43,fontSize,m.value===null?muted:ink,true);}y-=2*(cardH+gap)+7;}
 async function chart(key,label,x,top,cw= B){const h=150,rows=ownerReportSeries(metrics,key),known=rows.filter(v=>v.value!==null),max=Math.max(1,...known.map(v=>v.value));page.drawRectangle({x,y:top-h,width:cw,height:h,color:white,borderColor:border,borderWidth:.6});const translated=L(label);await draw(pdf,page,bold,translated,x+12,top-17,Math.min(10,(cw-24)/Math.max(1,width(bold,translated,1,true))),ink,true);
  if(!known.length){await draw(pdf,page,normal,L('Sin datos diarios disponibles'),x+12,top-55,9,muted);return;}
  const chartX=x+12,chartW=cw-24,chartY=top-h+24,chartH=80,w=chartW/rows.length;
  for(let i=0;i<rows.length;i++){const n=rows[i].value,px=chartX+i*w;if(n===null){page.drawRectangle({x:px+1,y:chartY,width:Math.max(.5,w-2),height:2,color:border});continue;}const bh=n===0?1:Math.max(2,n/max*chartH);page.drawRectangle({x:px+1,y:chartY,width:Math.max(.5,w-2),height:bh,color:blue});}
  await draw(pdf,page,normal,L('Máx.')+' '+fmt(Math.max(...known.map(v=>v.value)))+' · '+known.length+'/'+rows.length+' '+L('registros'),x+12,top-34,7,muted);
  await draw(pdf,page,normal,rows[0].date.slice(5),x+12,top-h+8,7,muted);
  const last=rows.at(-1).date.slice(5);await draw(pdf,page,normal,last,x+cw-12-width(normal,last,7,false),top-h+8,7,muted);
 }
 await pageStart(L(detail?'Informe detallado':'Resumen ejecutivo'));
 if(demo)await line(L('DEMO · Datos ficticios para revisión visual'),{size:10,strong:true,col:blue});
 await line(L('Periodo:')+' '+(days===null?L('No disponible'):days+' '+L('días'))+'  |  '+L('Fuente:')+' '+sourceText,{size:9,strong:true,col:blue});await line(L('Las cifras no disponibles no equivalen a cero. No es un cierre contable.'),{size:9,space:8});await kpis();
 await title(L('Actividad · últimos 30 días'));const gap=12,cw=(B-gap)/2,primaryCharts=ownerReportDailyCharts(kind);if(primaryCharts.length){for(const [i,[key,label]] of primaryCharts.entries())await chart(key,label,M+i*(cw+gap),y,cw);y-=171;}else await line(L('Sin datos diarios disponibles'));
 await title(L('Operaciones del periodo'));const t=metrics.period_totals||{};await line(L('Showcase · consultas comerciales:')+' '+fmt(ownerReportNumber(t.showcase_leads))+'  '+L('| Social · mensajes:')+' '+fmt(ownerReportNumber(t.social_messages)),{size:9,strong:true,col:ink});await line(L('Push enviados:')+' '+fmt(ownerReportNumber(t.push_sent))+'  |  '+L('Importe de pagos validados:')+' '+(ownerReportNumber(t.payment_amount)===null?L('No disponible'):new Intl.NumberFormat(localeTag(locale),{style:'currency',currency:'EUR'}).format(Number(t.payment_amount))),{size:9});await line(L('Generado localmente; sin IA, sin emisión fiscal y sin publicación automática.'),{size:8});
 const coverage=ownerDashboardSnapshot(metrics).filter(m=>m.value!==null).length;
 if(y>145){page.drawRectangle({x:M,y:y-91,width:B,height:91,color:ink});await draw(pdf,page,bold,L('Disponibilidad de la fuente'),M+14,y-20,10,white,true);await draw(pdf,page,bold,coverage+' / 6 '+L('indicadores disponibles'),M+14,y-42,14,cyan,true);page.drawRectangle({x:M+14,y:y-59,width:B-28,height:6,color:color(.25,.32,.40)});if(coverage)page.drawRectangle({x:M+14,y:y-59,width:(B-28)*coverage/6,height:6,color:cyan});await draw(pdf,page,normal,L('Los indicadores ausentes se mantienen como no disponibles.'),M+14,y-78,8,silver);y-=105;}
 if(detail){await pageStart(L('Detalle y trazabilidad'));await title(L('Serie de actividad'));const detailCharts=ownerReportDailyCharts(kind,true);if(detailCharts.length){for(const [i,[key,label]] of detailCharts.entries())await chart(key,label,M+i*(cw+gap),y,cw);y-=172;}else await line(L('Sin datos diarios disponibles'));await title(L('Datos del informe:')+' '+ownerReportKind(kind));
  for(const section of ownerInsightSections(insights,kind)){if(y<110)await pageStart(L('Fuentes y detalle'));await title(L(section.title));for(const item of section.lines)await line(L(item));y-=8;}
  await title(L('Trazabilidad'));await line(L('Métricas: app_kombax_metrics_platform_v133 (snapshot agregado), periodo seleccionado.'));await line(L('Datos ampliados:')+' app_kombax_owner_insights_r278. '+L(insights?.ok?'Disponible.':'No disponible en este informe.'));await line(L('Fuente:')+' '+sourceText+' '+L('· Generación:')+' '+new Date().toISOString());
 }
 await footer();return new Uint8Array(await pdf.save({useObjectStreams:false}));
}
