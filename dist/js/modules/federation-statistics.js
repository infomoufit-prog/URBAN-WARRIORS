import {state} from '../core/state.js';
import {backend} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {isManagedWorkspaceActive,workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {effectiveFederationAccess,federationReadKeys} from '../core/federation-workspace.js';
import {federationStatisticsSnapshot,federationStatisticsFilters,federationStatisticsView,federationStatisticsLabel,federationStatisticsPdfInput} from '../core/federation-statistics.js';
import {federationStatisticsCopy as L} from '../i18n/federation-statistics-copy.js';
import {getLocale} from '../i18n/index.js';
import {localeTag} from '../i18n/formatters.js';
import {financePdf} from '../core/private-finance-pdf.js';
import {mountPrivatePdfViewer} from '../core/private-pdf-viewer.js';
import {esc} from '../core/utils.js';
import {openDetail} from '../ui/components.js';

const E=esc;
const number=v=>v==null?'—':new Intl.NumberFormat(localeTag(getLocale())).format(v);
const percent=(n,d)=>d?new Intl.NumberFormat(localeTag(getLocale()),{maximumFractionDigits:1}).format(100*n/d)+' %':'—';
const fingerprint=s=>JSON.stringify({...s,capturedAt:null});
const pdfCopy=s=>L(({'Descargar PDF':'download','Anterior':'previous','Siguiente':'next','Cargando vista PDF…':'loading','No se puede mostrar la vista previa. Descarga el PDF para abrirlo.':'previewFailed'})[s])||s;

export async function openFederationStatistics({profileId,name='',isCurrent=()=>true}={}){
 const user=state.session?.id,context=accountContextKey(state.session);
 const scope=()=>Boolean(user&&state.session?.id===user&&!state.session?.support_mode&&accountContextKey(state.session)===context&&isManagedWorkspaceActive(profileId)&&isCurrent());
 if(!scope())return;
 const modal=openDetail({title:L('title'),subtitle:name,width:'980px',body:'<section class="kx-fed-statistics" data-fed-statistics></section>'});
 const host=modal.wrap.querySelector('[data-fed-statistics]');
 let closed=false,busy=false,snapshot=null,filters={},disposePdf=null;
 const valid=()=>!closed&&scope()&&host.isConnected;
 const cleanup=()=>{closed=true;disposePdf?.();disposePdf=null;snapshot=null;host.replaceChildren();window.removeEventListener(accountContextChanged,changed);window.removeEventListener(workspaceIdentityChanged,changed);};
 const changed=()=>{if(!scope()&&!closed){const connected=host.isConnected;cleanup();if(connected)modal.close();}};
 window.addEventListener(accountContextChanged,changed);window.addEventListener(workspaceIdentityChanged,changed);
 modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
 const read=async()=>{
  if(!valid())throw Error('KX_CONTEXT_CHANGED');
  const [data,access]=await Promise.all([repos.federationLicenses.federationContext(profileId),effectiveFederationAccess(profileId,(fn,input)=>backend.globalReadRpc(fn,input),federationReadKeys)]);
  if(!valid()||!access.size)throw Error('KX_FED_STATISTICS_SCOPE');
  return federationStatisticsSnapshot(profileId,data,access);
 };
 const unavailable=()=>{snapshot=null;if(valid()){host.innerHTML='<p role="alert">'+E(L('blocked'))+'</p><button class="btn btn-ghost" data-stat-refresh>'+E(L('refresh'))+'</button>';host.querySelector('[data-stat-refresh]').onclick=refresh;}};
 function metrics(items){return '<div class="kx-fed-stat-kpis">'+items.map(([k,v])=>'<article><small>'+E(L(k))+'</small><strong data-stat-metric="'+E(k)+'">'+E(number(v))+'</strong></article>').join('')+'</div>';}
 function render(message=''){
  if(!valid()||!snapshot)return;
  disposePdf?.();disposePdf=null;
  const view=federationStatisticsView(snapshot,filters);filters={...view.filters};const opts=federationStatisticsFilters(snapshot);
  const label=(k,v)=>federationStatisticsLabel(k,v,snapshot,getLocale());
  const controls=['status','discipline','season',...(snapshot.clubs?['club']:[])].map(k=>'<label>'+E(L(k))+'<select data-stat-filter="'+k+'"><option value="">'+E(L('all'))+'</option>'+opts[k].map(v=>'<option value="'+E(v)+'"'+(filters[k]===v?' selected':'')+'>'+E(label(k,v))+'</option>').join('')+'</select></label>').join('');
  const graphs=view.groups.map(g=>'<article class="kx-fed-stat-chart" data-stat-chart="'+g.key+'"><h3>'+E(L(g.title))+'</h3><div class="kx-fed-stat-bars">'+(g.values.length?g.values.map(([v,c])=>'<div class="kx-fed-stat-bar"><span>'+E(label(g.key,v))+'</span><b>'+E(number(c))+' · '+E(percent(c,view.visible))+'</b><i aria-hidden="true"><em style="width:'+Math.min(100,100*c/Math.max(1,view.visible))+'%"></em></i></div>').join(''):'<p>'+E(L('noData'))+'</p>')+'</div></article>').join('');
  const exportable=view.visible!==null||view.overall.some(([,v])=>v!==null);
  host.innerHTML='<header class="kx-fed-stat-hero"><div><small>KOMBAX · '+E(L('subtitle'))+'</small><h2>'+E(snapshot.name)+'</h2><p>'+E(L('scope'))+'</p><span>'+E(L('captured'))+': '+E(new Date(snapshot.capturedAt).toLocaleString(localeTag(getLocale())))+'</span></div><button class="btn btn-ghost" data-stat-refresh>'+E(L('refresh'))+'</button></header><aside class="kx-fed-stat-note">'+E(L('private'))+' '+E(L('notHistory'))+'</aside><p role="status" data-stat-message>'+E(message)+'</p><h3>'+E(L('allSnapshot'))+'</h3>'+metrics(view.overall)+(snapshot.rows?'<h3>'+E(L('filters'))+'</h3><div class="kx-fed-stat-filters">'+controls+'</div><h3>'+E(L('filtered'))+' · '+E(number(view.visible))+' / '+E(number(view.total))+'</h3>'+metrics(view.metrics)+'<div class="kx-fed-stat-charts">'+graphs+'</div>':'<p>'+E(L('unknown'))+'</p>')+'<div class="kx-fed-stat-actions"><button class="btn btn-ghost" data-stat-export="summary" '+(!exportable?'disabled':'')+'>'+E(L('summary'))+'</button><button class="btn btn-primary" data-stat-export="detailed" '+(!exportable?'disabled':'')+'>'+E(L('detail'))+'</button></div>';
  host.querySelector('[data-stat-refresh]').onclick=refresh;
  host.querySelectorAll('[data-stat-filter]').forEach(x=>x.onchange=()=>{if(busy||!valid())return;filters[x.dataset.statFilter]=x.value;render();host.querySelector('[data-stat-filter="'+x.dataset.statFilter+'"]')?.focus();});
  host.querySelectorAll('[data-stat-export]').forEach(x=>x.onclick=()=>preview(x.dataset.statExport));
 }
 function setBusy(v){busy=v;host.querySelectorAll('button,select').forEach(e=>e.disabled=v);}
 async function refresh(){
  if(!valid()||busy)return;busy=true;snapshot=null;disposePdf?.();disposePdf=null;host.innerHTML='<p class="loading-card" role="status">'+E(L('refresh'))+'…</p>';
  try{const result=await read();if(valid()){snapshot=result;render();}}catch{unavailable();}finally{busy=false;}
 }
 async function preview(format){
  if(!valid()||busy||!snapshot)return;setBusy(true);
  try{
   const fresh=await read();if(!valid())return;
   if(fingerprint(fresh)!==fingerprint(snapshot)){snapshot=fresh;render(L('dataChanged'));return;}
   snapshot=fresh;
   const view=federationStatisticsView(snapshot,filters);
   const blob=await financePdf(federationStatisticsPdfInput(snapshot,view,{format,locale:getLocale()}));
   if(!valid())return;
   host.innerHTML='<button class="btn btn-ghost" data-stat-return>'+E(L('back'))+'</button><div data-stat-pdf></div>';
   host.querySelector('[data-stat-return]').onclick=()=>{if(valid())render();};
   disposePdf=mountPrivatePdfViewer(host.querySelector('[data-stat-pdf]'),blob,{filename:'kombax-federation-statistics-'+format+'.pdf',valid,L:pdfCopy});
  }catch{unavailable();}finally{busy=false;}
 }
 await refresh();
}
