import {formatCurrency} from '../i18n/formatters.js';
// Local-only PDF generation. No data leaves this browser and no invoice is issued here.
const color=(red,green,blue)=>({type:'RGB',red,green,blue});
const ink=color(.10,.15,.20), muted=color(.31,.38,.43), accent=color(.10,.40,.32), pale=color(.94,.97,.96);
const W=595.28,H=841.89,M=44;
const clean=v=>String(v??'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/gu,' ').trim();
export const financePdfMoney=v=>v==null||!Number.isFinite(Number(v))?'—':formatCurrency(Number(v),{locale:'es',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:'always'});
export function financePdfDate(v){if(v==null||v==='')return '—';const m=/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(String(v));return m?m[3]+'/'+m[2]+'/'+m[1]:String(v);}
const num=v=>Number.isFinite(Number(v))&&v!=null?Number(v):null;
const supported=(font,text)=>{try{font.encodeText(text);return true}catch{return false}};
function canvasMeasure(text,size,bold){const c=document.createElement('canvas').getContext('2d');c.font=(bold?'bold ':'')+size+'px Arial, sans-serif';return c.measureText(text).width}
function width(font,text,size,bold){return supported(font,text)?font.widthOfTextAtSize(text,size):canvasMeasure(text,size,bold)}
function split(font,text,size,max,bold){const out=[];let line='';for(const word of clean(text).split(' ')){const candidate=line?line+' '+word:word;if(width(font,candidate,size,bold)<=max){line=candidate;continue}if(line)out.push(line);line='';for(const ch of word){if(line&&width(font,line+ch,size,bold)>max){out.push(line);line=''}line+=ch}}if(line)out.push(line);return out.length?out:['']}
async function draw(pdf,page,font,value,x,y,size,color=ink,bold=false){const text=clean(value);if(!text)return;
 if(supported(font,text)){page.drawText(text,{x,y,size,font,color});return;}
 // Preserve every glyph of non-WinAnsi names and locales visually, using local system fonts only.
 // All ordinary Latin text is searchable/selectable; unsupported lines use a high-resolution canvas.
 const scale=3,c=document.createElement('canvas'),height=size*1.65,w=Math.ceil(canvasMeasure(text,size,bold)+3);
 c.width=w*scale;c.height=Math.ceil(height*scale);const ctx=c.getContext('2d');ctx.scale(scale,scale);ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif';ctx.fillStyle='#192630';ctx.textBaseline='alphabetic';ctx.fillText(text,1,size);
 const img=await pdf.embedPng(c.toDataURL('image/png'));page.drawImage(img,{x,y:y-size*.35,width:w,height});
}
export async function financePdf({title,subtitle='',notice='',provenance='',sections=[],summary=[],bars=[],rows=[],tableHeaders=[],tableKeys=[],cover=false}){
 const {PDFDocument,StandardFonts}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
 const pdf=await PDFDocument.create();pdf.setTitle(clean(title));pdf.setProducer('KOMBAX');const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 let page,y;
 async function next(){page=pdf.addPage([W,H]);page.drawRectangle({x:0,y:H-10,width:W,height:10,color:accent});await draw(pdf,page,bold,'KOMBAX',M,H-43,16,accent,true);y=H-72;}
 async function line(text,{size=10,strong=false,color=ink,indent=0}={}){const f=strong?bold:normal;for(const part of split(f,text,size,W-2*M-indent,strong)){if(y<60)await next();await draw(pdf,page,f,part,M+indent,y,size,color,strong);y-=size+5;}}
 if(cover){
  await next();page.drawRectangle({x:0,y:H-10,width:W,height:10,color:color(.72,.04,.14)});page.drawRectangle({x:M,y:H-123,width:82,height:5,color:color(.72,.04,.14)});
  y=H-160;await line(title,{size:30,strong:true});if(subtitle)await line(subtitle,{size:15,color:muted});y-=36;
  if(notice)await line(notice,{size:12,strong:true,color:accent});if(provenance)await line(provenance,{size:10,color:muted});
 }
 await next();await line(title,{size:20,strong:true});if(subtitle)await line(subtitle,{size:11,color:muted});if(notice)await line(notice,{size:10,strong:true,color:accent});if(provenance)await line(provenance,{size:8,color:muted});y-=8;
 for(const [a,b] of summary)await line(a+': '+clean(b),{strong:true});
 const finiteBars=bars.filter(x=>num(x[1])!==null&&num(x[1])>=0),max=Math.max(1,...finiteBars.map(x=>num(x[1])));
 for(const [label,value,formatted] of finiteBars){if(y<95)await next();await line(label+': '+clean(formatted),{size:9});page.drawRectangle({x:M,y:y-3,width:W-2*M,height:8,color:pale});const w=(W-2*M)*Number(value)/max;if(w>0)page.drawRectangle({x:M,y:y-3,width:w,height:8,color:accent});y-=15;}
 for(const section of sections){if(section.title)await line(section.title,{size:13,strong:true});for(const [a,b] of section.fields??[])if(b!=null&&clean(b)!=='')await line(a+': '+clean(b));y-=8;}
 if(tableHeaders.length){const count=tableHeaders.length;const widths=Array.isArray(tableKeys)&&tableKeys.length===count?tableKeys.map(k=>(W-2*M)*k/tableKeys.reduce((a,b)=>a+b,0)):tableHeaders.map(()=>((W-2*M)/count));
 const header=async()=>{if(y<95)await next();const lines=tableHeaders.map((v,i)=>split(bold,v,8,widths[i]-9,true));const h=Math.max(...lines.map(a=>a.length))*12+8;page.drawRectangle({x:M,y:y-h+8,width:W-2*M,height:h,color:pale});let x=M;for(let i=0;i<count;i++){for(let j=0;j<lines[i].length;j++)await draw(pdf,page,bold,lines[i][j],x+4,y-j*12,8,ink,true);x+=widths[i]}y-=h;};
 await header();for(const row of rows){const cells=row.map((v,i)=>split(normal,v,8,widths[i]-9,false));const maxLines=Math.max(...cells.map(a=>a.length));let start=0;while(start<maxLines){if(y<85){await next();await header();}const available=Math.max(1,Math.floor((y-60)/12));const countLines=Math.min(maxLines-start,available);let x=M;for(let i=0;i<count;i++){for(let j=0;j<countLines;j++){const v=cells[i][start+j];if(v)await draw(pdf,page,normal,v,x+4,y-j*12,8)}x+=widths[i]}y-=countLines*12+6;page.drawLine({start:{x:M,y:y+4},end:{x:W-M,y:y+4},thickness:.35,color:pale});start+=countLines;}}}
 const pages=pdf.getPages();for(let i=0;i<pages.length;i++){const p=pages[i];await draw(pdf,p,normal,'KOMBAX · '+(i+1)+' / '+pages.length,M,27,8,muted);}
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
export async function downloadFinancePdf(input,filename,assertContext=()=>{}){assertContext();const blob=await financePdf(input);assertContext();const url=URL.createObjectURL(blob),a=document.createElement('a');a.download=filename.replace(/[^\w.-]/g,'_').slice(0,120);a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
