// Club-only pending charges; fixed endpoints, explicit member selection, no provider calls.
import {client} from './backend.js';
import {releaseReady} from './release-readiness.js';
import {canUseClubChargeShortcut} from './kombax-quick-access.js';
import {accountContextKey} from './account-context.js';
const UUID=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
export const chargeCategories=['cuota','matricula','licencia','material','competicion','evento','desplazamiento','otro'];
export const financeChatIds=['club.charge.oneoff','club.charge.member','club.charge.recurring','club.charge.void'];
const denied=()=>{throw Error('KX_ASSIST_FINANCE_DENIED');};
const invalid=()=>{throw Error('KX_ASSIST_FINANCE_INVALID');};
export function financeChatScope(context,workflowId){
 const {session,tenantRef}=context||{},club=session?.club_id,role=session?.rol;
 if(!session?.id||!financeChatIds.includes(workflowId)||!UUID.test(String(club||''))||tenantRef!=='club:'+club||!canUseClubChargeShortcut(session)||session.platform_legal_required||session.birth_date_required||session.scope==='platform-admin'||session.scope==='owner-support'||session.scope==='kombax'||session.active_club_role&&session.active_club_role!==role||!['direccion','secretaria','economia'].includes(role))return null;
 if(workflowId==='club.charge.void'&&!['direccion','economia'].includes(role))return null;
 if(workflowId==='club.charge.oneoff'&&!releaseReady('oneoffCollections'))return null;
 if(workflowId==='club.charge.recurring'&&!releaseReady('assistFinanceRecurrence20232'))return null;
 return {club,actor:session.id,role,key:accountContextKey(session),workflowId};
}
const rpcNames=new Set(['app_runtime_contract_v160','app_finance_v2_flags_v143','app_finance_v2_preview_cargo_v144','app_mutate_v160','app_kx_collection_create_v1','app_kx_collection_transfer_accounts_v1','app_kx_collection_list_v1','app_kx_collection_receipts_v1','app_stripe_payment_methods_status_r81','app_kx_assist_recurring_draft_v1','app_kx_assist_recurring_draft_read_v1']);
export async function financeChatTransport(scope,path,{method='POST',data,assertCurrent}){
 assertCurrent();if(client.session?.user?.id!==scope.actor||!client.session.access_token)denied();
 await client.fresh();assertCurrent();if(client.session?.user?.id!==scope.actor||!client.session.access_token)denied();
 const token=client.session.access_token,verify=()=>{assertCurrent();if(client.session?.user?.id!==scope.actor||client.session?.access_token!==token)denied();};
 const response=await fetch(client.url+'/rest/v1/'+path,{method,headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+token},...(data?{body:JSON.stringify(data)}:{}),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 verify();if(!response.ok)throw Error('KX_ASSIST_FINANCE_RPC');const result=await response.json();verify();return result;
}
const rpc=(scope,name,args,assertCurrent,transport)=>{if(!rpcNames.has(name))denied();return transport(scope,'rpc/'+name,{data:args,assertCurrent});};
const select=(scope,table,params,assertCurrent,transport)=>{if(!['socios','cuotas'].includes(table))denied();return transport(scope,table+'?'+new URLSearchParams(params),{method:'GET',assertCurrent});};
export function moneyMinor(value){const text=String(value??'').trim().replace(/\s*(?:€|EUR)\s*$/i,'').replace(',','.');if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(text))invalid();const [a,b='']=text.split('.'),n=Number(a)*100+Number(b.padEnd(2,'0')||'0');if(n<=0||n>10_000_000)invalid();return n;}
const text=(value,max)=>{const s=String(value??'').trim();if(!s||s.length>max||/[\u0000-\u001f\u007f]/.test(s))invalid();return s;};
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)invalid();return v;};
export const madridToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function financeChatNormalize(workflowId,fields,{today=madridToday()}={}){
 const amount=moneyMinor(fields.amount),concept=text(fields.concept,200);
 if(workflowId==='club.charge.recurring'){
  const start=date(fields.start),generationDay=Number(fields.generationDay),dueDay=Number(fields.dueDay),latest=new Date(Date.parse(today+'T12:00:00Z')+366*86400000).toISOString().slice(0,10);
  if(!UUID.test(String(fields.memberId||''))||!chargeCategories.includes(fields.category)||!['mensual','trimestral','semestral','anual'].includes(fields.periodicity)||start<today||start>latest||!Number.isInteger(generationDay)||!Number.isInteger(dueDay)||generationDay<1||dueDay<generationDay||dueDay>28)invalid();
  return {amount,concept,start,generationDay,dueDay,memberId:fields.memberId,category:fields.category,periodicity:fields.periodicity};
 }
 const available=date(fields.available||today),due=date(fields.due);
 const latest=new Date(Date.parse(today+'T12:00:00Z')+366*86400000).toISOString().slice(0,10);
 if(workflowId==='club.charge.oneoff'){
  if(available<today||due<available||due>latest||!['cash','bank_transfer','card'].includes(fields.method)||!['auto','manual','none'].includes(fields.receiptMode))invalid();
  if(fields.memberId&&!UUID.test(fields.memberId)||fields.method==='bank_transfer'&&!UUID.test(String(fields.bankId||'')))invalid();
  return {amount,concept,available,due,method:fields.method,receiptMode:fields.receiptMode,memberId:fields.memberId||null,buyer:fields.memberId?null:text(fields.buyer,150),bankId:fields.method==='bank_transfer'?fields.bankId:null};
 }
 if(workflowId!=='club.charge.member'||!UUID.test(String(fields.memberId||''))||!chargeCategories.includes(fields.category))invalid();
 const period=date(fields.period);
 if(due<period||due>latest)invalid();
 return {amount,concept,period,due,memberId:fields.memberId,category:fields.category};
}
const asRows=(raw,limit)=>{if(!Array.isArray(raw)||raw.length>limit)invalid();return raw;};
const memberName=row=>text([row.nombre,row.apellidos].filter(Boolean).join(' '),200);
export function createFinanceChatAdapter(scope,{assertCurrent,transport=financeChatTransport}={}){
 if(!scope||typeof assertCurrent!=='function')denied();
 let prepared=null,locked=null,verified=null;
 const call=(name,args)=>rpc(scope,name,args,assertCurrent,transport);
 const readMembers=async()=>asRows(await select(scope,'socios',{select:'id,club_id,nombre,apellidos,estado',club_id:'eq.'+scope.club,estado:'eq.activo',order:'apellidos.asc,nombre.asc,id.asc',limit:'500'},assertCurrent,transport),500).map(row=>{
   if(row.club_id!==scope.club||row.estado!=='activo'||!UUID.test(row.id))denied();return {id:row.id,name:memberName(row)};
 });
 const singleMember=async id=>{if(!UUID.test(id))invalid();const rows=asRows(await select(scope,'socios',{select:'id,club_id,nombre,apellidos,estado',club_id:'eq.'+scope.club,id:'eq.'+id,estado:'eq.activo',limit:'1'},assertCurrent,transport),1);if(rows.length!==1||rows[0].club_id!==scope.club||rows[0].id!==id||rows[0].estado!=='activo')denied();return {id,name:memberName(rows[0])};};
 const methods=async()=>{
  const all=asRows(await call('app_kx_collection_transfer_accounts_v1',{p_club_id:scope.club}),500),banks=all.filter(x=>x.active===true).map(x=>{if(!UUID.test(x.id)||typeof x.label!=='string'||!/[A-Z0-9]{4}$/i.test(x.last4))invalid();return {id:x.id,label:text(x.label,150)+' · •••• '+x.last4};});
  const result=['cash',...(banks.length?['bank_transfer']:[])];
  if(releaseReady('oneoffCardCheckout')){
   try{const s=await call('app_stripe_payment_methods_status_r81',{p_subject_type:'club',p_subject_id:scope.club});if(s?.status==='active'&&s.charges_enabled===true&&s.payouts_enabled===true&&s.card_enabled!==false)result.push('card');}catch{assertCurrent();}
  }
  return {banks,methods:result};
 };
 const checkFlags=async()=>{
  const f=await call('app_finance_v2_flags_v143',{p_club_id:scope.club});
  if(f?.finance_v2_enabled!==true||f.finance_dashboard_v2_enabled!==true)denied();
 };
 const previewMember=async n=>{
  const cfg=window.UW_CONFIG?.release,c=await call('app_runtime_contract_v160',{p_club_id:scope.club}),ops=new Set(Array.isArray(c?.operations)?c.operations:[]);
  if(!cfg||c?.ok!==true||c.write_ready!==true||c.backend_version!==cfg.backendVersion||Number(c.schema_epoch)!==Number(cfg.schemaEpoch)||c.mutation_endpoint!==cfg.mutationEndpoint||c.mutation_endpoint!=='app_mutate_v160'||!ops.has('finance.cargo.crear')||(cfg.requiredOperations||[]).some(op=>!ops.has(op)))denied();
  await checkFlags();const member=await singleMember(n.memberId);
  const args={p_club_id:scope.club,p_destinatarios:[{tipo:'socio',id:n.memberId}],p_categoria:n.category,p_concepto:n.concept,p_importe:n.amount/100,p_periodo:n.period,p_vencimiento:n.due};
  const p=await call('app_finance_v2_preview_cargo_v144',args);
  const target=p?.destinatarios?.[0];if(p?.ok!==true||p.shadow!==true||p.club_id!==scope.club||p.cargos!==1||p.destinatarios.length!==1||target?.socio_id!==n.memberId||moneyMinor(p.total)!==n.amount||moneyMinor(p.importe_individual)!==n.amount||moneyMinor(target.importe)!==n.amount||p.categoria!==n.category||p.concepto!==n.concept||p.periodo!==n.period||p.vencimiento!==n.due||target.nombre!==member.name)denied();
  return {...n,buyer:member.name};
 };
 const previewOneoff=async n=>{
  const member=n.memberId?await singleMember(n.memberId):null,opts=await methods();
  if(!opts.methods.includes(n.method)||n.method==='bank_transfer'&&!opts.banks.some(b=>b.id===n.bankId))denied();
  if(n.receiptMode==='none'&&!releaseReady('financeDocumentFlex'))denied();
  return {...n,buyer:member?.name||n.buyer,bankLabel:opts.banks.find(b=>b.id===n.bankId)?.label||null};
 };
 const makePreview=async n=>scope.workflowId==='club.charge.oneoff'?previewOneoff(n):scope.workflowId==='club.charge.recurring'?(await checkFlags(),{...n,buyer:(await singleMember(n.memberId)).name}):previewMember(n);
 const fingerprint=o=>JSON.stringify(o);
 const confirm=async ()=>{
  assertCurrent();if(!prepared||verified)invalid();
  let normalized=prepared.normalized,review=await makePreview(normalized);assertCurrent();
  if(fingerprint(review)!==prepared.fingerprint)throw Error('KX_ASSIST_FINANCE_CHANGED');
  if(!locked){
   const requestId=crypto.randomUUID();let raw=null,guestHash=null;
   if(scope.workflowId==='club.charge.oneoff'&&!normalized.memberId){
    raw=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
    guestHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');
   }
   assertCurrent();locked={requestId,raw,guestHash,fingerprint:prepared.fingerprint};
  }
  if(locked.fingerprint!==prepared.fingerprint)invalid();
  let result;
  if(scope.workflowId==='club.charge.member'){
   const operation='finance.cargo.crear',p_payload={club_id:scope.club,categoria:normalized.category,concepto:normalized.concept,importe:normalized.amount/100,periodo:normalized.period,vencimiento:normalized.due,destinatarios:[{tipo:'socio',id:normalized.memberId}],observaciones:null};
   const response=await call('app_mutate_v160',{p_operation:operation,p_payload,p_request_id:locked.requestId});
   const data=response?.data;
   if(response?.ok!==true||response.operation!==operation||response.request_id!==locked.requestId||response.backend_version!==window.UW_CONFIG?.release?.backendVersion||!UUID.test(String(data?.lote_cargo_id||''))||data.cargos_creados!==1||moneyMinor(data.importe_total)!==normalized.amount)throw Error('KX_ASSIST_FINANCE_UNVERIFIED');
   const rows=asRows(await select(scope,'cuotas',{select:'id,club_id,socio_id,lote_cargo_id,concepto_publico,importe,periodo,vencimiento,estado,categoria_financiera',club_id:'eq.'+scope.club,lote_cargo_id:'eq.'+data.lote_cargo_id,limit:'2'},assertCurrent,transport),2),r=rows[0];
   if(rows.length!==1||!UUID.test(r?.id)||r.club_id!==scope.club||r.socio_id!==normalized.memberId||r.lote_cargo_id!==data.lote_cargo_id||r.concepto_publico!==normalized.concept||moneyMinor(r.importe)!==normalized.amount||r.periodo!==normalized.period||r.vencimiento!==normalized.due||r.categoria_financiera!==normalized.category||r.estado!=='pendiente')throw Error('KX_ASSIST_FINANCE_UNVERIFIED');
   result={id:r.id,kind:'member',amountMinor:normalized.amount,state:'pending',requestId:locked.requestId};
  }else if(scope.workflowId==='club.charge.recurring'){
   const n=normalized,args={p_club_id:scope.club,p_request_id:locked.requestId,p_member_id:n.memberId,p_concept:n.concept,p_category:n.category,p_amount_minor:n.amount,p_start:n.start,p_generation_day:n.generationDay,p_due_day:n.dueDay,p_periodicity:n.periodicity,p_confirm:true};
   const match=r=>r?.ok===true&&r.club_id===scope.club&&r.request_id===locked.requestId&&UUID.test(r.rule_id)&&UUID.test(r.recipient_id)&&r.active===false&&r.payload?.member===n.memberId&&r.payload.concept===n.concept&&r.payload.category===n.category&&r.payload.amount_minor===n.amount&&r.payload.start===n.start&&r.payload.generation_day===n.generationDay&&r.payload.due_day===n.dueDay&&r.payload.periodicity===n.periodicity;
   const r=await call('app_kx_assist_recurring_draft_v1',args);if(!match(r))throw Error('KX_ASSIST_FINANCE_UNVERIFIED');
   const fresh=await call('app_kx_assist_recurring_draft_read_v1',{p_club_id:scope.club,p_request_id:locked.requestId});if(!match(fresh)||fresh.rule_id!==r.rule_id||fresh.recipient_id!==r.recipient_id)throw Error('KX_ASSIST_FINANCE_UNVERIFIED');
   result={id:r.rule_id,kind:'recurring',amountMinor:n.amount,state:'paused',requestId:locked.requestId};
  }else{
   const args={p_club_id:scope.club,p_request_id:locked.requestId,p_member_id:normalized.memberId,p_buyer_name:normalized.memberId?null:normalized.buyer,p_concept:normalized.concept,p_amount_minor:normalized.amount,p_method:normalized.method,p_available_on:normalized.available,p_due_on:normalized.due,p_receipt_mode:normalized.receiptMode,p_guest_hash:locked.guestHash,p_transfer_account_id:normalized.bankId};
   const r=await call('app_kx_collection_create_v1',args),match=x=>!!x&&UUID.test(x.id)&&x.club_id===scope.club&&x.buyer_name===review.buyer&&x.concept===normalized.concept&&x.amount_minor===normalized.amount&&x.method===normalized.method&&x.available_on===normalized.available&&x.due_on===normalized.due&&x.receipt_mode===normalized.receiptMode&&['pending','scheduled','overdue'].includes(x.state)&&!x.receipt_no&&!x.settled_at;
   if(!match(r))throw Error('KX_ASSIST_FINANCE_UNVERIFIED');
   const rows=asRows(await call('app_kx_collection_list_v1',{p_club_id:scope.club}),200);if(rows.some(x=>x.club_id!==scope.club))denied();
   const fresh=rows.find(x=>x.id===r.id);if(!match(fresh))throw Error('KX_ASSIST_FINANCE_UNVERIFIED');
   result={id:r.id,kind:'oneoff',amountMinor:normalized.amount,state:fresh.state,reference:String(fresh.reference||''),requestId:locked.requestId,guestLink:locked.raw?new URL('payment-request.html#'+locked.raw,location.origin+'/').href:null};
  }
  assertCurrent();verified=result;locked.raw=null;return {...result};
 };
 return {readMembers,methods,async prepare(fields){assertCurrent();if(locked||verified)invalid();const normalized=financeChatNormalize(scope.workflowId,fields),review=await makePreview(normalized);assertCurrent();prepared={normalized,fingerprint:fingerprint(review)};return review;},confirm,hasAttempt:()=>locked!==null,dispose(){prepared=null;if(locked)locked.raw=null;locked=null;verified=null;}};
}
