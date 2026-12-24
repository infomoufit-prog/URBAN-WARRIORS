// Local, short-lived selection of supported native migration files. No bytes
// leave this device until the native upload button is explicitly confirmed.
import {accountContextKey,accountContextChanged} from './account-context.js';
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
async function isXlsx(file,header){
 if(!equal(header,[80,75,3,4]))return false;
 // Central directory inspection only; no decompression or execution. Require
 // the standard workbook/content-type records, reject encrypted, traversal
 // and macro-enabled containers masquerading as a spreadsheet.
 const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);let e=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){e=i;break;}
 if(e<0||u16(e+4)!==0||u16(e+6)!==0||u16(e+8)!==u16(e+10))return false;
 const count=u16(e+10),off=u32(e+16),size=u32(e+12);if(!count||count>4096||off+size!==e)return false;
 let at=off;const names=new Set();
 for(let n=0;n<count;n++){
  if(at+46>e||u32(at)!==0x02014b50||(u16(at+8)&1))return false;
  const len=u16(at+28),extra=u16(at+30),comment=u16(at+32),end=at+46+len+extra+comment;if(!len||end>e)return false;
  const name=new TextDecoder().decode(bytes.slice(at+46,at+46+len));if(!name||name.startsWith('/')||name.includes('\\')||name.split('/').includes('..')||/vbaProject|\.(?:exe|dll|js|bat|cmd|ps1|vbs)$/i.test(name))return false;
  names.add(name);at=end;
 }
 return at===e&&names.has('[Content_Types].xml')&&names.has('xl/workbook.xml');
}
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
 const rows=parseCsvTable(source);if(!rows)return null;
 const headers=rows.shift().map(x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase());
 const find=names=>headers.findIndex(h=>names.includes(h));
 const name=find(['nombre','nombres','name','first name','first_name','prenom']),last=find(['apellido','apellidos','surname','last name','last_name','nom']),email=find(['email','e-mail','correo','correo electronico']);
 const seen=new Set();let duplicates=0,missing=0;
 for(const row of rows){const mail=email<0?'':String(row[email]||'').trim().toLowerCase();if(mail){if(seen.has(mail))duplicates++;seen.add(mail);}if(name>=0&&!row[name]?.trim()||last>=0&&!row[last]?.trim())missing++;}
 return {rows:rows.length,duplicates:email>=0?duplicates:null,missingNames:name>=0&&last>=0?missing:null,studentColumns:name>=0&&last>=0};
}
// The local review intentionally supports a strict, small CSV template.
export function csvStudentReview(source){
 const table=parseCsvTable(source);if(!table||table.length<2||table.length>201)return null;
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
export async function inspectMigrationFiles(files=[]){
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
   else if(ext==='xlsx')valid=await isXlsx(file,bytes);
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
  rows.push({name:file.name,size:file.size,type:ext,summary});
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
if(typeof window!=='undefined')window.addEventListener(accountContextChanged,()=>migrationAttachmentHandoff.clear());
