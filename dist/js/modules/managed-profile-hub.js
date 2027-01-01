import {openRoundTimer} from '../ui/round-timer.js';
import {timerCopy as TimerCopy} from '../i18n/round-timer-copy.js';
import {releaseReady} from '../core/release-readiness.js';
import {federation20211Copy as fed20211} from '../i18n/federation-20211-copy.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {activationChecklistHtml} from '../ui/activation-checklist.js';
import {managedHomeCopy} from '../i18n/managed-home-copy.js';
import {brandWorkspaceCopy} from '../i18n/brand-workspace-copy.js';
import {activationChecklistCopy} from '../i18n/activation-checklist-copy.js';
import { brandHero } from '../ui/brand-hero.js';
import { backend, client } from '../core/backend.js';
import {validNutritionId} from '../core/nutrition-model-20236.js';
import { entityDocumentsCard, attachEntityDocuments } from './entity-documents.js';
import { state } from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import { renderProfileConversations } from './profile-conversations.js';
import { t } from '../i18n/index.js';
import { clearPersonalWorkspaceNavigation, setPersonalWorkspaceNavigation, bindWorkspaceNavigation, isManagedWorkspaceActive } from '../ui/personal-navigation.js';
import { setActiveIdentity } from '../core/identity-context.js';
import { repos } from '../core/repositories.js';
import { esc } from '../core/utils.js';
import { setAppHtml, setError, openDetail, closeModal } from '../ui/components.js';
import { icon, featureIcon } from '../ui/icons.js';
import { managedNavigationHtml } from '../ui/managed-profile-navigation.js';
import {personalProfileCopy as PC} from '../i18n/personal-profile-copy-20251.js';
import { managedHomeHtml } from '../ui/managed-profile-navigation.js';
import {federationHomeHtml,federationRoutePermitted} from '../ui/federation-home.js';
import {federationHomeCopy as fcHome} from '../i18n/federation-home-copy.js';
import { brandHomeHtml } from '../ui/brand-home.js';
import { openSupportPrivacyCenter } from './support-privacy.js';
import { renderProfessionalFinance } from './professional-finance.js';
import { renderFederationAdmin, renderSelfLicenses, renderProfessionalLicenses } from './federation-licenses.js';
import { renderCompetitionPreparation } from './competition-preparation.js';
import {openNutritionDiary} from './nutrition-20236.js';
import {nutritionCopy as NC} from '../i18n/nutrition-copy-20236.js';
import { openMigrationPreparation, openMigrationGuide, renderKombaxAssistHome } from './customer-operations.js';
import { openFighterOpportunityCenter } from './fighter-discovery.js';
import { openBrandBusinessHub, openBrandCollaborationCenter } from './brand-business.js';
import { renderBrandFinance } from './brand-finance.js';
import { openFinanceContext } from './finance-context.js';
import { openDiscoveryAvailabilityEditor } from './kombax-discovery.js';
import { renderPlanServices } from './plan-services.js';
import { openPaymentCenter } from './payments-center.js';
import { renderResourceCenter } from './resource-center.js';
import { renderKombaxHome } from './kombax-home.js';
import { renderMediaContentCenter } from './media-content-center.js';
import { openKombaxPublicProfile } from './public-profile.js';
import { openProfileTeam } from './profile-team.js';
import { openProfileOperations } from './profile-operations.js';
import { workspacePresentation, editWorkspacePresentation, openProfileAdministration, loadWorkspaceSummary, workspaceSummaryHtml } from './profile-administration.js';

