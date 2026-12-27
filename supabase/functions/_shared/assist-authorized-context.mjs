// Fixed server-side read-only tools. Neither client nor model chooses an RPC,
// entity ID, role, arbitrary filter, query or SQL. The caller passes only the
// validated identity from the reservation's service-authorized context.
import {identityTenant} from './assist-management-gate.mjs';
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const money=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER?v:null;
const minor=v=>typeof v==='string'&&/^-?\d{1,30}$/.test(v)?v:null;
const obj=o=>o&&typeof o==='object'&&!Array.isArray(o);
const metric=(o,keys,validator)=>Object.fromEntries(keys.map(k=>[k,validator(o?.[k])]));
const complete=o=>Object.values(o).every(x=>x!==null);
const idMatches=(r,key,id)=>r?.[key]===id;
const CL_FIN=['direccion','secretaria','economia'];
const CL_PEOPLE=['direccion','secretaria','economia','coordinacion'];
const MONTHS=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const EN_MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
const labels={
 fees:['Cuotas y cargos de socios','Member fees and charges','Cotisations et charges','Quotas e cobranças','Quote e addebiti','Beiträge und Forderungen','ค่าธรรมเนียมสมาชิก','Mga singil sa miyembro'],
 cash:['Cobros confirmados y gastos','Confirmed payments and expenses','Encaissements et dépenses','Recebimentos e despesas','Incassi e spese','Bestätigte Zahlungen und Ausgaben','การชำระและค่าใช้จ่าย','Mga bayad at gastos'],
 oneoff:['Cobros puntuales y ventas directas','One-off payments and direct sales','Paiements ponctuels et ventes','Cobranças pontuais e vendas','Pagamenti una tantum e vendite','Einmalzahlungen und Verkäufe','การชำระครั้งเดียวและการขาย','Mga minsanang bayad at benta'],
 oneoff_queue:['Solicitudes de cobro puntuales','One-off payment requests','Demandes de paiement ponctuel','Pedidos de pagamento pontual','Richieste di pagamento','Einmalzahlungsanforderungen','คำขอชำระเงิน','Mga kahilingan sa bayad'],
 receipt:['Recibos de cuota','Membership receipts','Reçus de cotisation','Recibos de quotas','Ricevute delle quote','Beitragsbelege','ใบเสร็จสมาชิก','Mga resibo sa miyembro'],
 reconciliation:['Conciliación de transferencias','Transfer reconciliation','Rapprochement des virements','Conciliação de transferências','Riconciliazione dei bonifici','Überweisungsabgleich','การกระทบยอด','Pagtutugma ng transfer'],
 budget:['Presupuesto de caja anual','Annual cash budget','Budget annuel de trésorerie','Orçamento anual de caixa','Budget annuale di cassa','Jahresbudget','งบเงินสดประจำปี','Taunang cash budget'],
 reports:['Informes financieros activos','Active financial reports','Rapports financiers actifs','Relatórios financeiros ativos','Report finanziari attivi','Aktive Finanzberichte','รายงานการเงิน','Mga ulat sa pananalapi'],
 people:['Personas y grupos del club','Club people and groups','Membres et groupes','Pessoas e grupos','Persone e gruppi','Mitglieder und Gruppen','สมาชิกและกลุ่ม','Mga miyembro at grupo'],
 team:['Equipo autorizado','Authorized team','Équipe autorisée','Equipe autorizada','Team autorizzato','Berechtigtes Team','ทีมที่ได้รับอนุญาต','Awtorisadong koponan'],
 org:['Finanzas de la identidad','Identity finance','Finances de l’identité','Finanças da identidade','Finanze dell’identità','Finanzen der Identität','การเงินโปรไฟล์','Pananalapi ng profile'],
 brand:['Actividad de marca','Brand activity','Activité de la marque','Atividade da marca','Attività del marchio','Markenaktivität','กิจกรรมแบรนด์','Aktibidad ng brand'],
 federation:['Coordinación federativa','Federation coordination','Coordination fédérale','Coordenação federativa','Coordinamento federale','Verbandskoordination','การประสานงานสหพันธ์','Koordinasyon ng pederasyon'],
 professional:['Registro financiero profesional','Professional financial ledger','Registre financier professionnel','Registo financeiro profissional','Registro finanziario professionale','Berufliche Finanzbuchung','บัญชีการเงินผู้เชี่ยวชาญ','Talaan ng propesyonal na pananalapi'],
 competitor:['Visibilidad de competidor','Competitor visibility','Visibilité du compétiteur','Visibilidade do competidor','Visibilità del concorrente','Sichtbarkeit des Wettkämpfers','การมองเห็นผู้แข่งขัน','Visibility ng kalahok']
};
const localeOrder=['es','en','fr','pt','it','de','th','fil'];
const title=(key,locale)=>labels[key]?.[Math.max(0,localeOrder.indexOf(locale))]||labels[key]?.[0]||key;
const madridDay=(now)=>Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).filter(x=>['year','month','day'].includes(x.type)).map(x=>[x.type,Number(x.value)]));
export function assistPeriod(message,history=[],now=new Date()){
 const today=madridDay(now),q=norm(message),previous=norm(history.filter(x=>x.role==='user').at(-1)?.content||'');
 // Do not guess unsupported weekly, daily or custom date ranges.
 const utcDay=new Date(Date.UTC(today.year,today.month-1,today.day)),iso=d=>d.toISOString().slice(0,10),shift=(d,n)=>new Date(d.getTime()+n*86400000);
 if(/\b(?:entre el|desde el|hasta el|between|last \d+ days|ultimos \d+ dias)\b/.test(q))return {unsupported:true};
 if(/\b(?:hoy|ayer|today|yesterday|esta semana|semana pasada|this week|last week)\b/.test(q)){
  let from=utcDay,to=utcDay;
  if(/\b(?:ayer|yesterday)\b/.test(q))from=to=shift(utcDay,-1);
  if(/\b(?:esta semana|semana pasada|this week|last week)\b/.test(q)){const monday=shift(utcDay,-((utcDay.getUTCDay()+6)%7));from=/\b(?:semana pasada|last week)\b/.test(q)?shift(monday,-7):monday;to=/\b(?:semana pasada|last week)\b/.test(q)?shift(monday,-1):utcDay;}
  return {year:from.getUTCFullYear(),month:null,from:iso(from),to:iso(to),range_only:true,defaulted:false,basis:'Madrid calendar day or week'};
 }
 const isoDates=[...new Set(q.match(/\d{4}-\d{2}-\d{2}/g)||[])];
 if(isoDates.length){const v=isoDates[0],d=new Date(v+'T00:00:00Z');if(isoDates.length!==1||!Number.isFinite(d.getTime())||iso(d)!==v)return {unsupported:true};return {year:d.getUTCFullYear(),month:null,from:v,to:v,range_only:true,defaulted:false,basis:'explicit day'};}
 let y=today.year,m=today.month,selected=false;
 // Prior user request supplies a date only for a clear referential follow-up.
 const usePrevious=/^(?:y |and |ademas |also |entonces |what about)/.test(q)&&!(/\b(?:mes|ano|year|month|202\d|20\d\d)\b/.test(q)||MONTHS.concat(EN_MONTHS).some(v=>new RegExp('\\b'+v+'\\b').test(q)));
 const t=usePrevious?previous+' '+q:q;
 const explicitYears=[...new Set((t.match(/\b20\d\d\b/g)||[]).map(Number))];
 if(explicitYears.length>1)return {unsupported:true};
 if(explicitYears.length===1){y=explicitYears[0];m=null;selected=true;}
 const months=MONTHS.map((v,i)=>[v,EN_MONTHS[i]].some(x=>new RegExp('\\b'+x+'\\b').test(t))?i+1:null).filter(Boolean);
 if(months.length>1)return {unsupported:true};
 if(months.length===1){m=months[0];selected=true;}
 if(/\b(?:ano pasado|last year)\b/.test(t)){y=today.year-1;m=null;selected=true;}
 else if(/\b(?:este ano|this year|anual|annual)\b/.test(t)&&!months.length){m=null;selected=true;}
 if(/\b(?:mes pasado|last month)\b/.test(t)){y=today.month===1?today.year-1:today.year;m=today.month===1?12:today.month-1;selected=true;}
 else if(/\b(?:este mes|this month)\b/.test(t)){y=today.year;m=today.month;selected=true;}
 if(y<2000||y>2200)return {unsupported:true};
 const mm=m?String(m).padStart(2,'0'):'01';
 return {year:y,month:m,from:y+'-'+mm+'-01',to:m?new Date(Date.UTC(y,m,0)).toISOString().slice(0,10):y+'-12-31',defaulted:!selected,basis:'Madrid calendar period'};
}
// Caller RPC history is only accessible to the ticket owner. Use a bounded
// transcript (not arbitrary browser-supplied memory); no system/role spoofing.
export function ownedAssistHistory(rows,current){
 if(!Array.isArray(rows))return [];
 const safe=rows.filter(x=>['user','assistant'].includes(String(x?.role||'').toLowerCase())&&typeof x.content_text==='string').slice(-9).map(x=>({role:String(x.role).toLowerCase(),content:x.content_text.replace(/\u0000/g,'').slice(0,1600)}));
 if(safe.at(-1)?.role==='user'&&safe.at(-1)?.content===String(current).slice(0,1600))safe.pop();
 return safe.slice(-8);
}
export function assistIdentityProjection(identity){
 if(!identityTenant(identity))return {};
 const names=key=>Array.isArray(identity[key])?identity[key].slice(0,100).map(row=>typeof row?.nombre==='string'?row.nombre.slice(0,120):null).filter(Boolean):[];
 return {type:identity.entity_type,name:String(identity.entity_name||'').slice(0,180),groups:names('groups'),disciplines:names('disciplines'),tariffs:names('tariffs'),catalog_limit:100};
}
const inferred=(message,history)=>{
 const q=norm(message),follow=/^(?:y |and |ademas |also |entonces |what about)/.test(q);
 const previous=follow?norm(history.filter(x=>x.role==='user').at(-1)?.content||''):'';
 return q+' '+previous;
};
/**
 * @typedef {{role:string,content:string}} AssistHistoryEntry
 * @typedef {{entity_id?:string,entity_type?:string,entity_name?:string,groups?:unknown[],disciplines?:unknown[],tariffs?:unknown[]}} AssistReadIdentity
 * @typedef {{
 *   identity?: AssistReadIdentity,
 *   role?: string,
 *   message?: string,
 *   history?: AssistHistoryEntry[],
 *   locale?: string,
 *   read?: (name:string, args:Record<string,unknown>)=>Promise<any>,
 *   readCount?: (kind:string, club:string)=>Promise<number|null>,
 *   now?: Date,
 *   desiredKeys?: string[]|null
 * }} AssistContextOptions
 */
