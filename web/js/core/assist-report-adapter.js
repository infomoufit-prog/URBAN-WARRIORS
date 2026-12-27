// Read-only sources, exact actor and tenant; no untrusted RPC name or SQL.
import {client} from './backend.js';
import {releaseReady} from './release-readiness.js';
import {financeDashboardArgs,quotaSummary} from './assist-grounded.js';
import {brandFinanceProjection,brandFinanceFormat} from './brand-finance.js';
import {competitionReportState,competitionReportEventId} from './federated-competition-report-model.js';
import {federatedCompetitionReportPdf} from './federated-competition-report-pdf.js';
import {financePdf,financePdfMoney} from './private-finance-pdf.js';
import {brandFinanceCopy} from '../i18n/brand-finance-copy.js';
import {assistGroundedCopy} from '../i18n/assist-grounded-copy.js';
import {localeTag} from '../i18n/formatters.js';
const uuid=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const clubFinanceRoles=['direccion','secretaria','economia'];
const clubEventRoles=['direccion','secretaria','coordinacion'];
const fail=()=>{throw Error('KX_ASSIST_REPORT_UNAVAILABLE');};
export function assistReportScope({session,workspace,tenantRef,kind='auto',eventId=null,ready=releaseReady}={}){
 if(!session?.id||session.support_mode||session.platform_legal_required||session.birth_date_required||['platform-admin','owner-support'].includes(session.scope))return null;
 const cid=String(session.club_id||''),pid=String(workspace?.profileId||''),role=session.rol;
 if(cid){if(!uuid.test(cid)||tenantRef!=='club:'+cid||session.scope==='kombax'||session.active_club_role&&session.active_club_role!==role)return null;
  if(kind==='event')return clubEventRoles.includes(role)?{kind:competitionReportEventId(eventId)&&ready('eventCompetitionReport20212')?'event':'handoff',actorType:'club',actorId:cid,eventId,actor:session.id,route:'my-events'}:null;
  if(!['auto','finance','native'].includes(kind))return null;
  if(clubFinanceRoles.includes(role))return {kind:kind==='native'?'handoff':'club',actor:session.id,actorId:cid,role,route:'finance',name:String(session.club?.nombre||'KOMBAX'),logo:String(session.club?.logo_url||'')};
  if(['alumno','familia'].includes(role))return {kind:'handoff',actor:session.id,actorId:cid,role,route:'finance'};
  return null;
 }
 if(session.scope!=='kombax')return null;
 if(pid){
  if(!uuid.test(pid)||tenantRef!=='profile:'+pid)return null;
  if(kind==='event'){if(!workspace.modules?.includes('organizer_events')&&workspace.type!=='federacion')return null;return {kind:competitionReportEventId(eventId)&&ready('eventCompetitionReport20212')?'event':'handoff',actorType:'perfil_directo',actorId:pid,eventId,actor:session.id,route:workspace.modules?.includes('organizer_events')?'organizer_events':'events'};}
  if(!['auto','finance','native'].includes(kind))return null;
  if(['marca','federacion'].includes(workspace.type)){
   const enabled=workspace.verified===true&&workspace.modules?.includes('organization_finance')&&ready(workspace.type==='marca'?'brandFinance':'federationFinanceWorkspace');
   return {kind:kind!=='native'&&enabled?'org':'handoff',actor:session.id,actorId:pid,profileType:workspace.type,route:'organization_finance'};
  }
  if(workspace.type==='profesional'&&workspace.modules?.includes('professional_finance'))return {kind:'handoff',actor:session.id,actorId:pid,route:'professional_finance'};
  return {kind:'handoff',actor:session.id,actorId:pid,route:'identity_profile'};
 }
 if(tenantRef&&tenantRef!=='account:'+session.id)return null;
 return {kind:'handoff',actor:session.id,route:'profile'};
}
const ALLOWED=new Set(['app_finance_v2_flags_v143','app_finance_v2_dashboard_v150','app_kx_org_finance_v1','app_kx_event_federated_competition_report_v1']);
export async function readAssistReportRpc(name,args,actor,assertCurrent){
 if(!ALLOWED.has(name))fail();
 assertCurrent();if(client.session?.user?.id!==actor||!client.session.access_token)fail();
 await client.fresh();assertCurrent();if(client.session?.user?.id!==actor||!client.session.access_token)fail();
 const token=client.session.access_token,verify=()=>{assertCurrent();if(client.session?.user?.id!==actor||client.session?.access_token!==token)fail();};
 const response=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 verify();if(!response.ok)fail();const data=await response.json();verify();return data;
}
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export async function loadAssistReport(scope,{year='',detail=false,locale='es',assertCurrent=()=>{},read=readAssistReportRpc,copy}={}){
 if(!scope||!['club','org','event'].includes(scope.kind)||year&&!/^20\d\d$/.test(year)||typeof detail!=='boolean'||typeof copy!=='function')fail();
 const rpc=async(name,args)=>{assertCurrent();const data=await read(name,args,scope.actor,assertCurrent);assertCurrent();return data;};
 const money=v=>financePdfMoney(v);
 if(scope.kind==='club'){
  if(detail)fail(); // full historical dataset requires native snapshot-generation workflow
  const flags=await rpc('app_finance_v2_flags_v143',{p_club_id:scope.actorId});
  if(flags?.finance_v2_enabled!==true||flags?.finance_dashboard_v2_enabled!==true||flags?.finance_reports_enabled!==true)fail();
  const raw=await rpc('app_finance_v2_dashboard_v150',financeDashboardArgs(scope.actorId,year));
  if(raw?.ok!==true||raw?.club_id!==scope.actorId||['generado','cobrado','pendiente','vencido'].some(k=>!/^\d+(?:\.\d+)?$/.test(String(raw.summary?.[k]??''))))fail();
  const summarized=quotaSummary(raw);if(Object.values(summarized).some(v=>!finite(v)||v<0))fail();
  const pairs=Object.entries(summarized).map(([k,v])=>[assistGroundedCopy(k,locale),v,money(v)]);
  // Only aggregated quota data; not a complete treasury report, not a stored snapshot.
  const input={title:copy('clubTitle',locale),subtitle:year||copy('all',locale),notice:copy('quotaNotice',locale),provenance:'app_finance_v2_dashboard_v150 · '+new Date().toISOString(),brand:{name:scope.name,logo:scope.logo},summary:pairs.map(([k,,v])=>[k,v]),bars:pairs};
  return {kind:'finance',fingerprint:JSON.stringify([scope.actorId,year,scope.name,scope.logo,summarized]),input};
 }
 if(scope.kind==='org'){
  const filters=year?{date_from:year+'-01-01',date_to:year+'-12-31'}:{};
  const raw=await rpc('app_kx_org_finance_v1',{p_profile_id:scope.actorId,p_filters:filters,p_offset:0,p_limit:detail?200:1});
  const data=brandFinanceProjection(scope.actorId,raw,scope.profileType);
  if(data.totals.some(t=>!Number.isSafeInteger(t.posted_count)||t.posted_count<0||!Number.isSafeInteger(t.cancelled_count)||t.cancelled_count<0)||data.totals.reduce((n,t)=>n+t.posted_count+t.cancelled_count,0)!==data.total||new Set(data.totals.map(t=>t.currency)).size!==data.totals.length)fail();
  if(data.offset!==0||data.limit!==(detail?200:1)||data.rows.length>data.limit||detail&&data.total!==data.rows.length||typeof data.name!=='string'||!data.name.trim()||data.name.length>500)fail();
  const L=key=>brandFinanceCopy(key,locale),amt=(v,c)=>brandFinanceFormat(BigInt(v),c,localeTag(locale));
  const summary=data.totals.flatMap(t=>[['income','income_minor'],['expense','expense_minor'],['refund','refund_minor'],['balance','balance_minor']].map(([label,key])=>[L(label)+' · '+t.currency,amt(t[key],t.currency)]));
  const one=data.totals.length===1?data.totals[0]:null;
  const monthly=data.monthly.filter(r=>!one||r.currency===one.currency);
  const bars=one?monthly.flatMap(r=>[['income','income_minor'],['expense','expense_minor'],['refund','refund_minor']].filter(([,key])=>BigInt(r[key])<=BigInt(Number.MAX_SAFE_INTEGER)).map(([k,key])=>[r.month+' · '+L(k),Number(BigInt(r[key]))/100,amt(r[key],r.currency)])):[];
  const rows=detail?data.rows.map(r=>[String(r.occurred_on||'—'),String(r.title||'—').slice(0,180),L(r.kind),amt(r.amount_minor,r.currency),L(r.state==='done'?'posted':r.state)]):[];
  const sections=[{title:L('filters'),fields:[[L('from'),filters.date_from||L('all')],[L('to'),filters.date_to||L('all')],[L('records'),String(data.total)]]},...data.totals.map(t=>({title:L('monthly')+' · '+t.currency,fields:data.monthly.filter(r=>r.currency===t.currency).map(r=>[r.month,[L('income')+' '+amt(r.income_minor,r.currency),L('expense')+' '+amt(r.expense_minor,r.currency),L('refund')+' '+amt(r.refund_minor,r.currency)].join(' · ')])})),...data.totals.flatMap(t=>['income','expense'].map(k=>({title:L(k==='income'?'incomeBreakdown':'expenseBreakdown')+' · '+t.currency,fields:data.breakdown.filter(r=>r.currency===t.currency&&r.kind===k).map(r=>[r.other_group?L('remainingCategories'):L(r.category)||r.category,amt(r.amount_minor,r.currency)])})))];
  const input={title:L(scope.profileType==='federacion'?'fedReport':'report'),subtitle:L(detail?'detail':'summary'),notice:L('noFiscal')+' · '+L('separate')+(data.monthlyLimited.length?' · '+copy('limited',locale):''),provenance:L('source')+' · '+new Date().toISOString(),brand:{name:data.name},cover:detail,summary:summary.length?summary:[[L('noActivity'),'—']],bars,sections,rows,tableHeaders:detail?[L('date'),L('concept'),L('kind'),L('amount'),L('records')]:[],tableKeys:detail?[2,4,2,2,2]:[]};
  const fingerprint=JSON.stringify([scope.actorId,scope.profileType,year,data.name,data.total,data.totals,data.monthly,data.monthlyLimited,data.breakdown,detail?rows:null]);
  return {kind:'finance',input,fingerprint};
 }
 const args={p_event:scope.eventId,p_actor_type:scope.actorType,p_actor_id:scope.actorId,p_detail:detail},reportScope={eventId:scope.eventId,actorType:scope.actorType,actorId:scope.actorId};
 const data=competitionReportState(await rpc('app_kx_event_federated_competition_report_v1',args),reportScope,detail);
 return {kind:'event',data,scope:reportScope,fingerprint:data.snapshot_key};
}
export function generateAssistReportPdf(report,locale){return report.kind==='event'?federatedCompetitionReportPdf(report.data,report.scope,{locale}):financePdf(report.input);}
