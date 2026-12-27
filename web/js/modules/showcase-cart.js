import { t } from '../i18n/index.js';
import { esc, money } from '../core/utils.js';
import { openDetail, toast } from '../ui/components.js';
import {state} from '../core/state.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import { icon } from '../ui/icons.js';
import {stableVariantKey} from '../core/showcase-cart-readiness.js';

// Account-owned carts; never import the unscoped v2 cart of an unknown account.
const STORAGE_KEY='kombax_showcase_cart_v3';
const storageKey=()=>state.session?.id&&!state.session.support_mode?`${STORAGE_KEY}:${encodeURIComponent(state.session.id)}`:null;
const safeNumber=v=>Number.isFinite(Number(v))?Number(v):0;
const cleanQuantity=(value,stock=null)=>{
  const qty=Math.min(99,Math.max(1,Math.floor(safeNumber(value)||1)));
  return stock==null?qty:Math.min(qty,Math.max(1,Math.floor(safeNumber(stock)||1)));
};
const variantLabel=(variant,index=0)=>{
  if(!variant||typeof variant!=='object')return `${t('commerce.variant')} ${index+1}`;
  const direct=variant.label||variant.name||variant.nombre||variant.value||variant.code||variant.sku||variant.id;
  if(direct)return String(direct);
  const parts=[variant.size||variant.talla,variant.color,variant.material].filter(Boolean);
  return parts.length?parts.join(' · '):`${t('commerce.variant')} ${index+1}`;
};
export function productVariants(item){return Array.isArray(item?.variantes)?item.variantes.filter(v=>v&&typeof v==='object'):[];}
export function variantOptionsHtml(item){
  const variants=productVariants(item);if(!variants.length)return '';
  return `<label class="kx-cart-option"><span>${esc(t('commerce.variant'))}</span><select id="showcase-variant">${variants.map((v,i)=>`<option value="${i}" ${v.stock!=null&&Number(v.stock)<=0?'disabled':''}>${esc(variantLabel(v,i))}</option>`).join('')}</select></label>`;
}
function read(){
  try{const key=storageKey();if(!key)return [];const raw=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(raw)?raw.filter(x=>x&&x.product_id&&x.seller_provider_id):[];}catch{return [];}
}
function write(rows){
  const key=storageKey();if(!key)throw Error('KX_CONTEXT_CHANGED');
  try{localStorage.setItem(key,JSON.stringify(rows));}catch{}
  if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('kombax:showcase-cart-change',{detail:{count:rows.reduce((n,x)=>n+safeNumber(x.quantity),0)}}));
  return rows;
}
export function cartRows(){return read();}
export function cartCount(){return read().reduce((n,x)=>n+safeNumber(x.quantity),0);}
export function clearShowcaseCart(){write([]);}
export function purchaseSelection(item,root=document){
  const rawQty=root?.querySelector?.('#showcase-quantity')?.value||1;
  const variants=productVariants(item),variantIndex=Math.max(0,Number(root?.querySelector?.('#showcase-variant')?.value||0));
  const variant=variants.length?variants[variantIndex]||variants[0]:null;
  const variantStock=variant&&variant.stock!=null?Number(variant.stock):null;
  const stock=item?.stock==null?variantStock:variantStock==null?Number(item.stock):Math.min(Number(item.stock),variantStock);
  if(stock!=null&&(!Number.isInteger(stock)||stock<=0))throw Error(t('commerce.cartInvalidProduct'));
  return {quantity:cleanQuantity(rawQty,stock),variant};
}
export function addShowcaseCartItem(item,{quantity=1,variant=null}={}){
  if(!storageKey()||!item?.id||!item?.marca_id||item.commerce_enabled!==true||item.seller_account_active!==true||item.stock===0)throw new Error(t('commerce.cartInvalidProduct'));
  let rows=read();
  const other=rows.find(x=>String(x.seller_provider_id)!==String(item.marca_id));
  if(other)throw new Error(t('commerce.singleSellerOnly'));
  const variantKey=stableVariantKey(variant);if(variantKey==null)throw Error(t('commerce.cartInvalidProduct'));
  const variantStock=variant?.stock==null?null:Number(variant.stock),stock=item.stock==null?variantStock:variantStock==null?Number(item.stock):Math.min(Number(item.stock),variantStock);if(stock!=null&&(!Number.isInteger(stock)||stock<=0))throw Error(t('commerce.cartInvalidProduct'));
  const existing=rows.find(x=>String(x.product_id)===String(item.id)&&stableVariantKey(x.variant)===variantKey);
  const requested=cleanQuantity(quantity,stock);
  if(existing){existing.quantity=cleanQuantity(safeNumber(existing.quantity)+requested,stock);existing.stock=stock;existing.variant_key=variantKey;existing.variant=variant;}
  else rows.push({product_id:item.id,name:item.nombre||t('commerce.product'),seller_provider_id:item.marca_id,seller_name:item.marca_nombre||'',unit_amount:Number(item.precio_venta||0),currency:item.moneda||'EUR',quantity:requested,variant:variant||null,variant_key:variantKey,stock,image_url:item.imagen_url||'',fulfillment:item.fulfillment||''});
  rows=write(rows);toast(t('commerce.addedToCart'));return rows;
}
export function cartBadgeHtml(){const count=cartCount();return `${icon('shoppingBag',{size:17})} ${esc(t('commerce.cart'))}${count?` <b class="kx-cart-badge">${count}</b>`:''}`;}

