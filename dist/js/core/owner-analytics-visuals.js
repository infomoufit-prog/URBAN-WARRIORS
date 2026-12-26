import {ownerAnalyticsVisualCopy as visualCopy} from '../i18n/owner-analytics-visual-copy.js';
import {ownerAnalyticsSeries} from '../ui/owner-command-center.js';
import {esc} from './utils.js';
import {ownerReportKind} from './owner-insights-r278.js';
// Only the columns collected by the existing authenticated aggregate RPC.
export const ownerMetricFields=Object.freeze(['new_accounts','sessions','attendance_records','fees_created','payments_validated','payments_amount','receipts_issued','community_posts','social_posts','social_comments','social_likes','social_messages','showcase_leads','notifications_created','push_sent','invitations_created','audited_actions','active_clubs','accounts_total','active_students','storage_objects','storage_bytes']);
export function ownerChartModel(metrics,key){
 const daily=Array.isArray(metrics?.daily)?metrics.daily:[],series=ownerAnalyticsSeries(daily,key);
 const wanted=Number(metrics?.days);const observed=new Set(series.rows.filter(r=>r.value!==null).map(r=>r.date)).size;
 return {...series,observed,wanted:Number.isInteger(wanted)&&wanted>=7&&wanted<=365?wanted:null};
}
// Independent reads remain reachable even if the primary metrics RPC is unavailable.
export function ownerReportPeriod(metrics){const n=Number(metrics?.days);return Number.isInteger(n)&&n>=7&&n<=365?n:90;}
export function bindOwnerReportIndex(panel,{metrics,valid,open,fail}){
 for(const button of panel.querySelectorAll('[data-owner-report-select]')){
  button.addEventListener('click',async()=>{if(!valid())return;const kind=ownerReportKind(button.dataset.ownerReportSelect),select=panel.querySelector('#kx-owner-report-kind');if(select)select.value=kind;button.disabled=true;try{await open(ownerReportPeriod(metrics),kind);}catch(error){if(valid())fail(error);}finally{button.disabled=false;}});
 }
}
export function ownerMetricGraph(metrics,key,{label=key,mode='bars',format=v=>v==null?'—':String(v),copy={}}={}){
 const {rows,segments,max,observed,wanted}=ownerChartModel(metrics,key);
 if(max===null)return '<div class="kx-owner-chart-empty" role="status"><p class="muted">'+esc(copy.empty||'Sin datos disponibles')+'</p><strong>'+esc(copy.coverage||visualCopy('coverage','es'))+': 0'+(wanted?' / '+wanted:'')+'</strong></div>';
 const w=760,h=180,p=6,first=rows[0],last=rows.at(-1),range=Math.max(86400000,last.at-first.at);
 const x=r=>p+(r.at-first.at)/range*(w-2*p),y=r=>h-p-r.value/Math.max(1,max)*(h-2*p);
 const barWidth=Math.max(1,Math.min(16,(w-2*p)/(Math.max(1,range/86400000+1))*.7));
 const points=rows.filter(r=>r.value!==null),tip=r=>esc(r.date+' · '+format(r.value));
 const marks=mode==='line'?segments.filter(s=>s.length>1).map(s=>'<polyline class="series" fill="none" points="'+s.map(r=>x(r)+','+y(r)).join(' ')+'"/>').join('')+points.map(r=>'<circle class="series-point" cx="'+x(r)+'" cy="'+y(r)+'" r="3"><title>'+tip(r)+'</title></circle>').join(''):points.map(r=>'<rect class="kx-owner-chart-bar" x="'+Math.max(0,x(r)-barWidth/2)+'" y="'+(r.value===0?h-p-1:y(r))+'" width="'+Math.min(barWidth,w-x(r)+barWidth/2)+'" height="'+Math.max(1,h-p-y(r))+'"><title>'+tip(r)+'</title></rect>').join('');
 const axis='<line x1="'+p+'" y1="'+(h-p)+'" x2="'+(w-p)+'" y2="'+(h-p)+'" class="axis"/><line x1="'+p+'" y1="'+p+'" x2="'+p+'" y2="'+(h-p)+'" class="axis"/><line x1="'+p+'" y1="'+(h/2)+'" x2="'+(w-p)+'" y2="'+(h/2)+'" class="gridline"/><line x1="'+p+'" y1="'+p+'" x2="'+(w-p)+'" y2="'+p+'" class="gridline"/>';
 return '<div class="kx-owner-coverage"><strong>'+esc(copy.coverage||visualCopy('coverage','es'))+': '+observed+(wanted?' / '+wanted:'')+'</strong><span>'+esc(copy.unknown||'Los huecos no equivalen a cero.')+'</span></div><div class="kx-owner-chart-plot"><div class="kx-owner-chart-scale" aria-hidden="true"><span>'+esc(format(max))+'</span><span>'+esc(format(0))+'</span></div><div><svg viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" role="img" aria-label="'+esc(label)+'">'+axis+marks+'</svg><div class="kx-owner-chart-dates"><span>'+esc(first.date)+'</span><span>'+esc(last.date)+'</span></div></div></div><details class="kx-owner-chart-values"><summary>'+esc(copy.values||'Tabla de valores')+'</summary><div class="kx-owner-data-table-wrap"><table class="kx-owner-data-table"><thead><tr><th>'+esc(copy.date||'Fecha')+'</th><th>'+esc(label)+'</th></tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+esc(r.date)+'</th><td>'+esc(format(r.value))+'</td></tr>').join('')+'</tbody></table></div></details>';
}
export function ownerCohortGraph(data,{copy={},format=v=>String(v)}={}){
 const rows=Array.isArray(data?.marketing?.cohorts)?data.marketing.cohorts:[];
 const valid=rows.filter(r=>/^\d{4}-\d{2}-\d{2}$/.test(String(r.week))&&Number.isInteger(Number(r.accounts))&&r.accounts!==null&&Number(r.accounts)>=0&&Number.isInteger(Number(r.accounts_with_identity))&&r.accounts_with_identity!==null&&Number(r.accounts_with_identity)>=0&&Number(r.accounts_with_identity)<=Number(r.accounts)).slice(-16);
 if(!data?.ok||!valid.length)return '<p class="muted">'+esc(copy.empty||'Sin datos disponibles')+'</p>';
 const max=Math.max(1,...valid.map(r=>Number(r.accounts)));
 return '<section class="kx-owner-cohort-chart"><h3>'+esc(copy.cohorts||'Cohortes de altas')+'</h3><p class="muted">'+esc(copy.cohortNote||visualCopy('cohortNote','es'))+'</p><div class="kx-owner-cohort-legend"><span>'+esc(copy.accounts||'Cuentas')+'</span><span>'+esc(copy.identities||'Con identidad')+'</span></div>'+valid.map(r=>'<article><span>'+esc(r.week)+'</span><div><progress max="'+max+'" value="'+Number(r.accounts)+'" aria-label="'+esc(copy.accounts||'Cuentas')+'"></progress><progress max="'+max+'" value="'+Number(r.accounts_with_identity)+'" aria-label="'+esc(copy.identities||'Con identidad')+'"></progress></div><small>'+esc(format(r.accounts))+' / '+esc(format(r.accounts_with_identity))+'</small></article>').join('')+'</section>';
}
