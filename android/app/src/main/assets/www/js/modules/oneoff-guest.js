import {setLocale} from '../i18n/index.js';
import {collectionCopy as L} from '../i18n/oneoff-collection-copy.js';
import {collectionCard,collectionReceiptInput,checkoutURL} from './oneoff-collection-view.js';
import {downloadFinancePdf} from '../core/private-finance-pdf.js';
const host=document.querySelector('[data-guest-content]'),status=document.querySelector('[data-guest-status]'),conf=window.UW_CONFIG;
const token=location.hash.slice(1);
setLocale(navigator.language,{allowSupported:true,persist:false});
for(const e of document.querySelectorAll('[data-copy]'))e.textContent=L(e.dataset.copy);
document.title='KOMBAX · '+L('guestTitle');
const fail=()=>{host.replaceChildren();status.textContent=L('error')};
async function request(action,args={}){
 if(!/^[a-f0-9]{64}$/.test(token)||conf?.release?.backendCapabilities?.oneoffCollections!==true)throw Error('COLLECTION_DISABLED');
 const res=await fetch(conf.supabase.url+'/rest/v1/rpc/app_kx_collection_'+action+'_v1',{method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',headers:{apikey:conf.supabase.anonKey,'Content-Type':'application/json'},body:JSON.stringify({p_token:token,...args})});
 if(!res.ok)throw Error('COLLECTION_UNAVAILABLE');const data=await res.json(),r=Array.isArray(data)?data[0]:data;if(!r||!r.state)throw Error('COLLECTION_UNAVAILABLE');return r;
}
function render(r){
 status.textContent='';host.innerHTML=collectionCard(r);
 host.querySelectorAll('[data-collection-action]').forEach(b=>b.onclick=async()=>{
  b.disabled=true;
  try{
   if(b.dataset.collectionAction==='checkout-link'){const current=await request('guest'),url=checkoutURL(current.checkout_url);if(!url||current.method!=='card'||!['pending','overdue'].includes(current.state))throw Error('COLLECTION_CHECKOUT');window.open(url,'_blank','noopener,noreferrer')}
   if(b.dataset.collectionAction==='pdf'){const current=await request('guest');if(current.receipt_no!==r.receipt_no||current.state!=='paid')throw Error('COLLECTION_RECEIPT');await downloadFinancePdf(collectionReceiptInput(current),'kombax-receipt.pdf')}
   if(b.dataset.collectionAction==='report'){
    const form=document.createElement('form');form.className='kx-collection-form';
    const note=document.createElement('p');note.textContent=L('reportHelp');
    const label=document.createElement('label');label.textContent=L('reference');
    const input=document.createElement('input');input.name='reference';input.required=true;input.minLength=3;input.maxLength=120;label.append(input);
    const check=document.createElement('label');check.className='kx-collection-check';const c=document.createElement('input');c.type='checkbox';c.required=true;const txt=document.createElement('span');txt.textContent=L('verify');check.append(c,txt);
    const submit=document.createElement('button');submit.type='submit';submit.className='btn btn-primary';submit.textContent=L('report');form.append(note,label,check,submit);host.append(form);input.focus();
    form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{render(await request('report_guest',{p_reference:input.value.trim()}))}catch{status.textContent=L('error');submit.disabled=false}};
   }
  }catch{status.textContent=L('error')}finally{if(b.dataset.collectionAction!=='report')b.disabled=false}
 });
}
if(!/^[a-f0-9]{64}$/.test(token)&&new URLSearchParams(location.search).has('return'))status.textContent=L('returnOriginal');
else{status.textContent=L('loading');request('guest').then(render).catch(fail)}
