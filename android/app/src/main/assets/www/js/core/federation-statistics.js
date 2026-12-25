import {federationKpi,federationLicenseDue,pendingLicenseStates} from './federation-workspace.js';
import {federationStatisticsCopy as C} from '../i18n/federation-statistics-copy.js';
import {localeTag} from '../i18n/formatters.js';
const states=new Set(['draft','pending','submitted','under_review','needs_information','active','rejected','expired','suspended','cancelled']);
const clean=value=>String(value??'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,180);
const field=v=>clean(v)||null;
const metrics=[['federates','federates_active'],['pendingLicenses','licenses_pending'],['expiryLicenses','licenses_expiring'],['clubsActive','clubs_active']];
// This projection deliberately never copies holders, license numbers, contact details, documents or actor ids.
// License row ids are used transiently for duplicate detection and then discarded.
export function federationStatisticsSnapshot(profileId,data,access,{capturedAt=new Date().toISOString()}={}){
 if(!profileId||String(data?.profile?.id)!==String(profileId)||!(access instanceof Set))throw Error('KX_FED_STATISTICS_SCOPE');
 const canLicenses=access.has('federation.licenses.read'),canClubs=access.has('federation.clubs.read');
 const clubs=canClubs&&Array.isArray(data.clubs)?new Map(data.clubs.filter(x=>x?.club_id&&field(x.club_name)).map(x=>[String(x.club_id),clean(x.club_name)])):null;
 const seen=new Set(),rows=canLicenses&&Array.isArray(data.licenses)?data.licenses.filter(r=>r?.id&&!seen.has(String(r.id))&&seen.add(String(r.id))).map(r=>Object.freeze({
  status:states.has(r.status)?r.status:'unknownStatus',discipline:field(r.discipline),season:field(r.season),expires_at:typeof r.expires_at==='string'?r.expires_at.slice(0,10):null,
  club:!canClubs?undefined:r.club_id?(clubs?.has(String(r.club_id))?String(r.club_id):'unknownClub'):'noClub'
 })):null;
 return Object.freeze({name:clean(data.profile.name)||'KOMBAX',capturedAt,canLicenses,canClubs,clubs:clubs?Object.freeze([...clubs.entries()].sort((a,b)=>a[1].localeCompare(b[1]))):null,
 rows:rows?Object.freeze(rows):null,overall:Object.freeze(metrics.map(([key,rpc])=>Object.freeze([key,federationKpi(data,access,rpc)])))});
}
const groups=(rows,key)=>{const m=new Map();for(const r of rows){const v=r[key]??'unknown';m.set(v,(m.get(v)||0)+1);}return [...m].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0])));};
export function federationStatisticsFilters(snapshot){
 if(!snapshot.rows)return {status:[],discipline:[],season:[],club:[]};
 const options=k=>groups(snapshot.rows,k).map(([v])=>v).sort((a,b)=>String(a).localeCompare(String(b)));
 return {status:options('status'),discipline:options('discipline'),season:options('season'),club:snapshot.clubs?options('club'):[]};
}
export function federationStatisticsView(snapshot,requested={},today=new Date().toISOString().slice(0,10)){
 const raw=federationStatisticsFilters(snapshot),filters={};
 for(const k of ['status','discipline','season','club']){const v=String(requested[k]??'');filters[k]=v&&raw[k].includes(v)?v:'';}
 if(!snapshot.rows)return {filters,total:null,visible:null,metrics:[],groups:[],overall:snapshot.overall};
 const rows=snapshot.rows.filter(r=>Object.entries(filters).every(([k,v])=>!v||(r[k]??'unknown')===v));
 const count=fn=>rows.filter(fn).length;
 const summary=[['licenses',rows.length],['active',count(r=>r.status==='active')],['pending',count(r=>pendingLicenseStates.includes(r.status))],['overdue',count(r=>federationLicenseDue(r,today)==='past')],['soon',count(r=>federationLicenseDue(r,today)==='soon')]];
 const dimensions=[['status','distribution'],['discipline','byDiscipline'],['season','bySeason'],...(snapshot.clubs?[['club','byClub']]:[])];
 return {filters,total:snapshot.rows.length,visible:rows.length,metrics:summary,overall:snapshot.overall,groups:dimensions.map(([key,title])=>({key,title,values:groups(rows,key)}))};
}
export function federationStatisticsLabel(key,value,snapshot,locale){const L=k=>C(k,locale);if(key==='status')return L(value)||L('unknownStatus');if(key==='club')return value==='noClub'||value==='unknownClub'?L(value):snapshot.clubs?.find(x=>x[0]===value)?.[1]||L('unknownClub');return value==='unknown'?L('unknown'):String(value??L('unknown'));}
export function federationStatisticsPdfInput(snapshot,view,{format='summary',locale='es'}={}){
 if(!['summary','detailed'].includes(format)||!snapshot||!view||view.visible===null&&view.overall.every(([,v])=>v==null))throw Error('KX_FED_STATISTICS_UNAVAILABLE');
 const L=k=>C(k,locale),n=v=>v==null?'—':new Intl.NumberFormat(localeTag(locale)).format(v),ratio=v=>view.visible?new Intl.NumberFormat(localeTag(locale),{maximumFractionDigits:1}).format(v/view.visible*100)+' %':'—';
 const detailed=format==='detailed',filters=Object.entries(view.filters).filter(([,v])=>v).map(([k,v])=>[L(k),federationStatisticsLabel(k,v,snapshot,locale)]);
 const summary=[...view.metrics.map(([key,v])=>[L(key),n(v)]),...view.overall.filter(([,v])=>v!=null).map(([key,v])=>[L('allSnapshot')+' · '+L(key),n(v)])];
 const statusGroups=view.groups.find(g=>g.key==='status');
 return {title:L('report'),subtitle:L(detailed?'detail':'summary'),notice:L('private')+' · '+L('notHistory')+' · '+L('scope'),provenance:L('source')+' · '+L('captured')+': '+snapshot.capturedAt+' · '+L('allTotals')+': '+n(view.total),cover:detailed,brand:{name:snapshot.name,logo:''},summary,
 bars:(statusGroups?.values||[]).map(([v,c])=>[federationStatisticsLabel('status',v,snapshot,locale),c,n(c)]),
 sections:[{title:L('filters'),fields:filters.length?filters:[[L('status'),L('all')],[L('discipline'),L('all')],[L('season'),L('all')],...(snapshot.clubs?[[L('club'),L('all')]]:[]) ]},{title:L('scope'),fields:[[L('filtered'),n(view.visible)],[L('allTotals'),n(view.total)]]}],
 ...(detailed?{tableHeaders:[L('distribution'),L('group'),L('count'),L('share')],tableKeys:[2,3,1,1],rows:view.groups.flatMap(g=>g.values.map(([v,c])=>[L(g.title),federationStatisticsLabel(g.key,v,snapshot,locale),n(c),ratio(c)]))}:{})};
}
