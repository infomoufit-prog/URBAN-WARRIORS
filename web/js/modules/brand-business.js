import {releaseReady} from '../core/release-readiness.js';
import {sponsorWorkspaceCopy} from '../i18n/event-sponsor-workspace-copy.js';
import { getLocale as kxGetLocale } from '../i18n/index.js';
import { localeTag as kxLocaleTag } from '../i18n/formatters.js';
import { repos } from '../core/repositories.js';
import { backend } from '../core/backend.js';
import { state } from '../core/state.js';
import { accountContextKey,accountContextChanged } from '../core/account-context.js';
import { isManagedWorkspaceActive,workspaceIdentityChanged } from '../ui/personal-navigation.js';
import { brandSections,brandFocus,brandWorkspaceProjection,brandAccess,brandFilter,brandProposalActions,brandDistribution,brandCampaignPayload,brandCampaignAcknowledged,brandCampaignPersisted,brandCampaignErrorKey } from '../core/brand-workspace.js';
import { localizeHtmlString, localizeSystemText } from '../i18n/legacy-runtime.js';
import { brandWorkspaceCopy as L } from '../i18n/brand-workspace-copy.js';
import { financePdf } from '../core/private-finance-pdf.js';
import { mountPrivatePdfViewer } from '../core/private-pdf-viewer.js';
import { esc, humanError } from '../core/utils.js';
import { openDetail, openForm, toast, closeModal, setPrivateViewHtml, confirmDialog } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { contentTranslationAttrs, prewarmUserContentTranslations } from '../i18n/user-content-translation.js';

const CAMPAIGN_TYPES={ambassadors:'Embajadores',fighters:'Competidores',clubs:'Clubes',events:'Eventos',launch:'Lanzamiento',content:'Contenido',other:'Otra'};
const CAMPAIGN_STATUS={draft:'Borrador',active:'Activa',paused:'Pausada',closed:'Cerrada'};
const PROPOSAL_STATUS={pending:'Pendiente',interested:'Interesado',in_review:'En evaluación',accepted:'Aceptada',declined:'Rechazada',withdrawn:'Retirada',completed:'Finalizada'};
const BUSINESS_ROLES={admin:'Administrador',marketing:'Marketing',social_media:'Social Media',commercial:'Comercial',sponsorships:'Patrocinios',catalog:'Catálogo',collaborator:'Colaborador'};
const CONTACT_MODE={profile:'Contacto mediante KOMBAX',manager:'A través de manager',club:'A través de club',profile_or_representative:'Perfil o representante'};

function csv(value){return String(value||'').split(',').map(x=>x.trim()).filter(Boolean);}
function dateInput(value){if(!value)return '';const d=new Date(value);if(Number.isNaN(d.getTime()))return '';const local=new Date(d.getTime()-d.getTimezoneOffset()*60000);return local.toISOString().slice(0,16);}

function metric(label,value,help=''){return `<article class="kx-brand-metric"><span>${esc(label)}</span><strong>${esc(String(value??'—'))}</strong>${help?`<small>${esc(help)}</small>`:''}</article>`;}
function campaignCard(c,access){return `<article class="kx-brand-campaign-card" data-campaign-id="${esc(c.id)}"><header><div><span>${esc(CAMPAIGN_TYPES[c.campaign_type]||c.campaign_type)}</span><strong ${contentTranslationAttrs({contentId:c.id,contentType:'brand_editorial',fieldName:'campaign_title',sourceLocale:c.source_locale||c.idioma||'',visibility:c.status==='active'&&c.visibility==='open'?'public':'tenant'})}>${esc(c.title)}</strong></div><b class="${esc(c.status)}">${esc(CAMPAIGN_STATUS[c.status]||c.status)}</b></header><p ${contentTranslationAttrs({contentId:c.id,contentType:'brand_editorial',fieldName:'campaign_description',sourceLocale:c.source_locale||c.idioma||'',visibility:c.status==='active'&&c.visibility==='open'?'public':'tenant'})}>${esc(c.description||'Sin descripción pública.')}</p><small>${esc([c.territory,Array.isArray(c.disciplines)?c.disciplines.join(', '):'',c.visibility==='open'?'Campaña abierta':'Campaña privada'].filter(Boolean).join(' · '))}</small><div class="row-actions">${access.edit&&(access.active||c.status!=='active')?`<button class="btn btn-ghost btn-sm" data-brand-campaign-edit="${esc(c.id)}">Editar</button>`:''}${access.edit&&access.active&&['draft','paused'].includes(c.status)?`<button class="btn btn-primary btn-sm" data-brand-campaign-status="active" data-id="${esc(c.id)}">Activar</button>`:''}${access.edit&&c.status==='active'?`<button class="btn btn-ghost btn-sm" data-brand-campaign-status="paused" data-id="${esc(c.id)}">Pausar</button>`:''}${access.edit&&c.status!=='closed'?`<button class="btn btn-ghost btn-sm" data-brand-campaign-status="closed" data-id="${esc(c.id)}">Cerrar</button>`:''}</div></article>`;}
function proposalCard(p,access={edit:false}){const actions=access.edit?brandProposalActions(p):[];const title=p.campaign_title||p.message||'Propuesta de colaboración';return `<article class="kx-brand-proposal-card"><div><span class="kx-brand-status-chip">${esc(PROPOSAL_STATUS[p.status]||p.status)}</span><strong>${esc(title)}</strong><small>${esc([p.target_type,p.source==='open_campaign_application'?'Solicitud recibida':'Invitación enviada',p.created_at?new Date(p.created_at).toLocaleDateString(kxLocaleTag(kxGetLocale())):''].filter(Boolean).join(' · '))}</small>${p.terms_summary?`<p ${contentTranslationAttrs({contentId:p.id,contentType:'communication_message',fieldName:'terms_summary',sourceLocale:p.source_locale||p.idioma||'',visibility:'private',auto:false})}>${esc(p.terms_summary)}</p>`:''}</div><div class="row-actions">${actions.length?`<select aria-label="${esc(L('state'))}" data-brand-proposal-status-select="${esc(p.id)}"><option value="">Actualizar…</option>${actions.map(a=>`<option value="${esc(a)}">${esc(PROPOSAL_STATUS[a])}</option>`).join('')}</select>`:''}${access.edit&&['pending','interested','in_review'].includes(p.status)?`<button class="btn btn-ghost btn-sm" data-brand-proposal-withdraw="${esc(p.id)}">Retirar</button>`:''}</div></article>`;}

