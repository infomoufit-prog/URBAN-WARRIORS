import {qrMatrix} from '../modules/kombax-event-visuals.js';
import {familyCardCopy as C} from '../i18n/family-card-copy.js';
export const familyToken=value=>typeof value==='string'&&/^KX-FAMILY-[0-9a-f]{64}$/.test(value);
export const FAMILY_DEMO_TOKEN='KX-DEMO-FAMILY-NOT-VALID';
const mm=x=>x*72/25.4;
function line(ctx,text,x,y,w,max=28){ctx.textBaseline='top';ctx.font='700 '+max+'px Arial,sans-serif';while(ctx.measureText(String(text)).width>w&&max>14){ctx.font='700 '+(--max)+'px Arial,sans-serif';}let v=String(text);while(v.length&&ctx.measureText(v).width>w)v=v.slice(0,-1);ctx.fillText(v!==String(text)?v.slice(0,-1)+'…':v,x,y);}
export function familyCardCanvas(card,{token=null,demo=false}={}){
 if(demo?card?.state!=='demo'||token&&token!==FAMILY_DEMO_TOKEN:card?.state!=='active'||token&&!familyToken(token))throw Error('FAMILY_CARD_SCOPE');
 const c=document.createElement('canvas');c.width=856;c.height=540;const ctx=c.getContext('2d',{alpha:false});
 const gradient=ctx.createLinearGradient(0,0,856,540);gradient.addColorStop(0,'#062b38');gradient.addColorStop(1,'#0b5867');ctx.fillStyle=gradient;ctx.fillRect(0,0,856,540);
 ctx.fillStyle='#2bb3bf';ctx.fillRect(0,0,856,10);ctx.strokeStyle='#4b9ca4';ctx.lineWidth=2;ctx.strokeRect(16,16,824,508);
 ctx.fillStyle='#dcf8fa';line(ctx,'KOMBAX',36,34,400,35);ctx.fillStyle='#b4dade';line(ctx,C('title'),36,84,770,30);
 ctx.fillStyle='#fff';line(ctx,card.club_name,36,151,token?555:790,27);line(ctx,card.holder_name,36,215,token?555:790,42);
 ctx.fillStyle='#b8e3e3';line(ctx,demo?C('demo'):C('active'),36,306,token?555:790,23);
 if(token){const m=qrMatrix(token),side=m.length+8,u=220/side,x=600,y=173;ctx.fillStyle='#fff';ctx.fillRect(x,y,220,220);ctx.fillStyle='#000';for(let r=0;r<m.length;r++)for(let k=0;k<m.length;k++)if(m[r][k])ctx.fillRect(x+(k+4)*u,y+(r+4)*u,u+.05,u+.05);}
 ctx.fillStyle=demo?'#a22235':'#103842';ctx.fillRect(24,436,808,73);ctx.fillStyle='#fff';line(ctx,demo?C('demo'):C('title'),40,452,775,26);
 return c;
}
export async function familyCardPdf(card,options={},assertCurrent=()=>true){
 if(!assertCurrent())throw Error('FAMILY_CARD_SCOPE');
 const canvas=familyCardCanvas(card,options);
 try{const {PDFDocument}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');if(!assertCurrent())throw Error('FAMILY_CARD_SCOPE');
 const doc=await PDFDocument.create();doc.setTitle('KOMBAX');doc.setProducer('KOMBAX');const page=doc.addPage([mm(210),mm(297)]),img=await doc.embedPng(canvas.toDataURL('image/png'));page.drawImage(img,{x:mm((210-85.6)/2),y:mm(297-34-54),width:mm(85.6),height:mm(54)});const result=new Blob([await doc.save()],{type:'application/pdf'});if(!assertCurrent())throw Error('FAMILY_CARD_SCOPE');return result;}finally{canvas.width=0;canvas.height=0;}
}
