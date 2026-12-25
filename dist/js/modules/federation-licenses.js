import {federationWorkspaceCopy as fc} from '../i18n/federation-workspace-copy.js';
import {localizeSystemText} from '../i18n/legacy-runtime.js';
import {releaseReady} from '../core/release-readiness.js';
import {federationCoordCopy} from '../i18n/federation-coordination-copy.js';
import {openFederationCoordination,openFederationCoordinationInbox} from './federation-coordination.js';
import { sportOrgText } from '../i18n/sport-organization-copy.js';
import { getLocale as kxGetLocale } from '../i18n/index.js';
import { localeTag as kxLocaleTag } from '../i18n/formatters.js';
import { repos } from '../core/repositories.js';
import { state } from '../core/state.js';
import {backend} from '../core/backend.js';
import {accountContextKey} from '../core/account-context.js';
import {isManagedWorkspaceActive} from '../ui/personal-navigation.js';
import {effectiveFederationAccess,federationKpi,federationLicenseDue,filterFederationLicenses,federationMatches,federationReviewStates,maskFederationEmail,federationPage} from '../core/federation-workspace.js';
import { esc } from '../core/utils.js';
import { setAppHtml, setMainHtml, setPrivateViewHtml, openForm, openDetail, toast, setError, confirmDialog } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { migrationAssistBanner, openMigrationPreparation } from './customer-operations.js';
import { INTERNAL_LICENSE_FEDERATION_ID, isInternalClubLicense, publicClubFederations, federationLicenseLabel } from '../core/internal-club-license.js';