function settingsForm(profile,current={},control){openForm({title:'Configurar Mi Marca',subtitle:'Define el posicionamiento comercial. Estos datos no conceden acceso a información privada de clubes, deportistas o eventos.',width:'820px',fields:[
  {name:'sector',label:'Sector',value:current.sector||'',placeholder:'Equipamiento, ropa, nutrición, tecnología…'},
  {name:'territories',label:'Territorios',value:Array.isArray(current.territories)?current.territories.join(', '):'',help:'Separados por comas.'},
  {name:'disciplines',label:'Disciplinas',value:Array.isArray(current.disciplines)?current.disciplines.join(', '):'',help:'Separadas por comas.'},
  {name:'public_business_summary',label:'Descripción comercial pública',type:'textarea',rows:4,full:true,value:current.public_business_summary||'',maxLength:1200},
  {name:'collaboration_open',label:'Mostrar que la marca está abierta a colaboraciones',type:'checkbox',value:current.collaboration_open===true,full:true},
  {name:'inbound_proposals',label:'Permitir propuestas entrantes dentro de KOMBAX',type:'checkbox',value:current.inbound_proposals!==false,full:true}
],submitText:'Guardar configuración',onSubmit:async v=>{await control.mutate('brand.settings.save',{brand_profile_id:profile.id,...v,territories:csv(v.territories),disciplines:csv(v.disciplines)});if(v.public_business_summary)void prewarmUserContentTranslations({contentId:profile.id,contentType:'brand_editorial',fieldName:'public_business_summary',text:v.public_business_summary,visibility:'public'});toast('Configuración de Marca actualizada');control.refresh('overview');}});}

function campaignForm(profile,campaign=null,control){let uncertain=false;openForm({title:campaign?'Editar campaña':'Nueva campaña',subtitle:L('campaignDraftHelp'),width:'880px',formatError:e=>L(brandCampaignErrorKey(e)),fields:[
  {name:'title',label:'Nombre de campaña',value:campaign?.title||'',required:true,maxLength:140},
  {name:'campaign_type',label:'Modelo',type:'select',value:campaign?.campaign_type||'ambassadors',options:Object.entries(CAMPAIGN_TYPES).map(([value,label])=>({value,label}))},
  {name:'visibility',label:'Visibilidad',type:'select',value:campaign?.visibility||'private',options:[{value:'private',label:'Privada · solo invitación'},{value:'open',label:'Abierta · permite mostrar interés'}]},
  {name:'status',label:'Estado',type:'select',value:campaign?.status||'draft',options:Object.entries(CAMPAIGN_STATUS).filter(([value])=>control.access.active||value!=='active').map(([value,label])=>({value,label}))},
  {name:'territory',label:'Territorio',value:campaign?.territory||''},
  {name:'disciplines',label:'Disciplinas',value:Array.isArray(campaign?.disciplines)?campaign.disciplines.join(', '):'',help:'Separadas por comas.'},
  {name:'audience_types',label:'Perfiles buscados',value:Array.isArray(campaign?.audience_types)?campaign.audience_types.join(', '):'',help:'Ej.: competidor, club, evento.'},
  {name:'compensation_type',label:'Contraprestación',type:'select',value:campaign?.compensation_type||'',options:[{value:'product',label:'Producto'},{value:'fee',label:'Honorarios / fee'},{value:'mixed',label:'Mixta'},{value:'other',label:'Otra'}]},
  {name:'starts_at',label:'Inicio',type:'datetime-local',value:dateInput(campaign?.starts_at)},
  {name:'ends_at',label:'Fin',type:'datetime-local',value:dateInput(campaign?.ends_at)},
  {name:'description',label:'Objetivo y descripción',type:'textarea',rows:4,full:true,value:campaign?.description||'',maxLength:2000},
  {name:'compensation_summary',label:'Qué ofrece la marca',type:'textarea',rows:3,full:true,value:campaign?.compensation_summary||'',maxLength:1200},
  {name:'conditions_summary',label:'Condiciones resumidas',type:'textarea',rows:3,full:true,value:campaign?.conditions_summary||'',maxLength:1600}
],submitText:campaign?'Guardar campaña':'Crear campaña',onSubmit:async v=>{
 if(uncertain)throw Object.assign(Error('campaignSaveUnconfirmed'),{code:'campaignSaveUnconfirmed'});
 const payload=brandCampaignPayload(profile.id,campaign?.id,v);let campaignId;
 try{
   const saved=await control.mutate('campaign.save',payload);
   campaignId=brandCampaignAcknowledged(saved,payload);
   await control.confirmCampaign(campaignId,payload);
 }catch(error){if(brandCampaignErrorKey(error)==='campaignSaveUnconfirmed')uncertain=true;throw error;}
 // Only prewarm public content if the persisted campaign is active and open, not a private or public-facing draft.
 const visibility=payload.status==='active'&&payload.visibility==='open'?'public':'tenant';
 void Promise.all([['campaign_title',payload.title],['campaign_description',payload.description],['compensation_summary',payload.compensation_summary],['conditions_summary',payload.conditions_summary]].map(([fieldName,text])=>prewarmUserContentTranslations({contentId:campaignId,contentType:'brand_editorial',fieldName,text,visibility})));
 toast(L(payload.status==='draft'?'campaignDraftSaved':'campaignSaved'));control.refresh('campaigns');
 }});}


