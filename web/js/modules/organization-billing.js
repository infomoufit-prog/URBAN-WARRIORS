import {backend,client} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {repos} from '../core/repositories.js';
import {ownedBillingRows,readIdentityServices} from '../core/identity-services.js';
import {serviceCopy} from '../i18n/core-services-copy.js';
import {openDetail,toast} from '../ui/components.js';
import {esc,humanError} from '../core/utils.js';
import {t} from '../i18n/index.js';
function checkoutDestination(url){const u=new URL(url);if(u.protocol!=='https:'||!['checkout.stripe.com','billing.stripe.com'].includes(u.hostname))throw Error('INVALID_BILLING_URL');return u.href;}
export async function openOrganizationBilling(subjectType,subjectId){
 const scope=accountContextKey(state.session,client.session?.user?.id);
 const valid=()=>scope===accountContextKey(state.session,client.session?.user?.id);
 try{
  const context=await backend.globalReadRpc('app_kombax_billing_context_r118',{p_subject_type:subjectType,p_subject_id:subjectId});
  if(!valid())return;
  if(context.pilot){openDetail({title:t('marketing.space.servicesSubscriptions'),body:`<p>${esc(t('marketing.space.pilotActive'))}</p>`});return;}
  const sub=context.subscription,ongoing=sub&&!['canceled','incomplete_expired'].includes(sub.status),plans=context.plans||[],available=plans.filter(p=>p.available);
  const message=!context.verified?t('marketing.space.billingVerify'):!available.length?t('marketing.space.billingPending'):t('marketing.space.billingConsent');
  const {wrap}=openDetail({title:t('marketing.space.servicesSubscriptions'),body:`<p>${esc(message)}</p>${sub?`<p>${esc(sub.status)}${sub.trial_end?` · ${esc(t('marketing.space.trialUntil'))} ${esc(new Date(sub.trial_end).toLocaleDateString())}`:''}${sub.cancel_at_period_end?` · ${esc(t('marketing.space.billingCancels'))}`:''}</p><button class="btn btn-primary" id="kx-billing-portal">${esc(t('marketing.space.billingManage'))}</button>`:''}${!ongoing&&context.verified&&available.length?`<label>${esc(t('marketing.space.billingPlan'))}<select id="kx-billing-plan">${available.map(p=>`<option value="${esc(p.code)}">${esc(p.code)} · ${esc(new Intl.NumberFormat(undefined,{style:'currency',currency:p.currency}).format(p.amount_minor/100))} / ${esc(t('marketing.space.billingMonth'))}</option>`).join('')}</select></label><label><input type="checkbox" id="kx-billing-consent"> ${esc(t('marketing.space.billingConsent'))}</label><button class="btn btn-primary" id="kx-billing-checkout">${esc(t('marketing.space.billingContinue'))}</button>`:''}`});
  const redirect=async(action,plan)=>{if(!valid()||!wrap.isConnected)throw Error('KOMBAX_CONTEXT_CHANGED');const result=await backend.invokeFunction('stripe-subscriptions',{action,subject_type:subjectType,subject_id:subjectId,...(plan?{plan_code:plan.code,terms_version:plan.terms_version,consent:true}:{})},35000);if(!result?.ok||!result.url)throw Error(result?.error||'BILLING_UNAVAILABLE');if(!valid()||!wrap.isConnected)throw Error('KOMBAX_CONTEXT_CHANGED');location.assign(checkoutDestination(result.url));};
  wrap.querySelector('#kx-billing-portal')?.addEventListener('click',async e=>{e.currentTarget.disabled=true;try{await redirect('portal');}catch(error){e.currentTarget.disabled=false;toast(humanError(error),'error');}});
  wrap.querySelector('#kx-billing-checkout')?.addEventListener('click',async e=>{if(!wrap.querySelector('#kx-billing-consent').checked){toast(t('marketing.space.billingConsent'),'error');return;}const plan=available.find(p=>p.code===wrap.querySelector('#kx-billing-plan').value);e.currentTarget.disabled=true;try{await redirect('checkout',plan);}catch(error){e.currentTarget.disabled=false;toast(humanError(error),'error');}});
 }catch(error){toast(humanError(error),'error');}
}

