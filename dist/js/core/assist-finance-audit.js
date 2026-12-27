// Read and internal bookkeeping only. Native scoped RPCs, no payment-provider calls.
import {client} from './backend.js';
import {releaseReady} from './release-readiness.js';
import {accountContextKey} from './account-context.js';
import {budgetScope,budgetProjection,budgetMinorInput} from './annual-cash-budget-model.js';
import {manualFinanceQuery,manualFinanceProjection} from './manual-finance-projection-model.js';
import {financeDashboardArgs,quotaSummary} from './assist-grounded.js';
import {brandFinanceProjection} from './brand-finance.js';
const uuid=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const bad=()=>{throw Error('KX_ASSIST_FINANCE_AUDIT_INVALID');};
const deny=()=>{throw Error('KX_ASSIST_FINANCE_AUDIT_DENIED');};
const changed=()=>{throw Error('KX_ASSIST_FINANCE_AUDIT_CHANGED');};
const text=(v,max=200,min=1)=>{const s=String(v??'').trim();if(s.length<min||s.length>max||/[\u0000-\u001f\u007f]/.test(s))bad();return s;};
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)bad();return v;};
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const period=y=>{if(!Number.isInteger(y)||y<2000||y>2099)bad();return {from:y+'-01-01',to:y+'-12-31'};};
const majorMinor=(value,{signed=false}={})=>{const s=String(value??'');if(!(signed?/^-?\d{1,15}(?:\.\d{1,2})?$/:/^\d{1,15}(?:\.\d{1,2})?$/).test(s))bad();const neg=s.startsWith('-'),[w,d='']=s.replace(/^-?/, '').split('.');const n=BigInt(w)*100n+BigInt(d.padEnd(2,'0'));return neg?-n:n;};
const count=(v)=>Number.isSafeInteger(v)&&v>=0;
const id=v=>typeof v==='string'&&uuid.test(v);
const stable=v=>JSON.stringify(v,(_k,x)=>typeof x==='bigint'?x.toString():x);
const READ_ROLES=['direccion','economia','secretaria'],WRITE_ROLES=['direccion','economia'];
export function financeAuditScope({session,workspace,tenantRef}={}){
 if(!session?.id||session.support_mode||session.platform_legal_required||session.birth_date_required||['platform-admin','owner-support'].includes(session.scope)||session.active_club_role&&session.active_club_role!==session.rol)return null;
 const cid=String(session.club_id||'');
 if(cid){if(!id(cid)||tenantRef!=='club:'+cid||session.scope==='kombax'||![...READ_ROLES,'alumno','familia'].includes(session.rol))return null;return {kind:'club',club:cid,subject:cid,actor:session.id,role:session.rol,key:accountContextKey(session),manage:READ_ROLES.includes(session.rol),write:WRITE_ROLES.includes(session.rol),name:String(session.club?.nombre||'KOMBAX')};}
 if(session.scope!=='kombax'||!id(workspace?.profileId)||tenantRef!=='profile:'+workspace.profileId||!['marca','federacion'].includes(workspace.type)||workspace.verified!==true||!workspace.modules?.includes('organization_finance'))return null;
 return {kind:workspace.type,subject:workspace.profileId,actor:session.id,role:workspace.type,key:accountContextKey(session),manage:true,write:true,name:String(workspace.name||'KOMBAX')};
}
export function assistFinanceAuditIntent(question,context={}){
 const q=String(question??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/^[¿¡]+|[!?]+$/g,'');
 if(!q||q.length>500||/\b(?:no|nunca|y luego|despues|tambien|borra|elimina|anula|devuelve|reembolsa|oculta|transfiere|paga|enviar|publicar|sif)\b/.test(q))return null;
 const year=[...new Set(q.match(/\b20\d\d\b/g)||[])];if(year.length>1)return null;
 const y=year.length?Number(year[0]):null,s=q.replace(/ (?:en|de|del|para) 20\d\d\b/g,'');
 // Existing exact first/oldest/latest charge and CP receipt paths are not shadowed.
 if(/\b(?:primer|primero|ultimo|ultima|mas antiguo|mas reciente|first|last|latest|oldest|cp-\d+|kx-[0-9a-f]{32})\b/.test(s))return null;
 if(/^(?:registra|registrar|anota|anotar|crea|crear|prepara) (?:un )?gasto interno(?: ya pagado)?(?: del club)?$/.test(s))return {kind:'expenseWrite',year:y};
 if(/^(?:edita|editar|actualiza|actualizar|crea|crear|prepara) (?:el |un )?presupuesto(?: anual)?$/.test(s))return {kind:'budget',edit:true,year:y};
 if(/^(?:muestra(?:me)?|consulta(?:me)?|ver|revisa|lista(?:do de)?) (?:el |los |las |mis |nuestros )?(?:presupuesto(?: anual)?|presupuesto del club)$/.test(s))return {kind:'budget',year:y};
 if(/^(?:muestra(?:me)?|consulta(?:me)?|ver|revisa|lista(?:do de)?) (?:los |las |mis )?(?:gastos|gastos internos|gastos pagados)(?: del club)?$/.test(s))return {kind:'expenses',year:y};
 if(/^(?:concilia|conciliar|revisa|consulta|muestra(?:me)?|ver|lista(?:do de)?) (?:las |los )?(?:transferencias(?: pendientes| confirmadas)?|conciliacion(?: manual)?)(?: del club)?$/.test(s))return {kind:'reconciliation',state:/confirmadas/.test(s)?'paid':'open',year:null};
 if(/^(?:muestra(?:me)?|consulta(?:me)?|ver|revisa|lista(?:do de)?) (?:los |las |mis )?(?:pagos|cobros)(?: confirmados| pagados| pendientes| rechazados| validados)?(?: del club)?$/.test(s))return {kind:'payments',state:/pendientes/.test(s)?'pendiente':/rechazados/.test(s)?'rechazado':/confirmados|pagados|validados/.test(s)?'validado':null,year:y};
 if(/^(?:muestra(?:me)?|consulta(?:me)?|ver|revisa|lista(?:do de)?) (?:los |mis )?recibos(?: del club| emitidos)?$/.test(s))return {kind:'receipts',year:null};
 if(/^(?:prepara|preparar|crea|crear|emite|emitir|genera|generar) (?:un |una |el |la )?(?:recibo|factura)(?: de cuota| de un alumno| del alumno| no fiscal)?$/.test(s))return {kind:'billing',documentKind:/factura/.test(s)?'invoice':'receipt',year:null};
 if(/^(?:muestra(?:me)?|consulta(?:me)?|ver|revisa|lista(?:do de)?) (?:los |mis )?informes(?: guardados| financieros| del club)?$/.test(s))return {kind:'reports',year:null};
 if(/^(?:muestra(?:me)?|consulta(?:me)?|ver|revisa) (?:la |el )?(?:tesoreria|finanzas completas|resumen financiero completo|balance completo)(?: del club)?$/.test(s))return {kind:'treasury',year:y};
 return null;
}
const allowedRPC=new Set(['app_kx_assist_charge_read_v1','app_runtime_contract_v160','app_mutate_v160','app_finance_v2_explorer_v155','app_finance_v2_flags_v143','app_finance_v2_dashboard_v150','app_kx_manual_finance_projection_v1','app_kx_collection_list_v1','app_kx_counter_sales_list_r282','app_kx_collection_mine_v1','app_kx_collection_receipts_v1','app_kx_manual_reconciliation_v1','app_kx_collection_action_v1','app_kx_counter_transfer_verify_r282','app_kx_annual_cash_budget_v1','app_kx_annual_cash_budget_save_v1','app_kx_finance_expenses_v1','app_kx_finance_expenses_flex_v1','app_kx_finance_internal_expense_v1','app_kx_org_finance_v1','app_kx_billing_doc_preview_v1','app_kx_billing_doc_receipt_issue_v1','app_kx_billing_doc_invoice_draft_v1','app_kx_billing_doc_receipt_snapshot_v1','app_finance_v2_report_payload_v145']);
export async function financeAuditRPC(scope,name,args,assertCurrent){
 if(!allowedRPC.has(name))deny();assertCurrent();if(client.session?.user?.id!==scope.actor||!client.session.access_token)deny();
 await client.fresh();assertCurrent();if(client.session?.user?.id!==scope.actor||!client.session.access_token)deny();
 const token=client.session.access_token,verify=()=>{assertCurrent();if(client.session?.user?.id!==scope.actor||client.session?.access_token!==token)deny();};
 const response=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 verify();if(!response.ok){let error='KX_ASSIST_FINANCE_AUDIT_RPC';try{const data=await response.json();if(data?.message==='FINANCE_TRANSFER_REFERENCE_ALREADY_USED')error=data.message;}catch{}verify();throw Error(error);}
 const result=await response.json();verify();return result;
}
const page=(raw,limit,offset)=>{if(!raw||!count(raw.total)||!Array.isArray(raw.rows)||raw.rows.length!==Math.min(limit,Math.max(0,raw.total-offset)))bad();return raw;};
const projectionRow=(r,scope,kind)=>{
 if(!id(r?.id)||r.club_id!==scope.club||r.lifecycle_estado!=='active')bad();
 if(kind==='pagos'){if(!['pendiente','validado','rechazado'].includes(r.estado_validacion))bad();return {id:r.id,amount:majorMinor(r.importe),status:r.estado_validacion,date:date(r.fecha),concept:text(r.cuota_concepto,500),method:text(r.metodo,40),canValidate:r.can_validate===true};}
 if(kind==='cuotas'){if(!['pendiente','parcialmente_pagada','pagada','anulada','exenta','vencida'].includes(r.estado))bad();return {id:r.id,amount:majorMinor(r.importe),status:r.estado,date:date(r.vencimiento),concept:text(r.concepto_publico||r.concepto,500)};}
 if(kind==='recibos'){if(!Number.isFinite(Date.parse(r.emitido_en)))bad();return {id:r.id,amount:majorMinor(r.importe),status:r.anulado_en?'void':'issued',date:r.emitido_en,concept:text(r.concepto,500),number:text(r.numero,60)};}
 if(kind==='informes'){if(!Number.isFinite(Date.parse(r.generado_en)))bad();return {id:r.id,number:text(r.identificador,120),concept:text(r.titulo,500),date:r.generado_en,version:r.version,status:r.archivo_path?'ready':'pending'};}
 bad();
};
const ownOneoff=(r,scope)=>{if(!id(r?.id)||r.club_id!==scope.club||!Number.isSafeInteger(r.amount_minor)||r.amount_minor<=0||!['pending','scheduled','overdue','paid','reported','cancelled','provider_review','provider_processing'].includes(r.state)||typeof r.demo!=='boolean')bad();return {id:r.id,concept:text(r.concept,200),amount:BigInt(r.amount_minor),status:r.state,date:date(r.due_on),demo:r.demo};};
export function createFinanceAuditAdapter(scope,{assertCurrent,transport=financeAuditRPC}={}){
 if(!scope||typeof assertCurrent!=='function')deny();
 let expenseAttempt=null,budgetAttempt=null,documentAttempt=null,transferAttempt=null,paymentAttempt=null;
 const call=async(name,args)=>{assertCurrent();const ret=await transport(scope,name,args,assertCurrent);assertCurrent();return ret;};
 const manage=()=>{if(scope.kind!=='club'||!scope.manage)deny();},write=()=>{if(scope.kind!=='club'||!scope.write)deny();};
 const flag=k=>{if(!releaseReady(k))deny();};
 const explorer=async(kind,{status=null,offset=0,limit=20,year=null}={})=>{
  manage();if(!['cuotas','pagos','recibos','informes'].includes(kind)||!Number.isInteger(offset)||offset<0||offset>100000||!Number.isInteger(limit)||limit<5||limit>50)bad();
  const filters=year==null?{}:{year:Number(year)};if(year!=null&&(!Number.isInteger(filters.year)||filters.year<2000||filters.year>2099||!['pagos','recibos'].includes(kind)))bad();
  const raw=page(await call('app_finance_v2_explorer_v155',{p_club_id:scope.club,p_kind:kind,p_query:null,p_status:status,p_scope:'active',p_limit:limit,p_offset:offset,p_filters:filters}),limit,offset);
  if(raw.kind!==kind||raw.scope!=='active'||raw.offset!==offset||raw.limit!==limit||raw.status!==(status||'')||year!=null&&Number(raw.filters?.year)!==Number(year))bad();
  return {rows:raw.rows.map(r=>projectionRow(r,scope,kind)),total:raw.total,offset,limit,status};
 };
 const additional=async({year,offset=0,limit=20})=>{manage();flag('manualFinanceProjection');const range=period(year),query=manualFinanceQuery({club:scope.club,...range,offset,limit});return manualFinanceProjection(query,await call('app_kx_manual_finance_projection_v1',{p_club:scope.club,p_from:query.from,p_to:query.to,p_limit:limit,p_offset:offset}));};
 const payments=async({state=null,year,offset=0})=>{
  if(scope.kind!=='club')deny();
  if(!scope.manage){if(scope.role!=='alumno')deny();flag('oneoffCollections');const raw=await call('app_kx_collection_mine_v1',{p_club_id:scope.club});if(!Array.isArray(raw)||raw.length>200)bad();return {own:true,rows:raw.map(r=>ownOneoff(r,scope)),limit:200};}
  if(state!==null&&!['validado','pendiente','rechazado'].includes(state))bad();
  const dues=await explorer('pagos',{status:state,offset,year});
  // Source 1 is active quota payments, filtered by status; source 2 contains only
  // validated additional income in its selected period. They are never added twice.
  let extra=null,extraUnavailable=false;
  if(state===null||state==='validado'){try{extra=await additional({year,offset});}catch{assertCurrent();extraUnavailable=true;}}
  let pending=null,pendingUnavailable=false;
  if(state===null||state==='pendiente'){try{flag('oneoffCollections');const raw=await call('app_kx_collection_list_v1',{p_club_id:scope.club});if(!Array.isArray(raw)||raw.length>200)bad();pending={rows:raw.map(r=>ownOneoff(r,scope)).filter(r=>r.status!=='paid'&&r.status!=='cancelled'),limit:200};}catch{assertCurrent();pendingUnavailable=true;}}
  return {dues,extra,extraUnavailable,pending,pendingUnavailable};
 };
 const findPayment=async target=>{for(let offset=0;offset<1000;offset+=50){const p=await explorer('pagos',{limit:50,offset}),found=p.rows.find(r=>r.id===target.id);if(found)return found;if(offset+50>=p.total)return null;}return null;};
 const validateQuotaPayment=async(target,confirmed)=>{
  manage();if(confirmed!==true||!target||!id(target.id)||target.status!=='pendiente'||!target.canValidate||!['cash','efectivo','transferencia','bizum','otro','bank_transfer'].includes(target.method))deny();
  const key=stable([target.id,target.amount,target.method,target.date,target.concept]);if(paymentAttempt&&paymentAttempt.key!==key)deny();
  const p=await findPayment(target);if(!p||p.amount!==target.amount||p.method!==target.method||p.date!==target.date||p.concept!==target.concept)changed();
  if(p.status==='validado'){if(paymentAttempt?.key===key){paymentAttempt=null;return p;}changed();}
  if(p.status!=='pendiente'||!p.canValidate)changed();
  const cfg=window.UW_CONFIG?.release,c=await call('app_runtime_contract_v160',{p_club_id:scope.club}),ops=new Set(Array.isArray(c?.operations)?c.operations:[]);
  if(!cfg||c?.ok!==true||c.write_ready!==true||c.backend_version!==cfg.backendVersion||Number(c.schema_epoch)!==Number(cfg.schemaEpoch)||c.mutation_endpoint!==cfg.mutationEndpoint||c.mutation_endpoint!=='app_mutate_v160'||!ops.has('pago.validar')||(cfg.requiredOperations||[]).some(op=>!ops.has(op)))deny();
  if(!paymentAttempt)paymentAttempt={key,request:crypto.randomUUID()};
  const out=await call('app_mutate_v160',{p_operation:'pago.validar',p_payload:{club_id:scope.club,pago_id:target.id,decision:'validado',motivo:null},p_request_id:paymentAttempt.request});
  if(out?.ok!==true||out.operation!=='pago.validar'||out.request_id!==paymentAttempt.request||out.backend_version!==cfg.backendVersion)changed();
  const saved=await findPayment(target);if(!saved||saved.status!=='validado'||saved.amount!==target.amount||saved.date!==target.date||saved.method!==target.method)changed();paymentAttempt=null;return saved;
 };
 const receipts=async({offset=0}={})=>{
  manage();const dues=await explorer('recibos',{status:'activo',offset});
  let extra=null,extraUnavailable=false;
  try{flag('oneoffCollections');const raw=page(await call('app_kx_collection_receipts_v1',{p_club_id:scope.club,p_query:null,p_limit:20,p_offset:offset}),20,offset);
   extra={total:raw.total,offset,limit:20,rows:raw.rows.map(r=>{if(!id(r.id)||r.state!=='paid'||!Number.isFinite(Date.parse(r.receipt_at))||!Number.isSafeInteger(r.amount_minor)||r.amount_minor<=0||! /^(?:DEMO-)?CP-\d{8,20}$/.test(r.receipt_no)||r.demo!==r.receipt_no.startsWith('DEMO-'))bad();return {id:r.id,number:r.receipt_no,concept:text(r.concept,200),amount:BigInt(r.amount_minor),date:r.receipt_at,status:'issued',demo:r.demo};})};
  }catch{assertCurrent();extraUnavailable=true;}
  return {dues,extra,extraUnavailable};
 };
 const recon=async({state='open',offset=0,limit=20}={})=>{
  manage();flag('manualReconciliation');if(!['open','paid','all'].includes(state)||!Number.isInteger(offset)||offset<0||offset>100000||!Number.isInteger(limit)||limit<1||limit>200)bad();
  const raw=page(await call('app_kx_manual_reconciliation_v1',{p_club:scope.club,p_state:state,p_limit:limit,p_offset:offset}),limit,offset);
  if(raw.club_id!==scope.club||raw.basis!=='manual_transfer_reconciliation'||raw.state!==state)bad();
  return {state,offset,limit,total:raw.total,rows:raw.rows.map(r=>{
   if(!id(r.id)||!['oneoff','counter'].includes(r.source)||!['pending','reported','paid'].includes(r.status)||!['pending','scheduled','overdue','paid'].includes(r.due_status)||(r.status==='paid')!==(r.due_status==='paid')||state==='open'&&r.status==='paid'||state==='paid'&&r.status!=='paid'||r.source==='counter'&&r.status==='reported'||!Number.isSafeInteger(Number(r.amount_minor))||Number(r.amount_minor)<=0)bad();
   return {id:r.id,source:r.source,amount:Number(r.amount_minor),status:r.status,dueStatus:r.due_status,concept:text(r.concept,500),date:r.created_at,declared:r.declared_reference??null,confirmed:r.confirmed_reference??null,paidAt:r.paid_at??null};
  })};
 };
 const findRecon=async target=>{for(let offset=0;offset<1000;offset+=200){const p=await recon({state:'all',offset,limit:200}),found=p.rows.find(r=>r.id===target.id&&r.source===target.source);if(found)return found;if(offset+200>=p.total)return null;}return null;};
 const confirmTransfer=async(target,reference,affirmed)=>{
  manage();if(affirmed!==true||!target||!id(target.id)||!['oneoff','counter'].includes(target.source)||!['pending','reported'].includes(target.status)||target.dueStatus==='scheduled')deny();
  // Target must come from the UI's exact native result. Fixed key permits safe
  // same-reference verification after an uncertain response, never a new payment.
  const ref=text(reference,120,3),fingerprint=stable([target.id,target.source,target.amount,target.status,target.dueStatus,ref]);
  if(transferAttempt&&transferAttempt!==fingerprint)deny();const current=await findRecon(target);
  if(!current||current.amount!==target.amount||current.concept!==target.concept)changed();
  if(current.status==='paid'){if(transferAttempt===fingerprint&&current.confirmed===ref&&current.paidAt){transferAttempt=null;return current;}changed();}
  if(current.status!==target.status||current.dueStatus!==target.dueStatus)changed();
  transferAttempt=fingerprint;
  if(current.source==='oneoff')await call('app_kx_collection_action_v1',{p_club_id:scope.club,p_id:target.id,p_action:'confirm',p_confirm:true,p_reference:ref});
  else await call('app_kx_counter_transfer_verify_r282',{p_club_id:scope.club,p_sale_id:target.id,p_bank_reference:ref});
  const fresh=await findRecon(target);if(!fresh||fresh.amount!==target.amount||fresh.status!=='paid'||fresh.confirmed!==ref||!fresh.paidAt)changed();transferAttempt=null;return fresh;
 };
 const budget=async({year,currency='EUR'})=>{flag('annualCashBudget');if(!scope.manage||!['club','federacion'].includes(scope.kind))deny();const q=budgetScope({scope:scope.kind==='club'?'club':'federation',subject:scope.subject,year,currency});return budgetProjection(q,await call('app_kx_annual_cash_budget_v1',{p_scope:q.scope,p_subject:q.subject,p_year:q.year,p_currency:q.currency}));};
 const saveBudget=async(snap,{income,outflow,confirmed})=>{
  if(confirmed!==true||!snap?.canWrite)deny();const i=budgetMinorInput(income),o=budgetMinorInput(outflow),fingerprint=stable([snap.scope,snap.subject,snap.year,snap.currency,snap.revision,i,o]);
  if(budgetAttempt&&budgetAttempt!==fingerprint)deny();const fresh=await budget(snap);
  if(!fresh.canWrite||fresh.revision!==snap.revision)changed();budgetAttempt=fingerprint;
  const revision=await call('app_kx_annual_cash_budget_save_v1',{p_scope:fresh.scope,p_subject:fresh.subject,p_year:fresh.year,p_currency:fresh.currency,p_income_minor:i,p_outflow_minor:o,p_expected_revision:fresh.revision});
  if(revision!==fresh.revision+1)changed();const saved=await budget(snap);
  if(saved.revision!==revision||saved.plan?.income.toString()!==i||saved.plan?.outflow.toString()!==o)changed();budgetAttempt=null;return saved;
 };
 const expenses=async({year,from,to}={})=>{
  write();const range=from&&to?{from:date(from),to:date(to)}:period(year);const raw=await call(releaseReady('financeDocumentFlex')?'app_kx_finance_expenses_flex_v1':'app_kx_finance_expenses_v1',{p_club_id:scope.club,p_from:range.from,p_to:range.to});
  if(!Array.isArray(raw?.rows)||raw.rows.length>5000||raw.from!==range.from||raw.to!==range.to||!raw.summary||!Number.isFinite(Date.parse(raw.as_of)))bad();
  const summary=Object.fromEntries(['income_received','expense_recorded','expense_paid','cash_balance'].map(k=>[k,majorMinor(raw.summary[k],{signed:k==='cash_balance'})]));
  if(summary.cash_balance!==summary.income_received-summary.expense_paid)bad();
  const rows=raw.rows.map(r=>{if(!id(r.id))bad();return {id:r.id,date:date(r.date),provider:text(r.provider,180),concept:text(r.concept,300),project:String(r.project||''),amount:majorMinor(r.total),paidDate:r.paid_date?date(r.paid_date):null,kind:r.document_kind||'documented',reason:r.internal_reason??null};});
  return {range,summary,rows,asOf:raw.as_of};
 };
 const normalizeExpense=fields=>{const d=date(fields.date),amount=majorMinor(String(fields.amount).trim().replace(',','.'));if(d>today()||amount<=0n||amount>99999999999999n)bad();return {date:d,amount:amount.toString(),provider:text(fields.provider,180),concept:text(fields.concept,300),project:String(fields.project||'').trim().toLowerCase().slice(0,100),reason:text(fields.reason,500,10)};};
 const registerExpense=async(fields,confirmed)=>{
  write();flag('financeDocumentFlex');if(confirmed!==true)deny();
  const n=normalizeExpense(fields),fp=stable(n);
  if(expenseAttempt&&expenseAttempt.fp!==fp)deny();
  if(!expenseAttempt)expenseAttempt={fp,request:crypto.randomUUID()};
  const a=BigInt(n.amount),payload={...n,amount:(a/100n).toString()+'.'+(a%100n).toString().padStart(2,'0')};
  const result=await call('app_kx_finance_internal_expense_v1',{p_club_id:scope.club,p_request_id:expenseAttempt.request,p_payload:payload,p_confirm:true});
  if(!id(result))changed();const data=await expenses({from:n.date,to:n.date}),row=data.rows.find(r=>r.id===result);
  if(!row||row.kind!=='internal'||row.paidDate!==n.date||row.date!==n.date||row.amount!==a||row.provider!==n.provider||row.concept!==n.concept||row.project!==n.project||row.reason!==n.reason)changed();return row;
 };
 const treasury=async({year,currency='EUR'})=>{
  if(!scope.manage)deny();
  if(scope.kind!=='club'){
   flag(scope.kind==='marca'?'brandFinance':'federationFinanceWorkspace');const p=period(year),raw=await call('app_kx_org_finance_v1',{p_profile_id:scope.subject,p_filters:{date_from:p.from,date_to:p.to,currency},p_offset:0,p_limit:1});return {organization:brandFinanceProjection(scope.subject,raw,scope.kind),year};
  }
  // Existing annual cash projection includes validated dues, one-offs and
  // counters once, plus paid expenses. Read-only aggregate; no inferred cash.
  let cash=null,additionalIncome=null,unavailable=[];
  try{cash=await budget({year,currency:'EUR'});}catch{assertCurrent();unavailable.push('budget');}
  try{additionalIncome=await additional({year,limit:1});}catch{assertCurrent();unavailable.push('additional');}
  const raw=await call('app_finance_v2_dashboard_v150',financeDashboardArgs(scope.club,String(year)));if(raw?.club_id!==scope.club||raw.ok!==true)bad();
  const dues=quotaSummary(raw);return {cash,additionalIncome,dues,year,unavailable};
 };
 const paidFeeList=()=>explorer('cuotas',{status:'pagada'});
 const receiptSnapshot=async(row)=>{manage();if(!id(row?.id)||!row.number)deny();const d=await call('app_kx_billing_doc_receipt_snapshot_v1',{p_club_id:scope.club,p_receipt_id:row.id});if(!d||d.number!==row.number||majorMinor(d.total)!==row.amount)bad();return d;};
 const savedReport=async row=>{manage();if(!id(row?.id))deny();const p=await call('app_finance_v2_report_payload_v145',{p_report_id:row.id});if(p?.club_id!==scope.club||p.id!==row.id||p.identificador!==row.number||!p.snapshot?.totales)bad();return p;};
 const billingPreview=async(fee,kind,overrides={})=>{
  write();if(!fee||!id(fee.id)||fee.status!=='pagada'||!['receipt','invoice'].includes(kind))deny();
  // Only these user-entered invoice fields are accepted, never issuer overrides
  // or amounts invented by the model.
  const fields={};if(kind==='invoice'){if(overrides.recipient_nif)fields.recipient_nif=text(overrides.recipient_nif,80);if(overrides.recipient_address)fields.recipient_address=text(overrides.recipient_address,300);if(overrides.vat_rate!==undefined&&overrides.vat_rate!==''){const s=String(overrides.vat_rate);if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(s)||Number(s)>100)bad();fields.vat_rate=Number(s);}}
  const p=await call('app_kx_billing_doc_preview_v1',{p_club_id:scope.club,p_cuota_id:fee.id,p_kind:kind,p_overrides:fields});
  if(!p||p.kind!==kind||p.formal_available!==false||!p.document||p.document.currency!=='EUR'||majorMinor(p.document.total)!==fee.amount||majorMinor(p.total)!==fee.amount||typeof p.revision!=='string'||!p.revision||typeof p.can_issue!=='boolean'||!Array.isArray(p.missing))bad();
  return {fee,kind,fields,revision:p.revision,document:p.document,eligible:p.can_issue&&p.missing.length===0,missing:p.missing,existing:p.existing_receipt_id??null};
 };
 const issueDocument=async(preview,confirmed)=>{
  if(confirmed!==true||!preview?.eligible)deny();const fp=stable([preview.fee.id,preview.kind,preview.fields,preview.revision]);
  if(documentAttempt&&documentAttempt!==fp)deny();const fresh=await billingPreview(preview.fee,preview.kind,preview.fields);
  if(fresh.revision!==preview.revision||!fresh.eligible)changed();
  documentAttempt=fp;const receipt=preview.kind==='receipt';
  const saved=await call(receipt?'app_kx_billing_doc_receipt_issue_v1':'app_kx_billing_doc_invoice_draft_v1',{p_club_id:scope.club,p_cuota_id:preview.fee.id,p_overrides:{...preview.fields,_revision:preview.revision},p_confirm:true});
  if(!id(saved?.id)||!saved.document||majorMinor(saved.document.total)!==preview.fee.amount)changed();
  if(!receipt){if(saved.status!=='draft'||saved.document.formal_available!==false)changed();return {id:saved.id,kind:'invoice',document:saved.document,serverAcknowledged:true,readback:false};}
  const d=await call('app_kx_billing_doc_receipt_snapshot_v1',{p_club_id:scope.club,p_receipt_id:saved.id});
  if(!d||!d.number||d.number!==saved.document.number||majorMinor(d.total)!==preview.fee.amount)changed();return {id:saved.id,kind:'receipt',document:d,serverAcknowledged:true,readback:true};
 };
 return {explorer,additional,payments,validateQuotaPayment,receipts,recon,confirmTransfer,budget,saveBudget,expenses,normalizeExpense,registerExpense,treasury,paidFeeList,receiptSnapshot,savedReport,billingPreview,issueDocument,dispose(){expenseAttempt=budgetAttempt=documentAttempt=transferAttempt=paymentAttempt=null;}};
}
