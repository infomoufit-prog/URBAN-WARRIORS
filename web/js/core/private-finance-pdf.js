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
// The club identity is supplied by the already-authorized record or active club.
export function documentBrandLogo(value){
 if(typeof value!=='string'||!value.trim()||typeof location==='undefined')return '';
 try{const u=new URL(value,location.href);if(u.username||u.password||u.hash)return '';
  if(u.origin===location.origin&&u.pathname.startsWith('/assets/'))return u.href;
  if(u.origin==='https://poggsobhtutbuagjiydc.supabase.co'&&u.pathname.startsWith('/storage/v1/object/public/'))return u.href;
 }catch{}return '';
}
async function brandImage(pdf,value){
 if(typeof document==='undefined'||typeof createImageBitmap==='undefined')return null;
 const candidates=[documentBrandLogo(value),documentBrandLogo('/assets/kombax-symbol.png')].filter(Boolean);
 for(const url of new Set(candidates))try{
  const response=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(4500)});
  if(!response.ok||Number(response.headers.get('content-length'))>8*1024*1024)continue;
  const bytes=await response.blob();if(!['image/png','image/jpeg','image/webp','image/avif'].includes(bytes.type)||bytes.size>8*1024*1024)continue;
  const image=await createImageBitmap(bytes);try{const scale=Math.min(1,400/Math.max(image.width,image.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(image.width*scale));c.height=Math.max(1,Math.round(image.height*scale));c.getContext('2d').drawImage(image,0,0,c.width,c.height);return await pdf.embedPng(c.toDataURL('image/png'));}finally{image.close();}
 }catch{}return null;
}
export async function financePdf({title,subtitle='',notice='',provenance='',sections=[],summary=[],bars=[],rows=[],tableHeaders=[],tableKeys=[],cover=false,brand=null,documentCard=null,invoiceCard=null}){
 const {PDFDocument,StandardFonts}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
 const pdf=await PDFDocument.create();pdf.setTitle(clean(title));pdf.setProducer('KOMBAX');const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const dark=color(.06,.08,.105),white=color(1,1,1),red=color(.82,.055,.12),lineColor=color(.87,.89,.92), panel=color(.97,.98,.99);
 const logo=brand?await brandImage(pdf,brand.logo):null;
 let page,y;
 async function next(){
  page=pdf.addPage([W,H]);page.drawRectangle({x:0,y:H-9,width:W,height:9,color:red});
  const tx=logo?M+68:M;
  if(logo){const factor=Math.min(54/logo.width,54/logo.height);page.drawImage(logo,{x:M+(54-logo.width*factor)/2,y:H-85+(54-logo.height*factor)/2,width:logo.width*factor,height:logo.height*factor});}
  await draw(pdf,page,bold,'KOMBAX',tx,H-36,10,red,true);
  const label=brand?.name||'KOMBAX';let by=H-57;for(const part of split(bold,label,16,W-M-tx,true).slice(0,2)){await draw(pdf,page,bold,part,tx,by,16,ink,true);by-=19;}
  page.drawLine({start:{x:M,y:H-97},end:{x:W-M,y:H-97},color:dark,thickness:1.6});y=H-122;
 }
 async function line(text,{size=10,strong=false,color=ink,indent=0}={}){const f=strong?bold:normal;for(const part of split(f,text,size,W-2*M-indent,strong)){if(y<60)await next();await draw(pdf,page,f,part,M+indent,y,size,color,strong);y-=size+5;}}
 if(cover){
  await next();
  page.drawRectangle({x:M,y:H-405,width:W-2*M,height:278,color:dark});
  page.drawRectangle({x:M+24,y:H-167,width:78,height:5,color:red});
  y=H-208;for(const part of split(bold,title,28,W-2*M-48,true)){await draw(pdf,page,bold,part,M+24,y,28,white,true);y-=34;}
  if(subtitle)for(const part of split(normal,subtitle,12,W-2*M-48,false)){await draw(pdf,page,normal,part,M+24,y,12,color(.8,.83,.88));y-=18;}
  y=H-445;if(notice)await line(notice,{size:11,strong:true,color:ink});if(provenance)await line(provenance,{size:9,color:muted});
 }
 await next();await line(title,{size:22,strong:true});if(subtitle)await line(subtitle,{size:11,color:muted});
 if(notice)await line(notice,{size:10,strong:true,color:accent});if(provenance)await line(provenance,{size:8,color:muted});y-=8;
 if(invoiceCard){
  const gap=12,cw=(W-2*M-gap)/2;
  const parties=[invoiceCard.issuer,invoiceCard.recipient];
  const content=parties.map(o=>({title:o.title,values:(o.values||[]).filter(v=>v!=null&&clean(v)!=='').flatMap((v,i)=>split(i===0?bold:normal,v,i===0?13:10,cw-28,i===0).map(text=>({text,primary:i===0})))}));
  const ph=44+Math.max(...content.map(o=>o.values.reduce((h,v)=>h+(v.primary?18:14),0)));
  if(ph>H-210){for(const party of parties){await line(party.title,{strong:true});for(const v of party.values||[])if(v)await line(v);}}
  else{if(y-ph<65)await next();for(let i=0;i<2;i++){const x=M+i*(cw+gap),o=content[i];page.drawRectangle({x,y:y-ph,width:cw,height:ph,color:panel,borderColor:lineColor,borderWidth:.6});page.drawRectangle({x,y:y-3,width:cw,height:3,color:i===0?red:dark});await draw(pdf,page,bold,o.title,x+14,y-20,9,muted,true);let yy=y-40;for(const v of o.values){await draw(pdf,page,v.primary?bold:normal,v.text,x+14,yy,v.primary?13:10,ink,v.primary);yy-=v.primary?18:14;}}y-=ph+22;}
  for(const [k,v] of invoiceCard.details||[])if(v)await line(k+'  ·  '+v,{size:10,color:muted});y-=9;
  const co=invoiceCard.concept,labels=invoiceCard.labels,cols=[W-2*M-315,105,105,105],headers=[co.label,labels.base,labels.vat,labels.total];
  const renderHead=async()=>{if(y<100)await next();page.drawRectangle({x:M,y:y-28,width:W-2*M,height:28,color:dark});let x=M;for(let i=0;i<4;i++){await draw(pdf,page,bold,headers[i],x+9,y-18,9,white,true);x+=cols[i]}y-=28;};
  await renderHead();
  const conceptLines=split(normal,co.value||'—',11,cols[0]-18,false);let start=0;
  while(start<conceptLines.length){if(y<85){await next();await renderHead();}const count=Math.min(conceptLines.length-start,Math.max(1,Math.floor((y-68)/15)));const rh=20+count*15;page.drawRectangle({x:M,y:y-rh,width:W-2*M,height:rh,color:panel,borderWidth:.5,borderColor:lineColor});
   for(let j=0;j<count;j++)await draw(pdf,page,normal,conceptLines[start+j],M+9,y-18-j*15,11);if(start===0){let x=M+cols[0];for(const v of [co.base,co.vat,co.total]){await draw(pdf,page,bold,v,x+9,y-18,11,ink,true);x+=105;}}start+=count;y-=rh;
  }
  y-=28;if(y<190)await next();const bx=W-M-250;
  for(const [label,value] of [[labels.base,co.base],[labels.vat,co.vat]]){await draw(pdf,page,normal,label,bx+10,y-5,10,muted);await draw(pdf,page,bold,value,W-M-10-width(bold,value,11,true),y-5,11,ink,true);y-=26;}
  page.drawRectangle({x:bx,y:y-65,width:250,height:65,color:dark});page.drawRectangle({x:bx,y:y-65,width:4,height:65,color:red});await draw(pdf,page,bold,labels.total,bx+17,y-18,10,color(.8,.83,.88),true);await draw(pdf,page,bold,co.total,W-M-16-width(bold,co.total,25,true),y-48,25,white,true);y-=90;
  if(invoiceCard.notes){await line(labels.notes,{size:9,strong:true,color:muted});await line(invoiceCard.notes,{size:10});}
 }
 if(documentCard){
  const total=clean(documentCard.total);if(total){page.drawRectangle({x:M,y:y-75,width:W-2*M,height:75,color:dark});page.drawRectangle({x:M,y:y-75,width:5,height:75,color:red});await draw(pdf,page,bold,documentCard.label||'TOTAL',M+20,y-25,12,color(.76,.80,.85),true);await draw(pdf,page,bold,total,Math.max(M+20,W-M-20-width(bold,total,29,true)),y-53,29,white,true);y-=93;}
  const fields=(documentCard.fields??[]).filter(([,v])=>v!=null&&clean(v)!=='');const gap=10,cw=(W-2*M-gap)/2;
  for(let i=0;i<fields.length;i+=2){const pair=fields.slice(i,i+2),wrapped=pair.map(([k,v])=>({k:split(bold,k,8,cw-24,true),v:split(normal,v,11,cw-24,false)}));const rh=Math.max(...wrapped.map(o=>o.k.length*12+o.v.length*16+26));
   if(y-rh<65&&rh<H-200)await next();
   if(rh>H-200){for(const [k,v] of pair){await line(k,{size:9,strong:true,color:muted});await line(v,{size:11});}continue;}
   for(let j=0;j<wrapped.length;j++){const x=M+j*(cw+gap),o=wrapped[j];page.drawRectangle({x,y:y-rh,width:cw,height:rh,color:panel,borderColor:lineColor,borderWidth:.6});let yy=y-15;for(const k of o.k){await draw(pdf,page,bold,k.toUpperCase(),x+12,yy,8,muted,true);yy-=12;}yy-=4;for(const v of o.v){await draw(pdf,page,normal,v,x+12,yy,11,ink);yy-=16;}}
   y-=rh+gap;
  }y-=8;if(documentCard.notes){await line(documentCard.notesLabel||'',{size:9,strong:true,color:muted});await line(documentCard.notes,{size:10});}
 }
 if(summary.length){
  const gap=10,cw=(W-2*M-gap)/2;
  for(let i=0;i<summary.length;i+=2){const pair=summary.slice(i,i+2),labels=pair.map(([a])=>split(normal,a,9,cw-24,false));const h=42+Math.max(...labels.map(x=>x.length))*12;if(y-h<65)await next();
   for(let j=0;j<pair.length;j++){const x=M+j*(cw+gap);page.drawRectangle({x,y:y-h,width:cw,height:h,color:panel,borderColor:lineColor,borderWidth:.6});let yy=y-16;for(const l of labels[j]){await draw(pdf,page,normal,l,x+12,yy,9,muted);yy-=12;}await draw(pdf,page,bold,pair[j][1],x+12,yy-11,17,ink,true);}y-=h+gap;
  }
 }
 const finiteBars=bars.filter(x=>num(x[1])!==null&&num(x[1])>=0),max=Math.max(1,...finiteBars.map(x=>num(x[1])));
 for(const [label,value,formatted] of finiteBars){if(y<95)await next();await line(label+': '+clean(formatted),{size:9});page.drawRectangle({x:M,y:y-3,width:W-2*M,height:8,color:pale});const w=(W-2*M)*Number(value)/max;if(w>0)page.drawRectangle({x:M,y:y-3,width:w,height:8,color:accent});y-=15;}
 for(const section of sections){if(section.title)await line(section.title,{size:13,strong:true});for(const [a,b] of section.fields??[])if(b!=null&&clean(b)!=='')await line(a+': '+clean(b));y-=8;}
 if(tableHeaders.length){const count=tableHeaders.length;const widths=Array.isArray(tableKeys)&&tableKeys.length===count?tableKeys.map(k=>(W-2*M)*k/tableKeys.reduce((a,b)=>a+b,0)):tableHeaders.map(()=>((W-2*M)/count));
 const header=async()=>{if(y<95)await next();const lines=tableHeaders.map((v,i)=>split(bold,v,8,widths[i]-9,true));const h=Math.max(...lines.map(a=>a.length))*12+8;page.drawRectangle({x:M,y:y-h+8,width:W-2*M,height:h,color:dark});let x=M;for(let i=0;i<count;i++){for(let j=0;j<lines[i].length;j++)await draw(pdf,page,bold,lines[i][j],x+4,y-j*12,8,white,true);x+=widths[i]}y-=h;};
 await header();for(const row of rows){const cells=row.map((v,i)=>split(normal,v,8,widths[i]-9,false));const maxLines=Math.max(...cells.map(a=>a.length));let start=0;while(start<maxLines){if(y<85){await next();await header();}const available=Math.max(1,Math.floor((y-60)/12));const countLines=Math.min(maxLines-start,available);let x=M;for(let i=0;i<count;i++){for(let j=0;j<countLines;j++){const v=cells[i][start+j];if(v)await draw(pdf,page,normal,v,x+4,y-j*12,8)}x+=widths[i]}y-=countLines*12+6;page.drawLine({start:{x:M,y:y+4},end:{x:W-M,y:y+4},thickness:.35,color:pale});start+=countLines;}}}
 const pages=pdf.getPages();for(let i=0;i<pages.length;i++){const p=pages[i];p.drawLine({start:{x:M,y:45},end:{x:W-M,y:45},color:lineColor,thickness:.8});await draw(pdf,p,normal,'KOMBAX',M,27,8,muted);const count=(i+1)+' / '+pages.length;await draw(pdf,p,normal,count,W-M-width(normal,count,8,false),27,8,muted);}
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
export async function downloadFinancePdf(input,filename,assertContext=()=>{}){assertContext();const blob=await financePdf(input);assertContext();const url=URL.createObjectURL(blob),a=document.createElement('a');a.download=filename.replace(/[^\w.-]/g,'_').slice(0,120);a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