let serviceMountController=null;
export async function mountOwnedBilling(section,{subjects=[]}={}){
 if(!section?.isConnected||state.session?.support_mode)return;
 const scope=accountContextKey(state.session,client.session?.user?.id);
 const panel=document.createElement('section');panel.dataset.kxIdentityServices='true';
 const valid=()=>panel.isConnected&&!controller.signal.aborted&&scope===accountContextKey(state.session,client.session?.user?.id)&&!state.session?.support_mode;
 if(subjects.length){
  panel.innerHTML=`<details class="kx-identity-service-details" ${subjects.length<=3?'open':''}><summary><strong>${esc(serviceCopy('title'))}</strong><span>${subjects.length}</span></summary><p>${esc(serviceCopy('body'))}</p><div class="kx-profile-owned-grid">${subjects.map((subject,i)=>`<article class="kx-profile-owned"><h3>${esc(subject.name||subject.audience)}</h3><small>${esc(serviceCopy(subject.audience)||subject.audience)}</small><p data-service-status="${i}" aria-live="polite">${esc(serviceCopy('unchecked'))}</p><footer><button type="button" class="btn btn-ghost btn-sm" data-service-check="${i}">${esc(serviceCopy('check'))}</button></footer></article>`).join('')}</div></details>`;
 }
 section.append(panel);
 // No persistent account cache; changing identity context invalidates pending reads.
 serviceMountController?.abort();
 const controller=new AbortController();serviceMountController=controller;
 window.addEventListener(accountContextChanged,()=>{panel.remove();controller.abort();},{signal:controller.signal,once:true});
 panel.querySelectorAll('[data-service-check]').forEach(button=>button.onclick=async()=>{
  if(!valid()||button.disabled)return;
  const subject=subjects[Number(button.dataset.serviceCheck)],status=panel.querySelector(`[data-service-status="${button.dataset.serviceCheck}"]`);
  if(!subject||!status)return;
  button.disabled=true;status.setAttribute('aria-busy','true');
  const result=await readIdentityServices(subject,{context:repos.commercial.context,capabilities:repos.kombaxProfiles.capabilities});
  if(!valid())return;
  const c=result.commercial,cap=result.capabilities;
  status.textContent=c.verified?(c.plan?`${serviceCopy('plan')}: ${c.plan}`:serviceCopy('none')):serviceCopy('unknown');
  if(c.verified&&c.pending!==null)status.append(` · ${serviceCopy('pending')}: ${c.pending}`);
  if(cap)status.append(` · ${serviceCopy('capabilities')}: ${cap.verified?cap.keys.length:serviceCopy('unknown')}`);
  status.removeAttribute('aria-busy');button.disabled=false;
 });
 try{
  const rows=ownedBillingRows(await backend.globalReadRpc('app_kombax_billing_mine_r118',{}),subjects);
  if(!valid()||!rows.length)return;
  const heading=document.createElement('h3');heading.textContent=serviceCopy('payer');panel.append(heading);
  const grid=document.createElement('div');grid.className='kx-profile-owned-grid';
  grid.innerHTML=rows.map((row,i)=>`<article class="kx-profile-owned"><h3>${esc(row.subject_name||row.plan_code)}</h3>${row.subject_name?`<small>${esc(row.plan_code)}</small>`:''}<p>${esc(row.status)}${row.cancel_at_period_end?` · ${esc(t('marketing.space.billingCancels'))}`:''}</p><button class="btn btn-ghost" data-owned-billing="${i}">${esc(t('marketing.space.billingManage'))}</button></article>`).join('');
  grid.querySelectorAll('[data-owned-billing]').forEach(button=>button.addEventListener('click',()=>{if(!valid())return;const row=rows[Number(button.dataset.ownedBilling)];openOrganizationBilling(row.subject_type,row.subject_id);}));panel.append(grid);
 }catch(error){if(valid())console.warn('Billing list unavailable',error);}
}
