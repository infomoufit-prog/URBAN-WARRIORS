// An explicit local question sequence inside the chat. The model never chooses IDs.
import {state} from '../core/state.js';
import {client} from '../core/backend.js';
import {accountContextChanged} from '../core/account-context.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {releaseReady} from '../core/release-readiness.js';
import {usageWorkspaceContext,workspaceIdentityChanged} from './personal-navigation.js';
import {financeChatScope,createFinanceChatAdapter,moneyMinor,madridToday,chargeCategories} from '../core/assist-finance-chat.js';
import {assistFinanceChatCopy as copy} from '../i18n/assist-finance-chat-copy.js';
import {getLocale} from '../i18n/index.js';
const events=[accountContextChanged,workspaceIdentityChanged,'kombax-identity-changed','uw-kombax-private-context-changed','hashchange','popstate','pagehide'];
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const norm=s=>String(s||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const isDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const safeInitial=(fields,key)=>typeof fields?.[key]==='string'||typeof fields?.[key]==='number'?String(fields[key]).slice(0,200):'';
export function mountAssistFinanceForm(host,{workflowId,fields={},getContext=()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:'club:'+state.session?.club_id}),isCurrent=()=>true,locale=getLocale(),onSaved=()=>{},onCancel=()=>{}}={}){
 const L=k=>copy(k,locale),scope=financeChatScope(getContext(),workflowId),frozen=captureCommerceContext({anchor:host}),oneoff=workflowId==='club.charge.oneoff',recurring=workflowId==='club.charge.recurring';
 let closed=false,busy=false,finish=false,step='amount',observer=null,guardTimer=null,adapter=null,review=null,memberRows=[],methodRows=null;
 const current=()=>!closed&&host?.isConnected&&frozen()&&isCurrent()&&client.session?.user?.id===scope?.actor&&JSON.stringify(financeChatScope(getContext(),workflowId))===JSON.stringify(scope)&&getLocale()===locale;
 const assertCurrent=()=>{if(!current())throw Error('KX_ASSIST_FINANCE_CONTEXT');};
 const panel=make('section',null,'card kx-assist-finance-chat');panel.dataset.assistFinanceChat=workflowId;panel.style.cssText='max-width:100%;min-width:0;overflow-wrap:anywhere';
 const title=make('h3',L(recurring?'recurring':oneoff?'oneoff':'member')),notice=make('p',L(recurring?'pausedNotice':'pendingNotice')),question=make('strong'),status=make('p');status.setAttribute('role','status');
 const controls=make('div');controls.style.cssText='display:flex;flex-direction:column;gap:8px;max-width:100%';
 const footer=make('div',null,'row-actions'),cancel=make('button',L('cancel'),'btn btn-ghost'),reset=make('button',L('restart'),'btn btn-ghost');cancel.type=reset.type='button';footer.append(reset,cancel);panel.append(title,notice,question,controls,status,footer);host?.append(panel);
 const draft={amount:safeInitial(fields,'amount'),concept:safeInitial(fields,'concept'),buyerHint:safeInitial(fields,'buyerHint')||safeInitial(fields,'recipient'),available:safeInitial(fields,'available'),due:safeInitial(fields,'due'),period:safeInitial(fields,'period'),start:safeInitial(fields,'start')};
 // The caller's suggested member/club/bank IDs and provider status are deliberately discarded.
 const steps=()=>['amount','concept','buyerType',...(draft.buyerType==='external'?['buyer']:['member']),...(oneoff?['method',...(draft.method==='bank_transfer'?['bank']:[]),'available','due','receiptMode']:recurring?['category','start','periodicity','generationDay','dueDay']:['category','period','due']),'preview'];
 const next=()=>{const list=steps();step=list[list.indexOf(step)+1]||'preview';return draw();};
 const button=(label,fn,primary=false)=>{const b=make('button',label,'btn '+(primary?'btn-primary':'btn-ghost'));b.type='button';b.onclick=fn;return b;};
 const disableAll=value=>{controls.querySelectorAll('button,input,select').forEach(b=>b.disabled=value);};
 const dispose=(explicit=false)=>{if(closed)return;closed=true;adapter?.dispose();observer?.disconnect();clearInterval(guardTimer);events.forEach(e=>window.removeEventListener(e,dispose));panel.remove();for(const k of Object.keys(draft))delete draft[k];review=null;memberRows=[];methodRows=null;if(!finish)onCancel(explicit===true);};
 const back=make('button',L('back'),'btn btn-ghost');back.type='button';footer.prepend(back);
 back.onclick=()=>{if(!current()||busy||adapter?.hasAttempt())return;const list=steps().filter(x=>oneoff||x!=='buyerType'),i=list.indexOf(step);if(i>0){step=list[i-1];review=null;draw().catch(()=>{if(current())status.textContent=L('invalid');});}};
 const requestCancel=()=>{if(adapter?.hasAttempt()&&!finish){status.textContent=L('uncertain');return false;}dispose(true);return true;};cancel.onclick=requestCancel;reset.onclick=()=>{if(!current()||busy||adapter?.hasAttempt()){if(current())status.textContent=L('uncertain');return;}review=null;step='amount';draw().catch(()=>{if(current())status.textContent=L('invalid');});};
 if(!scope){question.textContent=L('denied');notice.textContent=recurring?L('recurringBlocked'):L('denied');queueMicrotask(onCancel);return {dispose,consume:async()=>false};}
 adapter=createFinanceChatAdapter(scope,{assertCurrent});
 const run=async fn=>{if(!current()||busy||finish)return false;busy=true;disableAll(true);status.textContent=L('working');try{await fn();return true;}catch(error){if(current())status.textContent=error?.message==='KX_ASSIST_FINANCE_CHANGED'?L('changed'):adapter.hasAttempt()?L('uncertain'):L('invalid');return false;}finally{busy=false;if(current()){disableAll(false);back.disabled=step==='amount'||adapter.hasAttempt();reset.disabled=adapter.hasAttempt();}}};
 const choices=(items,select)=>{for(const [v,label] of items)controls.append(button(label,()=>run(async()=>{select(v);status.textContent='';await next();})));};
 function field(key,type='text',defaultValue=''){
  const input=make('input');input.type=type;input.setAttribute('aria-label',L(key));input.value=draft[key]||defaultValue;input.style.cssText='max-width:100%;min-width:0';if(type==='number'){input.min='1';input.max='28';input.step='1';}controls.append(input,button(L('continue'),()=>consume(input.value),true));input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void consume(input.value);}});
 }
 const displayAmount=n=>new Intl.NumberFormat(locale,{style:'currency',currency:'EUR'}).format(n/100);
 const summary=review=>{const dl=make('dl');const pairs=[['buyer',review.buyer],['concept',review.concept],['amount',displayAmount(review.amount)],...(oneoff?[['method',L(review.method)],['bank',review.bankLabel],['available',review.available],['due',review.due],['receiptMode',L(review.receiptMode)]]:recurring?[['category',L(review.category)],['start',review.start],['periodicity',L(review.periodicity)],['generationDay',String(review.generationDay)],['dueDay',String(review.dueDay)]]:[['category',L(review.category)],['period',review.period],['due',review.due]])];for(const [k,v] of pairs.filter(([,v])=>v)){dl.append(make('dt',L(k)),make('dd',v));}return dl;};
 async function draw(){
  assertCurrent();controls.replaceChildren();question.textContent=L(step);status.textContent='';back.disabled=step==='amount'||Boolean(adapter?.hasAttempt());
  if(step==='buyerType'&&!oneoff){draft.buyerType='member';return next();}
  if(step==='amount')return field('amount','text');
  if(step==='concept')return field('concept');
  if(step==='buyerType')return choices([['member',L('member')],['external',L('external')]],v=>{draft.buyerType=v;});
  if(step==='buyer')return field('buyer','text',draft.buyerHint||'');
  if(step==='member'){
   memberRows=await adapter.readMembers();assertCurrent();const filter=make('input');filter.type='search';filter.value=draft.buyerHint||'';filter.setAttribute('aria-label',L('search'));const list=make('div');list.style.cssText='display:grid;gap:6px;max-height:250px;overflow:auto';controls.append(filter,list);
   const counts=new Map();for(const row of memberRows){const key=norm(row.name);counts.set(key,(counts.get(key)||0)+1);}const render=()=>{list.replaceChildren();const q=norm(filter.value);const rows=memberRows.filter(x=>!q||norm(x.name).includes(q));for(const row of rows.slice(0,100)){if(counts.get(norm(row.name))>1){list.append(make('p',row.name+' · '+L('ambiguousMember')));continue;}list.append(button(row.name,()=>run(async()=>{draft.memberId=row.id;draft.buyer=row.name;await next();})));}if(!rows.length)list.append(make('p',L('noMember')));if(memberRows.length===500||rows.length>100)list.append(make('small',L('moreMembers')));};
   filter.oninput=render;render();return;
  }
  if(step==='method'){methodRows=await adapter.methods();assertCurrent();return choices(methodRows.methods.map(v=>[v,L(v)]),v=>{draft.method=v;});}
  if(step==='bank')return choices((methodRows?.banks||[]).map(b=>[b.id,b.label]),v=>{draft.bankId=v;});
  if(step==='receiptMode')return choices([['auto',L('auto')],['manual',L('manual')],...(releaseReady('financeDocumentFlex')?[['none',L('none')]]:[])],v=>{draft.receiptMode=v;});
  if(step==='category')return choices(chargeCategories.map(v=>[v,L(v)]),v=>{draft.category=v;});
  if(step==='periodicity')return choices(['mensual','trimestral','semestral','anual'].map(v=>[v,L(v)]),v=>{draft.periodicity=v;});
  if(['available','period','due','start'].includes(step))return field(step,'date',step==='period'?madridToday().slice(0,8)+'01':madridToday());
  if(['generationDay','dueDay'].includes(step))return field(step,'number',step==='generationDay'?'1':'10');
  if(step==='preview'){
   review=await adapter.prepare(draft);assertCurrent();controls.append(summary(review));const warning=make('p',L(recurring?'pausedNotice':'confirmNotice'));controls.append(warning);
   const confirm=button(L(recurring?'confirmPaused':'confirm'),()=>run(async()=>{
    const result=await adapter.confirm();assertCurrent();finish=true;controls.replaceChildren();question.textContent=L(result.kind==='recurring'?'savedPaused':'saved');status.textContent='';
    controls.append(make('p',displayAmount(result.amountMinor)+' · '+L(result.state==='paused'?'paused':result.state==='scheduled'?'scheduled':'pending')));if(result.reference)controls.append(make('p',result.reference));
    // Guest capability remains in this private view only; never forwarded to chat history or the model.
    if(result.guestLink){const link=make('input');link.readOnly=true;link.value=result.guestLink;link.setAttribute('aria-label',L('guestLink'));controls.append(make('small',L('guestNotice')),link);}
    footer.replaceChildren(button(L('close'),dispose));const safe={id:result.id,kind:result.kind,amountMinor:result.amountMinor,state:result.state,verified:true,ok:true};onSaved(safe);
   }),true);controls.append(confirm,button(L('restart'),()=>{if(adapter.hasAttempt()){status.textContent=L('uncertain');return;}review=null;step='amount';draw().catch(()=>{if(current())status.textContent=L('invalid');});}));return;
  }
 }
 async function consume(value){
  if(!current()||finish||busy)return false;
  const val=String(value??'').trim();if(/^(?:volver|atras|back|retour|zuruck|indietro|voltar|bumalik|ย้อนกลับ)$/.test(norm(val))){back.click();return true;}if(!val||val.length>500)return true;
  if(step==='preview'||['buyerType','method','bank','receiptMode','category','periodicity'].includes(step)){status.textContent=L('choose');return true;}
  if(step==='member'){const input=controls.querySelector('input');if(input){input.value=val.slice(0,200);input.dispatchEvent(new Event('input',{bubbles:true}));}status.textContent=L('chooseMember');return true;}
  await run(async()=>{
   if(step==='amount'){moneyMinor(val);draft.amount=val;}
   else if(step==='concept'||step==='buyer'){if(val.length>(step==='buyer'?150:200)||/[\u0000-\u001f\u007f]/.test(val))throw Error();draft[step]=val;}
   else if(['available','period','due','start'].includes(step)){if(!isDate(val))throw Error();draft[step]=val;}
   else if(['generationDay','dueDay'].includes(step)){if(!/^\d{1,2}$/.test(val)||+val<1||+val>28)throw Error();draft[step]=val;}
   await next();
  });return true;
 }
 // Starting this component does not query or write. Explicit next actions perform native reads.
 draw().catch(()=>{if(current())status.textContent=L('invalid');});
 if(typeof window!=='undefined'){events.forEach(e=>window.addEventListener(e,dispose));observer=new MutationObserver(()=>{if(!current())dispose();});observer.observe(document.body,{childList:true,subtree:true});guardTimer=setInterval(()=>{if(!current())dispose();},1000);}
 return {dispose,consume,requestCancel};
}