function proposalForm(profile,target,campaigns=[],control){const active=campaigns.filter(c=>c.status!=='closed');openForm({title:`Proponer colaboración · ${target.name||'Perfil'}`,subtitle:'La propuesta viaja dentro de KOMBAX. No abre teléfonos, pesos, finanzas ni información administrativa privada.',width:'760px',fields:[
  {name:'campaign_id',label:'Campaña asociada',type:'select',options:[{value:'',label:'Propuesta independiente'},...active.map(c=>({value:c.id,label:c.title}))]},
  {name:'message',label:'Mensaje',type:'textarea',rows:4,full:true,maxLength:1400,placeholder:'Explica el objetivo de la colaboración…'},
  {name:'terms_summary',label:'Condiciones resumidas',type:'textarea',rows:4,full:true,maxLength:1600,placeholder:'Producto, fee, duración, entregables…'}
],submitText:'Enviar propuesta',onSubmit:async v=>{const payload={brand_profile_id:profile.id,campaign_id:v.campaign_id||null,target_type:target.target_type,message:v.message||'',terms_summary:v.terms_summary||''};if(target.target_type==='direct_profile')payload.target_direct_profile_id=target.id;if(target.target_type==='club')payload.target_club_id=target.id;if(target.target_type==='event')payload.target_event_id=target.id;await control.mutate('proposal.send',payload);toast('Propuesta enviada');control.refresh('proposals');}});}

function discoveryCard(item,allowed){return `<article class="kx-brand-discovery-card"><div class="kx-brand-discovery-avatar">${item.logo_url?`<img src="${esc(item.logo_url)}" alt="">`:item.poster_url?`<img src="${esc(item.poster_url)}" alt="">`:`<span>${esc(String(item.name||'K').slice(0,2).toUpperCase())}</span>`}</div><div><strong>${esc(item.name||'Perfil')}</strong><small>${esc([item.category,item.club,item.organizer,item.location].filter(Boolean).join(' · '))}</small>${Array.isArray(item.disciplines)&&item.disciplines.length?`<p>${esc(item.disciplines.join(', '))}</p>`:''}${item.collaboration_note?`<p>${esc(item.collaboration_note)}</p>`:''}</div>${allowed?`<button class="btn btn-primary btn-sm" data-brand-propose="${esc(item.target_type)}:${esc(item.id)}">Proponer colaboración</button>`:''}</article>`;}

let brandGeneration=0,disposeBrand=()=>{};
const targetNames={get direct_profile(){return L('targetPerson')},get club(){return localizeSystemText('Club')},get event(){return localizeSystemText('Evento')},unknown:'—'};
const statusName=(key,kind)=>((kind==='campaigns'?CAMPAIGN_STATUS:PROPOSAL_STATUS)[key]||L('noData'));
const kpiLabels={campaigns_total:'Campañas',campaigns_active:'Campañas activas',campaigns_open:'Campañas abiertas',proposals_total:'Colaboraciones',proposals_pending:'Propuestas pendientes',proposals_accepted:'Aceptadas',proposals_completed:'Finalizadas'};
function chartHtml(title,groups,labels){
 const max=Math.max(1,...groups.map(g=>g[1]));
 return `<article class="kx-brand-chart"><h3>${esc(title)}</h3>${groups.length?groups.map(([key,n])=>`<div class="kx-brand-bar"><span>${esc(labels[key]||L('noData'))}</span><div aria-hidden="true"><i style="width:${n/max*100}%"></i></div><b>${esc(n)}</b></div>`).join(''):`<p>${esc(L('noData'))}</p>`}</article>`;
}
const brandCharts=ws=>[
 [L('distribution')+' · '+L('campaigns'),brandDistribution(ws.campaigns,'status',Object.keys(CAMPAIGN_STATUS)),CAMPAIGN_STATUS],
 [L('distribution')+' · '+L('proposals'),brandDistribution(ws.proposals,'status',Object.keys(PROPOSAL_STATUS)),PROPOSAL_STATUS],
 [L('byType'),brandDistribution(ws.campaigns,'campaign_type',Object.keys(CAMPAIGN_TYPES)),CAMPAIGN_TYPES],
 [L('byTarget'),brandDistribution(ws.proposals,'target_type',Object.keys(targetNames)),targetNames]
];

