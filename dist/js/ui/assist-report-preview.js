import {state} from '../core/state.js';
import {client} from '../core/backend.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {accountContextChanged} from '../core/account-context.js';
import {usageWorkspaceContext,workspaceIdentityChanged,openUsageWorkspaceModule} from './personal-navigation.js';
import {mountPrivatePdfViewer} from '../core/private-pdf-viewer.js';
import {assistReportScope,loadAssistReport,generateAssistReportPdf} from '../core/assist-report-adapter.js';
import {assistReportCopy as copy} from '../i18n/assist-report-copy.js';
import {getLocale} from '../i18n/index.js';
const events=[accountContextChanged,workspaceIdentityChanged,'kombax-identity-changed','uw-kombax-private-context-changed','hashchange','popstate','pagehide'];
const make=(tag,text,className)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;};
export function mountAssistReportPreview(host,{tenantRef,kind='auto',eventId=null,isCurrent=()=>true,onNavigate=null,allowNavigation=true,locale=getLocale()}={}){
 if(!host?.isConnected)return ()=>{};
 const frozen=captureCommerceContext({anchor:host}),scope=assistReportScope({session:state.session,workspace:usageWorkspaceContext(),tenantRef,kind,eventId}),L=k=>copy(k,locale);
 const sameScope=()=>JSON.stringify(assistReportScope({session:state.session,workspace:usageWorkspaceContext(),tenantRef,kind,eventId}))===JSON.stringify(scope);
 let closed=false,busy=false,disposeViewer=null,blob=null,fingerprint='',expiry=null,observer,guardTimer;
 const current=()=>!closed&&host.isConnected&&frozen()&&client.session?.user?.id===scope?.actor&&isCurrent()&&sameScope()&&getLocale()===locale;
 const assertCurrent=()=>{if(!current())throw Error('KX_ASSIST_REPORT_CONTEXT');};
 const section=make('section',null,'card kx-assist-report-preview');section.setAttribute('aria-label',L('title'));section.dataset.assistReport='';
 section.style.cssText='max-width:100%;min-width:0;overflow-wrap:anywhere';
 const title=make('h3',L('title')),description=make('p',L('notice')),status=make('p');status.setAttribute('role','status');
 const button=(k,primary=false)=>{const b=make('button',L(k),'btn '+(primary?'btn-primary':'btn-ghost'));b.type='button';return b;};
 const actions=make('div',null,'row-actions');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center';
 const generate=button('generate',true),download=button('download',true),close=button('close'),navigate=button('native'),view=make('div');view.style.cssText='max-width:100%;min-width:0';
 const year=make('input');year.type='number';year.min='2000';year.max='2099';year.placeholder=L('all');year.setAttribute('aria-label',L('year'));year.style.cssText='max-width:9rem';
 const mode=make('select');mode.setAttribute('aria-label',L('mode'));for(const [v,k] of [['summary','summary'],['detailed','detailed']]){const opt=make('option',L(k));opt.value=v;mode.append(opt);}
 const empty=()=>{disposeViewer?.();disposeViewer=null;blob=null;fingerprint='';clearTimeout(expiry);view.replaceChildren();download.disabled=true;download.hidden=true;};
 const dispose=()=>{if(closed)return;closed=true;empty();events.forEach(e=>window.removeEventListener(e,dispose));observer?.disconnect();clearInterval(guardTimer);section.remove();};
 const reset=()=>{empty();status.textContent=L('refresh');};
 const handoff=scope?.kind==='handoff';
 if(!scope){description.textContent=L('denied');actions.append(close);section.append(title,description,actions);host.append(section);close.onclick=dispose;return dispose;}
 actions.append(generate,download);if(allowNavigation)actions.append(navigate);actions.append(close);generate.hidden=handoff;download.hidden=true;download.disabled=true;year.hidden=handoff||scope.kind==='event';mode.hidden=handoff||scope.kind==='club';
 if(handoff)description.textContent=L('handoff');else if(scope.kind==='club')description.textContent=L('quotaNotice');
 section.append(title,description,year,mode,actions,status,view);host.append(section);
 close.onclick=dispose;year.onchange=mode.onchange=reset;
 const nav=()=>{if(!current()||busy)return;const route=scope.route;dispose();
  if(typeof onNavigate==='function'){onNavigate(route);return;}
  if(state.session?.club_id)window.dispatchEvent(new CustomEvent('kx-club-route',{detail:{route}}));
  else if(usageWorkspaceContext()?.profileId){if(route==='identity_profile')document.querySelector('.kx-personal-sidebar [data-module="identity_profile"]')?.click();else openUsageWorkspaceModule(route);}
  else document.querySelector('.kx-personal-sidebar [data-kx-personal-nav="profile"]')?.click();
 };
 navigate.onclick=nav;
 const params=()=>({year:scope.kind==='event'?'':year.value.trim(),detail:scope.kind!=='club'&&mode.value==='detailed',locale,assertCurrent,copy});
 const sameParams=p=>p.year===params().year&&p.detail===params().detail;
 const run=async fn=>{if(!current()||busy)return;busy=true;generate.disabled=download.disabled=navigate.disabled=year.disabled=mode.disabled=true;status.textContent=L('loading');try{await fn();}catch{if(current()){empty();status.textContent=L('unavailable');}}finally{busy=false;if(current()){generate.disabled=navigate.disabled=year.disabled=mode.disabled=false;download.disabled=!blob;}}};
 generate.onclick=()=>run(async()=>{empty();const p=params(),r=await loadAssistReport(scope,p);assertCurrent();const generated=await generateAssistReportPdf(r,locale);assertCurrent();
  // Re-read after PDF encoding before displaying. Stale or revoked source is never shown.
  const fresh=await loadAssistReport(scope,p);assertCurrent();if(!sameParams(p)||fresh.fingerprint!==r.fingerprint){status.textContent=L('changed');return;}
  if(!(generated instanceof Blob)||generated.type!=='application/pdf'||!generated.size||generated.size>25*1024*1024)throw Error('KX_ASSIST_REPORT_INVALID');
  blob=generated;fingerprint=r.fingerprint;disposeViewer=mountPrivatePdfViewer(view,blob,{filename:'KOMBAX-Assist-Report.pdf',valid:current,L:s=>L({'Anterior':'prev','Siguiente':'next','Cargando vista PDF…':'render','No se puede mostrar la vista previa.':'previewError','Descargar PDF':'download'}[s])||s,downloadEnabled:false});download.hidden=false;status.textContent=L('ready');expiry=setTimeout(()=>{if(current()){empty();status.textContent=L('expired');}},60000);
 });
 download.onclick=()=>run(async()=>{if(!blob||!fingerprint)return;const p=params(),fresh=await loadAssistReport(scope,p);assertCurrent();if(!blob||!sameParams(p)||fresh.fingerprint!==fingerprint){empty();status.textContent=L('changed');return;}
  const href=URL.createObjectURL(blob),a=make('a');try{assertCurrent();a.href=href;a.download='KOMBAX-Assist-Report.pdf';document.body.append(a);a.click();status.textContent=L('downloaded');}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000);}
 });
 observer=new MutationObserver(()=>{if(!current())dispose();});observer.observe(document.body,{childList:true,subtree:true});events.forEach(e=>window.addEventListener(e,dispose));guardTimer=setInterval(()=>{if(!current())dispose();},1000);
 return dispose;
}
