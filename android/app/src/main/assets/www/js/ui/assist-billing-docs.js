import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextChanged} from '../core/account-context.js';
import {billingAssistScope,sameBillingScope,BILLING_CATEGORIES,selectBillingPolicy,profileBillingAssistScope,selectProfileBillingPolicy} from '../core/assist-billing-docs.js';
import {billingAssistCopy as C} from '../i18n/assist-billing-copy.js';
import {esc} from '../core/utils.js';
import {usageWorkspaceContext,openUsageWorkspaceModule,workspaceIdentityChanged} from './personal-navigation.js';
export function mountBillingAssist(target,tenantRef,{intent,scopeSource=()=>state.session,workspaceSource=usageWorkspaceContext,openProfileFinance=()=>openUsageWorkspaceModule('organization_finance'),openFinance=()=>window.dispatchEvent(new CustomEvent('kx-club-route',{detail:{route:'finance'}}))}={}){
 const section=document.createElement('section');section.className='card kx-assist-billing';target.append(section);
 const scope=billingAssistScope(scopeSource(),tenantRef)||profileBillingAssistScope(scopeSource(),tenantRef,workspaceSource());
 if(intent?.blocked||!scope){section.textContent=C(intent?.blocked?'blocked':'denied');return section;}
 const labels=['default','fee','enroll','license','material','competition','event','travel','other'];
 section.innerHTML=`<strong>${esc(C('title'))}</strong>${scope.profile?`<p>${esc(C('profileNotice'))}</p><label>${esc(C('chooseProfile'))}<input data-kx-billing-category maxlength="80" value="*"></label><p data-kx-billing-status role="status"></p>`:scope.manager?`<p>${esc(C('choose'))}</p><select data-kx-billing-category aria-label="${esc(C('choose'))}">${BILLING_CATEGORIES.map((x,i)=>`<option value="${x}">${esc(C(labels[i]))}</option>`).join('')}</select><p data-kx-billing-status role="status"></p><p>${esc(C('review'))}</p>`:`<p>${esc(C('member'))}</p>`}<div class="row-actions"><button type="button" class="btn btn-primary" data-kx-billing-open disabled>${esc(C('open'))}</button><button type="button" class="btn btn-ghost" data-kx-billing-cancel>${esc(C('cancel'))}</button></div>`;
 const open=section.querySelector('[data-kx-billing-open]'),select=section.querySelector('[data-kx-billing-category]'),status=section.querySelector('[data-kx-billing-status]');
 let invalid=false,seq=0,timer;
 const current=()=>!invalid&&section.isConnected&&sameBillingScope(scope,billingAssistScope(scopeSource(),tenantRef)||profileBillingAssistScope(scopeSource(),tenantRef,workspaceSource()));
 const revoke=()=>{invalid=true;clearInterval(timer);window.removeEventListener(accountContextChanged,revoke);window.removeEventListener(workspaceIdentityChanged,revoke);section.replaceChildren();section.textContent=C('changed');};
 timer=setInterval(()=>{if(!current())revoke();},300);window.addEventListener(accountContextChanged,revoke);window.addEventListener(workspaceIdentityChanged,revoke);
 const refresh=async()=>{
  if(!current())return;const ticket=++seq,category=select.value.trim()||'*';open.disabled=true;status.textContent=C('loading');
  try{
   if(scope.profile){const raw=await backend.globalReadRpc('app_kx_profile_receipts_v1',{p_profile_id:scope.id,p_action:'policy',p_category:category});if(!current()||ticket!==seq)return;const p=selectProfileBillingPolicy(raw,scope,category);status.textContent=[C(p.receipt),C(p.showCif?'show':'hide'),C('profileNotice')].join(' ');open.disabled=intent.kind==='invoice'||p.receipt==='off'||!p.canWrite;return;}
   const raw=await backend.globalReadRpc('app_kx_billing_doc_policy_v1',{p_club_id:scope.id,p_category:category});
   if(!current()||ticket!==seq)return;
   const p=selectBillingPolicy(raw,scope,category),isReceipt=intent.kind!=='invoice',isInvoice=intent.kind!=='receipt';
   // Render only non-sensitive status booleans. Never echo issuer fields, tax number or recipient.
   status.textContent=[isReceipt?C(p.receipt):'',isReceipt&&p.receipt!=='off'&&p.showCif!==null?C(p.showCif?'show':'hide'):'',isInvoice?C(p.invoice?'invoiceOn':'invoiceOff'):'',C('delivery')+' '+C(p.delivery==='manual'?'deliveryManual':'deliveryAuto')].filter(Boolean).join(' ');
   open.disabled=!(isReceipt&&p.receipt!=='off'||isInvoice&&p.invoice);
  }catch{if(current()&&ticket===seq)status.textContent=C('error');}
 };
 if(scope.manager){select.onchange=refresh;if(scope.profile)select.oninput=()=>{seq++;open.disabled=true;};void refresh();}else open.disabled=Boolean(intent.mutation);
 section.querySelector('[data-kx-billing-cancel]').onclick=()=>{revoke();section.textContent=C('cancel');};
 open.onclick=()=>{if(!current()||open.disabled)return;open.disabled=true;if(scope.profile)openProfileFinance();else openFinance();revoke();};
 return section;
}
