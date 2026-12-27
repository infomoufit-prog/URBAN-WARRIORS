import {assistClubScope,sameAssistScope} from './assist-grounded.js';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const REF=/^(?:KX-[0-9A-F]{32}|(?:DEMO-)?CP-[0-9]{8,20}|[0-9A-F]{8}-(?:[0-9A-F]{4}-){3}[0-9A-F]{12})$/i;
const folded=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
export function assistChargeReadIntent(question){
 const raw=String(question??'').trim();if(!raw||raw.length>500)return null;
 const q=folded(raw).replace(/^[¿¡]+|[?!]+$/g,'');
 // Explicit read intents only. Never intercept a write, an how-to, or an aggregate.
 if(/\b(?:crea\w*|registra\w*|genera\w*|emite\w*|edita\w*|modifica\w*|borra\w*|elimina\w*|cancela\w*|valida\w*|paga\w*|cobrar|envia\w*|transfi\w*|create|make|cancel|edit|delete|pay|send|charge)\b/.test(q.replace(/\b(?:hemos|he|has|han|habia|habian) (?:creado|registrado|generado)\b/g,'recorded').replace(/\b(?:first|last|latest|oldest|the|my) charge\b/g,'charge_record').replace(/\bcharges\b/g,'charge_records')))return null;
 if(/^(?:como|how|donde|where|que es|what is|cuantos?|cuanto|how many|how much)\b/.test(q))return null;
 if(!/\b(?:cargos?|cobros?|cuotas?|charges?|dues)\b/.test(q))return null;
 if(!/^(?:cual (?:es|fue)|que (?:cargo|cobro|cuota)|muestra(?:me)?|dime|ensena(?:me)?|busca(?:me)?|consulta(?:me)?|lista(?:do)?|ver|revisa|primer(?:o)?|ultim[oa]|show|list|find|which|first|last|latest|oldest)\b/.test(q))return null;
 const oldest=/\b(?:primer(?:o)?|mas antiguo|first|oldest)\b/.test(q),latest=/\b(?:ultim[oa]|mas reciente|last|latest)\b/.test(q);
 if(oldest&&latest)return null;
 const ref=raw.match(/\b(?:KX-[0-9a-f]{32}|(?:DEMO-)?CP-[0-9]{8,20}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\b/i)?.[0]||'';
 const years=[...new Set(q.match(/\b20\d\d\b/g)||[])];if(years.length>1)return null;
 const kind=/\b(?:cobros? puntual(?:es)?|one-off)\b/.test(q)?'oneoff':/\b(?:cuotas?|dues)\b/.test(q)?'quota':'all';
 const member=raw.match(/(?:\b(?:alumno|socio|member|student)\s*[:=]\s*)([^;\n]+)$/i)?.[1]?.trim()||'';
 const normalizedTail=q.replace(/\b(?:de (?:mi |nuestro |el )?club|del club|de todos|de este ano|del ano|de 20\d\d|del 20\d\d|en 20\d\d|del espacio activo)\b/g,'');
 const ambiguous=(!member&&!ref&&/\b(?:de|del|para|for|of|alumno|socio|member|student|pendientes?|pagad[oa]s?|vencid[oa]s?|anulad[oa]s?|overdue|paid|pending|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/.test(normalizedTail))||/\b(?:este ano|this year|mes|month)\b/.test(q);
 return {kind,order:oldest?'oldest':'latest',year:years.length?Number(years[0]):null,limit:oldest||latest||ref?1:10,reference:ref,member,needsInput:ambiguous};
}
export function chargeReadScope(session,tenantRef){
 const s=assistClubScope(session,tenantRef);return s&&['direccion','economia','secretaria'].includes(s.role)?s:null;
}
export async function readAssistCharges({backend,sessionSource,tenantRef,assertCurrent=()=>true,intent,member='',reference='',year=null,kind='all',order='latest',limit=10}){
 const initial=chargeReadScope(sessionSource(),tenantRef);
 const current=()=>assertCurrent()===true&&sameAssistScope(initial,chargeReadScope(sessionSource(),tenantRef));
 if(!initial||!current())throw Error('KX_ASSIST_CHARGE_SCOPE');
 const m=String(member).trim(),r=String(reference).trim().toUpperCase();
 if(m.length>120||r&&!REF.test(r)||year!=null&&(!Number.isInteger(year)||year<2000||year>2099)||!['all','quota','oneoff'].includes(kind)||!['latest','oldest'].includes(order)||!Number.isInteger(limit)||limit<1||limit>20)throw Error('KX_ASSIST_CHARGE_QUERY');
 const args={p_club_id:initial.id,p_member_id:UUID.test(m)?m:null,p_member_name:m&&!UUID.test(m)?m:null,p_reference:r||null,p_kind:kind,p_order:order,p_year:year,p_limit:limit};
 // Production uses a fresh frozen bearer and never retries a 401 under a new
 // account. The supplied isolated test transport remains available to tests.
 let response;
 if(typeof window!=='undefined'&&window.UW_CONFIG){
  const {backend:actual}=await import('./backend.js');
  if(backend===actual){const {financeAuditRPC}=await import('./assist-finance-audit.js');response=await financeAuditRPC({actor:initial.actor},'app_kx_assist_charge_read_v1',args,()=>{if(!current())throw Error('KX_ASSIST_CHARGE_SCOPE');});}
  else response=await backend.globalReadRpc('app_kx_assist_charge_read_v1',args);
 }else response=await backend.globalReadRpc('app_kx_assist_charge_read_v1',args);
 if(!current())throw Error('KX_ASSIST_CHARGE_SCOPE');
 if(response?.club_id!==initial.id)throw Error('KX_ASSIST_CHARGE_RESPONSE');
 if(['member_not_found','member_ambiguous'].includes(response.status))return {status:response.status};
 if(response.status!=='ok'||response.order!==order||response.kind!==kind||response.year!==year||response.limit!==limit||!Number.isSafeInteger(response.total)||response.total<0||!Array.isArray(response.rows)||response.rows.length!==Math.min(limit,response.total))throw Error('KX_ASSIST_CHARGE_RESPONSE');
 const states=['pendiente','parcialmente_pagada','pagada','vencida','anulada','exenta','pending','reported','paid','cancelled','scheduled','overdue','provider_review','provider_processing'];
 const seen=new Set();let prior;
 const rows=response.rows.map(row=>{
  if(!UUID.test(row?.id)||!['quota','oneoff'].includes(row.kind)||kind!=='all'&&row.kind!==kind||typeof row.concept!=='string'||!Number.isSafeInteger(row.amount_minor)||row.amount_minor<0||!states.includes(row.state)||!Number.isFinite(Date.parse(row.created_at))||!REF.test(row.reference)||typeof row.demo!=='boolean'||seen.has(row.kind+row.id))throw Error('KX_ASSIST_CHARGE_RESPONSE');
  const date=Date.parse(row.created_at);if(prior!=null&&(order==='oldest'?date<prior:date>prior))throw Error('KX_ASSIST_CHARGE_RESPONSE');prior=date;seen.add(row.kind+row.id);
  // Return a strict allowlist, not the RPC response or any private fields.
  return {id:row.id,kind:row.kind,concept:row.concept,amount_minor:row.amount_minor,state:row.state,created_at:row.created_at,reference:row.reference,demo:row.demo};
 });
 return {status:'ok',rows,total:response.total,year,kind,order,limit};
}
