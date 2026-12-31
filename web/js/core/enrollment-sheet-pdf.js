import {SPORT_ENROLLMENT_DESTINATION_ES_20247} from '../i18n/sport-enrollment-copy-20247.js';
import {pdfLayoutText,artworkImage,containImage} from './private-finance-pdf.js';
import {enrollmentSheetCopy as C} from '../i18n/enrollment-sheet-copy.js';
import {enrollmentSections,enrollmentSignatureDetails,signatureValid,dateES} from './enrollment-sheet.js';

// Institutional layout A. Preserve record, exact legal copy, signature and evidence contract.
export async function enrollmentSheetPdf(record){
 const s=record?.snapshot;if(!s||!['ES-20235.1','ES-20235.2','ES-20235.3'].includes(s.version))throw Error('ENROLLMENT_SHEET_VERSION');
 const signed=record.state==='signed'&&record.signer&&record.evidence_hash&&signatureValid(record.strokes);
 if(record.state==='signed'&&!signed)throw Error('ENROLLMENT_SHEET_INTEGRITY');
 const sportScope=s.version==='ES-20235.3';
 if(sportScope){
  const flags=['sport_fiche_public','sport_fiche_portrait_private','sport_fiche_portrait_public'];
  if(s.minor!==false||!['sport_fiche_notice','sport_private_portrait_notice','sport_portrait_notice'].every(k=>typeof s[k]==='string'&&s[k].length>40)||s.sport_destination!==SPORT_ENROLLMENT_DESTINATION_ES_20247||!['ES-20235.1','ES-20235.2'].includes(s.private_card_version))throw Error('ENROLLMENT_SHEET_INTEGRITY');
  if(signed&&(!flags.every(k=>typeof record.signer[k]==='boolean')||(record.signer.sport_fiche_portrait_public&&(!record.signer.sport_fiche_public||!record.signer.sport_fiche_portrait_private))))throw Error('ENROLLMENT_SHEET_INTEGRITY');
 }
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
 function header(first){
  const logoSize=first?66:40,x=M+(logo?logoSize+15:0),max=W-M-x;
  const nameLines=lines(s.club_name,first?11:9,max,true),titleLines=lines(s.title,first?17:11,max,true);
  const refLines=first?lines([record.id?String(record.id):'',record.prepared_at?dateES(record.prepared_at):''].filter(Boolean).join(' · '),8.6,max):[];
  const headerHeight=Math.max(first?108:68,48+nameLines.length*(first?14:11)+titleLines.length*(first?21:13)+(first?refLines.length*12:0));
  const top=(first?H-24:H-22)-nameLines.length*(first?14:11)-titleLines.length*(first?21:13)-refLines.length*12;
  return {first,logoSize,x,nameLines,titleLines,refLines,headerHeight,bodyTop:Math.min(H-headerHeight-10,top-8)-32};
 }
 const firstHeader=header(true),laterHeader=header(false),minCapacity=Math.min(firstHeader.bodyTop,laterHeader.bodyTop)-bottom;
 async function next(h){
  page=pdf.addPage([W,H]);let top=h.first?H-24:H-22;
  const {first,logoSize,x,headerHeight}=h;
  rect(0,H-headerHeight,W,headerHeight,dark);rect(0,H-5,W,5,jade);
  if(logo){const ly=H-headerHeight/2-logoSize/2;rect(M,ly,logoSize,logoSize,color(.91,.94,.93),color(.60,.71,.67));containImage(page,logo,M+3,ly+3,logoSize-6,logoSize-6);}
  for(const name of h.nameLines){await d(name,x,top,first?11:9,true,headerInk);top-=first?14:11;}
  for(const title of h.titleLines){await d(title,x,top-5,first?17:11,true,headerInk);top-=first?21:13;}
  for(const t of h.refLines){await d(t,x,top-3,8.6,false,color(.78,.87,.85));top-=12;}
  y=h.bodyTop+32;rect(M,y-20,B,20,paper);await d(signed?C.sealed:draftLabel,M+8,y-13,8.5,true,jade);y-=32;
 }
 // Measure every indivisible row before drawing. Headings remain attached to
 // their first content, signatures stay intact and long prose may flow.
 // Among plans using the fewest pages, balance occupied space across them.
 const blocks=[];
 const block=(height,paint,keepNext=false)=>{if(!Number.isFinite(height)||height<=0||height>minCapacity)throw Error('ENROLLMENT_SHEET_LAYOUT');blocks.push({height,paint,keepNext});};
 function paragraph(v,size=10,strong=false,tone=ink,indent=0,{gap=0,keepNext=false}={}){
  const wrapped=lines(v,size,B-indent,strong);
  for(let i=0;i<wrapped.length;){
   const count=wrapped.length-i===4?4:Math.min(3,wrapped.length-i);
   const part=wrapped.slice(i,i+count),last=i+count===wrapped.length,height=part.length*(size+3)+(last?gap:0);
   block(height,async()=>{let q=y;for(const line of part){await d(line,M+indent,q-size,size,strong,tone);q-=size+3;}},last&&keepNext);
   i+=count;
  }
 }
 function section(n,title){block(27,async()=>{rect(M,y-20,B,20,jade);await d(String(n).padStart(2,'0'),M+8,y-13,9,true,white);await d(title,M+31,y-13,10,true,white);},true);}
 function grid(rows,{columns=2,fees=false}={}){
  const gap=10,cw=(B-(columns-1)*gap)/columns;
  for(let i=0;i<rows.length;i+=columns){
   const emphasis=fees&&i===0,vs=emphasis?12.3:10.4,vl=emphasis?15:13;
   const pair=rows.slice(i,i+columns).map(([label,v])=>({label:lines(label,8.4,cw-16,true),value:lines(v,vs,cw-16,emphasis)}));
   const hh=Math.max(...pair.map(f=>9+f.label.length*10.4+f.value.length*vl));
   if(hh+5>minCapacity*.55){for(const [label,v] of rows.slice(i,i+columns)){paragraph(label,8.5,true,muted,0,{keepNext:true});paragraph(v,10,false,ink,0,{gap:5});}continue;}
   block(hh+5,async()=>{for(let j=0;j<pair.length;j++){let q=y-10;const x=M+j*(cw+gap),f=pair[j];rect(x,y-hh,cw,hh,paper,emphasis?jade:null);for(const l of f.label){await d(l,x+8,q,8.4,true,emphasis?jade:muted);q-=10.4;}for(const v of f.value){await d(v,x+8,q,vs,emphasis,ink);q-=vl;}}});
  }
 }
 function body(rows){for(const [label,v] of rows){if(label)paragraph(label,9,true,jade,0,{keepNext:true});paragraph(v,10,false,ink,label?9:0,{gap:4});}}
 const sections=enrollmentSections(s);
 section(1,sections[0][0]);grid(sections[0][1]);
 section(2,sections[1][0]);grid(sections[1][1]);
 section(3,sections[2][0]);grid([sections[2][1][1],sections[2][1][2],sections[2][1][0],sections[2][1][3]],{fees:true});
 section(4,sections[3][0]);body(sections[3][1]);
 const detail=enrollmentSignatureDetails(record);
 section(5,sections[5][0]);grid(detail.slice(4,6));body(sections[5][1].slice(2));
 if(sportScope){
  // The legal notices and choices are printed from the sealed snapshot and signer.
  // Pending documents never display consent (even if stale client fields exist).
  for(const [notice,key] of [[s.sport_private_portrait_notice,'sport_fiche_portrait_private'],[s.sport_fiche_notice,'sport_fiche_public'],[s.sport_portrait_notice,'sport_fiche_portrait_public']]){
   const value=signed?(record.signer[key]?C.yes:C.no):C.notChosen;
   paragraph(notice,10,false,ink,0,{gap:2,keepNext:true});
   paragraph(value,10,true,jade,9,{gap:6});
  }
 }
 section(6,sections[4][0]);body(sections[4][1]);
 const signatureStart=blocks.length;
 section(7,C.signature);paragraph(signed?s.signature_notice:C.pendingSignatureNotice,9.3,false,ink,0,{gap:5});
 grid([[C.signatureType,signed?C.signed:draftLabel],...detail.slice(0,4),detail[6]],{columns:2});
 block(100,async()=>{
  const height=88,box={x:M,y:y-height,width:B*.66,height};
  rect(box.x,box.y,box.width,box.height,white,rule);
  rect(M+box.width+10,box.y,B-box.width-10,height,white,rule);await d('Espacio para sello del club (opcional)',M+box.width+18,box.y+11,8,false,muted);
  if(signed){for(const stroke of record.strokes)for(let i=1;i<stroke.length;i++){const a=stroke[i-1],b=stroke[i];page.drawLine({start:{x:box.x+7+a[0]*(box.width-14),y:box.y+7+(1-a[1])*(box.height-14)},end:{x:box.x+7+b[0]*(box.width-14),y:box.y+7+(1-b[1])*(box.height-14)},color:ink,thickness:1.55});}}
  else await d(draftLabel,box.x+12,box.y+11,8.5,true,muted);
 });
 block(8,async()=>page.drawLine({start:{x:M,y},end:{x:W-M,y},color:jade,thickness:1}),true);
 paragraph(signed?C.evidenceNote:C.pendingExplanation,9,false,muted,0,{gap:5});
 for(const [label,v] of detail.slice(7)){paragraph(label,8.7,true,muted,0,{keepNext:true});paragraph(v,8.6,false,ink,0,{gap:2});}
 // The ordinary signature+evidence section fits on one A4 page. Keep it
 // together when possible, without hard page breaks for shorter documents.
 const signatureHeight=blocks.slice(signatureStart).reduce((sum,b)=>sum+b.height,0);
 if(signatureHeight<=minCapacity)for(let i=signatureStart;i<blocks.length-1;i++)blocks[i].keepNext=true;
 const capacities=[firstHeader.bodyTop-bottom,laterHeader.bodyTop-bottom],n=blocks.length,tail=Array(n+1);tail[n]={pages:0,cost:0,end:n};
 function best(start,capacity){let used=0,answer=null;for(let end=start+1;end<=n;end++){const b=blocks[end-1];used+=b.height;if(used>capacity+1e-6)break;if(b.keepNext&&end<n)continue;const rest=tail[end];if(!rest)continue;const score={pages:1+rest.pages,cost:((capacity-used)/capacity)**2+rest.cost,end};if(!answer||score.pages<answer.pages||score.pages===answer.pages&&score.cost<answer.cost)answer=score;}return answer;}
 for(let i=n-1;i>=0;i--)tail[i]=best(i,capacities[1]);
 let step=best(0,capacities[0]),at=0;
 if(!step)throw Error('ENROLLMENT_SHEET_LAYOUT');
 while(at<n){await next(at===0?firstHeader:laterHeader);for(;at<step.end;at++){const b=blocks[at];if(y-b.height<bottom-1e-6)throw Error('ENROLLMENT_SHEET_LAYOUT');await b.paint();y-=b.height;}if(at<n){step=tail[at];if(!step)throw Error('ENROLLMENT_SHEET_LAYOUT');}}
 for(const [i,p] of pdf.getPages().entries()){page=p;page.drawLine({start:{x:M,y:36},end:{x:W-M,y:36},color:rule,thickness:.8});await d('KOMBAX · '+C.ref,M,22,8,false,muted);if(record.id)await d(String(record.id),M+145,22,7.5,false,muted);await d((i+1)+' / '+pdf.getPageCount(),W-M-34,22,8,true,jade);}
 const bytes=await pdf.save();return new Blob(signed?[bytes,'\n%KOMBAX-EVIDENCE:'+record.evidence_hash+'\n']:[bytes],{type:'application/pdf'});
}
