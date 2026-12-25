import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {financePdf} from '../core/private-finance-pdf.js';
import {mountPrivatePdfViewer} from '../core/private-pdf-viewer.js';
import {eventPaymentPdfInput} from '../core/event-payment-documents.js';
import {openDetail} from '../ui/components.js';
import {esc} from '../core/utils.js';
import {eventPaymentDocCopy as L} from '../i18n/event-payment-doc-copy.js';
// One authorized request for each view. Never store payment data or PDF blobs in local storage.
export function openEventPaymentDocument({orderId,eventId,role,logo=''}){
 if(!state.session?.id||state.session.support_mode||!orderId||!eventId||!['buyer','organizer'].includes(role))return;
 const context=accountContextKey(state.session);
 const modal=openDetail({title:L(0),subtitle:L('KOMBAX Events'),width:'820px',closeMode:'back',body:`<p>${esc(L(5))}</p><div class="row-actions"><button type="button" class="btn btn-ghost" data-kx-event-doc-kind="receipt">${esc(L(1))}</button><button type="button" class="btn btn-ghost" data-kx-event-doc-kind="invoice_draft">${esc(L(3))}</button></div><p role="status" data-kx-event-doc-status></p><div data-kx-event-doc-view></div>`});
 const view=modal.wrap.querySelector('[data-kx-event-doc-view]'),status=modal.wrap.querySelector('[data-kx-event-doc-status]');
 let invalid=false,seq=0,dispose=null;
 const clear=()=>{dispose?.();dispose=null;view.replaceChildren();};
 const invalidate=()=>{invalid=true;seq++;clear();status.textContent=L(10);modal.wrap.querySelectorAll('button[data-kx-event-doc-kind]').forEach(x=>x.disabled=true);};
 const events=[accountContextChanged,'kombax-identity-changed','uw-kombax-private-context-changed','hashchange','popstate'];
 const close=()=>{invalidate();events.forEach(e=>window.removeEventListener(e,invalidate));};
 events.forEach(e=>window.addEventListener(e,invalidate));
 // The event is dispatched before removing the active modal layer.
 modal.wrap.addEventListener('kx:modal-before-close',close,{once:true});
 const valid=n=>!invalid&&n===seq&&modal.wrap.isConnected&&accountContextKey(state.session)===context&&!state.session?.support_mode;
 async function render(kind,confirm=false){const n=++seq;clear();status.textContent=L(4);
  const args={p_order_id:orderId,p_event_id:eventId,p_role:role,p_kind:kind,p_confirm:confirm};
  try{
   if(!valid(n))return;
   const data=await backend.globalWriteRpc('app_kx_event_payment_document_v1',args);
   if(!valid(n))return;
   const input=eventPaymentPdfInput(data,{role,logo,L}),blob=await financePdf(input);
   if(!valid(n))return;
   status.textContent=kind==='invoice_draft'?L(9):data.issued?L(7):L(8);
   if(kind==='receipt'&&!data.issued){
    const button=document.createElement('button');button.type='button';button.className='btn btn-primary';button.textContent=L(2);
    button.onclick=()=>{if(!valid(n)||button.disabled)return;button.disabled=true;void render('receipt',true);};view.append(button);
   }
   dispose=mountPrivatePdfViewer(view,blob,{filename:data.issued?`${data.reference}.pdf`:kind==='invoice_draft'?'kombax-evento-borrador-no-fiscal.pdf':'kombax-evento-vista-previa.pdf',valid:()=>valid(n),L});
  }catch{if(valid(n))status.textContent=L(6);}
 }
 modal.wrap.querySelectorAll('[data-kx-event-doc-kind]').forEach(b=>b.onclick=()=>void render(b.dataset.kxEventDocKind));void render('receipt');return modal;
}
