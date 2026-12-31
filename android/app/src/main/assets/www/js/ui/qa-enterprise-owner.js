import {mountOwnerPersonalMfa} from './owner-personal-mfa.js';
import {qaEnterpriseCopy as copy} from '../i18n/qa-enterprise-owner-copy.js';
// Owner-only reviewed complimentary QA entitlement. Server decides exact club.
const planLabel=value=>value==='enterprise'?'Enterprise':'Premium';
const eligible=(value,clubId)=>value?.eligible===true&&String(value.club_id)===String(clubId)&&['premium','enterprise'].includes(value.plan_code)&&value.billing_activation_performed===false&&value.sandbox_only===true&&Number.isFinite(Date.parse(value.ends_at))&&Date.parse(value.ends_at)>Date.now();
export async function mountQaEnterpriseOwner(el,{clubId,valid,read,write}){
 if(!el||!valid())return;
 const still=()=>el.isConnected&&valid();
 let active=null,busy=false;
 const node=(tag,text,className)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;};
 const refresh=async()=>{
  let result;try{result=await read(clubId);}catch{if(still())el.replaceChildren();return false;}
  if(!still())return false;
  if(result?.needs_owner_mfa===true&&result?.eligible===false&&String(result.club_id)===String(clubId)){
   active=null;const host=node('div');const title=node('h4',copy('title'));el.replaceChildren(title,host);
   mountOwnerPersonalMfa(host,{valid:still,onDone:async()=>{if(still())await refresh();}});return false;
  }
  if(!eligible(result,clubId)){el.replaceChildren();active=null;return false;}
  active=result;render();return true;
 };
 const render=()=>{
  if(!still()||!active)return;
  const section=node('section',null,'kx-platform-section');
  section.append(node('h4',copy('title')));
  const current=node('p',copy('current')+': '+planLabel(active.plan_code)+' · '+copy('expires')+' '+new Date(active.ends_at).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'}));
  section.append(current,node('p',copy('scope'),'muted'));
  const enable=active.plan_code!=='enterprise',action=enable?copy('activate'):copy('downgrade');
  const launch=node('button',action,'btn btn-primary btn-sm');launch.type='button';
  const form=node('form',null,'form-grid');form.style.gridTemplateColumns='minmax(0,1fr)';form.hidden=true;form.style.display='none';
  const reasonLabel=node('label',copy('reason'),'field full');const reason=node('textarea');reason.rows=2;reason.maxLength=500;reason.minLength=5;reason.required=true;reason.value=enable?copy('reasonActivate'):copy('reasonDowngrade');reasonLabel.append(reason);
  const checkLabel=node('label',null,'field full');const check=node('input');check.type='checkbox';check.required=true;checkLabel.append(check,document.createTextNode(' '+copy('confirm')));
  const actions=node('div',null,'row-actions');const cancel=node('button',copy('cancel'),'btn btn-ghost btn-sm');cancel.type='button';
  const submit=node('button',copy('submit'),'btn btn-primary btn-sm');submit.type='submit';submit.disabled=true;
  const status=node('p',null,'muted');status.dataset.qaPlanResult='true';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  actions.append(cancel,submit);form.append(reasonLabel,checkLabel,actions);section.append(launch,form,status);el.replaceChildren(section);
  launch.addEventListener('click',()=>{if(!still()||busy)return;form.hidden=false;form.style.display='grid';launch.hidden=true;launch.style.display='none';check.checked=false;submit.disabled=true;reason.focus();});
  cancel.addEventListener('click',()=>{if(busy)return;form.hidden=true;form.style.display='none';launch.hidden=false;launch.style.display='';check.checked=false;submit.disabled=true;});
  check.addEventListener('change',()=>{submit.disabled=!check.checked||busy;});
  form.addEventListener('submit',async e=>{
   e.preventDefault();e.stopPropagation();
   if(!still()||busy||form.hidden||!check.checked||reason.value.trim().length<5||reason.value.trim().length>500)return;
   busy=true;submit.disabled=true;cancel.disabled=true;check.disabled=true;reason.disabled=true;status.textContent=copy('saving');
   try{
    const reply=await write({p_club:clubId,p_enable:enable,p_confirm:true,p_note:reason.value.trim()},still);
    if(!still())return;
    if(reply?.ok!==true||String(reply.club_id)!==String(clubId)||reply.plan_code!==(enable?'enterprise':'premium')||reply.billing_activation_performed!==false||reply.sandbox_only!==true)throw Error('unconfirmed');
    if(!await refresh()){if(still())el.textContent=copy('unconfirmed');return;}
    if(still()){
      const message=el.querySelector('[data-qa-plan-result]');
      if(message)message.textContent=active.plan_code===(enable?'enterprise':'premium')?copy('saved'):copy('unconfirmed');
    }
   }catch{
    if(still()){status.textContent=copy('unconfirmed');form.hidden=true;form.style.display='none';launch.hidden=true;launch.style.display='none';}
   }finally{busy=false;}
  });
 };
 await refresh();
}