const ROLE_LABEL={presidencia:'Presidencia',secretaria:'Secretaría',tesoreria:'Tesorería',coordinacion:'Coordinación',junta_directiva:'Junta Directiva',colaborador:'Colaborador/a'};
const STATUS_LABEL={draft:'Borrador',pending:'Pendiente',submitted:'Enviada',under_review:'En revisión',needs_information:'Falta documentación',active:'Activa',rejected:'Rechazada',expired:'Vencida',suspended:'Suspendida',cancelled:'Cancelada'};
const STATUS_TONE={active:'ok',verified:'ok',submitted:'warn',under_review:'warn',pending:'warn',needs_information:'warn',expired:'bad',rejected:'bad',suspended:'bad',cancelled:'muted'};
const fmtDate=(v)=>v?new Intl.DateTimeFormat(kxLocaleTag(kxGetLocale()),{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(`${String(v).slice(0,10)}T12:00:00`)):'—';
const caps=(rows=[])=>new Set((rows||[]).map(x=>x.clave||x.capacidad_clave).filter(Boolean));
const badge=(status)=>`<span class="kx-fed-state ${STATUS_TONE[status]||''}">${esc(status==='paused'?fc('paused'):status==='ended'?fc('ended'):localizeSystemText(STATUS_LABEL[status]||status||'—'))}</span>`;

function shell(title,subtitle,body,onBack){
  setPrivateViewHtml(`<main class="kx-federation-admin"><header class="kx-fed-top"><button class="gateway-icon-button" id="kx-fed-back" type="button" aria-label="Volver">${icon('chevronLeft',{size:22})}</button><div><span>KOMBAX · ADMINISTRACIÓN FEDERATIVA</span><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></div></header>${body}</main>`);
  document.getElementById('kx-fed-back')?.addEventListener('click',onBack);
}
function clubShell(title,subtitle,body,onBack){
  setMainHtml(`<main class="kx-federation-admin"><header class="kx-fed-top"><button class="gateway-icon-button" id="kx-fed-back" type="button" aria-label="Volver">${icon('chevronLeft',{size:22})}</button><div><span>MI CLUB · ADMINISTRACIÓN FEDERATIVA</span><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></div></header>${body}</main>`);
  document.getElementById('kx-fed-back')?.addEventListener('click',onBack);
}
function accountShell(title,subtitle,body,onBack,contextLabel='MI CUENTA'){
  setMainHtml(`<main class="kx-federation-admin"><header class="kx-fed-top"><button class="gateway-icon-button" id="kx-fed-back" type="button" aria-label="Volver">${icon('chevronLeft',{size:22})}</button><div><span>${esc(contextLabel)} · LICENCIAS</span><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></div></header>${body}</main>`);
  document.getElementById('kx-fed-back')?.addEventListener('click',onBack);
}
function kpis(items){return `<section class="kx-fed-kpis">${items.map(([label,value,help])=>`<article><small>${esc(label)}</small><strong>${esc(String(value??0))}</strong><span>${esc(help||'')}</span></article>`).join('')}</section>`;}
function privacyNotice(){return `<div class="kx-managed-boundary"><strong>Privacidad entre Federaciones activa</strong><p>Una Federación solo consulta su propia relación, sus federados, sus licencias y los documentos compartidos expresamente con ella. KOMBAX no revela otras afiliaciones del Club.</p></div>`;}

// F5B: Export exclusively rows returned by the permission-filtered federationContext RPC.
export function federationCsvCell(value){
 const raw=String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim();
 const guarded=/^[=+@-]/.test(raw)?`'${raw}`:raw;
 return `"${guarded.replace(/"/g,'""')}"`;
}
export function federationLicenseCsv(rows=[]){
 const columns=[['Deportista','holder_name'],['Club','club_name'],['Disciplina','discipline'],['Categoria','category'],['Temporada','season'],['Numero','license_number'],['Estado','status'],['Verificacion','verification_status'],['Vencimiento','expires_at']];
 return '\ufeff'+[columns.map(([label])=>federationCsvCell(label)).join(';'),...rows.map(row=>columns.map(([,key])=>federationCsvCell(row[key])).join(';'))].join('\r\n');
}
function downloadFederationCsv(rows,profileId){
 const blob=new Blob([federationLicenseCsv(rows)],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob);
 const anchor=document.createElement('a');anchor.href=url;anchor.download=`kombax-federacion-licencias-${String(profileId).slice(0,8)}.csv`;
 anchor.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}


async function showLicenseDocuments(license,{federationProfileId=null,canShare=false,isCurrent=()=>true}={}){
  try{
    const docs=await repos.federationLicenses.documents(license.id);if(!isCurrent())return;
    const modal=openDetail({title:`Documentos · ${license.holder_name||'Licencia'}`,subtitle:`${license.discipline||''} · ${license.season||''}`,width:'760px',body:`<div class="kx-fed-doc-list">${docs.length?docs.map(d=>`<article><div><strong>${esc(d.file_name)}</strong><small>${esc(d.document_type||'Documento administrativo')} · ${esc(d.mime_type)}</small>${d.shared_with_federation?'<span class="kx-doc-shared">Compartido con Federación</span>':''}</div><div><button class="btn btn-ghost btn-sm" data-fed-doc-open="${esc(d.id)}">Ver documento</button>${canShare&&federationProfileId&&!d.shared_with_federation?`<button class="btn btn-primary btn-sm" data-fed-doc-share="${esc(d.id)}">Compartir con Federación</button>`:''}</div></article>`).join(''):'<p class="muted">No hay documentos adjuntos.</p>'}</div>`});
    modal.wrap.querySelectorAll('[data-fed-doc-open]').forEach(b=>b.addEventListener('click',async()=>{const d=docs.find(x=>String(x.id)===String(b.dataset.fedDocOpen));if(!d)return;try{if(!isCurrent())return;const url=await repos.federationLicenses.documentUrl(d.storage_path);if(!isCurrent())return;window.open(url,'_blank','noopener,noreferrer');}catch(e){setError(e);}}));
    modal.wrap.querySelectorAll('[data-fed-doc-share]').forEach(b=>b.addEventListener('click',async()=>{try{if(!isCurrent())return;await repos.federationLicenses.mutate('federation.document.share',{document_id:b.dataset.fedDocShare,recipient_type:'federation',recipient_id:federationProfileId,purpose:'license_administration'});toast('Documento compartido con la Federación');modal.close?.();}catch(e){setError(e);}}));
  }catch(e){setError(e);}
}

import { renderSportDirectory, openSportIssuer } from './sport-directory.js';
let federationRenderGeneration=0;
export async function renderFederationAdmin(profileId,{onBack,focus='overview'}={}){
  const generation=++federationRenderGeneration,userId=state.session?.id,context=accountContextKey(state.session);
  if(!userId||!isManagedWorkspaceActive(profileId))return;
  shell('Mi Federación','Federados, licencias, clubes relacionados, documentación y equipo.',`<div class="loading-card">Cargando administración federativa…</div>`,onBack);
  let root=document.querySelector('.kx-federation-admin');
  const current=()=>generation===federationRenderGeneration&&state.session?.id===userId&&accountContextKey(state.session)===context&&isManagedWorkspaceActive(profileId)&&root?.isConnected;
  const assertCurrent=()=>{if(!current())throw new Error('KOMBAX_CONTEXT_CHANGED');};
  try{
    const [data,c]=await Promise.all([repos.federationLicenses.federationContext(profileId),effectiveFederationAccess(profileId,(name,args)=>backend.globalReadRpc(name,args))]);
    if(!current())return;
    if(String(data?.profile?.id)!==String(profileId))throw new Error('Identidad federativa no disponible.');
    const canLicenses=c.has('federation.licenses.read'),canFederates=c.has('federation.federates.read'),canClubs=c.has('federation.clubs.read'),canTeam=c.has('federation.team.manage'),teamVisible=canTeam||c.has('federation.team.communications');
    const rows=canLicenses&&Array.isArray(data.licenses)?data.licenses:[],federates=canFederates&&Array.isArray(data.federates)?data.federates:[],clubs=canClubs&&Array.isArray(data.clubs)?data.clubs:[],team=teamVisible&&Array.isArray(data.team)?data.team:[];
    const canCoordinate=releaseReady('federationCoordination')&&(c.has('federation.clubs.manage')||c.has('federation.team.communications'));
    const phaseName=data.profile.name||fc('federation'),verified=String(data.profile.verification??'').toLowerCase()==='verificado';
    // These are navigation affordances, never authorization. Each module checks its own exact server permissions.
    const phaseActions=[
      {id:'affiliations',show:releaseReady('federationAffiliations')&&c.has('federation.clubs.manage'),label:fc('phaseAffiliations'),description:fc('phaseAffiliationsDesc'),glyph:'dojo',launch:()=>import('./federation-affiliations.js').then(m=>current()&&m.openFederationAffiliations({side:'federation',subjectId:profileId,name:phaseName,isCurrent:current}))},
      {id:'renewals',show:releaseReady('federationRenewals')&&canLicenses&&c.has('federation.licenses.review'),label:fc('phaseRenewals'),description:fc('phaseRenewalsDesc'),glyph:'idCard',launch:()=>import('./federation-renewals.js').then(m=>current()&&m.openFederationRenewals({profileId,name:phaseName,isCurrent:current}))},
      {id:'competitions',show:releaseReady('federationCompetitions')&&verified,label:fc('phaseCompetitions'),description:fc('phaseCompetitionsDesc'),glyph:'fighter',launch:()=>import('./federation-competitions.js').then(m=>current()&&m.openFederationCompetitions({profileId,name:phaseName,isCurrent:current}))},
      {id:'finance',show:releaseReady('federationFinanceOffers')&&c.has('federation.team.finance'),label:fc('phaseFinance'),description:fc('phaseFinanceDesc'),glyph:'wallet',launch:()=>import('./federation-finance.js').then(m=>current()&&m.openFederationFinance({side:'federation',subjectId:profileId,name:phaseName,isCurrent:current}))},
      {id:'coord-inbox',show:canCoordinate,label:federationCoordCopy('inbox'),description:fc('phaseCoordinationDesc'),glyph:'clipboard',launch:()=>import('./federation-coordination.js').then(m=>current()&&m.openFederationCoordinationInbox({side:'federation',subjectId:profileId,name:phaseName,isCurrent:current}))},
      {id:'statistics',show:canLicenses||canFederates||canClubs,label:fc('phaseStatistics'),description:fc('phaseStatisticsDesc'),glyph:'chart',launch:()=>import('./federation-statistics.js').then(m=>current()&&m.openFederationStatistics({profileId,name:phaseName,isCurrent:current}))},
    ].filter(x=>x.show);
    const reviewStates=federationReviewStates(c),today=new Date().toISOString().slice(0,10);
    const value=key=>federationKpi(data,c,key);
    const tabs=[['overview',fc('overview'),'home'],...(canLicenses?[['licenses',fc('licenses'),'idCard']]:[]),...(canFederates?[['federates',fc('federates'),'users']]:[]),...(canClubs?[['affiliated_clubs',fc('clubs'),'dojo']]:[]),...(teamVisible?[['federation_team',fc('team'),'users']]:[])];
    const option=(v,label)=>`<option value="${esc(v)}">${esc(label)}</option>`;
    const distinct=key=>[...new Set(rows.map(r=>String(r[key]??'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    const clubOptions=[...new Map(rows.filter(r=>r.club_id).map(r=>[String(r.club_id),r.club_name||'Club'])).entries()].sort((a,b)=>a[1].localeCompare(b[1]));
    const quick=(target,label,glyph,filter='')=>`<button class="kx-club-quick-link" type="button" data-fed-jump="${esc(target)}" data-fed-quick-filter="${esc(filter)}"><span aria-hidden="true">${icon(glyph,{size:19})}</span><strong>${esc(label)}</strong>${icon('chevronRight',{size:16})}</button>`;
    const kpiItems=[['Federados activos',value('federates_active'),'Solo de esta Federación','federates',''],['Solicitudes pendientes',value('licenses_pending'),'Pendientes de revisión','licenses','pending'],['Próximas a vencer',value('licenses_expiring'),'Siguientes 30 días','licenses','soon'],[fc('clubs'),value('clubs_active'),'Solo relación propia','affiliated_clubs','']].filter(x=>x[1]!==null);
    shell(data.profile.name||'Mi Federación','Administración institucional de tu propia Federación.',`
      <section class="hero dark kx-fed-dashboard-hero"><div class="hero-grid"><div><div class="hero-kicker">${esc(fc('heading'))}</div><h1>${esc(data.profile.name||'Mi Federación')}</h1><p>${esc(fc('hero'))}</p><div class="hero-actions"><button class="btn btn-ghost" id="kx-fed-refresh" type="button">${icon('refresh',{size:16})} Actualizar</button>${canTeam?'<button class="btn btn-primary" id="kx-fed-invite" type="button">+ Invitar al equipo</button>':''}</div></div></div></section>
      <nav class="kx-fed-tabs" aria-label="Administración federativa">${tabs.map(([id,label,glyph])=>`<button type="button" data-fed-tab="${esc(id)}" aria-pressed="false">${icon(glyph,{size:17})}<span>${esc(label)}</span></button>`).join('')}</nav>
      <div data-fed-panel="overview">
        ${kpiItems.length?`<section class="metrics kx-fed-dashboard-kpis">${kpiItems.map(([label,count,help,target,filter])=>`<button class="metric" type="button" data-fed-jump="${esc(target)}" data-fed-quick-filter="${esc(filter)}"><span>${esc(label)}</span><strong>${esc(count)}</strong><small>${esc(help)}</small></button>`).join('')}</section>`:`<div class="premium-empty compact"><strong>${esc(fc('denied'))}</strong><p>${esc(fc('deniedBody'))}</p></div>`}
        <section class="kx-club-quick"><header><div><h2>${esc(fc('quick'))}</h2><p>${esc(fc('federation'))} · ${esc(data.profile.name||'')}</p></div></header><div class="kx-club-quick-grid">${canLicenses?quick('licenses',fc('queue'),'clipboard','pending')+quick('licenses',fc('nextDue'),'calendar','soon')+quick('licenses',fc('past'),'idCard','past'):''}${canFederates?quick('federates',fc('federates'),'users'):''}${canClubs?quick('affiliated_clubs',fc('clubs'),'dojo'):''}${teamVisible?quick('federation_team','Equipo de Federación','users'):''}${canFederates?'<button class="kx-club-quick-link" id="kx-fed-sport-list" type="button"><span aria-hidden="true">'+icon('fighter',{size:19})+'</span><strong>Directorio de la federación</strong>'+icon('chevronRight',{size:16})+'</button>':''}${canFederates?'<button class="kx-club-quick-link" id="kx-fed-sport-admin" type="button"><span aria-hidden="true">'+icon('idCard',{size:19})+'</span><strong>Expedientes deportivos</strong>'+icon('chevronRight',{size:16})+'</button>':''}</div></section>
        ${phaseActions.length?`<section class="kx-club-quick kx-fed-phase-section"><header><div><h2>${esc(fc('phaseHeading'))}</h2><p>${esc(fc('phaseSubtitle'))}</p></div></header><div class="kx-club-quick-grid kx-fed-phase-grid">${phaseActions.map(a=>`<button class="kx-club-quick-link kx-fed-phase-card" type="button" id="kx-fed-${esc(a.id)}" data-fed-phase="${esc(a.id)}"><span aria-hidden="true">${icon(a.glyph,{size:20})}</span><div><strong>${esc(a.label)}</strong><small>${esc(a.description)}</small></div>${icon('chevronRight',{size:16})}</button>`).join('')}</div></section>`:''}
        ${privacyNotice()}
      </div>
      ${canLicenses?`<section class="kx-fed-panel" id="kx-fed-licenses" data-fed-panel="licenses" hidden><div class="kx-fed-heading"><div><span>MI FEDERACIÓN</span><h2>Federados y licencias</h2></div><small id="kx-fed-visible-count" role="status" aria-live="polite"></small></div>
        <div class="kx-fed-filter-grid"><label>Buscar por deportista, club o licencia<input id="kx-fed-filter" type="search" placeholder="Nombre, disciplina, club o temporada" autocomplete="off"></label><label>Estado<select id="kx-fed-status-filter">${option('',fc('allStates'))}${option('pending_queue','Pendientes de revisión')}${Object.entries(STATUS_LABEL).map(([v,l])=>option(v,l)).join('')}</select></label><label>Vencimiento<select id="kx-fed-due-filter">${option('',fc('all'))}${option('soon','Próximos 30 días')}${option('past',fc('past'))}${option('later','Más de 30 días')}</select></label><label>Temporada<select id="kx-fed-season-filter">${option('',fc('allF'))}${distinct('season').map(v=>option(v,v)).join('')}</select></label><label>Disciplina<select id="kx-fed-discipline-filter">${option('',fc('allF'))}${distinct('discipline').map(v=>option(v,v)).join('')}</select></label><label>Club<select id="kx-fed-club-filter">${option('',fc('all'))}${clubOptions.map(([v,l])=>option(v,l)).join('')}</select></label><label>Ordenar<select id="kx-fed-sort-filter">${option('updated',fc('updated'))}${option('expiry',fc('expiry'))}${option('name',fc('name'))}</select></label><div class="kx-fed-filter-actions"><button class="btn btn-ghost" id="kx-fed-reset" type="button">${esc(fc('reset'))}</button><button class="btn btn-primary" id="kx-fed-export" type="button">Exportar CSV autorizado</button></div></div>
        <div class="kx-fed-table" id="kx-fed-license-results"></div><div class="kx-fed-page-controls" id="kx-fed-page-controls" hidden><button type="button" class="btn btn-ghost" id="kx-fed-page-prev">${esc(localizeSystemText('Anterior'))}</button><span id="kx-fed-page-count" role="status" aria-live="polite"></span><button type="button" class="btn btn-ghost" id="kx-fed-page-next">${esc(localizeSystemText('Siguiente'))}</button></div><p class="muted" id="kx-fed-empty-results" hidden>${esc(fc('noResults'))}</p><p class="muted">${esc(fc('exportNote'))}</p>
      </section>`:''}
      ${canFederates?`<section class="kx-fed-panel" id="kx-fed-federates" data-fed-panel="federates" hidden><div class="kx-fed-heading"><div><span>DIRECTORIO AUTORIZADO</span><h2>Federados de mi Federación</h2></div><small id="kx-fed-federate-count" role="status"></small></div><label class="kx-fed-filter-single">${esc(fc('searchFederate'))}<input id="kx-fed-federate-search" type="search" autocomplete="off"></label><div class="kx-fed-card-grid" id="kx-fed-federate-results"></div><p class="muted" id="kx-fed-federate-empty" hidden>${esc(fc('noFederates'))}</p></section>`:''}
      ${canClubs?`<section class="kx-fed-panel" id="kx-fed-clubs" data-fed-panel="affiliated_clubs" hidden><div class="kx-fed-heading"><div><span>RELACIÓN INSTITUCIONAL</span><h2>Clubes relacionados</h2></div><small id="kx-fed-club-count" role="status"></small></div><div class="kx-fed-filter-grid"><label>${esc(fc('clubSearch'))}<input id="kx-fed-club-search" type="search" autocomplete="off"></label><label>Estado<select id="kx-fed-club-state">${option('',fc('all'))}${[['active','Activa'],['pending','Pendiente'],['paused',fc('paused')],['rejected','Rechazada'],['ended',fc('ended')]].map(([v,l])=>option(v,l)).join('')}</select></label></div><div class="kx-fed-card-grid" id="kx-fed-club-results"></div><p class="muted" id="kx-fed-club-empty" hidden>${esc(fc('noClubs'))}</p></section>`:''}
      ${teamVisible?`<section class="kx-fed-panel" id="kx-fed-team" data-fed-panel="federation_team" hidden><div class="kx-fed-heading"><div><span>EQUIPO</span><h2>Equipo de Mi Federación</h2></div><small>${team.length} miembros</small></div><div class="kx-fed-team">${team.length?team.map(t=>`<article><div><strong>${esc(t.name||'Miembro')}</strong><span>${esc(ROLE_LABEL[t.role]||t.role)}</span><small>${(t.capabilities||[]).map(x=>esc(x)).join(' · ')}</small></div>${canTeam?`<button class="btn btn-ghost btn-sm" type="button" data-fed-revoke="${esc(t.perfil_id)}">Revocar</button>`:''}</article>`).join(''):'<p class="muted">No hay miembros adicionales.</p>'}</div>${canTeam&&(data.invitations||[]).some(i=>i.status==='pending')?`<div class="kx-fed-pending"><strong>Invitaciones pendientes</strong>${data.invitations.filter(i=>i.status==='pending').map(i=>`<span>${esc(maskFederationEmail(i.email))} · ${esc(ROLE_LABEL[i.role]||i.role)} · ${esc(i.email_status||'—')} · ${fmtDate(i.expires_at)}</span>`).join('')}</div>`:''}</section>`:''}
    `,onBack);
    root=document.querySelector('.kx-federation-admin');if(!current())return;
    const el=id=>root.querySelector('#'+id),read=id=>el(id)?.value||'';
    const filters=()=>({query:read('kx-fed-filter'),status:read('kx-fed-status-filter'),due:read('kx-fed-due-filter'),season:read('kx-fed-season-filter'),discipline:read('kx-fed-discipline-filter'),club:read('kx-fed-club-filter'),sort:read('kx-fed-sort-filter')});
    let licensePage=1;
    const filteredRows=()=>filterFederationLicenses(rows,filters(),today);
    const verifyCapability=async key=>{assertCurrent();const allowed=(await backend.globalReadRpc('app_kombax_federation_team_has_capability_v200',{p_federation_profile_id:profileId,p_capability:key}))===true;assertCurrent();if(!allowed)throw new Error('Permiso federativo no disponible.');};
    const rowById=id=>rows.find(r=>String(r.id)===String(id));
    function drawLicenses(){
      if(!current()||!canLicenses)return;const results=filteredRows(),list=el('kx-fed-license-results'),slice=federationPage(results,licensePage);licensePage=slice.page;el('kx-fed-page-controls').hidden=slice.pages<=1;el('kx-fed-page-count').textContent=`${slice.page} / ${slice.pages}`;el('kx-fed-page-prev').disabled=slice.page<=1;el('kx-fed-page-next').disabled=slice.page>=slice.pages;
      el('kx-fed-visible-count').textContent=`${results.length} / ${rows.length}`;el('kx-fed-empty-results').hidden=results.length>0;
      list.innerHTML=slice.items.map(l=>`<article><div class="kx-fed-main"><strong>${esc(l.holder_name||'Deportista')}</strong><span>${esc([l.club_name,l.discipline,l.category].filter(Boolean).join(' · '))}</span><small>${esc(l.license_number||fc('noNumber'))} · ${esc(l.season||'—')} · ${fmtDate(l.expires_at)}</small>${federationLicenseDue(l,today)==='past'?`<small class="kx-fed-due-past">${esc(fc('overdue'))}</small>`:federationLicenseDue(l,today)==='soon'?`<small class="kx-fed-due-soon">${esc(fc('soon'))}</small>`:''}</div>${badge(l.status)}<div class="kx-fed-row-actions"><button class="btn btn-ghost btn-sm" type="button" data-fed-record="${esc(l.id)}">${esc(fc('record'))}</button><button class="btn btn-ghost btn-sm" type="button" data-fed-docs="${esc(l.id)}">${esc(fc('docs'))} (${Number(l.shared_documents||0)})</button>${reviewStates.length?`<button class="btn btn-ghost btn-sm" type="button" data-fed-review="${esc(l.id)}">${esc(fc('review'))}</button>`:''}</div></article>`).join('');
    }
    function drawFederates(){if(!current()||!canFederates)return;const found=federates.filter(f=>federationMatches(read('kx-fed-federate-search'),[f.holder_name,f.club_names||[]]));el('kx-fed-federate-count').textContent=`${found.length} / ${federates.length}`;el('kx-fed-federate-empty').hidden=found.length>0;el('kx-fed-federate-results').innerHTML=found.map(f=>`<article><strong>${esc(f.holder_name||'Deportista')}</strong><span>${esc(localizeSystemText(`${Number(f.active_licenses||0)} licencias activas · ${Number(f.total_licenses||0)} históricas`))}</span><small>${esc((f.club_names||[]).join(' · '))}</small><small>${esc(localizeSystemText('Próximo vencimiento:'))} ${fmtDate(f.next_expiry)}</small></article>`).join('');}
    function drawClubs(){if(!current()||!canClubs)return;const status=read('kx-fed-club-state');const found=clubs.filter(x=>(!status||x.status===status)&&federationMatches(read('kx-fed-club-search'),[x.club_name,x.relationship_label]));el('kx-fed-club-count').textContent=`${found.length} / ${clubs.length}`;el('kx-fed-club-empty').hidden=found.length>0;el('kx-fed-club-results').innerHTML=found.map(x=>`<article><strong>${esc(x.club_name||'Club')}</strong><span>${esc(x.relationship_label||'Afiliado')} · ${badge(x.status)}</span><small>${esc(localizeSystemText(`${Number(x.federates||0)} licencias activas en esta Federación`))}</small>${canCoordinate&&x.status==='active'&&x.relationship_id?`<button class="btn btn-ghost btn-sm" type="button" data-fed-coord="${esc(x.relationship_id)}">${esc(federationCoordCopy('title'))}</button>`:''}</article>`).join('');}
    let selected=tabs.some(([id])=>id===focus)?focus:'overview';
    const showTab=(target,quickFilter='')=>{if(!current()||!tabs.some(([id])=>id===target))return;selected=target;root.querySelectorAll('[data-fed-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.fedTab===target)));root.querySelectorAll('[data-fed-panel]').forEach(p=>p.hidden=p.dataset.fedPanel!==target);if(target==='licenses'&&quickFilter){licensePage=1;['filter','status-filter','due-filter','season-filter','discipline-filter','club-filter'].forEach(x=>{const input=el('kx-fed-'+x);if(input)input.value='';});if(quickFilter==='pending')el('kx-fed-status-filter').value='pending_queue';else el('kx-fed-due-filter').value=quickFilter;el('kx-fed-sort-filter').value=quickFilter==='pending'?'updated':'expiry';}if(target==='licenses')drawLicenses();if(target==='federates')drawFederates();if(target==='affiliated_clubs')drawClubs();};
    showTab(selected);
    root.querySelectorAll('[data-fed-tab]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.fedTab)));
    root.querySelectorAll('[data-fed-jump]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.fedJump,b.dataset.fedQuickFilter)));
    el('kx-fed-refresh')?.addEventListener('click',()=>{if(current())return renderFederationAdmin(profileId,{onBack,focus:selected});});
    root.querySelectorAll('[data-fed-phase]').forEach(button=>button.addEventListener('click',async()=>{if(!current())return;const action=phaseActions.find(x=>x.id===button.dataset.fedPhase);if(action){try{await action.launch();}catch(e){if(current())setError(e);}}}));
    el('kx-fed-sport-list')?.addEventListener('click',async()=>{try{await verifyCapability('federation.federates.read');await renderSportDirectory({issuer:profileId,onBack:()=>renderFederationAdmin(profileId,{onBack,focus:selected})});}catch(e){if(current())setError(e);}});
    el('kx-fed-sport-admin')?.addEventListener('click',async()=>{try{await verifyCapability('federation.federates.read');await openSportIssuer(profileId);}catch(e){if(current())setError(e);}});
    ['filter','status-filter','due-filter','season-filter','discipline-filter','club-filter','sort-filter'].forEach(x=>el('kx-fed-'+x)?.addEventListener(x==='filter'?'input':'change',()=>{licensePage=1;drawLicenses();}));
    el('kx-fed-page-prev')?.addEventListener('click',()=>{licensePage--;drawLicenses();});el('kx-fed-page-next')?.addEventListener('click',()=>{licensePage++;drawLicenses();});
    el('kx-fed-reset')?.addEventListener('click',()=>{licensePage=1;['filter','status-filter','due-filter','season-filter','discipline-filter','club-filter'].forEach(x=>{el('kx-fed-'+x).value='';});el('kx-fed-sort-filter').value='updated';drawLicenses();});
    el('kx-fed-club-results')?.addEventListener('click',e=>{const b=e.target.closest('[data-fed-coord]');if(!b||!current()||!canCoordinate)return;const x=clubs.find(r=>String(r.relationship_id)===String(b.dataset.fedCoord)&&r.status==='active');if(x)void openFederationCoordination({relationshipId:x.relationship_id,side:'federation',subjectId:profileId,name:x.club_name,isCurrent:current});});
    el('kx-fed-federate-search')?.addEventListener('input',drawFederates);el('kx-fed-club-search')?.addEventListener('input',drawClubs);el('kx-fed-club-state')?.addEventListener('change',drawClubs);
    el('kx-fed-export')?.addEventListener('click',async()=>{try{await verifyCapability('federation.licenses.read');const result=filteredRows();if(!result.length){toast(fc('noResults'),'warning');return;}downloadFederationCsv(result,profileId);toast(`Informe de ${result.length} licencias generado sobre los datos autorizados.`);}catch(e){if(current())setError(e);}});
    el('kx-fed-license-results')?.addEventListener('click',async e=>{
      const button=e.target.closest('button');if(!button||!current())return;
      const id=button.dataset.fedRecord||button.dataset.fedDocs||button.dataset.fedReview,l=rowById(id);if(!l)return;
      try{await verifyCapability('federation.licenses.read');if(button.dataset.fedRecord){openDetail({title:`Ficha · ${l.holder_name||'Licencia'}`,subtitle:data.profile.name||'Mi Federación',body:`<dl class="kx-fed-record">${[['Club',l.club_name],['Disciplina',l.discipline],['Categoría',l.category],['Temporada',l.season],[fc('licenses'),l.license_number],['Estado',STATUS_LABEL[l.status]||l.status],['Verificación',l.verification_status],['Emisión',fmtDate(l.issue_date)],['Válida desde',fmtDate(l.valid_from)],[fc('expiry'),fmtDate(l.expires_at)]].map(([label,v])=>`<div><dt>${esc(label)}</dt><dd>${esc(v||'—')}</dd></div>`).join('')}</dl>`});return;}
        if(button.dataset.fedDocs){return showLicenseDocuments(l,{federationProfileId:profileId,canShare:false,isCurrent:current});}
        if(button.dataset.fedReview&&reviewStates.length){const labels={under_review:'En revisión',needs_information:'Solicitar documentación',active:'Aprobar / Activa',rejected:'Rechazar',suspended:'Suspender',expired:'Marcar vencida',cancelled:'Cancelar'};openForm({title:'Revisar licencia',subtitle:`${l.holder_name||''} · ${l.discipline||''}`,fields:[{name:'status',label:'Nuevo estado',type:'select',required:true,options:reviewStates.map(value=>({value,label:labels[value]}))},{name:'administrative_note',label:'Observación administrativa',type:'textarea',rows:3,full:true}],submitText:'Guardar estado',onSubmit:async v=>{if(!reviewStates.includes(v.status))throw new Error('Estado no autorizado.');await verifyCapability(['active','rejected','suspended','expired','cancelled'].includes(v.status)?'federation.licenses.approve':'federation.licenses.review');await repos.federationLicenses.mutate('federation.license.review',{license_id:l.id,status:v.status,administrative_note:v.administrative_note||''});if(current()){toast('Licencia actualizada');await renderFederationAdmin(profileId,{onBack,focus:selected});}}});}
      }catch(error){if(current())setError(error);}
    });
    el('kx-fed-invite')?.addEventListener('click',()=>{if(!current()||!canTeam)return;openForm({title:'Invitar al equipo de la Federación',subtitle:'La invitación es personal, caduca y cada rol recibe únicamente sus capacidades.',fields:[{name:'name',label:fc('name')},{name:'email',label:'Email',type:'email',required:true},{name:'role',label:'Rol',type:'select',required:true,options:Object.entries(ROLE_LABEL).map(([value,label])=>({value,label}))}],submitText:'Crear y enviar invitación',onSubmit:async v=>{await verifyCapability('federation.team.manage');const out=await repos.federationLicenses.mutate('federation.team.invite',{federation_profile_id:profileId,email:v.email,name:v.name||'',role:v.role});const id=out?.id;let sent=false;if(id&&current()){try{await repos.federationLicenses.sendInvitation(id);sent=true;}catch{}}if(current()){toast(sent?'Invitación enviada':'Invitación creada; el correo queda pendiente de reintento');await renderFederationAdmin(profileId,{onBack,focus:'federation_team'});}}});});
    root.querySelectorAll('[data-fed-revoke]').forEach(b=>b.addEventListener('click',()=>{if(!current()||!canTeam)return;confirmDialog('Revocar acceso federativo','El miembro perderá inmediatamente el acceso derivado de este equipo.',async()=>{await verifyCapability('federation.team.manage');await repos.federationLicenses.mutate('federation.team.revoke',{federation_profile_id:profileId,perfil_id:b.dataset.fedRevoke});if(current()){toast('Acceso revocado');await renderFederationAdmin(profileId,{onBack,focus:'federation_team'});}},{confirmText:'Revocar',danger:true});}));
  }catch(e){if(current())setError(e);}
}


let clubFederationRenderGeneration=0;
export async function renderClubFederationAdmin(clubId,{onBack}={}){
  const generation=++clubFederationRenderGeneration;
  const clubUser=state.session?.id,clubContextKey=accountContextKey(state.session);
  const clubContextMatches=()=>!!clubUser&&String(state.session?.club_id)===String(clubId)&&state.session?.id===clubUser&&accountContextKey(state.session)===clubContextKey;
  if(!clubContextMatches())return;
  const clubInstitutionalScope=()=>clubContextMatches()&&!state.session?.support_mode&&['direccion','secretaria','coordinacion'].includes(state.session?.rol);
  const clubCanCoordinate=()=>releaseReady('federationCoordination')&&clubInstitutionalScope();
  const clubCanAffiliations=()=>releaseReady('federationAffiliations')&&clubInstitutionalScope();
  const clubCanFinance=()=>releaseReady('federationFinanceOffers')&&clubContextMatches()&&!state.session?.support_mode&&['direccion','economia'].includes(state.session?.rol);
  clubShell('Federaciones y licencias','Gestiona registros internos del club y licencias federativas por separado.',`<div class="loading-card">Cargando licencias del Club…</div>`,onBack);
  let clubRoot=document.querySelector('.kx-federation-admin');
  const clubCurrent=()=>generation===clubFederationRenderGeneration&&clubContextMatches()&&clubRoot?.isConnected;
  const assertClubCurrent=()=>{if(!clubCurrent())throw new Error('KOMBAX_CONTEXT_CHANGED');};
  try{
    const [data,directory]=await Promise.all([repos.federationLicenses.clubContext(clubId),repos.federationLicenses.directory('',150)]);if(!clubCurrent())return;const rel=publicClubFederations(data.relationships||[]);const licenses=data.licenses||[];const internalLicenses=licenses.filter(isInternalClubLicense);
    clubShell('Federaciones y licencias','Las afiliaciones se administran de forma privada y no se publican automáticamente.',`
      ${migrationAssistBanner({title:'¿Tienes licencias o federados en Excel, PDF o imágenes?',body:'KOMBAX Migrations usa IA asistida para ayudarte a cargar y revisar datos federativos sin empezar de cero. La importación solo se confirma después de una vista previa.'})}
      ${privacyNotice()}
      ${kpis([['Federaciones vinculadas',rel.filter(x=>x.status==='active').length,'Solo federaciones reales'],['Licencias activas',licenses.filter(x=>x.status==='active').length,'Deportistas del Club'],['Pendientes',licenses.filter(x=>['pending','submitted','under_review','needs_information'].includes(x.status)).length,'Necesitan seguimiento'],['Próximas a vencer',licenses.filter(x=>x.status==='active'&&x.expires_at&&new Date(x.expires_at)<=new Date(Date.now()+30*86400000)).length,'Siguientes 30 días']])}
      <section class="kx-fed-actions"><button class="btn btn-primary" id="kx-club-new-internal-license">+ Registro interno del club</button><button class="btn btn-ghost" id="kx-club-add-fed">${clubCanAffiliations()?esc(fc("phaseLegacyRelation")):"+ Añadir Federación"}</button><button class="btn btn-ghost" id="kx-club-new-license" ${rel.some(r=>r.status==='active')?'':'disabled title="Primero vincula una federación real"'}>+ Licencia federativa</button><button class="btn btn-ghost" id="kx-club-my-licenses">Mis licencias personales</button><button class="btn btn-ghost" id="kx-club-fed-refresh">Actualizar</button>${clubCanCoordinate()?`<button class="btn btn-ghost" id="kx-club-fed-coord-inbox" type="button">${esc(federationCoordCopy('inbox'))}</button>`:''}${clubCanAffiliations()?`<button class="btn btn-ghost" id="kx-club-fed-affiliations" type="button">${esc(fc('phaseClubAffiliations'))}</button>`:''}${clubCanFinance()?`<button class="btn btn-ghost" id="kx-club-fed-finance" type="button">${esc(fc('phaseFinance'))}</button>`:''}${!state.session?.support_mode&&['direccion','secretaria'].includes(state.session?.rol)?'<button class="btn btn-ghost" id="kx-club-new-sport-card">'+esc(sportOrgText(0))+'</button>':''}</section>
      <section class="kx-fed-panel"><div class="kx-fed-heading"><div><span>RELACIONES PRIVADAS</span><h2>Mis Federaciones</h2></div><small>${rel.length}</small></div><div class="kx-fed-card-grid">${rel.length?rel.map(r=>`<article><strong>${esc(r.federation_name)}</strong><span>${esc(r.relationship_label||'Afiliado')}</span>${badge(r.status)}<small>${esc(r.private_note||'Relación administrativa privada')}</small>${clubCanCoordinate()&&r.status==='active'&&(r.relationship_id||r.id)?`<button type="button" class="btn btn-ghost btn-sm" data-club-fed-coord="${esc(r.relationship_id||r.id)}">${esc(federationCoordCopy('title'))}</button>`:''}</article>`).join(''):'<p class="muted">Todavía no hay Federaciones relacionadas.</p>'}</div></section>
      <section class="kx-fed-panel"><div class="kx-fed-heading"><div><span>REGISTROS INTERNOS Y FEDERATIVOS</span><h2>Licencias y registros del club</h2></div><small>${licenses.length} expedientes · ${internalLicenses.length} internos</small></div><p class="muted">Los registros internos no acreditan licencias federativas y sus documentos permanecen privados.</p><div class="kx-fed-table">${licenses.length?licenses.map(l=>`<article><div class="kx-fed-main"><strong>${esc(l.holder_name)}</strong><span>${esc(federationLicenseLabel(l))} · ${esc(l.discipline)}</span><small>${esc(l.license_number||'Sin número')} · ${esc(l.season)} · vence ${fmtDate(l.expires_at)}</small></div>${isInternalClubLicense(l)?'<span class="kx-fed-state">Registro interno · Sin verificación federativa</span>':badge(l.status)}<div class="kx-fed-row-actions"><button class="btn btn-ghost btn-sm" data-club-fed-docs="${esc(l.id)}">Documentos</button>${!isInternalClubLicense(l)&&['draft','pending','needs_information'].includes(l.status)?`<button class="btn btn-primary btn-sm" data-club-fed-submit="${esc(l.id)}">Enviar a Federación</button>`:''}<button class="btn btn-ghost btn-sm" data-club-fed-upload="${esc(l.id)}">Adjuntar</button></div></article>`).join(''):'<div class="premium-empty compact"><strong>Sin licencias</strong><p>Crea un registro interno del club o vincula una federación para registrar una licencia federativa.</p></div>'}</div></section>
    `,onBack);
    clubRoot=document.querySelector('.kx-federation-admin');
    const clubPhaseCurrent=(kind)=>clubCurrent()&&(kind==='finance'?clubCanFinance():clubCanAffiliations());
    const runClubPhase=async(kind)=>{if(!clubPhaseCurrent(kind))return;const name=state.session?.club?.nombre||'Mi Club';try{
      if(kind==='affiliations'&&clubCanAffiliations()){const m=await import('./federation-affiliations.js');if(clubPhaseCurrent(kind))await m.openFederationAffiliations({side:'club',subjectId:clubId,name,isCurrent:()=>clubPhaseCurrent(kind)});}
      if(kind==='finance'&&clubCanFinance()){const m=await import('./federation-finance.js');if(clubPhaseCurrent(kind))await m.openFederationFinance({side:'club',subjectId:clubId,name,isCurrent:()=>clubPhaseCurrent(kind)});}
    }catch(error){if(clubPhaseCurrent(kind))setError(error);}};
    clubRoot?.querySelector('#kx-club-fed-affiliations')?.addEventListener('click',()=>void runClubPhase('affiliations'));
    clubRoot?.querySelector('#kx-club-fed-finance')?.addEventListener('click',()=>void runClubPhase('finance'));
    clubRoot?.querySelector('#kx-club-fed-coord-inbox')?.addEventListener('click',()=>{if(clubCanCoordinate()&&clubCurrent())void openFederationCoordinationInbox({side:'club',subjectId:clubId,name:state.session?.club?.nombre||'Mi Club',isCurrent:()=>clubCanCoordinate()&&clubCurrent()});});clubRoot?.querySelectorAll('[data-club-fed-coord]').forEach(b=>b.addEventListener('click',()=>{if(!clubCanCoordinate()||!clubCurrent())return;const r=rel.find(x=>String(x.relationship_id||x.id)===String(b.dataset.clubFedCoord)&&x.status==='active');if(r)void openFederationCoordination({relationshipId:r.relationship_id||r.id,side:'club',subjectId:clubId,name:r.federation_name,isCurrent:()=>clubCanCoordinate()&&clubCurrent()});}));
    document.querySelector('[data-kx-migration-assist]')?.addEventListener('click',openMigrationPreparation);
    document.getElementById('kx-club-new-sport-card')?.addEventListener('click',()=>import('./sport-card-organizations.js').then(m=>m.openSportsOrganizationDrafts(clubId,'club')));
    document.getElementById('kx-club-fed-refresh')?.addEventListener('click',()=>renderClubFederationAdmin(clubId,{onBack}));
    document.getElementById('kx-club-my-licenses')?.addEventListener('click',()=>renderSelfLicenses(null,{embedded:true,contextLabel:'FEDERACIONES Y LICENCIAS',subjectLabel:'Mis licencias',onBack:()=>renderClubFederationAdmin(clubId,{onBack})}));
    document.getElementById('kx-club-add-fed')?.addEventListener('click',()=>openForm({title:clubCanAffiliations()?fc('phaseLegacyRelation'):'Añadir Federación al Club',subtitle:clubCanAffiliations()?fc('phaseLegacyNotice'):'Esta relación será privada. Otras Federaciones no podrán descubrirla.',fields:[{name:'federation_profile_id',label:'Federación',type:'select',required:true,options:(directory||[]).filter(f=>!rel.some(r=>String(r.federation_profile_id)===String(f.id))).map(f=>({value:f.id,label:f.nombre_publico}))},{name:'relationship_label',label:'Tipo de relación',value:'afiliado'},{name:'private_note',label:'Nota interna',type:'textarea',rows:3,full:true}],submitText:'Guardar relación',onSubmit:async v=>{assertClubCurrent();await repos.federationLicenses.saveRelationship(v.federation_profile_id,clubId,'active',v.relationship_label||'afiliado',v.private_note||'');toast('Federación añadida de forma privada');if(clubCurrent())await renderClubFederationAdmin(clubId,{onBack});}}));
    const openLicenseCreation=(internal=false)=>{
      const activeRelations=rel.filter(r=>r.status==='active');
      if(!internal&&!activeRelations.length){toast('Primero vincula una federación real para crear una licencia federativa. También puedes registrar una licencia interna sin federación.','warning');return;}
      const eligibleMembers=(data.members||[]).filter(m=>m.socio_id);
      if(!eligibleMembers.length){toast('Primero registra un alumno en Mi Club. No necesita tener grupo ni disciplina asignados.','warning');return;}
      openForm({
        title:internal?'Registrar licencia interna del club':'Crear expediente federativo',
        subtitle:internal?'Registro administrativo propio. No representa una licencia federativa y no se compartirá con federaciones.':'La Federación vinculada valida las licencias federativas. Los documentos no se comparten sin confirmación.',
        fields:[
          ...(!internal?[{name:'federation_profile_id',label:'Federación',type:'select',required:true,options:activeRelations.map(r=>({value:r.federation_profile_id,label:r.federation_name}))}]:[]),
          {name:'holder_club_member_id',label:'Deportista',type:'select',required:true,options:eligibleMembers.map(m=>({value:m.socio_id,label:m.name}))},
          {name:'discipline',label:'Disciplina de la licencia',required:true},
          {name:'category',label:'Categoría (opcional)'},
          {name:'season',label:'Temporada',required:true,value:String(new Date().getFullYear())},
          {name:'license_number',label:'Número o referencia (opcional)'},
          {name:'valid_from',label:'Válida desde (opcional)',type:'date'},
          {name:'expires_at',label:'Vencimiento (opcional)',type:'date'}
        ],
        submitText:internal?'Guardar registro interno':'Crear expediente federativo',
        onSubmit:async v=>{
          assertClubCurrent();
          const m=eligibleMembers.find(x=>String(x.socio_id)===String(v.holder_club_member_id));
          if(!m)throw new Error('Selecciona un deportista válido.');
          const federationId=internal?INTERNAL_LICENSE_FEDERATION_ID:v.federation_profile_id;
          if(!internal&&!activeRelations.some(r=>String(r.federation_profile_id)===String(federationId)))throw new Error('Selecciona una federación vinculada.');
          await repos.federationLicenses.mutate('federation.license.save',{
            federation_profile_id:federationId,club_id:clubId,
            holder_club_member_id:m.socio_id,holder_profile_id:m.perfil_id||null,
            holder_name:m.name||'Deportista',discipline:v.discipline,
            category:v.category||'',season:v.season,license_number:v.license_number||'',
            valid_from:v.valid_from||null,expires_at:v.expires_at||null,
            status:'draft',verification_status:'pending'
          });
          toast(internal?'Registro interno guardado sin vincular ninguna federación.':'Expediente federativo creado. Pendiente de envío y validación.');
          if(clubCurrent())await renderClubFederationAdmin(clubId,{onBack});
        }
      });
    };
    document.getElementById('kx-club-new-internal-license')?.addEventListener('click',()=>openLicenseCreation(true));
    document.getElementById('kx-club-new-license')?.addEventListener('click',()=>openLicenseCreation(false));
    document.querySelectorAll('[data-club-fed-submit]').forEach(b=>b.addEventListener('click',()=>confirmDialog('Enviar licencia','La Federación recibirá el expediente para revisión.',async()=>{assertClubCurrent();await repos.federationLicenses.mutate('federation.license.submit',{license_id:b.dataset.clubFedSubmit});toast('Expediente enviado a la Federación');if(clubCurrent())await renderClubFederationAdmin(clubId,{onBack});},{confirmText:'Enviar'})));
    document.querySelectorAll('[data-club-fed-upload]').forEach(b=>b.addEventListener('click',()=>{const l=licenses.find(x=>String(x.id)===String(b.dataset.clubFedUpload));if(!l)return;const internal=isInternalClubLicense(l);openForm({title:'Adjuntar documentación',subtitle:`${l.holder_name||''} · los archivos permanecen privados hasta una autorización expresa.`,fields:[{name:'file',label:'PDF o imagen',type:'file',required:true,accept:'application/pdf,image/jpeg,image/png',help:'Máximo 10 MB.'},{name:'document_type',label:'Tipo de documento',value:'license_document'},...(!internal?[{name:'share',label:'Compartir expresamente con esta Federación',type:'checkbox',value:false,full:true}]:[])],submitText:'Subir documento privado',onSubmit:async v=>{assertClubCurrent();const d=await repos.federationLicenses.uploadDocument(l.id,v.file,{documentType:v.document_type||'administrative'});if(!internal&&v.share){assertClubCurrent();await repos.federationLicenses.mutate('federation.document.share',{document_id:d.id,recipient_type:'federation',recipient_id:l.federation_profile_id,purpose:'license_administration'});}toast(!internal&&v.share?'Documento compartido expresamente':'Documento guardado de forma privada');if(clubCurrent())await renderClubFederationAdmin(clubId,{onBack});}});}));
    document.querySelectorAll('[data-club-fed-docs]').forEach(b=>b.addEventListener('click',()=>{const l=licenses.find(x=>String(x.id)===String(b.dataset.clubFedDocs));if(l)showLicenseDocuments(l,{federationProfileId:isInternalClubLicense(l)?null:l.federation_profile_id,canShare:!isInternalClubLicense(l),isCurrent:clubCurrent});}));
  }catch(e){if(clubCurrent())setError(e);}
}

export async function renderSelfLicenses(profileId,{onBack,embedded=false,contextLabel='MI CUENTA',subjectLabel='Mis licencias'}={}){
  const draw=(title,subtitle,body)=>embedded?accountShell(title,subtitle,body,onBack,contextLabel):shell(title,subtitle,body,onBack);
  draw(subjectLabel,'Tus licencias federativas y registros internos permanecen bajo control de las organizaciones autorizadas.',`<div class="loading-card">Cargando tus licencias…</div>`);
  try{
    const data=await repos.federationLicenses.self(profileId);const rows=data.licenses||[];
    draw(subjectLabel,'Consulta estado, origen del registro, temporada, vencimiento y documentación.',`${privacyNotice()}<section class="kx-fed-panel"><div class="kx-fed-heading"><div><span>${esc(contextLabel)}</span><h2>Historial de licencias</h2></div><small>${rows.length}</small></div><div class="kx-fed-table">${rows.length?rows.map(l=>`<article><div class="kx-fed-main"><strong>${esc(federationLicenseLabel(l))}</strong><span>${esc(l.discipline)}${l.category?` · ${esc(l.category)}`:''}</span><small>${esc(l.license_number||'Sin número')} · ${esc(l.season)} · vence ${fmtDate(l.expires_at)}</small></div>${badge(l.status)}<button class="btn btn-ghost btn-sm" data-self-docs="${esc(l.id)}">Documentos</button></article>`).join(''):'<p class="muted">No tienes licencias federativas registradas todavía.</p>'}</div></section>`);
    document.querySelectorAll('[data-self-docs]').forEach(b=>b.addEventListener('click',()=>{const l=rows.find(x=>String(x.id)===String(b.dataset.selfDocs));if(l)showLicenseDocuments(l);}));
  }catch(e){
    if(embedded){
      draw(subjectLabel,'No se han podido cargar tus licencias.',`<section class="kx-fed-panel"><div class="premium-empty compact"><strong>Error al cargar licencias</strong><p>${esc(e?.message||'No se ha podido consultar la documentación federativa.')}</p></div></section>`);
    }else setError(e);
  }
}

export async function renderProfessionalLicenses(profileId,{onBack}={}){
  shell('Licencias autorizadas','Solo aparecen deportistas con compartición explícita o delegación válida.',`<div class="loading-card">Cargando licencias autorizadas…</div>`,onBack);
  try{const data=await repos.federationLicenses.professional(profileId);const rows=data.licenses||[];shell('Licencias autorizadas','Una relación profesional no abre automáticamente las licencias de un deportista.',`${privacyNotice()}<section class="kx-fed-panel"><div class="kx-fed-heading"><div><span>MI ACTIVIDAD</span><h2>Licencias con acceso autorizado</h2></div><small>${rows.length}</small></div><div class="kx-fed-table">${rows.length?rows.map(l=>`<article><div class="kx-fed-main"><strong>${esc(l.holder_name)}</strong><span>${esc(federationLicenseLabel(l))} · ${esc(l.discipline)}</span><small>${esc(l.access_origin==='explicit_share'?'Compartida expresamente':'Delegación de Manager')} · ${esc(l.season)}</small></div>${badge(l.status)}</article>`).join(''):'<p class="muted">No hay licencias autorizadas para este Perfil Profesional.</p>'}</div></section>`,onBack);}catch(e){setError(e);}
}

export async function renderPendingFederationInvitations({container,onChanged}={}){
  const root=typeof container==='string'?document.querySelector(container):container;if(!root)return;
  try{const rows=await repos.federationLicenses.pendingInvitations();if(!rows.length){root.innerHTML='';return;}root.innerHTML=`<section class="kx-fed-account-invites"><div><span>INVITACIONES</span><h2>Equipo federativo pendiente</h2></div>${rows.map(i=>`<article><div><strong>${esc(i.federation_name)}</strong><span>${esc(ROLE_LABEL[i.role]||i.role)} · caduca ${fmtDate(i.expires_at)}</span></div><div><button class="btn btn-primary btn-sm" data-fed-invite-accept="${esc(i.id)}">Aceptar</button><button class="btn btn-ghost btn-sm" data-fed-invite-reject="${esc(i.id)}">Rechazar</button></div></article>`).join('')}</section>`;root.querySelectorAll('[data-fed-invite-accept]').forEach(b=>b.addEventListener('click',async()=>{try{await repos.federationLicenses.mutate('federation.team.respond',{invitation_id:b.dataset.fedInviteAccept,status:'accepted'});toast('Invitación aceptada');await onChanged?.();}catch(e){setError(e);}}));root.querySelectorAll('[data-fed-invite-reject]').forEach(b=>b.addEventListener('click',async()=>{try{await repos.federationLicenses.mutate('federation.team.respond',{invitation_id:b.dataset.fedInviteReject,status:'rejected'});toast('Invitación rechazada');await onChanged?.();}catch(e){setError(e);}}));}catch{root.innerHTML='';}
}
