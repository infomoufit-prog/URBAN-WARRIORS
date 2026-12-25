import {state} from '../core/state.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {accountContextChanged} from '../core/account-context.js';
import {isManagedWorkspaceActive,workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {releaseReady} from '../core/release-readiness.js';
import {esc} from '../core/utils.js';
import {openDetail,discardModalLayer} from '../ui/components.js';
import {getLocale} from '../i18n/index.js';
import {federatedCompetitionReportCopy as copy} from '../i18n/federated-competition-report-copy.js';
import {competitionReportEventId,competitionReportState,competitionReportGroups,competitionReportMetrics,competitionReportMetricRatio} from '../core/federated-competition-report-model.js';
import {competitionReportValue,competitionReportEventRows,federatedCompetitionReportPdf} from '../core/federated-competition-report-pdf.js';
import {fetchFederatedCompetitionReport} from '../core/federated-competition-report-rpc.js';
export const federatedCompetitionReportAvailable=()=>releaseReady('eventCompetitionReport20212');
const roles=new Set(['direccion','secretaria','coordinacion']);
const clubScope=id=>state.session?.club_id===id&&roles.has(state.session?.rol)&&(!state.session.active_club_role||state.session.active_club_role===state.session.rol);
const sourceKey={registrations:'registration',institution:'institution',licences:'licences',official_weighings:'weighings',sport_control:'sport',control_current:'controlCurrent',matchmaking:'matchmaking',communications_demo:'communications'};
export function openFederatedCompetitionReport({eventId,actorType,actorId,name='',isCurrent=()=>true}={}){
 if(!federatedCompetitionReportAvailable()||!competitionReportEventId(eventId)||!competitionReportEventId(actorId)||!['club','perfil_directo'].includes(actorType))return;
 const frozen=captureCommerceContext(),actor=state.session?.id,locale=getLocale(),scope={eventId,actorType,actorId};
 const L=k=>esc(copy(k,locale)),V=v=>esc(competitionReportValue(v,locale));
 const valid=()=>Boolean(frozen()&&federatedCompetitionReportAvailable()&&isCurrent()&&!state.session?.support_mode&&getLocale()===locale&&(actorType==='club'?clubScope(actorId):!state.session?.club_id&&isManagedWorkspaceActive(actorId)));
 if(!valid())return;
 const modal=openDetail({title:copy('title',locale),subtitle:name,width:'960px',className:'kx-comp-report-modal',body:'<section class="kx-comp-report" aria-live="polite"><div class="loading-card">'+L('loading')+'</div></section>'});
 const host=modal.wrap.querySelector('.kx-comp-report');let detail=false,data=null,error='',notice='',busy=false,closed=false;
 const events=[accountContextChanged,workspaceIdentityChanged,'kombax-identity-changed','uw-kombax-private-context-changed','hashchange','popstate'];
 const current=()=>!closed&&modal.wrap.isConnected&&valid();
 const cleanup=()=>{if(closed)return;closed=true;data=null;host.replaceChildren();observer.disconnect();events.forEach(e=>window.removeEventListener(e,contextChanged));};
 const contextChanged=()=>{cleanup();discardModalLayer(modal.wrap);};
 const observer=new MutationObserver(()=>{if(!closed&&(!modal.wrap.isConnected||!valid()))contextChanged();});observer.observe(document.body,{childList:true,subtree:true});events.forEach(e=>window.addEventListener(e,contextChanged));modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
 const assertCurrent=()=>{if(!current()){contextChanged();throw Error('KX_COMP_REPORT_CONTEXT');}};
 const btn=(action,key,primary=false,pressed=null)=>`<button type="button" class="btn ${primary?'btn-primary':'btn-ghost'}" data-comp-report-action="${esc(action)}" ${pressed===null?'':'aria-pressed="'+String(pressed)+'"'} ${busy?'disabled':''}>${L(key)}</button>`;
 const rpc=()=>fetchFederatedCompetitionReport({p_event:eventId,p_actor_type:actorType,p_actor_id:actorId,p_detail:detail},actor,assertCurrent);
 function draw(){if(!current())return;host.innerHTML=`<header class="kx-comp-report-hero"><span>KOMBAX · EVENTS · ${L('private')}</span><h3>${esc(data?.event.name||name||copy('title',locale))}</h3><p>${L('notOfficial')}</p><p>${L('noFinance')}</p><p>${L('currentSnapshot')}</p></header><nav class="kx-comp-report-modes" aria-label="${L('preview')}">${btn('executive','executive',!detail,!detail)}${btn('detailed','detailed',detail,detail)}${btn('refresh','refresh')}</nav>${notice?`<p role="status" class="kx-comp-report-notice">${L(notice)}</p>`:''}${error?`<p role="alert" class="alert alert-error">${L(error)}</p>`:''}${busy?`<p role="status">${L('loading')}</p>`:''}${data?`<section class="kx-comp-report-preview"><h4>${L('preview')} · ${L(detail?'detailed':'executive')}</h4><div class="kx-comp-report-metrics">${competitionReportMetrics(data).map(m=>{const ratio=competitionReportMetricRatio(m);return `<article><span>${L(m.key)}</span><strong>${m.count===null?'—':V(m.count)}</strong><small>${m.count===null?L('sourceUnavailable'):V(m.count)+' / '+V(m.total)+(ratio===null?'':' · '+V(ratio)+'%')}</small>${ratio===null?'':`<meter min="0" max="100" value="${ratio}" aria-label="${L(m.key)}"></meter>`}</article>`;}).join('')}</div><dl class="kx-comp-report-event">${competitionReportEventRows(data).map(([k,v])=>`<div><dt>${L(k)}</dt><dd>${['eventState','audience','lifecycle'].includes(k)?L(v):V(v)}</dd></div>`).join('')}</dl><div class="kx-comp-report-sections">${competitionReportGroups(data).map(g=>`<article class="${g.key==='communications'?'is-demo':''}" data-report-section="${g.key}"><h5>${L(g.key)}</h5>${g.available?`<dl>${g.rows.map(([k,v])=>`<div><dt>${L(k)}</dt><dd>${V(v)}</dd></div>`).join('')}</dl>`:`<p class="kx-comp-report-unknown">${L('sourceUnavailable')}</p>`}${g.note?`<p class="kx-comp-report-note">${L(g.note)}</p>`:''}</article>`).join('')}</div><section class="kx-comp-report-trace"><h5>${L('sources')}</h5><ul>${Object.entries(data.sources).map(([k,v])=>`<li><span>${L(sourceKey[k])}</span><strong class="${v?'available':'unknown'}">${L(v?'sourceAvailable':'sourceUnavailable')}</strong></li>`).join('')}</ul><h5>${L('trace')}</h5><p>${L('generated')}: ${V(data.generated_at)}</p><p>${L('event')}: <code>${esc(data.event_id)}</code></p><p>${L('fingerprint')}: <code>${esc(data.snapshot_key)}</code></p><small>${L('notSignature')}</small></section></section><footer class="kx-comp-report-confirm"><p>${L('review')}</p>${btn('download','download',true)}</footer>`:''}`;}
 async function load(){if(!current()||busy)return;busy=true;data=null;error=notice='';draw();try{const raw=await rpc();assertCurrent();data=competitionReportState(raw,scope,detail);}catch{if(current()){data=null;error='unavailable';}}finally{busy=false;if(current())draw();}}
 async function download(){if(!current()||busy||!data)return;const previous=data.snapshot_key;busy=true;notice=error='';draw();try{
  const fresh=competitionReportState(await rpc(),scope,detail);assertCurrent();data=fresh;
  if(fresh.snapshot_key!==previous){notice='changed';return;}
  // Generate only after an explicit click and a fresh authorized snapshot. No storage,
  // upload, network-derived artwork, or third-party PDF service.
  const blob=await federatedCompetitionReportPdf(fresh,scope,{locale});assertCurrent();if(!(blob instanceof Blob)||blob.type!=='application/pdf'||!blob.size)throw Error('KX_COMP_REPORT_UNAVAILABLE');
  const url=URL.createObjectURL(blob),a=document.createElement('a');try{assertCurrent();a.href=url;a.download='KOMBAX-Competition-'+(detail?'Detailed':'Summary')+'-'+eventId.slice(-8)+'.pdf';document.body.appendChild(a);a.click();notice='ready';}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
 }catch{if(current()){data=null;error='unavailable';}}finally{busy=false;if(current())draw();}}
 host.addEventListener('click',e=>{const button=e.target.closest('[data-comp-report-action]');if(!button||!current()||busy)return;const action=button.dataset.compReportAction;if(action==='download'){download();return;}if(action==='executive'||action==='detailed'){const next=action==='detailed';if(next===detail&&data)return;detail=next;load();return;}if(action==='refresh')load();});
 load();return modal;
}
