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
 c.width=w*scale;c.height=Math.ceil(height*scale);const ctx=c.getContext('2d');ctx.scale(scale,scale);ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif';ctx.fillStyle='rgb('+[color.red,color.green,color.blue].map(v=>Math.max(0,Math.min(255,Math.round(v*255)))).join(',')+')';ctx.textBaseline='alphabetic';ctx.fillText(text,1,size);
 const img=await pdf.embedPng(c.toDataURL('image/png'));page.drawImage(img,{x,y:y-size*.35,width:w,height});
}
// The club identity is supplied by the already-authorized record or active club.
export function documentBrandLogo(value){
 if(typeof value!=='string'||!value.trim()||typeof location==='undefined')return '';
 try{const u=new URL(value,location.href);if(u.username||u.password||u.hash||u.search)return '';
  if(u.origin===location.origin&&u.pathname.startsWith('/assets/'))return u.href;
  if(u.origin==='https://poggsobhtutbuagjiydc.supabase.co'&&u.pathname.startsWith('/storage/v1/object/public/'))return u.href;
 }catch{}return '';
}
async function brandImage(pdf,value,{fallback=true,max=400}={}){
 if(typeof document==='undefined'||typeof createImageBitmap==='undefined')return null;
 const candidates=[documentBrandLogo(value),fallback?documentBrandLogo('/assets/kombax-symbol.png'):''].filter(Boolean);
 for(const url of new Set(candidates))try{
  const response=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(4500)});
  if(!response.ok||Number(response.headers.get('content-length'))>8*1024*1024)continue;
  const bytes=await response.blob();if(!['image/png','image/jpeg','image/webp','image/avif'].includes(bytes.type)||bytes.size>8*1024*1024)continue;
  const image=await createImageBitmap(bytes);try{const scale=Math.min(1,max/Math.max(image.width,image.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(image.width*scale));c.height=Math.max(1,Math.round(image.height*scale));c.getContext('2d').drawImage(image,0,0,c.width,c.height);return await pdf.embedPng(c.toDataURL('image/png'));}finally{image.close();}
 }catch{}return null;
}
export async function artworkImage(pdf,url,bytes,max=400){if(bytes instanceof Uint8Array&&bytes.length<=2*1024*1024){try{return await pdf.embedPng(bytes)}catch{}}return brandImage(pdf,url,{fallback:false,max});}
export function containImage(page,image,x,y,w,h){if(!image)return;const s=Math.min(w/image.width,h/image.height),ww=image.width*s,hh=image.height*s;page.drawImage(image,{x:x+(w-ww)/2,y:y+(h-hh)/2,width:ww,height:hh});}
export const pdfLayoutText={draw,split,width,clean,color};
async function eventReceiptRail(pdf,normal,bold,logo,{title,subtitle='',notice='',brand=null,documentCard,banner,partners=[]}){
 const w=595.28,h=419.53,l=181,x=l+19,right=w-20,body=right-x,dark=color(.045,.065,.095),gold=color(.86,.67,.29),white=color(1,1,1),paleFill=color(.96,.97,.98),stroke=color(.87,.89,.92);
 let page,y;const add=async()=>{page=pdf.addPage([w,h]);page.drawRectangle({x:0,y:0,width:l,height:h,color:dark});page.drawRectangle({x:0,y:h-6,width:w,height:6,color:gold});[logo,...partners].filter(Boolean).slice(0,3).forEach((im,i)=>{page.drawRectangle({x:18+i*47,y:h-59,width:41,height:41,color:white});containImage(page,im,20+i*47,h-57,37,37)});containImage(page,banner,15,h-157,l-30,87);let a=h-178;for(const value of split(bold,brand?.name||'KOMBAX',12,l-36,true).slice(0,3)){await draw(pdf,page,bold,value,19,a,12,white,true);a-=15;}if(documentCard.total){await draw(pdf,page,bold,documentCard.label||'TOTAL',19,123,8,gold,true);await draw(pdf,page,bold,documentCard.total,19,91,23,white,true);}await draw(pdf,page,normal,'KOMBAX · EVENTS',19,19,8,gold);y=h-34;for(const part of split(bold,title,17,body,true).slice(0,3)){await draw(pdf,page,bold,part,x,y,17,ink,true);y-=20;}if(subtitle){for(const part of split(normal,subtitle,9,body,false).slice(0,2)){await draw(pdf,page,normal,part,x,y,9,muted);y-=12;}}y-=8;};
 const textBlock=async(v,size=9,strong=false)=>{const f=strong?bold:normal;for(const p of split(f,v,size,body,strong)){if(y<42)await add();await draw(pdf,page,f,p,x,y,size,strong?ink:muted,strong);y-=size+4;}};
 await add();if(notice)await textBlock(notice,8,true);
 const fields=(documentCard.fields||[]).filter(([,v])=>v!=null&&clean(v));const gap=9,cw=(body-gap)/2;
 for(let i=0;i<fields.length;i+=2){const arr=fields.slice(i,i+2).map(([k,v])=>({k:split(bold,k,8,cw-12,true),v:split(normal,v,10,cw-12,false)}));const rh=Math.max(...arr.map(o=>o.k.length*10+o.v.length*13+10));if(rh>h-125){for(const [k,v] of fields.slice(i,i+2)){await textBlock(k,8,true);await textBlock(v,10);}continue;}if(y-rh<43)await add();for(let j=0;j<arr.length;j++){const left=x+j*(cw+gap),o=arr[j];let p=y-10;for(const k of o.k){await draw(pdf,page,bold,k,left,p,8,muted,true);p-=10}for(const v of o.v){await draw(pdf,page,normal,v,left,p-2,10,ink);p-=13;}page.drawLine({start:{x:left,y:y-rh},end:{x:left+cw,y:y-rh},color:stroke,thickness:.6});}y-=rh+6;}
 if(documentCard.total){if(y<96)await add();page.drawRectangle({x,y:y-47,width:body,height:47,color:paleFill,borderColor:stroke,borderWidth:.7});await draw(pdf,page,bold,documentCard.label||'TOTAL',x+9,y-14,9,muted,true);await draw(pdf,page,bold,documentCard.total,right-9-width(bold,documentCard.total,23,true),y-37,23,ink,true);y-=57;}
 if(documentCard.notes)await textBlock(documentCard.notes,8,false);for(const [i,p] of pdf.getPages().entries())await draw(pdf,p,normal,(i+1)+' / '+pdf.getPageCount(),w-42,14,7,muted);return new Blob([await pdf.save()],{type:'application/pdf'});
}
// A5 landscape (210 x 148 mm) for receipts; invoices and reports remain A4 portrait.
async function receiptLandscape(pdf,normal,bold,logo,{title,subtitle='',notice='',brand=null,documentCard}){
 const w=595.28,h=419.53,m=27,red=documentCard.products?.length?color(.26,.72,.84):color(.82,.055,.12),dark=color(.06,.08,.105),white=color(1,1,1),paleFill=color(.97,.98,.99),stroke=color(.87,.89,.92);
 let page,y;
 const add=async()=>{
  page=pdf.addPage([w,h]);page.drawRectangle({x:0,y:h-82,width:w,height:82,color:dark});page.drawRectangle({x:0,y:h-6,width:w,height:6,color:red});
  const tx=logo?m+55:m;
  if(logo){page.drawRectangle({x:m-3,y:h-71,width:49,height:49,color:white});const factor=Math.min(43/logo.width,43/logo.height);page.drawImage(logo,{x:m+(43-logo.width*factor)/2,y:h-68+(43-logo.height*factor)/2,width:logo.width*factor,height:logo.height*factor});}
  await draw(pdf,page,bold,'KOMBAX',tx,h-29,9,color(.78,.82,.87),true);
  let bn=h-45;for(const part of split(bold,brand?.name||'KOMBAX',13,275-(tx-m),true).slice(0,2)){await draw(pdf,page,bold,part,tx,bn,13,white,true);bn-=15;}
  let ry=h-35;for(const part of split(bold,title,15,230,true)){await draw(pdf,page,bold,part,w-m-width(bold,part,15,true),ry,15,white,true);ry-=18;}
  if(subtitle){for(const part of split(normal,subtitle,10,230,false).slice(0,2)){await draw(pdf,page,normal,part,w-m-width(normal,part,10,false),ry,10,color(.8,.83,.88));ry-=12;}}
  page.drawLine({start:{x:m,y:h-84},end:{x:w-m,y:h-84},color:red,thickness:1});y=h-99;
 };
 const localLine=async(v,size=10,strong=false)=>{const font=strong?bold:normal;for(const part of split(font,v,size,w-2*m,strong)){if(y<52)await add();await draw(pdf,page,font,part,m,y,size,strong?ink:muted,strong);y-=size+4;}};
 await add();if(notice)await localLine(notice,8,true);
 const total=clean(documentCard.total);if(total){page.drawRectangle({x:m,y:y-46,width:w-2*m,height:46,color:paleFill,borderColor:stroke,borderWidth:.7});page.drawRectangle({x:m,y:y-46,width:5,height:46,color:red});await draw(pdf,page,bold,documentCard.label||'TOTAL',m+14,y-28,12,muted,true);await draw(pdf,page,bold,total,Math.max(m+14,w-m-14-width(bold,total,25,true)),y-31,25,ink,true);y-=56;}
 const brandWrap=split(bold,brand?.name||'KOMBAX',13,275-(logo?55:0),true);const fields=[...(brandWrap.length>2?[[documentCard.issuerLabel||'KOMBAX',brand?.name]]:[]),...(documentCard.fields??[])].filter(([,v])=>v!=null&&clean(v)!=='');const gap=7,cw=(w-2*m-2*gap)/3;
 for(let i=0;i<fields.length;i+=3){const items=fields.slice(i,i+3),wrapped=items.map(([k,v])=>({k:split(bold,clean(k).toUpperCase(),7,cw-16,true),v:split(normal,v,9.5,cw-16,false)}));const rh=Math.max(...wrapped.map(o=>o.k.length*9+o.v.length*13+14));
  if(rh>h-145){for(const [k,v] of items){await localLine(k,8,true);await localLine(v,10);}continue;}
  if(y-rh<45)await add();for(let j=0;j<items.length;j++){const x=m+j*(cw+gap),o=wrapped[j];page.drawRectangle({x,y:y-rh,width:cw,height:rh,color:paleFill,borderColor:stroke,borderWidth:.55});let yy=y-11;for(const k of o.k){await draw(pdf,page,bold,k,x+8,yy,7,muted,true);yy-=9;}for(const v of o.v){await draw(pdf,page,normal,v,x+8,yy-2,9.5,ink);yy-=13;}}y-=rh+gap;
 }
 for(const item of documentCard.products||[]){const im=await artworkImage(pdf,item.image,item.imageBytes,160),rh=43;if(y-rh<47)await add();page.drawRectangle({x:m,y:y-rh,width:w-2*m,height:rh,color:paleFill,borderColor:stroke,borderWidth:.55});if(im)containImage(page,im,m+5,y-rh+4,35,35);const tx=m+(im?48:9);let yy=y-14;for(const ln of split(bold,item.name,9,w-m-tx-120,true).slice(0,2)){await draw(pdf,page,bold,ln,tx,yy,9,ink,true);yy-=11;}await draw(pdf,page,normal,split(normal,item.detail||'',8,w-m-tx-120,false)[0]||'',tx,y-rh+6,8,muted);await draw(pdf,page,bold,item.total||'',w-m-9-width(bold,item.total||'',11,true),y-23,11,ink,true);y-=rh+6;}
 if(documentCard.notes){y-=5;await localLine(documentCard.notesLabel||'',8,true);await localLine(documentCard.notes,9);}
 for(const [i,p] of pdf.getPages().entries()){p.drawLine({start:{x:m,y:28},end:{x:w-m,y:28},color:stroke,thickness:.6});await draw(pdf,p,normal,'KOMBAX',m,15,7,muted);const count=(i+1)+' / '+pdf.getPageCount();await draw(pdf,p,normal,count,w-m-width(normal,count,7,false),15,7,muted);}
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
// Club receipts use their own A5 horizontal layout. Unlike the browser HTML
// receipt, this is a fixed physical page and the same bytes feed preview/download/print.
// Keep Showcase/Event artwork and all A4 reports and invoices on their existing renderers.
async function clubReceiptLandscape(pdf,normal,bold,logo,{title,subtitle='',notice='',brand=null,documentCard}){
 const w=595.28,h=419.53,l=164,x=l+18,right=w-19,body=right-x,rail=l-34;
 const dark=color(.065,.085,.12),darkPanel=color(.12,.15,.20),white=color(1,1,1),paper=color(.985,.989,.995),red=color(.82,.055,.12),dim=color(.72,.77,.83),stroke=color(.87,.89,.92);
 const issuer=clean(brand?.name||'KOMBAX'),heading=clean(title),reference=clean(subtitle),total=clean(documentCard.total);
 const headLines=split(bold,heading,18,body,true),refLines=split(normal,reference,10,body,false),issuerLines=split(bold,issuer,13,rail,true);
 let page,y;
 async function next(){
  page=pdf.addPage([w,h]);
  page.drawRectangle({x:0,y:0,width:w,height:h,color:paper});
  page.drawRectangle({x:0,y:0,width:l,height:h,color:dark});
  page.drawRectangle({x:0,y:h-6,width:w,height:6,color:red});
  page.drawRectangle({x:17,y:h-86,width:57,height:57,color:white});
  if(logo)containImage(page,logo,21,h-82,49,49);
  if(!logo){await draw(pdf,page,bold,'KX',31,h-63,19,dark,true);}
  await draw(pdf,page,bold,'KOMBAX',17,h-104,9,dim,true);
  let iy=h-126;
  for(const line of issuerLines.slice(0,4)){await draw(pdf,page,bold,line,17,iy,13,white,true);iy-=16;}
  if(total){
   page.drawRectangle({x:12,y:94,width:l-24,height:107,color:darkPanel});
   page.drawRectangle({x:12,y:94,width:4,height:107,color:red});
   let ty=181;
   for(const line of split(bold,documentCard.label||'TOTAL',9,rail,true).slice(0,3)){await draw(pdf,page,bold,line,22,ty,9,dim,true);ty-=12;}
   let size=25;while(size>14&&width(bold,total,size,true)>rail-6)size--;
   const parts=split(bold,total,size,rail-6,true);let yy=131;
   for(const line of parts){await draw(pdf,page,bold,line,22,yy,size,white,true);yy-=size+3;}
  }
  await draw(pdf,page,bold,'KOMBAX',17,20,8,dim,true);
  y=h-30;
  for(const line of headLines.slice(0,2)){await draw(pdf,page,bold,line,x,y,18,ink,true);y-=21;}
  for(const line of refLines.slice(0,2)){if(line){await draw(pdf,page,normal,line,x,y,10,muted);y-=12;}}
  page.drawLine({start:{x,y:y-3},end:{x:right,y:y-3},color:red,thickness:1.2});y-=15;
 }
 async function textBlock(value,size=9,strong=false){
  const f=strong?bold:normal;for(const line of split(f,value,size,body,strong)){if(y<size+38)await next();await draw(pdf,page,f,line,x,y,size,strong?ink:muted,strong);y-=size+4;}
 }
 await next();
 if(notice)await textBlock(notice,8,true);
 if(documentCard.status)await textBlock(documentCard.status,10,true);
 // Long header values remain recoverable in the body rather than being clipped.
 if(issuerLines.length>4)await textBlock(issuer,11,true);
 if(headLines.length>2)await textBlock(heading,12,true);
 if(refLines.length>2)await textBlock(reference,10,false);
 const fields=(documentCard.fields??[]).filter(([,v])=>v!=null&&clean(v)!=='');
 const gap=8,cw=(body-gap)/2;
 for(let i=0;i<fields.length;i+=2){
  const pair=fields.slice(i,i+2),wrapped=pair.map(([k,v])=>({k:split(bold,k,8,cw-16,true),v:split(normal,v,10,cw-16,false)}));
  const rh=Math.max(...wrapped.map(o=>o.k.length*10+o.v.length*13+13));
  // Oversized data continues naturally on subsequent A5 pages, never silently truncated.
  if(rh>h-129){for(const [k,v] of pair){await textBlock(k,8,true);await textBlock(v,10,false);y-=2;}continue;}
  if(y-rh<33)await next();
  if(y-rh<33){for(const [k,v] of pair){await textBlock(k,8,true);await textBlock(v,10,false);y-=2;}continue;}
  for(const [j,o] of wrapped.entries()){
   const left=x+j*(cw+gap);
   page.drawRectangle({x:left,y:y-rh,width:cw,height:rh,color:white,borderColor:stroke,borderWidth:.55});
   let yy=y-11;
   for(const line of o.k){await draw(pdf,page,bold,line,left+8,yy,8,muted,true);yy-=10;}
   for(const line of o.v){await draw(pdf,page,normal,line,left+8,yy-2,10,ink);yy-=13;}
  }y-=rh+6;
 }
 if(documentCard.notes){y-=3;await textBlock(documentCard.notesLabel||'',8,true);await textBlock(documentCard.notes,9);}
 for(const [i,p] of pdf.getPages().entries()){
  p.drawLine({start:{x,y:24},end:{x:right,y:24},color:stroke,thickness:.55});
  const count=(i+1)+' / '+pdf.getPageCount();await draw(pdf,p,normal,count,right-width(normal,count,8,false),12,8,muted);
 }
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
export async function financePdf({title,subtitle='',notice='',provenance='',sections=[],summary=[],bars=[],rows=[],tableHeaders=[],tableKeys=[],cover=false,brand=null,documentCard=null,invoiceCard=null,footer=true}){
 const {PDFDocument,StandardFonts}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
 const pdf=await PDFDocument.create();pdf.setTitle(clean(title));pdf.setProducer('KOMBAX');const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const dark=color(.06,.08,.105),white=color(1,1,1),red=brand?.banner?color(.86,.67,.29):invoiceCard?.lines?.some(x=>x.image||x.imageBytes)?color(.26,.72,.84):color(.82,.055,.12),lineColor=color(.87,.89,.92), panel=color(.97,.98,.99);
 const logo=brand?(await artworkImage(pdf,brand.logo,brand.logoBytes)||await brandImage(pdf,brand.logo)):null;
 const banner=brand?await artworkImage(pdf,brand.banner,brand.bannerBytes,800):null,partners=[];for(const [i,url] of (brand?.logos||[]).slice(0,4).entries()){const art=await artworkImage(pdf,typeof url==='string'?url:url?.logo||url?.logo_url,brand?.partnerLogoBytes?.[i],200);if(art)partners.push(art);}
 if(documentCard&&!invoiceCard&&documentCard.layout==='club-receipt')return clubReceiptLandscape(pdf,normal,bold,logo,{title,subtitle,notice,brand,documentCard});
 if(documentCard&&!invoiceCard&&banner)return eventReceiptRail(pdf,normal,bold,logo,{title,subtitle,notice,brand,documentCard,banner,partners});
 if(documentCard&&!invoiceCard)return receiptLandscape(pdf,normal,bold,logo,{title,subtitle,notice,brand,documentCard});
 let page,y;
 async function next(){
  page=pdf.addPage([W,H]);page.drawRectangle({x:0,y:H-99,width:W,height:99,color:dark});page.drawRectangle({x:0,y:H-7,width:W,height:7,color:red});
  const tx=banner&&partners.length?M+123:logo?M+68:M;
  if(logo){page.drawRectangle({x:M-3,y:H-88,width:60,height:60,color:white});const factor=Math.min(54/logo.width,54/logo.height);page.drawImage(logo,{x:M+(54-logo.width*factor)/2,y:H-85+(54-logo.height*factor)/2,width:logo.width*factor,height:logo.height*factor});}
  await draw(pdf,page,bold,'KOMBAX',tx,H-36,10,color(.78,.82,.87),true);
  const label=brand?.name||'KOMBAX';let by=H-57;for(const part of split(bold,label,16,banner?Math.max(125,318-tx):W-M-tx,true).slice(0,2)){await draw(pdf,page,bold,part,tx,by,16,white,true);by-=19;}
  if(banner){containImage(page,banner,330,H-85,220,69);if(partners[0]){page.drawRectangle({x:M+65,y:H-88,width:52,height:60,color:white});containImage(page,partners[0],M+68,H-85,46,54);}partners.slice(1,3).forEach((im,i)=>{page.drawRectangle({x:305+i*16,y:H-92,width:15,height:15,color:white});containImage(page,im,306+i*16,H-91,13,13);});}
  page.drawLine({start:{x:M,y:H-101},end:{x:W-M,y:H-101},color:red,thickness:1});y=H-127;
 }
 async function line(text,{size=10,strong=false,color=ink,indent=0}={}){const f=strong?bold:normal;for(const part of split(f,text,size,W-2*M-indent,strong)){if(y<60)await next();await draw(pdf,page,f,part,M+indent,y,size,color,strong);y-=size+5;}}
 if(cover){
  await next();
  page.drawRectangle({x:M,y:H-405,width:W-2*M,height:278,color:dark});
  page.drawRectangle({x:M+24,y:H-167,width:78,height:5,color:red});
  y=H-208;for(const part of split(bold,title,28,W-2*M-48,true)){await draw(pdf,page,bold,part,M+24,y,28,white,true);y-=34;}
  if(subtitle)for(const part of split(normal,subtitle,12,W-2*M-48,false)){await draw(pdf,page,normal,part,M+24,y,12,color(.8,.83,.88));y-=18;}
  if(summary.length&&y>H-310){const blocks=summary.slice(0,2),cw=(W-2*M-60)/2;for(let i=0;i<blocks.length;i++){const x=M+24+i*(cw+12),[k,v]=blocks[i];page.drawRectangle({x,y:H-376,width:cw,height:65,color:color(.14,.19,.25),borderColor:color(.25,.31,.38),borderWidth:.6});page.drawRectangle({x,y:H-376,width:3,height:65,color:i===0?accent:red});let ky=H-328;for(const label of split(normal,k,8,cw-23,false).slice(0,2)){await draw(pdf,page,normal,label,x+12,ky,8,color(.82,.86,.91));ky-=10;}await draw(pdf,page,bold,v,x+12,H-361,16,white,true);}}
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
  else{if(y-ph<65)await next();for(let i=0;i<2;i++){const x=M+i*(cw+gap),o=content[i];page.drawRectangle({x,y:y-ph,width:cw,height:ph,color:panel,borderColor:lineColor,borderWidth:.6});page.drawRectangle({x,y:y-3,width:cw,height:3,color:i===0?red:dark});await draw(pdf,page,bold,o.title,x+14,y-20,9,muted,true);let yy=y-40;for(const v of o.values){await draw(pdf,page,v.primary?bold:normal,v.text,x+14,yy,v.primary?13:10,ink,v.primary);yy-=v.primary?18:14;}}y-=ph+16;}
  for(const [k,v] of invoiceCard.details||[])if(v)await line(k+'  ·  '+v,{size:10,color:muted});y-=9;
  const labels=invoiceCard.labels,totals=invoiceCard.totals,cols=[W-2*M-315,105,105,105],headers=[labels.concept,labels.base,labels.vat,labels.total];
  const renderHead=async()=>{if(y<100)await next();page.drawRectangle({x:M,y:y-28,width:W-2*M,height:28,color:dark});let x=M;for(let i=0;i<4;i++){await draw(pdf,page,bold,headers[i],x+9,y-18,9,white,true);x+=cols[i]}y-=28;};
  await renderHead();
  for(const [ri,co] of invoiceCard.lines.entries()){
   const im=await artworkImage(pdf,co.image,co.imageBytes,160),offset=im?38:0;const conceptLines=split(normal,co.value||'—',11,cols[0]-18-offset,false);let start=0;
   while(start<conceptLines.length){if(y<115){await next();await renderHead();}const count=Math.min(conceptLines.length-start,Math.max(1,Math.floor((y-85)/15)));const rh=Math.max(36,16+count*14);page.drawRectangle({x:M,y:y-rh,width:W-2*M,height:rh,color:ri%2===0?panel:white,borderWidth:.5,borderColor:lineColor});
    if(im&&start===0)containImage(page,im,M+5,y-rh+4,31,Math.min(31,rh-8));for(let j=0;j<count;j++)await draw(pdf,page,normal,conceptLines[start+j],M+9+offset,y-17-j*14,10.5);if(start===0){let x=M+cols[0];for(const v of [co.base,co.vat,co.total]){await draw(pdf,page,bold,v,x+9,y-18,11,ink,true);x+=105;}if(co.rate)await draw(pdf,page,normal,co.rate,M+cols[0]+105+9,y-29,8,muted);}start+=count;y-=rh;
   }
  }
  y-=18;if(y<160)await next();const bx=W-M-250;
  for(const [label,value] of [[labels.base,totals.base],[labels.vat,totals.vat]]){await draw(pdf,page,normal,label,bx+10,y-5,10,muted);await draw(pdf,page,bold,value,W-M-10-width(bold,value,11,true),y-5,11,ink,true);y-=22;}
  page.drawRectangle({x:bx,y:y-55,width:250,height:55,color:dark});page.drawRectangle({x:bx,y:y-55,width:4,height:55,color:red});await draw(pdf,page,bold,labels.total,bx+17,y-18,10,color(.8,.83,.88),true);await draw(pdf,page,bold,totals.total,W-M-16-width(bold,totals.total,25,true),y-42,25,white,true);y-=75;
  if(invoiceCard.notes){if(y<90)await next();await line(labels.notes,{size:9,strong:true,color:muted});await line(invoiceCard.notes,{size:10});}
 }
 if(summary.length){
  const gap=10,cw=(W-2*M-gap)/2;
  for(let i=0;i<summary.length;i+=2){const pair=summary.slice(i,i+2),labels=pair.map(([a])=>split(normal,a,9,cw-24,false));const h=42+Math.max(...labels.map(x=>x.length))*12;if(y-h<65)await next();
   for(let j=0;j<pair.length;j++){const x=M+j*(cw+gap);page.drawRectangle({x,y:y-h,width:cw,height:h,color:panel,borderColor:lineColor,borderWidth:.6});page.drawRectangle({x,y:y-3,width:cw,height:3,color:[accent,red,color(.22,.37,.57),color(.32,.39,.45)][(i+j)%4]});let yy=y-16;for(const l of labels[j]){await draw(pdf,page,normal,l,x+12,yy,9,muted);yy-=12;}await draw(pdf,page,bold,pair[j][1],x+12,yy-11,17,ink,true);}y-=h+gap;
  }
 }
 const finiteBars=bars.filter(x=>num(x[1])!==null&&num(x[1])>=0),max=Math.max(1,...finiteBars.map(x=>num(x[1]))),barColors=[accent,red,color(.22,.37,.57),color(.52,.38,.68)];
 if(finiteBars.length){const chartW=W-2*M-24;
  for(let i=0;i<finiteBars.length;i++){const [label,value,formatted]=finiteBars[i],labelParts=split(normal,label,8,chartW-135,false),h=19+labelParts.length*11;if(y-h<75)await next();
   page.drawRectangle({x:M,y:y-h,width:W-2*M,height:h,color:i%2===0?panel:white,borderColor:lineColor,borderWidth:.4});let yy=y-10;for(const part of labelParts){await draw(pdf,page,normal,part,M+12,yy,8,muted);yy-=11;}
   await draw(pdf,page,bold,formatted,W-M-12-width(bold,clean(formatted),9,true),y-11,9,ink,true);
   const railY=y-h+6;page.drawRectangle({x:M+12,y:railY,width:chartW,height:5,color:lineColor});for(let tick=1;tick<4;tick++)page.drawLine({start:{x:M+12+chartW*tick/4,y:railY-1},end:{x:M+12+chartW*tick/4,y:railY+6},thickness:.35,color:white});
   const w=chartW*Number(value)/max;if(w>0)page.drawRectangle({x:M+12,y:railY,width:w,height:5,color:barColors[i%barColors.length]});y-=h;
  }y-=18;
 }
 for(const section of sections){if(section.title)await line(section.title,{size:13,strong:true});for(const [a,b] of section.fields??[])if(b!=null&&clean(b)!=='')await line(a+': '+clean(b));y-=8;}
 if(tableHeaders.length){const count=tableHeaders.length;const widths=Array.isArray(tableKeys)&&tableKeys.length===count?tableKeys.map(k=>(W-2*M)*k/tableKeys.reduce((a,b)=>a+b,0)):tableHeaders.map(()=>((W-2*M)/count));
 const header=async()=>{if(y<95)await next();const lines=tableHeaders.map((v,i)=>split(bold,v,8,widths[i]-9,true));const h=Math.max(...lines.map(a=>a.length))*12+8;page.drawRectangle({x:M,y:y-h+8,width:W-2*M,height:h,color:dark});let x=M;for(let i=0;i<count;i++){for(let j=0;j<lines[i].length;j++)await draw(pdf,page,bold,lines[i][j],x+4,y-j*12,8,white,true);x+=widths[i]}y-=h;};
 await header();let rowIndex=0;for(const row of rows){const cells=row.map((v,i)=>split(normal,v,8,widths[i]-9,false));const maxLines=Math.max(...cells.map(a=>a.length));let start=0;while(start<maxLines){if(y<85){await next();await header();}const available=Math.max(1,Math.floor((y-60)/12));const countLines=Math.min(maxLines-start,available);page.drawRectangle({x:M,y:y-countLines*12+2,width:W-2*M,height:countLines*12+6,color:rowIndex%2===0?panel:white});let x=M;for(let i=0;i<count;i++){for(let j=0;j<countLines;j++){const v=cells[i][start+j];if(v)await draw(pdf,page,normal,v,/^[0-9.,\s -]+(?:€|EUR)$/.test(v)?Math.max(x+4,x+widths[i]-5-width(normal,v,8,false)):x+4,y-j*12,8)}x+=widths[i]}y-=countLines*12+6;page.drawLine({start:{x:M,y:y+4},end:{x:W-M,y:y+4},thickness:.35,color:pale});start+=countLines;}rowIndex++;}}
 const pages=pdf.getPages();if(footer)for(let i=0;i<pages.length;i++){const p=pages[i];p.drawLine({start:{x:M,y:45},end:{x:W-M,y:45},color:lineColor,thickness:.8});await draw(pdf,p,normal,'KOMBAX',M,27,8,muted);const count=(i+1)+' / '+pages.length;await draw(pdf,p,normal,count,W-M-width(normal,count,8,false),27,8,muted);}
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
export async function downloadFinancePdf(input,filename,assertContext=()=>{}){assertContext();const blob=await financePdf(input);assertContext();const url=URL.createObjectURL(blob),a=document.createElement('a');a.download=filename.replace(/[^\w.-]/g,'_').slice(0,120);a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
