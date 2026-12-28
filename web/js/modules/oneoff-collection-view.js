import {collectionCopy as L} from '../i18n/oneoff-collection-copy.js';
import {financePdfMoney as money,financePdfDate as date} from '../core/private-finance-pdf.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const states=['pending','scheduled','overdue','reported','paid','cancelled','provider_review','provider_processing'];
const methods=['cash','bank_transfer','card'];
export const checkoutURL=value=>{
 if(typeof value!=='string'||value.length>8192||/[\x00-\x20\x7f\\]/.test(value))return '';
 try{const u=new URL(value);return u.origin==='https://checkout.stripe.com'&&!u.username&&!u.password&&/^\/c\/pay\/[A-Za-z0-9_-]+$/.test(u.pathname)&&u.href===value?value:''}catch{return ''}
};
// Accept only the exact, static two-path SVG shape emitted by the pinned Edge QR renderer.
// Never accept arbitrary SVG markup or external resources.
export function checkoutQR(value){
 const prefix='data:image/svg+xml;charset=utf-8,';
 if(typeof value!=='string'||!value.startsWith(prefix)||value.length>260000)return '';
 try{
  const svg=decodeURIComponent(value.slice(prefix.length)).trim();
  const match=svg.match(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 (\d{2,3}) (\d{2,3})" shape-rendering="crispEdges"><path fill="#ffffff" d="M0 0h(\d{2,3})v(\d{2,3})H0z"\/><path stroke="#000000" d="([MmHhVvLlZz0-9 .-]+)"\/><\/svg>$/);
  if(!match)return '';
  const [,w,h,bw,bh,d]=match,n=Number(w);
  if(w!==h||w!==bw||w!==bh||String(n)!==w||n<25||n>181||(n-25)%4!==0||d.length>120000)return '';
  return prefix+encodeURIComponent(svg);
 }catch{return ''}
}
export function managerCheckoutAllowed(row){return row?.method==='card'&&['pending','overdue'].includes(row.state)&&row.can_checkout===true}
export function collectionCheckoutQRInput(row,result,now=Date.now()){
 const url=checkoutURL(result?.url),current=checkoutURL(row?.checkout_url),expiry=Date.parse(result?.expires_at),qr=checkoutQR(result?.qr_data_url);
 if(!managerCheckoutAllowed(row)||!url||url!==current||!Number.isFinite(expiry)||expiry<=now||expiry>now+86400000+300000||!qr||typeof result.livemode!=='boolean')return null;
 return {url,qr,expiry,livemode:result.livemode};
}
const action=(id,key,primary=false)=>`<button type="button" class="btn ${primary?'btn-primary':'btn-ghost'}" data-collection-action="${id}">${esc(L(key))}</button>`;
const field=(key,value)=>`<div><dt>${esc(L(key))}</dt><dd>${esc(value||'—')}</dd></div>`;
export function collectionCard(row,{manager=false,summaryOnly=false,native=false,cardCheckout=false}={}){
 const state=states.includes(row.state)?row.state:'unknown', method=methods.includes(row.method)?row.method:'unknown';
 const open=['pending','overdue'].includes(state),nonCard=method==='cash'||method==='bank_transfer',dueOrReported=open||state==='reported',url=checkoutURL(row.checkout_url);
 const buttons=summaryOnly?action('detail','detail',true):[
 !manager&&open&&method==='bank_transfer'&&row.transfer_iban?action('report','report',true):'',
 manager&&dueOrReported&&nonCard?action('confirm','confirm',true):'',
 manager&&row.can_cancel===true&&['pending','scheduled','reported','overdue'].includes(state)?action('cancel','cancel'):'',
 manager&&state==='paid'&&!row.receipt_no?action('preview','preview')+action('receipt','receipt',true):'',
 manager&&managerCheckoutAllowed(row)&&!row.checkout_url?(cardCheckout?action('checkout','checkout',true):'')+(native&&row.can_native===true?action('native','native'):''):'',
 open&&method==='card'&&url&&(!manager||managerCheckoutAllowed(row))?action('checkout-link','checkoutLink',true)+(manager&&cardCheckout?action('checkout-qr','checkoutQR'):''):'',
 state==='paid'&&row.receipt_no?action('pdf','pdf',true):'',
 manager&&state==='paid'&&row.receipt_no&&!row.demo?action('invoice','invoice'):''
 ].join('');
 return `<article class="kx-collection-card" data-collection-id="${esc(row.id)}"><header><div><small data-user-content>${esc(row.club_name||'KOMBAX')}</small><h3 data-user-content>${esc(row.concept)}</h3></div><span class="kx-collection-state kx-collection-${state}">${esc(L(state))}</span></header>${row.demo?`<p class="kx-collection-note">${esc(L('demo'))}</p>`:''}<div class="kx-collection-amount">${esc(money(row.amount_minor/100))}</div>${manager&&row.buyer_name?`<p data-user-content>${esc(row.buyer_name)}</p>`:''}<dl>${field('method',L(method))}${field('due',date(row.due_on))}${state==='scheduled'?field('available',date(row.available_on)):''}${field('reference',row.reference)}${manager&&row.report_reference?field('receivedRef',row.report_reference):''}${state==='paid'&&row.receipt_no?field('number',row.receipt_no):''}</dl>
 ${!manager&&open&&method==='bank_transfer'&&row.transfer_iban?`<dl>${field('beneficiary',row.transfer_beneficiary)}${field('iban',row.transfer_iban)}</dl>`:''}
 ${state==='provider_processing'?`<p class="kx-collection-note">${esc(L('nativePending'))}</p>`:state==='reported'?`<p class="kx-collection-note">${esc(L('reportHelp'))}</p>`:state==='paid'&&!row.receipt_no?`<p class="kx-collection-note">${esc(L(row.receipt_mode==='none'?'receiptNoneRecorded':'awaitReceipt'))}</p>`:method==='card'&&open?`<p class="kx-collection-note">${esc(L('checkoutHelp'))}</p>`:''}
 ${buttons?`<div class="kx-collection-actions">${buttons}</div>`:''}</article>`;
}
const brand=row=>({name:row.club_name||'KOMBAX',logo:row.club_logo});
export function collectionReceiptInput(row,{preview=false}={}){
 if(row.state!=='paid'||(!preview&&!row.receipt_no))throw Error('COLLECTION_RECEIPT_UNAVAILABLE');
 return {title:L(preview?'preview':'receiptTitle'),subtitle:preview?L('previewNotice'):row.receipt_no,brand:brand(row),notice:[row.demo?L('demo'):'',preview?L('previewNotice'):L('receiptNotice')].filter(Boolean).join(' · '),documentCard:{layout:'club-receipt',label:L('total'),total:money(row.amount_minor/100),fields:[[L('buyer'),row.buyer_name],[L('concept'),row.concept],[L('method'),L(row.method)],[L('settled'),date(row.settled_at)],[L('reference'),row.reference],[L('issued'),preview?'—':date(row.receipt_at)]],notesLabel:L('notes'),notes:L('receiptNotice')}};
}
export function collectionInvoiceInput(row){
 if(row.state!=='paid'||!row.receipt_no||row.demo)throw Error('COLLECTION_INVOICE_UNAVAILABLE');
 return {title:L('invoiceDraft'),subtitle:L('previewNotice'),brand:brand(row),notice:L('invoiceNotice'),invoiceCard:{issuer:{title:L('issuer'),values:[row.club_name]},recipient:{title:L('buyer'),values:[row.buyer_name]},details:[[L('reference'),row.reference],[L('number'),row.receipt_no]],labels:{concept:L('concept'),base:L('base'),vat:L('vat'),total:L('total'),notes:L('notes')},lines:[{value:row.concept,base:'—',vat:'—',total:money(row.amount_minor/100)}],totals:{base:'—',vat:'—',total:money(row.amount_minor/100)},notes:L('invoiceNotice')}};
}
