import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { financeNavigationView, financeTabs, showPendingFinance } from '../web/js/modules/finance-navigation-layout.js';
const module=new URL('../web/js/modules/finance-premium.js',import.meta.url);
let html='',styles=false, mutations=0, reports=false, methods=0, recorded=0,guide=0,download=0,pending=2,qa=0;
const calls=[];let listeners=new Map();
const state={session:{club_id:'club-ficticio',rol:'direccion',roles:['direccion'],active_club_role:true}};
const byId=id=>new RegExp('id="'+id+'"').test(html);
const fake=(key,ds={})=>({dataset:ds,addEventListener(ev,fn){listeners.set(key+':'+ev,fn);}});
const document={
 getElementById(id){if(id==='fv2-css')return styles?{}:null;return byId(id)?fake(id):null;},
 createElement(){return {};},
 head:{appendChild(){styles=true;}},
 querySelector(s){return s==='[data-kx-payments-center]'&&html.includes('data-kx-payments-center')?{}:null;},
 querySelectorAll(s){return s==='[data-tab]'?[...html.matchAll(/data-tab="([^"]+)"/g)].map(x=>fake('tab:'+x[1],{tab:x[1]})):[];}
};
const again=()=>new Promise(r=>setTimeout(r,15));
const click=async key=>{const h=listeners.get(key+':click');assert.ok(h,'listener '+key);await h({});await again();};
const safe=s=>String(s??'').replaceAll('<','&lt;').replaceAll('>','&gt;');
const noWrite=()=>{mutations++;throw Error('Money/API write blocked by fixture');};
const paymentHtml='<section data-kx-payments-center><h2>Tarjeta, SEPA y presencial</h2><button data-kx-connect>Stripe</button><button data-kx-payments-guide>Guía</button><button data-kx-payments-assist>Assist</button></section>';
const services={
 './billing-documents.js':{billingDocButton:()=>'',billingReviewButton:()=>'',bindBillingDocs(){}},
 '../core/private-finance-pdf.js':{financePdf:noWrite},
 '../core/finance-report-formats.js':{executiveReportInput:noWrite},
 '../i18n/finance-report-formats-copy.js':{financeReportFormatCopy:k=>k},
 '../i18n/finance-expenses-copy.js':{financeExpenseCopy:k=>k},
 '../core/account-context.js':{accountContextKey:s=>JSON.stringify(s),accountContextChanged:'kombax-account-context-changed'},
 './finance-expenses.js':{expenseButton:()=>'',bindExpenseButton(){},openFinanceReportPreview(){}},
 '../core/tester-fixes-r337.js':{chargeDisplayAmounts:r=>r},
 '../core/kombax-quick-access.js':{canUseClubChargeShortcut:()=>false},
 './historical-finance.js':{openHistoricalFinance(){recorded++;}},
 '../i18n/index.js':{getLocale:()=> 'es',t:k=>k==='payments.openCenter'?'Gestionar cobros':k==='payments.title'?'Métodos de cobro':k},
 '../i18n/legacy-runtime.js':{localizeSystemText:text=>text},
 '../i18n/formatters.js':{localeTag:()=> 'es-ES'},
 '../core/backend.js':{backend:{select:async()=>[],readRpc:async(n,p)=>{calls.push([n,p]);if(n.includes('flags'))return{finance_v2_enabled:true,finance_dashboard_v2_enabled:true,finance_reports_enabled:true};if(n.includes('dashboard'))return{analytics_version:150,summary:{},pending_validation:pending,rows:[],months:[],aging:[],total_rows:0};if(n.includes('integrity'))return{blocking:0,warnings:1};if(n.includes('explorer'))return {rows:[],total:0};return null;},mutate:noWrite,invokeFunction:noWrite}},
 '../core/repositories.js':{repos:{payments:{paymentMethodsStatus:async()=>({status:'active',payouts_enabled:true})},finance:{validate:noWrite}}},
 '../core/state.js':{state},
 '../core/permissions.js':{has:()=>state.session.rol==='direccion'},
 '../core/utils.js':{esc:safe,money:v=>String(v),dateFmt:v=>String(v),isoDate:()=> '2026-01-01'},
 '../ui/components.js':{pageHeader:(title,desc,acts)=>'<header>'+title+desc+acts+'</header>',card:(t,b)=>'<section>'+t+b+'</section>',table:()=>'<table></table>',empty:(t)=>'<div>'+t+'</div>',badge:s=>s,openForm(){},openDetail(){},closeModal(){},toast(){},setError(e){throw e;},setMainHtml(s){html=s;listeners=new Map();}},
 './finance.js':{openReceipt(){}},
 './payments-center.js':{paymentCenterSummaryHtml:()=>paymentHtml,bindPaymentCenter(){methods++;}},
 './finance-guide.js':{openFinanceGuide(){guide++;},downloadFinanceGuide(){download++;}},
 './finance-navigation-layout.js':{financeNavigationView,financeTabs,showPendingFinance},
};
const cx=vm.createContext({document,Intl,Date,Number,console,URL,Blob,setTimeout});
const m=new vm.SourceTextModule(await fs.readFile(module,'utf8'),{context:cx});
await m.link(async spec=>{const exports=services[spec];assert.ok(exports,'stub '+spec);return new vm.SyntheticModule(Object.keys(exports),function(){for(const [k,v] of Object.entries(exports))this.setExport(k,v);},{context:cx});});await m.evaluate();
await m.namespace.renderFinancePremium();
assert.equal((html.match(/<strong>Métodos de cobro<\/strong>/g)||[]).length,1);
assert.ok(byId('quick-register-payment')&&byId('new-charge')&&!byId('new-rule')&&!byId('report')&&!html.includes('data-kx-payments-center'));
assert.equal((html.match(/pagos por validar/g)||[]).length,1);
await click('quick-register-payment');
assert.match(html,/Elige un cargo pendiente/);
assert.ok(calls.some(([n,p])=>n.includes('dashboard')&&p.p_estado==='pendiente_abierto'&&p.p_anio===null&&p.p_offset===0));
assert.equal(mutations,0,'quick payment only selects the read-only list');
await click('pending');
assert.ok(byId('finance-history-entry')&&!byId('new-charge')&&html.includes('Integridad financiera'));
assert.ok(calls.some(([n,p])=>n.includes('explorer')&&p.p_kind==='pagos'&&p.p_status==='pendiente'&&p.p_offset===0));
await click('finance-history-entry');assert.equal(recorded,1);
await click('tab:methods');assert.ok(html.includes('data-kx-payments-center'));assert.equal(methods,1);
assert.ok(html.includes('data-kx-connect')&&html.includes('data-kx-payments-guide')&&html.includes('data-kx-payments-assist'));
await click('tab:reports');assert.ok(byId('report-current')&&byId('report-new')&&byId('export')&&!byId('report')&&!html.includes('Integridad financiera'));
await click('finance-guide-canonical');await click('finance-guide-download');assert.equal(guide,1);assert.equal(download,1);
assert.ok(html.includes('href="#guides"')&&html.includes('href="#support"')&&html.includes('href="#consulting"'));
await click('tab:automations');assert.ok(byId('new-rule')&&!byId('new-charge'));assert.match(html,/Reglas de cargos/);assert.match(html,/Nueva regla de cargos/);
await click('tab:charges');assert.ok(byId('new-charge'));
state.session.rol='coordinacion';pending=0;await m.namespace.renderFinancePremium();
assert.ok(!byId('new-charge')&&!byId('quick-register-payment')&&!byId('pending'));
await click('tab:payments');assert.ok(!byId('finance-history-entry'));
assert.match(financeTabs('summary'),/Día a día/);assert.match(financeTabs('summary'),/Herramientas/);assert.match(financeTabs('summary'),/fv2-tab-summary[^>]+aria-current/);
assert.equal(mutations,0);
console.log('PASS: layout, pending filter, 7 tab routes, permission gates, guides, methods and help; no financial writes.');

