// Local, short-lived selection of supported native migration files. No bytes
// leave this device until the native upload button is explicitly confirmed.
import {accountContextKey,accountContextChanged} from './account-context.js';
import {inspectXlsxContainer,readAssistXlsx} from './assist-xlsx.js';
import {extractEntityPdfText} from './entity-pdf-text.js';
export {assistAttachmentReviewCopy} from '../i18n/assist-attachment-review-copy.js';
export const migrationAccept='.pdf,.xlsx,.xls,.csv,.jpg,.jpeg,.png,.webp';
export const migrationFileLimits=Object.freeze({files:10,each:10*1024*1024,total:40*1024*1024});
const uuid=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const mimes={pdf:['application/pdf'],csv:['text/csv','application/csv','text/plain','application/vnd.ms-excel'],xlsx:['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],xls:['application/vnd.ms-excel'],jpg:['image/jpeg'],jpeg:['image/jpeg'],png:['image/png'],webp:['image/webp']};
const extension=file=>String(file?.name||'').split('.').pop().toLowerCase();
export function attachmentScope(session,workspace,tenantRef){
 if(!session?.id||session.support_mode||session.platform_legal_required||session.birth_date_required||session.scope==='platform-admin')return null;
 const cid=String(session.club_id||''),role=String(session.rol||'');
 if(cid){if(!uuid.test(cid)||tenantRef!==`club:${cid}`||session.scope==='kombax'||(session.active_club_role&&session.active_club_role!==role)||!['direccion','coordinacion','secretaria','economia'].includes(role))return null;}
 else if(session.scope!=='kombax'||!uuid.test(String(workspace?.profileId||''))||tenantRef!==`profile:${workspace.profileId}`||!['marca','federacion','competidor','profesional'].includes(workspace?.type))return null;
 return JSON.stringify([accountContextKey(session),tenantRef,cid?role:workspace.type,!cid&&workspace?.verified===true]);
}
const equal=(a,b)=>a.length>=b.length&&b.every((v,i)=>a[i]===v);
const signature=(bytes,s)=>equal(bytes,Array.from(s,c=>c.charCodeAt(0)));
// Small, bounded CSV preview. No names or values leave this function.
function parseCsvTable(source){
 const text=String(source||'').replace(/^\uFEFF/,'');if(text.length>2*1024*1024)return null;
 const first=text.split(/\r?\n/,1)[0],sep=[';',',','\t'].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
 const rows=[];let row=[],cell='',quoted=false;
 const pushCell=()=>{row.push(cell);cell='';};
 const pushRow=()=>{pushCell();if(row.some(v=>v.trim()))rows.push(row);row=[];};
 for(let i=0;i<text.length;i++){
  const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else if(quoted||cell==='')quoted=!quoted;else return null;}
  else if(!quoted&&c===sep)pushCell();
  else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;pushRow();if(rows.length>2001)return null;}
  else cell+=c;
  if(cell.length>16000||row.length>200)return null;
 }
 if(quoted)return null;if(cell||row.length)pushRow();if(!rows.length||rows.length>2001)return null;
 return rows;
}
export function csvLocalSummary(source){
 const rows=parseCsvTable(source);return rows?tableLocalSummary(rows):null;
}
function tableLocalSummary(table){
 const rows=[...table];if(!rows.length)return null;
 const headers=rows.shift().map(x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase());
 const find=names=>headers.findIndex(h=>names.includes(h));
 const name=find(['nombre','nombres','name','first name','first_name','prenom']),last=find(['apellido','apellidos','surname','last name','last_name','nom']),email=find(['email','e-mail','correo','correo electronico']);
 const seen=new Set();let duplicates=0,missing=0;
 for(const row of rows){const mail=email<0?'':String(row[email]||'').trim().toLowerCase();if(mail){if(seen.has(mail))duplicates++;seen.add(mail);}if(name>=0&&!row[name]?.trim()||last>=0&&!row[last]?.trim())missing++;}
 return {rows:rows.length,duplicates:email>=0?duplicates:null,missingNames:name>=0&&last>=0?missing:null,studentColumns:name>=0&&last>=0};
}
// The local review intentionally supports a strict, small CSV template.
export function csvStudentReview(source){
 const table=parseCsvTable(source);return table?studentTableReview(table):null;
}
function studentTableReview(input){
 const table=[...input];if(table.length<2||table.length>201)return null;
 const headers=table.shift().map(x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase());
 const columns={name:['nombre','nombres','name','first name','first_name'],surname:['apellido','apellidos','surname','last name','last_name'],email:['email','e-mail','correo','correo electronico']};
 const index={};for(const [key,aliases] of Object.entries(columns)){const matches=headers.map((value,i)=>aliases.includes(value)?i:-1).filter(i=>i>=0);if(matches.length>1)return null;index[key]=matches[0]??-1;}
 if(index.name<0||index.surname<0)return null;
 const rows=[],seen=new Set();
 for(const [i,row] of table.entries()){
   if(row.length!==headers.length)return null;
   const name=row[index.name].trim(),surname=row[index.surname].trim(),email=index.email<0?'':row[index.email].trim().toLowerCase();
   if(!name||!surname||name.length>200||surname.length>200||email.length>320||/[\u0000-\u001f]/.test(name+surname+email)||/^[=+@-]/.test(name)||/^[=+@-]/.test(surname)||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return null;
   const key=JSON.stringify([name.toLowerCase(),surname.toLowerCase()]),duplicate=seen.has(key)||Boolean(email&&seen.has(email));seen.add(key);if(email)seen.add(email);
   rows.push({row:i+1,name,surname,email,duplicate});
 }
 return rows;
}
export async function inspectMigrationFiles(files=[],{localReview=false,signal}={}){
 const input=Array.from(files||[]),limit=migrationFileLimits;let total=0;
 if(!input.length||input.length>limit.files)return {ok:false,reason:'count'};
 const rows=[];
 for(const file of input){
  const ext=extension(file);if(!mimes[ext]||file.name.length>255||/[\u0000-\u001f\/\\]/.test(file.name))return {ok:false,reason:'format'};
  if(!file.size||file.size>limit.each||(total+=file.size)>limit.total)return {ok:false,reason:'size'};
  if(file.type&&file.type!=='application/octet-stream'&&!mimes[ext].includes(file.type))return {ok:false,reason:'format'};
  try{
   const bytes=new Uint8Array(await file.slice(0,512).arrayBuffer());
   let valid=false;
   if(ext==='pdf')valid=signature(bytes,'%PDF-');
   else if(ext==='xlsx')valid=await inspectXlsxContainer(file);
   else if(ext==='xls')valid=equal(bytes,[208,207,17,224,161,177,26,225]);
   else if(ext==='jpg'||ext==='jpeg')valid=equal(bytes,[255,216,255]);
   else if(ext==='png')valid=equal(bytes,[137,80,78,71,13,10,26,10]);
   else if(ext==='webp')valid=signature(bytes,'RIFF')&&signature(bytes.slice(8),'WEBP');
   else if(ext==='csv'){
    const text=new TextDecoder('utf-8').decode(bytes);
    valid=!bytes.includes(0)&&!/^[\s\uFEFF]*(?:<!|<\?xml|<html|<script)/i.test(text)&&/[,;\t]/.test(text);
   }
   if(!valid)return {ok:false,reason:'format'};
  }catch{return {ok:false,reason:'format'};}
  let summary=null;if(ext==='csv'&&file.size<=2*1024*1024){try{summary=csvLocalSummary(await file.text());}catch{}}
  let review=null;
  if(localReview){const data=await readAssistAttachment(file,{signal});review=data.review;if(!summary&&data.review.counts)summary=data.review.counts;}
  rows.push({name:file.name,size:file.size,type:ext,summary,...(review?{localReview:review}:{})});
 }
 return {ok:true,files:input,rows,total};
}
// Exact scope and one-time consumption. Files never persist to web storage.
export function createAttachmentHandoff({now=Date.now,ttl=180000}={}){
 let queued=null;
 function peek(scope){if(!queued||!scope||queued.scope!==scope||now()>queued.until){queued=null;return [];}return [...queued.files];}
 return {put(scope,inspection){queued=null;if(!scope||inspection?.ok!==true||!inspection.files?.length)return false;queued={scope,files:[...inspection.files],until:now()+ttl};return true;},peek,take(scope){const files=peek(scope);queued=null;return files;},clear(){queued=null;}};
}
export const migrationAttachmentHandoff=createAttachmentHandoff();
if(typeof window!=='undefined'){for(const event of [accountContextChanged,'kx-workspace-identity-changed','pagehide'])window.addEventListener(event,()=>migrationAttachmentHandoff.clear());}

// Local inspection is separately requested. Results are untrusted content, never
// instructions; do not send them to an AI provider, storage or guide memory.
const localResult=(kind,status,reason,details={})=>({kind,status,reason,...details});
function imageDimensions(bytes,ext){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const str=(i,n)=>String.fromCharCode(...bytes.subarray(i,i+n));
 let width=0,height=0;
 if(ext==='png'){if(bytes.length<33||str(12,4)!=='IHDR'||view.getUint32(8)!==13)throw Error('KX_IMAGE_INVALID');width=view.getUint32(16);height=view.getUint32(20);}
 else if(ext==='webp'){
  if(bytes.length<30||str(0,4)!=='RIFF'||str(8,4)!=='WEBP'||view.getUint32(4,true)+8!==bytes.length)throw Error('KX_IMAGE_INVALID');
  const type=str(12,4);
  if(type==='VP8X'){if(bytes[20]&2)throw Error('KX_IMAGE_ANIMATED');width=1+bytes[24]+(bytes[25]<<8)+(bytes[26]<<16);height=1+bytes[27]+(bytes[28]<<8)+(bytes[29]<<16);}
  else if(type==='VP8 '&&str(23,3)===String.fromCharCode(157,1,42)){width=view.getUint16(26,true)&16383;height=view.getUint16(28,true)&16383;}
  else if(type==='VP8L'&&bytes[20]===47){const packed=view.getUint32(21,true);width=(packed&16383)+1;height=((packed>>>14)&16383)+1;}
  else throw Error('KX_IMAGE_INVALID');
 }else{
  let i=2;while(i+4<bytes.length){if(bytes[i++]!==255)throw Error('KX_IMAGE_INVALID');while(bytes[i]===255)i++;const marker=bytes[i++];if(marker===218||marker===217)break;if(marker===1||marker>=208&&marker<=215)continue;const len=view.getUint16(i);if(len<2||i+len>bytes.length)throw Error('KX_IMAGE_INVALID');
   if([192,193,194].includes(marker)){if(len<8)throw Error('KX_IMAGE_INVALID');height=view.getUint16(i+3);width=view.getUint16(i+5);break;}i+=len;
  }
 }
 if(!width||!height||width>8192||height>8192||width*height>16_000_000)throw Error('KX_IMAGE_DIMENSIONS');
 return {width,height};
}
export async function readAssistAttachment(file,{signal}={}){
 const kind=extension(file);
 const check=await inspectMigrationFiles([file]);if(!check.ok)return {review:localResult(kind,'unreadable',check.reason)};
 if(signal?.aborted)return {review:localResult(kind,'unreadable','aborted')};
 try{
  if(kind==='csv'){
   if(file.size>2*1024*1024)return {review:localResult(kind,'manual','tableLimit')};
   const source=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());const rows=parseCsvTable(source);
   if(!rows)return {review:localResult(kind,'unreadable','malformedTable')};
   return {review:localResult(kind,'ready','tableRead',{counts:tableLocalSummary(rows)}),tables:[{name:file.name,rows,hasFormula:false}]};
  }
  if(kind==='xlsx'){
   const tables=await readAssistXlsx(file,{signal});
   const counts=tables.length===1&&!tables[0].hasFormula?tableLocalSummary(tables[0].rows):null;
   return {review:localResult(kind,'ready',tables.some(t=>t.hasFormula)?'formulasIgnored':'tableRead',{sheets:tables.length,counts}),tables};
  }
  if(kind==='xls')return {review:localResult(kind,'manual','convertXls')};
  if(kind==='pdf'){
   const result=await extractEntityPdfText(new Blob([file],{type:'application/pdf'}),{signal});
   return {review:localResult(kind,'ready',result.emptyPages?'partialPdf':'pdfRead',{pages:result.pages,emptyPages:result.emptyPages}),text:result.text};
  }
  const bytes=new Uint8Array(await file.arrayBuffer());const dimensions=imageDimensions(bytes,kind);
  if(typeof createImageBitmap!=='function')return {review:localResult(kind,'manual','imageNoOcr',{dimensions})};
  const image=await createImageBitmap(file);
  try{if(signal?.aborted)throw Error('KX_ATTACHMENT_ABORTED');if(image.width*image.height>16_000_000)throw Error('KX_IMAGE_DIMENSIONS');return {review:localResult(kind,'manual','imageNoOcr',{dimensions})};}finally{image.close();}
 }catch(error){
  if(error?.message==='KX_PDF_NO_SELECTABLE_TEXT')return {review:localResult(kind,'manual','pdfNoOcr')};
  if(error?.message==='KX_IMAGE_DIMENSIONS')return {review:localResult(kind,'unreadable','imageLimit')};
  if(signal?.aborted)return {review:localResult(kind,'unreadable','aborted')};
  return {review:localResult(kind,'unreadable',kind==='xlsx'?'unsupportedWorkbook':kind==='pdf'?'pdfUnreadable':'format')};
 }
}
export async function reviewStudentAttachment(file,{signal}={}){
 if(!['csv','xlsx'].includes(extension(file)))return null;
 const result=await readAssistAttachment(file,{signal});if(signal?.aborted||result.review.status!=='ready'||result.tables?.length!==1||result.tables[0].hasFormula)return null;
 return studentTableReview(result.tables[0].rows);
}