export function openShowcaseCart({onCheckout,onTransfer,transferEligible,transferLabel='',checkoutReady,checkingLabel='',changedLabel=''}={}){
  const valid=captureCommerceContext();if(!valid())return;
  let rows=read();
  const paint=(wrap)=>{
    const total=rows.reduce((sum,row)=>sum+safeNumber(row.unit_amount)*safeNumber(row.quantity),0);
    const seller=rows[0]?.seller_name||'';
    wrap.querySelector('.detail-modal-body').innerHTML=rows.length?`<div class="kx-showcase-cart"><div class="kx-cart-head"><div><span>${esc(t('commerce.seller'))}</span><strong>${esc(seller)}</strong></div><small>${esc(t('commerce.singleSellerNotice'))}</small></div><div class="kx-cart-lines">${rows.map((row,index)=>`<article class="kx-cart-line" data-cart-index="${index}">${row.image_url?`<img src="${esc(row.image_url)}" alt="">`:`<div class="kx-cart-placeholder">${icon('package',{size:22})}</div>`}<div><strong>${esc(row.name)}</strong>${row.variant?`<small>${esc(variantLabel(row.variant,index))}</small>`:''}<span>${money(row.unit_amount)}</span></div><label><span>${esc(t('commerce.quantity'))}</span><input type="number" min="1" ${row.stock!=null?`max="${Math.max(1,Number(row.stock))}"`:''} value="${Number(row.quantity)||1}" data-cart-qty="${index}"></label><button type="button" class="btn btn-ghost btn-sm" data-cart-remove="${index}">${esc(t('commerce.remove'))}</button></article>`).join('')}</div><div class="kx-cart-total"><span>${esc(t('commerce.total'))}</span><strong>${money(total)}</strong></div><div class="kx-cart-checkout-note">${esc(t('commerce.checkoutNotice'))}</div></div>`:`<div class="kx-cart-empty">${icon('shoppingBag',{size:30})}<strong>${esc(t('commerce.emptyCart'))}</strong><p>${esc(t('commerce.emptyCartBody'))}</p></div>`;
    const actions=wrap.querySelector('.detail-actions')||wrap.querySelector('.modal-actions');
    if(actions)actions.innerHTML=(rows.length?`<button type="button" class="btn btn-primary" id="showcase-cart-checkout" ${typeof checkoutReady==='function'?'disabled':''}>${esc(t('commerce.checkout'))}</button><button type="button" class="btn btn-ghost" id="showcase-cart-clear">${esc(t('commerce.clearCart'))}</button>`:'')+`<button type="button" class="btn btn-ghost" id="showcase-cart-close">${esc(t('common.actions.close'))}</button>`;
    if(rows.length&&typeof checkoutReady==='function'&&actions){const ticket=JSON.stringify(rows),target=actions.querySelector('#showcase-cart-checkout');if(target){const note=document.createElement('p');note.className='kx-cart-readiness';note.setAttribute('role','status');note.textContent=checkingLabel;wrap.querySelector('.detail-modal-body')?.append(note);void Promise.resolve(checkoutReady(rows)).then(ok=>{if(!valid()||!wrap.isConnected||JSON.stringify(rows)!==ticket||!target.isConnected)return;target.disabled=ok!==true;note.textContent=ok===true?'':changedLabel;}).catch(()=>{if(valid()&&wrap.isConnected&&target.isConnected){target.disabled=true;note.textContent=changedLabel;}});}}
    if(rows.length&&typeof onTransfer==='function'&&typeof transferEligible==='function'&&actions){const ticket=JSON.stringify(rows);const target=actions.querySelector('#showcase-cart-checkout');if(target)void Promise.resolve(transferEligible(rows)).then(allowed=>{if(!allowed||!valid()||!wrap.isConnected||JSON.stringify(rows)!==ticket||!target.isConnected)return;const button=document.createElement('button');button.type='button';button.className='btn btn-ghost';button.id='showcase-cart-transfer';button.textContent=transferLabel;target.insertAdjacentElement('afterend',button);button.addEventListener('click',()=>{if(valid())void onTransfer(rows.map(({variant_key,...row})=>row),valid);});}).catch(()=>{});}
    wrap.querySelector('#showcase-cart-close')?.addEventListener('click',()=>back());
    wrap.querySelectorAll('[data-cart-qty]').forEach(input=>input.addEventListener('change',()=>{if(!valid())return;const i=Number(input.dataset.cartQty);if(!rows[i])return;rows[i].quantity=cleanQuantity(input.value,rows[i].stock);rows=write(rows);paint(wrap);}));
    wrap.querySelectorAll('[data-cart-remove]').forEach(button=>button.addEventListener('click',()=>{if(!valid())return;rows.splice(Number(button.dataset.cartRemove),1);rows=write(rows);paint(wrap);}));
    wrap.querySelector('#showcase-cart-clear')?.addEventListener('click',()=>{if(!valid())return;rows=write([]);paint(wrap);});
    wrap.querySelector('#showcase-cart-checkout')?.addEventListener('click',async()=>{if(!valid()||typeof onCheckout!=='function')return;const button=wrap.querySelector('#showcase-cart-checkout');button.disabled=true;try{await onCheckout(rows.map(({variant_key,...row})=>row),valid);}finally{if(button.isConnected&&valid()){if(typeof checkoutReady==='function'){const snapshot=JSON.stringify(rows);const ok=await checkoutReady(rows).catch(()=>false);if(valid()&&button.isConnected&&JSON.stringify(rows)===snapshot)button.disabled=ok!==true;}else button.disabled=false;}}});
  };
  const modal=openDetail({title:t('commerce.cart'),subtitle:t('commerce.cartSubtitle'),className:'kx-showcase-cart-modal',body:'<div class="loading-card"></div>',actions:'<span></span>',width:'920px',closeMode:'back'});
  const {wrap,back}=modal;bindCommerceViewGuard(valid,modal);if(!valid())return;paint(wrap);return wrap;
}