const HUB_META={
  federacion:{title:'Mi Federación',eyebrow:'ENTORNO INSTITUCIONAL',icon:'federation',description:'Calendario, Events, comunicación y relaciones públicas federativas sin acceso automático a la zona privada de los clubes.'},
  marca:{title:'Mi Marca',eyebrow:'BUSINESS HUB',icon:'brand',description:'Identidad corporativa, catálogo, campañas, colaboraciones, patrocinios, Events y equipo comercial dentro del ecosistema KOMBAX.'},
  profesional:{title:'Mi actividad',eyebrow:'ENTORNO PROFESIONAL',icon:'professional',description:'Servicios, agenda y herramientas profesionales habilitadas por especialidad y capacidades.'},
  competidor:{title:'Mi Competidor',eyebrow:'IDENTIDAD DEPORTIVA',icon:'fighter',description:'Trayectoria, Events, Fight Cards y Social. Competidor sigue separado del Perfil Profesional.'},
  media:{title:'Mi contenido',eyebrow:'MEDIA / CREADOR',icon:'sparkles',description:'Publicaciones, álbum y presencia de creador dentro de KOMBAX Social y Showcase.'},
  espectador:{title:'Mi perfil',eyebrow:'EXPERIENCIA ESPECTADOR',icon:'spectator',description:'Perfil público básico, foto y banner, además de guardados, intereses y avisos. Espectador no dispone de álbum ni publica en el feed Social.'}
};
import { openSportEditor } from './sport-directory.js';
const MODULE_LABELS={training_timer:TimerCopy('freeTraining'),nutrition:NC('title'),migration_preparation:t('navigation.routes.migrations'),activation_checklist:activationChecklistCopy()[0],identity_admin:managedHomeCopy('manageIdentity'),brand_orders:brandWorkspaceCopy('orders'),brand_catalog:brandWorkspaceCopy('catalogTitle'),profile_archive:'Archivo documental',sport_card:'Ficha deportiva',conversations:'Conversaciones',organization_finance:'Finanzas de mi organización',operational_planning:'Centro de actividad',organizer_events:'Mis eventos · producción y ticketing',content_center:'Mi contenido',seller_center:'Mi Showcase · vendedor',professional_operations:'Operaciones profesionales',professional_finance:'Finanzas Profesionales',representation_requests:'Representación',overview:'Resumen',public_profile:t('profile.contextual.publicProfile'),federation_admin:'Administración federativa',federates:'Mis federados',licenses:'Licencias',federation_team:'Equipo de Federación',my_licenses:'Mis licencias',account_licenses:'Mis licencias personales',authorized_licenses:'Licencias autorizadas',affiliated_clubs:'Clubes afiliados / relacionados',calendar:'Calendario',events:'KOMBAX Events',documents:'Documentos públicos',communications:'Comunicaciones',social:'KOMBAX Social',managers:'Gestores',showcase:'KOMBAX Showcase',contacts:'Contactos',services:'Servicios',schedule:'Agenda',sport_profile:'Perfil deportivo',fight_cards:'Fight Cards',saved:'Guardados',event_interests:'Intereses en Events',notifications:'Notificaciones',privacy_support:t('profile.contextual.privacySupport'),preparation:'Mis competiciones',fight_opportunities:'Oportunidades de combate',brand_business:'Business Hub',brand_discovery:'Buscar colaboradores',brand_campaigns:'Campañas',brand_collaborations:'Colaboraciones',brand_sponsorships:'Patrocinios',brand_analytics:'Estadísticas',brand_team:'Equipo de Marca',brand_opportunities:'Colaboraciones con marcas',assist_management:'KOMBAX Assist',migration_guide:'Guía de migración',plans_services:'Plan y servicios',discovery_availability:'Disponibilidad y Discovery',payments:'Cobros y Stripe'};
const ACTIONABLE=new Set(['training_timer','nutrition','migration_preparation','activation_checklist','identity_admin','brand_orders','brand_catalog','profile_archive','sport_card','conversations','organization_finance','operational_planning','organizer_events','public_profile','content_center','seller_center','brand_business','brand_discovery','brand_campaigns','brand_collaborations','brand_sponsorships','brand_analytics','brand_team','brand_opportunities','fight_opportunities','preparation','social','showcase','events','privacy_support','professional_operations','professional_finance','representation_requests','federation_admin','federates','licenses','federation_team','affiliated_clubs','my_licenses','account_licenses','authorized_licenses','migration_guide','assist_management','plans_services','discovery_availability','payments','profile_team']);

