import {qrMatrix} from '../modules/kombax-event-visuals.js';
import {interclubQr,interclubUuid} from './interclub-rpc-20249.js';
import {interclubIsPreview} from './interclub-availability-20249.js';
import {interclubCopy as C} from '../i18n/interclub-copy-20249.js';
const mm=x=>x*72/25.4;
export async function interclubPassPdf(row,token,assertCurrent=()=>{},art=null){
 assertCurrent();if(!interclubUuid(row?.id)||!interclubQr(token)||row.status!=='valid')throw Error('INTERCLUB_INVALID');
 const canvas=document.createElement('canvas');canvas.width=856;canvas.height=540;const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw Error('INTERCLUB_PDF');
 const text=(s,x,y,max,size,color,bold=false)=>{ctx.font=(bold?'bold ':'')+size+'px Arial,sans-serif';ctx.fillStyle=color;let str=String(s??'');while(ctx.measureText(str).width>max&&str.length>1)str=str.slice(0,-2)+'…';ctx.fillText(str,x,y);};
 try{const gradient=ctx.createLinearGradient(0,0,856,540);gradient.addColorStop(0,'#2e2026');gradient.addColorStop(1,'#11171d');ctx.fillStyle=gradient;ctx.fillRect(0,0,856,540);ctx.fillStyle='#e2323d';ctx.fillRect(0,0,856,9);text('KOMBAX',28,57,230,36,'#fff',true);const contain=(im,x,y,w,h)=>{if(!im)return;const ratio=Math.min(w/im.width,h/im.height),iw=im.width*ratio,ih=im.height*ratio;ctx.drawImage(im,x+(w-iw)/2,y+(h-ih)/2,iw,ih)};for(const [i,im] of (art?.logos||[]).entries())contain(im,265+i*98,19,88,64);contain(art?.cover,586,20,240,157);text(C('title'),28,98,535,24,'#ed9298',true);if(interclubIsPreview()){text(C('previewStamp'),28,505,790,24,'#ffd165',true);}
 text(row.event_name,28,165,545,40,'#fff',true);text(C(row.kind==='club_guest'?'clubGuest':row.kind),28,209,545,27,'#ed9298',true);text(row.label,28,292,545,34,'#fff',true);text(row.event_date,28,337,545,26,'#d7e1ea');text(String(row.id).slice(0,8).toUpperCase(),28,383,545,23,'#d7e1ea');text(C('explain'),28,458,535,20,'#d7e1ea');
 const matrix=qrMatrix(token),side=matrix.length+8,unit=Math.floor(240/side),x=586,y=204;ctx.fillStyle='#fff';ctx.fillRect(x,y,side*unit,side*unit);ctx.fillStyle='#000';for(let i=0;i<matrix.length;i++)for(let j=0;j<matrix.length;j++)if(matrix[i][j])ctx.fillRect(x+(j+4)*unit,y+(i+4)*unit,unit,unit);
 const {PDFDocument}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');assertCurrent();const pdf=await PDFDocument.create();pdf.setTitle('KOMBAX Interclub');pdf.setProducer('KOMBAX');const page=pdf.addPage([mm(210),mm(297)]),image=await pdf.embedPng(canvas.toDataURL('image/png'));assertCurrent();page.drawImage(image,{x:mm((210-85.6)/2),y:mm(297-25-54),width:mm(85.6),height:mm(54)});const result=new Blob([await pdf.save()],{type:'application/pdf'});assertCurrent();return result;
 }finally{canvas.width=0;canvas.height=0;}
}
export async function downloadInterclubPass(row,token,assertCurrent,revalidate,art=null){const blob=await interclubPassPdf(row,token,assertCurrent,art);await revalidate();assertCurrent();const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='KOMBAX-Interclub.pdf';document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}}