/** @param {AssistContextOptions} [options] */
export async function collectAssistContext({identity,role,message,history=[],locale='es',read,readCount,now=new Date(),desiredKeys=null}={}){
 if(!identityTenant(identity)||typeof read!=='function')return {data:{},sources:[],unavailable:[]};
 const id=identity.entity_id,type=identity.entity_type,q=inferred(message,history),period=assistPeriod(message,history,now),as_of=now.toISOString(),data={},sources=[],unavailable=[];
 const finance=/\b(?:finanz\w*|cobro\w*|cobrad\w*|cargo\w*|cuota\w*|pag\w*|ingreso\w*|saldo\w*|deuda\w*|vencid\w*|gasto\w*|factur\w*|recibo\w*|presupuesto\w*|concili\w*|transfer\w*|finance\w*|payment\w*|fees?|balance|income|expense\w*|budget|receipt\w*)\b/.test(q);
 const people=/\b(?:alumn\w*|soci\w*|miembr\w*|grupo\w*|disciplina\w*|persona\w*|member\w*|student\w*|group\w*)\b/.test(q);
 const team=/\b(?:equip\w*|monitor\w*|staff|team|coach\w*|entrenador\w*|personal administrativo)\b/.test(q);
 const receipt=/\b(?:recibo\w*|receipt\w*|comprobante\w*)\b/.test(q),reconcile=/\b(?:concili\w*|transfer\w*|reconcili\w*|validar pago\w*|validacion)\b/.test(q),budget=/\b(?:presupuest\w*|budget)\b/.test(q),report=/\b(?:informe\w*|report\w*)\b/.test(q),oneoff=/\b(?:puntual\w*|venta\w*|extern\w*|one off|direct sale\w*|no miembro\w*)\b/.test(q);
 const capture=async(key,fn)=>{
  try{const x=await fn();if(!obj(x))throw Error('UNVERIFIED');data[key]=x;sources.push({label:title(key,locale),as_of});}
  catch{unavailable.push(title(key,locale));}
 };
 const jobs=[];
 const doRead=(key,fn)=>{if(!desiredKeys||desiredKeys.includes(key))jobs.push(capture(key,fn));};
 if(type==='club'){
  if(finance&&CL_FIN.includes(role)&&!period.unsupported){
   if(period.range_only)unavailable.push(title('fees',locale));else doRead('fees',async()=>{
    const r=await read('app_finance_v2_dashboard_v150',{p_club_id:id,p_anio:period.year,p_mes:period.month,p_socio_id:null,p_grupo_id:null,p_disciplina_id:null,p_categoria:null,p_estado:null,p_regla_id:null,p_metodo:null,p_antiguedad:null,p_limit:25,p_offset:0});
    const totals=metric(r?.summary,['generado','cobrado','pendiente','vencido'],money);
    if(!idMatches(r,'club_id',id)||r.ok!==true||!complete(totals)||count(r.total_rows)===null)throw Error('UNVERIFIED');
    return {...totals,currency:'EUR',charge_count:r.total_rows,unvalidated_payment_count:count(r.pending_validation),period,as_of,basis:'member charges by charge period; collected = verified payments attributed to charges, not cash-period income; overdue at current date'};
   });
   doRead('cash',async()=>{
    const r=await read('app_kx_finance_expenses_v1',{p_club_id:id,p_from:period.from,p_to:period.to});
    const t=metric(r?.summary,['income_received','expense_recorded','expense_paid','cash_balance'],money);
    if(r?.from!==period.from||r?.to!==period.to||!complete(t))throw Error('UNVERIFIED');
    const breakdown=metric(r.summary,['member_income','oneoff_income','legacy_counter_income'],money);
    const verifiedBreakdown=complete(breakdown)&&Math.abs(breakdown.member_income+breakdown.oneoff_income+breakdown.legacy_counter_income-t.income_received)<0.011;
    return {...t,...(verifiedBreakdown?breakdown:{}),currency:'EUR',period,basis:verifiedBreakdown?'cash-period income already includes these three confirmed income streams; do not add them again':'cash-period income and expenses; source composition not confirmed, do not add other streams to this total'};
   });
   if(oneoff||receipt||/\b(?:cobrad\w*|ingreso\w*|recaud\w*|saldo\w*|income|collect\w*)\b/.test(q))doRead('oneoff',async()=>{
    const r=await read('app_kx_manual_finance_projection_v1',{p_club:id,p_from:period.from,p_to:period.to,p_limit:200,p_offset:0});
    const t=metric(r,['oneoff_minor','counter_minor','total_minor'],minor);
    if(!idMatches(r,'club_id',id)||r.from!==period.from||r.to!==period.to||r.currency!=='EUR'||r.basis!=='validated_additional_income'||!complete(t)||count(r.count)===null||BigInt(t.oneoff_minor)+BigInt(t.counter_minor)!==BigInt(t.total_minor))throw Error('UNVERIFIED');
    const all=Array.isArray(r.rows)&&r.rows.length===r.count&&r.count<201&&r.rows.every(x=>['oneoff','counter'].includes(x?.source));
    return {...t,currency:'EUR',confirmed_count:r.count,receipt_count:all?r.rows.filter(x=>typeof x.receipt_no==='string'&&x.receipt_no.length>0).length:null,period,basis:'only confirmed real additional income by settlement date, not unconfirmed requests; separate from fees and already-included cash total'};
   });
   if(receipt&&period.range_only)unavailable.push(title('receipt',locale));
   if(receipt&&!period.range_only)doRead('receipt',async()=>{
    const r=await read('app_finance_v2_explorer_v155',{p_club_id:id,p_kind:'recibos',p_query:null,p_status:null,p_scope:'active',p_limit:5,p_offset:0,p_filters:{year:period.year,month:period.month}});
    if(r?.kind!=='recibos'||r.scope!=='active'||count(r.total)===null)throw Error('UNVERIFIED');
    return {active_fee_receipts:r.total,period,basis:'active receipt documents for filtered charges; excludes archived and oneoff receipts'};
   });
  }else if(finance&&(period.unsupported||!CL_FIN.includes(role)))unavailable.push(title('fees',locale));
  // These snapshots are not year/month filtered; their basis is explicit.
  if(oneoff&&CL_FIN.includes(role))doRead('oneoff_queue',async()=>{
   const r=await read('app_kx_collection_list_v1',{p_club_id:id});
   if(!Array.isArray(r)||r.some(x=>x?.club_id!==id||typeof x.state!=='string'))throw Error('UNVERIFIED');
   // The underlying list returns at most 200; no extrapolation if the cap was reached.
   const rows=r.filter(x=>x.demo!==true&&['pending','reported','overdue','scheduled','provider_review'].includes(x.state));
   return {open_count:r.length<200?rows.length:null,page_open_count:rows.length,complete:r.length<200,as_of,basis:'current one-off payment requests, up to 200 rows; no payment links or names'};
  });
  if(reconcile&&CL_FIN.includes(role))doRead('reconciliation',async()=>{
   const r=await read('app_kx_manual_reconciliation_v1',{p_club:id,p_state:'open',p_limit:1,p_offset:0});
   if(!idMatches(r,'club_id',id)||r.state!=='open'||r.basis!=='manual_transfer_reconciliation'||count(r.total)===null)throw Error('UNVERIFIED');
   return {open_transfers:r.total,basis:'all currently open manual oneoff/counter transfers, not fee payments',as_of};
  });
  if(budget&&CL_FIN.includes(role)&&!period.unsupported)doRead('budget',()=>readBudget(read,'club',id,period.year));
  if(report&&CL_FIN.includes(role))doRead('reports',async()=>{
   const r=await read('app_finance_v2_explorer_v155',{p_club_id:id,p_kind:'informes',p_query:null,p_status:null,p_scope:'active',p_limit:5,p_offset:0,p_filters:{}});
   if(r?.kind!=='informes'||r.scope!=='active'||count(r.total)===null)throw Error('UNVERIFIED');
   return {active_reports:r.total,basis:'all active report records, not documents generated by this conversation',as_of};
  });
  if(people&&CL_PEOPLE.includes(role))doRead('people',async()=>{
   if(typeof readCount!=='function')throw Error('UNVERIFIED');
   // The RLS scope may be narrower for coordinator, so only label whole-club
   // counts for the explicitly established full-read roles.
   const active_groups=await readCount('active_groups',id);
   let active_members=null;
   if(CL_FIN.includes(role))active_members=await readCount('active_members',id);
   if(count(active_groups)===null&&count(active_members)===null)throw Error('UNVERIFIED');
   return {active_groups:count(active_groups),active_members:count(active_members),as_of,basis:'exact RLS-visible active groups and active member counts, not a paginated catalog'};
  });
  if(team&&CL_PEOPLE.includes(role))doRead('team',async()=>{
   const r=await read('app_kombax_club_team_v051',{p_club_id:id});if(!Array.isArray(r)||r.some(x=>typeof x.rol!=='string'))throw Error('UNVERIFIED');
   const roles={};for(const row of r){if(!['direccion','secretaria','economia','comunicacion','monitor','coordinacion'].includes(row.rol))continue;roles[row.rol]=(roles[row.rol]||0)+1;}
   return {active_team_rows:r.length,roles,as_of,basis:'authorized active club team rows; people with more than one role may appear in multiple counts'};
  });
 }else if(['marca','federacion'].includes(type)){
  if((finance||report)&&!period.unsupported)doRead('org',async()=>{
   const r=await read('app_kx_org_finance_v1',{p_profile_id:id,p_filters:{date_from:period.from,date_to:period.to},p_offset:0,p_limit:1});
   if(!idMatches(r,'profile_id',id)||r.profile_type!==type||r.source!=='manual_r120'||!Array.isArray(r.totals)||count(r.total)===null)throw Error('UNVERIFIED');
   const totals=r.totals.map(x=>({...metric(x,['income_minor','expense_minor','refund_minor'],minor),currency:['EUR','USD','GBP'].includes(x.currency)?x.currency:null,posted_count:count(x.posted_count),cancelled_count:count(x.cancelled_count)}));
   if(totals.some(x=>!complete(x)))throw Error('UNVERIFIED');
   return {totals,record_count:r.total,period,basis:'manual ledger only, per currency, done entries; not Stripe or fiscal invoices'};
  });
  if(budget&&!period.unsupported){if(type==='federacion')doRead('budget',()=>readBudget(read,'federation',id,period.year));else unavailable.push(title('budget',locale));}
  if(type==='marca'&&/\b(?:campan\w*|marca|producto\w*|propuesta\w*|colabor\w*|marketing|campaign\w*|product\w*|team|equip\w*)\b/.test(q))doRead('brand',async()=>{
   const r=await read('app_kombax_brand_workspace_v223',{p_brand_profile_id:id});
   const t=metric(r?.analytics,['campaigns_total','campaigns_active','campaigns_open','proposals_total','proposals_pending','proposals_accepted','proposals_completed'],count);
   if(r?.profile?.id!==id||!complete(t))throw Error('UNVERIFIED');
   return {...t,as_of,basis:'brand workspace campaigns and proposals only; no private prospect names'};
  });
  if(type==='federacion'&&/\b(?:club\w*|federad\w*|licencia\w*|afilia\w*|federacion|license\w*)\b/.test(q))doRead('federation',async()=>{
   const keys={federates_active:'federation.federates.read',clubs_active:'federation.clubs.read',licenses_pending:'federation.licenses.read',licenses_expiring:'federation.licenses.read'};
   const checks=await Promise.all(Object.entries(keys).map(async([k,c])=>[k,await read('app_kombax_federation_team_has_capability_v200',{p_federation_profile_id:id,p_capability:c}).catch(()=>false)===true]));
   if(!checks.some(([,v])=>v))throw Error('UNVERIFIED');
   const r=await read('app_kombax_federation_context_v200',{p_federation_profile_id:id});if(r?.profile?.id!==id)throw Error('UNVERIFIED');
   const projected=Object.fromEntries(checks.map(([k,v])=>[k,v?count(r.kpis?.[k]):null]));
   if(Object.values(projected).every(x=>x===null))throw Error('UNVERIFIED');
   return {...projected,as_of,basis:'capability-checked current federation KPIs only'};
  });
 }else if(type==='profesional'&&finance)doRead('professional',async()=>{
  const r=await read('app_kombax_professional_finance_v199',{p_profile_id:id});
  if(!idMatches(r,'profile_id',id)||r?.flags?.processes_money!==false)throw Error('UNVERIFIED');
  const t=metric(r.kpis,['generated','collected','pending','expenses','net'],money);
  if(!complete(t))throw Error('UNVERIFIED');
  return {...t,basis:'lifetime internal professional ledger; not a period-filtered payment or fiscal total; currency aggregation as returned by native API',as_of};
 });
 else if(type==='competidor'&&/\b(?:perfil|visibilidad|disponib\w*|competidor|visibility|availability)\b/.test(q))doRead('competitor',async()=>{
  const r=await read('app_kombax_fighter_discovery_me_v221',{p_competitor_profile_id:id});
  if(!idMatches(r,'competitor_profile_id',id)||typeof r.discoverable!=='boolean')throw Error('UNVERIFIED');
  return {discoverable:r.discoverable,as_of,basis:'current sports discovery visibility only'};
 });
 await Promise.all(jobs);
 // Stable output independent of parallel RPC completion order.
 return {data:Object.fromEntries(Object.entries(data).sort(([a],[b])=>a.localeCompare(b))),sources:sources.sort((a,b)=>a.label.localeCompare(b.label)),unavailable:[...new Set(unavailable)].sort(),period:period.unsupported?null:period,period_unsupported:period.unsupported===true};
}
async function readBudget(read,scope,id,year){
 const r=await read('app_kx_annual_cash_budget_v1',{p_scope:scope,p_subject:id,p_year:year,p_currency:'EUR'});
 if(r?.scope!==scope||r.subject_id!==id||r.year!==year||r.currency!=='EUR'||!['validated_cash','manual_r120_done'].includes(r.basis))throw Error('UNVERIFIED');
 const actual=metric(r,['actual_income_minor','actual_expense_minor','actual_refund_minor','actual_balance_minor'],minor);
 if(!complete(actual))throw Error('UNVERIFIED');
 return {...actual,planned_income_minor:minor(r.planned_income_minor),planned_outflow_minor:minor(r.planned_outflow_minor),planned_balance_minor:minor(r.planned_balance_minor),year,currency:'EUR',basis:r.basis+'; null plan means not configured'};
}

