// Local PDF, independent of popup or native print availability. Only the exact
// already-authorized card snapshot and locally sanitized artwork cross this boundary.
import {clubCardIdentificationFields} from './club-card-identification.js';
import {clubCardTemplate,clubCardPalette,clubCardToken} from './club-card-model.js';
import {clubPortraitData} from './club-card-portrait.js';
import {clubCardDemoToken} from './club-card-demo-model.js';
import {clubFederationSeal} from './club-card-federation-seal-model.js';
import {qrMatrix} from '../modules/kombax-event-visuals.js';
import {clubCardCopy as C} from '../i18n/club-card-copy.js';
import {clubCardDemoCopy as D} from '../i18n/club-card-demo-copy.js';
import {clubCardSimpleCopy as S} from '../i18n/club-card-simple-copy.js';
import {clubFederationSealCopy as FS} from '../i18n/club-card-federation-seal-copy.js';
const W=540,H=856,mm=v=>v*72/25.4;
const rasterLogo=v=>typeof v==='string'&&v.length<1400000&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v)?v:'';
function readImage(src){if(!src)return Promise.resolve(null);const img=new Image();img.src=src;return img.decode().then(()=>{if(!img.naturalWidth||!img.naturalHeight)throw Error('CARD_PDF_ART');return img;});}
function fitImage(ctx,img,x,y,w,h,cover=false){if(!img)return;const ratio=(cover?Math.max:Math.min)(w/img.naturalWidth,h/img.naturalHeight),a=img.naturalWidth*ratio,b=img.naturalHeight*ratio;ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(img,x+(w-a)/2,y+(h-b)/2,a,b);ctx.restore();}
function fill(ctx,col,x,y,w,h){ctx.fillStyle=col;ctx.fillRect(x,y,w,h);}
function wrapped(ctx,value,max){const words=String(value??'').trim().split(/\s+/),lines=[];let line='';for(const word of words){if(!word)continue;
 if(ctx.measureText(line?line+' '+word:word).width<=max){line+=(line?' ':'')+word;continue;}
 if(line){lines.push(line);line='';}for(const ch of Array.from(word)){if(line&&ctx.measureText(line+ch).width>max){lines.push(line);line='';}line+=ch;}
 }if(line)lines.push(line);return lines;
}
function text(ctx,value,x,y,width,size,color,{bold=false,max=1,center=false,min=12}={}){
 ctx.textBaseline='top';ctx.textAlign=center?'center':'left';ctx.fillStyle=color;
 let lines=[];for(let n=size;n>=min;n--){size=n;ctx.font=(bold?'700 ':'400 ')+n+'px Arial,sans-serif';lines=wrapped(ctx,value,width);if(lines.length<=max)break;}
 if(lines.length>max){lines=lines.slice(0,max);while(lines[max-1]&&ctx.measureText(lines[max-1]+'…').width>width)lines[max-1]=lines[max-1].slice(0,-1);lines[max-1]+='…';}
 lines.forEach((v,i)=>ctx.fillText(v,center?x+width/2:x,y+i*size*1.17));return lines.length*size*1.17;
}
function qr(ctx,token,x,y,size){const matrix=qrMatrix(token),side=matrix.length+8,unit=size/side;fill(ctx,'#fff',x,y,size,size);for(let r=0;r<matrix.length;r++)for(let c=0;c<matrix.length;c++)if(matrix[r][c])fill(ctx,'#050608',x+(c+4)*unit,y+(r+4)*unit,unit+.12,unit+.12);}
function frame(ctx,p,style,back){
 const gradient=ctx.createLinearGradient(0,0,W,H);gradient.addColorStop(0,back?p.bgSecondary:p.bgPrimary);gradient.addColorStop(.5,p.deep);gradient.addColorStop(1,back?p.bgPrimary:p.bgSecondary);fill(ctx,gradient,0,0,W,H);
 if(style==='diagonal'){ctx.save();ctx.translate(W/2,H/3);ctx.rotate(-.8);fill(ctx,p.bandPrimary,-W,-24,W*2,36);fill(ctx,p.bandSecondary,-W,25,W*2,15);ctx.restore();}
 else if(style==='minimal')fill(ctx,p.bandPrimary,0,0,10,H);
 else{ctx.strokeStyle=p.bandSecondary;ctx.lineWidth=3;ctx.strokeRect(12,12,W-24,H-24);}
 fill(ctx,p.primary,0,0,W,7);fill(ctx,p.secondary,0,H-7,W,7);
}
function face(card,{t,p,images,portrait,token,demo,plain,seal,back}){
 // 54×85.6 mm at 254 dpi (10px/mm), clean rectangle suitable for edge trimming.
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('CARD_PDF_CANVAS');
 const pad=26,safe=W-pad*2,ink=p.ink,muted=p.muted;
 try{
 frame(ctx,p,t.style,back);fill(ctx,p.panel,pad,24,safe,57);
 text(ctx,'KOMBAX',pad+11,40,safe*.48,22,ink,{bold:true});text(ctx,demo?'DEMO':C('privateOnly'),W/2,36,W/2-pad-10,18,muted,{bold:true,max:2,center:true});
 const markY=100,markH=back?88:132;
 if(images.length){const cell=Math.min(back?128:156,(safe-16)/images.length),start=(W-cell*images.length)/2;images.forEach((img,i)=>fitImage(ctx,img,start+cell*i+4,markY,cell-8,markH));}
 else{fill(ctx,p.panel,W/2-57,markY,114,markH);const initials=String(card.club_name||'C').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();text(ctx,initials,W/2-50,markY+markH*.2,100,42,ink,{bold:true,center:true});}
 fill(ctx,p.panel,pad,markY+markH+8,safe,66);
 text(ctx,card.club_name||C('club'),pad+6,markY+markH+14,safe-12,31,ink,{max:2,bold:true,center:true,min:16});
 if(!back){
  fill(ctx,p.panel,pad,315,safe,196);fill(ctx,p.deep,pad+8,324,130,174);
  if(portrait)fitImage(ctx,portrait,pad+8,324,130,174,true);
  else text(ctx,C('photoUnavailable').split(' · ')[0],pad+12,381,122,16,muted,{max:3,center:true});
  text(ctx,C('holder'),pad+153,337,safe-163,18,muted,{bold:true,max:2});text(ctx,card.name||'—',pad+153,380,safe-163,33,ink,{bold:true,max:4,min:15});
  const fields=card.identification?clubCardIdentificationFields(card,C):[['group',card.group],['discipline',card.discipline],['grade',card.grade],['validUntil',card.expires_on]].filter(([,v])=>v).map(([k,v])=>[C(k),v]);
  const compact=Boolean(card.identification),step=compact&&demo?70:83,cell=compact&&demo?63:76;
  for(const [i,[k,v]] of fields.entries()){const x=pad+(i%2)*(safe/2+4),y=530+Math.floor(i/2)*step,w=safe/2-4;fill(ctx,p.panel,x,y,w,cell);text(ctx,k,x+8,y+7,w-16,16,muted,{bold:true,max:2});text(ctx,v,x+8,y+(compact&&demo?29:35),w-16,19,ink,{bold:true,max:2,min:13});}
 }else{
  text(ctx,demo?D(8):plain?S(4):C('verification'),pad,258,safe,21,ink,{bold:true,max:2,center:true});
  if(!plain)qr(ctx,token,W/2-135,304,270);
  let y=plain?324:590;
  fill(ctx,p.panel,pad,y,safe,plain?175:110);
  const hint=demo?D(2):plain?S(5):seal?FS(4)+' · '+seal.federation_name+' · '+FS(6)+' '+seal.expires_on+' · '+FS(5):C('verifyHint');
  const h=text(ctx,hint,pad+10,y+8,safe-20,20,ink,{max:plain?5:4,min:14});y+=h+16;
  if(!demo&&t.rules){fill(ctx,p.panel,pad,y,safe,Math.max(30,778-y));text(ctx,t.rules,pad+8,y+4,safe-16,16,ink,{max:Math.max(1,Math.floor((775-y)/18)),min:12});}
 }
 if(demo){fill(ctx,'#920e25',pad,748,safe,52);text(ctx,D(1),pad+5,759,safe-10,29,'#fff',{bold:true,max:2,center:true,min:17});}
 fill(ctx,p.panel,pad,808,safe,28);text(ctx,demo?'DEMO':C('issuer'),pad+7,812,safe-64,15,muted,{max:1});text(ctx,'#'+String(card.revision??'—'),W-pad-52,812,47,15,muted,{center:true});
 return canvas.toDataURL('image/png');
 }finally{canvas.width=0;canvas.height=0;}
}
export async function clubCardPdf(card,{token=null,plain=false,demo=false,photo='',logo='',crests=[],federationSeal=null}={},assertCurrent=()=>{}){
 assertCurrent();
 const t=clubCardTemplate(card?.template,{withScope:false}),p=t&&clubCardPalette(t.primary_color,t.secondary_color);if(!p)throw Error('CARD_PDF_TEMPLATE');
 if(demo?card?.state!=='demo'||token!==clubCardDemoToken:card?.state!=='active'||card?.print_copy!==true||(!plain&&!clubCardToken(token)))throw Error('CARD_PDF_SCOPE');
 if(demo)plain=false;
 const safePhoto=card.portrait_local_allowed===true?clubPortraitData(photo):'';if(photo&&!safePhoto)throw Error('CARD_PDF_ART');
 const safeLogos=crests.length?crests.slice(0,3):logo?[logo]:[];if(safeLogos.some(x=>!rasterLogo(x)))throw Error('CARD_PDF_ART');
 const [images,portrait]=await Promise.all([Promise.all(safeLogos.map(readImage)),readImage(safePhoto)]);assertCurrent();
 const {PDFDocument}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');assertCurrent();
 const pdf=await PDFDocument.create();pdf.setTitle(demo?'KOMBAX DEMO · SIN VALIDEZ':'KOMBAX');pdf.setProducer('KOMBAX');
 const page=pdf.addPage([mm(210),mm(297)]),gap=mm(10),width=mm(54),height=mm(85.6),start=(page.getWidth()-2*width-gap)/2,y=page.getHeight()-mm(25)-height;
 const opts={t,p,images,portrait,token,demo,plain,seal:!plain&&!demo?clubFederationSeal(federationSeal):null};
 for(const [i,back] of [false,true].entries()){
   const pic=await pdf.embedPng(face(card,{...opts,back}));assertCurrent();page.drawImage(pic,{x:start+i*(width+gap),y,width,height});
 }
 const blob=new Blob([await pdf.save()],{type:'application/pdf'});assertCurrent();return blob;
}
export async function downloadClubCardPdf(card,options,assertCurrent=()=>{},revalidate=async()=>{}){
 const blob=await clubCardPdf(card,options,assertCurrent);await revalidate();assertCurrent();
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=options.demo?'KOMBAX-DEMO-SIN-VALIDEZ.pdf':'KOMBAX-carnet.pdf';document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
}