export async function openBrandBusinessHub(profile,{focus='overview',onBack,onNavigate}={}){
 disposeBrand();
 const gen=++brandGeneration,uid=state.session?.id,context=accountContextKey(state.session),id=profile?.id;
 if(!uid||profile?.tipo!=='marca'||state.session?.support_mode||!isManagedWorkspaceActive(id))return;
 let closed=false;
 const scope=()=>!closed&&gen===brandGeneration&&state.session?.id===uid&&!state.session?.support_mode&&accountContextKey(state.session)===context&&isManagedWorkspaceActive(id);
 focus=brandFocus(focus);
 const pageHeader=`<header class="kx-fed-top"><button class="gateway-icon-button" data-brand-back type="button" aria-label="${esc(L('back'))}">${icon('chevronLeft',{size:22})}</button><div><span>KOMBAX · ${esc(L('heading'))}</span><strong>${esc(profile.nombre_publico||L('heading'))}</strong><small>${esc(L('scope'))}</small></div></header>`;
 const frame=body=>`<main class="kx-brand-workspace kx-federation-admin" data-brand-root="${gen}">${pageHeader}${body}</main>`;
 setPrivateViewHtml(frame(`<div class="loading-card">${esc(L('loading'))}</div>`));
 let root=document.querySelector('[data-brand-root="'+gen+'"]'),disposePdf=null;
 const valid=()=>scope()&&root?.isConnected;
 const back=()=>{if(!valid())return;disposeBrand();onBack?.();};
 const changed=()=>{if(scope())return;if(root?.isConnected){closeModal();root.replaceChildren();}cleanup();};
 const cleanup=()=>{closed=true;disposePdf?.();disposePdf=null;window.removeEventListener(accountContextChanged,changed);window.removeEventListener(workspaceIdentityChanged,changed);};
 disposeBrand=cleanup;
 window.addEventListener(accountContextChanged,changed);window.addEventListener(workspaceIdentityChanged,changed);
 const readAccess=async()=>{
  if(!valid())throw Error('KX_CONTEXT_CHANGED');
  const [ops,edit,admin]=await Promise.all([
   repos.kombaxProfiles.operationsAccess(id).catch(()=>null),
   backend.globalReadRpc('app_kombax_puede_gestionar_perfil_v070',{p_perfil_directo_id:id,p_scope:'edit'}).catch(()=>false),
   backend.globalReadRpc('app_kombax_puede_gestionar_perfil_v070',{p_perfil_directo_id:id,p_scope:'admin'}).catch(()=>false)
  ]);
  if(!valid())throw Error('KX_CONTEXT_CHANGED');
  return brandAccess(id,ops,edit,admin);
 };
 const read=async()=>{if(!valid())throw Error('KX_CONTEXT_CHANGED');const raw=await repos.brandBusiness.workspace(id);if(!valid())throw Error('KX_CONTEXT_CHANGED');return brandWorkspaceProjection(id,raw);};
 const renderError=()=>{if(!valid())return;root.innerHTML=pageHeader+`<div class="empty-card"><strong>${esc(L('blocked'))}</strong><button class="btn btn-ghost" data-brand-retry>${esc(L('refresh'))}</button></div>`;root.querySelector('[data-brand-back]').onclick=back;root.querySelector('[data-brand-retry]').onclick=()=>openBrandBusinessHub(profile,{focus,onBack,onNavigate});};
 let ws,access,managers=[];
 try{[ws,access]=await Promise.all([read(),readAccess()]);if(access.admin)managers=await repos.kombaxProfiles.managers(id).catch(()=>null);if(!valid())return;}catch(error){renderError();return;}
 const stats=ws.analytics,campaigns=ws.campaigns,proposals=ws.proposals;
 const labels={overview:L('heading'),campaigns:L('campaigns'),discovery:L('discover'),proposals:L('proposals'),sponsorships:L('sponsors'),team:L('team'),analytics:L('analytics')};
 const section=(name,body)=>`<section class="${name===focus?'active':''}" data-brand-section="${name}">${body}</section>`;
 const overviewCards=[['campaigns','megaphone',L('campaigns'),L('campaignHelp')],['discovery','search',L('discover'),L('discoveryHelp')],['proposals','network',L('proposals'),L('proposalHelp')],['sponsorships','heart',L('sponsors'),L('sponsorHelp')],['team','users',L('team'),L('teamHelp')],['analytics','chart',L('analytics'),L('analyticsHelp')]];
 const shortcutCards=[['brand_catalog','shoppingBag',L('catalogTitle')],['brand_orders','receipt',L('orders')],['organization_finance','wallet',L('brandFinance')],['operational_planning','clipboard',L('planning')],['profile_archive','folder',L('archive')]];
 const tiles=overviewCards.map(([key,glyph,label,sub])=>`<button class="kx-club-quick-link kx-brand-jump" type="button" data-brand-jump="${key}"><span>${icon(glyph,{size:21})}</span><div><strong>${esc(label)}</strong><small>${esc(sub)}</small></div>${icon('chevronRight',{size:18})}</button>`).join('');
 const filterHtml=(kind,types,statuses)=>`<div class="kx-brand-filter-row" data-brand-filters="${kind}"><label>${esc(L('search'))}<input type="search" data-brand-filter="query" placeholder="${esc(L('search'))}"></label><label>${esc(L('state'))}<select data-brand-filter="status"><option value="">${esc(L('all'))}</option>${Object.entries(statuses).map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join('')}</select></label><label>Tipo<select data-brand-filter="type"><option value="">${esc(L('all'))}</option>${Object.entries(types).map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join('')}</select></label></div><div class="kx-brand-results" data-brand-results="${kind}"></div>`;
 const overview=`<section class="hero dark kx-fed-dashboard-hero"><div class="hero-grid"><div><div class="hero-kicker">KOMBAX · BUSINESS HUB</div><h1>${esc(ws.profile.name||profile.nombre_publico||L('heading'))}</h1><p>${esc(L('intro'))}</p><div class="hero-actions"><button class="btn btn-ghost" data-brand-refresh>${icon('refresh',{size:16})} ${esc(L('refresh'))}</button>${access.edit?'<button class="btn btn-primary" id="brand-settings-edit">Configurar Mi Marca</button>':''}</div></div></div></section>
  <div class="kx-brand-metrics">${['campaigns_total','campaigns_active','proposals_pending','proposals_accepted'].map(k=>metric(localizeSystemText(kpiLabels[k]),stats[k])).join('')}</div>
  <section class="kx-club-quick kx-brand-quick"><header><div><h2>${esc(L('manage'))}</h2><p>${esc(L('scope'))}</p></div></header><div class="kx-club-quick-grid">${tiles}</div></section>
  <section class="kx-club-quick"><header><h2>${esc(L('adminServices'))}</h2></header><div class="kx-club-quick-grid">${shortcutCards.map(([key,glyph,label])=>`<button type="button" data-brand-route="${key}" class="kx-club-quick-link"><span>${icon(glyph,{size:18})}</span><strong>${esc(label)}</strong>${icon('chevronRight',{size:16})}</button>`).join('')}</div></section>
  <div class="kx-brand-panel"><div><span>POSICIONAMIENTO</span><h3>${esc(ws.settings?.sector||'Configura el sector de tu Marca')}</h3><p>${esc(ws.settings?.public_business_summary||'Define territorio, disciplinas y disponibilidad para colaboraciones.')}</p></div></div>`;
 const campaignContent=`<div class="kx-brand-section-head"><div><span>CAMPAÑAS</span><h2>${esc(L('campaigns'))} · ${campaigns.length}</h2></div>${access.edit?'<button class="btn btn-primary" id="brand-campaign-new">Nueva campaña</button>':''}</div>${filterHtml('campaigns',CAMPAIGN_TYPES,CAMPAIGN_STATUS)}`;
 const discoveryContent=`<div class="kx-brand-section-head"><div><span>DESCUBRIMIENTO</span><h2>${esc(L('discover'))}</h2></div></div><div class="kx-brand-discovery-filters"><select aria-label="Tipo" id="brand-discovery-type"><option value="fighter">Competidores</option><option value="club">Clubes</option><option value="event">Eventos</option></select><input id="brand-discovery-query" type="search" placeholder="Nombre, territorio, organizador…" aria-label="Nombre"><input id="brand-discovery-discipline" placeholder="Disciplina" aria-label="Disciplina"><input id="brand-discovery-territory" placeholder="Territorio" aria-label="Territorio"><button class="btn btn-primary" id="brand-discovery-run">Buscar</button></div><div id="brand-discovery-results"><div class="empty-card compact"><strong>Descubrimiento profesional</strong><p>Busca únicamente información pública y perfiles que hayan autorizado colaboraciones con marcas.</p></div></div>`;
 const proposalsContent=`<div class="kx-brand-section-head"><div><span>CRM DE COLABORACIONES</span><h2>${esc(L('proposals'))} · ${proposals.length}</h2></div></div>${filterHtml('proposals',targetNames,PROPOSAL_STATUS)}`;
 const sponsorshipsContent=`<div class="kx-brand-panel"><div><span>PATROCINIOS</span><h3>Marca ↔ KOMBAX Events</h3><p>Descubre eventos públicos y envía una propuesta. La aceptación no concede permisos de organización ni acceso a datos privados.</p></div><button class="btn btn-primary" id="brand-sponsorship-discover">Buscar eventos</button></div><div class="kx-brand-proposal-list">${proposals.filter(p=>p.target_type==='event').map(p=>proposalCard(p,access)).join('')||'<div class="empty-card compact"><strong>Sin patrocinios registrados</strong><p>Busca un evento público para iniciar una propuesta.</p></div>'}</div>`;
 const teamContent=`<div class="kx-brand-section-head"><div><span>EQUIPO DE MARCA</span><h2>${esc(L('team'))}</h2></div>${access.admin&&onNavigate?'<button class="btn btn-ghost" data-brand-route="profile_team">Equipo y permisos</button>':''}</div><p class="muted">Los roles de negocio no sustituyen los permisos de seguridad. Primero la persona debe ser Gestor autorizado del perfil Marca.</p>${access.admin&&Array.isArray(managers)&&managers.length?`<div class="kx-brand-team-list">${managers.map(m=>{const assigned=(ws.team_roles||[]).find(r=>String(r.perfil_id)===String(m.perfil_id));return `<article><div><strong>${esc(m.nombre||'Gestor')}</strong><small>${esc(m.rol||'gestor')} · ${esc(m.estado||'')}</small></div><select aria-label="${esc(L('businessRole'))}" data-brand-team-role="${esc(m.perfil_id)}">${Object.entries(BUSINESS_ROLES).map(([value,label])=>`<option value="${esc(value)}" ${(assigned?.business_role||'collaborator')===value?'selected':''}>${esc(label)}</option>`).join('')}</select><button class="btn btn-ghost btn-sm" data-brand-team-save="${esc(m.perfil_id)}">Guardar rol</button></article>`;}).join('')}</div>`:'<div class="empty-card compact"><strong>Gestión de equipo protegida</strong><p>Solo propietarios/administradores pueden consultar la lista completa de gestores. Añádelos desde Gestores y después asigna aquí su función comercial.</p></div>'}`;
 const analyticsContent=`<div class="kx-brand-section-head"><div><span>BUSINESS ANALYTICS</span><h2>${esc(L('analytics'))}</h2></div></div><div class="kx-brand-metrics">${Object.keys(stats).map(k=>metric(localizeSystemText(kpiLabels[k]),stats[k])).join('')}</div><div class="kx-brand-charts">${brandCharts(ws).map(([title,groups,labels])=>chartHtml(title,groups,labels)).join('')}</div><div class="kx-brand-panel"><div><h3>${esc(L('report'))}</h3><p>${esc(L('notFinance'))}</p></div><div class="row-actions"><button class="btn btn-ghost" data-brand-report="summary">${esc(L('summary'))}</button><button class="btn btn-primary" data-brand-report="detailed">${esc(L('detail'))}</button></div></div>`;
 root.innerHTML=localizeHtmlString(pageHeader+`<div class="kx-brand-business" data-brand-profile="${esc(id)}"><section class="kx-brand-boundary">${icon('shieldCheck',{size:20})}<div><strong>${esc(access.edit?L('scope'):L('readOnly'))}</strong><p>La Marca trabaja con información pública y propuestas autorizadas. Nunca obtiene pesos privados, finanzas, alumnos ni documentación interna de clubes.</p>${access.active?'':`<p>${esc(L('activation'))}</p>`}</div></section><nav class="kx-brand-tabs" aria-label="${esc(L('manage'))}">${brandSections.map(s=>`<button type="button" data-brand-tab="${s}" class="${s===focus?'active':''}" aria-pressed="${s===focus}">${esc(labels[s])}</button>`).join('')}</nav>${section('overview',overview)}${section('campaigns',campaignContent)}${section('discovery',discoveryContent)}${section('proposals',proposalsContent)}${section('sponsorships',sponsorshipsContent)}${section('team',teamContent)} ${section('analytics',analyticsContent)}</div>`);
 const wrap=root,show=s=>{if(!valid())return;focus=brandFocus(s);wrap.querySelector('.kx-brand-tabs').hidden=focus==='overview';wrap.querySelectorAll('[data-brand-section]').forEach(el=>el.classList.toggle('active',el.dataset.brandSection===focus));wrap.querySelectorAll('[data-brand-tab]').forEach(el=>{el.classList.toggle('active',el.dataset.brandTab===focus);el.setAttribute('aria-pressed',String(el.dataset.brandTab===focus));});};
 const refresh=(next=focus)=>{setTimeout(()=>{if(valid())openBrandBusinessHub(profile,{focus:next,onBack,onNavigate});},320);};
 const checkMutation=async(op,payload)=>{
  const fresh=await readAccess();
  if(!valid()||(op==='team.role.set'?!fresh.admin:!fresh.edit))throw Error('PRIVATE_OPERATIONS_REQUIRED');
  if((op==='proposal.send'||payload.status==='active')&&!fresh.active)throw Error('VERIFIED_ACTIVE_SERVICE_REQUIRED');
  if(op.startsWith('campaign.')&&payload.campaign_id&&!campaigns.some(c=>String(c.id)===String(payload.campaign_id)))throw Error(L('blocked'));
  if(op.startsWith('proposal.')&&payload.proposal_id){const p=proposals.find(x=>String(x.id)===String(payload.proposal_id));if(!p||(op==='proposal.brand_status'&&!brandProposalActions(p).includes(payload.status)))throw Error(L('blocked'));}
  if(!valid())throw Error(L('blocked'));
  const out=await repos.brandBusiness.mutate(op,payload);if(!valid())throw Error(L('blocked'));return out;
 };
 const control={access,mutate:checkMutation,refresh,confirmCampaign:async(id,payload)=>brandCampaignPersisted(await read(),id,payload)};
 wrap.querySelector('[data-brand-back]').onclick=back;
 wrap.querySelector('[data-brand-refresh]')?.addEventListener('click',()=>refresh());
 wrap.querySelectorAll('[data-brand-tab],[data-brand-jump]').forEach(b=>b.onclick=()=>show(b.dataset.brandTab||b.dataset.brandJump));
 wrap.querySelectorAll('[data-brand-route]').forEach(b=>b.onclick=()=>{if(valid()){disposeBrand();onNavigate?.(b.dataset.brandRoute);}});
 wrap.querySelector('#brand-settings-edit')?.addEventListener('click',()=>{if(valid())settingsForm(profile,ws.settings||{},control);});
 wrap.querySelector('#brand-campaign-new')?.addEventListener('click',()=>{if(valid())campaignForm(profile,null,control);});
 const renderFiltered=kind=>{
  const filters=Object.fromEntries([...wrap.querySelectorAll('[data-brand-filters="'+kind+'"] [data-brand-filter]')].map(e=>[e.dataset.brandFilter,e.value]));
  const filtered=brandFilter(kind==='campaigns'?campaigns:proposals,filters,kind);
  wrap.querySelector('[data-brand-results="'+kind+'"]').innerHTML=filtered.length?`<div class="${kind==='campaigns'?'kx-brand-campaign-grid':'kx-brand-proposal-list'}">${filtered.map(r=>kind==='campaigns'?campaignCard(r,access):proposalCard(r,access)).join('')}</div>`:`<div class="empty-card compact"><strong>${esc(L('noResults'))}</strong></div>`;
 };
 for(const kind of ['campaigns','proposals']){renderFiltered(kind);wrap.querySelector('[data-brand-filters="'+kind+'"]').addEventListener('input',()=>renderFiltered(kind));wrap.querySelector('[data-brand-filters="'+kind+'"]').addEventListener('change',()=>renderFiltered(kind));}
 const safeConfirm=(title,body,op,payload,next)=>confirmDialog(title,body,async()=>{await checkMutation(op,payload);toast('Estado actualizado');refresh(next);});
 wrap.addEventListener('click',e=>{
  if(!valid())return;
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.brandCampaignEdit){const row=campaigns.find(c=>String(c.id)===b.dataset.brandCampaignEdit);if(row)campaignForm(profile,row,control);}
  if(b.dataset.brandCampaignStatus)safeConfirm(L('campaignUpdate'),L('campaignConfirm'),'campaign.status',{campaign_id:b.dataset.id,status:b.dataset.brandCampaignStatus},'campaigns');
  if(b.dataset.brandProposalWithdraw)safeConfirm('Retirar propuesta','Confirma la retirada de esta propuesta.','proposal.withdraw',{proposal_id:b.dataset.brandProposalWithdraw},'proposals');
  if(b.dataset.brandTeamSave){const select=[...wrap.querySelectorAll('[data-brand-team-role]')].find(e=>e.dataset.brandTeamRole===b.dataset.brandTeamSave);safeConfirm('Actualizar rol comercial',L('teamConfirm'),'team.role.set',{brand_profile_id:id,perfil_id:b.dataset.brandTeamSave,business_role:select?.value||'collaborator'},'team');}
 });
 wrap.addEventListener('change',e=>{const s=e.target.closest('[data-brand-proposal-status-select]');if(!s?.value||!valid())return;const desired=s.value;s.value='';safeConfirm(L('proposalUpdate'),L('proposalConfirm'),'proposal.brand_status',{proposal_id:s.dataset.brandProposalStatusSelect,status:desired},'proposals');});
 let searchGen=0;
 const runDiscovery=async(forceType=null)=>{
  if(!valid())return;const ticket=++searchGen,type=forceType||wrap.querySelector('#brand-discovery-type').value;
  if(forceType){show('discovery');wrap.querySelector('#brand-discovery-type').value=forceType;}
  const host=wrap.querySelector('#brand-discovery-results');host.innerHTML='<div class="loading-card">Buscando…</div>';
  try{const out=await repos.brandBusiness.discovery(id,{target_type:type,query:wrap.querySelector('#brand-discovery-query').value||'',discipline:wrap.querySelector('#brand-discovery-discipline').value||null,territory:wrap.querySelector('#brand-discovery-territory').value||null,limit:50});
   if(!valid()||ticket!==searchGen)return;
   const items=Array.isArray(out?.items)?out.items:[];
   host.innerHTML=items.length?`<div class="kx-brand-discovery-grid">${items.map(item=>discoveryCard(item,access.edit&&access.active)).join('')}</div>`:`<div class="empty-card compact"><strong>${esc(L('noResults'))}</strong></div>`;
   host.querySelectorAll('[data-brand-propose]').forEach(btn=>btn.onclick=()=>{if(!valid())return;const [tt,itemId]=btn.dataset.brandPropose.split(':');const item=items.find(x=>String(x.target_type)===tt&&String(x.id)===itemId);if(item)proposalForm(profile,item,campaigns,control);});
  }catch(e){if(valid()&&ticket===searchGen)host.innerHTML=`<p role="alert">${esc(humanError(e)||L('blocked'))}</p>`;}
 };
 wrap.querySelector('#brand-discovery-run').onclick=()=>runDiscovery();
 wrap.querySelector('#brand-sponsorship-discover').onclick=()=>runDiscovery('event');
 if(access.edit&&access.active&&releaseReady('eventPromotions2027')&&releaseReady('eventSponsorWorkspace2027')){const b=document.createElement('button');b.type='button';b.className='btn btn-primary';b.dataset.sponsorWorkspace='';b.textContent=sponsorWorkspaceCopy('title');wrap.querySelector('#brand-sponsorship-discover').parentElement.appendChild(b);b.onclick=async()=>{if(!valid())return;try{const m=await import('../ui/event-sponsor-workspace.js');if(valid())await m.openEventSponsorWorkspace({brandId:id});}catch{if(valid())toast(sponsorWorkspaceCopy('unavailable'),'error');}};}
 wrap.querySelectorAll('[data-brand-report]').forEach(button=>button.onclick=async()=>{
  if(!valid())return;button.disabled=true;
  try{const latest=await read();if(JSON.stringify(latest.analytics)!==JSON.stringify(ws.analytics)||JSON.stringify(brandCharts(latest))!==JSON.stringify(brandCharts(ws))){toast(L('changed'));return refresh('analytics');}
   const charts=brandCharts(latest),detailed=button.dataset.brandReport==='detailed';
   const blob=await financePdf({title:L('report'),subtitle:L(detailed?'detail':'summary'),notice:L('notFinance'),provenance:L('snapshot')+' · '+new Date().toISOString(),brand:{name:latest.profile.name||profile.nombre_publico||L('heading')},cover:detailed,summary:Object.entries(latest.analytics).map(([k,v])=>[localizeSystemText(kpiLabels[k]),String(v??'—')]),bars:charts[1][1].map(([key,v])=>[PROPOSAL_STATUS[key]||L('noData'),v,String(v)]),sections:[],...(detailed?{tableHeaders:['Grupo','Estado','Cantidad'],tableKeys:[2,2,1],rows:charts.flatMap(([label,groups,names])=>groups.map(([key,n])=>[label,names[key]||L('noData'),String(n)]))}:{})});
   if(!valid())return;
   const modal=openDetail({title:L('report'),subtitle:latest.profile.name,width:'940px',body:'<div data-brand-pdf></div>'});disposePdf=mountPrivatePdfViewer(modal.wrap.querySelector('[data-brand-pdf]'),blob,{filename:'KOMBAX-marca-actividad.pdf',valid:()=>valid()});modal.wrap.addEventListener('kx:modal-before-close',()=>{disposePdf?.();disposePdf=null;},{once:true});
  }catch(e){if(valid())toast(humanError(e)||L('blocked'),'error');}finally{button.disabled=false;}
 });
 show(focus);
}


