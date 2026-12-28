import {backend} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {releaseReady} from '../core/release-readiness.js';
import {canUseClubChargeShortcut} from '../core/kombax-quick-access.js';
import {esc} from '../core/utils.js';
import {bindFinanceModal} from './finance-navigation-layout.js';
import {openDetail,closeModal,toast} from '../ui/components.js';
import {financePdf,financePdfMoney as money} from '../core/private-finance-pdf.js';
import {mountPrivatePdfViewer,printPrivateClubReceipt} from '../core/private-pdf-viewer.js';
import {financeExpenseCopy} from '../i18n/finance-expenses-copy.js';
import {collectionCard,collectionReceiptInput,collectionInvoiceInput,checkoutURL,managerCheckoutAllowed,collectionCheckoutQRInput} from './oneoff-collection-view.js';
import {oneoffNativePlatform,beginOneoffNative} from './oneoff-native.js';
import {collectionCopy as L,collectionPdfCopy as pdfLabels} from '../i18n/oneoff-collection-copy.js';
export const canManager=()=>releaseReady('oneoffCollections')&&canUseClubChargeShortcut(state.session);
const canMember=()=>releaseReady('oneoffCollections')&&!!state.session?.club_id&&!state.session.support_mode&&state.session.rol==='alumno';
const context=manager=>{
 const session=state.session, key=accountContextKey(session), allowed=manager?canManager:canMember;
 if(!allowed())throw Error('COLLECTION_FORBIDDEN');
 return {club:session.club_id,manager,valid:()=>state.session===session&&accountContextKey(state.session)===key&&allowed()};
};
const guard=c=>{if(!c.valid())throw Error(L('context'))};
const events=[accountContextChanged,'uw-kombax-private-context-changed','hashchange'];
const rpc=(name)=>'app_kx_collection_'+name+'_v1';
async function read(c,name,args={}){guard(c);const out=await backend.readRpc(rpc(name),{p_club_id:c.club,...args});guard(c);return out}
async function write(c,name,args={}){guard(c);const out=await backend.writeRpc(rpc(name),{p_club_id:c.club,...args});guard(c);return out}
const rows=val=>Array.isArray(val)?val:val?.rows||[];
const row=val=>Array.isArray(val)?val[0]:val;
const button=(key,action,primary=false)=>`<button type="button" class="btn ${primary?'btn-primary':'btn-ghost'}" data-kx-oneoff="${action}">${esc(L(key))}</button>`;
const field=(key,name,type='text',extra='')=>`<label>${esc(L(key))}<input type="${type}" name="${name}" ${extra}></label>`;
const check=(key,name='confirmed')=>`<label class="kx-collection-check"><input type="checkbox" name="${name}"><span>${esc(L(key))}</span></label>`;
const option=(value,label)=>`<option value="${esc(value)}">${esc(label)}</option>`;
const select=(key,name,options)=>`<label>${esc(L(key))}<select name="${name}">${options.join('')}</select></label>`;
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const safeError=c=>toast(L(c.valid()?'error':'context'),'error');
function detail(c,config){
 guard(c);const opener=document.activeElement,hasParent=!!document.getElementById('modal-layer');const d=openDetail({...config,className:'kx-collections-modal',closeMode:'back'});bindFinanceModal({wrap:d.wrap,opener,hasParent});
 const invalidate=()=>{if(!c.valid())closeModal()};
 for(const event of events)window.addEventListener(event,invalidate);
 d.wrap.addEventListener('kx:modal-before-close',()=>{for(const event of events)window.removeEventListener(event,invalidate)},{once:true});
 return d;
}
function form(c,title,body,onSubmit){
 const d=detail(c,{title,body:`<form class="kx-collection-form"><div class="kx-collection-error" role="alert" hidden></div>${body}<button class="btn btn-primary" type="submit">${esc(L('save'))}</button></form>`});
 const f=d.wrap.querySelector('form'),submit=f.querySelector('[type=submit]'),err=f.querySelector('.kx-collection-error');
 f.addEventListener('submit',async e=>{e.preventDefault();if(!f.reportValidity()||submit.disabled)return;submit.disabled=true;err.hidden=true;
 try{guard(c);await onSubmit(new FormData(f),f,d);guard(c)}catch{if(f.isConnected){err.textContent=L(c.valid()?'error':'context');err.hidden=false}}
 finally{submit.disabled=false}});
 return {d,f};
}
function bind(d,action,fn){d.wrap.querySelector('[data-kx-oneoff="'+action+'"]')?.addEventListener('click',async e=>{const b=e.currentTarget;b.disabled=true;try{await fn()}catch{toast(L('error'),'error')}finally{b.disabled=false}})}
const fresh=async(c,id)=>{const all=rows(await read(c,c.manager?'list':'mine'));const found=all.find(x=>x.id===id);if(!found)throw Error('COLLECTION_NOT_FOUND');return found};
const mutation=async(c,id,action,reference=null)=>row(await write(c,'action',{p_id:id,p_action:action,p_confirm:true,p_reference:reference}));
const cardCheckoutEnabled=()=>releaseReady('oneoffCardCheckout');
const stripeReady=s=>cardCheckoutEnabled()&&s?.status==='active'&&s.charges_enabled===true&&s.payouts_enabled===true&&s.card_enabled!==false;
async function checkout(c,r){
 guard(c);if(!cardCheckoutEnabled()||!c.manager||!managerCheckoutAllowed(r))throw Error('COLLECTION_CHECKOUT');
 const result=await backend.invokeFunction('stripe-oneoff',{club_id:c.club,operation_id:r.id},35000);guard(c);
 const url=checkoutURL(result?.url);if(!url)throw Error('COLLECTION_CHECKOUT');
 const current=await fresh(c,r.id);if(!managerCheckoutAllowed(current)||checkoutURL(current.checkout_url)!==url)throw Error('COLLECTION_CHECKOUT');
 return {row:current,result};
}
async function showCheckoutQR(c,r,{checkoutResult=null}={}){
 guard(c);if(!cardCheckoutEnabled()||!c.manager)throw Error('COLLECTION_FORBIDDEN');
 let current=await fresh(c,r.id);
 if(!managerCheckoutAllowed(current)||!checkoutURL(current.checkout_url))throw Error('COLLECTION_CHECKOUT');
 let data=collectionCheckoutQRInput(current,checkoutResult);
 if(!data){const prepared=await checkout(c,current);current=prepared.row;data=collectionCheckoutQRInput(current,prepared.result)}
 if(!data)throw Error('COLLECTION_QR_UNAVAILABLE');
 guard(c);
 const {url,qr,expiry}=data;
 const d=detail(c,{title:L('checkoutQR'),body:`<section class="kx-collection-qr"><strong>${esc(money(current.amount_minor/100))}</strong><p data-user-content>${esc(current.concept)}</p><img data-collection-qr src="${esc(qr)}" alt="${esc(L('qrAlt'))}" width="280" height="280"><p>${esc(L('qrExplain'))}</p>${data.livemode?'':`<p class="kx-collection-note">${esc(L('demo'))}</p>`}<p data-collection-qr-status role="status"></p></section>`});
 const img=d.wrap.querySelector('[data-collection-qr]'),status=d.wrap.querySelector('[data-collection-qr-status]');
 let timer,expiryTimer,closed=false,running=false;
 const retire=()=>{clearInterval(timer);clearTimeout(expiryTimer);img?.remove();if(status)status.textContent=L('qrExpired')};
 const verify=async()=>{
  if(closed||running)return;running=true;
  try{const latest=await fresh(c,r.id);if(closed)return;if(Date.now()>=expiry||!managerCheckoutAllowed(latest)||checkoutURL(latest.checkout_url)!==url)retire()}
  catch{if(!closed)retire()}finally{running=false}
 };
 timer=setInterval(verify,15000);expiryTimer=setTimeout(retire,Math.max(1,expiry-Date.now()));
 d.wrap.addEventListener('kx:modal-before-close',()=>{closed=true;clearInterval(timer);clearTimeout(expiryTimer)},{once:true});
 return d;
}
async function showPdf(c,id,kind,{receiptHistory=false}={}){
 const r=receiptHistory?rows(await read(c,'receipts',{p_id:id,p_limit:1,p_offset:0}))[0]:await fresh(c,id);
 if(!r||r.id!==id)throw Error('COLLECTION_RECEIPT_UNAVAILABLE');
 const input=kind==='invoice'?collectionInvoiceInput(r):collectionReceiptInput(r,{preview:kind==='preview'});
 const blob=await financePdf(input);guard(c);
 const printLabel=financeExpenseCopy('Imprimir / PDF');
 const d=detail(c,{title:input.title,body:'<div data-collection-pdf></div>',actions:kind==='preview'&&c.manager&&!r.receipt_no?button('receipt','issue',true):kind==='pdf'?`<button type="button" class="btn btn-ghost" data-kx-oneoff="print">${esc(printLabel)}</button>`:''});
 if(kind==='preview'&&c.manager&&!r.receipt_no)bind(d,'issue',()=>form(c,L('receipt'),check('receiptConfirm'),async fd=>{if(!fd.has('confirmed'))throw Error('COLLECTION_CONFIRM');const current=await fresh(c,id);if(current.state!=='paid')throw Error('COLLECTION_RECEIPT');const updated=await mutation(c,id,'receipt');closeModal();await showRow(c,updated||await fresh(c,id));toast(L('done'))}));
 const valid=()=>c.valid()&&d.wrap.isConnected;
 const dispose=mountPrivatePdfViewer(d.wrap.querySelector('[data-collection-pdf]'),blob,{filename:kind==='pdf'?'kombax-receipt-'+r.receipt_no:'kombax-'+kind+'.pdf',valid,L:pdfLabels});
 let popup=null;
 const printButton=d.wrap.querySelector('[data-kx-oneoff="print"]');
 if(printButton)printButton.onclick=async()=>{if(printButton.disabled||!valid())return;printButton.disabled=true;try{
  popup=window.open('','_blank','width=980,height=700');if(!popup)throw Error('KX_PRINT_BLOCKED');try{popup.opener=null}catch{}
  const now=receiptHistory?rows(await read(c,'receipts',{p_id:id,p_limit:1,p_offset:0}))[0]:await fresh(c,id);
  if(!valid()||!now||now.id!==r.id||JSON.stringify(collectionReceiptInput(now))!==JSON.stringify(input))throw Error('COLLECTION_RECEIPT_UNAVAILABLE');
  await printPrivateClubReceipt(popup,blob,{valid,title:input.title+' '+r.receipt_no});
 }catch{try{popup?.close()}catch{}popup=null;if(valid())safeError(c);}finally{if(valid())printButton.disabled=false;}};
 d.wrap.addEventListener('kx:modal-before-close',()=>{dispose();try{popup?.close()}catch{}popup=null;},{once:true});
}
async function showRow(c,r,{guestLink='',checkoutResult=null}={}){
 guard(c);
 const d=detail(c,{title:L('detail'),body:collectionCard(r,{manager:c.manager,native:c.manager&&Boolean(oneoffNativePlatform()),cardCheckout:cardCheckoutEnabled()})+(guestLink?`<p class="kx-collection-note">${esc(L('privacy'))}</p>${button('copy','copy')}`:''),actions:button('refresh','refresh')});
 bind(d,'copy',async()=>{guard(c);await navigator.clipboard.writeText(guestLink);guard(c);toast(L('copied'))});
 bind(d,'refresh',async()=>{const current=await fresh(c,r.id);d.back();await showRow(c,current,{guestLink})});
 for(const b of d.wrap.querySelectorAll('[data-collection-action]'))b.addEventListener('click',async()=>{
  b.disabled=true;
  try{
   guard(c);const action=b.dataset.collectionAction;
   if(['pdf','preview','invoice','receipt'].includes(action)){await showPdf(c,r.id,action==='receipt'?'preview':action);return}
   if(action==='checkout-link'){const current=await fresh(c,r.id);guard(c);const url=checkoutURL(current.checkout_url);if(!url||!['pending','overdue'].includes(current.state)||current.method!=='card'||(c.manager&&!managerCheckoutAllowed(current)))throw Error('COLLECTION_URL');window.open(url,'_blank','noopener,noreferrer');return}
   if(action==='checkout-qr'){await showCheckoutQR(c,r,{checkoutResult});return}
   if(action==='native'){
    if(!oneoffNativePlatform()||!c.manager)throw Error('COLLECTION_FORBIDDEN');
    const current=await fresh(c,r.id);if(!['pending','overdue'].includes(current.state)||current.method!=='card'||current.can_native!==true)throw Error('COLLECTION_RECONCILIATION_REQUIRED');
    form(c,L('native'),`<p>${esc(money(current.amount_minor/100))} · ${esc(current.club_name)}</p>${check('nativeConfirm')}`,async fd=>{
      if(!fd.has('confirmed'))throw Error('COLLECTION_CONFIRM');
      await beginOneoffNative({clubId:c.club,operationId:r.id,confirmed:true,guard:()=>guard(c)});
      closeModal();await showRow(c,await fresh(c,r.id),{guestLink});toast(L('nativePending'));
    });return;
   }
   if(action==='checkout'){const current=await fresh(c,r.id);const prepared=await checkout(c,current);d.back();await showRow(c,prepared.row,{guestLink,checkoutResult:prepared.result});return}
   const report=action==='report';
   const confirmation=action==='confirm'?'received':action==='cancel'?'cancelConfirm':action==='receipt'?'receiptConfirm':'verify';
   form(c,L(action),`${report?`<p>${esc(L('reportHelp'))}</p>`:''}${(report||(action==='confirm'&&r.method==='bank_transfer'))?field(report?'reference':'receivedRef','reference','text','minlength="3" maxlength="120" required'):''}${check(confirmation)}`,async(fd,f,sub)=>{
    if(!fd.has('confirmed'))throw Error('COLLECTION_CONFIRM');
    const reference=String(fd.get('reference')||'').trim();
    const updated=report?row(await write(c,'report_mine',{p_id:r.id,p_reference:reference})):await mutation(c,r.id,action,reference||null);
    closeModal();await showRow(c,updated||await fresh(c,r.id),{guestLink});toast(L('done'));
   });
  }catch{safeError(c)}finally{b.disabled=false}
 });
 return d;
}
const activeBanks=value=>rows(value).filter(x=>x.active===true);
function addBankAccount(c,afterSave){
 return form(c,L('addBank'),field('bankLabel','label','text','required maxlength="100"')+field('beneficiary','beneficiary','text','required maxlength="150"')+field('iban','iban','text','required maxlength="42" autocomplete="off"')+check('bankConfirm'),async (fd,f,modal)=>{
  if(!fd.has('confirmed'))throw Error('COLLECTION_CONFIRM');
  const saved=row(await write(c,'transfer_account_save',{p_label:fd.get('label'),p_beneficiary:fd.get('beneficiary'),p_iban:fd.get('iban'),p_confirm:true}));
  // Trust only a fresh, masked, authorized catalog; never implicitly trust a submitted IBAN.
  const banks=activeBanks(await read(c,'transfer_accounts'));
  if(!saved?.id||!banks.some(b=>b.id===saved.id))throw Error('COLLECTION_BANK_READBACK');
  guard(c);modal.back();await afterSave(banks,saved.id);toast(L('done'));
 });
}
async function bankCenter(c){
 const banks=activeBanks(await read(c,'transfer_accounts'));
 const d=detail(c,{title:L('bankAccounts'),body:`<div class="kx-collection-list">${banks.map(x=>`<article class="kx-collection-card"><strong data-user-content>${esc(x.label)}</strong><span>•••• ${esc(x.last4)}</span><span data-user-content>${esc(x.beneficiary)}</span><button type="button" class="btn btn-ghost" data-disable-bank="${esc(x.id)}">${esc(L('disable'))}</button></article>`).join('')||`<p>${esc(L('transferSetupRequired'))}</p>`}</div>${button('addBank','add',true)}`});
 const reload=async()=>{guard(c);d.back();await bankCenter(c);};
 bind(d,'add',()=>addBankAccount(c,reload));
 d.wrap.querySelectorAll('[data-disable-bank]').forEach(b=>b.onclick=()=>form(c,L('disable'),check('verify'),async (fd,f,modal)=>{if(!fd.has('confirmed'))throw Error('COLLECTION_CONFIRM');await write(c,'transfer_account_disable',{p_account_id:b.dataset.disableBank,p_confirm:true});modal.back();await reload();toast(L('done'))}));
}
async function newCollection(c,members,banks,methods){
 const requestId=crypto.randomUUID(), raw=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join(''),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))].map(x=>x.toString(16).padStart(2,'0')).join('');
 guard(c);
 const validMembers=members.filter(m=>m.estado==='activo');
 const options=[option('',L('external')),...validMembers.map(m=>option(m.id,[m.nombre,m.apellidos].filter(Boolean).join(' ')))];
 const bankOptions=()=>banks.map(x=>option(x.id,x.label+' · •••• '+x.last4));
 const methodOptions=[option('cash',L('cash')),banks.length?option('bank_transfer',L('bank_transfer')):`<option value="bank_transfer" disabled>${esc(L('bank_transfer')+' · '+L('transferUnavailable'))}</option>`,stripeReady(methods)?option('card',L('card')):`<option value="card" disabled>${esc(L('card')+' · '+L('unknown'))}</option>`];
 const day=today();
 const latest=new Date(Date.parse(day+'T12:00:00Z')+366*86400000).toISOString().slice(0,10);
 const body=select('buyer','member',options)+field('external','buyer','text','maxlength="150" required')+field('concept','concept','text','required maxlength="200"')+field('amount','amount','number','required min="0.01" max="100000" step="0.01"')+select('method','method',methodOptions)+`<div data-bank>${select('bankAccounts','bank',bankOptions())}</div><div data-bank-setup ${banks.length?'hidden':''}><p>${esc(L('transferSetupRequired'))}</p>${button('bankAccounts','configure-bank')}</div>`+field('available','available','date',`required value="${day}" min="${day}" max="${latest}"`)+field('due','due','date',`required value="${day}" min="${day}" max="${latest}"`)+select('receiptMode','receiptMode',[option('auto',L('auto')),option('manual',L('manual')),...(releaseReady('financeDocumentFlex')?[option('none',L('receiptNone'))]:[])])+`<div data-none-receipt hidden>${check('receiptNoneConfirm','noReceiptConfirmed')}</div><p>${esc(L('receiptNotFiscal'))}</p><div data-received>${check('received','received')}</div><div data-bank-ref>${field('receivedRef','reference','text','minlength="3" maxlength="120"')}</div>`;
 let lockedArgs=null;
 const {f}=form(c,L('new'),body,async(fd,formNode)=>{
  const member=String(fd.get('member')||''),method=String(fd.get('method')||''),available=String(fd.get('available')||''),due=String(fd.get('due')||''),amount=Math.round(Number(fd.get('amount'))*100);
  if((fd.get('receiptMode')==='none'&&(!releaseReady('financeDocumentFlex')||!fd.has('noReceiptConfirmed')))||!methodsAllowed(method)||!Number.isSafeInteger(amount)||amount<=0||available<day||due<available||due>latest||(!member&&!String(fd.get('buyer')||'').trim())||(fd.has('received')&&(available!==day||method==='card'||(method==='bank_transfer'&&String(fd.get('reference')||'').trim().length<3))))throw Error('COLLECTION_INPUT');
  // The account may have been revoked since this form opened; recheck it before any write.
  if(method==='bank_transfer'){const latestBanks=activeBanks(await read(c,'transfer_accounts'));if(!latestBanks.some(b=>b.id===fd.get('bank')))throw Error('COLLECTION_BANK_UNAVAILABLE');}
  const args={p_request_id:requestId,p_member_id:member||null,p_buyer_name:member?null:String(fd.get('buyer')||'').trim(),p_concept:String(fd.get('concept')||'').trim(),p_amount_minor:amount,p_method:method,p_available_on:available,p_due_on:due,p_receipt_mode:fd.get('receiptMode'),p_guest_hash:member?null:hash,p_transfer_account_id:method==='bank_transfer'?fd.get('bank'):null};
  if(lockedArgs&&JSON.stringify(args)!==lockedArgs)throw Error('COLLECTION_RETRY_CHANGED');lockedArgs=JSON.stringify(args);
  let result=row(await write(c,'create',args));if(!result?.id)throw Error('COLLECTION_CREATE');
  let warning=false,checkoutResult=null;
  try{if(fd.has('received'))result=await mutation(c,result.id,'confirm',String(fd.get('reference')||'').trim()||null)||result;
   else if(method==='card'&&available===day&&!oneoffNativePlatform()){const prepared=await checkout(c,result);result=prepared.row;checkoutResult=prepared.result}
  }catch{warning=true}
  guard(c);closeModal();
  const link=member?'':new URL('payment-request.html#'+raw,location.origin+'/').href;
  await showRow(c,result,{guestLink:link,checkoutResult});toast(L(warning?'savedWarning':'done'));
 });
 function methodsAllowed(m){return m==='cash'||(m==='bank_transfer'&&banks.length>0)||(m==='card'&&stripeReady(methods))}
 function toggle(){
  const member=f.elements.member.value,method=f.elements.method.value,available=f.elements.available.value;
  f.elements.buyer.disabled=!!member;f.elements.buyer.closest('label').hidden=!!member;
  const bank=method==='bank_transfer';f.querySelector('[data-bank]').hidden=!bank;f.elements.bank.disabled=!bank;
  const immediate=method!=='card'&&available===today();f.querySelector('[data-received]').hidden=!immediate;f.elements.received.disabled=!immediate;if(!immediate)f.elements.received.checked=false;
  const ref=bank&&f.elements.received.checked&&immediate;f.querySelector('[data-bank-ref]').hidden=!ref;f.elements.reference.disabled=!ref;f.elements.reference.required=ref;
  const noReceipt=f.elements.receiptMode.value==='none'; f.querySelector('[data-none-receipt]').hidden=!noReceipt;f.elements.noReceiptConfirmed.disabled=!noReceipt;f.elements.noReceiptConfirmed.required=noReceipt;if(!noReceipt)f.elements.noReceiptConfirmed.checked=false;
  f.elements.due.min=available;if(f.elements.due.value<available)f.elements.due.value=available;
 }
 f.querySelector('[data-kx-oneoff="configure-bank"]')?.addEventListener('click',()=>{try{guard(c);addBankAccount(c,async(freshBanks,id)=>{
  guard(c);if(!f.isConnected)return;
  banks=freshBanks;const method=f.elements.method.querySelector('option[value="bank_transfer"]');method.disabled=false;method.textContent=L('bank_transfer');
  f.elements.bank.innerHTML=bankOptions().join('');f.elements.bank.value=id;f.elements.method.value='bank_transfer';f.querySelector('[data-bank-setup]').hidden=true;toggle();
 });}catch{safeError(c);}});
 f.addEventListener('change',toggle);toggle();
}
export async function openCollectionCenter({createImmediately=false}={}){
 const c=context(true);
 const [all,members,totals,methods]=await Promise.all([read(c,'list'),repos.members.list(250),read(c,'totals'),repos.payments.paymentMethodsStatus('club',c.club).catch(()=>null)]);guard(c);
 const totalsRow=row(totals)||{};
 const metrics=['paid','pending','overdue','scheduled','review','demo'].map(k=>`<div><small>${esc(L(k==='review'?'provider_review':k))}</small><strong>${esc(money((Number(totalsRow[k+'_minor'])||0)/100))}</strong></div>`).join('');
 const d=detail(c,{title:L('title'),subtitle:L('lead'),body:`<section class="kx-collection-kpis">${metrics}</section><div class="kx-collection-actions">${button('new','new',true)}${button('bankAccounts','banks')}${button('refresh','refresh')}</div><div class="kx-collection-list">${rows(all).map(x=>collectionCard(x,{manager:true,summaryOnly:true})).join('')||`<p>${esc(L('empty'))}</p>`}</div>`});
 const create=async()=>{const freshBanks=activeBanks(await read(c,'transfer_accounts'));guard(c);return newCollection(c,rows(members),freshBanks,methods);};
 bind(d,'new',create);bind(d,'banks',()=>bankCenter(c));bind(d,'refresh',async()=>{d.back();await openCollectionCenter()});
 d.wrap.querySelectorAll('[data-collection-action="detail"]').forEach(b=>b.onclick=async()=>{try{await showRow(c,await fresh(c,b.closest('[data-collection-id]').dataset.collectionId))}catch{safeError(c)}});
 if(createImmediately)await create();
}
export function collectionAdminButton(){return canManager()?button('new','admin',true):''}
export function bindCollectionAdmin(){document.querySelector('[data-kx-oneoff="admin"]')?.addEventListener('click',()=>openCollectionCenter({createImmediately:true}).catch(()=>toast(L('error'),'error')))}
export async function mountMemberCollections(root){
 if(!root||!canMember())return;const c=context(false);
 const invalidate=()=>{if(!c.valid()||!root.isConnected){root.replaceChildren();for(const event of events)window.removeEventListener(event,invalidate)}};
 for(const event of events)window.addEventListener(event,invalidate);
 root.innerHTML=`<h2>${esc(L('title'))}</h2><p>${esc(L('loading'))}</p>`;
 try{const all=rows(await read(c,'mine'));guard(c);if(!root.isConnected)return;
  root.innerHTML=`<h2>${esc(L('title'))}</h2><div class="kx-collection-list">${all.map(x=>collectionCard(x,{summaryOnly:true})).join('')||`<p>${esc(L('empty'))}</p>`}</div>`;
  root.querySelectorAll('[data-collection-action="detail"]').forEach(b=>b.onclick=async()=>{try{await showRow(c,await fresh(c,b.closest('[data-collection-id]').dataset.collectionId))}catch{safeError(c)}});
 }catch{if(c.valid()&&root.isConnected)root.textContent=L('error')}
}


