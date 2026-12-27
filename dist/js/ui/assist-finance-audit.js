// Inline finance operations. Trusted native records stay inside this disposable view.
import {state} from '../core/state.js';
import {client} from '../core/backend.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {accountContextChanged} from '../core/account-context.js';
import {usageWorkspaceContext,workspaceIdentityChanged,openUsageWorkspaceModule} from './personal-navigation.js';
import {financeAuditScope,createFinanceAuditAdapter} from '../core/assist-finance-audit.js';
import {assistFinanceAuditCopy as copy} from '../i18n/assist-finance-audit-copy.js';
import {budgetCopy} from '../i18n/annual-cash-budget-copy.js';
import {manualReconciliationCopy as reconcileCopy} from '../i18n/manual-reconciliation-copy.js';
import {assistReportCopy as reportCopy} from '../i18n/assist-report-copy.js';
import {assistGroundedCopy} from '../i18n/assist-grounded-copy.js';
import {financeExpenseCopy} from '../i18n/finance-expenses-copy.js';
import {chargeStatus} from '../i18n/assist-charge-read-copy.js';
import {brandFinanceFormat} from '../core/brand-finance.js';
import {budgetMajorInput,budgetMinorInput,budgetVisualRows} from '../core/annual-cash-budget-model.js';
import {annualBudgetPdfInput} from '../modules/annual-cash-budget.js';
import {executiveReportInput} from '../core/finance-report-formats.js';
import {billingPdfInput} from '../modules/billing-documents.js';
import {financePdf} from '../core/private-finance-pdf.js';
import {mountPrivatePdfViewer} from '../core/private-pdf-viewer.js';
import {mountAssistFinanceReceipt} from './assist-finance-receipt.js';
import {getLocale} from '../i18n/index.js';
const events=[accountContextChanged,workspaceIdentityChanged,'kombax-identity-changed','uw-kombax-private-context-changed','hashchange','popstate','pagehide'];
const make=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const fp=v=>JSON.stringify(v,(_k,x)=>typeof x==='bigint'?x.toString():x);
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function mountAssistFinanceAudit(host,{intent,tenantRef,isCurrent=()=>true,locale=getLocale(),onSaved=()=>{},onCancel=()=>{},onNavigate=null,beforeWrite=async()=>true}={}){
 if(!host?.isConnected||!intent?.kind)return {dispose:()=>{},consume:async()=>false};
 const ctx=()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef}),scope=financeAuditScope(ctx()),frozen=captureCommerceContext({anchor:host}),L=k=>copy(k,locale),B=k=>budgetCopy(k,locale),R=k=>reconcileCopy(k,locale),P=k=>reportCopy(k,locale),F=k=>financeExpenseCopy(k,locale);
 let disposed=false,busy=false,observer,guardTimer,pdfDispose=null,expiry,receiptDispose=null,offset=0,adapter;
 const current=()=>!disposed&&host.isConnected&&frozen()&&isCurrent()&&client.session?.user?.id===scope?.actor&&fp(financeAuditScope(ctx()))===fp(scope)&&getLocale()===locale;
 const assertCurrent=()=>{if(!current())throw Error('KX_ASSIST_FINANCE_CONTEXT');};
 const panel=make('section','','card kx-assist-finance-audit');panel.dataset.financeAudit=intent.kind;panel.style.cssText='max-width:100%;min-width:0;overflow-wrap:anywhere';
 const title=make('h3',intent.kind==='budget'?B('title'):L(intent.kind)),notice=make('p',L('noMoney')),status=make('p'),controls=make('div'),result=make('section'),footer=make('div','','row-actions'),pdfHost=make('div');status.setAttribute('role','status');result.style.cssText='min-width:0;max-width:100%';
 const btn=(label,fn,primary=false)=>{const b=make('button',label,'btn '+(primary?'btn-primary':'btn-ghost'));b.type='button';b.onclick=fn;return b;};
 const money=(v,c='EUR')=>v===null||v===undefined?'—':brandFinanceFormat(typeof v==='bigint'?v:BigInt(v),c,locale);
 const major=v=>Number.isFinite(Number(v))?new Intl.NumberFormat(locale,{style:'currency',currency:'EUR'}).format(Number(v)):'—';
 const labelState=v=>L(({validado:'confirmed',pendiente:'pending',rechazado:'rejected',pagada:'paid'})[v]||v)||chargeStatus(v,locale)||v;
 const clearPdf=()=>{pdfDispose?.();pdfDispose=null;clearTimeout(expiry);pdfHost.replaceChildren();receiptDispose?.();receiptDispose=null;};
 const dispose=()=>{if(disposed)return;disposed=true;clearPdf();adapter?.dispose();clearInterval(guardTimer);observer?.disconnect();events.forEach(e=>window.removeEventListener(e,dispose));panel.remove();onCancel();};
 footer.append(btn(L('close'),dispose));panel.append(title,notice,controls,status,result,pdfHost,footer);host.append(panel);
 const authorized=scope&&((scope.kind!=='club'&&['treasury','budget'].includes(intent.kind))||(scope.kind==='club'&&(intent.kind==='payments'?(scope.manage||scope.role==='alumno'):['expenseWrite','expenses','billing'].includes(intent.kind)?scope.write:scope.manage)));
 if(!authorized){status.textContent=P('denied');return {dispose,consume:async()=>false};}
 adapter=createFinanceAuditAdapter(scope,{assertCurrent});
 const run=async fn=>{if(!current()||busy)return;busy=true;const buttons=[...panel.querySelectorAll('button')].filter(x=>x.textContent!==L('close'));buttons.forEach(b=>b.disabled=true);status.textContent=P('loading');
  try{await fn();}catch(e){if(current())status.textContent=e?.message==='FINANCE_TRANSFER_REFERENCE_ALREADY_USED'?R('duplicate'):e?.message==='KX_ASSIST_FINANCE_AUDIT_CHANGED'?L('changed'):L('saveUncertain');}
  finally{busy=false;if(current())buttons.forEach(b=>{if(b.isConnected)b.disabled=false;});}
 };
 const add=(parent,tag,text='',cls='')=>{const e=make(tag,text,cls);parent.append(e);return e;};
 const dl=(parent,pairs)=>{const d=add(parent,'dl');for(const [k,v] of pairs)d.append(make('dt',k),make('dd',v==null?'—':String(v)));};
 const line=(parent,text)=>add(parent,'p',text);
 const list=(parent,label,rows,total,action=null)=>{
  add(parent,'h4',label);if(count(total))line(parent,rows.length+' / '+total);if(!rows.length)line(parent,L('noData'));
  for(const r of rows){const a=add(parent,'article','','card');a.style.cssText='min-width:0;margin:6px 0';add(a,'strong',r.concept||r.number||'—');line(a,[r.number,r.date,r.amount!=null?money(r.amount):null,r.status?labelState(r.status):null,r.demo===true?'DEMO':null].filter(Boolean).join(' · '));if(action)action(a,r);}
 };
 function count(n){return Number.isSafeInteger(n)&&n>=0;}
 const field=(parent,key,{type='text',value='',name=key,max=300,required=true,label=L(key)}={})=>{const wrap=add(parent,'label',label),i=make('input');i.type=type;i.name=name;i.value=value;i.required=required;i.maxLength=max;i.style.cssText='max-width:100%;min-width:0';wrap.append(i);return i;};
 const check=(parent,label)=>{const wrap=add(parent,'label'),x=make('input');x.type='checkbox';wrap.append(x,document.createTextNode(' '+label));return x;};
 const native=route=>{if(!current())return;dispose();if(onNavigate){onNavigate(route);return;}if(scope.kind==='club')window.dispatchEvent(new CustomEvent('kx-club-route',{detail:{route}}));else openUsageWorkspaceModule(route);};
 footer.append(btn(L('openOriginal'),()=>native(scope.kind==='club'?'finance':'organization_finance')));
 const year=field(controls,'quarter',{type:'number',label:B('year'),value:String(intent.year||Number(today().slice(0,4))),name:'year'});year.min='2000';year.max='2099';
 let currency='EUR';if(scope.kind==='federacion'||scope.kind==='marca'){const select=make('select');select.setAttribute('aria-label',B('currency'));for(const c of ['EUR','USD','GBP']){const o=make('option',c);o.value=c;select.append(o);}controls.append(select);select.onchange=()=>{currency=select.value;result.replaceChildren();clearPdf();};}
 year.hidden=!['treasury','budget','payments','expenses'].includes(intent.kind);if(year.hidden)year.parentElement.hidden=true;
 const requestedYear=()=>Number(year.value);
 const showPdf=async(input,revalidate,filename,expected)=>{
  clearPdf();const before=await revalidate();assertCurrent();if(expected!==undefined&&fp(before)!==fp(expected))throw Error('KX_ASSIST_FINANCE_AUDIT_CHANGED');const blob=await financePdf(input);assertCurrent();if(fp(await revalidate())!==fp(before))throw Error('KX_ASSIST_FINANCE_AUDIT_CHANGED');
  assertCurrent();pdfDispose=mountPrivatePdfViewer(pdfHost,blob,{filename,valid:current,downloadEnabled:false});const download=btn(L('download'),()=>run(async()=>{assertCurrent();if(fp(await revalidate())!==fp(before)){clearPdf();throw Error('KX_ASSIST_FINANCE_AUDIT_CHANGED');}const a=make('a'),url=URL.createObjectURL(blob);try{assertCurrent();a.href=url;a.download=filename;document.body.append(a);a.click();status.textContent=P('downloaded');}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}}),true);pdfHost.append(download);expiry=setTimeout(()=>{if(current()){clearPdf();status.textContent=P('expired');}},60000);status.textContent=P('ready');
 };
 const paginate=total=>{const bar=add(result,'div','','row-actions');if(offset>0)bar.append(btn(L('previous'),()=>{offset=Math.max(0,offset-20);void run(load); }));if(offset+20<total)bar.append(btn(L('next'),()=>{offset+=20;void run(load);}));};
 const showBudget=(d)=>{
  result.replaceChildren();line(result,B(d.scope==='club'?'clubBasis':'fedBasis'));dl(result,budgetVisualRows(d).map(r=>[B(r.key),B('actual')+': '+money(r.actual,d.currency)+' · '+B('planned')+': '+money(r.planned,d.currency)]));if(!d.plan)line(result,B('noPlan'));line(result,B('revision')+': '+d.revision);
  result.append(btn(B('pdf'),()=>run(async()=>{const fresh=await adapter.budget(d);await showPdf(annualBudgetPdfInput(fresh,{name:scope.name}),()=>adapter.budget(d),'KOMBAX-budget-'+d.year+'.pdf',fresh);})));
  if(d.canWrite)result.append(btn(B('edit'),()=>editBudget(d),true));else line(result,B('readOnly'));
 };
 function editBudget(d){
  const form=add(result,'div','','card');line(form,L('budgetConfirmed'));const income=field(form,'amount',{label:B('income'),value:d.plan?budgetMajorInput(d.plan.income.toString()):''}),out=field(form,'amount',{label:B('outflow'),value:d.plan?budgetMajorInput(d.plan.outflow.toString()):''});
  form.append(btn(L('review'),()=>{try{budgetMinorInput(income.value);budgetMinorInput(out.value);const i=income.value,o=out.value;const pre=add(form,'div');dl(pre,[[B('income'),money(BigInt(budgetMinorInput(i)),d.currency)],[B('outflow'),money(BigInt(budgetMinorInput(o)),d.currency)],[B('revision'),String(d.revision)]]);const confirm=check(pre,L('budgetConfirmed'));pre.append(btn(L('record'),()=>run(async()=>{if(!confirm.checked||income.value!==i||out.value!==o)throw Error();if(!await beforeWrite())throw Error('KX_ASSIST_FINANCE_AUDIT_DENIED');assertCurrent();const saved=await adapter.saveBudget(d,{income:i,outflow:o,confirmed:true});assertCurrent();showBudget(saved);status.textContent=L('readback');onSaved({kind:'budget',verified:true,year:saved.year,revision:saved.revision});}),true));}catch{status.textContent=B('invalid');}},true));
 }
 function expenseForm(){
  result.replaceChildren();line(result,F('Solo registra dinero ya pagado. No genera factura, recibo ni transferencia.'));
  const form=add(result,'div','','card'),fields={date:field(form,'date',{type:'date',value:today()}),amount:field(form,'amount'),provider:field(form,'provider',{max:180}),concept:field(form,'concept'),project:field(form,'project',{required:false,max:100}),reason:field(form,'reason',{max:500})};
  form.append(btn(L('review'),()=>{try{const input=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value])),n=adapter.normalizeExpense(input),pre=add(result,'div','','card');dl(pre,[[L('date'),n.date],[L('provider'),n.provider],[L('concept'),n.concept],[L('amount'),money(BigInt(n.amount))],[L('reason'),n.reason]]);const confirm=check(pre,L('expenseConfirmed'));pre.append(btn(L('record'),()=>run(async()=>{if(!confirm.checked||fp(input)!==fp(Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]))))throw Error();if(!await beforeWrite())throw Error('KX_ASSIST_FINANCE_AUDIT_DENIED');assertCurrent();const saved=await adapter.registerExpense(input,true);assertCurrent();result.replaceChildren();line(result,L('readback'));dl(result,[[L('concept'),saved.concept],[L('amount'),money(saved.amount)],[L('date'),saved.date]]);status.textContent=L('readback');onSaved({kind:'expense',id:saved.id,verified:true});}),true));}catch{status.textContent=P('unavailable');}},true));
 }
 function validatePaymentForm(row){
  const form=add(result,'div','','card');dl(form,[[L('concept'),row.concept],[L('amount'),money(row.amount)],[L('date'),row.date]]);const confirm=check(form,L('paymentConfirm'));
  form.append(btn(L('record'),()=>run(async()=>{if(!confirm.checked)throw Error();if(!await beforeWrite())throw Error('KX_ASSIST_FINANCE_AUDIT_DENIED');assertCurrent();const saved=await adapter.validateQuotaPayment(row,true);assertCurrent();result.replaceChildren();dl(result,[[L('concept'),saved.concept],[L('amount'),money(saved.amount)],[L('confirmed'),labelState(saved.status)]]);status.textContent=L('readback');onSaved({kind:'quotaPayment',id:saved.id,verified:true});}),true));
 }
 function transferForm(row){
  const form=add(result,'div','','card');line(form,R('notice'));dl(form,[[L('concept'),row.concept],[L('amount'),money(BigInt(row.amount))],[R('declared'),row.declared]]);
  const ref=field(form,'reason',{label:R('bankRef'),max:120}),confirmed=check(form,L('bankConfirm'));
  form.append(btn(L('record'),()=>run(async()=>{if(!confirmed.checked)throw Error();if(!await beforeWrite())throw Error('KX_ASSIST_FINANCE_AUDIT_DENIED');assertCurrent();const saved=await adapter.confirmTransfer(row,ref.value,true);assertCurrent();status.textContent=R('registered');result.replaceChildren();dl(result,[[L('concept'),saved.concept],[L('amount'),money(BigInt(saved.amount))],[R('confirmed'),saved.confirmed]]);onSaved({kind:'reconciliation',id:saved.id,verified:true});}),true));
 }
 async function documentForm(fee){
  result.replaceChildren();line(result,L('previewOnly'));line(result,fee.concept+' · '+money(fee.amount));const f=add(result,'div','','card'),fields={};
  if(intent.documentKind==='invoice'){line(f,L('noFiscal'));fields.recipient_nif=field(f,'recipientNif',{required:false,max:80});fields.recipient_address=field(f,'recipientAddress',{required:false,max:300});fields.vat_rate=field(f,'vat',{required:false,max:6});}
  const out=add(result,'section');
  f.append(btn(L('review'),()=>run(async()=>{clearPdf();out.replaceChildren();const values=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value])),preview=await adapter.billingPreview(fee,intent.documentKind,values);
   assertCurrent();dl(out,[[L('concept'),preview.document.concept],[L('amount'),money(fee.amount)],[L('recipientAddress'),preview.kind==='invoice'?preview.document.recipient_address:null]]);
   line(out,L('previewOnly')+' · '+L('noFiscal'));
   const input=billingPdfInput({...preview.document,number:null},preview.kind,[],state.session?.club?.logo_url);input.notice=L('previewOnly')+' · '+L('noFiscal');
   await showPdf(input,()=>adapter.billingPreview(fee,intent.documentKind,values),'KOMBAX-preview-no-fiscal.pdf',preview);
   if(!preview.eligible){line(out,L('needData'));return;}
   const agree=check(out,L(preview.kind==='invoice'?'invoiceConfirm':'receiptConfirm'));
   out.append(btn(L('record'),()=>run(async()=>{if(!agree.checked||fp(values)!==fp(Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]))))throw Error();if(!await beforeWrite())throw Error('KX_ASSIST_FINANCE_AUDIT_DENIED');assertCurrent();const saved=await adapter.issueDocument(preview,true);assertCurrent();clearPdf();out.replaceChildren();line(out,L(saved.readback?'readback':'draftServer'));line(out,saved.id);
    // Canonical existing receipt can be reopened/downloaded only after a fresh
    // native snapshot. Draft has no independent read endpoint, do not claim one.
    if(saved.readback){const row={id:saved.id,number:saved.document.number,amount:fee.amount};out.append(btn(L('download'),()=>run(async()=>{const doc=await adapter.receiptSnapshot(row);await showPdf(billingPdfInput(doc,'receipt',[],state.session?.club?.logo_url),()=>adapter.receiptSnapshot(row),'KOMBAX-receipt.pdf',doc);})));onSaved({kind:'receipt',id:saved.id,verified:true});}
    status.textContent=L(saved.readback?'readback':'draftServer');
   }),true));
  }),true));
 }
 async function load(){
  clearPdf();result.replaceChildren();const y=requestedYear();
  if(intent.kind==='treasury'){
   const data=await adapter.treasury({year:y,currency});assertCurrent();
   if(data.organization){line(result,L('source')+' · R120 · '+y);for(const t of data.organization.totals){dl(result,[['EUR/USD/GBP',t.currency],[B('income'),money(BigInt(t.income_minor),t.currency)],[B('expense'),money(BigInt(t.expense_minor),t.currency)],[B('refund'),money(BigInt(t.refund_minor),t.currency)],[B('balance'),money(BigInt(t.balance_minor),t.currency)]]);}if(!data.organization.totals.length)line(result,L('noData'));}
   else{line(result,L('duesPayments')+' · '+y);dl(result,Object.entries(data.dues).map(([k,v])=>[assistGroundedCopy(k,locale),major(v)]));
    if(data.cash){line(result,B('clubBasis'));dl(result,[[B('income'),money(data.cash.actual.income)],[B('expense'),money(data.cash.actual.expense)],[B('balance'),money(data.cash.actual.balance)]]);}else line(result,L('unavailable'));
    if(data.additionalIncome){line(result,L('extraIncome'));dl(result,[[L('oneoffReceipts'),money(data.additionalIncome.oneoff)],[R('counter'),money(data.additionalIncome.counter)]]);}else line(result,L('unavailable'));}
  }else if(intent.kind==='payments'){
   const d=await adapter.payments({state:intent.state??null,year:y,offset});assertCurrent();if(d.own){line(result,L('limited200'));list(result,L('ownOneoff'),d.rows);status.textContent='';return;}
   line(result,L('quotaPeriod')+' · '+y);list(result,L('duesPayments'),d.dues.rows,d.dues.total,(a,r)=>{if(r.status==='pendiente'&&r.canValidate&&['cash','efectivo','transferencia','bizum','otro','bank_transfer'].includes(r.method))a.append(btn(L('validatePayment'),()=>validatePaymentForm(r),true));});
   if(d.extra){line(result,L('periodCash')+' · '+y);dl(result,[[L('extraIncome'),money(d.extra.total)],[L('oneoffReceipts'),money(d.extra.oneoff)],[R('counter'),money(d.extra.counter)]]);list(result,L('extraIncome'),d.extra.rows.map(r=>({...r,status:'paid',date:r.paid_date,amount:r.amount})),d.extra.count);}else if(d.extraUnavailable)line(result,L('unavailable'));
   if(d.pending){line(result,L('pendingSource')+' · '+L('limited200'));list(result,L('pendingOneoff'),d.pending.rows);}else if(d.pendingUnavailable)line(result,L('unavailable'));paginate(Math.max(d.dues.total,d.extra?.count||0));
  }else if(intent.kind==='receipts'){
   const d=await adapter.receipts({offset});assertCurrent();list(result,L('feeReceipts'),d.dues.rows,d.dues.total,(a,r)=>a.append(btn(L('download'),()=>run(async()=>{const doc=await adapter.receiptSnapshot(r);await showPdf(billingPdfInput(doc,'receipt',[],state.session?.club?.logo_url),()=>adapter.receiptSnapshot(r),'KOMBAX-receipt.pdf');}))));
   if(d.extra)list(result,L('oneoffReceipts'),d.extra.rows,d.extra.total,(a,r)=>a.append(btn(L('review'),()=>{clearPdf();receiptDispose=mountAssistFinanceReceipt(pdfHost,{tenantRef,reference:r.number,isCurrent:current,locale});})));else line(result,L('unavailable'));paginate(Math.max(d.dues.total,d.extra?.total||0));
  }else if(intent.kind==='reconciliation'){
   line(result,R('notice'));const d=await adapter.recon({state:intent.state||'open',offset});assertCurrent();list(result,R('title'),d.rows.map(r=>({...r,amount:BigInt(r.amount)})),d.total,(a,r)=>{if(r.status!=='paid'&&r.dueStatus!=='scheduled')a.append(btn(R('check'),()=>transferForm({...r,amount:Number(r.amount)}),true));else if(r.paidAt)line(a,R('confirmed')+': '+(r.confirmed||'—'));});paginate(d.total);
  }else if(intent.kind==='budget'){const d=await adapter.budget({year:y,currency});assertCurrent();showBudget(d);}
  else if(intent.kind==='expenses'){const d=await adapter.expenses({year:y});assertCurrent();line(result,L('source')+' · '+d.range.from+' – '+d.range.to);dl(result,Object.entries(d.summary).map(([k,v])=>[assistGroundedCopy(({income_received:'income',expense_recorded:'recorded',expense_paid:'paid',cash_balance:'cash'})[k],locale),money(v)]));line(result,assistGroundedCopy('balanceNotice',locale));list(result,L('expenses'),d.rows.slice(offset,offset+20),d.rows.length);paginate(d.rows.length);if(scope.write)result.append(btn(L('expenseWrite'),expenseForm,true));}
  else if(intent.kind==='expenseWrite')expenseForm();
  else if(intent.kind==='reports'){const d=await adapter.explorer('informes',{offset});assertCurrent();list(result,L('reports'),d.rows,d.total,(a,r)=>a.append(btn(L('review'),()=>run(async()=>{const p=await adapter.savedReport(r);await showPdf(executiveReportInput(p,scope.club,r.id,locale),()=>adapter.savedReport(r),'KOMBAX-report-summary.pdf',p);}))));paginate(d.total);}
  else if(intent.kind==='billing'){const d=await adapter.paidFeeList();assertCurrent();list(result,L('paidFees'),d.rows,d.total,(a,r)=>a.append(btn(L('review'),()=>void documentForm(r),true)));}
  status.textContent='';
 }
 if(!['expenseWrite','billing'].includes(intent.kind))controls.append(btn(L('load'),()=>{offset=0;void run(load);},true));
 events.forEach(e=>window.addEventListener(e,dispose));observer=new MutationObserver(()=>{if(!current())dispose();});observer.observe(document.body,{childList:true,subtree:true});guardTimer=setInterval(()=>{if(!current())dispose();},1000);
 // A read intent is itself permission to read. Writes only expose a local form,
 // then a separate explicit confirmation; no text or model action can submit.
 void run(load);
 return {dispose,consume:async()=>false};
}