function capabilitySet(rows=[]){return new Set(rows.map(x=>x.clave||x.capacidad_clave).filter(Boolean));}
const NUTRITION_OWN_CAP='nutrition.competitor.own.eligible';
function nutritionSessionReady(profile){return profile?.tipo==='competidor'&&validNutritionId(profile.id)&&Boolean(state.session?.id&&!state.session.support_mode&&client.session?.user?.id===state.session.id)&&releaseReady('nutrition20236');}
async function confirmOwnNutrition(profile,current){
  const valid=()=>Boolean(current()&&nutritionSessionReady(profile));
  if(!valid())return false;
  try{return await client.rpc('app_kx_nutrition_competitor_eligible_20253',{p_profile_id:profile.id},valid)===true&&valid();}catch{return false;}
}
function moduleAllowed(module,caps,profile){
  if(module==='nutrition')return nutritionSessionReady(profile)&&caps.has(NUTRITION_OWN_CAP);
  if(module==='training_timer')return profile?.tipo==='competidor'&&!state.session?.support_mode;
  if(module==='profile_archive')return caps.has('profile.archive.owner_manage')&&!state.session?.support_mode;
  if(module==='seller_center')return ['marca','federacion','media','competidor','profesional'].includes(profile?.tipo);
  if(module==='social')return !['suspendido','cerrado'].includes(profile.estado); // Reading Social is free; publishing remains server-authorized.
  if(module==='showcase')return !['suspendido','cerrado'].includes(profile.estado); // public catalog only; seller rights are separate.
  if(module==='events'||module==='discover')return !['suspendido','cerrado'].includes(profile.estado);
  if(module==='professional_finance')return caps.has('professional.finance.manage')||caps.has('professional.finance.reports');
  if(module==='authorized_licenses')return caps.has('professional.licenses.read_authorized');
  return true;
}
function openBlockedModulePreview(module,profile,{openPlans}={}){
  const details={
    profile_archive:{title:'Archivo documental',body:'Disponible exclusivamente para el titular de una Marca o Federación activa y verificada. La afiliación, el acceso público y los permisos delegados no habilitan esta función.'},
    social:{title:'KOMBAX Social',body:'Comparte contenido desde una identidad activa y conecta con tu comunidad. Publicar requiere el vínculo o la verificación correspondiente; explorar perfiles públicos sigue disponible.'},
    showcase:{title:'KOMBAX Showcase',body:'Presenta productos o servicios en un escaparate público. La venta, el carrito y los cobros requieren Commerce y la verificación del vendedor. Una ampliación de catálogo no activa Commerce.'},
    seller_center:{title:'Mi Showcase · vendedor',body:'Prepara los datos de vendedor de esta identidad. Enviar la solicitud requiere la verificación base; vender y cobrar requiere además autorización de vendedor y Commerce activo.'},
    events:{title:'KOMBAX Events',body:'Descubre experiencias y prepara eventos desde tu identidad. Publicar un evento, destacarlo y vender entradas son capacidades independientes; Ticketing incluye entradas y control QR.'},
    authorized_licenses:{title:'Licencias autorizadas',body:'Consulta licencias profesionales únicamente cuando una federación o entidad competente te haya concedido autorización. Tu perfil no obtiene acceso a datos privados de un club por sí solo.'}
  }[module]||{title:MODULE_LABELS[module]||module,body:'Esta función requiere una capacidad activa para la identidad seleccionada.'};
  const modal=openDetail({title:details.title,subtitle:'Vista previa de la función',width:'720px',body:`<div class="kx-module-preview"><p>${esc(details.body)}</p><p><strong>Para usarla:</strong> consulta las capacidades de tu identidad, los límites aplicables y su estado de verificación. Encontrarás pasos y ejemplos en Recursos · Guías.</p><p>Si hay una prueba disponible, aparecerá en Plan y servicios cuando esté habilitada para esta organización.</p></div>`,actions:openPlans?'<button class="btn btn-primary" data-kx-preview-plans>Ver Plan y servicios</button><button class="btn btn-ghost" data-kx-preview-close>Cerrar</button>':'<button class="btn btn-ghost" data-kx-preview-close>Cerrar</button>'});
  modal.wrap.querySelector('[data-kx-preview-close]')?.addEventListener('click',closeModal);
  modal.wrap.querySelector('[data-kx-preview-plans]')?.addEventListener('click',()=>{closeModal();openPlans();});
}
function specialtyCopy(workspace){
  const p=workspace.professional_specialty||{};if(!p.principal)return '';
  const secondary=Array.isArray(p.secundarias)&&p.secundarias.length?` · ${p.secundarias.join(' · ')}`:'';
  return `<div class="kx-managed-specialty"><span>Especialidad profesional</span><strong>${esc(p.principal)}</strong><small>${esc(secondary.replace(/^ · /,''))}</small></div>`;
}
function requiredIdentityModules(type,caps){
  const chats=['competidor','profesional','marca','federacion'].includes(type)?['conversations']:[];
  if(type==='federacion')return [...chats,'profile_archive','showcase','seller_center','organization_finance','operational_planning','social','events','plans_services','assist_management','federation_admin','federates','licenses','affiliated_clubs','federation_team','migration_guide'];
  if(type==='marca')return [...chats,'profile_archive','seller_center','organization_finance','operational_planning','social','showcase','events','plans_services','assist_management','migration_guide','brand_business','brand_discovery','brand_campaigns','brand_collaborations','brand_sponsorships','brand_analytics','brand_team'];
  if(type==='profesional')return [...chats,'showcase','seller_center',...(caps.has('events.public.organize')?['operational_planning','organizer_events']:[]),'social','events','discovery_availability','my_licenses','brand_opportunities','authorized_licenses',...(caps.has('events.public.organize')?['payments']:[])];
  if(type==='competidor')return [...chats,...(releaseReady('nutrition20236')?['nutrition']:[]),'sport_card','social','events','discovery_availability','my_licenses','preparation','fight_opportunities','brand_opportunities','seller_center'];
  if(type==='media')return ['seller_center','content_center','social','showcase','events'];
  return [];
}
function mergeModules(source=[],required=[]){return [...new Set([...(source||[]),...(required||[])])];}
function accountLicenseTool(type){return ['federacion','marca','media','espectador'].includes(type);}


