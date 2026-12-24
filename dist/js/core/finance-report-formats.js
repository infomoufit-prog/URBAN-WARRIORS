import {formatNumber} from '../i18n/formatters.js';
import {financePdfMoney,financePdfDate} from './private-finance-pdf.js';
import {financeReportFormatCopy as C} from '../i18n/finance-report-formats-copy.js';

// Executive and detailed views are projections of the SAME immutable report id/version.
// Never fetch current balances, create a second snapshot, or copy individual rows for the executive view.
export function executiveReportInput(payload,expectedClub,expectedId,locale){
 if(!payload||!expectedClub||payload.club_id!==expectedClub||payload.id!==expectedId||!payload.identificador||!payload.snapshot?.totales)throw Error('FINANCE_REPORT_FORBIDDEN');
 const snap=payload.snapshot,t=snap.totales,club=snap.club||{};
 if(club.id&&club.id!==expectedClub)throw Error('FINANCE_REPORT_FORBIDDEN');
 const L=k=>C(k,locale),money=key=>financePdfMoney(t[key]);
 const metrics=[['generated','generado'],['collected','cobrado'],['pending','pendiente'],['overdue','vencido']];
 const tags=Object.entries(snap.filtros_etiquetas||{}).filter(([,v])=>['string','number'].includes(typeof v)&&String(v).trim());
 const count=Number.isInteger(payload.dataset_rows)?payload.dataset_rows:(Number.isInteger(snap.dataset_rows)?snap.dataset_rows:null);
 const ratio=t.porcentaje_cobro==null||!Number.isFinite(Number(t.porcentaje_cobro))?'—':formatNumber(t.porcentaje_cobro,{locale,maximumFractionDigits:2})+' %';
 const members=t.alumnos_con_deuda==null||!Number.isInteger(Number(t.alumnos_con_deuda))?'—':String(t.alumnos_con_deuda);
 const period=snap.periodo||{};
 return {
  title:L('executive')+' · '+String(snap.titulo||payload.titulo||'KOMBAX'),
  subtitle:L('period')+': '+financePdfDate(period.desde)+' – '+financePdfDate(period.hasta),
  notice:L('privateReport')+' · '+L('executiveScope'),
  provenance:[payload.identificador,L('version')+' '+String(payload.version??snap.version??'—'),String(snap.generado_en||payload.generado_en||'—'),L('records')+': '+(count??'—'),L('noChange')].join(' · '),
  brand:{name:String(club.nombre||'KOMBAX'),logo:club.logo_url||''},
  summary:[...metrics.map(([label,key])=>[L(label),money(key)]),[L('ratio'),ratio],[L('members'),members]],
  bars:metrics.filter(([,key])=>t[key]!=null&&Number.isFinite(Number(t[key]))).map(([label,key])=>[L(label),Number(t[key]),money(key)]),
  sections:tags.length?[{title:L('filters'),fields:tags}]:[],
 };
}
