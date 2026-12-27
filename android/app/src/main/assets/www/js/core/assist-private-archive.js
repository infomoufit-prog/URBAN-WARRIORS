import {attachmentScope,inspectMigrationFiles} from './assist-attachments.js';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const MIME=Object.freeze({pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',csv:'text/csv',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
const CATEGORIES=['facturas','gastos','fiscalidad','federativas','subvenciones','otro'];
const roleCategories={direccion:CATEGORIES,secretaria:['federativas','otro'],economia:['facturas','gastos','fiscalidad','subvenciones']};
const normalize=v=>String(v||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
const extension=f=>String(f?.name||'').split('.').pop().toLowerCase();
export const archiveIntent=text=>!/^\s*(?:no|nunca|como|donde|how|where|don't|do not)\b/i.test(normalize(text))&&/(?:บันทึกในคลัง|\b(?:archiv(?:a|ar|e|em)|arxiv(?:a|ar)|guardar en (?:el )?archivo|archive|archiver|archiviare|archivieren|arquivar|i-archive)\b)/i.test(normalize(text));
const categoryWords={facturas:/\b(?:facturas?|invoices?|factures?|fattur[ae]|rechnungen?|faturas?)\b/,gastos:/\b(?:gastos?|expenses?|depenses?|spese|ausgaben|despesas?)\b/,fiscalidad:/\b(?:fiscalidad|tax|fiscalite|fiscalita|steuern|fiscalidade)\b/,federativas:/\b(?:federativas?|federacion|federation|federazione|verband|federacao)\b/,subvenciones:/\b(?:subvenciones?|grants?|subventions?|sovvenzioni|forderungen|subvencoes?)\b/,otro:/\b(?:otros?|other|autres?|altro|sonstiges|outros?)\b/};
export function archiveCategory(text){const q=normalize(text);const keys=Object.entries(categoryWords).filter(([,re])=>re.test(q)).map(([k])=>k);return keys.length===1?keys[0]:null;}
export function privateArchiveScope(session,workspace,tenantRef){
 const key=attachmentScope(session,workspace,tenantRef);if(!key)return null;
 if(session.club_id){const categories=roleCategories[session.rol];if(!categories)return null;return {key,actor:session.id,id:session.club_id,kind:'entity',target:{p_club_id:session.club_id},bucket:'kx-entity-documents',categories:[...categories]};}
 if(!['marca','federacion'].includes(workspace?.type)||workspace?.verified!==true)return null;
 return {key,actor:session.id,id:workspace.profileId,kind:'profile',target:{p_profile_id:workspace.profileId},bucket:'kx-profile-documents',categories:[...CATEGORIES]};
}
export function createPrivateArchive({getContext,isCurrent,transport,allowManagement=async()=>false,spreadsheetEnabled=()=>globalThis.window?.UW_CONFIG?.release?.backendCapabilities?.assistPrivateArchive20232===true,now=Date.now}){
 const initial=getContext(),scope=privateArchiveScope(initial.session,initial.workspace,initial.tenantRef);let offer=null,used=false,disposed=false;
 const live=()=>{const c=getContext(),s=privateArchiveScope(c.session,c.workspace,c.tenantRef);return !disposed&&Boolean(scope&&s&&s.key===scope.key&&s.actor===scope.actor&&isCurrent());};
 const guard=()=>{if(!live())throw Error('ARCHIVE_SCOPE');return true;};
 const rpc=(action,args)=>`app_kx_${scope.kind}_docs_${action}`;
 async function prepare(files,category){guard();offer=null;used=false;if(!scope.categories.includes(category))throw Error('ARCHIVE_CATEGORY');
 const list=Array.from(files||[]);if(!list.length||list.length>5||list.some(f=>!MIME[extension(f)]||['csv','xlsx'].includes(extension(f))&&!spreadsheetEnabled()||f.name.length>200))throw Error('ARCHIVE_FORMAT');
 if(new Set(list.map(f=>normalize(f.name))).size!==list.length)throw Error('ARCHIVE_DUPLICATE');
 const inspected=await inspectMigrationFiles(list,{localReview:true});guard();if(!inspected.ok||inspected.rows.some(r=>r.localReview?.status==='unreadable'))throw Error('ARCHIVE_FORMAT');
 if(!await allowManagement()){guard();throw Error('ARCHIVE_PERMISSION');}guard();
 const entries=list.map(f=>Object.freeze({file:f,name:f.name,mime:MIME[extension(f)],ext:extension(f)==='jpeg'?'jpg':extension(f),size:f.size}));
 offer={token:Object.freeze({}),expires:now()+180000,category,entries};return {token:offer.token,category,items:entries.map(({name,mime,size})=>({name,mime,size}))};
 }
 async function confirm(token,{confirmed=false}={}){
 guard();if(!offer||offer.token!==token||used||now()>offer.expires||confirmed!==true)throw Error('ARCHIVE_CONFIRM');used=true;
 const p=offer;const completed=[];let pending=null;
 try{if(!await allowManagement())throw Error('ARCHIVE_PERMISSION');guard();
 for(const row of p.entries){
  guard();const reserved=await transport.write(rpc('reserve'),{...scope.target,p_nombre:row.name,p_category:p.category,p_metadata:{},p_filename:row.name,p_mime_type:row.mime,p_size:row.size,p_replace:null},guard);guard();
  if(!UUID.test(String(reserved?.id||''))||reserved.storage_path!==`${scope.id}/${reserved.id}.${row.ext}`)throw Error('ARCHIVE_RESERVATION');
  pending=reserved.id;
  const normalized=new File([row.file],row.name,{type:row.mime});await transport.upload(scope.bucket,reserved.storage_path,normalized,false,guard);guard();
  const final=await transport.write(rpc('finalize'),{...scope.target,p_id:reserved.id},guard);guard();
  if(final?.id!==reserved.id||final.estado!=='vigente')throw Error('ARCHIVE_FINALIZE');
  const rows=await transport.read(rpc('list'),{...scope.target,p_query:row.name,p_status:'vigente'});guard();
  const match=Array.isArray(rows)&&rows.find(r=>r.id===reserved.id&&r.filename===row.name&&r.nombre===row.name&&r.category===p.category&&r.mime_type===row.mime&&r.estado==='vigente'&&r[scope.kind==='entity'?'club_id':'profile_id']===scope.id);
  if(!match)throw Error('ARCHIVE_READBACK');completed.push({id:reserved.id,name:row.name});pending=null;
 }
 return {ok:true,verified:true,completed};
 }catch(error){return {ok:false,verified:false,completed,pending,reason:String(error?.message||'ARCHIVE_UNKNOWN')};}
 }
 return {prepare,confirm,categories:scope?.categories||[],cancel(){offer=null;used=true;},dispose(){disposed=true;offer=null;used=true;}};
}