let managedRenderGeneration=0;
export async function renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover,navigationGuard=()=>true}={}){
  const renderGeneration=++managedRenderGeneration,viewerId=state.session?.id,viewerContext=accountContextKey(state.session);
  const currentRender=()=>navigationGuard()&&renderGeneration===managedRenderGeneration&&viewerId===state.session?.id&&viewerContext===accountContextKey(state.session)&&document.querySelector('[data-kx-managed-loading="'+renderGeneration+'"]');
  clearPersonalWorkspaceNavigation();
  setAppHtml(`<main class="kx-managed-hub" data-kx-managed-loading="${renderGeneration}"><div class="loading-card">Abriendo entorno del perfil…</div></main>`);
  try{
    const workspace=await repos.kombaxProfiles.workspace(profileId);if(!currentRender())return;const profile=workspace?.profile||{};if(!profile.id||String(profile.id)!==String(profileId)||['suspendido','cerrado','archivado','suspended','closed','archived'].includes(String(profile.estado||'').toLowerCase())||['suspendido','cerrado','archivado','suspended','closed','archived'].includes(String(profile.workflow_estado||'').toLowerCase()))throw new Error(t('profile.contextual.unavailable'));const meta=HUB_META[profile.tipo]||HUB_META.competidor;
    const caps=capabilitySet(workspace?.capabilities);caps.delete('profile.archive.owner_manage');caps.delete(NUTRITION_OWN_CAP);
    if(['marca','federacion'].includes(profile.tipo)&&profile.id===profileId&&!state.session?.support_mode&&await backend.globalReadRpc('app_kx_profile_docs_allowed',{p_profile_id:profile.id}).catch(()=>false)===true)caps.add('profile.archive.owner_manage');
    const connectType=profile.tipo==='federacion'?'federation':profile.tipo==='profesional'&&caps.has('events.public.organize')?'event_organizer':null;

    const [presentation,summary,ownNutrition]=await Promise.all([workspacePresentation(profile).catch(()=>({unavailable:true})),loadWorkspaceSummary(profile,workspace),confirmOwnNutrition(profile,currentRender)]);
    if(!currentRender())return;
    if(ownNutrition)caps.add(NUTRITION_OWN_CAP);
    const modules=mergeModules(mergeModules(workspace?.modules,requiredIdentityModules(profile.tipo,caps)),['social','events','showcase','discover']).filter(m=>m!=='nutrition'||moduleAllowed(m,caps,profile));const boundaries=workspace?.boundaries||{};
    if(!profile.id||String(profile.id)!==String(profileId))throw new Error(t('profile.contextual.unavailable'));
    // Never leave an earlier identity selected when this workspace has no social profile.
    setActiveIdentity(profile.social_profile_id||null);
    const refreshWorkspace=()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover});
    const canOpen=mod=>{
        if(mod==='professional_operations'||mod==='representation_requests')return Boolean(onProfessionalOps);
        if(mod==='social')return Boolean(onSocial);
        if(['showcase','brand_orders','brand_catalog'].includes(mod))return Boolean(onShowcase);
        if(mod==='events')return Boolean(onEvents);
        if(mod==='discover')return Boolean(onDiscover);
        if(mod==='public_profile')return Boolean(profile.social_profile_id);
        return true;
      };
    const federationAllowed=mod=>moduleAllowed(mod,caps,profile)&&(profile.tipo!=='federacion'||(federationRoutePermitted(mod,summary)&&!(mod==='organization_finance'&&state.session?.support_mode)));
    const homeModules=mergeModules(modules,profile.tipo==='profesional'?['professional_operations',...(caps.has('professional.finance.manage')||caps.has('professional.finance.reports')?['professional_finance']:[])]:profile.tipo==='competidor'?['representation_requests',...(!state.session?.support_mode?['training_timer']:[])]:[]);
    const checklist=activationChecklistHtml(profile,caps,modules);
    const sidebarModules=mergeModules(homeModules,[
      ...(profile.tipo==='marca'?['brand_orders','brand_catalog']:[]),
      ...(connectType?['payments']:[]),
      ...(['federacion','marca'].includes(profile.tipo)?['migration_preparation']:[]),
      ...(accountLicenseTool(profile.tipo)?['account_licenses']:[]),
      ...(checklist?['activation_checklist']:[]),
      ...(presentation.can_archive||presentation.can_delete?['identity_admin']:[])
    ]);
    const competitorQuick=profile.tipo==='competidor'?managedHomeHtml({profile,meta,labels:MODULE_LABELS,modules:homeModules,allowed:m=>moduleAllowed(m,caps,profile),actionable:ACTIONABLE,canOpen}):'';
    setAppHtml(`<main class="kx-managed-hub" data-profile-type="${esc(profile.tipo||'')}">
      <header class="kx-managed-top"><button class="gateway-icon-button" id="kx-managed-back" type="button" aria-label="Volver">${icon('chevronLeft',{size:22})}</button><div class="kx-managed-title"><span>${esc(meta.eyebrow)}</span><strong>${esc(meta.title)}</strong></div><button class="btn btn-ghost btn-sm" id="kx-managed-home" type="button">${icon('home',{size:16})} Inicio</button><div class="kx-managed-status">${esc(String(profile.verificacion_estado||'').toLowerCase()==='verificado'?t('common.states.verified'):['no_iniciada','not_started',''].includes(String(profile.verificacion_estado||'').toLowerCase())?t('common.states.unverified'):profile.verificacion_estado)}</div></header>
      <section class="kx-workspace-cover ${presentation.defaultBanner?'is-kombax-default':''}">${presentation.banner?`<img src="${esc(presentation.banner)}" alt="" class="kx-workspace-banner">`:""}<div class="kx-workspace-cover-actions"><span>ESPACIO ADMINISTRATIVO · ${esc(meta.title)}</span>${presentation.can_edit?`<button class="btn btn-ghost btn-sm" id="kx-workspace-customize">Personalizar mi espacio</button>`:""}</div></section>${competitorQuick}<section class="kx-managed-hero"><div class="kx-managed-icon">${presentation.avatar?`<img class="kx-workspace-avatar" src="${esc(presentation.avatar)}" alt="Foto o logo del espacio">`:featureIcon(meta.icon,{size:62})}</div><div><span>${esc(profile.tipo||'PERFIL')}</span><h1>${esc(profile.nombre_publico||meta.title)}</h1><p>${esc(meta.description)}</p><div class="kx-managed-tags">${(profile.disciplinas||[]).slice(0,5).map(x=>`<b>${esc(x)}</b>`).join('')}${caps.size&&!['federacion','competidor'].includes(profile.tipo)?`<b>${caps.size} capacidades</b>`:''}</div></div></section>
      ${profile.tipo==='profesional'?specialtyCopy(workspace):''}
      ${profile.tipo==='federacion'?federationHomeHtml({profile,meta,labels:MODULE_LABELS,modules:homeModules,allowed:federationAllowed,actionable:ACTIONABLE,canOpen,summary}):profile.tipo==='marca'?brandHomeHtml({profile,meta,labels:MODULE_LABELS,modules:mergeModules(modules,['brand_orders','brand_catalog']),allowed:m=>moduleAllowed(m,caps,profile),actionable:new Set([...ACTIONABLE,'brand_orders','brand_catalog']),canOpen,summaryHtml:workspaceSummaryHtml(summary,profile,{compact:true})}):profile.tipo==='competidor'?`<details class="kx-competitor-summary"><summary>${esc(PC(10))}</summary>${workspaceSummaryHtml(summary,profile,{compact:true})}</details>`:managedHomeHtml({profile,meta,labels:MODULE_LABELS,modules:homeModules,allowed:m=>moduleAllowed(m,caps,profile),actionable:ACTIONABLE,canOpen})+workspaceSummaryHtml(summary,profile,{compact:true})}
      ${caps.has('profile.archive.owner_manage')?'<section id="kx-profile-archive" hidden></section>':''}
    </main>`);
    const mobileIdentityTitle=document.querySelector('.kx-personal-mobile > span');
    if(mobileIdentityTitle){mobileIdentityTitle.textContent=[profile.nombre_publico,meta.title].filter(Boolean).join(' · ');mobileIdentityTitle.title=mobileIdentityTitle.textContent;}
    const identityBrand=document.querySelector('.kx-personal-brand');
    if(identityBrand){
      identityBrand.classList.add('kx-profile-brand');
      identityBrand.querySelector('strong').textContent=profile.nombre_publico||meta.title;
      identityBrand.querySelector('small').textContent=meta.title;
      identityBrand.querySelector('.kx-personal-brand-symbol').innerHTML=presentation.avatar?`<img class="kx-workspace-avatar" src="${esc(presentation.avatar)}" alt="">`:featureIcon(meta.icon,{size:26});
    }
    document.getElementById('kx-managed-back')?.addEventListener('click',onBack);
    document.getElementById('kx-workspace-customize')?.addEventListener('click',()=>editWorkspacePresentation(profile,{onRefresh:refreshWorkspace}));
    const openHome=()=>renderKombaxHome({standalone:true,contextName:profile.nombre_publico||meta.title,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),onNavigate:target=>{
      if(target==='workspace')return renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover});
      if(target==='social')return onSocial?.();
      if(target==='showcase')return onShowcase?.('explore',profile.id);
      if(target==='kombax-events')return onEvents?.();
      if(target==='discover')return onDiscover?.();
      if(['guides','consulting','training'].includes(target))return renderResourceCenter({standalone:true,onBack:openHome});
    }});
    document.getElementById('kx-managed-home')?.addEventListener('click',openHome);

    const openPrivacy=()=>openSupportPrivacyCenter({subjectType:'direct_profile',subjectId:profile.id,title:`Privacidad y soporte · ${profile.nombre_publico||meta.title}`,canAuthorize:true});
    const nav=document.querySelector('.kx-personal-sidebar nav');
    if(nav){
      nav.querySelector('.kx-profile-context-nav')?.remove();
      const group=document.createElement('div');group.className='kx-profile-context-host';
      const canManageTeam=['marca','federacion','profesional','competidor','media'].includes(profile.tipo);
      group.innerHTML=managedNavigationHtml({
        profile,modules:sidebarModules,allowed:federationAllowed,actionable:ACTIONABLE,canManageTeam,canOpen,
        labels:MODULE_LABELS,meta,resourceLabel:t('prepilot.resources'),resourceSubtitle:t('prepilot.rcResourcesSub')
      });

      nav.prepend(group);
      nav.querySelectorAll('[data-kx-personal-nav]').forEach(b=>{if(b.dataset.kxPersonalNav!=='logout')b.remove();});
    }
    const openIdentityProfile=()=>{
      const canSport=Boolean(state.session?.id&&!state.session?.support_mode&&profile.tipo!=='espectador');
      const actions=[['public', t('profile.contextual.publicProfile'), 'user', Boolean(profile.social_profile_id)&&moduleAllowed('public_profile',caps,profile)],['edit',t('profile.contextual.editPhoto'),'user',presentation.can_edit===true],['digital',t('profile.contextual.digitalCard'),'idCard',profile.tipo==='competidor'&&modules.includes('sport_card')&&moduleAllowed('sport_card',caps,profile)],['physical',t('profile.sportId.manage'),'idCard',canSport],['privacy',t('profile.contextual.privacySupport'),'shield',true]];
      const modal=openDetail({title:t('navigation.routes.profile'),subtitle:profile.nombre_publico||meta.title,width:'980px',body:`<section class="kx-identity-profile-panel">${brandHero({area:'profile',headline:t('navigation.routes.profile'),body:profile.nombre_publico||meta.title})}<header class="kx-identity-profile-summary">${presentation.avatar?`<img class="kx-identity-profile-avatar" src="${esc(presentation.avatar)}" alt="">`:featureIcon(meta.icon,{size:48})}<div><span>${esc(meta.title)}</span><h2>${esc(profile.nombre_publico||meta.title)}</h2><p>${esc(meta.description)}</p>${profile.tipo==='federacion'?'<p>La afiliación o relación con un club no concede acceso a alumnos, finanzas, asistencia, documentos privados, comunidad interna ni datos de menores.</p>':''}</div></header><div class="kx-managed-grid">${actions.filter(a=>a[3]).map(([id,label,glyph])=>`<button type="button" class="kx-managed-module actionable" data-kx-identity-action="${esc(id)}">${icon(glyph,{size:20})}<span>${esc(label)}</span>${icon('chevronRight',{size:18})}</button>`).join('')}</div></section>`});
      modal.wrap.querySelectorAll('[data-kx-identity-action]').forEach(button=>button.addEventListener('click',()=>{
        const action=button.dataset.kxIdentityAction;closeModal();
        if(action==='public'&&profile.social_profile_id&&moduleAllowed('public_profile',caps,profile))return openKombaxPublicProfile(profile.social_profile_id);
        if(action==='edit'&&presentation.can_edit===true)return editWorkspacePresentation(profile,{onRefresh:refreshWorkspace});
        if(action==='digital'&&profile.tipo==='competidor')return openSportEditor(profile);
        if(action==='physical'&&canSport)return import('../ui/sport-id.js').then(m=>import('../core/sport-id-model.js').then(({sportIdContextOptions})=>m.openSportId(sportIdContextOptions(profile)))).catch(setError);
        if(action==='privacy')return openPrivacy();
      }));
    };
    const openModule=mod=>{
      document.querySelector('.kx-personal-shell')?.classList.remove('menu-open');document.querySelector('#kx-personal-menu')?.setAttribute('aria-expanded','false');
      if(!isManagedWorkspaceActive(profile.id))return;
      if(mod==='training_timer'){const current=()=>renderGeneration===managedRenderGeneration&&isManagedWorkspaceActive(profile.id)&&profile.tipo==='competidor'&&!state.session?.support_mode;if(current())openRoundTimer({kind:'freeTraining',scopeId:'free-training',isCurrent:current});return;}
      if(mod==='identity_profile')return openIdentityProfile();
      if(mod==='identity_admin'&&(presentation.can_archive||presentation.can_delete))return openProfileAdministration(profile,{onRefresh:refreshWorkspace});
      if(mod==='activation_checklist'&&checklist){const panel=openDetail({title:activationChecklistCopy()[0],body:checklist});panel.wrap.querySelectorAll('[data-module]').forEach(button=>button.addEventListener('click',()=>{closeModal();openModule(button.dataset.module);}));return;}

      if(profile.tipo==='federacion'&&!federationAllowed(mod)){
        if(['federation_admin','federates','licenses','affiliated_clubs','federation_team','organization_finance'].includes(mod)){
          const verified=String(profile.verificacion_estado||'').toLowerCase()==='verificado',reason=!verified?'verification':!summary.federationContextAvailable?'unavailable':'permission';
          const modal=openDetail({title:MODULE_LABELS[mod]||meta.title,subtitle:profile.nombre_publico||meta.title,width:'720px',body:`<div class="kx-module-preview" data-fed-blocked-module="${esc(mod)}"><strong>${esc(fed20211(reason))}</strong><p>${esc(fed20211(reason+'Body'))}</p></div>`,actions:`<button class="btn btn-primary" type="button" data-fed-resolve>${esc(fed20211(reason==='unavailable'?'retry':'manage'))}</button><button class="btn btn-ghost" type="button" data-fed-blocked-close>${esc(t('common.actions.close'))}</button>`});
          modal.wrap.querySelector('[data-fed-blocked-close]')?.addEventListener('click',()=>modal.close());
          modal.wrap.querySelector('[data-fed-resolve]')?.addEventListener('click',()=>{if(!isManagedWorkspaceActive(profile.id))return;modal.close();if(reason==='unavailable')return refreshWorkspace();return import('./gateway.js').then(m=>isManagedWorkspaceActive(profile.id)&&m.renderDirectProfileHub({section:'organizations',onBack:refreshWorkspace})).catch(setError);});
          return;
        }
        return openBlockedModulePreview(mod,profile);
      }
      if(profile.tipo==='federacion'&&mod==='profile_archive'&&moduleAllowed(mod,caps,profile)){
        const active=()=>renderGeneration===managedRenderGeneration&&isManagedWorkspaceActive(profile.id)&&!state.session?.support_mode;
        if(!active())return;
        return backend.globalReadRpc('app_kx_profile_docs_allowed',{p_profile_id:profile.id}).catch(()=>false).then(ok=>{
          if(!active())return;if(ok!==true)return openBlockedModulePreview(mod,profile);
          setAppHtml(`<main class="kx-federation-admin kx-fed-archive-view"><header class="kx-fed-top"><button class="gateway-icon-button" data-fed-archive-back type="button" aria-label="${esc(fcHome('back'))}">${icon('chevronLeft',{size:22})}</button><div><span>${esc(meta.title)}</span><strong>${esc(fcHome('documents'))}</strong><small>${esc(profile.nombre_publico||meta.title)}</small></div></header>${entityDocumentsCard({profileId:profile.id})}</main>`);
          document.querySelector('[data-fed-archive-back]')?.addEventListener('click',()=>{if(active())refreshWorkspace();});
          attachEntityDocuments({profileId:profile.id,isActive:active});
        }).catch(setError);
      }
      if(profile.tipo==='marca'&&['brand_orders','brand_catalog'].includes(mod)){if(!isManagedWorkspaceActive(profile.id)||state.session?.support_mode||!moduleAllowed('showcase',caps,profile)||!onShowcase)return openBlockedModulePreview('showcase',profile);return onShowcase('manage',profile.id,{section:mod==='brand_orders'?'orders':'products',strictProfileScope:true});}
      if(mod==='profile_archive'&&moduleAllowed(mod,caps,profile)){
        const active=()=>renderGeneration===managedRenderGeneration&&isManagedWorkspaceActive(profile.id)&&!state.session?.support_mode;
        if(!active())return;
        const panel=document.getElementById('kx-profile-archive');if(!panel)return;
        if(panel.hidden){panel.innerHTML=entityDocumentsCard({profileId:profile.id});panel.hidden=false;attachEntityDocuments({profileId:profile.id,isActive:active});}
        panel.scrollIntoView({block:'start'});return;
      }
      if(mod==='discover'&&onDiscover)return onDiscover();
      if(!['overview','explore','resources','privacy_support','profile_team'].includes(mod)&&!moduleAllowed(mod,caps,profile))return openBlockedModulePreview(mod,profile);
      if(mod==='sport_card'&&profile.tipo==='competidor')return openSportEditor(profile);if(mod==='profile_team'&&['marca','federacion','profesional','competidor','media'].includes(profile.tipo))return openProfileTeam(profile);if(mod==='conversations')return renderProfileConversations(profile.id,{onBack:refreshWorkspace});if(mod==='overview')return refreshWorkspace();if(mod==='explore')return openHome();if(mod==='resources')return renderResourceCenter({standalone:true,onBack:refreshWorkspace});if(mod==='organization_finance'&&['marca','federacion'].includes(profile.tipo))return renderBrandFinance(profile,{onBack:refreshWorkspace,onSeller:()=>profile.tipo==='federacion'?openFinanceContext({subjectType:'federation',subjectId:profile.id,title:'Cobros de Federación'}):onShowcase?.('manage',profile.id,{section:'finance',strictProfileScope:true})});if(mod==='organization_finance'||mod==='operational_planning')return openProfileOperations(profile,{kind:mod==='organization_finance'?'finance':'tasks'});if(mod==='organizer_events')return import('./kombax-events.js').then(m=>m.renderMyEventsCenter()).catch(setError);if(mod==='public_profile'){if(profile.social_profile_id)return openKombaxPublicProfile(profile.social_profile_id);return openBlockedModulePreview(mod,profile);}if(mod==='content_center'&&profile.tipo==='media')return renderMediaContentCenter(profile,{onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),onSocial,onShowcase});if(mod==='seller_center')return import('./showcase.js').then(m=>m.openProfileSellerCenter(profile.id)).catch(setError);if(!moduleAllowed(mod,caps,profile))return openBlockedModulePreview(mod,profile,{openPlans:['marca','federacion'].includes(profile.tipo)?()=>renderPlanServices({audience:profile.tipo==='marca'?'brand':'federation',subjectType:'direct_profile',subjectId:profile.id,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})}):null});if(mod==='payments'&&connectType){const captured=captureCommerceContext({anchor:document.querySelector('.kx-managed-hub')});const valid=()=>captured()&&renderGeneration===managedRenderGeneration&&isManagedWorkspaceActive(profile.id);return openPaymentCenter({subjectType:connectType,subjectId:profile.id,title:'Cobros y Stripe',valid,assistContext:{profileId:profile.id,profileType:profile.tipo,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),onSocial,onShowcase}}).catch(error=>{if(valid())setError(error);});}if(mod==='plans_services'&&['federacion','marca'].includes(profile.tipo))return renderPlanServices({audience:profile.tipo==='marca'?'brand':'federation',subjectType:'direct_profile',subjectId:profile.id,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='assist_management'&&['federacion','marca'].includes(profile.tipo))return renderKombaxAssistHome({profileId:profile.id,profileType:profile.tipo,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),onSocial,onShowcase});if(mod==='social'&&onSocial)return onSocial();if(mod==='showcase'&&onShowcase)return onShowcase('explore',profile.id);if(mod==='events'&&onEvents)return onEvents();if((mod==='professional_operations'||mod==='representation_requests')&&onProfessionalOps)return onProfessionalOps(profile.id,profile.tipo);if(mod==='professional_finance')return renderProfessionalFinance(profile.id,{onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(['federation_admin','federates','licenses','federation_team','affiliated_clubs'].includes(mod)&&profile.tipo==='federacion')return renderFederationAdmin(profile.id,{focus:mod,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='my_licenses'&&['competidor','profesional'].includes(profile.tipo))return renderSelfLicenses(profile.id,{contextLabel:profile.tipo==='competidor'?'MI COMPETIDOR':'MI ACTIVIDAD',onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='account_licenses')return renderSelfLicenses(null,{contextLabel:'MI CUENTA',subjectLabel:'Mis licencias personales',onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='authorized_licenses'&&profile.tipo==='profesional')return renderProfessionalLicenses(profile.id,{onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='nutrition'&&profile.tipo==='competidor')return openNutritionDiary({kind:'competitor',id:profile.id,isCurrent:()=>renderGeneration===managedRenderGeneration&&isManagedWorkspaceActive(profile.id)});if(mod==='preparation'&&profile.tipo==='competidor')return renderCompetitionPreparation({competitorProfileId:profile.id,title:'Mis competiciones',onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='discovery_availability'&&['competidor','profesional'].includes(profile.tipo))return openDiscoveryAvailabilityEditor(profile,{onDone:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='fight_opportunities'&&profile.tipo==='competidor')return openFighterOpportunityCenter(profile,{onDone:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(['brand_business','brand_discovery','brand_campaigns','brand_collaborations','brand_sponsorships','brand_analytics','brand_team'].includes(mod)&&profile.tipo==='marca')return openBrandBusinessHub(profile,{focus:mod,onBack:refreshWorkspace,onNavigate:async route=>{await refreshWorkspace();if(!isManagedWorkspaceActive(profile.id))return;const target=document.querySelector('.kx-managed-hub [data-module="'+CSS.escape(route)+'"]')||document.querySelector('.kx-personal-sidebar [data-module="'+CSS.escape(route)+'"]');target?.click();}});if(mod==='brand_opportunities'&&['competidor','profesional'].includes(profile.tipo))return openBrandCollaborationCenter(profile);if(mod==='migration_guide'&&['federacion','marca'].includes(profile.tipo))return openMigrationGuide({profileId:profile.id,profileType:profile.tipo});if(mod==='migration_preparation'&&['federacion','marca'].includes(profile.tipo))return openMigrationPreparation({profileId:profile.id,profileType:profile.tipo,onBack:refreshWorkspace,onSocial,onShowcase});if(mod==='privacy_support')return openPrivacy();
      return openBlockedModulePreview(mod,profile);
    };
    document.querySelectorAll('.kx-managed-hub [data-module]').forEach(button=>button.addEventListener('click',()=>openModule(button.dataset.module)));
    const group=document.querySelector('.kx-profile-context-nav');
    setPersonalWorkspaceNavigation({profileId:profile.id,socialId:profile.social_profile_id||null,profileType:profile.tipo,verified:profile.verificacion_estado==='verificado',helpModules:modules.filter(federationAllowed),name:profile.nombre_publico,title:meta.title,avatar:presentation.avatar,navigationHtml:group?.outerHTML||'',onModule:openModule,onSelect:()=>import('./gateway.js').then(m=>m.openWorkspaceIdentitySelector()).catch(setError)});
    bindWorkspaceNavigation(document.getElementById('app'));
  }catch(error){if(renderGeneration!==managedRenderGeneration||viewerId!==state.session?.id||viewerContext!==accountContextKey(state.session))return;if(!document.querySelector('.kx-managed-hub'))return;clearPersonalWorkspaceNavigation();setError(error);onBack?.();}
}

export function managedHubTitle(type){return HUB_META[type]?.title||'Mi perfil KOMBAX';}


