import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {extractEntityPdfText} from '../core/entity-pdf-text.js';
import {entityPdfCopy as C} from '../i18n/entity-pdf-copy.js';
import {esc} from '../core/utils.js';
import {openDetail,confirmDialog,toast} from './components.js';
const BUCKET='kx-entity-documents';
export function pdfIndexActions(doc){
 if(doc.mime_type!=='application/pdf'||!['vigente','archivado','sustituido'].includes(doc.estado))return '';
 const button=(action,label)=>`<button type="button" class="btn btn-ghost btn-sm" data-doc-action="${action}" data-id="${esc(doc.id)}">${esc(label)}</button>`;
 return (doc.pdf_indexed?`<small>${esc(C('indexed'))}</small>`+button('pdf_remove',C('remove')):'')+(doc.estado==='vigente'?button('pdf_index',C('index')):'');
}
export async function reviewEntityPdf(doc,club,reload){
 const key=accountContextKey(state.session),controller=new AbortController();
 const modal=openDetail({title:C('review'),subtitle:C('local'),body:`<p data-pdf-status role="status">${esc(C('processing'))}</p><textarea data-pdf-text data-kx-user-content rows="12" maxlength="40000" hidden disabled></textarea><label data-pdf-confirm-wrap hidden><input type="checkbox" data-pdf-confirm disabled> ${esc(C('confirm'))}</label>`,actions:`<button type="button" class="btn btn-primary" data-pdf-save disabled>${esc(C('save'))}</button>`});
 const status=modal.wrap.querySelector('[data-pdf-status]'),field=modal.wrap.querySelector('[data-pdf-text]'),checked=modal.wrap.querySelector('[data-pdf-confirm]'),save=modal.wrap.querySelector('[data-pdf-save]');
 const current=()=>!controller.signal.aborted&&modal.wrap.isConnected&&state.session?.club_id===club&&key===accountContextKey(state.session);
 const guard=()=>{if(!current())throw Error('KX_PDF_CONTEXT_CHANGED');};
 const cleanup=()=>{controller.abort();field.value='';field.hidden=true;field.disabled=true;checked.checked=false;checked.disabled=true;save.disabled=true;window.removeEventListener(accountContextChanged,changed);};
 const changed=()=>{cleanup();status.textContent=C('changed');};
 modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});window.addEventListener(accountContextChanged,changed,{once:true});
 try{
  guard();const access=await backend.globalWriteRpc('app_kx_entity_docs_access',{p_club_id:club,p_id:doc.id,p_action:'view'});guard();if(access?.mime_type!=='application/pdf')throw Error('KX_PDF_SIZE_OR_FORMAT');
  const blob=await backend.download(BUCKET,access.storage_path,60);guard();const extracted=await extractEntityPdfText(blob,{signal:controller.signal});guard();
  field.value=extracted.text;field.hidden=false;field.disabled=false;checked.disabled=false;modal.wrap.querySelector('[data-pdf-confirm-wrap]').hidden=false;
  status.textContent=extracted.emptyPages?C('partial'):'';
  const validate=()=>{save.disabled=!current()||!checked.checked||!field.value.trim();};
  field.oninput=()=>{checked.checked=false;validate();};checked.onchange=validate;
  save.onclick=async()=>{if(save.disabled)return;save.disabled=true;try{guard();if(!checked.checked)throw Error('KX_PDF_REVIEW_REQUIRED');const result=await backend.globalWriteRpc('app_kx_entity_pdf_index_set',{p_club_id:club,p_id:doc.id,p_expected:doc.actualizado_en,p_text:field.value,p_pages:extracted.pages,p_empty_pages:extracted.emptyPages,p_confirm:true});guard();if(result?.ok!==true)throw Error('KX_PDF_INDEX_UNCONFIRMED');cleanup();modal.close();toast(C('done'));await reload();}catch(e){if(current()){status.textContent=C('error')+' KX_PDF_INDEX_SAVE';validate();}}};
 }catch(e){if(current()){status.textContent=e.message==='KX_PDF_NO_SELECTABLE_TEXT'?C('noText'):C('error')+' '+(/^KX_PDF_[A-Z_]+$/.test(e.message)?e.message:'KX_PDF_EXTRACTION');}}
}
export function removeEntityPdfIndex(doc,club,reload){
 const key=accountContextKey(state.session);
 confirmDialog(C('remove'),C('removeConfirm'),async()=>{if(key!==accountContextKey(state.session)||state.session?.club_id!==club)throw Error('KX_PDF_CONTEXT_CHANGED');
 const result=await backend.globalWriteRpc('app_kx_entity_pdf_index_remove',{p_club_id:club,p_id:doc.id,p_expected:doc.actualizado_en});if(result?.ok!==true)throw Error('KX_PDF_INDEX_UNCONFIRMED');if(key===accountContextKey(state.session)){toast(C('removed'));await reload();}},{confirmText:C('remove')});
}
