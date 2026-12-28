import {readAssistAttachment} from './assist-attachments.js';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const mime=Object.freeze({pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'});
const kinds=new Set(['card','license','certificate','other']);
const norm=v=>String(v||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const contains=(text,name)=>` ${text} `.includes(` ${name} `);
export const federationDocumentKinds=[...kinds];
export const federationDocumentAccept='.pdf,.jpg,.jpeg,.png,.webp';
export function federationDocumentScope(s,club){return Boolean(uuid.test(String(s?.id||''))&&uuid.test(String(club||''))&&s.club_id===club&&!s.support_mode&&!s.platform_legal_required&&!s.birth_date_required&&s.scope!=='kombax'&&['direccion','secretaria'].includes(s.rol)&&(!s.active_club_role||s.active_club_role===s.rol));}
// Names are read ONLY from a fresh permission-filtered roster; suggestions never resolve homonyms or invent identities.
export function suggestFederationDocument(text,filename,members){
 const body=norm(text),file=norm(filename),source=body||file,sourceKind=body?'content':'filename';
 const known=(members||[]).filter(m=>uuid.test(String(m.id||''))&&['activo','prealta'].includes(m.state)&&norm(m.name).split(' ').length>=2);
 const hits=known.filter(m=>contains(source,norm(m.name)));
 // If the full name is itself a substring of a longer full name, both candidates are retained and require review.
 const matched=hits.length===1?hits[0]:null;
 const types=Object.entries({card:/\b(?:carnet|carn[eé]|card|tarjeta|carte|cartao)\b/,license:/\b(?:licencia|licence|license|licenza|lizenz)\b/,certificate:/\b(?:certificado|certificate|certificat|diploma|diplome|attestation)\b/}).filter(([,re])=>re.test(source));
 return {memberId:matched?.id||'',kind:types.length===1?types[0][0]:'other',source:sourceKind,ambiguous:hits.length>1};
}
export async function inspectFederationDocument(file,members,{reader=readAssistAttachment,signal}={}){
 const ext=String(file?.name||'').split('.').pop().toLowerCase(),type=mime[ext];
 if(!type||!file?.size||file.size>10485760||String(file.name).length>200||/[\u0000-\u001f\/\\]/.test(file.name))throw Error('FED_DOC_FORMAT');
 const result=await reader(file,{signal});if(signal?.aborted||result?.review?.status==='unreadable'||!result?.review)throw Error('FED_DOC_FORMAT');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
 const localText=result.text||'';return {file,type,ext:ext==='jpeg'?'jpg':ext,digest,review:result.review,localText,suggestion:suggestFederationDocument(localText,file.name,members)};
}
export function createFederationDocumentIntake({clubId,isCurrent,read,write,upload,authenticate}){
 const check=()=>{if(!isCurrent())throw Error('FED_DOC_SCOPE');return true;};
 const auth=async()=>{check();if(await authenticate()!==true)throw Error('FED_DOC_SCOPE');check();};
 const list=async({memberId=null,documentId=null}={})=>{await auth();const result=await read('app_kx_club_fed_files_list_20235',{p_club_id:clubId,p_socio_id:memberId,p_document_id:documentId});check();if(!Array.isArray(result)||result.some(r=>r.club_id!==clubId||!uuid.test(String(r.socio_id||''))||!uuid.test(String(r.id||''))||memberId&&r.socio_id!==memberId||documentId&&r.id!==documentId))throw Error('FED_DOC_READBACK');return result;};
 const members=async()=>{await auth();const rows=await read('app_kx_club_fed_files_members_20235',{p_club_id:clubId});check();if(!Array.isArray(rows)||rows.some(r=>!uuid.test(String(r.id||''))||typeof r.name!=='string'||!['activo','prealta'].includes(r.state))||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('FED_DOC_READBACK');return rows;};
 const finalize=async(id,expected)=>{await auth();const final=await write('app_kx_club_fed_files_finalize_20235',{p_club_id:clubId,p_document_id:id},check);check();if(final?.id!==id||final.estado!=='vigente'||final.socio_id!==expected.memberId||final.kind!==expected.kind)throw Error('FED_DOC_FINALIZE');const rows=await list({memberId:expected.memberId,documentId:id});if(rows.length!==1||rows[0].estado!=='vigente'||rows[0].kind!==expected.kind||rows[0].filename!==expected.filename||rows[0].mime_type!==expected.type)throw Error('FED_DOC_READBACK');return rows[0];};
 const save=async(row,{memberId,kind,confirmed,requestId})=>{
  if(confirmed!==true||!uuid.test(String(memberId||''))||!uuid.test(String(requestId||''))||!kinds.has(kind)||!row?.file||!mime[row.ext])throw Error('FED_DOC_CONFIRM');
  const roster=await members();if(!roster.some(r=>r.id===memberId))throw Error('FED_DOC_MEMBER_INVALID');check();
  const expected={memberId,kind,filename:row.file.name,type:row.type};
  const reserve=await write('app_kx_club_fed_files_reserve_20235',{p_club_id:clubId,p_socio_id:memberId,p_kind:kind,p_filename:row.file.name,p_mime_type:row.type,p_size:row.file.size,p_digest:row.digest,p_request_id:requestId},check);check();
  if(!uuid.test(String(reserve?.id||''))||reserve.storage_path!==`${clubId}/${reserve.id}.${row.ext}`||!['pendiente','vigente'].includes(reserve.state))throw Error('FED_DOC_RESERVATION');
  // Finalize first when recovering an uncertain upload; never overwrite or delete private evidence.
  if(reserve.state==='vigente')return finalize(reserve.id,expected);
  try{await upload('kx-entity-documents',reserve.storage_path,new File([row.file],row.file.name,{type:row.type}),false,check);check();}
  catch(error){check();if(!/already exists|duplicate|409/i.test(String(error?.message||'')))throw error;}
  return finalize(reserve.id,expected);
 };
 return {members,list,save,recover:async row=>finalize(row.id,{memberId:row.socio_id,kind:row.kind,filename:row.filename,type:row.mime_type})};
}
