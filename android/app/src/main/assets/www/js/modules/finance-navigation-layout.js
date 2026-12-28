import {icon} from '../ui/icons.js';
import {esc} from '../core/utils.js';
import {financeWorkspaceCopy as W} from '../i18n/finance-workspace-copy.js';
import { localizeSystemText } from '../i18n/legacy-runtime.js';
// Presentation only: does not call financial APIs, modify roles or trigger payment actions.
export function financeNavigationView(tab, {canCharge=false, canRule=canCharge, canRegisterPayment=false, canHistorical=false, pending=0, locale='es'}={}){
 const es=String(locale).startsWith('es');
 const lang=(s,en)=>{if(es)return s;const out=localizeSystemText(s,String(locale).split('-')[0]);return out===s?en:out;};
 const count=Math.max(0,Math.trunc(Number(pending)||0));
 const copy=tab==='summary'?lang('Saldos, actividad y avisos del club.','Club balances, activity and alerts.'):
 tab==='automations'?lang('Programa cuotas y otros cargos. Los pagos se gestionan por separado.','Schedule fees and other charges. Payments are managed separately.'):
 tab==='payments'?lang('Consulta y valida los movimientos del club.','Review and validate club payments.'):
 tab==='methods'?lang('Configura cobros con tarjeta y domiciliaciones del club.','Set up card payments and direct debits for the club.'):
 tab==='reports'?lang('Genera y consulta los informes guardados.','Generate and view saved reports.'):
 lang('Cargos, reglas y recibos del club.','Club charges, automation and receipts.');
 const button=(id,txt,cls='btn-ghost',mark='')=>'<button type="button" class="btn '+cls+'" id="'+id+'">'+(mark?icon(mark,{size:16}):'')+esc(txt)+'</button>';
 const actions=[];
 if(canRegisterPayment&&tab==='charges')actions.push(button('quick-register-payment',W('registeredPayment',locale),'btn-ghost','wallet'));
 if(tab==='automations'&&canRule)actions.push(button('new-rule',W('newRecurring',locale),'btn-ghost','plus'));
 if(tab==='payments'&&canHistorical)actions.push(button('finance-history-entry',lang('Registrar histórico','Record historical entry'),'btn-ghost','archive'));
 const status=lang('Requiere revisión','Needs review');
 const pendingLabel=lang('Pagos pendientes','Pending payments');
 const pendingCount=count+' '+(count===1?lang('pago por validar','payment to validate'):lang('pagos por validar','payments to validate'));
 const pendingAction=button('pending',tab==='payments'?lang('Filtrar pendientes','View pending payments'):lang('Ir a pagos','View pending payments'));
 const pendingHtml=count>0?`<aside class="fv2-nav-alert" aria-label="${pendingLabel}"><div class="fv2-nav-alert-copy">${icon("bell",{size:19})}<div><strong>${pendingCount}</strong><span> ${status}</span></div></div>${pendingAction}</aside>`:'';
 const helpTitle=lang('Ayuda y servicios','Help and services');
 const guide=lang('Guía de Finanzas','Finance guide');
 const guideCopy=lang('Procedimientos y documentación del club.','Club procedures and documentation.');
 const guideOpen=button('finance-guide-canonical',lang('Abrir guía','Open guide'));
 const guidePdf=button('finance-guide-download',lang('Descargar PDF','Download PDF'));
 const guideLink=lang('Ver en KOMBAX Guías','View in Kombax Guides');
 const support=lang('Soporte técnico','Technical support');
 const supportCopy=lang('Incidencias que impiden usar Finanzas.','Issues that prevent you from using Finance.');
 const supportLink=lang('Abrir soporte','Open support');
 const consulting=lang('Consultoría','Consulting');
 const consultingCopy=lang('Asesoramiento; no cambia cobros ni registros.','Advice; does not change payments or records.');
 const consultingLink=lang('Ver consultoría','View consulting');
 const help=`<details class="fv2-nav-help"><summary>${icon("message",{size:18})}<span>${helpTitle}</span></summary><div class="fv2-nav-help-grid"><div><strong>${guide}</strong><p>${guideCopy}</p>${guideOpen}${guidePdf}<a class="btn btn-ghost" href="#guides">${guideLink}</a></div><div><strong>${support}</strong><p>${supportCopy}</p><a class="btn btn-ghost" href="#support">${supportLink}</a></div><div><strong>${consulting}</strong><p>${consultingCopy}</p><a class="btn btn-ghost" href="#consulting">${consultingLink}</a></div></div></details>`;
 return {heading:copy,actions:actions.length?'<div class="fv2-actions fv2-nav-actions">'+actions.join('')+'</div>':'',pending:pendingHtml,help};
}
export function showPendingFinance(explorerState){const s=explorerState.payments;Object.assign(s,{query:'',scope:'active',status:'pendiente',offset:0});return 'payments';}


