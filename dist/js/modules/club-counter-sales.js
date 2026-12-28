import {requireRelease} from '../core/release-readiness.js';
import {backend} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {financePdf} from '../core/private-finance-pdf.js';
import {mountPrivatePdfViewer,printPrivateClubReceipt} from '../core/private-pdf-viewer.js';
import {financeExpenseCopy as L} from '../i18n/finance-expenses-copy.js';
import {dateFmt,esc,money} from '../core/utils.js';
import {confirmDialog,openDetail,openForm,setError,toast} from '../ui/components.js';
import {canUseClubChargeShortcut} from '../core/kombax-quick-access.js';
import {counterCopy as c} from '../i18n/r282-counter-copy.js';

const formatValue=r=>money(Number(r.amount_minor)/100);
const afterForm=(form,show)=>{const modal=form?.closest('.modal-layer');if(modal?.isConnected)modal.addEventListener('kx:modal-before-close',()=>queueMicrotask(show),{once:true});};
const active=(clubId)=>state.session?.club_id===clubId&&canUseClubChargeShortcut(state.session);
// The legacy counter-sale server contract returns no historical brand snapshot.
// Keep its issued VENTA number and use the club's current authorized brand;
// do not silently substitute a fiscal invoice or enable the release flag.
export function counterReceiptInput(r,club,logo=''){
 if(r.status!=='paid'||!r.receipt)throw Error('COUNTER_RECEIPT_UNAVAILABLE');
 return {title:c('receipt'),subtitle:r.receipt,notice:c('notInvoice'),brand:{name:club,logo},documentCard:{layout:'club-receipt',label:c('total'),total:formatValue(r),fields:[[c('name'),r.buyer_name],[c('concept'),r.concept],[c('method'),c(r.method)],[c('paidOn'),dateFmt(r.paid_at)],[c('reference'),r.reference]]}};
}
function details(r,clubId,club){
 if(!active(clubId))return;
 const paid=r.status==='paid'&&Boolean(r.receipt);
 const key=accountContextKey(state.session);
 const {wrap}=openDetail({title:paid?c('receipt'):c('waiting'),subtitle:paid?r.receipt:r.reference,
  body:`<p><strong>${esc(r.buyer_name)}</strong></p><p>${esc(r.concept)} · ${esc(formatValue(r))}</p><p>${esc(c(r.method))}</p>${paid?'<div data-counter-receipt-pdf></div>':`<p>${esc(c('bankHelp'))}</p>`}`,
  actions:paid?`<button type="button" class="btn btn-primary" data-kx-counter-receipt disabled>${esc(L('Imprimir / PDF'))}</button>`:`<button type="button" class="btn btn-ghost" data-kx-counter-copy>${esc(c('copy'))}</button><button type="button" class="btn btn-primary" data-kx-counter-verify>${esc(c('confirmTransfer'))}</button>`});
 if(paid){
  const host=wrap.querySelector('[data-counter-receipt-pdf]'),button=wrap.querySelector('[data-kx-counter-receipt]');
  const logo=state.session?.club?.logo_url,original=counterReceiptInput(r,club,logo),fp=JSON.stringify(original);
  let blob=null,dispose=()=>{},popup=null,closed=false;
  const valid=()=>!closed&&wrap.isConnected&&active(clubId)&&key===accountContextKey(state.session);
  const cleanup=()=>{closed=true;blob=null;dispose();try{popup?.close()}catch{}window.removeEventListener(accountContextChanged,cleanup)};
  window.addEventListener(accountContextChanged,cleanup,{once:true});wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
  const fresh=async()=>{if(!valid())throw Error(c('context'));const rows=await backend.readRpc('app_kx_counter_sales_list_r282',{p_club_id:clubId});const current=rows?.find(x=>x.id===r.id);if(!valid()||!current||JSON.stringify(counterReceiptInput(current,club,logo))!==fp)throw Error(c('context'));};
  const action=document.createElement('button');action.type='button';action.className='btn btn-ghost';action.textContent=L('Descargar PDF');action.disabled=true;button.before(action);
  action.onclick=async()=>{if(!blob||!valid())return;action.disabled=true;let url;try{await fresh();if(!valid())return;url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=r.receipt.replace(/[^\w.-]/g,'_')+'.pdf';a.click();}catch(e){if(valid())setError(e);}finally{if(url)setTimeout(()=>URL.revokeObjectURL(url),2000);if(valid())action.disabled=false;}};
  button.onclick=async()=>{if(!blob||!valid())return;button.disabled=true;try{popup=window.open('','_blank');if(!popup)throw Error(c('context'));try{popup.opener=null}catch{}await fresh();if(!valid())throw Error(c('context'));await printPrivateClubReceipt(popup,blob,{valid,title:r.receipt});}catch(e){try{popup?.close()}catch{}if(valid())setError(e);}finally{if(valid())button.disabled=false;}};
  void (async()=>{try{await fresh();blob=await financePdf(original);if(!valid())return;dispose=mountPrivatePdfViewer(host,blob,{filename:r.receipt,valid,L,downloadEnabled:false,externalDownloadEnabled:true});action.disabled=button.disabled=false;}catch(e){if(valid())setError(e);}})();
 }
 wrap.querySelector('[data-kx-counter-copy]')?.addEventListener('click',async()=>{if(!active(clubId))return;try{await navigator.clipboard.writeText([club,r.concept,formatValue(r),r.reference].join(' · '));toast(c('copied'));}catch(e){setError(e);}});
 wrap.querySelector('[data-kx-counter-verify]')?.addEventListener('click',()=>openForm({title:c('confirmTransfer'),subtitle:c('bankCheck'),fields:[{name:'reference',label:c('bankReference'),required:true,maxLength:120},{name:'confirmed',label:c('bankReceived'),type:'checkbox',value:false}],submitText:c('validate'),onSubmit:async (v,{form})=>{
  if(!active(clubId))throw Error(c('context'));if(v.confirmed!==true)throw Error(c('bankReceived'));
  const paidRow=await backend.writeRpc('app_kx_counter_transfer_verify_r282',{p_club_id:clubId,p_sale_id:r.id,p_bank_reference:String(v.reference||'').trim()});
  toast(c('saved'));afterForm(form,()=>details(paidRow,clubId,club));
 }}));
}
export async function openClubCounterSales(){
 requireRelease('counterSales');
 const session=state.session,clubId=session?.club_id,club=session?.club?.nombre||'Kombax';
 if(!active(clubId))return;
 try{
  const [sales,records]=await Promise.all([backend.readRpc('app_kx_counter_sales_list_r282',{p_club_id:clubId}),repos.members.list(250)]);
  if(state.session!==session||!active(clubId))return;
  const members=(records||[]).filter(m=>m.estado==='activo').map(m=>({value:m.id,label:[m.nombre,m.apellidos].filter(Boolean).join(' ')}));
  const rows=Array.isArray(sales)?sales:[];
  const {wrap}=openDetail({title:c('sales'),subtitle:c('lead'),
   body:`<div class="stack">${rows.map((r,i)=>`<button type="button" class="btn btn-ghost" data-kx-counter-row="${i}">${esc(r.buyer_name)} · ${esc(r.concept)} · ${esc(formatValue(r))} · ${esc(r.status==='paid'?c('paid'):c('waiting'))}</button>`).join('')||`<p>${esc(c('empty'))}</p>`}</div>`,
   actions:`<button type="button" class="btn btn-primary" data-kx-counter-new>${esc(c('newSale'))}</button>`});
  wrap.querySelectorAll('[data-kx-counter-row]').forEach(b=>b.onclick=()=>details(rows[Number(b.dataset.kxCounterRow)],clubId,club));
  wrap.querySelector('[data-kx-counter-new]').onclick=()=>{
    const requestId=crypto.randomUUID();
    openForm({title:c('newSale'),subtitle:c('newLead'),fields:[
      {name:'member_id',label:c('customer'),type:'select',options:[{value:'',label:c('visitor')},...members]},
      {name:'buyer_name',label:c('name'),maxLength:120},
      {name:'concept',label:c('concept'),required:true,maxLength:180,full:true},
      {name:'amount',label:c('total'),type:'number',step:'0.01',min:'0.01',required:true},
      {name:'method',label:c('method'),type:'select',required:true,value:'cash',options:[{value:'cash',label:c('cash')},{value:'bank_transfer',label:c('bank_transfer')}]},
      {name:'cash_received',label:c('cashReceived'),type:'checkbox',value:false,full:true}
    ],submitText:c('save'),onSubmit:async (v,{form})=>{
      if(!active(clubId))throw Error(c('context'));
      if(v.method==='cash'&&v.cash_received!==true)throw Error(c('cashReceived'));
      if(!v.member_id&&String(v.buyer_name||'').trim().length<2)throw Error(c('name'));
      const r=await backend.writeRpc('app_kx_counter_sale_create_r282',{p_club_id:clubId,p_request_id:requestId,p_member_id:v.member_id||null,
        p_buyer_name:v.buyer_name||null,p_concept:v.concept,p_amount_minor:Math.round(Number(v.amount)*100),p_method:v.method,p_cash_received:v.cash_received===true});
      toast(c('saved'));afterForm(form,()=>details(r,clubId,club));
    }});
  };
 }catch(e){setError(e);}
}