function collaborationPreferencesForm(profile,current={},scope=()=>false){openForm({title:'Colaboraciones con marcas',subtitle:'Esta disponibilidad es independiente de las oportunidades de combate. No comparte tu peso actual ni tu preparación privada.',width:'760px',fields:[
  {name:'discoverable_by_brands',label:'Permitir que marcas verificadas me encuentren para colaboraciones',type:'checkbox',value:current.discoverable_by_brands===true,full:true},
  {name:'inbound_enabled',label:'Permitir recibir propuestas dentro de KOMBAX',type:'checkbox',value:current.inbound_enabled===true,full:true},
  {name:'contact_mode',label:'Vía de contacto',type:'select',value:current.contact_mode||'profile',options:Object.entries(CONTACT_MODE).map(([value,label])=>({value,label}))},
  {name:'categories',label:'Tipos de colaboración',value:Array.isArray(current.categories)?current.categories.join(', '):'',help:'Ej.: embajador, producto, contenido, evento.'},
  {name:'collaboration_note',label:'Qué colaboraciones te interesan',type:'textarea',rows:4,full:true,value:current.collaboration_note||'',maxLength:1200}
],submitText:'Guardar preferencias',onSubmit:async v=>{if(!scope())throw Error('KX_CONTEXT_CHANGED');await repos.brandBusiness.mutate('collaboration.preferences.save',{direct_profile_id:profile.id,...v,categories:csv(v.categories)});if(!scope())return;toast('Preferencias de colaboración actualizadas');setTimeout(()=>{if(scope())openBrandCollaborationCenter(profile);},420);}});}

