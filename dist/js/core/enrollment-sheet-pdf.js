import {pdfLayoutText,artworkImage,containImage} from './private-finance-pdf.js';
import {enrollmentSheetCopy as C} from '../i18n/enrollment-sheet-copy.js';
import {enrollmentSections,enrollmentSignatureDetails,signatureValid} from './enrollment-sheet.js';

export async function enrollmentSheetPdf(record){
 const s=record?.snapshot;if(!s||s.version!=='ES-20235.1')throw Error('ENROLLMENT_SHEET_VERSION');
 const signed=record.state==='signed'&&record.signer&&record.evidence_hash&&signatureValid(record.strokes);
 if(record.state==='signed'&&!signed)throw Error('ENROLLMENT_SHEET_INTEGRITY');
 const {PDFDocument,StandardFonts}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
 const pdf=await PDFDocument.create();pdf.setTitle(s.title);pdf.setProducer('KOMBAX');const when=new Date(record.signed_at||record.prepared_at||0);if(Number.isFinite(when.valueOf())){pdf.setCreationDate(when);pdf.setModificationDate(when);}
 const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const {color,draw,split}=pdfLayoutText, W=595.28,H=841.89,M=40,B=W-2*M;
 const ink=color(.10,.15,.22),muted=color(.30,.38,.46),dark=color(.06,.09,.13),green=color(.12,.52,.39),light=color(.95,.97,.97),white=color(1,1,1),rule=color(.84,.88,.90);
 const logo=await artworkImage(pdf,s.club_logo,null,260)||await artworkImage(pdf,'/assets/kombax-symbol.png',null,260);
 let page,y;
 async function next(){
  page=pdf.addPage([W,H]);page.drawRectangle({x:0,y:H-106,width:W,height:106,color:dark});page.drawRectangle({x:0,y:H-6,width:W,height:6,color:green});
  if(logo){page.drawRectangle({x:M,y:H-83,width:59,height:59,color:white});containImage(page,logo,M+4,H-79,51,51);}
  const x=logo?M+74:M,max=W-M-x;let yy=H-29;
  for(const name of split(bold,s.club_name,13,max,true).slice(0,2)){await draw(pdf,page,bold,name,x,yy,13,white,true);yy-=16;}
  for(const title of split(bold,s.title,17,max,true).slice(0,2)){await draw(pdf,page,bold,title,x,yy-3,17,white,true);yy-=19;}
  page.drawRectangle({x:M,y:H-132,width:B,height:20,color:light});await draw(pdf,page,bold,signed?C.sealed:C.draft,M+8,H-125,9,green,true);y=H-151;
 }
 async function line(v,{size=10,strong=false,indent=0,tone=ink}={}){const font=strong?bold:normal;for(const part of split(font,v,size,B-indent,strong)){if(y<52)await next();await draw(pdf,page,font,part,M+indent,y,size,tone,strong);y-=size+4;}}
 async function section(title,rows){
  if(y<95)await next();page.drawLine({start:{x:M,y:y+8},end:{x:W-M,y:y+8},color:rule,thickness:.8});await line(title,{size:13,strong:true,tone:green});y-=3;
  if(title===C.signature&&rows[0]?.[0]===null){await line(rows[0][1]);rows=rows.slice(1);}
  if([C.club,C.member,C.activity,C.signature].includes(title)){
   const gap=12,cw=(B-gap)/2;
   for(let i=0;i<rows.length;i+=2){
    const pair=rows.slice(i,i+2).map(([label,value])=>({label:split(bold,label||'',8,cw-16,true),value:split(normal,value||C.dash,10,cw-16,false)}));
    const height=Math.max(...pair.map(f=>12+f.label.length*11+f.value.length*13));
    if(height>H-230){for(const [label,value] of rows.slice(i,i+2)){await line(label,{size:9,strong:true,tone:muted});await line(value||C.dash);};continue;}
    if(y-height<53)await next();
    for(let j=0;j<pair.length;j++){const f=pair[j],x=M+j*(cw+gap);page.drawRectangle({x,y:y-height+6,width:cw,height,color:light});let q=y-6;for(const label of f.label){await draw(pdf,page,bold,label,x+8,q,8,muted,true);q-=11;}for(const value of f.value){await draw(pdf,page,normal,value,x+8,q-1,10,ink);q-=13;}}
    y-=height+5;
   }
  }else for(const [label,value] of rows){if(y<68)await next();if(label)await line(label,{size:9,strong:true,tone:muted});await line(value||C.dash,{size:10,indent:label?7:0});y-=4;}y-=6;
 }
 await next();
 for(const [title,rows] of enrollmentSections(s))await section(title,rows);
 if(y<460)await next();
 await section(C.signature,[[null,s.signature_notice+' '+C.evidenceNote],[C.signatureType,signed?C.signed:C.draft],...enrollmentSignatureDetails(record)]);
 if(y<145)await next();const box={x:M,y:y-102,width:Math.min(320,B),height:102};page.drawRectangle({...box,borderColor:rule,borderWidth:1,color:white});if(signed){for(const stroke of record.strokes){for(let i=1;i<stroke.length;i++){const a=stroke[i-1],b=stroke[i];page.drawLine({start:{x:box.x+7+a[0]*(box.width-14),y:box.y+7+(1-a[1])*(box.height-14)},end:{x:box.x+7+b[0]*(box.width-14),y:box.y+7+(1-b[1])*(box.height-14)},color:ink,thickness:1.55});}}}
 for(const [i,p] of pdf.getPages().entries()){p.drawLine({start:{x:M,y:34},end:{x:W-M,y:34},color:rule,thickness:.8});await draw(pdf,p,normal,'KOMBAX · '+s.version,M,20,8,muted);await draw(pdf,p,normal,(i+1)+' / '+pdf.getPageCount(),W-M-34,20,8,muted);}
 const bytes=await pdf.save();return new Blob(signed?[bytes,'\n%KOMBAX-EVIDENCE:'+record.evidence_hash+'\n']:[bytes],{type:'application/pdf'});
}