// Four fixed sections and two private specialist entries. Secondary legacy tools remain reachable.
const line=(glyph)=>'<span class="fv2-nav-glyph" aria-hidden="true">'+icon(glyph,{size:23})+'</span>';
const navButton=(id,key,hint,glyph,locale,{active=false,disabled=false,tab=false}={})=>`<button type="button" class="fv2-nav-tile${active?' active':''}" id="fv2-tab-${id}" ${tab?`data-tab="${id}"`:`data-finance-entry="${id}"`} ${active?'aria-current="page"':''} ${disabled?'disabled aria-disabled="true"':''}><span class="fv2-nav-icon">${line(glyph)}</span><span class="fv2-nav-label"><strong>${esc(W(key,locale))}</strong>${hint?`<small>${esc(W(hint,locale))}</small>`:''}</span></button>`;
export function financeRegister({canCollection=false,canCharge=false,canExpense=false,locale='es'}={}){
 const choice=(id,key,glyph,hint='')=>`<button type="button" class="fv2-register-choice" id="${id}">${line(glyph)}<span><strong>${esc(W(key,locale))}</strong>${hint?`<small>${esc(W(hint,locale))}</small>`:''}</span></button>`;
 const items=[canCollection?choice('finance-register-oneoff','oneoff','wallet','oneoffHint'):'',canCharge?choice('new-charge','charge','user','newCharge'):'',canExpense?choice('finance-register-expense','expense','receipt','expenseHint'):''].filter(Boolean).join('');
 if(!items)return '';
 return `<details class="fv2-register" id="finance-register"><summary class="btn btn-primary" aria-label="${esc(W('register',locale))}">${icon('plus',{size:20})}<span>${esc(W('register',locale))}</span>${icon('chevronDown',{size:16})}</summary><div class="fv2-register-options" role="group" aria-label="${esc(W('actions',locale))}">${items}</div></details>`;
}
export function financeTabs(active,locale='es',{canCollection=false,canExpense=false,canArchive=false,extra='',legacy=false}={}){
 const tile=(id,key,hint,glyph,settings={})=>navButton(id,key,hint,glyph,locale,{active:active===id,...settings});
 const daily=[tile('oneoff','oneoffs','oneoffHint','wallet',{disabled:!canCollection}),tile('payments','reconcile','reconcileHint','checkCircle',{tab:!legacy}),tile('receipts','billing','billingHint','receipt',{tab:!legacy}),tile('expenses','expenses','expenseHint','chart',{disabled:!canExpense})];
 const privateTools=[canArchive?tile('archive','archive','','archive',{tab:!legacy}):'',canExpense?tile('budget','budget','','clipboard'):'' ].filter(Boolean);
 const secondary=legacy?extra:[tile('summary','overview','','home',{tab:true}),tile('charges','charges','','user',{tab:true}),tile('methods','methods','','creditCard',{tab:true}),tile('automations','automation','','calendar',{tab:true}),tile('reports','reports','','fileText',{tab:true}),extra].join('');
 return `<nav class="fv2-tabs fv2-nav-board fv2-workspace-nav" aria-label="${esc(W('direct',locale))}"><div class="fv2-nav-group"><span class="fv2-nav-group-label">${esc(W('direct',locale))}</span><div class="fv2-nav-grid">${daily.join('')}</div></div>${privateTools.length?`<div class="fv2-private-tools">${privateTools.join('')}</div>`:''}<details class="fv2-more-tools" ${['methods','automations','reports','charges'].includes(active)?'open':''}><summary>${icon('more',{size:18})}<span>${esc(W('tools',locale))}</span></summary><div class="fv2-more-grid">${secondary}</div></details>${!canCollection?`<small class="fv2-nav-restriction">${esc(W('oneoffUnavailable',locale))}</small>`:''}</nav>`;
}
// Native disclosure keeps keyboard semantics. Close after selection or Escape and restore focus.
export function bindFinanceRegister(root=document){
 const details=root.querySelector?.('#finance-register');if(!details)return;
 const summary=details.querySelector('summary');
 details.addEventListener('keydown',e=>{if(e.key==='Escape'&&details.open){e.preventDefault();details.open=false;summary?.focus();}});
 details.querySelectorAll('.fv2-register-choice').forEach(button=>button.addEventListener('click',()=>{details.open=false;summary?.focus({preventScroll:true})}));
}

// Used by finance-owned modal flows. No global modal behavior is changed.
export function bindFinanceModal({wrap,opener=document.activeElement,hasParent=false,initial='auto'}={}){
 if(!wrap)return;
 const dialog=wrap.querySelector('.modal');if(!dialog)return;
 dialog.classList.add('kx-finance-scoped-modal');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
 const title=wrap.querySelector('.modal-head h2');if(title){title.id='kx-finance-modal-title';dialog.setAttribute('aria-labelledby',title.id)}
 if(!hasParent){const back=wrap.querySelector('#modal-back');if(back)back.hidden=true;}
 const focusables=()=>[...dialog.querySelectorAll('button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),a[href],summary,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.hidden&&el.getClientRects().length);
 // The initial animation frame may run after the user has already touched a field.
 // Never steal focus from an active control (that can redirect typing into another field).
 const next=()=>{if(!wrap.isConnected||(dialog.contains(document.activeElement)&&document.activeElement!==dialog))return;if(initial==='auto'){const input=dialog.querySelector('input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled])');if(input?.getClientRects().length){input.focus({preventScroll:true});return;}}(focusables()[0]||dialog).focus({preventScroll:true});};
 dialog.tabIndex=-1;requestAnimationFrame(next);
 dialog.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const nodes=focusables();if(!nodes.length){e.preventDefault();dialog.focus();return;}const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===dialog)){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}});
 wrap.addEventListener('kx:modal-before-close',()=>requestAnimationFrame(()=>{if(opener?.isConnected&&opener.getClientRects().length&&(!document.getElementById('modal-layer')||document.getElementById('modal-layer').contains(opener)))opener.focus({preventScroll:true})}),{once:true});
}
