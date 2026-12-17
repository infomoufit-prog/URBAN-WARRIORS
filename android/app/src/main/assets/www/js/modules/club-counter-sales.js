import {requireRelease} from '../core/release-readiness.js';
import {backend} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {state} from '../core/state.js';
import {dateFmt,esc,money} from '../core/utils.js';
import {confirmDialog,openDetail,openForm,setError,toast} from '../ui/components.js';
import {canUseClubChargeShortcut} from '../core/kombax-quick-access.js';
import {counterCopy as c} from '../i18n/r282-counter-copy.js';

const formatValue=r=>money(Number(r.amount_minor)/100);
const afterForm=(form,show)=>{const modal=form?.closest('.modal-layer');if(modal?.isConnected)modal.addEventListener('kx:modal-before-close',()=>queueMicrotask(show),{once:true});};
const active=(clubId)=>state.session?.club_id===clubId&&canUseClubChargeShortcut(state.session);
function receiptDownload(r,club){
 if(r.status!=='paid'||!r.receipt)return;
 const clean=x=>esc(String(x||''));
 const html='<!doctype html><meta charset="utf-8"><title>'+clean(r.receipt)+'</title><h1>'+clean(c('receipt'))+' '+clean(r.receipt)+'</h1><p>'+clean(club)+'</p><dl><dt>'+clean(c('name'))+'</dt><dd>'+clean(r.buyer_name)+'</dd><dt>'+clean(c('concept'))+'</dt><dd>'+clean(r.concept)+'</dd><dt>'+clean(c('total'))+'</dt><dd>'+clean(formatValue(r))+'</dd><dt>'+clean(c('method'))+'</dt><dd>'+clean(c(r.method))+'</dd><dt>'+clean(c('paidOn'))+'</dt><dd>'+clean(dateFmt(r.paid_at))+'</dd></dl><p>'+clean(c('notInvoice'))+'</p>';
 const href=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
 const a=document.createElement('a');a.href=href;a.download=r.receipt+'.html';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),3000);
}
function details(r,clubId,club){
 if(!active(clubId))return;
 const paid=r.status==='paid';
 const {wrap}=openDetail({title:paid?c('receipt'):c('waiting'),subtitle:paid?r.receipt:r.reference,
  body:`<p><strong>${esc(r.buyer_name)}</strong></p><p>${esc(r.concept)} · ${esc(formatValue(r))}</p><p>${esc(c(r.method))}</p>${paid?'':`<p>${esc(c('bankHelp'))}</p>`}`,
  actions:paid?`<button type="button" class="btn btn-primary" data-kx-counter-receipt>${esc(c('download'))}</button>`:`<button type="button" class="btn btn-ghost" data-kx-counter-copy>${esc(c('copy'))}</button><button type="button" class="btn btn-primary" data-kx-counter-verify>${esc(c('confirmTransfer'))}</button>`});
 wrap.querySelector('[data-kx-counter-receipt]')?.addEventListener('click',()=>{if(active(clubId))receiptDownload(r,club)});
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
