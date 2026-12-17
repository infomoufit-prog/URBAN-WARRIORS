import { esc } from '../core/utils.js';
import { icon } from '../ui/icons.js';
import { buyerCopy as c } from '../i18n/showcase-buyer-copy.js';
export function buyerIdentityState(trust){
 const current=trust?.identity_status;
 if(trust?.identity_verified===true||current==='verified')return {status:14,tone:'ok'};
 if(current==='submitted'||current==='under_review')return {status:12,tone:'pending'};
 if(current==='needs_information')return {status:13,tone:'attention',action:17};
 if(current==='rejected')return {status:15,tone:'attention',action:18};
 if(current==='not_requested'||!current)return {status:11,tone:'pending',action:16};
 return {status:24,tone:'pending'};
}
const ctl=(id,index)=>'<button type="button" class="btn btn-ghost btn-sm" id="'+id+'">'+esc(c(index))+'</button>';
const cell=(glyph,title,state,tone,detail='',action='')=>'<article class="kx-buyer-check kx-buyer-check--'+tone+'"><header><i aria-hidden="true">'+icon(glyph,{size:19})+'</i><div><h4>'+esc(c(title))+'</h4><span>'+esc(c(state))+'</span></div></header>'+(detail?'<p>'+esc(detail)+'</p>':'')+action+'</article>';
export function buyerTrustHtml(trust){
 const header='<header class="kx-buyer-center-heading"><h3 id="kx-buyer-center-title">'+esc(c(0))+'</h3><p>'+esc(c(1))+'</p></header>';
 if(!trust)return '<section class="kx-buyer-center" aria-labelledby="kx-buyer-center-title">'+header+'<p>'+esc(c(24))+'</p>'+ctl('buyer-trust-retry',25)+'</section>';
 const pending=Array.isArray(trust.policies)&&trust.policies.filter(p=>p.required&&!p.accepted).length>0;
 const known=Array.isArray(trust.policies),identity=buyerIdentityState(trust);
 return '<section class="kx-buyer-center" aria-labelledby="kx-buyer-center-title">'+header+'<div class="kx-buyer-check-grid">'
  +cell('user',2,trust.account_verified===true?3:4,trust.account_verified===true?'ok':'pending')
  +cell('fileText',5,!known?24:pending?7:6,pending?'attention':known?'ok':'pending','',pending?ctl('buyer-marketplace-terms',8):'')
  +cell('shieldCheck',9,identity.status,identity.tone,c(10),identity.action?ctl('buyer-identity-verify',identity.action):'')
  +cell('receipt',19,trust.payment_verified===true?20:21,trust.payment_verified===true?'ok':'pending',trust.payment_verified===true?'':c(22))
  +'</div></section>';
}
export function bindBuyerTrust(root,{onIdentity,onTerms,onRetry}={}){
 root?.querySelector('#buyer-identity-verify')?.addEventListener('click',()=>onIdentity?.());
 root?.querySelector('#buyer-marketplace-terms')?.addEventListener('click',()=>onTerms?.());
 root?.querySelector('#buyer-trust-retry')?.addEventListener('click',()=>onRetry?.());
}
