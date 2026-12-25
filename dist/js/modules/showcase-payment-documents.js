import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {financePdf,documentBrandLogo} from '../core/private-finance-pdf.js';
import {mountPrivatePdfViewer} from '../core/private-pdf-viewer.js';
import {showcaseDocumentEligibleStatus,showcaseDocumentPdfInput} from '../core/showcase-payment-document-model.js';
import {showcaseDocumentCopy as C} from '../i18n/showcase-payment-document-copy.js';
import {getLocale} from '../i18n/index.js';
import {openDetail} from '../ui/components.js';
import {esc} from '../core/utils.js';

const identityChange='kombax-identity-changed';
export const showcaseDocumentButton=o=>o?.id&&showcaseDocumentEligibleStatus(o.status)?`<button type="button" class="btn btn-ghost btn-sm" data-kx-showcase-payment-document="${esc(o.id)}">${esc(C('documents'))}</button>`:'';
export function bindShowcasePaymentDocuments(root,providerId=null){
 if(!root)return;const context=accountContextKey(state.session);
 root.querySelectorAll('[data-kx-showcase-payment-document]').forEach(button=>button.onclick=()=>{
   if(!state.session?.id||state.session.support_mode||context!==accountContextKey(state.session)||!button.isConnected)return;
   openShowcasePaymentDocuments(button.dataset.kxShowcasePaymentDocument,providerId);
 });
}
export function openShowcasePaymentDocuments(orderId,providerId=null){
 if(!state.session?.id||state.session.support_mode||!orderId)return;
 const key=accountContextKey(state.session),scope=state.route,modal=openDetail({title:C('documents'),subtitle:C('safe'),body:`<div class="row-actions"><button type="button" class="btn btn-primary" data-showcase-doc-kind="receipt">${esc(C('receipt'))}</button><button type="button" class="btn btn-ghost" data-showcase-doc-kind="invoice_draft">${esc(C('invoice'))}</button></div><p role="status" data-showcase-doc-status></p><div data-showcase-doc-viewer></div>`});
 const wrap=modal.wrap,status=wrap.querySelector('[data-showcase-doc-status]'),host=wrap.querySelector('[data-showcase-doc-viewer]');
 let valid=true,seq=0,dispose=null;
 const active=()=>valid&&wrap.isConnected&&state.route===scope&&accountContextKey(state.session)===key&&!state.session?.support_mode;
 const cleanup=()=>{valid=false;seq++;dispose?.();dispose=null;host.replaceChildren();window.removeEventListener(accountContextChanged,invalidate);window.removeEventListener(identityChange,invalidate);window.removeEventListener('hashchange',invalidate);};
 const invalidate=()=>{cleanup();modal.close();};
 window.addEventListener(accountContextChanged,invalidate);window.addEventListener(identityChange,invalidate);window.addEventListener('hashchange',invalidate);
 wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
 const viewerCopy=s=>C(({[C('download','es')]:'download',[C('previous','es')]:'previous',[C('next','es')]:'next',[C('loading','es')]:'loading',[C('previewError','es')]:'previewError'})[s]||s);
 async function render(kind){
  if(!active())return;const revision=++seq;dispose?.();dispose=null;host.replaceChildren();status.textContent=C('loading');
  try{
   const doc=await backend.globalReadRpc('app_kx_showcase_payment_document_v1',{p_order_id:orderId,p_provider_id:providerId,p_kind:kind});
   if(revision!==seq||!active())return;
   if(!doc?.available||doc.kind!==kind){status.textContent=C('unavailable');return;}
   const safeLogo=documentBrandLogo(doc.logo_url)||documentBrandLogo('/assets/kombax-symbol.png');
   const input=showcaseDocumentPdfInput(doc,{C,locale:getLocale(),logo:safeLogo,imageFor:documentBrandLogo});
   const blob=await financePdf(input);
   if(revision!==seq||!active())return;
   status.textContent=doc.test_mode?C('demo'):doc.refund_processing?C('processing'):kind==='invoice_draft'?C('draft'):C('confirmed');
   dispose=mountPrivatePdfViewer(host,blob,{filename:kind==='receipt'?doc.document_number:'KOMBAX-'+C('draftFilename')+'-'+doc.order_number,valid:()=>active()&&revision===seq,L:viewerCopy});
  }catch{if(revision===seq&&active())status.textContent=C('unavailable');}
 }
 wrap.querySelectorAll('[data-showcase-doc-kind]').forEach(b=>b.onclick=()=>render(b.dataset.showcaseDocKind));void render('receipt');
 return modal;
}
