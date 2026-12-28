import {assistConversationReadLabels as labels} from '../i18n/assist-conversation-read-copy.js';
const norm=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const requests=[
 [/^(?:cuantos|cuantas|numero de|total de) (?:alumnos|socios|miembros|grupos)(?: activos)?(?: hay| tenemos| tengo| del club)?$/, 'club_people'],
 [/^(?:cuantos|cuantas|numero de|total de) (?:empleados|miembros del equipo|miembros de equipo)(?: activos)?(?: hay| tenemos| del club)?$/, 'club_team'],
 [/^(?:cuanto (?:hemos cobrado|hemos generado|queda pendiente|queda vencido)|(?:muestra|ver|consulta|dame) (?:el |un )?(?:saldo de cuotas|resumen de cuotas|balance de cuotas|resumen de finanzas|resumen financiero))(?: del club)?$/, 'club_finance'],
 [/^(?:cuantos|numero de|total de) recibos(?: activos)?(?: hay| tenemos| del club)?$/, 'club_receipts'],
 [/^(?:cuantas|numero de|total de) transferencias (?:pendientes|sin conciliar)(?: hay| tenemos)?$/, 'club_reconciliation'],
 [/^(?:muestra|consulta|ver) (?:el )?presupuesto(?: anual)?$/, 'club_budget'],
 [/^(?:cuantos|numero de|total de) informes(?: activos| guardados)?(?: hay| tenemos)?$/, 'club_reports'],
 [/^(?:muestra|consulta|ver) (?:el )?(?:balance|resumen) (?:financiero|de finanzas)$/, 'org_finance'],
 [/^(?:cuantas|numero de|total de) campanas(?: activas)?(?: hay| tenemos)?$/, 'brand_activity'],
 [/^(?:cuantos|cuantas|numero de|total de) (?:federados|clubes afiliados|licencias pendientes)(?: activos)?(?: hay| tenemos)?$/, 'federation_kpis'],
 [/^(?:muestra|consulta|ver) (?:mis )?finanzas profesionales$/, 'professional_finance'],
 [/^(?:mi perfil es visible|soy visible) (?:en )?descubrir$/, 'competitor_visibility']
];
export function conversationReadIntent(value,ctx={}){
 let q=norm(value);if(!q||/\b(?:y|tambien|despues|analiza|interpreta|prepara|crea|envia|paga|elimina)\b/.test(q))return null;
 const period={};const ym=q.match(/ (?:en|de|del) (20\d\d)$/);if(ym){period.year=Number(ym[1]);q=q.slice(0,ym.index);}
 const kind=requests.find(([re])=>re.test(q))?.[1];if(!kind)return null;
 if(kind.startsWith('club_')&&ctx.kind!=='club')return null;
 if(kind==='org_finance'&&!['marca','federacion'].includes(ctx.type))return null;
 if(kind==='brand_activity'&&ctx.type!=='marca'||kind==='federation_kpis'&&ctx.type!=='federacion'||kind==='professional_finance'&&ctx.type!=='profesional'||kind==='competitor_visibility'&&ctx.type!=='competidor')return null;
 return {kind,period};
}
const keys=['active_members','active_groups','active_team_rows','generado','cobrado','pendiente','vencido','charge_count','unvalidated_payment_count','income_received','expense_recorded','expense_paid','cash_balance','active_fee_receipts','open_transfers','active_reports','record_count','campaigns_total','campaigns_active','campaigns_open','proposals_total','proposals_pending','proposals_accepted','proposals_completed','federates_active','clubs_active','licenses_pending','licenses_expiring','generated','collected','pending','expenses','net','discoverable','oneoff_minor','counter_minor','total_minor','confirmed_count','receipt_count','actual_income_minor','actual_expense_minor','actual_refund_minor','actual_balance_minor','planned_income_minor','planned_outflow_minor','planned_balance_minor','income_minor','expense_minor','refund_minor','posted_count','cancelled_count'];

const moneyKeys=new Set(['generado','cobrado','pendiente','vencido','income_received','expense_recorded','expense_paid','cash_balance','generated','collected','pending','expenses','net']);
export function projectConversationRead(data,locale='es'){
 const out=[];const loc=locale==='fil'?'fil-PH':locale;
 function walk(obj,depth=0){if(!obj||typeof obj!=='object'||depth>3)return;if(Array.isArray(obj)){obj.slice(0,12).forEach(x=>walk(x,depth+1));return;}
  const currency=/^[A-Z]{3}$/.test(obj.currency)?obj.currency:'EUR';
  for(const [key,value] of Object.entries(obj)){const idx=keys.indexOf(key);if(idx<0){if(value&&typeof value==='object'&&['people','team','fees','cash','oneoff','receipt','reconciliation','budget','reports','org','brand','federation','professional','competitor','totals'].includes(key))walk(value,depth+1);continue;}
   const name=(labels[locale.split('-')[0]]||labels.en)[idx];let display='—';
   if(typeof value==='boolean')display=value?'✓':'×';else if(value!==null&&value!==''&&(typeof value==='number'||typeof value==='string')&&Number.isFinite(Number(value))){const n=Number(value)/(key.endsWith('_minor')?100:1);try{display=n.toLocaleString(loc,key.endsWith('_minor')||moneyKeys.has(key)?{style:'currency',currency}:{maximumFractionDigits:2});}catch{display=String(n);}}
   out.push({label:name,display});}
 }walk(data);return out;
}