// Canonical issued receipts, separate from member-fee documents and totals.
// Uses guarded exact server re-read before regenerating the original receipt PDF.
export function mountCollectionReceiptHistory(host,{active=()=>true}={}){
 if(!host||!canManager())return ()=>{};
 const c=context(true);let alive=true,seq=0,offset=0,query='';
 const valid=()=>alive&&active()&&c.valid()&&host.isConnected;
 const PAGE=20,fmt=value=>new Intl.DateTimeFormat(undefined,{dateStyle:'short'}).format(new Date(value));
 const cleanup=()=>{alive=false;seq++;host.replaceChildren();for(const event of events)window.removeEventListener(event,invalidate);};
 const invalidate=()=>{if(!valid())cleanup();};
 for(const event of events)window.addEventListener(event,invalidate);
 host.innerHTML=`<section class="panel kx-collection-receipt-history"><h2>${esc(L('title'))} · ${esc(L('receiptTitle'))}</h2><form data-cph-form class="row-actions"><label>${esc(L('number'))} / ${esc(L('buyer'))} / ${esc(L('concept'))} <input name="query" maxlength="120" type="search"></label><button type="submit" class="btn btn-ghost">${esc(L('refresh'))}</button></form><div data-cph-list aria-live="polite"></div></section>`;
 const form=host.querySelector('[data-cph-form]'),list=host.querySelector('[data-cph-list]');
 async function draw(){
  if(!valid())return;const own=++seq;list.textContent=L('loading');
  try{
   const data=await read(c,'receipts',{p_query:query||null,p_limit:PAGE,p_offset:offset});
   if(!valid()||own!==seq)return;
   const records=rows(data),total=Number(data?.total);
   if(!Number.isSafeInteger(total)||total<0)throw Error('COLLECTION_RECEIPT_HISTORY');
   if(offset>0&&!records.length){offset=Math.max(0,offset-PAGE);return draw();}
   list.innerHTML=`<div class="kx-collection-list">${records.map(r=>`<article class="kx-collection-card"><strong>${esc(r.receipt_no)}</strong><small>${esc(fmt(r.receipt_at))} · ${esc(L(r.method))}</small><span data-user-content>${esc(r.buyer_name)} · ${esc(r.concept)}</span><b>${esc(money(r.amount_minor/100))}</b>${r.demo?`<p class="kx-collection-note">${esc(L('demo'))}</p>`:''}<button class="btn btn-primary" type="button" data-cph-pdf="${esc(r.id)}">${esc(L('pdf'))}</button></article>`).join('')||`<p>${esc(L('receiptHistoryEmpty'))}</p>`}</div><div class="row-actions"><span>${esc(total)}</span>${offset>0?`<button class="btn btn-ghost" type="button" data-cph-prev>${esc(L('prev'))}</button>`:''}${offset+records.length<total?`<button class="btn btn-ghost" type="button" data-cph-next>${esc(L('next'))}</button>`:''}</div>`;
   list.querySelector('[data-cph-prev]')?.addEventListener('click',()=>{offset=Math.max(0,offset-PAGE);void draw();});
   list.querySelector('[data-cph-next]')?.addEventListener('click',()=>{offset+=PAGE;void draw();});
   for(const b of list.querySelectorAll('[data-cph-pdf]'))b.onclick=async()=>{if(!valid()||b.disabled)return;b.disabled=true;try{await showPdf({...c,valid},b.dataset.cphPdf,'pdf',{receiptHistory:true});}catch{if(valid())safeError(c);}finally{b.disabled=false;}};
  }catch{if(valid()&&own===seq)list.textContent=L('error');}
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(!valid())return;query=form.elements.query.value.trim();offset=0;void draw();});
 void draw();return cleanup;
}
