import {backend} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {isManagedWorkspaceActive,workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {releaseReady} from '../core/release-readiness.js';
import {brandFinanceFormat,brandFinanceFilters,brandFinanceProjection,brandFinanceCreatePayload,brandFinanceMinor} from '../core/brand-finance.js';
import {organizationFinanceCharts} from '../ui/organization-finance-charts.js';
import {brandFinanceCopy as L} from '../i18n/brand-finance-copy.js';
import {budgetCopy} from '../i18n/annual-cash-budget-copy.js';
import {getLocale} from '../i18n/index.js';
import {localeTag} from '../i18n/formatters.js';
import {esc,localIsoDate,humanError} from '../core/utils.js';
import {setPrivateViewHtml,openForm,openDetail,confirmDialog,closeModal,toast} from '../ui/components.js';
import {icon} from '../ui/icons.js';
import {financePdf} from '../core/private-finance-pdf.js';
import {mountPrivatePdfViewer} from '../core/private-pdf-viewer.js';
import {openProfileOperations} from './profile-operations.js';

const E=esc,kindLabel=k=>L(k),stateLabel=s=>L(s==='done'?'posted':s);
const amount=(v,c)=>brandFinanceFormat(BigInt(v),c,localeTag(getLocale()));
const fmtDate=v=>v?new Intl.DateTimeFormat(localeTag(getLocale()),{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(new Date(String(v).slice(0,10)+'T12:00:00Z')):'—';
const brandCategories=['sponsorship','marketing','inventory','logistics','services','tax','other'],federationCategories=['affiliation','licenses','events','training','travel','sponsorship','services','tax','other'];
const categories=[...new Set([...brandCategories,...federationCategories])];
const categoryLabel=k=>categories.includes(k)?L(k):k||'—';
const stateOptions=['done','cancelled'],kindOptions=['income','expense','refund'],currencyOptions=['EUR','USD','GBP'];
const select=(key,values,label,display=x=>x,value='')=>`<label>${E(L(label))}<select name="${E(key)}"><option value="">${E(L('all'))}</option>${values.map(v=>`<option value="${E(v)}" ${v===value?'selected':''}>${E(display(v))}</option>`).join('')}</select></label>`;
let generation=0,disposePrevious=()=>{};

export async function renderBrandFinance(profile,{onBack,onSeller,initialFilters={},initialOffset=0}={}){
 const isFed=profile?.tipo==='federacion',flag=isFed?'federationFinanceWorkspace':'brandFinance',title=L(isFed?'federationTitle':'title'),scopeLabel=L(isFed?'fedScope':'scope'),ledgerLabel=L(isFed?'fedLedger':'ledger'),reportLabel=L(isFed?'fedReport':'report'),localCategories=isFed?federationCategories:brandCategories;
 if(!releaseReady(flag))return openProfileOperations(profile,{kind:'finance'});
 disposePrevious();const gen=++generation,id=profile?.id,uid=state.session?.id,key=accountContextKey(state.session);
 if(!uid||!['marca','federacion'].includes(profile?.tipo)||state.session?.support_mode||!isManagedWorkspaceActive(id))return;
 let closed=false,pdfCleanup=null,drawGen=0,filters=brandFinanceFilters(initialFilters),offset=initialOffset,data=null;
 const scope=()=>!closed&&gen===generation&&state.session?.id===uid&&!state.session?.support_mode&&accountContextKey(state.session)===key&&isManagedWorkspaceActive(id)&&releaseReady(flag);
 const header=`<header class="kx-fed-top"><button class="gateway-icon-button" data-bf-back type="button" aria-label="${E(L('back'))}">${icon('chevronLeft',{size:22})}</button><div><span>KOMBAX · ${E(title)}</span><strong>${E(profile.nombre_publico||title)}</strong><small>${E(scopeLabel)}</small></div></header>`;
 setPrivateViewHtml(`<main class="kx-brand-workspace kx-federation-admin kx-brand-finance" data-bf-root="${gen}">${header}<p class="loading-card">${E(L('loading'))}</p></main>`);
 const root=document.querySelector('[data-bf-root="'+gen+'"]'),valid=()=>scope()&&root?.isConnected;
 const cleanup=()=>{closed=true;pdfCleanup?.();pdfCleanup=null;window.removeEventListener(accountContextChanged,changed);window.removeEventListener(workspaceIdentityChanged,changed);};
 const changed=()=>{if(scope())return;if(root?.isConnected){closeModal();root.replaceChildren();}cleanup();};
 disposePrevious=cleanup;window.addEventListener(accountContextChanged,changed);window.addEventListener(workspaceIdentityChanged,changed);
 const bindBack=()=>{root.querySelector('[data-bf-back]').onclick=()=>{if(valid()){cleanup();onBack?.();}};};
 const read=async(request,off=0,limit=25)=>{
  if(!valid())throw Error('KX_CONTEXT_CHANGED');
  const raw=await backend.globalReadRpc('app_kx_org_finance_v1',{p_profile_id:id,p_filters:request,p_offset:off,p_limit:limit});
  if(!valid())throw Error('KX_CONTEXT_CHANGED');return brandFinanceProjection(id,raw,profile.tipo);
 };
 const errorView=()=>{if(!valid())return;data=null;root.innerHTML=header+`<div class="empty-card"><strong>${E(L('blocked'))}</strong><button class="btn btn-ghost" data-bf-refresh>${E(L('refresh'))}</button></div>`;bindBack();root.querySelector('[data-bf-refresh]').onclick=()=>draw();};
 const draw=async()=>{
  if(!valid())return;const own=++drawGen,request={...filters},start=offset;
  root.querySelectorAll('button[data-bf-mutate],button[data-bf-report]').forEach(x=>x.disabled=true);
  try{const response=await read(request,start);if(!valid()||own!==drawGen)return;data=response;render();}catch(e){if(valid()&&own===drawGen)errorView();}
 };
 const metric=(label,value)=>`<article class="kx-brand-metric"><span>${E(label)}</span><strong>${E(value)}</strong></article>`;
 const currencyPanel=t=>{
  const ns=[['income',brandFinanceMinor(t.income_minor)],['expense',brandFinanceMinor(t.expense_minor)],['refund',brandFinanceMinor(t.refund_minor)]],max=ns.reduce((m,[,n])=>n>m?n:m,1n);
  return `<section class="kx-bf-currency"><header><b>${E(t.currency)}</b><small>${E(L('posted'))}: ${E(t.posted_count)} · ${E(L('cancelled'))}: ${E(t.cancelled_count)}</small></header><div class="kx-brand-metrics">${metric(L('income'),amount(t.income_minor,t.currency))}${metric(L('expense'),amount(t.expense_minor,t.currency))}${metric(L('refund'),amount(t.refund_minor,t.currency))}${metric(L('balance'),amount(t.balance_minor,t.currency))}</div><div class="kx-brand-chart">${ns.map(([k,n])=>`<div class="kx-brand-bar"><span>${E(L(k))}</span><div aria-hidden="true"><i style="width:${Number(n*10000n/max)/100}%"></i></div><b>${E(amount(n,t.currency))}</b></div>`).join('')}</div></section>`;
 };
 function render(){
  if(!valid()||!data)return;
  const f=filters,allCategories=[...new Set([...data.categories,...localCategories])],campaigns=data.campaigns;
  root.innerHTML=header+`<section class="hero dark kx-fed-dashboard-hero"><div class="hero-grid"><div><div class="hero-kicker">KOMBAX · ${E(ledgerLabel)}</div><h1>${E(title)}</h1><p>${E(scopeLabel)}</p><div class="hero-actions"><button class="btn btn-ghost" data-bf-refresh>${icon('refresh',{size:16})} ${E(L('refresh'))}</button>${data.can_write?`<button class="btn btn-primary" data-bf-new data-bf-mutate>${icon('plus',{size:15})} ${E(L('register'))}</button>`:`<span class="badge neutral">${E(L('readOnly'))}</span>`}</div></div></div></section>
  <div class="kx-brand-boundary">${icon('shieldCheck',{size:20})}<div><strong>${E(L('source'))}</strong><p>${E(L('separate'))}</p></div></div>
  <section class="kx-club-quick kx-bf-services"><div class="kx-club-quick-grid"><button class="kx-club-quick-link" data-bf-sales type="button">${icon('shoppingBag',{size:19})}<div><strong>${E(L(isFed?'fedPayments':'sale'))}</strong><small>${E(L(isFed?'fedPaymentsHelp':'saleHelp'))}</small></div>${icon('chevronRight',{size:17})}</button><button class="kx-club-quick-link" data-bf-docs type="button">${icon('folder',{size:19})}<div><strong>${E(L('docs'))}</strong><small>${E(L('docsHelp'))}</small></div>${icon('chevronRight',{size:17})}</button></div></section>
  ${isFed&&releaseReady('annualCashBudget')?`<section class="kx-club-quick kx-bf-services"><div class="kx-club-quick-grid"><button type="button" class="kx-club-quick-link" data-bf-budget>${icon('chart',{size:19})}<div><strong>${E(budgetCopy('title'))}</strong><small>${E(budgetCopy('comparison'))}</small></div>${icon('chevronRight',{size:17})}</button></div></section>`:''}
  <section class="kx-bf-filter"><header><h2>${E(L('filters'))}</h2></header><form data-bf-filters><label>${E(L('from'))}<input type="date" name="date_from" value="${E(f.date_from||'')}"></label><label>${E(L('to'))}<input type="date" name="date_to" value="${E(f.date_to||'')}"></label>${select('currency',currencyOptions,'currency',x=>x,f.currency)}${select('kind',kindOptions,'kind',kindLabel,f.kind)}${select('state',stateOptions,'records',stateLabel,f.state)}${select('category',allCategories,'category',categoryLabel,f.category)}${isFed?'':select('campaign_id',campaigns.map(x=>String(x.id)),'campaign',x=>campaigns.find(c=>String(c.id)===x)?.title||'—',f.campaign_id)}<label>${E(L('concept'))}<input type="search" name="query" maxlength="120" value="${E(f.query||'')}"></label><div class="row-actions"><button class="btn btn-primary" type="submit">${E(L('apply'))}</button><button class="btn btn-ghost" data-bf-reset type="button">${E(L('clear'))}</button></div><p data-bf-error role="alert"></p></form></section>
  <section class="kx-bf-totals">${data.totals.length?data.totals.map(t=>currencyPanel(t)+organizationFinanceCharts(data,t.currency,{format:amount,locale:localeTag(getLocale()),categoryLabel})).join(''):`<div class="empty-card"><strong>${E(L('noActivity'))}</strong></div>`}</section>
  <section class="kx-bf-records"><header><h2>${E(L('records'))} · ${E(data.total)}</h2><div class="row-actions"><button class="btn btn-ghost" data-bf-report="summary">${E(L('summary'))}</button><button class="btn btn-primary" data-bf-report="detailed">${E(L('detail'))}</button></div></header>
   ${data.rows.length?data.rows.map(r=>`<article class="kx-bf-row"><div><small>${E(fmtDate(r.occurred_on))} · ${E(stateLabel(r.state))}</small><strong>${E(r.title)}</strong><small>${E([kindLabel(r.kind),categoryLabel(r.category),r.campaign_title].filter(Boolean).join(' · '))}</small></div><b>${E(amount(r.amount_minor,r.currency))}</b>${r.state==='done'?`<button class="btn btn-ghost btn-sm" data-bf-cancel="${E(r.id)}" data-bf-mutate>${E(L('cancel'))}</button>`:''}</article>`).join(''):`<div class="empty-card compact">${E(L('noRows'))}</div>`}
   <div class="row-actions">${offset>0?`<button class="btn btn-ghost" data-bf-prev>${E(L('previous'))}</button>`:''}<small>${E(L('page'))} ${Math.floor(offset/25)+1}</small>${offset+data.rows.length<data.total?`<button class="btn btn-ghost" data-bf-next>${E(L('next'))}</button>`:''}</div></section>`;
  bindBack();root.querySelector('[data-bf-refresh]').onclick=()=>draw();root.querySelector('[data-bf-sales]').onclick=()=>{if(valid())onSeller?.();};
  root.querySelector('[data-bf-docs]').onclick=()=>{if(valid())openProfileOperations(profile,{kind:'finance'});};
  root.querySelector('[data-bf-budget]')?.addEventListener('click',async()=>{if(!valid())return;try{const m=await import('./annual-cash-budget.js');if(valid())await m.openAnnualCashBudget({scope:'federation',subject:id,brand:{name:profile.nombre_publico||title,logo:profile.logo_url}});}catch{if(valid())toast(budgetCopy('unavailable'),'error');}});
  root.querySelector('[data-bf-filters]').onsubmit=e=>{e.preventDefault();try{filters=brandFinanceFilters(Object.fromEntries(new FormData(e.target)));offset=0;void draw();}catch{root.querySelector('[data-bf-error]').textContent=L('blocked');}};
  const monthClick=b=>{if(!valid())return;const month=b.dataset.orgFinMonth,cur=b.dataset.orgFinMonthCurrency||b.dataset.orgFinCurrency;const start=month+'-01',d=new Date(start+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(0);const end=d.toISOString().slice(0,10);filters={...filters,date_from:filters.date_from&&filters.date_from>start?filters.date_from:start,date_to:filters.date_to&&filters.date_to<end?filters.date_to:end,currency:cur};offset=0;void draw();};
  root.querySelectorAll('[data-org-fin-month]').forEach(b=>{b.addEventListener('click',()=>monthClick(b));if(b.tagName.toLowerCase()!=='button')b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();monthClick(b);}});});
  root.querySelectorAll('[data-org-fin-category]').forEach(b=>b.onclick=()=>{if(!valid())return;filters={...filters,category:b.dataset.orgFinCategory,kind:b.dataset.orgFinKind,currency:b.dataset.orgFinCurrency};offset=0;void draw();});
  root.querySelector('[data-bf-reset]').onclick=()=>{filters={};offset=0;void draw();};root.querySelector('[data-bf-prev]')?.addEventListener('click',()=>{offset=Math.max(0,offset-25);void draw();});root.querySelector('[data-bf-next]')?.addEventListener('click',()=>{offset+=25;void draw();});
  root.querySelector('[data-bf-new]')?.addEventListener('click',()=>newMovement(data.campaigns));
  root.querySelectorAll('[data-bf-cancel]').forEach(b=>b.onclick=()=>cancelMovement(b.dataset.bfCancel));
  root.querySelectorAll('[data-bf-report]').forEach(b=>b.onclick=()=>report(b));
 }
 function newMovement(campaigns){
  if(!valid()||!data?.can_write)return;
  openForm({title:L('register'),subtitle:L('confirm'),fields:[
   {name:'kind',label:L('kind'),type:'select',required:true,value:'income',options:kindOptions.map(value=>({value,label:kindLabel(value)}))},
   {name:'amount',label:L('amount'),type:'number',required:true,min:.01,step:.01},
   {name:'currency',label:L('currency'),type:'select',required:true,value:'EUR',options:currencyOptions.map(value=>({value,label:value}))},
   {name:'title',label:L('concept'),required:true,maxLength:180},
   {name:'category',label:L('category'),type:'select',value:'other',options:localCategories.map(value=>({value,label:L(value)}))},
   ...(isFed?[]:[{name:'campaign_id',label:L('campaign'),type:'select',help:L('campaignHelp'),options:[{value:'',label:'—'},...campaigns.map(c=>({value:c.id,label:c.title}))]}]),
   {name:'occurred_on',label:L('date'),type:'date',required:true,value:localIsoDate()},
   {name:'notes',label:L('notes'),type:'textarea',rows:3,maxLength:2000,full:true}
  ],submitText:L('register'),onSubmit:async input=>{
   const live=await read({},0,1);if(!valid()||!live.can_write)throw Error(L('blocked'));
   const payload=brandFinanceCreatePayload(id,input,live.campaigns);
   await repos.kombaxProfiles.operationsMutate('operation.create',payload);if(!valid())return;
   offset=0;toast(L('posted'));setTimeout(()=>{if(valid())draw();},200);
  }});
 }
 function cancelMovement(rowId){
  if(!valid()||!data?.rows.some(r=>r.id===rowId&&r.state==='done'))return;
  confirmDialog(L('cancel'),L('cancelNotice'),async()=>{
   await read(filters,offset);if(!valid())throw Error(L('blocked'));
   await repos.kombaxProfiles.operationsMutate('operation.state',{profile_id:id,id:rowId,state:'cancelled'});if(valid())setTimeout(()=>{if(valid())draw();},200);
  },{confirmText:L('cancel'),danger:true});
 }
 async function report(button){
  if(!valid()||!data)return;const request={...filters},prior=data,detail=button.dataset.bfReport==='detailed';button.disabled=true;
  try{
   const fresh=await read(request,0,detail?200:1);
   if(!valid()||JSON.stringify(request)!==JSON.stringify(filters))return;
   if(fresh.total!==prior.total||JSON.stringify(fresh.totals)!==JSON.stringify(prior.totals)||JSON.stringify(fresh.monthly)!==JSON.stringify(prior.monthly)||JSON.stringify(fresh.breakdown)!==JSON.stringify(prior.breakdown)){toast(L('changed'));return draw();}
   if(detail&&fresh.total>fresh.rows.length){toast(L('tooMany'),'error');return;}
   const sum=fresh.totals.flatMap(t=>[['income','income_minor'],['expense','expense_minor'],['refund','refund_minor'],['balance','balance_minor']].map(([label,k])=>[L(label)+' · '+t.currency,amount(t[k],t.currency)]));
   const one=fresh.totals.length===1?fresh.totals[0]:null;
   const blob=await financePdf({title:reportLabel,subtitle:L(detail?'detail':'summary'),notice:L('noFiscal')+' · '+L('separate'),provenance:L('source')+' · '+new Date().toISOString(),brand:{name:fresh.name},cover:detail,summary:sum.length?sum:[[L('noActivity'),'—']],bars:one?fresh.monthly.filter(r=>r.currency===one.currency).flatMap(r=>[['income','income_minor'],['expense','expense_minor'],['refund','refund_minor']].map(([k,v])=>[r.month+' · '+L(k),Number(BigInt(r[v]))/100,amount(r[v],r.currency)])):[],sections:[{title:L('filters'),fields:[[L('from'),request.date_from||L('all')],[L('to'),request.date_to||L('all')],[L('currency'),request.currency||L('all')],[L('kind'),request.kind?kindLabel(request.kind):L('all')],[L('category'),request.category?categoryLabel(request.category):L('all')],...(isFed?[]:[[L('campaign'),request.campaign_id?fresh.campaigns.find(c=>String(c.id)===request.campaign_id)?.title||'—':L('all')]]),[L('records'),String(fresh.total)]]},...fresh.totals.map(t=>({title:L('monthly')+' · '+t.currency,fields:fresh.monthly.filter(r=>r.currency===t.currency).map(r=>[r.month,[L('income')+' '+amount(r.income_minor,r.currency),L('expense')+' '+amount(r.expense_minor,r.currency),L('refund')+' '+amount(r.refund_minor,r.currency),L('netPeriod')+' '+amount(r.net_minor,r.currency)].join(' · ')])})),...fresh.totals.flatMap(t=>['income','expense'].map(k=>({title:L(k==='income'?'incomeBreakdown':'expenseBreakdown')+' · '+t.currency,fields:fresh.breakdown.filter(r=>r.currency===t.currency&&r.kind===k).map(r=>[r.other_group?L('remainingCategories'):categoryLabel(r.category),amount(r.amount_minor,r.currency)])})))],...(detail?{tableHeaders:[L('date'),L('concept'),L('kind'),L('category'),L('amount'),L('records')],tableKeys:[2,4,2,2,2,2],rows:fresh.rows.map(r=>[fmtDate(r.occurred_on),r.title,kindLabel(r.kind),categoryLabel(r.category),amount(r.amount_minor,r.currency),stateLabel(r.state)])}:{})});
   if(!valid()||JSON.stringify(request)!==JSON.stringify(filters))return;
   const m=openDetail({title:reportLabel,subtitle:fresh.name,width:'940px',body:'<div data-bf-pdf></div>'});pdfCleanup=mountPrivatePdfViewer(m.wrap.querySelector('[data-bf-pdf]'),blob,{filename:'KOMBAX-Marca-Tesoreria.pdf',valid:()=>valid()});m.wrap.addEventListener('kx:modal-before-close',()=>{pdfCleanup?.();pdfCleanup=null;},{once:true});
  }catch(e){if(valid())toast(humanError(e)||L('blocked'),'error');}finally{button.disabled=false;}
 }
 await draw();
}