export async function openBrandCollaborationCenter(profile){const uid=state.session?.id,context=accountContextKey(state.session),scope=()=>Boolean(uid&&!state.session?.support_mode&&uid===state.session?.id&&context===accountContextKey(state.session)&&isManagedWorkspaceActive(profile.id));if(!scope())return;let prefs={},inbox=[],campaigns=[];try{[prefs,inbox,campaigns]=await Promise.all([repos.brandBusiness.preferences(profile.id),repos.brandBusiness.inbox(profile.id),repos.brandBusiness.openCampaigns(profile.id)]);}catch(e){if(scope())toast(humanError(e)||'No se pudieron cargar las colaboraciones.','error');return;}if(!scope())return;const body=`<div class="kx-brand-collaboration-center"><section class="kx-brand-boundary">${icon('shieldCheck',{size:20})}<div><strong>Colaboraciones voluntarias</strong><p>Tu disponibilidad comercial es independiente de Fighter Discovery y nunca publica pesos, preparación, documentación o datos internos.</p></div></section><div class="row-actions"><button class="btn btn-primary" id="brand-collab-preferences">Configurar disponibilidad</button></div><section><div class="kx-brand-section-head"><div><span>PROPUESTAS RECIBIDAS</span><h3>${inbox.length}</h3></div></div>${inbox.length?`<div class="kx-brand-proposal-list">${inbox.map(p=>`<article class="kx-brand-proposal-card"><div><span>${esc(PROPOSAL_STATUS[p.status]||p.status)}</span><strong>${esc(p.brand_name||'Marca KOMBAX')}</strong><small>${esc(p.campaign_title||'Propuesta directa')} · ${esc(p.source==='open_campaign_application'?'Solicitud enviada':L('inviteReceived'))}</small>${p.message?`<p ${contentTranslationAttrs({contentId:p.id,contentType:'communication_message',fieldName:'message',sourceLocale:p.source_locale||p.idioma||'',visibility:'private',auto:false})}>${esc(p.message)}</p>`:''}${p.terms_summary?`<p ${contentTranslationAttrs({contentId:p.id,contentType:'communication_message',fieldName:'terms_summary',sourceLocale:p.source_locale||p.idioma||'',visibility:'private',auto:false})}><b>Condiciones:</b> ${esc(p.terms_summary)}</p>`:''}</div>${['pending','interested','in_review'].includes(p.status)?`<div class="row-actions">${p.source==='brand_invite'?`<button class="btn btn-primary btn-sm" data-brand-inbox-respond="accepted" data-id="${esc(p.id)}">Aceptar</button>`:''}<button class="btn btn-ghost btn-sm" data-brand-inbox-respond="declined" data-id="${esc(p.id)}">Rechazar</button></div>`:''}</article>`).join('')}</div>`:'<div class="empty-card compact"><strong>Sin propuestas</strong><p>Cuando una marca te contacte dentro de KOMBAX aparecerá aquí.</p></div>'}</section><section><div class="kx-brand-section-head"><div><span>CAMPAÑAS ABIERTAS</span><h3>${campaigns.length}</h3></div></div>${prefs.discoverable_by_brands&&prefs.inbound_enabled?(campaigns.length?`<div class="kx-brand-campaign-grid">${campaigns.map(c=>`<article class="kx-brand-campaign-card"><header><div><span>${esc(c.brand_name||'MARCA')}</span><strong ${contentTranslationAttrs({contentId:c.id,contentType:'brand_editorial',fieldName:'campaign_title',sourceLocale:c.source_locale||c.idioma||'',visibility:c.status==='active'&&c.visibility==='open'?'public':'tenant'})}>${esc(c.title)}</strong></div></header><p>${esc(c.description||'')}</p><small>${esc([c.territory,Array.isArray(c.disciplines)?c.disciplines.join(', '):'',c.compensation_summary].filter(Boolean).join(' · '))}</small><button class="btn btn-primary btn-sm" data-brand-campaign-apply="${esc(c.id)}">Mostrar interés</button></article>`).join('')}</div>`:'<div class="empty-card compact"><strong>Sin campañas abiertas</strong><p>No hay campañas compatibles activas en este momento.</p></div>'):'<div class="empty-card compact"><strong>Activa tu disponibilidad</strong><p>Las campañas abiertas solo aparecen cuando autorizas expresamente colaboraciones con marcas.</p></div>'}</section></div>`;const {wrap}=openDetail({title:'Colaboraciones con marcas',subtitle:profile.nombre_publico||'Mi perfil',body,width:'920px'});wrap.querySelector('#brand-collab-preferences')?.addEventListener('click',()=>collaborationPreferencesForm(profile,prefs,scope));wrap.querySelectorAll('[data-brand-inbox-respond]').forEach(b=>b.addEventListener('click',async()=>{try{if(!scope())return;const current=inbox.find(x=>String(x.id)===b.dataset.id);if(!current||!['pending','interested','in_review'].includes(current.status)||(b.dataset.brandInboxRespond==='accepted'&&current.source!=='brand_invite'))return;await repos.brandBusiness.mutate('proposal.respond',{proposal_id:b.dataset.id,status:b.dataset.brandInboxRespond,response_note:''});if(!scope())return;toast(b.dataset.brandInboxRespond==='accepted'?'Propuesta aceptada':'Propuesta rechazada');closeModal();await openBrandCollaborationCenter(profile);}catch(e){toast(humanError(e)||'No se pudo responder.','error');}}));wrap.querySelectorAll('[data-brand-campaign-apply]').forEach(b=>b.addEventListener('click',()=>openForm({title:'Mostrar interés',subtitle:'La Marca recibirá tu solicitud dentro de su CRM de campaña.',width:'640px',fields:[{name:'message',label:'Mensaje',type:'textarea',rows:4,full:true,maxLength:1000}],submitText:'Enviar interés',onSubmit:async v=>{if(!scope())throw Error('KX_CONTEXT_CHANGED');await repos.brandBusiness.mutate('campaign.apply',{campaign_id:b.dataset.brandCampaignApply,direct_profile_id:profile.id,message:v.message||''});if(!scope())return;toast('Interés enviado a la Marca');setTimeout(()=>{if(scope())openBrandCollaborationCenter(profile);},420);}})));
}

