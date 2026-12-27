import {backend} from '../core/backend.js';
import {esc,money,dtFmt,humanError} from '../core/utils.js';
import {captureCommerceContext,requireCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {openDetail,openForm,closeModal,toast} from '../ui/components.js';
import {transferCopy as c} from '../i18n/showcase-transfer-copy.js';
const missing=e=>/PGRST202|42883|could not find the function|does not exist/i.test([e?.code,e?.message].join(' '));
export const transferRequestsLabel=()=>c(0);
export const transferRequestLabel=()=>c(3);
export async function transferRequestAvailable(productId){try{return (await backend.globalReadRpc('app_kx_showcase_transfer_availability_v1',{p_product_id:productId}))?.request_available===true;}catch(e){if(!missing(e))throw e;return false;}}
export async function openTransferRequest(items,{valid=captureCommerceContext()}={}){
 if(!valid()||!Array.isArray(items)||!items.length)return;
 const rows=items.map(x=>({product_id:x.product_id,quantity:x.quantity,variant:x.variant||null}));
 // Reuse key across a retried confirmation, no local financial state.
 const requestKey=crypto.randomUUID();
 const form=openForm({title:c(3),subtitle:c(2),fields:[],submitText:c(1),closeOnlyOwned:true,onSubmit:async()=>{requireCommerceContext(valid);const out=await backend.globalWriteRpc('app_kx_showcase_transfer_request_v1',{p_items:rows,p_request_key:requestKey});requireCommerceContext(valid);if(!out?.id)throw Error('TRANSFER_REQUEST_UNCONFIRMED');toast(c(4));closeModal();await openTransferRequests();}});bindCommerceViewGuard(valid,{wrap:form.wrap,close:closeModal});
}
export async function openTransferRequests(providerId=null){
 const valid=captureCommerceContext();if(!valid())return;let rows;
 try{rows=await backend.globalReadRpc('app_kx_showcase_transfer_list_v1',{p_provider_id:providerId});requireCommerceContext(valid);}catch(e){if(valid())toast(missing(e)?c(15):humanError(e)||c(15),'warning');return;}
 if(!Array.isArray(rows))return;
 const status={requested:5,accepted:6,declined:7,cancelled:8,expired:9};
 const render=row=>`<article class="showcase-order-card"><header><div><span class="page-kicker">${esc(c(status[row.status]??15))}</span><strong>${esc(row.seller_name||'Showcase')}</strong><small>${esc(dtFmt(row.created_at))} · ${esc(dtFmt(row.expires_at))}</small></div><strong>${esc(money(Number(row.amount_minor)/100))}</strong></header><ul>${(row.lines||[]).map(line=>`<li>${esc(line.name)} · ${Number(line.quantity)} × ${esc(money(Number(line.unit_amount_minor)/100))}</li>`).join('')}</ul><p>${esc(c(14))}</p><footer class="row-actions">${providerId&&row.status==='requested'?`<button class="btn btn-primary" data-transfer-action="accept" data-transfer-id="${esc(row.id)}">${esc(c(10))}</button><button class="btn btn-ghost" data-transfer-action="decline" data-transfer-id="${esc(row.id)}">${esc(c(11))}</button>`:!providerId&&['requested','accepted'].includes(row.status)?`<button class="btn btn-ghost" data-transfer-action="cancel" data-transfer-id="${esc(row.id)}">${esc(c(12))}</button>`:''}</footer></article>`;
 const modal=openDetail({title:c(0),body:`<p>${esc(c(2))}</p><div class="showcase-order-portal">${rows.map(render).join('')||`<p>${esc(c(13))}</p>`}</div>`});bindCommerceViewGuard(valid,modal);
 modal.wrap.querySelectorAll('[data-transfer-action]').forEach(button=>button.addEventListener('click',()=>{if(!valid())return;const action=button.dataset.transferAction;const form=openForm({title:c(16),subtitle:c(2),fields:[],submitText:button.textContent,closeOnlyOwned:true,onSubmit:async()=>{requireCommerceContext(valid);await backend.globalWriteRpc('app_kx_showcase_transfer_action_v1',{p_id:button.dataset.transferId,p_operation:action,p_provider_id:providerId});requireCommerceContext(valid);modal.close();await openTransferRequests(providerId);}});bindCommerceViewGuard(valid,{wrap:form.wrap,close:closeModal});}));
}
