import {backend} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {esc,humanError,localIsoDate} from '../core/utils.js';
import {openDetail,openForm,confirmDialog,toast,closeModal} from '../ui/components.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {usageWorkspaceContext,workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {profileReceiptCopy as C} from '../i18n/profile-receipt-copy.js';
import {openFinanceContext} from './finance-context.js';

const labels={income:'Ingreso recibido',expense:'Gasto pagado',refund:'Devolución realizada',task:'Actividad',open:'Pendiente',done:'Completado',cancelled:'Anulado'};
const money=(v,c='EUR')=>new Intl.NumberFormat(undefined,{style:'currency',currency:c}).format(Number(v||0)/100);
const modeTitle=(profile,kind)=>kind==='finance'?`Finanzas · ${profile.nombre_publico}`:profile.tipo==='marca'?'Campañas y Embajadores':profile.tipo==='federacion'?'Centro de Temporada':'Centro de Producción';
const receiptRpc=(profile,action,args={},write=false)=>backend[write?'globalWriteRpc':'globalReadRpc']('app_kx_profile_receipts_v1',{p_profile_id:profile.id,p_action:action,...args});
function receiptContext(profile){
 const key=accountContextKey(state.session),id=profile.id;let valid=true;
 const current=()=>valid&&accountContextKey(state.session)===key&&usageWorkspaceContext()?.profileId===id;
 const invalidate=()=>{valid=false;dispose();closeModal();};
 const dispose=()=>{window.removeEventListener(accountContextChanged,invalidate);window.removeEventListener(workspaceIdentityChanged,invalidate);};
 window.addEventListener(accountContextChanged,invalidate);window.addEventListener(workspaceIdentityChanged,invalidate);
 return {current,assert(){if(!current())throw Error(C('changed'));},attach(wrap){wrap.addEventListener('kx:modal-before-close',dispose,{once:true});},dispose};
}
async function openReceiptPolicy(profile,category,refresh,ctx){
 try {
  ctx.assert();const policy=await receiptRpc(profile,'policy',{p_category:category});ctx.assert();
  if(policy.profile_id!==profile.id||!policy.can_write)throw new Error(C('activeRequired'));
  openForm({title:C('template'),subtitle:category==='*'?C('policyNotice'):`${C('category')}: ${category||C('emptyCategory')}`,initial:{...policy,enabled:String(policy.enabled),show_cif:String(policy.show_cif)},fields:[
   {name:'enabled',label:C('manual'),type:'select',options:[{value:'false',label:C('off')},{value:'true',label:C('allowed')}]},
   {name:'series',label:C('series'),required:true,maxLength:16},
   {name:'issuer',label:C('name'),required:true,maxLength:180},
   {name:'cif',label:C('cif'),maxLength:50},
   {name:'show_cif',label:C('showCif'),type:'select',options:[{value:'false',label:C('no')},{value:'true',label:C('yes')}]},
   {name:'address',label:C('address'),maxLength:500},
   {name:'notes',label:C('notes'),type:'textarea',maxLength:1000}
  ],onSubmit:async v=>{ctx.assert();await receiptRpc(profile,'save',{p_category:category,p_payload:{...v,enabled:v.enabled==='true',show_cif:v.show_cif==='true',revision:policy.revision},p_confirm:true},true);if(ctx.current())toast(C('saved'));},formatError:()=>C('error')});
 }catch(e){if(ctx.current())toast(C('error'),'error');}
}
async function openIncomeReceipt(profile,row,refresh,ctx){
 try {
  ctx.assert();const result=await receiptRpc(profile,'preview',{p_operation_id:row.id}), d=result.document;ctx.assert();
  const body=`<article><p><strong>${esc(C('heading'))}</strong></p><p>${esc(C('sourceNotice'))}</p><p>${esc(d.issuer)} ${esc(d.cif||'')}</p><p>${esc(d.address||'')}</p><p>${esc(d.concept)} · ${esc(d.occurred_on)}</p><p>${esc(money(d.amount_minor,d.currency))}</p><p>${esc(d.notes||'')}</p><p>${esc(d.number||C('unnumbered'))}</p>${result.record_state==='cancelled'?`<p class="alert">${esc(C('cancelled'))}</p>`:''}</article>${!result.existing?`<button class="btn btn-primary" data-receipt-issue>${esc(C('confirm'))}</button>`:''}`;
  const m=openDetail({title:C('receipt'),subtitle:profile.nombre_publico,body});
  m.wrap.querySelector('[data-receipt-issue]')?.addEventListener('click',()=>openForm({title:C('issue'),subtitle:C('confirmationNotice'),fields:[],submitText:C('confirm'),onSubmit:async()=>{ctx.assert();await receiptRpc(profile,'issue',{p_operation_id:row.id,p_payload:{revision:result.revision},p_confirm:true},true);if(ctx.current())toast(C('done'));},formatError:()=>C('error')}));
 }catch(e){if(ctx.current())toast(C('error'),'error');}
}
const categories=profile=>profile.tipo==='marca'?[['campaign','Campaña'],['collaboration','Colaboración'],['ambassadors','Embajadores · avanzado'],['attribution','Resultado documentado · avanzado']]:profile.tipo==='federacion'?[['season','Temporada'],['renewal','Renovación de licencias'],['calendar','Calendario federativo'],['sponsorship','Patrocinio']]:[['production','Producción'],['program','Programa'],['access','Accesos y QR'],['partners','Colaboradores']];

