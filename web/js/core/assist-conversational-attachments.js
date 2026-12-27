// Memory-only attachment conversation. The local parser never sends bytes or
// text to the provider, guide history, storage, generic chat or any RPC.
import {accountContextKey,accountContextChanged} from './account-context.js';
import {attachmentScope,inspectMigrationFiles,readAssistAttachment,reviewStudentAttachment,migrationFileLimits} from './assist-attachments.js';
import {readAssistDocx} from './assist-xlsx.js';
import {inlineAnalysisBatch,createInlineFileAnalysis} from './assist-inline-file-analysis.js';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ext=f=>String(f?.name||'').split('.').pop().toLowerCase();
const photoTypes=['jpg','jpeg','png','webp'];
export const conversationalAttachmentAccept='.pdf,.xlsx,.xls,.csv,.docx,.jpg,.jpeg,.png,.webp';
const normal=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const validScope=(session,workspace,tenantRef)=>{
 if(!UUID.test(String(session?.id||''))||session.support_mode||session.platform_legal_required||session.birth_date_required||['platform-admin','owner-support'].includes(session.scope))return null;
 if(session.club_id){if(session.scope==='kombax'||!UUID.test(String(session.club_id))||tenantRef!==`club:${session.club_id}`||(session.active_club_role&&session.active_club_role!==session.rol))return null;}
 else if(workspace?.profileId){if(!UUID.test(String(workspace.profileId))||tenantRef!==`profile:${workspace.profileId}`)return null;}
 else if(tenantRef&&tenantRef!==`account:${session.id}`)return null;
 return JSON.stringify([accountContextKey(session),tenantRef||'',workspace?.profileId||'',workspace?.type||'',workspace?.verified===true]);
};
const patterns={
 student:/\b(alumn\w*|miembr\w*|soci[oa]s?|student\w*|athletes?|eleves?|alunos?|alliev\w*|schuler\w*|estudyante\w*)\b|นักเรียน/,
 product:/\b(product\w*|catalog\w*|showcase|articul\w*|equipamiento|merchandise|produit\w*|artikel\w*|prodot\w*|produkt\w*|katalog\w*|produkto\w*)\b|สินค้า|แคตตาล็อก/,
 finance:/\b(cobros?|cargos?|cuotas?|pagos?|facturas?|recibos?|gastos?|payments?|fees?|invoices?|receipts?|expenses?|paiements?|faturas?|fattur\w*|rechnungen?|bayad)\b|ชำระเงิน|ใบแจ้งหนี้/,
 event:/\b(eventos?|events?|inscripcion\w*|inscritos?|cartelera|registrations?|evenement\w*|einschreib\w*|eventi|kaganapan)\b|กิจกรรม/,
 session:/\b(clases?|sesion\w*|horarios?|class\w*|sessions?|schedule\w*|cours|lezion\w*|unterricht|klase)\b|ชั้นเรียน|คลาส/,
 document:/\b(document\w*|pdf|contrat\w*|subvencion\w*|archiv\w*|certificate\w*|certifica\w*|contract\w*|report\w*|informe\w*|vertra\w*|ulat)\b|เอกสาร|รายงาน/,
 profile:/\b(perfil\w*|carnet\w*|sport id|profile\w*|identit\w*|licencia\w*|license\w*)\b|โปรไฟล์|ใบอนุญาต/
};
const ambiguous=m=>/\b(no|not|never|nein|nicht|nao|non|huwag)\s+(?:import\w*|crea\w*|sub\w*|upload\w*|public\w*|send\w*)\b|ไม่|ห้าม/.test(m);
export function attachmentIntent(value){
 const t=normal(value).slice(0,1500);if(!t||ambiguous(t))return '';
 const matches=Object.entries(patterns).filter(([,re])=>re.test(t)).map(([k])=>k);
 // A product photo may mention document/archivo only as carrier, not target.
 const specific=matches.filter(k=>k!=='document');return specific.length===1?specific[0]:specific.length>1?'':matches.length===1?matches[0]:'';
}
const headerAliases={name:['nombre','name','producto','product','product name','nombre producto'],summary:['resumen','summary','descripcion corta','short description'],description:['descripcion','description','descripcion completa'],type:['tipo','type','product type','tipo producto'],category:['categoria','category'],price:['precio','price','precio orientativo','reference price'],sku:['sku','referencia','reference'],mode:['modalidad','modo','mode']};
const columns=(header,aliases)=>{const hs=header.map(normal),idx={};for(const [k,names] of Object.entries(aliases)){const matches=hs.map((x,i)=>names.includes(x)?i:-1).filter(i=>i>=0);if(matches.length>1)return null;idx[k]=matches[0]??-1;}return idx;};
const safeCell=(value,max=3000)=>{const v=String(value??'').trim();return v.length<=max&&!/[\u0000-\u001f]/.test(v)&&!(/^[=+@-]/.test(v))?v:'';};
const safePrice=v=>/^\d{1,7}(?:[.,]\d{1,2})?$/.test(v)?v.replace(',','.'):undefined;
function productMap(table){
 if(table?.hasFormula||!Array.isArray(table?.rows)||table.rows.length<2||table.rows.length>201)return null;
 const [header,...data]=table.rows,idx=columns(header,headerAliases);if(!idx||idx.name<0||(![idx.price,idx.sku,idx.category,idx.type].some(i=>i>=0)))return null;
 const seen=new Set(),rows=[];for(const [i,row] of data.entries()){
  if(row.length!==header.length)return null;
  const get=(k,max)=>idx[k]<0?'':safeCell(row[idx[k]],max),name=get('name',140),sku=get('sku',80),price=safePrice(get('price',20)),mode=normal(get('mode',50));
  const fields={name,summary:get('summary',320),description:get('description',3000),type:get('type',80),category:get('category',120),price:price||'',mode:/venta|sale|sell/.test(mode)?'sale':'showcase'};
  const key=normal(sku||name),duplicate=Boolean(key&&seen.has(key));if(key)seen.add(key);
  rows.push({row:i+1,fields,sku,duplicate,missing:['name','summary','description','category'].filter(k=>!fields[k]).concat(fields.mode==='sale'&&!price?['price']:[])});
 }
 return rows;
}
function inferFromTable(table){
 if(table?.hasFormula||!table?.rows?.length)return '';
 const h=table.rows[0].map(normal);
 if(h.some(x=>['nombre','name','first name','first_name'].includes(x))&&h.some(x=>['apellido','apellidos','surname','last name','last_name'].includes(x)))return 'student';
 if(productMap(table))return 'product';
 if(h.some(x=>['importe','amount','total','cuota','payment','precio cuota'].includes(x))&&h.some(x=>['fecha','date','concepto','concept','recibo','receipt','factura'].includes(x)))return 'finance';
 return '';
}
export function inferProductFields(text){
 const raw=String(text||'').slice(0,1500);if(attachmentIntent(raw)!=='product')return {};
 const out={};
 const quoted=raw.match(/(?:producto|product)\s+(?:llamado\s+|named\s+)?["“«]([^"”»\n]{1,140})["”»]/i);
 if(quoted)out.name=safeCell(quoted[1],140);
 const keys=[['name','nombre|name',140],['summary','resumen|summary',320],['description','descripci[oó]n|description',1000],['type','tipo|type',80],['category','categor[ií]a|category',120]];
 for(const [key,re,max] of keys){const m=new RegExp('(?:^|[;\\n])\\s*(?:'+re+')\\s*[:=]\\s*([^;\\n]+)','i').exec(raw);if(m){const v=safeCell(m[1],max);if(v)out[key]=v;}}
 const price=raw.match(/\b(?:precio|price|cuesta|costs?)\s*[:=]?\s*(\d{1,7}(?:[.,]\d{1,2})?)\s*(?:€|eur|euros?)?/i);if(price)out.price=safePrice(price[1]);
 const m=normal(raw);if(/\b(?:escaparate|display|vitrine)\b/.test(m))out.mode='showcase';else if(/\b(?:venta|vender|sale|sell)\b/.test(m))out.mode='sale';
 return out;
}
const fileSummary=d=>({name:d.file.name,type:d.kind,status:d.review.status,reason:d.review.reason,size:d.file.size,summary:d.review.counts||null,dimensions:d.review.dimensions||null,pages:d.review.pages||null});
export function createConversationalAttachments({sessionSource,workspaceSource=()=>null,tenantRef,isCurrent,ops,authenticate,prompt='',now=Date.now,locale='es'}){
 const initial=validScope(sessionSource(),workspaceSource(),tenantRef);
 const live=()=>Boolean(initial&&typeof isCurrent==='function'&&isCurrent()===true&&validScope(sessionSource(),workspaceSource(),tenantRef)===initial&&!disposed);
 let disposed=false,revision=0,controller=null,batch=null,target='',intentFields={},token=null,expires=0,consumed=false,forceClarify=false;
 const clear=()=>{revision++;controller?.abort();controller=null;batch=null;target='';intentFields={};token=null;expires=0;consumed=false;forceClarify=false;};
 const changed=()=>clear();
 if(typeof window!=='undefined')for(const e of [accountContextChanged,'kx-workspace-identity-changed','pagehide'])window.addEventListener(e,changed);
 const dispose=()=>{disposed=true;clear();if(typeof window!=='undefined')for(const e of [accountContextChanged,'kx-workspace-identity-changed','pagehide'])window.removeEventListener(e,changed);};
 const valid=()=>live()&&batch&&now()<=expires&&!consumed;
 const permitProduct=()=>{const s=sessionSource(),w=workspaceSource();return Boolean(s?.club_id?['direccion','coordinacion','secretaria','comunicacion'].includes(s.rol):w?.type==='marca');};
 const mint=()=>{token=Object.freeze({});expires=now()+180000;return token;};
 const blocked=(reason='scope')=>({kind:'blocked',reason,token:null,files:[]});
 const state=()=>{
  if(!valid()){clear();return blocked();}
  const entries=batch.entries,files=entries.map(fileSummary),tables=entries.flatMap(x=>x.tables||[]);
  const recognized=tables.map(inferFromTable).filter(Boolean);
  const guesses=[...new Set(recognized)];
  const currentTarget=forceClarify?'':target||(guesses.length===1?guesses[0]:'');
  const products=tables.flatMap(t=>productMap(t)||[]);
  const studentRows=entries.flatMap(e=>e.students||[]);
  const fileKeys=new Set(),crossStudent=studentRows.map(r=>{const key=normal(r.email||r.name+' '+r.surname),dup=r.duplicate||fileKeys.has(key);fileKeys.add(key);return {...r,duplicate:dup};});
  const productKeys=new Set(),crossProducts=products.map(r=>{const key=normal(r.sku||r.fields.name),dup=r.duplicate||Boolean(key&&productKeys.has(key));if(key)productKeys.add(key);return {...r,duplicate:dup};});
  const rows=currentTarget==='student'&&crossStudent.length?crossStudent:currentTarget==='product'?crossProducts:[];
  const photoFiles=entries.filter(d=>photoTypes.includes(d.kind)&&d.review.status!=='unreadable');
  const singleProduct=currentTarget==='product'&&crossProducts.length<=1&&permitProduct()&&photoFiles.length<=4&&(crossProducts.length===1&&!crossProducts[0].duplicate||photoFiles.length>0||Object.keys(intentFields).length>0);
  const stageAllowed=Boolean(currentTarget&&attachmentScope(sessionSource(),workspaceSource(),tenantRef)&&!entries.some(e=>e.kind==='docx')&&inlineAnalysisBatch(batch.inspection));
  const reason=!currentTarget?'askTarget':currentTarget==='product'&&crossProducts.length>1?'multiProduct':currentTarget==='product'&&!permitProduct()?'readOnly':currentTarget==='product'&&photoFiles.length>4?'tooManyPhotos':currentTarget==='student'&&!crossStudent.length?'mappingRequired':entries.some(e=>e.review.status==='manual')?'manualReview':'review';
  return Object.freeze({kind:currentTarget?'ready':'clarify',target:currentTarget||null,reason,token,files,summary:{rows:rows.length||tables.reduce((n,t)=>n+Math.max(0,t.rows.length-1),0),duplicates:rows.length?rows.filter(r=>r.duplicate).length:null,missing:currentTarget==='product'?crossProducts.filter(r=>r.missing.length).length:0,serverDuplicate:'pending'},canStage:stageAllowed,canImport:Boolean(stageAllowed&&sessionSource()?.club_id&&((currentTarget==='student'&&['direccion','coordinacion','secretaria'].includes(sessionSource().rol))||(currentTarget==='finance'&&['direccion','coordinacion','economia'].includes(sessionSource().rol)))),canProduct:Boolean(singleProduct),privatePreview:rows.length>0||entries.some(e=>e.text)});
 };
 async function attach(files){
  clear();if(!live())return blocked();
  const input=Array.from(files||[]),limit=migrationFileLimits;let total=0;
  if(!input.length||input.length>limit.files)return blocked('count');
  const docx=input.filter(f=>ext(f)==='docx'),native=input.filter(f=>ext(f)!=='docx');
  for(const f of input)if(typeof File==='undefined'||!(f instanceof File)||!f.size||f.size>limit.each||(total+=f.size)>limit.total||f.name.length>255||/[\u0000-\u001f\/\\]/.test(f.name))return blocked('format');
  if(docx.some(f=>f.type&&!['application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/octet-stream'].includes(f.type)))return blocked('format');
  const rev=revision;controller=new AbortController();const signal=controller.signal;
  const check=()=>live()&&rev===revision&&!signal.aborted;
  try{
   if(native.length){const inspected=await inspectMigrationFiles(native);if(!check())return blocked();if(!inspected.ok)return blocked(inspected.reason);}
   const entries=[];
   for(const f of input){let result;const kind=ext(f);
    if(kind==='docx'){try{const d=await readAssistDocx(f,{signal});result={review:{status:d.text?'ready':'manual',reason:d.text?'docxRead':'emptyDocument'},text:d.text};}catch{result={review:{status:'unreadable',reason:'unsupportedDocument'}};}}
    else result=await readAssistAttachment(f,{signal});
    if(!check())return blocked();
    if(result.review.status==='unreadable')return blocked(result.review.reason||'format');
    const students=['csv','xlsx'].includes(kind)?await reviewStudentAttachment(f,{signal}):null;if(!check())return blocked();
    entries.push({file:f,kind,review:result.review,tables:result.tables||[],text:result.text||'',students:students||[]});
   }
   batch={entries,inspection:{ok:true,files:input,rows:entries.map(e=>({name:e.file.name,size:e.file.size,type:e.kind,summary:e.review.counts||null,localReview:e.review})),total}};
   mint();return state();
  }catch{return blocked(check()?'format':'scope');}
 }
 function respond(text){if(!valid()){clear();return blocked();}const normalized=normal(text),next=attachmentIntent(text);const specific=Object.entries(patterns).filter(([k,re])=>k!=='document'&&re.test(normalized));forceClarify=ambiguous(normalized)||specific.length>1;if(next&&!forceClarify)target=next;if(next==='product'&&!forceClarify)intentFields={...intentFields,...inferProductFields(text)};mint();return state();}
 const assertToken=t=>{if(!valid()||t!==token){if(!valid())clear();throw Error('KX_ATTACHMENT_CONTEXT_CHANGED');}};
 const preview=t=>{assertToken(t);const data=state();const seen=new Set(),mark=(rows,key)=>rows.map(r=>{const k=key(r),duplicate=r.duplicate||Boolean(k&&seen.has(k));if(k)seen.add(k);return {...r,duplicate};});return {target:data.target,studentRows:data.target==='student'?mark(batch.entries.flatMap(e=>e.students||[]),r=>normal(r.email||r.name+' '+r.surname)).slice(0,20):[],productRows:data.target==='product'?mark(batch.entries.flatMap(e=>(e.tables||[]).flatMap(t=>productMap(t)||[])),r=>normal(r.sku||r.fields.name)).slice(0,20):[],documents:batch.entries.filter(e=>e.text).map(e=>({name:e.file.name,excerpt:e.text.slice(0,4000)}))};};
 const transportInspection=(t,{confirmed=false}={})=>{assertToken(t);if(confirmed!==true||!state().canStage)throw Error('KX_ATTACHMENT_SCOPE');return batch.inspection;};
 const takeProduct=(t,{confirmed=false}={})=>{
  assertToken(t);if(confirmed!==true||!state().canProduct)throw Error('KX_ATTACHMENT_SCOPE');
  const product=batch.entries.flatMap(e=>(e.tables||[]).flatMap(t=>productMap(t)||[]))[0];
  const initialFields={...(product?.fields||{}),...intentFields},initialFiles=batch.entries.filter(e=>photoTypes.includes(e.kind)).map(e=>e.file);
  consumed=true;clear();return {initialFields,initialFiles};
 };
 const inlineAnalysis=async(t,{confirmed=false}={})=>{const inspection=transportInspection(t,{confirmed});if(!ops||typeof authenticate!=='function')throw Error('KX_ATTACHMENT_SCOPE');const exactToken=t;
  const guard=()=>valid()&&token===exactToken;const client=createInlineFileAnalysis({ops,tenantRef,userId:sessionSource().id,isCurrent:guard,authenticate,prompt});const quota=await client.inspect(inspection);assertToken(t);return {client,quota};};
 return Object.freeze({attach,respond,preview,transportInspection,takeProduct,inlineAnalysis,clear,dispose});
}
