// Read-only existing issued one-off receipt, never issue or settle.
import {state} from '../core/state.js';
import {client} from '../core/backend.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {accountContextChanged} from '../core/account-context.js';
import {workspaceIdentityChanged,usageWorkspaceContext} from './personal-navigation.js';
import {financeChatScope,financeChatTransport} from '../core/assist-finance-chat.js';
import {financePdf} from '../core/private-finance-pdf.js';
import {mountPrivatePdfViewer} from '../core/private-pdf-viewer.js';
import {collectionReceiptInput} from '../modules/oneoff-collection-view.js';
import {assistReportCopy as report} from '../i18n/assist-report-copy.js';
import {collectionCopy} from '../i18n/oneoff-collection-copy.js';
import {getLocale} from '../i18n/index.js';
const events=[accountContextChanged,workspaceIdentityChanged,'kombax-identity-changed','uw-kombax-private-context-changed','hashchange','popstate','pagehide'];
const ID=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i,ref=/^(?:DEMO-)?CP-\d{8,20}$/;
const m=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const projection=(raw,reference)=>{if(!raw||!ID.test(raw.id)||raw.receipt_no!==reference||raw.state!=='paid'||!Number.isSafeInteger(raw.amount_minor)||raw.amount_minor<=0||!['cash','card','bank_transfer'].includes(raw.method)||!raw.receipt_at||!raw.settled_at||!Number.isFinite(Date.parse(raw.receipt_at))||!Number.isFinite(Date.parse(raw.settled_at))||raw.demo!==(reference.startsWith('DEMO-')))throw Error('KX_ASSIST_RECEIPT_INVALID');return Object.fromEntries(['id','club_name','club_logo','buyer_name','concept','amount_minor','method','state','reference','receipt_no','receipt_at','settled_at','demo'].map(k=>[k,raw[k]]));};
export function mountAssistFinanceReceipt(host,{tenantRef,reference='',isCurrent=()=>true,locale=getLocale()}={}){
 if(!host?.isConnected)return ()=>{};
 const frozen=captureCommerceContext({anchor:host}),context=()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef}),scope=financeChatScope(context(),'club.charge.oneoff'),L=k=>report(k,locale);
 const card=m('section',null,'card kx-assist-receipt-preview'),title=m('h3',collectionCopy('receiptTitle')),status=m('p'),input=m('input'),generate=m('button',L('generate'),'btn btn-primary'),download=m('button',L('download'),'btn btn-primary'),close=m('button',L('close'),'btn btn-ghost'),view=m('div'),actions=m('div',null,'row-actions');
 card.dataset.assistFinanceReceipt='';card.style.cssText='max-width:100%;min-width:0;overflow-wrap:anywhere';input.type='text';input.placeholder='CP-00000000';input.value=ref.test(String(reference).toUpperCase())?String(reference).toUpperCase():'';input.setAttribute('aria-label',collectionCopy('number'));input.maxLength=28;
 status.setAttribute('role','status');download.hidden=true;for(const b of [generate,download,close])b.type='button';actions.append(generate,download,close);card.append(title,input,actions,status,view);host.append(card);
 let closed=false,busy=false,blob=null,fingerprint='',receiptId='',cleanup=null,timer,guardTimer,observer;
 const current=()=>!closed&&host.isConnected&&frozen()&&isCurrent()&&client.session?.user?.id===scope?.actor&&JSON.stringify(financeChatScope(context(),'club.charge.oneoff'))===JSON.stringify(scope)&&getLocale()===locale;
 const assertCurrent=()=>{if(!current())throw Error('KX_ASSIST_RECEIPT_CONTEXT');};
 const clear=()=>{cleanup?.();cleanup=null;blob=null;fingerprint='';receiptId='';view.replaceChildren();download.hidden=true;clearTimeout(timer);};
 const dispose=()=>{if(closed)return;closed=true;clear();clearInterval(guardTimer);observer?.disconnect();events.forEach(e=>window.removeEventListener(e,dispose));card.remove();};
 close.onclick=dispose;input.onchange=clear;
 if(!scope){status.textContent=L('denied');input.disabled=generate.disabled=true;return dispose;}
 const read=async(args)=>financeChatTransport(scope,'rpc/app_kx_collection_receipts_v1',{data:{p_club_id:scope.club,...args},assertCurrent});
 const currentReceipt=async(r,id=null)=>{
  if(!ref.test(r))throw Error('KX_ASSIST_RECEIPT_INVALID');
  let chosen=id;
  if(!chosen){const list=await read({p_query:r,p_limit:50,p_offset:0});if(!Array.isArray(list?.rows)||list.rows.length>50)throw Error('KX_ASSIST_RECEIPT_INVALID');const matches=list.rows.filter(x=>x.receipt_no===r);if(matches.length!==1)throw Error('KX_ASSIST_RECEIPT_INVALID');chosen=projection(matches[0],r).id;}
  const result=await read({p_id:chosen,p_limit:1,p_offset:0});if(result?.total!==1||result?.rows?.length!==1||result.rows[0].id!==chosen)throw Error('KX_ASSIST_RECEIPT_INVALID');return projection(result.rows[0],r);
 };
 const run=async fn=>{if(!current()||busy)return;busy=true;generate.disabled=download.disabled=input.disabled=true;status.textContent=L('loading');try{await fn();}catch{if(current()){clear();status.textContent=L('unavailable');}}finally{busy=false;if(current())generate.disabled=download.disabled=input.disabled=false;}};
 generate.onclick=()=>run(async()=>{clear();const r=input.value.trim().toUpperCase(),row=await currentReceipt(r),fp=JSON.stringify(row);assertCurrent();const generated=await financePdf(collectionReceiptInput(row));assertCurrent();const fresh=await currentReceipt(r,row.id);assertCurrent();if(JSON.stringify(fresh)!==fp){status.textContent=L('changed');return;}blob=generated;fingerprint=fp;receiptId=row.id;cleanup=mountPrivatePdfViewer(view,blob,{filename:r+'.pdf',valid:current,downloadEnabled:false});download.hidden=false;status.textContent=L('ready');timer=setTimeout(()=>{if(current()){clear();status.textContent=L('expired');}},60000);});
 download.onclick=()=>run(async()=>{if(!blob||!receiptId)return;const r=input.value.trim().toUpperCase(),fresh=await currentReceipt(r,receiptId);assertCurrent();if(!blob||JSON.stringify(fresh)!==fingerprint){clear();status.textContent=L('changed');return;}const a=m('a'),url=URL.createObjectURL(blob);try{assertCurrent();a.href=url;a.download=r+'.pdf';document.body.append(a);a.click();status.textContent=L('downloaded');}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}});
 events.forEach(e=>window.addEventListener(e,dispose));observer=new MutationObserver(()=>{if(!current())dispose();});observer.observe(document.body,{childList:true,subtree:true});guardTimer=setInterval(()=>{if(!current())dispose();},1000);
 return dispose;
}
