// The UI is advisory; the Supabase RPC independently enforces all conditions.
export const financeCorrectionRoles=Object.freeze(['direccion','economia']);
export const isFeeVoidable=(fee,linkedPayments=[],linkedReceipts=[],role='')=>Boolean(
 fee?.id&&financeCorrectionRoles.includes(role)&&fee.origen==='cuota'&&
 ['pendiente','vencida'].includes(fee.estado)&&
 !fee.stripe_payment_intent_id&&!fee.pagada_en&&
 !linkedPayments.some(p=>p.cuota_id===fee.id)&&
 !linkedReceipts.some(r=>r.cuota_id===fee.id)
);
export const isHistoricalFinanceFee=fee=>fee?.snapshot_regla?.tipo==='historico_manual';
export const isClosedFinanceFee=fee=>['anulada','cancelada','exenta'].includes(fee?.estado);
export const activeFinanceRows=rows=>(rows||[]).filter(row=>!isClosedFinanceFee(row));

// Dashboard's audit rows still carry the original charged amount. Never present
// the raw saldo as collectible for a voided/exempt historical record.
export const financePremiumRows=rows=>(rows||[]).map(row=>isClosedFinanceFee(row)?{...row,saldo:0,dias_vencido:0}:row);