// Optional exact native free reads. A human-visible deterministic request maps
// to one known aggregate source group; the free channel never accepts chat
// text, arbitrary input, records or a model-selected action.
const directReadKinds={
 club_people:{type:'club',q:'alumnos y grupos',keys:['people']},
 club_team:{type:'club',q:'equipo',keys:['team']},
 club_finance:{type:'club',q:'finanzas cobrado',keys:['fees','cash','oneoff']},
 club_receipts:{type:'club',q:'recibos de cuota y cobro puntual',keys:['receipt','oneoff']},
 club_reconciliation:{type:'club',q:'conciliacion',keys:['reconciliation']},
 club_budget:{type:'club',q:'presupuesto anual',keys:['budget']},
 club_reports:{type:'club',q:'informe',keys:['reports']},
 org_finance:{type:['marca','federacion'],q:'finanzas',keys:['org']},
 brand_activity:{type:'marca',q:'campanas marca',keys:['brand']},
 federation_kpis:{type:'federacion',q:'licencias federacion clubes federados',keys:['federation']},
 professional_finance:{type:'profesional',q:'finanzas',keys:['professional']},
 competitor_visibility:{type:'competidor',q:'perfil competidor visibilidad',keys:['competitor']}
};
export function nativeAssistReadPlan(kind,type,year,month){
 if(typeof kind!=='string'||!Object.hasOwn(directReadKinds,kind))return null;
 const x=directReadKinds[kind];if(!(Array.isArray(x.type)?x.type.includes(type):x.type===type))return null;
 if(year!==undefined&&(!Number.isInteger(year)||year<2000||year>2200)||month!==undefined&&(!Number.isInteger(month)||month<1||month>12||year===undefined))return null;
 return {message:x.q+(year===undefined?'':' '+year+(month===undefined?'':' '+MONTHS[month-1])),desiredKeys:x.keys};
}
