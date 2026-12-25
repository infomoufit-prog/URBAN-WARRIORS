import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {releaseReady} from '../core/release-readiness.js';
import {manualFinanceQuery,manualFinancePeriod,manualFinanceProjection} from '../core/manual-finance-projection-model.js';
import {brandFinanceFormat} from '../core/brand-finance.js';
import {manualProjectionCopy as L} from '../i18n/manual-finance-projection-copy.js';
import {financeExpenseCopy as pdfL} from '../i18n/finance-expenses-copy.js';
import {getLocale} from '../i18n/index.js';
import {localeTag} from '../i18n/formatters.js';
import {esc} from '../core/utils.js';
import {icon} from '../ui/icons.js';
import {openDetail,closeModal} from '../ui/components.js';
import {financePdf} from '../core/private-finance-pdf.js';
import {mountPrivatePdfViewer} from '../core/private-pdf-viewer.js';

const E=esc,fmt=n=>brandFinanceFormat(n,'EUR',localeTag(getLocale())),DAY=d=>new Intl.DateTimeFormat(localeTag(getLocale()),{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
const monthLabel=m=>new Intl.DateTimeFormat(localeTag(getLocale()),{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T12:00:00Z'));
const ratio=(n,max)=>max===0n?0:Number(n*10000n/max)/100;
function chart(data){
 const rows=data.monthly,max=rows.reduce((m,r)=>r.total>m?r.total:m,0n);
 if(!rows.length)return `<p class="kx-ab-empty">${E(L('none'))}</p>`;
 return `<div class="kx-mf-legend"><span><i class="mf-oneoff"></i>${E(L('oneoff'))}</span><span><i class="mf-counter"></i>${E(L('counter'))}</span></div><div class="kx-mf-months">${rows.map(r=>`<button type="button" class="kx-mf-month" data-mf-month="${E(r.month)}"><span>${E(monthLabel(r.month))}</span><span class="kx-mf-bar" aria-hidden="true"><i class="mf-oneoff" style="width:${ratio(r.oneoff,max)}%"></i><i class="mf-counter" style="width:${ratio(r.counter,max)}%"></i></span><b>${E(fmt(r.total))}</b></button>`).join('')}</div>`;
}
export function manualFinancePdfInput(d,brand,detailed=false,rows=d.rows){
 return {title:L('report'),subtitle:brand.name+' · '+DAY(d.query.from)+' – '+DAY(d.query.to),brand,cover:detailed,notice:L('private')+' · '+L('scope'),provenance:'KOMBAX · '+new Date().toISOString(),summary:[[L('oneoff'),fmt(d.oneoff)],[L('counter'),fmt(d.counter)],[L('total'),fmt(d.total)],[L('transactions'),String(d.count)]],
 bars:d.monthly.map(r=>[monthLabel(r.month),Number(r.total)/100,fmt(r.total)]),
 tableHeaders:detailed?[L('date'),L('buyer'),L('concept'),L('source'),L('method'),L('total'),L('receipt')]:[L('month'),L('oneoff'),L('counter'),L('total')],
 tableKeys:detailed?[.9,1,1.3,1,.8,1,1]:[1,1,1,1],
 rows:detailed?rows.map(r=>[DAY(r.paid_date),r.buyer_name||'—',r.concept,L(r.source),L(r.method),fmt(r.amount),r.receipt_no||'—']):d.monthly.map(r=>[monthLabel(r.month),fmt(r.oneoff),fmt(r.counter),fmt(r.total)])};
}
function rowsHtml(d){
 return `<div class="kx-mf-rows">${d.rows.length?d.rows.map(r=>`<article><div><small>${E(DAY(r.paid_date))} · ${E(L(r.source))} · ${E(L(r.method))}</small><strong data-user-content>${E(r.concept)}</strong><small data-user-content>${E(r.buyer_name||'—')}${r.receipt_no?' · '+E(r.receipt_no):''}</small></div><b>${E(fmt(r.amount))}</b></article>`).join(''):`<p>${E(L('none'))}</p>`}</div><div class="row-actions kx-mf-pagination">${d.query.offset>0?`<button class="btn btn-ghost" data-mf-prev type="button">${E(L('previous'))}</button>`:''}<small>${E(L('transactions'))}: ${E(d.count)}</small>${d.query.offset+d.rows.length<d.count?`<button class="btn btn-ghost" data-mf-next type="button">${E(L('next'))}</button>`:''}</div>`;
}
export function mountManualFinanceProjection(host,{club,filters={},brand={name:'KOMBAX'},showRows=false,compact=false,onOpen}={}){
 if(!host||!releaseReady('manualFinanceProjection'))return ()=>{};
 const session=state.session,context=accountContextKey(session);
 let alive=true,seq=0,current={club,...manualFinancePeriod(filters),limit:15,offset:0},model=null,expanded=showRows,disposePdf=null;
 const valid=()=>alive&&host.isConnected&&state.session?.id===session?.id&&state.session?.scope==='club'&&String(state.session?.club_id)===club&&!state.session?.support_mode&&accountContextKey(state.session)===context&&releaseReady('manualFinanceProjection');
 if(!valid())return ()=>{};
 const cleanup=()=>{alive=false;disposePdf?.();disposePdf=null;window.removeEventListener(accountContextChanged,change);};
 const change=()=>{if(!valid()){host.replaceChildren();if(disposePdf)closeModal();cleanup();}};
 window.addEventListener(accountContextChanged,change);
 host.innerHTML=`<section class="kx-ab kx-mf"><div class="kx-mf-top"><div><span class="kx-ab-kicker">KOMBAX · ${E(L('source'))}</span><h2>${E(L('title'))}</h2><p>${E(L('scope'))}</p></div>${icon('chart',{size:27})}</div><form data-mf-period class="kx-ab-filter"><label>${E(L('from'))}<input type="date" name="from" required value="${E(current.from)}"></label><label>${E(L('to'))}<input type="date" name="to" required value="${E(current.to)}"></label><button class="btn btn-ghost" type="submit">${E(L('view'))}</button></form><p data-mf-feedback role="status"></p><div data-mf-output aria-live="polite">${E(L('loading'))}</div></section>`;
 const out=host.querySelector('[data-mf-output]'),feedback=host.querySelector('[data-mf-feedback]'),form=host.querySelector('form');
 if(compact){form.hidden=true;host.querySelector('.kx-mf-top p').textContent=L('period')+': '+DAY(current.from)+' – '+DAY(current.to)+'. '+L('scope');}
 const read=async q=>manualFinanceProjection(q,await backend.globalReadRpc('app_kx_manual_finance_projection_v1',{p_club:q.club,p_from:q.from,p_to:q.to,p_limit:q.limit,p_offset:q.offset}));
 const error=(txt=L('unavailable'))=>{if(valid())out.innerHTML=`<div class="kx-ab-empty" role="alert">${E(txt)}</div>`;};
 const draw=async(q=current)=>{
  if(!valid())return;const own=++seq;try{q=manualFinanceQuery(q);}catch{error();return;}
  current=q;model=null;out.textContent=L('loading');feedback.textContent='';
  try{const d=await read(q);if(!valid()||own!==seq)return;model=d;render(d);}catch{if(valid()&&own===seq)error();}
 };
 function render(d){
  const totalHtml=`<div class="kx-mf-total"><div><small>${E(L('total'))}</small><strong>${E(fmt(d.total))}</strong></div><div><small>${E(L('oneoff'))}</small><b>${E(fmt(d.oneoff))}</b></div><div><small>${E(L('counter'))}</small><b>${E(fmt(d.counter))}</b></div></div>`;
  if(compact){out.innerHTML=totalHtml+(onOpen?`<button class="btn btn-ghost" type="button" data-mf-open>${E(L('details'))} ${icon('chevronRight',{size:17})}</button>`:'');out.querySelector('[data-mf-open]')?.addEventListener('click',()=>{if(valid())onOpen?.();});return;}
  out.innerHTML=totalHtml+`${chart(d)}
  <div class="row-actions kx-mf-actions"><button class="btn btn-ghost" data-mf-details type="button" aria-expanded="${expanded}">${icon('clipboard',{size:16})} ${E(L('details'))} · ${E(d.count)}</button><button class="btn btn-ghost" data-mf-pdf="summary" type="button">${icon('fileText',{size:16})} ${E(L('summary'))}</button><button class="btn btn-ghost" data-mf-pdf="detailed" type="button">${icon('fileText',{size:16})} ${E(L('detailed'))}</button></div><div data-mf-list ${expanded?'':'hidden'}>${rowsHtml(d)}</div>`;
  out.querySelector('[data-mf-details]').onclick=()=>{if(!valid())return;expanded=!expanded;out.querySelector('[data-mf-list]').hidden=!expanded;out.querySelector('[data-mf-details]').setAttribute('aria-expanded',String(expanded));};
  out.querySelector('[data-mf-prev]')?.addEventListener('click',()=>draw({...current,offset:Math.max(0,current.offset-current.limit)}));out.querySelector('[data-mf-next]')?.addEventListener('click',()=>draw({...current,offset:current.offset+current.limit}));
  out.querySelectorAll('[data-mf-month]').forEach(btn=>btn.onclick=()=>{if(!valid())return;const m=btn.dataset.mfMonth,a=new Date(m+'-01T12:00:00Z');a.setUTCMonth(a.getUTCMonth()+1);a.setUTCDate(0);const from=m+'-01',to=a.toISOString().slice(0,10);form.elements.from.value=from>current.from?from:current.from;form.elements.to.value=to<current.to?to:current.to;expanded=true;void draw({...current,from:form.elements.from.value,to:form.elements.to.value,offset:0});});
  out.querySelectorAll('[data-mf-pdf]').forEach(b=>b.onclick=()=>void pdf(b));
 }
 const pdf=async(btn)=>{
  const snap=model;if(!valid()||!snap||btn.disabled)return;const detailed=btn.dataset.mfPdf==='detailed';if(detailed&&snap.count>500){feedback.textContent=L('tooMany');return;}
  btn.disabled=true;feedback.textContent='';
  try{
   const first=await read({...snap.query,limit:200,offset:0});if(!valid()||model!==snap)return;
   if(detailed&&first.count>500){feedback.textContent=L('tooMany');return;}
   const records=[...first.rows],ids=new Set(records.map(r=>r.source+':'+r.id));
   if(detailed)for(let offset=200;offset<first.count;offset+=200){const p=await read({...snap.query,limit:200,offset});if(!valid()||model!==snap)return;if(p.count!==first.count||p.total!==first.total||p.oneoff!==first.oneoff||p.counter!==first.counter)throw Error('FINANCE_CHANGED');for(const r of p.rows){const key=r.source+':'+r.id;if(ids.has(key))throw Error('FINANCE_CHANGED');ids.add(key);records.push(r);}}
   if(detailed&&(records.length!==first.count||records.reduce((n,r)=>n+r.amount,0n)!==first.total))throw Error('FINANCE_CHANGED');
   const blob=await financePdf(manualFinancePdfInput(first,brand,detailed,records));if(!valid()||model!==snap)return;
   const {wrap}=openDetail({title:detailed?L('detailed'):L('summary'),body:'<div data-mf-pdf-viewer></div>',closeMode:'back',className:'kx-ab-child-modal'});disposePdf=mountPrivatePdfViewer(wrap.querySelector('[data-mf-pdf-viewer]'),blob,{filename:'KOMBAX-'+L('report').replace(/[\/\:*?"<>|\x00-\x1f]+/g,'-').replace(/\s+/g,'-')+'-'+first.query.from+'-'+first.query.to+'-'+(detailed?'detail':'summary'),valid,L:pdfL});wrap.addEventListener('kx:modal-before-close',()=>{disposePdf?.();disposePdf=null;},{once:true});
  }catch{if(valid())feedback.textContent=L('unavailable');}finally{if(valid()&&btn.isConnected)btn.disabled=false;}
 };
 form.addEventListener('submit',e=>{e.preventDefault();if(!valid()||!form.reportValidity())return;void draw({...current,from:form.elements.from.value,to:form.elements.to.value,offset:0});});
 void draw();return cleanup;
}