export async function openClubBrandCollaborationSettings(clubId){
  let current={};try{current=await repos.brandBusiness.targetPreferences('club',clubId);}catch(e){toast(humanError(e)||'No se pudieron cargar las preferencias comerciales.','error');return;}
  openForm({title:'Colaboraciones y patrocinios',subtitle:'Decide si las Marcas pueden localizar este Club y enviar propuestas. Tener un perfil público o contacto Social no activa esta opción automáticamente.',width:'760px',fields:[
    {name:'discoverable_by_brands',label:'Permitir que Marcas encuentren el Club en búsquedas de colaboración',type:'checkbox',value:current.discoverable_by_brands===true,full:true},
    {name:'inbound_enabled',label:'Aceptar propuestas comerciales dentro de KOMBAX',type:'checkbox',value:current.inbound_enabled===true,full:true},
    {name:'collaboration_categories',label:'Tipos de colaboración',value:Array.isArray(current.collaboration_categories)?current.collaboration_categories.join(', '):'',help:'Ej.: material, patrocinio, eventos, embajadores, descuentos para miembros.'},
    {name:'collaboration_note',label:'Qué busca el Club',type:'textarea',rows:4,full:true,value:current.collaboration_note||'',maxLength:1200}
  ],submitText:'Guardar preferencias',onSubmit:async v=>{await repos.brandBusiness.saveTargetPreferences('club.preferences.save',{club_id:clubId,...v,collaboration_categories:csv(v.collaboration_categories)});toast('Preferencias comerciales del Club actualizadas');}});
}

