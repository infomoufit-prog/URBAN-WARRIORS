// Local intent boundary. A document request never directly issues a receipt, sends an email or charges money.
const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const receipt=/\b(recibos?|receipts?|recus?|recibos?|ricevut[ae]|quittung(?:en)?|resibo)\b|ใบเสร็จ/;
const invoice=/\b(factur(?:a|as|e|es|acion)|invoices?|faturas?|fattur[ae]|rechnung(?:en)?)\b|ใบแจ้งหนี้/;
const archive=/\b(proveedor(?:es)?|supplier|fournisseur|fornecedor|fornitore|lieferant|supplier|subvencion(?:es)?|grant|subvention|subsidio|gastos|expenses|depenses|despesas|spese|ausgaben|archivo|archive)\b|เงินอุดหนุน|ค่าใช้จ่าย/;
const archiveSearch=/\b(busc\w*|localiz\w*|list\w*|find|search|locate|recherch\w*|procur\w*|cerc\w*|such\w*|hanap\w*|adjunt\w*)\b|ค้นหา/;
const issuerContext=/\b(mi|mis|my|mes|minha|meu|meine|mio|mia|alumn\w*|student|eleve|aluno|schuler|cuota|fee|cobro|pago|payment|pagamento|zahlung|mag-aaral|bayad)\b|บัญชีของฉัน|นักเรียน/;
const mutate=/\b(emit\w*|crea\w*|gener\w*|envi\w*|issue|create|generate|send|publ\w*|emet\w*|envoy\w*|emett\w*|invi\w*|ausstell\w*|erstell\w*|send\w*|gumawa|ipadala)\b|สร้าง|ออก|ส่ง/;
const dangerous=/\b(cobr\w*|pag(?:ar|ue)|charge|pay|transfer\w*|delete|borr\w*|elimin\w*|refund|reembols\w*|annul\w*|zahlen|losch\w*|burahin)\b|ชำระ|ลบ/;
export function assistBillingIntent(value){
 const t=normalize(value),r=receipt.test(t),i=invoice.test(t);
 if(!r&&!i)return null;
 // Keep the existing scoped supplier/archive search, but never let mutations fall through.
 if(!r&&i&&(archive.test(t)||archiveSearch.test(t)&&!issuerContext.test(t))&&!mutate.test(t)&&!dangerous.test(t))return null;
 return {kind:r&&i?'both':r?'receipt':'invoice',mutation:mutate.test(t),blocked:dangerous.test(t)};
}
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const BILLING_CATEGORIES=['*','cuota','matricula','licencia','material','competicion','evento','desplazamiento','otro'];
export function billingAssistScope(s,tenantRef){
 if(s?.active_club_role&&s?.rol&&s.active_club_role!==s.rol)return null;
 const id=String(s?.club_id||''),role=String(s?.rol||s?.active_club_role||'').toLowerCase();
 if(!s?.id||!UUID.test(id)||tenantRef!==`club:${id}`||s.scope==='kombax'||s.scope==='platform-admin'||s.support_mode||s.platform_legal_required||s.birth_date_required)return null;
 if(!['direccion','economia','alumno','familia'].includes(role))return null;
 return {id,actor:s.id,role,manager:['direccion','economia'].includes(role)};
}
export function profileBillingAssistScope(s,tenantRef,w){
 const id=String(w?.profileId||'');if(!s?.id||s.club_id||s.scope!=='kombax'||s.support_mode||s.platform_legal_required||s.birth_date_required||!UUID.test(id)||tenantRef!==`profile:${id}`||!w.verified||!['marca','federacion'].includes(w.type)||!w.modules?.includes('organization_finance'))return null;
 return {id,actor:s.id,role:w.type,manager:true,profile:true};
}
export function selectProfileBillingPolicy(raw,scope,category){
 const p=Array.isArray(raw)&&raw.length===1?raw[0]:raw;
 if(!p||p.profile_id!==scope.id||p.category!==category||typeof p.enabled!=='boolean'||typeof p.show_cif!=='boolean'||typeof p.can_write!=='boolean'||p.formal_available!==false)throw Error('KX_ASSIST_BILLING_POLICY');
 return {receipt:p.enabled?'manual':'off',showCif:p.show_cif,canWrite:p.can_write};
}
export function sameBillingScope(a,b){return !!a&&!!b&&a.id===b.id&&a.actor===b.actor&&a.role===b.role&&Boolean(a.profile)===Boolean(b.profile);}
export function selectBillingPolicy(raw,scope,category){
 const p=Array.isArray(raw)&&raw.length===1?raw[0]:raw;
 if(!p||p.club_id!==scope.id||p.category!==category||!['off','manual','automatic'].includes(p.receipt_mode)||typeof p.invoice_enabled!=='boolean'||!['manual','automatic'].includes(p.delivery_mode)||(p.template?.show_cif!==undefined&&typeof p.template.show_cif!=='boolean')||p.invoice_formal_available!==false)throw Error('KX_ASSIST_BILLING_POLICY');
 return {receipt:p.receipt_mode,invoice:p.invoice_enabled,delivery:p.delivery_mode,showCif:typeof p.template?.show_cif==='boolean'?p.template.show_cif:null};
}
