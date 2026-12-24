import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextChanged} from '../core/account-context.js';
import {getLocale} from '../i18n/index.js';
import {ownerLearningCopy} from '../i18n/assist-guide-privacy-copy.js';
const L=i=>ownerLearningCopy(i,getLocale());
export const ownerLearningTitle=()=>L(0);
const UUID=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
export function learningReviewRows(raw){
 if(!raw||!Array.isArray(raw.observations)||!Array.isArray(raw.lessons))throw Error('KX_LEARNING_UNAVAILABLE');
 return {pending:raw.observations.filter(r=>UUID.test(r?.id)&&r.review_state==='pending'&&['faq_gap','correction'].includes(r.reason)).map(r=>({id:r.id,reason:r.reason,date:r.created_at,guideIds:(Array.isArray(r.guide_ids)?r.guide_ids:[]).filter(x=>typeof x==='string'&&/^[a-z0-9_-]{1,80}$/i.test(x)).slice(0,5)})),published:raw.lessons.filter(r=>r?.status==='published').length};
}
export function mountOwnerLearning(host,{session=()=>state.session,api=backend,confirm=message=>window.confirm(message)}={}){
 const actor=session()?.id;
 if(!host||!actor||session()?.platform_admin!==true||session()?.support_mode)return;
 let invalid=false,busy=false;
 const active=()=>!invalid&&host.isConnected&&session()?.id===actor&&session()?.platform_admin===true&&!session()?.support_mode;
 const add=(tag,text,parent=host)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;};
 add('p',L(1));const button=add('button',L(2));button.type='button';button.className='btn btn-ghost';const status=add('p','');status.setAttribute('role','status');const list=add('div','');list.className='kx-platform-review-list';
 const revoke=()=>{invalid=true;window.removeEventListener(accountContextChanged,revoke);host.replaceChildren();if(host.isConnected)add('p',L(10));};
 window.addEventListener(accountContextChanged,revoke,{once:true});
 const load=async()=>{if(!active()||busy)return;busy=true;button.disabled=true;list.replaceChildren();try{
  const result=learningReviewRows(await api.globalReadRpc('app_kombax_help_knowledge_owner_r277',{p_limit:30}));if(!active()){revoke();return;}
  status.textContent=L(11)+': '+result.published+' (≤30)'; // Returned page only, not a global count.
  if(!result.pending.length)add('p',L(3),list);
  for(const row of result.pending){const article=add('article','',list);const info=add('div','',article);add('strong',row.reason==='correction'?L(6):L(5),info);add('small',row.guideIds.join(' · ')+' · '+(Number.isFinite(Date.parse(row.date))?new Date(row.date).toLocaleString(getLocale()):''),info);
   for(const [operation,label] of [['reviewed',L(7)],['dismiss',L(8)]]){const action=add('button',label,article);action.type='button';action.className='btn btn-ghost btn-sm';action.onclick=async()=>{if(busy||!active()||!confirm(L(9))||!active())return;busy=true;action.disabled=true;button.disabled=true;try{const out=await api.globalWriteRpc('app_kombax_help_knowledge_review_r277',{p_operation:operation,p_id:row.id,p_payload:{},p_confirmation:null});if(!active()){revoke();return;}if(out?.ok!==true||out.id!==row.id)throw Error('KX_LEARNING_REVIEW');article.remove();status.textContent=L(7);}catch{if(active()){status.textContent=L(4);action.disabled=false;}}finally{busy=false;if(active())button.disabled=false;}};}
  }
 }catch{if(active())status.textContent=L(4);}finally{busy=false;if(active())button.disabled=false;}};
 button.onclick=load;
}