export async function openEventBrandSponsorshipSettings(event){
  let current={};try{current=await repos.brandBusiness.targetPreferences('event',event.id);}catch(e){toast(humanError(e)||'No se pudieron cargar las preferencias de patrocinio.','error');return;}
  openForm({title:'Patrocinios · KOMBAX Brands',subtitle:'El evento solo aparecerá en el buscador de patrocinio de Marcas si lo autorizas. Publicar el evento no activa esta opción automáticamente.',width:'760px',fields:[
    {name:'sponsorship_open',label:'Mostrar este evento a Marcas que buscan eventos para patrocinar',type:'checkbox',value:current.sponsorship_open===true,full:true},
    {name:'inbound_enabled',label:'Aceptar propuestas de patrocinio dentro de KOMBAX',type:'checkbox',value:current.inbound_enabled===true,full:true},
    {name:'collaboration_categories',label:'Qué colaboraciones interesan',value:Array.isArray(current.collaboration_categories)?current.collaboration_categories.join(', '):'',help:'Ej.: sponsor principal, material, premios, activación de marca, contenido.'},
    {name:'sponsorship_note',label:'Información para posibles patrocinadores',type:'textarea',rows:4,full:true,value:current.sponsorship_note||'',maxLength:1400}
  ],submitText:'Guardar preferencias',onSubmit:async v=>{await repos.brandBusiness.saveTargetPreferences('event.preferences.save',{event_id:event.id,...v,collaboration_categories:csv(v.collaboration_categories)});toast('Preferencias de patrocinio actualizadas');}});
}
