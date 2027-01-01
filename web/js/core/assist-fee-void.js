// Fixed scoped transport and canonical audited correction RPC; no model-generated identifiers.
import {financeChatTransport,moneyMinor} from './assist-finance-chat.js';
import {isFeeVoidable,financeCorrectionRoles} from './finance-corrections.js';
const UUID=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const bad=()=>{throw Error('KX_ASSIST_VOID_INVALID');};
const feeFields='id,club_id,socio_id,origen,estado,importe,stripe_payment_intent_id,pagada_en,concepto_publico,periodo,vencimiento';
const blockedPayments='(estado_validacion.is.null,estado_validacion.neq.rechazado,metodo.is.null,metodo.not.in.(efectivo,transferencia,bizum,otro),comunicado_por.is.null,rechazado_en.is.null,motivo_rechazo.is.null,validado_en.not.is.null,validado_por.not.is.null)';
// Distinguish a valid debt waiver from correction of an erroneous charge.
export function assistDebtForgivenessIntent(text){
 const original=String(text||'').trim();if(/ยกหนี้/u.test(original))return true;
 const q=original.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 return /(?:\b(?:condon\w*|perdon\w*|perdo\w*|remiss\w*|exoner\w*|waiv\w*|forgiv\w*|remise|remettre|erlasse\w*|patawar\w*|pagpapatawad)\b|ยกหนี้)/u.test(q)&&/(?:\b(?:cuot\w*|deud\w*|carg\w*|fee\w*|debt\w*|due\w*|charge\w*|cotisation\w*|quota\w*|schuld\w*|gebuhr\w*|credito|divid\w*|debit\w*|dett\w*|creanc\w*|forderung\w*|utang)\b|หนี้)/u.test(q);
}
export function assistFeeVoidIntent(text){
 const q=String(text||'').trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 if(!q||q.length>500||assistDebtForgivenessIntent(q)||/\b(?:no|nunca|y luego|despues|tambien|rechaz\w*|pag\w*|devuel\w*|refund|reject|paid)\b/.test(q))return false;
 return /^(?:(?:quiero|necesito)\s+|por favor\s+)?(?:anula\w*|void|annul\w*|storni\w*|kanselahin|ยกเลิก)\s*(?:\b|(?=[^a-z]))/u.test(q)&&/\b(?:cuota\w*|deuda\w*|cargo\w*|fee\w*|due\w*|charge\w*|cotisation\w*|quota\w*|gebuhr\w*|kredito)\b|ค่าธรรมเนียม|หนี้/u.test(q)&&!/\bpuntual\b/.test(q);
}
export function createAssistFeeVoid(scope,{assertCurrent,transport=financeChatTransport}={}){
 if(!scope||!financeCorrectionRoles.includes(scope.role)||!UUID.test(scope.club)||typeof assertCurrent!=='function')bad();
 const read=async(table,fields,params)=>{assertCurrent();const rows=await transport(scope,table+'?'+new URLSearchParams({select:fields,club_id:'eq.'+scope.club,...params}),{method:'GET',assertCurrent});assertCurrent();if(!Array.isArray(rows))bad();return rows;};
 const member=async id=>{if(!UUID.test(id))bad();const rows=await read('socios','id,club_id,nombre,apellidos,estado',{id:'eq.'+id,estado:'eq.activo',limit:'1'});if(rows.length!==1||rows[0].id!==id||rows[0].club_id!==scope.club||rows[0].estado!=='activo')bad();return {id,name:[rows[0].nombre,rows[0].apellidos].filter(Boolean).join(' ')};};
 const checkFee=(r,id)=>{if(!UUID.test(r?.id)||r.club_id!==scope.club||r.socio_id!==id||!isFeeVoidable(r,[],[],scope.role))bad();return {id:r.id,memberId:id,amountMinor:moneyMinor(r.importe),concept:String(r.concepto_publico||'').slice(0,200),period:String(r.periodo||''),due:String(r.vencimiento||''),state:r.estado};};
 async function eligible(memberId){await member(memberId);const rows=await read('cuotas',feeFields,{socio_id:'eq.'+memberId,origen:'eq.cuota',estado:'in.(pendiente,vencida)',stripe_payment_intent_id:'is.null',pagada_en:'is.null',order:'vencimiento.desc,id.asc',limit:'100'});if(rows.length>100)bad();return rows.map(r=>checkFee(r,memberId));}
 async function preflight(memberId,feeId){
  if(!UUID.test(feeId))bad();const m=await member(memberId);
  const [fees,payments,receipts]=await Promise.all([read('cuotas',feeFields,{id:'eq.'+feeId,socio_id:'eq.'+memberId,limit:'1'}),read('pagos','cuota_id',{cuota_id:'eq.'+feeId,or:blockedPayments,limit:'1'}),read('recibos_cuota','cuota_id',{cuota_id:'eq.'+feeId,limit:'1'})]);
  if(fees.length!==1||fees[0].id!==feeId||!isFeeVoidable(fees[0],payments,receipts,scope.role))bad();
  return {...checkFee(fees[0],memberId),memberName:m.name};
 }
 let prepared=null,attempted=false;
 return {
  async members(){const rows=await read('socios','id,club_id,nombre,apellidos,estado',{estado:'eq.activo',order:'apellidos.asc,nombre.asc,id.asc',limit:'500'});if(rows.length>500||rows.some(x=>x.club_id!==scope.club||x.estado!=='activo'||!UUID.test(x.id)))bad();return rows.map(x=>({id:x.id,name:[x.nombre,x.apellidos].filter(Boolean).join(' ')}));},
  eligible,
  async prepare(memberId,feeId,reason){if(attempted)bad();const why=String(reason||'').trim();if(why.length<8||why.length>500||/[\u0000-\u001f\u007f]/.test(why))bad();const review=await preflight(memberId,feeId);prepared={review,reason:why};return {...review,reason:why};},
  async confirm(confirmed){assertCurrent();if(confirmed!==true||!prepared||attempted)bad();const p=prepared;const fresh=await preflight(p.review.memberId,p.review.id);assertCurrent();if(JSON.stringify(fresh)!==JSON.stringify(p.review))bad();attempted=true;
   const result=await transport(scope,'rpc/app_kombax_fee_void_r264',{data:{p_club_id:scope.club,p_cuota_id:fresh.id,p_reason:p.reason,p_request_id:crypto.randomUUID()},assertCurrent});assertCurrent();
   if(result?.ok!==true||result.cuota_id!==fresh.id||result.estado!=='anulada')bad();
   const rows=await read('cuotas',feeFields,{id:'eq.'+fresh.id,socio_id:'eq.'+fresh.memberId,limit:'1'});if(rows.length!==1||rows[0].id!==fresh.id||rows[0].club_id!==scope.club||rows[0].socio_id!==fresh.memberId||rows[0].estado!=='anulada'||moneyMinor(rows[0].importe)!==fresh.amountMinor)bad();return {id:fresh.id,verified:true,ok:true};
  },
  hasAttempt:()=>attempted
 };
}
