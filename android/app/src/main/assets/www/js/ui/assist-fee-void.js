import {financeChatScope} from '../core/assist-finance-chat.js';
import {createAssistFeeVoid} from '../core/assist-fee-void.js';
import {client} from '../core/backend.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {assistFeeVoidCopy} from '../i18n/assist-fee-void-copy.js';
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
export function mountAssistFeeVoid(host,{fields={},getContext,isCurrent,locale,beforeConfirm,onSaved,onCancel}){
 const scope=financeChatScope(getContext(),'club.charge.void'),frozen=captureCommerceContext({anchor:host}),L=k=>assistFeeVoidCopy(k,locale);
 let disposed=false,busy=false,done=false,step='member',chosen=null,fee=null,adapter=null;
 const current=()=>!disposed&&host.isConnected&&isCurrent()&&frozen()&&client.session?.user?.id===scope?.actor&&JSON.stringify(financeChatScope(getContext(),'club.charge.void'))===JSON.stringify(scope);
 const assertCurrent=()=>{if(!current())throw Error('KX_ASSIST_VOID_SCOPE');};
 const panel=el('section');panel.dataset.assistFeeVoid='true';panel.className='card';panel.style.cssText='max-width:100%;min-width:0;overflow-wrap:anywhere';
 const title=el('h3',L('title')),question=el('p',L('member')),body=el('div'),status=el('p');status.setAttribute('role','status');body.style.cssText='display:flex;flex-direction:column;gap:6px;max-width:100%';
 const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.className='btn btn-ghost';b.onclick=fn;return b;};
 const dispose=()=>{if(disposed)return;disposed=true;panel.remove();onCancel?.();};
 const cancel=btn(L('cancel'),()=>{if(!busy&&!adapter?.hasAttempt())dispose();});panel.append(title,question,body,status,cancel);host.append(panel);
 if(!scope){question.textContent=L('blocked');return {dispose,consume:async()=>false};}
 adapter=createAssistFeeVoid(scope,{assertCurrent});
 const run=async fn=>{if(!current()||busy||done)return;busy=true;const original=[...body.querySelectorAll('button,input,textarea')];original.forEach(e=>e.disabled=true);cancel.disabled=true;status.textContent='';try{await fn();}catch{if(current())status.textContent=adapter.hasAttempt()?L('uncertain'):L('blocked');}finally{busy=false;if(current()){if(!adapter.hasAttempt())original.forEach(e=>e.disabled=false);cancel.disabled=adapter.hasAttempt();}}};
 const money=n=>new Intl.NumberFormat(locale,{style:'currency',currency:'EUR'}).format(n/100);
 let filter=null,reason=null;
 const norm=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase();
 const hint=typeof fields.buyerHint==='string'?fields.buyerHint.slice(0,100):'';
 const reasonHint=typeof fields.reason==='string'?fields.reason.slice(0,500):'';
 const duplicate=(rows,label)=>{const counts=new Map();for(const r of rows){const k=norm(label(r));counts.set(k,(counts.get(k)||0)+1);}return r=>(counts.get(norm(label(r)))||0)>1;};
 const feeLabel=r=>[r.concept,money(r.amountMinor),r.period,r.due].join(' · ');

 async function members(){const rows=await adapter.members();assertCurrent();const duplicates=duplicate(rows,r=>r.name),list=el('div');list.style.cssText='display:grid;gap:5px;max-height:230px;overflow:auto';filter=el('input');filter.type='search';filter.value=hint;filter.setAttribute('aria-label',L('member'));const render=()=>{list.replaceChildren();const q=norm(filter.value);const found=rows.filter(r=>!q||norm(r.name).includes(q));for(const m of found.slice(0,100)){if(duplicates(m)){list.append(el('p',m.name+' · '+L('ambiguousMember')));continue;}list.append(btn(m.name,()=>run(async()=>{chosen=m;await fees();})));}if(!found.length)list.append(el('p',L('noMember')));};filter.oninput=render;body.replaceChildren(filter,list);render();}
 async function fees(){const rows=await adapter.eligible(chosen.id);assertCurrent();step='fee';question.textContent=L('fee');body.replaceChildren();if(!rows.length)body.append(el('p',L('empty')));const duplicates=duplicate(rows,feeLabel);for(const r of rows){if(duplicates(r)){body.append(el('p',feeLabel(r)+' · '+L('ambiguousFee')));continue;}body.append(btn(feeLabel(r),()=>run(async()=>{fee=r;await inputReason();})));} }
 async function inputReason(){step='reason';question.textContent=L('reason');reason=el('textarea');reason.maxLength=500;reason.value=reasonHint;reason.setAttribute('aria-label',L('reason'));body.replaceChildren(reason,btn(L('continue'),()=>run(()=>prepare(reason.value))));}
 async function prepare(value){const p=await adapter.prepare(chosen.id,fee.id,value);assertCurrent();step='preview';question.textContent=L('review');body.replaceChildren(el('p',[p.memberName,p.concept,money(p.amountMinor),p.period,p.due,p.reason].join(' · ')));const confirm=btn(L('confirm'),()=>run(async()=>{if(await beforeConfirm()!==true)throw Error();assertCurrent();const r=await adapter.confirm(true);assertCurrent();done=true;question.textContent=L('done');body.replaceChildren();cancel.disabled=false;onSaved(r);}));confirm.className='btn btn-primary';body.append(confirm);}
 void run(members);
 return {dispose,hasAttempt:()=>adapter.hasAttempt(),consume:async value=>{if(!current()||done)return false;if(busy)return true;if(step==='member'&&filter){filter.value=String(value).slice(0,200);filter.dispatchEvent(new Event('input',{bubbles:true}));return true;}if(step==='reason'){await run(()=>prepare(value));return true;}return true;}};
}
