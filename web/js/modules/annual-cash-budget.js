import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {isManagedWorkspaceActive,workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {releaseReady} from '../core/release-readiness.js';
import {budgetScope,budgetProjection,budgetMinorInput,budgetMajorInput,budgetVisualRows,budgetBarPercent} from '../core/annual-cash-budget-model.js';
import {brandFinanceFormat} from '../core/brand-finance.js';
import {budgetCopy as L} from '../i18n/annual-cash-budget-copy.js';
import {financeExpenseCopy as pdfLabels} from '../i18n/finance-expenses-copy.js';
import {getLocale} from '../i18n/index.js';
import {localeTag} from '../i18n/formatters.js';
import {esc} from '../core/utils.js';
import {openDetail,closeModal} from '../ui/components.js';
import {icon} from '../ui/icons.js';
import {financePdf} from '../core/private-finance-pdf.js';
import {mountPrivatePdfViewer} from '../core/private-pdf-viewer.js';

const E=esc,uc=['EUR','USD','GBP'];
const money=(n,c)=>n===null?'—':brandFinanceFormat(n,c,localeTag(getLocale()));
const abs=n=>n<0n?-n:n;
const positiveTone=r=>r.favorable===null||r.deviation===0n?'neutral':r.favorable?'good':'bad';
const basis=d=>L(d.scope==='club'?'clubBasis':'fedBasis');
const tableRows=d=>budgetVisualRows(d).map(r=>[L(r.key),money(r.planned,d.currency),money(r.actual,d.currency),money(r.deviation,d.currency)]);
export function annualBudgetPdfInput(d,brand,when=new Date()){
 const data=budgetVisualRows(d),fmt=n=>money(n,d.currency);
 return {title:L('title')+' · '+d.year,subtitle:brand.name+' · '+d.currency,brand,notice:L('privateReport')+' · '+basis(d),provenance:L('asOf')+' '+when.toISOString()+' · '+L('revision')+' '+d.revision,
  summary:[[L('income'),fmt(d.actual.income)],[L('outflow'),fmt(d.actual.outflow)],[L('balance'),fmt(d.actual.balance)],[L('variance'),fmt(d.plan?.deviationBalance??null)]],
  bars:data.filter(r=>r.key!=='balance').flatMap(r=>[...(r.planned===null?[]:[[L(r.key)+' · '+L('planned'),Number(r.planned)/100,fmt(r.planned)]]),[L(r.key)+' · '+L('actual'),Number(r.actual)/100,fmt(r.actual)]]),
  tableHeaders:[L('comparison'),L('planned'),L('actual'),L('variance')],tableKeys:[1.4,1,1,1],rows:tableRows(d),sections:[{title:L('actual'),fields:[[L('expense'),fmt(d.actual.expense)],[L('refund'),fmt(d.actual.refund)]]}]};
}
export function annualBudgetMarkup(d){
 const rows=budgetVisualRows(d),max=rows.reduce((m,r)=>[r.planned,r.actual].filter(n=>n!==null).reduce((a,n)=>abs(n)>a?abs(n):a,m),1n),fmt=n=>money(n,d.currency);
 const chart=rows.map(r=>`<article class="kx-ab-comparison"><header><strong>${E(L(r.key))}</strong><span class="kx-ab-variance ${positiveTone(r)}">${E(r.deviation===null?'—':(r.deviation===0n?L('aligned'):r.favorable?L('favorable'):L('unfavorable'))+' · '+fmt(r.deviation))}</span></header>
   <div class="kx-ab-barline"><span>${E(L('planned'))}</span><div class="kx-ab-rail" aria-hidden="true"><i class="plan ${r.planned!==null&&r.planned<0n?'negative':''}" style="--kx-ab-width:${budgetBarPercent(r.planned,max)}%"></i></div><b>${E(fmt(r.planned))}</b></div>
   <div class="kx-ab-barline"><span>${E(L('actual'))}</span><div class="kx-ab-rail" aria-hidden="true"><i class="real ${r.actual<0n?'negative':''}" style="--kx-ab-width:${budgetBarPercent(r.actual,max)}%"></i></div><b>${E(fmt(r.actual))}</b></div></article>`).join('');
 return `<section class="kx-ab-hero"><div><span class="kx-ab-kicker">KOMBAX · ${E(d.year)} · ${E(d.currency)}</span><h3>${E(L('balance'))}</h3><strong>${E(fmt(d.actual.balance))}</strong><small>${E(L('actual'))}</small></div><div class="kx-ab-plan">${icon('chart',{size:24})}<span>${E(L('planned'))}</span><b>${E(fmt(d.plan?.balance??null))}</b><small>${E(L('variance'))}: ${E(fmt(d.plan?.deviationBalance??null))}</small></div></section>
  <div class="kx-ab-source">${icon('shieldCheck',{size:21})}<p>${E(basis(d))}</p></div>
  ${d.plan===null?`<div class="kx-ab-empty"><b>${E(L('noPlan'))}</b><p>${E(L('noPlanHint'))}</p></div>`:''}
  <section class="kx-ab-charts"><h3>${E(L('comparison'))}</h3>${chart}</section>
  <div class="kx-ab-metrics"><article><small>${E(L('income'))}</small><strong>${E(fmt(d.actual.income))}</strong></article><article><small>${E(L('expense'))}</small><strong>${E(fmt(d.actual.expense))}</strong></article><article><small>${E(L('refund'))}</small><strong>${E(fmt(d.actual.refund))}</strong></article></div>
  <div class="kx-ab-foot"><small>${E(L('revision'))}: ${E(d.revision)}</small><div class="row-actions">${d.canWrite?`<button type="button" class="btn btn-primary" data-ab-edit>${icon('edit',{size:17})} ${E(L('edit'))}</button>`:`<span class="badge neutral">${E(L('readOnly'))}</span>`}<button type="button" class="btn btn-ghost" data-ab-pdf>${icon('fileText',{size:17})} ${E(L('pdf'))}</button></div></div>`;
}

export async function openAnnualCashBudget({scope,subject,brand,year=new Date().getFullYear(),currency='EUR',onProjectBudget}={}){
 const request=budgetScope({scope,subject,year,currency}),session=state.session,context=accountContextKey(session);
 if(!session?.id||session.support_mode||!releaseReady('annualCashBudget')||!brand?.name)return;
 let active=true,loadSeq=0,model=null,preview=null;
 const valid=()=>active&&state.session?.id===session.id&&!state.session?.support_mode&&accountContextKey(state.session)===context&&releaseReady('annualCashBudget')&&(scope==='club'?state.session?.scope==='club'&&String(state.session?.club_id)===subject:isManagedWorkspaceActive(subject));
 if(!valid())return;
 const yearInput=`<label>${E(L('year'))}<input type="number" name="year" required min="2000" max="2200" value="${E(request.year)}"></label>`;
 const currencyInput=scope==='federation'?`<label>${E(L('currency'))}<select name="currency">${uc.map(c=>`<option value="${c}" ${c===currency?'selected':''}>${c}</option>`).join('')}</select></label>`:`<span class="badge neutral">EUR</span>`;
 const modal=openDetail({title:L('title'),subtitle:brand.name,width:'900px',className:'kx-ab-modal',closeMode:'back',body:`<section class="kx-ab"><form class="kx-ab-filter" data-ab-filter>${yearInput}${currencyInput}<button type="submit" class="btn btn-ghost">${icon('refresh',{size:17})} ${E(L('view'))}</button></form><p data-ab-feedback role="status" aria-live="polite"></p><div role="status" data-ab-output aria-live="polite">${E(L('loading'))}</div>${onProjectBudget?`<button class="btn btn-ghost" type="button" data-ab-project>${icon('folder',{size:17})} ${E(onProjectBudget.label)}</button>`:''}</section>`});
 const wrap=modal.wrap,out=wrap.querySelector('[data-ab-output]'),feedback=wrap.querySelector('[data-ab-feedback]');
 const changed=()=>{if(!valid())closeModal();};
 const cleanup=()=>{active=false;preview?.();window.removeEventListener(accountContextChanged,changed);window.removeEventListener(workspaceIdentityChanged,changed);};
 wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});window.addEventListener(accountContextChanged,changed);window.addEventListener(workspaceIdentityChanged,changed);
 const read=async q=>budgetProjection(q,await backend.globalReadRpc('app_kx_annual_cash_budget_v1',{p_scope:q.scope,p_subject:q.subject,p_year:q.year,p_currency:q.currency}));
 let current=request;
 const error=(message=L('unavailable'))=>{if(valid())out.innerHTML=`<div role="alert" class="kx-ab-empty">${E(message)}</div>`;};
 const draw=async(q=current)=>{
  if(!valid())return;const seq=++loadSeq;current=q;model=null;out.textContent=L('loading');
  try{const response=await read(q);if(!valid()||seq!==loadSeq)return;model=response;out.innerHTML=annualBudgetMarkup(response);bind();}
  catch{if(valid()&&seq===loadSeq)error();}
 };
 const bind=()=>{
  out.querySelector('[data-ab-edit]')?.addEventListener('click',()=>edit());
  out.querySelector('[data-ab-pdf]')?.addEventListener('click',()=>void pdf());
 };
 const edit=()=>{
  if(!valid()||!model?.canWrite)return;const snap=model;
  const {wrap:ed}=openDetail({title:L('edit'),subtitle:brand.name+' · '+snap.year+' · '+snap.currency,body:`<form class="form-grid kx-ab-form" data-ab-edit-form><p class="full">${E(L('confirm'))}</p><label>${E(L('income'))}<input name="income" inputmode="decimal" maxlength="14" required value="${snap.plan?E(budgetMajorInput(snap.plan.income.toString())):''}"></label><label>${E(L('outflow'))}<input name="outflow" inputmode="decimal" maxlength="14" required value="${snap.plan?E(budgetMajorInput(snap.plan.outflow.toString())):''}"></label><div class="full" role="alert" data-ab-edit-error></div><button type="submit" class="btn btn-primary full">${E(L('save'))}</button></form>`,closeMode:'back',className:'kx-ab-child-modal'});
  const form=ed.querySelector('form'),submit=form.querySelector('button'),err=form.querySelector('[data-ab-edit-error]');
  form.addEventListener('submit',async ev=>{
   ev.preventDefault();if(!valid()||!form.reportValidity()||submit.disabled)return;err.textContent='';
   const inp=new FormData(form);let income,outflow;try{income=budgetMinorInput(inp.get('income'));outflow=budgetMinorInput(inp.get('outflow'));}catch{err.textContent=L('invalid');return;}
   submit.disabled=true;
   try{
    // Do not change server state if account/role or revision changed since preview.
    const live=await read(snap);if(!valid())return;
    if(!live.canWrite||live.revision!==snap.revision)throw Error('FINANCE_BUDGET_STALE');
    const revision=await backend.globalWriteRpc('app_kx_annual_cash_budget_save_v1',{p_scope:snap.scope,p_subject:snap.subject,p_year:snap.year,p_currency:snap.currency,p_income_minor:income,p_outflow_minor:outflow,p_expected_revision:snap.revision});
    if(!valid())return;
    if(revision!==snap.revision+1)throw Error('FINANCE_BUDGET_STALE');
    ed.querySelector('#modal-close')?.click();feedback.textContent=L('saved');await draw(current);
   }catch(e){if(valid()){submit.disabled=false;err.textContent=String(e?.message||'').includes('STALE')?L('stale'):L('unavailable');}}
  });
 };
 const pdf=async()=>{
  if(!valid()||!model)return;const snap=model;const button=out.querySelector('[data-ab-pdf]');if(!button||button.disabled)return;button.disabled=true;
  try{
   const fresh=await read(snap);if(!valid()||model!==snap)return;const blob=await financePdf(annualBudgetPdfInput(fresh,brand));if(!valid()||model!==snap)return;
   const {wrap:pw}=openDetail({title:L('pdf'),body:'<div data-ab-pdf-viewer></div>',closeMode:'back',className:'kx-ab-child-modal'});preview=mountPrivatePdfViewer(pw.querySelector('[data-ab-pdf-viewer]'),blob,{filename:'kombax-presupuesto-'+snap.year+'-'+snap.currency,valid,L:pdfLabels});
   pw.addEventListener('kx:modal-before-close',()=>{preview?.();preview=null;},{once:true});
  }catch{if(valid())feedback.textContent=L('unavailable');}finally{if(valid()&&button.isConnected)button.disabled=false;}
 };
 wrap.querySelector('[data-ab-filter]').onsubmit=ev=>{ev.preventDefault();if(!valid()||!ev.target.reportValidity())return;const f=new FormData(ev.target);try{void draw(budgetScope({scope,subject,year:f.get('year'),currency:scope==='club'?'EUR':f.get('currency')}));}catch{error(L('invalid'));}};
 wrap.querySelector('[data-ab-project]')?.addEventListener('click',()=>{if(valid())onProjectBudget.open();});
 await draw(request);
}
