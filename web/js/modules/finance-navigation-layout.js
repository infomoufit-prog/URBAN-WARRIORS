import {featureIcon,icon} from '../ui/icons.js';
import {esc} from '../core/utils.js';
import { localizeSystemText } from '../i18n/legacy-runtime.js';
// Presentation only: does not call financial APIs, modify roles or trigger payment actions.
export function financeNavigationView(tab, {canCharge=false, canRegisterPayment=false, canHistorical=false, pending=0, locale='es'}={}){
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
 if(canRegisterPayment&&['summary','charges'].includes(tab))actions.push(button('quick-register-payment',lang('Registrar cobro','Record payment'),'btn-primary','wallet'));
 if(canCharge&&['summary','charges'].includes(tab))actions.push(button('new-charge',lang('Nuevo cargo pendiente','New charge (unpaid)'),canRegisterPayment?'btn-ghost':'btn-primary','plus'));
 if(tab==='automations')actions.push(button('new-rule',lang('Nueva regla de cargos','New charge rule'),'btn-primary','plus'));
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


const financeNavSections=[
 ['summary','Resumen','Overview','Saldos y actividad','Balances and activity','identity'],
 ['charges','Cargos','Charges','Cuotas y cargos','Fees and charges','payments'],
 ['payments','Pagos','Payments','Revisar y validar','Review and validate','guidance'],
 ['receipts','Recibos','Receipts','Justificantes','Payment receipts','federation'],
 ['methods','Métodos de cobro','Payment methods','Tarjeta y domiciliación','Cards and direct debit','device'],
 ['automations','Reglas de cargos','Charge rules','Programa cuotas y cargos','Schedule fees and charges','arena'],
 ['reports','Informes','Reports','PDF y exportación','PDFs and exports','professional']
];
export function financeTabs(active,locale='es'){
 const key=String(locale).split('-')[0];
 const local=(es,en)=>{const translated=localizeSystemText(es,key);return key==='es'||translated!==es?translated:en;};
 const buttons=financeNavSections.map(([id,es,en,hintEs,hintEn,glyph])=>`<button type="button" class="fv2-nav-tile${active===id?' active':''}" id="fv2-tab-${id}" data-tab="${id}" ${active===id?'aria-current="page"':''}><span class="fv2-nav-glyph" aria-hidden="true">${featureIcon(glyph,{size:30})}</span><span class="fv2-nav-label"><strong>${esc(local(es,en))}</strong><small>${esc(local(hintEs,hintEn))}</small></span></button>`);
 const groups=[
  [local('Día a día','Day to day'),buttons.slice(0,4)],
  [local('Herramientas','Tools'),buttons.slice(4)]
 ];
 return `<nav class="fv2-tabs fv2-nav-board" aria-label="${esc(local('Secciones de Finanzas','Finance sections'))}">${groups.map(([label,rows])=>`<div class="fv2-nav-group" role="group" aria-label="${esc(label)}"><span class="fv2-nav-group-label" aria-hidden="true">${esc(label)}</span><div class="fv2-nav-grid">${rows.join('')}</div></div>`).join('')}</nav>`;
}
