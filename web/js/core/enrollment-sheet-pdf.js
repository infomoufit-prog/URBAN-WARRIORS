import {pdfLayoutText,artworkImage,containImage} from './private-finance-pdf.js';
import {enrollmentSheetCopy as C} from '../i18n/enrollment-sheet-copy.js';
import {enrollmentSections,enrollmentSignatureDetails,signatureValid,dateES} from './enrollment-sheet.js';

// Institutional layout A. Preserve record, exact legal copy, signature and evidence contract.
export async function enrollmentSheetPdf(record){
 const s=record?.snapshot;if(!s||!['ES-20235.1','ES-20235.2'].includes(s.version))throw Error('ENROLLMENT_SHEET_VERSION');
 const signed=record.state==='signed'&&record.signer&&record.evidence_hash&&signatureValid(record.strokes);
 if(record.state==='signed'&&!signed)throw Error('ENROLLMENT_SHEET_INTEGRITY');
 const draftLabel=Object.hasOwn(record,'link_active')?C.draftWatermark:C.draft;
 const {PDFDocument,StandardFonts}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
 const pdf=await PDFDocument.create();pdf.setTitle(s.title);pdf.setProducer('KOMBAX');const when=new Date(record.signed_at||record.prepared_at||0);if(Number.isFinite(when.valueOf())){pdf.setCreationDate(when);pdf.setModificationDate(when);}
 const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const {color,draw,split}=pdfLayoutText,W=595.28,H=841.89,M=34,B=W-2*M,bottom=52;
 const white=color(1,1,1),ink=color(.10,.15,.22),muted=color(.30,.37,.45),rule=color(.81,.85,.86);
 const jade=color(.07,.31,.26),dark=color(.07,.13,.20),paper=color(.94,.97,.96),headerInk=white;
 const logo=await artworkImage(pdf,s.club_logo,null,340)||await artworkImage(pdf,'/assets/kombax-symbol.png',null,260);
 let page,y;
 const d=(v,x,yy,size=10,strong=false,tone=ink)=>draw(pdf,page,strong?bold:regular,v,x,yy,size,tone,strong);
 const lines=(v,size,max,strong=false)=>split(strong?bold:regular,v||C.dash,size,max,strong);
 const rect=(x,yy,width,height,fill,borderColor)=>page.drawRectangle({x,y:yy,width,height,color:fill,...(borderColor?{borderColor,borderWidth:.7}:{})});
 async function next(){
  page=pdf.addPage([W,H]);let top=H-22;
  const first=pdf.getPageCount()===1, logoSize=first?66:40;
  const x=M+(logo?logoSize+15:0),max=W-M-x;
  const headerHeight=Math.max(first?108:68,48+lines(s.club_name,first?11:9,max,true).length*(first?14:11)+lines(s.title,first?17:11,max,true).length*(first?21:13));
  if(first)top=H-24;
  rect(0,H-headerHeight,W,headerHeight,dark);rect(0,H-5,W,5,jade);
  if(logo){const ly=H-headerHeight/2-logoSize/2;rect(M,ly,logoSize,logoSize,color(.91,.94,.93),color(.60,.71,.67));containImage(page,logo,M+3,ly+3,logoSize-6,logoSize-6);}
  for(const name of lines(s.club_name,first?11:9,max,true)){await d(name,x,top,first?11:9,true,headerInk);top-=first?14:11;}
  for(const title of lines(s.title,first?17:11,max,true)){await d(title,x,top-5,first?17:11,true,headerInk);top-=first?21:13;}
  if(first){const sub=[record.id?String(record.id):'',record.prepared_at?dateES(record.prepared_at):''].filter(Boolean).join(' · ');for(const t of lines(sub,8.6,max)){await d(t,x,top-3,8.6,false,color(.78,.87,.85));top-=12;}}
  y=Math.min(H-headerHeight-10,top-8);
  rect(M,y-20,B,20,paper);await d(signed?C.sealed:draftLabel,M+8,y-13,8.5,true,jade);y-=32;
 }
 async function ensure(h){if(y-h<bottom)await next();}
 async function para(v,size=10,strong=false,tone=ink,indent=0){
  for(const part of lines(v,size,B-indent,strong)){await ensure(size+3);await d(part,M+indent,y-size,size,strong,tone);y-=size+3;}
 }
 async function section(n,title){await ensure(49);rect(M,y-20,B,20,jade);await d(String(n).padStart(2,'0'),M+8,y-13,9,true,white);await d(title,M+31,y-13,10,true,white);y-=27;}
 async function grid(rows,{columns=2,fees=false}={}){
  const gap=10,cw=(B-(columns-1)*gap)/columns;
  for(let i=0;i<rows.length;i+=columns){
   const emphasis=fees&&i===0,vs=emphasis?12.3:10.4,vl=emphasis?15:13;
   const pair=rows.slice(i,i+columns).map(([label,v])=>({label:lines(label,8.4,cw-16,true),value:lines(v,vs,cw-16,emphasis)}));
   const hh=Math.max(...pair.map(f=>9+f.label.length*10.4+f.value.length*vl));
   if(hh>H-190){for(const [label,v] of rows.slice(i,i+columns)){await para(label,8.5,true,muted);await para(v);y-=5;}continue;}
   await ensure(hh);for(let j=0;j<pair.length;j++){let q=y-10;const x=M+j*(cw+gap),f=pair[j];rect(x,y-hh,cw,hh,paper,emphasis?jade:null);for(const l of f.label){await d(l,x+8,q,8.4,true,emphasis?jade:muted);q-=10.4;}for(const v of f.value){await d(v,x+8,q,vs,emphasis,ink);q-=vl;}}y-=hh+5;
  }y-=3;
 }
 async function body(rows){for(const [label,v] of rows){if(label){await ensure(30);await para(label,9,true,jade);}await para(v,10,false,ink,label?9:0);y-=4;}y-=2;}
 const sections=enrollmentSections(s);
 await next();await section(1,sections[0][0]);await grid(sections[0][1]);
 await section(2,sections[1][0]);await grid(sections[1][1]);
 await section(3,sections[2][0]);await grid([sections[2][1][1],sections[2][1][2],sections[2][1][0],sections[2][1][3]],{fees:true});
 await section(4,sections[3][0]);await body(sections[3][1]);
 const detail=enrollmentSignatureDetails(record);
 await section(5,sections[5][0]);
 await grid(detail.slice(4,6)); // each original notice and explicit decision, once
 await body(sections[5][1].slice(2));
 await next();
 await section(6,sections[4][0]);await body(sections[4][1]);
 await section(7,C.signature);await para(signed?s.signature_notice:C.pendingSignatureNotice,9.3);y-=5;
 await grid([[C.signatureType,signed?C.signed:draftLabel],...detail.slice(0,4),detail[6]],{columns:2});
 await ensure(103);
 const height=88, box={x:M,y:y-height,width:B*.66,height};
 rect(box.x,box.y,box.width,box.height,white,rule);
 rect(M+box.width+10,box.y,B-box.width-10,height,white,rule);await d('Espacio para sello del club (opcional)',M+box.width+18,box.y+11,8,false,muted);
 if(signed){for(const stroke of record.strokes)for(let i=1;i<stroke.length;i++){const a=stroke[i-1],b=stroke[i];page.drawLine({start:{x:box.x+7+a[0]*(box.width-14),y:box.y+7+(1-a[1])*(box.height-14)},end:{x:box.x+7+b[0]*(box.width-14),y:box.y+7+(1-b[1])*(box.height-14)},color:ink,thickness:1.55});}}
 else await d(draftLabel,box.x+12,box.y+11,8.5,true,muted);
 y-=height+12;
 await ensure(30);page.drawLine({start:{x:M,y},end:{x:W-M,y},color:jade,thickness:1});y-=8;
 await para(signed?C.evidenceNote:C.pendingExplanation,9,false,muted);y-=5;
 for(const [label,v] of detail.slice(7)){await ensure(26);await para(label,8.7,true,muted);await para(v,8.6,false,ink,0);y-=2;}
 for(const [i,p] of pdf.getPages().entries()){page=p;page.drawLine({start:{x:M,y:36},end:{x:W-M,y:36},color:rule,thickness:.8});await d('KOMBAX · '+s.version,M,22,8,false,muted);if(record.id)await d(String(record.id),M+104,22,7.5,false,muted);await d((i+1)+' / '+pdf.getPageCount(),W-M-34,22,8,true,jade);}
 const bytes=await pdf.save();return new Blob(signed?[bytes,'\n%KOMBAX-EVIDENCE:'+record.evidence_hash+'\n']:[bytes],{type:'application/pdf'});
}