export async function openProfileOperations(profile,{kind='finance',offset=0}={}){
 const ctx=receiptContext(profile);
 try{
  const ws=await repos.kombaxProfiles.operationsWorkspace(profile.id,kind,offset),a=ws.access||{},rows=ws.rows||[];
  const canCreate=kind==='finance'?a.write_finance:a.edit_tasks;
  ctx.assert();
  const receiptPolicy=!state.session?.support_mode&&kind==='finance'&&['marca','federacion'].includes(profile.tipo)?await receiptRpc(profile,'policy').catch(()=>null):null;
  const receiptAccess=receiptPolicy?.profile_id===profile.id?receiptPolicy:null;
  ctx.assert();
  const body=`<div class="kx-profile-operations"><p>${kind==='finance'?'Registro administrativo de ingresos recibidos, gastos y devoluciones. No inicia cobros ni sustituye facturas fiscales. Los movimientos de Stripe se consultan por separado.':'Planifica tareas, responsables y entregables en las notas; registra resultados observados sin atribución automática de ventas. La publicación y la venta se gestionan en sus módulos autorizados.'}</p>
   ${!a.active_service?'<div class="alert">Para crear actividad necesitas verificación y el servicio correspondiente. Puedes consultar el historial autorizado y anular registros existentes.</div>':''}
   ${kind==='finance'?`<div class="kx-brand-metrics">${(ws.totals||[]).map(x=>`<article class="kx-brand-metric"><span>${esc(x.currency)} · movimientos registrados</span><strong>${esc(money(Number(x.income_minor)-Number(x.expense_minor)-Number(x.refund_minor),x.currency))}</strong><small>Ingresos ${esc(money(x.income_minor,x.currency))} · gastos ${esc(money(x.expense_minor,x.currency))} · devoluciones ${esc(money(x.refund_minor,x.currency))}</small></article>`).join('')||'<p>Sin movimientos registrados.</p>'}</div>`:''}
   <div class="row-actions">${canCreate?`<button class="btn btn-primary" data-ops-new>${kind==='finance'?'Registrar movimiento':'Crear actividad'}</button>`:''}${kind==='finance'&&profile.tipo==='federacion'?'<button class="btn btn-ghost" data-ops-stripe>Historial de cobros y Stripe</button>':''}${receiptAccess?.can_write?`<button class="btn btn-ghost" data-receipt-policy>${esc(C('template'))}</button>`:''}<button class="btn btn-ghost" data-ops-export>Descargar esta página CSV</button></div>
   <details open><summary>${rows.length?`${offset+1}–${offset+rows.length} de ${Number(ws.total)||0} registros`:'Sin registros'}</summary><div class="kx-brand-proposal-list">${rows.map(r=>`<article class="kx-brand-proposal-card"><div><small>${esc(labels[r.kind])} · ${esc(labels[r.state])} · ${esc(r.occurred_on)}</small><strong>${esc(r.title)}</strong><small>${esc(r.category)}${r.due_on?` · fecha límite ${esc(r.due_on)}`:''}${r.kind!=='task'?` · ${esc(money(r.amount_minor,r.currency))}`:''}</small><p style="white-space:pre-wrap">${esc(r.notes)}</p></div><div class="row-actions">${receiptAccess&&r.kind==='income'?`<button class="btn btn-ghost" data-receipt-view="${esc(r.id)}">${esc(C('receipt'))}</button>${receiptAccess.can_write?`<button class="btn btn-ghost" data-receipt-category="${esc(r.id)}">${esc(C('categoryTemplate'))}</button>`:''}`:''}${r.state!=='cancelled'?`${r.kind==='task'&&canCreate?`<button class="btn btn-ghost" data-ops-state="${r.state==='open'?'done':'open'}" data-id="${esc(r.id)}">${r.state==='open'?'Completar':'Reabrir'}</button>`:''}<button class="btn btn-ghost" data-ops-state="cancelled" data-id="${esc(r.id)}">Anular</button>`:''}</div></article>`).join('')||'<p>No hay registros en este espacio.</p>'}</div></details>
   <div class="row-actions">${offset>0?'<button class="btn btn-ghost" data-ops-prev>10 anteriores</button>':''}${offset+rows.length<ws.total?'<button class="btn btn-ghost" data-ops-next>10 siguientes</button>':''}</div><div data-ops-error role="alert"></div></div>`;
  const modal=openDetail({title:modeTitle(profile,kind),subtitle:profile.nombre_publico,width:'960px',body});
  ctx.attach(modal.wrap);const refresh=()=>{if(ctx.current())openProfileOperations(profile,{kind,offset});};
  modal.wrap.querySelector('[data-receipt-policy]')?.addEventListener('click',()=>openReceiptPolicy(profile,'*',refresh,ctx));
  modal.wrap.querySelectorAll('[data-receipt-view]').forEach(b=>b.addEventListener('click',()=>openIncomeReceipt(profile,rows.find(r=>r.id===b.dataset.receiptView),refresh,ctx)));
  modal.wrap.querySelectorAll('[data-receipt-category]').forEach(b=>b.addEventListener('click',()=>openReceiptPolicy(profile,rows.find(r=>r.id===b.dataset.receiptCategory).category,refresh,ctx)));
  modal.wrap.querySelector('[data-ops-prev]')?.addEventListener('click',()=>openProfileOperations(profile,{kind,offset:Math.max(0,offset-10)}));
  modal.wrap.querySelector('[data-ops-next]')?.addEventListener('click',()=>openProfileOperations(profile,{kind,offset:offset+10}));
  modal.wrap.querySelector('[data-ops-stripe]')?.addEventListener('click',()=>openFinanceContext({subjectType:'federation',subjectId:profile.id,title:'Cobros de Federación'}));
  modal.wrap.querySelector('[data-ops-new]')?.addEventListener('click',()=>openForm({title:kind==='finance'?'Registrar movimiento recibido o pagado':'Preparar actividad',subtitle:'Solo para esta identidad. Las notas son privadas.',fields:[
   ...(kind==='finance'?[{name:'kind',label:'Tipo',type:'select',required:true,options:['income','expense','refund'].map(value=>({value,label:labels[value]}))},{name:'amount',label:'Importe',type:'number',min:0.01,step:0.01,required:true},{name:'currency',label:'Moneda',type:'select',options:['EUR','USD','GBP'].map(value=>({value,label:value}))}]:[]),
   {name:'title',label:'Concepto o actividad',required:true,minLength:2,maxLength:180},
   {name:'category',label:kind==='finance'?'Categoría':'Tipo de actividad',...(kind==='tasks'?{type:'select',options:categories(profile).filter(([v])=>a.advanced||!['ambassadors','attribution'].includes(v)).map(([value,label])=>({value,label}))}:{maxLength:80})},
   {name:'occurred_on',label:kind==='finance'?'Fecha del movimiento':'Fecha de planificación',type:'date',required:true,value:localIsoDate()},
   ...(kind==='tasks'?[{name:'due_on',label:'Fecha límite',type:'date'}]:[]),
   {name:'notes',label:kind==='tasks'?'Objetivo, responsable, entregables y resultado observado':'Referencia y notas',type:'textarea',rows:4,full:true,maxLength:2000}
  ],submitText:'Guardar',onSubmit:async v=>{
   ctx.assert();const amount=kind==='finance'?Number(v.amount)*100:0;
   if(!Number.isFinite(amount)||Math.abs(amount-Math.round(amount))>0.000001)throw new Error('El importe debe tener como máximo dos decimales.');
   await repos.kombaxProfiles.operationsMutate('operation.create',{profile_id:profile.id,...v,kind:kind==='tasks'?'task':v.kind,amount_minor:Math.round(amount)});
   if(!ctx.current())return;toast('Registro guardado');setTimeout(()=>{if(ctx.current())openProfileOperations(profile,{kind,offset:0});},350);
  }}));
  modal.wrap.querySelectorAll('[data-ops-state]').forEach(b=>b.addEventListener('click',()=>confirmDialog('Actualizar registro','Se conserva el registro y su trazabilidad. No modifica pagos ni entradas de Stripe.',async()=>{
   try{ctx.assert();await repos.kombaxProfiles.operationsMutate('operation.state',{profile_id:profile.id,id:b.dataset.id,state:b.dataset.opsState});toast('Registro actualizado');setTimeout(refresh,350);}catch(e){toast(humanError(e),'error');setTimeout(refresh,350);}
  },{confirmText:'Confirmar'})));
  modal.wrap.querySelector('[data-ops-export]')?.addEventListener('click',()=>{
   if(!ctx.current())return;const safe=v=>`"${String(v??'').replace(/^[=+@-]/,"'").replaceAll('"','""')}"`;
   const csv=[['fecha','concepto','tipo','estado','importe_centimos','moneda','categoria','notas'],...rows.map(r=>[r.occurred_on,r.title,r.kind,r.state,r.amount_minor,r.currency,r.category,r.notes])].map(r=>r.map(safe).join(';')).join('\r\n');
   const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=`KOMBAX_${kind}_${profile.id}_${offset}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
 }catch(e){if(ctx.current())toast(humanError(e),'error');ctx.dispose();}
}
