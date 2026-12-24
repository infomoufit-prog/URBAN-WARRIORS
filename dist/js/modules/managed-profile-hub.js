import {activationChecklistHtml} from '../ui/activation-checklist.js';
import { brandHero } from '../ui/brand-hero.js';
import { backend } from '../core/backend.js';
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
import { openSupportPrivacyCenter } from './support-privacy.js';
import { renderProfessionalFinance } from './professional-finance.js';
import { renderFederationAdmin, renderSelfLicenses, renderProfessionalLicenses } from './federation-licenses.js';
import { renderCompetitionPreparation, migrationAssistBanner } from './competition-preparation.js';
import { openMigrationPreparation, openMigrationGuide, renderKombaxAssistHome, managementAssistBanner } from './customer-operations.js';
import { openFighterOpportunityCenter } from './fighter-discovery.js';
import { openBrandBusinessHub, openBrandCollaborationCenter } from './brand-business.js';
import { openDiscoveryAvailabilityEditor } from './kombax-discovery.js';
import { renderPlanServices } from './plan-services.js';
import { paymentCenterSummaryHtml, bindPaymentCenter, openPaymentCenter } from './payments-center.js';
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
const MODULE_LABELS={profile_archive:'Archivo documental',sport_card:'Ficha deportiva',conversations:'Conversaciones',organization_finance:'Finanzas de mi organización',operational_planning:'Centro de actividad',organizer_events:'Mis eventos · producción y ticketing',content_center:'Mi contenido',seller_center:'Mi Showcase · vendedor',professional_operations:'Operaciones profesionales',professional_finance:'Finanzas Profesionales',representation_requests:'Representación',overview:'Resumen',public_profile:t('profile.contextual.publicProfile'),federation_admin:'Administración federativa',federates:'Mis federados',licenses:'Licencias',federation_team:'Equipo de Federación',my_licenses:'Mis licencias',account_licenses:'Mis licencias personales',authorized_licenses:'Licencias autorizadas',affiliated_clubs:'Clubes afiliados / relacionados',calendar:'Calendario',events:'KOMBAX Events',documents:'Documentos públicos',communications:'Comunicaciones',social:'KOMBAX Social',managers:'Gestores',showcase:'KOMBAX Showcase',contacts:'Contactos',services:'Servicios',schedule:'Agenda',sport_profile:'Perfil deportivo',fight_cards:'Fight Cards',saved:'Guardados',event_interests:'Intereses en Events',notifications:'Notificaciones',privacy_support:t('profile.contextual.privacySupport'),preparation:'Mis competiciones',fight_opportunities:'Oportunidades de combate',brand_business:'Business Hub',brand_campaigns:'Campañas',brand_collaborations:'Colaboraciones',brand_sponsorships:'Patrocinios',brand_analytics:'Estadísticas',brand_team:'Equipo de Marca',brand_opportunities:'Colaboraciones con marcas',assist_management:'KOMBAX Assist',migration_guide:'Guía de migración',plans_services:'Plan y servicios',discovery_availability:'Disponibilidad y Discovery',payments:'Cobros y Stripe'};
const ACTIONABLE=new Set(['profile_archive','sport_card','conversations','organization_finance','operational_planning','organizer_events','public_profile','content_center','seller_center','brand_business','brand_campaigns','brand_collaborations','brand_sponsorships','brand_analytics','brand_team','brand_opportunities','fight_opportunities','preparation','social','showcase','events','privacy_support','professional_operations','professional_finance','representation_requests','federation_admin','federates','licenses','federation_team','affiliated_clubs','my_licenses','account_licenses','authorized_licenses','migration_guide','assist_management','plans_services','discovery_availability','payments','profile_team']);

function capabilitySet(rows=[]){return new Set(rows.map(x=>x.clave||x.capacidad_clave).filter(Boolean));}
function moduleAllowed(module,caps,profile){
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
  if(type==='marca')return [...chats,'profile_archive','seller_center','organization_finance','operational_planning','social','showcase','events','plans_services','assist_management','migration_guide','brand_business','brand_campaigns','brand_collaborations','brand_sponsorships','brand_analytics','brand_team'];
  if(type==='profesional')return [...chats,'showcase','seller_center',...(caps.has('events.public.organize')?['operational_planning','organizer_events']:[]),'social','events','discovery_availability','my_licenses','brand_opportunities','authorized_licenses',...(caps.has('events.public.organize')?['payments']:[])];
  if(type==='competidor')return [...chats,'sport_card','social','events','discovery_availability','my_licenses','preparation','fight_opportunities','brand_opportunities','seller_center'];
  if(type==='media')return ['seller_center','content_center','social','showcase','events'];
  return [];
}
function mergeModules(source=[],required=[]){return [...new Set([...(source||[]),...(required||[])])];}
function accountLicenseTool(type){return ['federacion','marca','media','espectador'].includes(type);}
function federationConnectPanel(connect){return connect?paymentCenterSummaryHtml(connect,{subjectType:'federation',title:'Cobros y domiciliaciones',compact:true}):'';}

let managedRenderGeneration=0;
export async function renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}={}){
  const renderGeneration=++managedRenderGeneration,viewerId=state.session?.id,viewerContext=accountContextKey(state.session);
  const currentRender=()=>renderGeneration===managedRenderGeneration&&viewerId===state.session?.id&&viewerContext===accountContextKey(state.session)&&document.querySelector('[data-kx-managed-loading="'+renderGeneration+'"]');
  clearPersonalWorkspaceNavigation();
  setAppHtml(`<main class="kx-managed-hub" data-kx-managed-loading="${renderGeneration}"><div class="loading-card">Abriendo entorno del perfil…</div></main>`);
  try{
    const workspace=await repos.kombaxProfiles.workspace(profileId);const profile=workspace?.profile||{};const meta=HUB_META[profile.tipo]||HUB_META.competidor;
    const caps=capabilitySet(workspace?.capabilities);caps.delete('profile.archive.owner_manage');
    if(['marca','federacion'].includes(profile.tipo)&&profile.id===profileId&&!state.session?.support_mode&&await backend.globalReadRpc('app_kx_profile_docs_allowed',{p_profile_id:profile.id}).catch(()=>false)===true)caps.add('profile.archive.owner_manage');
    const connectType=profile.tipo==='federacion'?'federation':profile.tipo==='profesional'&&caps.has('events.public.organize')?'event_organizer':null;
    const connect=connectType?await repos.payments.paymentMethodsStatus(connectType,profile.id).catch(()=>null):null;
    const modules=mergeModules(mergeModules(workspace?.modules,requiredIdentityModules(profile.tipo,caps)),['social','events','showcase','discover']);const boundaries=workspace?.boundaries||{};
    const [presentation,summary]=await Promise.all([workspacePresentation(profile).catch(()=>({unavailable:true})),loadWorkspaceSummary(profile,workspace)]);
    if(!currentRender())return;
    if(!profile.id||String(profile.id)!==String(profileId))throw new Error(t('profile.contextual.unavailable'));
    // Never leave an earlier identity selected when this workspace has no social profile.
    setActiveIdentity(profile.social_profile_id||null);
    const refreshWorkspace=()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover});
    setAppHtml(`<main class="kx-managed-hub" data-profile-type="${esc(profile.tipo||'')}">
      <header class="kx-managed-top"><button class="gateway-icon-button" id="kx-managed-back" type="button" aria-label="Volver">${icon('chevronLeft',{size:22})}</button><div class="kx-managed-title"><span>${esc(meta.eyebrow)}</span><strong>${esc(meta.title)}</strong></div><button class="btn btn-ghost btn-sm" id="kx-managed-home" type="button">${icon('home',{size:16})} Inicio</button><div class="kx-managed-status">${esc(String(profile.verificacion_estado||'').toLowerCase()==='verificado'?t('common.states.verified'):['no_iniciada','not_started',''].includes(String(profile.verificacion_estado||'').toLowerCase())?t('common.states.unverified'):profile.verificacion_estado)}</div></header>
      <section class="kx-workspace-cover ${presentation.defaultBanner?'is-kombax-default':''}">${presentation.banner?`<img src="${esc(presentation.banner)}" alt="" class="kx-workspace-banner">`:""}<div class="kx-workspace-cover-actions"><span>ESPACIO ADMINISTRATIVO · ${esc(meta.title)}</span>${presentation.can_edit?`<button class="btn btn-ghost btn-sm" id="kx-workspace-customize">Personalizar mi espacio</button>`:""}</div></section><section class="kx-managed-hero"><div class="kx-managed-icon">${presentation.avatar?`<img class="kx-workspace-avatar" src="${esc(presentation.avatar)}" alt="Foto o logo del espacio">`:featureIcon(meta.icon,{size:62})}</div><div><span>${esc(profile.tipo||'PERFIL')}</span><h1>${esc(profile.nombre_publico||meta.title)}</h1><p>${esc(meta.description)}</p><div class="kx-managed-tags">${(profile.disciplinas||[]).slice(0,5).map(x=>`<b>${esc(x)}</b>`).join('')}${caps.size?`<b>${caps.size} capacidades</b>`:''}</div></div></section>
      ${profile.tipo==='profesional'?specialtyCopy(workspace):''}
      ${['federacion','marca'].includes(profile.tipo)?managementAssistBanner({context:{profileId:profile.id,profileType:profile.tipo}}):''}${['federacion','marca'].includes(profile.tipo)?migrationAssistBanner({context:{profileId:profile.id,profileType:profile.tipo}}):''}
      ${profile.tipo==='federacion'?federationConnectPanel(connect):''}${connectType==='event_organizer'&&connect?paymentCenterSummaryHtml(connect,{subjectType:'event_organizer',title:t('payments.organizerPaymentsTitle'),compact:true}):''}
      ${profile.tipo==='federacion'?'<div class="kx-managed-boundary"><strong>Frontera de privacidad federativa</strong><p>La afiliación o relación con un club no concede acceso a alumnos, finanzas, asistencia, documentos privados, comunidad interna ni datos de menores.</p></div>':''}
      ${profile.tipo==='espectador'?'<div class="kx-managed-boundary"><strong>Perfil público básico</strong><p>Espectador puede tener foto, banner e información pública y consumir/guardar contenido. No dispone de álbum ni publica en el feed Social.</p></div>':''}
      ${activationChecklistHtml(profile,caps,modules)}${workspaceSummaryHtml(summary,profile)}${!state.session?.support_mode&&['competidor','profesional','espectador','media'].includes(profile.tipo)?`<div class="row-actions"><button type="button" class="btn btn-ghost" id="kx-managed-sport-id" title="${esc(t('profile.sportId.intro'))}">KOMBAX Sport ID · ${esc(t('profile.sportId.print'))}</button></div>`:''}<section class="kx-managed-grid" aria-label="Herramientas de esta identidad">${modules.filter(m=>['profile_archive','sport_card','public_profile','organization_finance','operational_planning','seller_center','plans_services','federation_admin','brand_business','discovery_availability','content_center','preparation'].includes(m)).map(m=>`<button class="kx-managed-module ${moduleAllowed(m,caps,profile)?ACTIONABLE.has(m)?'actionable':'planned':'planned'}" data-module="${esc(m)}" type="button"><span>${esc(MODULE_LABELS[m]||m)}</span><small>${moduleAllowed(m,caps,profile)?ACTIONABLE.has(m)?'Abrir':'Disponible según capacidades y fase':'Conocer esta capacidad'}</small>${icon('chevronRight',{size:18})}</button>`).join('')}${profile.tipo==='profesional'?`<button class="kx-managed-module actionable" data-module="professional_operations" type="button"><span>Operaciones profesionales</span><small>Clientes, agenda, credenciales y relaciones</small>${icon('chevronRight',{size:18})}</button>`:''}${profile.tipo==='profesional'&&(caps.has('professional.finance.manage')||caps.has('professional.finance.reports'))?`<button class="kx-managed-module actionable" data-module="professional_finance" type="button"><span>Finanzas Profesionales</span><small>Cargos, pagos, gastos e informe básico</small>${icon('chevronRight',{size:18})}</button>`:''}${profile.tipo==='competidor'?`<button class="kx-managed-module actionable" data-module="representation_requests" type="button"><span>Representación</span><small>Solicitudes de Manager y permisos delegados</small>${icon('chevronRight',{size:18})}</button>`:''}</section>
      ${caps.has('profile.archive.owner_manage')?'<section id="kx-profile-archive" hidden></section>':''}
      ${accountLicenseTool(profile.tipo)?`<section class="kx-managed-account-tools"><div><span>MI CUENTA</span><strong>Documentación personal</strong><small>Esta herramienta pertenece a tu cuenta personal; no concede permisos federativos a ${esc(meta.title)}.</small></div><button class="kx-managed-module actionable" data-module="account_licenses" type="button"><span>Mis licencias personales</span><small>Solo licencias vinculadas a tu cuenta</small>${icon('chevronRight',{size:18})}</button></section>`:''}
      <section class="kx-managed-security"><div><strong>Aislamiento activo</strong><p>Este espacio conserva su equipo y sus permisos. Puedes gestionar tus otras identidades desde tu cuenta.</p></div><button class="btn btn-ghost" id="kx-managed-resources">${esc(t('prepilot.resources'))}</button><button class="btn btn-ghost" id="kx-managed-privacy">Privacidad y soporte</button></section>
    </main>`);
    const mobileIdentityTitle=document.querySelector('.kx-personal-mobile > span');
    if(mobileIdentityTitle)mobileIdentityTitle.textContent=[profile.nombre_publico,meta.title].filter(Boolean).join(' · ');
    const identityBrand=document.querySelector('.kx-personal-brand');
    if(identityBrand){
      identityBrand.classList.add('kx-profile-brand');
      identityBrand.querySelector('strong').textContent=profile.nombre_publico||meta.title;
      identityBrand.querySelector('small').textContent=meta.title;
      identityBrand.querySelector('.kx-personal-brand-symbol').innerHTML=presentation.avatar?`<img class="kx-workspace-avatar" src="${esc(presentation.avatar)}" alt="">`:featureIcon(meta.icon,{size:26});
    }
    document.getElementById('kx-managed-back')?.addEventListener('click',onBack);
    document.getElementById('kx-workspace-customize')?.addEventListener('click',()=>editWorkspacePresentation(profile,{onRefresh:refreshWorkspace}));document.getElementById('kx-managed-sport-id')?.addEventListener('click',()=>import('../ui/sport-id.js').then(m=>m.openSportId({profileId:profile.id})).catch(setError));
    if(presentation.can_archive||presentation.can_delete){const button=document.createElement('button');button.type='button';button.className='btn btn-ghost btn-sm';button.textContent='Gestionar identidad';button.addEventListener('click',()=>openProfileAdministration(profile,{onRefresh:refreshWorkspace}));document.querySelector('.kx-managed-top')?.appendChild(button);}
    if(['marca','federacion','profesional','competidor','media'].includes(profile.tipo)){
      const header=document.querySelector('.kx-managed-top'),button=document.createElement('button');
      button.type='button';button.className='btn btn-ghost btn-sm';button.dataset.kxProfileTeam='';button.textContent='Equipo y permisos';
      header?.appendChild(button);button.addEventListener('click',()=>openProfileTeam(profile));
    }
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
    document.getElementById('kx-managed-privacy')?.addEventListener('click',openPrivacy);
    document.getElementById('kx-managed-resources')?.addEventListener('click',()=>renderResourceCenter({standalone:true,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})}));
    if(connectType&&connect)bindPaymentCenter(document.querySelector('.kx-managed-hub'),{subjectType:connectType,subjectId:profile.id,onRefresh:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),assistContext:{profileId:profile.id,profileType:profile.tipo,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),onSocial,onShowcase}});
    document.querySelector('[data-kx-migration-assist]')?.addEventListener('click',()=>openMigrationPreparation({profileId:profile.id,profileType:profile.tipo,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),onSocial,onShowcase}));
    document.querySelector('[data-kx-management-assist]')?.addEventListener('click',()=>renderKombaxAssistHome({profileId:profile.id,profileType:profile.tipo,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),onSocial,onShowcase}));
    const nav=document.querySelector('.kx-personal-sidebar nav');
    if(nav){
      nav.querySelector('.kx-profile-context-nav')?.remove();
      const group=document.createElement('div');group.className='kx-profile-context-host';
      const canManageTeam=['marca','federacion','profesional','competidor','media'].includes(profile.tipo);
      const canOpen=mod=>{
        if(mod==='professional_operations'||mod==='representation_requests')return Boolean(onProfessionalOps);
        if(mod==='social')return Boolean(onSocial);
        if(mod==='showcase')return Boolean(onShowcase);
        if(mod==='events')return Boolean(onEvents);
        if(mod==='discover')return Boolean(onDiscover);
        if(mod==='public_profile')return Boolean(profile.social_profile_id);
        return true;
      };
      group.innerHTML=managedNavigationHtml({
        profile,modules,allowed:m=>moduleAllowed(m,caps,profile),actionable:ACTIONABLE,canManageTeam,canOpen,
        labels:MODULE_LABELS,meta,resourceLabel:t('prepilot.resources'),resourceSubtitle:t('prepilot.rcResourcesSub')
      });

      nav.prepend(group);
      nav.querySelectorAll('[data-kx-personal-nav]').forEach(b=>{if(b.dataset.kxPersonalNav!=='logout')b.remove();});
    }
    const openIdentityProfile=()=>{
      const canSport=!state.session?.support_mode&&['competidor','profesional','espectador','media'].includes(profile.tipo);
      const actions=[['public', t('profile.contextual.publicProfile'), 'user', Boolean(profile.social_profile_id)&&moduleAllowed('public_profile',caps,profile)],['edit',t('profile.contextual.editPhoto'),'user',presentation.can_edit===true],['digital',t('profile.contextual.digitalCard'),'idCard',profile.tipo==='competidor'&&modules.includes('sport_card')&&moduleAllowed('sport_card',caps,profile)],['physical','KOMBAX Sport ID · '+t('profile.sportId.print'),'idCard',canSport],['social',t('profile.contextual.postsAlbum'),'network',profile.tipo!=='espectador'&&Boolean(profile.social_profile_id)&&moduleAllowed('public_profile',caps,profile)],['privacy',t('profile.contextual.privacySupport'),'shield',true]];
      const modal=openDetail({title:t('navigation.routes.profile'),subtitle:profile.nombre_publico||meta.title,width:'980px',body:`<section class="kx-identity-profile-panel">${brandHero({area:'profile',headline:t('navigation.routes.profile'),body:profile.nombre_publico||meta.title})}<header class="kx-identity-profile-summary">${presentation.avatar?`<img class="kx-identity-profile-avatar" src="${esc(presentation.avatar)}" alt="">`:featureIcon(meta.icon,{size:48})}<div><span>${esc(meta.title)}</span><h2>${esc(profile.nombre_publico||meta.title)}</h2><p>${esc(meta.description)}</p></div></header><div class="kx-managed-grid">${actions.filter(a=>a[3]).map(([id,label,glyph])=>`<button type="button" class="kx-managed-module actionable" data-kx-identity-action="${esc(id)}">${icon(glyph,{size:20})}<span>${esc(label)}</span>${icon('chevronRight',{size:18})}</button>`).join('')}</div></section>`});
      modal.wrap.querySelectorAll('[data-kx-identity-action]').forEach(button=>button.addEventListener('click',()=>{
        const action=button.dataset.kxIdentityAction;closeModal();
        if(action==='public'&&profile.social_profile_id&&moduleAllowed('public_profile',caps,profile))return openKombaxPublicProfile(profile.social_profile_id);
        if(action==='edit'&&presentation.can_edit===true)return editWorkspacePresentation(profile,{onRefresh:refreshWorkspace});
        if(action==='digital'&&profile.tipo==='competidor')return openSportEditor(profile);
        if(action==='physical'&&canSport)return import('../ui/sport-id.js').then(m=>m.openSportId({profileId:profile.id})).catch(setError);
        if(action==='social'&&profile.social_profile_id&&moduleAllowed('public_profile',caps,profile))return openKombaxPublicProfile(profile.social_profile_id);
        if(action==='privacy')return openPrivacy();
      }));
    };
    const openModule=mod=>{
      document.querySelector('.kx-personal-shell')?.classList.remove('menu-open');document.querySelector('#kx-personal-menu')?.setAttribute('aria-expanded','false');
      if(mod==='identity_profile')return openIdentityProfile();
      if(mod==='profile_archive'&&moduleAllowed(mod,caps,profile)){
        const active=()=>renderGeneration===managedRenderGeneration&&isManagedWorkspaceActive(profile.id)&&!state.session?.support_mode;
        if(!active())return;
        const panel=document.getElementById('kx-profile-archive');if(!panel)return;
        if(panel.hidden){panel.innerHTML=entityDocumentsCard({profileId:profile.id});panel.hidden=false;attachEntityDocuments({profileId:profile.id,isActive:active});}
        panel.scrollIntoView({block:'start'});return;
      }
      if(mod==='discover'&&onDiscover)return onDiscover();
      if(!['overview','explore','resources','privacy_support','profile_team'].includes(mod)&&!moduleAllowed(mod,caps,profile))return openBlockedModulePreview(mod,profile);
      if(mod==='sport_card'&&profile.tipo==='competidor')return openSportEditor(profile);if(mod==='profile_team'&&['marca','federacion','profesional','competidor','media'].includes(profile.tipo))return openProfileTeam(profile);if(mod==='conversations')return renderProfileConversations(profile.id,{onBack:refreshWorkspace});if(mod==='overview')return refreshWorkspace();if(mod==='explore')return openHome();if(mod==='resources')return renderResourceCenter({standalone:true,onBack:refreshWorkspace});if(mod==='organization_finance'||mod==='operational_planning')return openProfileOperations(profile,{kind:mod==='organization_finance'?'finance':'tasks'});if(mod==='organizer_events')return import('./kombax-events.js').then(m=>m.renderMyEventsCenter()).catch(setError);if(mod==='public_profile'){if(profile.social_profile_id)return openKombaxPublicProfile(profile.social_profile_id);return openBlockedModulePreview(mod,profile);}if(mod==='content_center'&&profile.tipo==='media')return renderMediaContentCenter(profile,{onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),onSocial,onShowcase});if(mod==='seller_center')return import('./showcase.js').then(m=>m.openProfileSellerCenter(profile.id)).catch(setError);if(!moduleAllowed(mod,caps,profile))return openBlockedModulePreview(mod,profile,{openPlans:['marca','federacion'].includes(profile.tipo)?()=>renderPlanServices({audience:profile.tipo==='marca'?'brand':'federation',subjectType:'direct_profile',subjectId:profile.id,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})}):null});if(mod==='payments'&&connectType)return openPaymentCenter({subjectType:connectType,subjectId:profile.id,title:'Cobros y Stripe',assistContext:{profileId:profile.id,profileType:profile.tipo,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),onSocial,onShowcase}}).catch(setError);if(mod==='plans_services'&&['federacion','marca'].includes(profile.tipo))return renderPlanServices({audience:profile.tipo==='marca'?'brand':'federation',subjectType:'direct_profile',subjectId:profile.id,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='assist_management'&&['federacion','marca'].includes(profile.tipo))return renderKombaxAssistHome({profileId:profile.id,profileType:profile.tipo,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover}),onSocial,onShowcase});if(mod==='social'&&onSocial)return onSocial();if(mod==='showcase'&&onShowcase)return onShowcase('explore',profile.id);if(mod==='events'&&onEvents)return onEvents();if((mod==='professional_operations'||mod==='representation_requests')&&onProfessionalOps)return onProfessionalOps(profile.id,profile.tipo);if(mod==='professional_finance')return renderProfessionalFinance(profile.id,{onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(['federation_admin','federates','licenses','federation_team','affiliated_clubs'].includes(mod)&&profile.tipo==='federacion')return renderFederationAdmin(profile.id,{focus:mod,onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='my_licenses'&&['competidor','profesional'].includes(profile.tipo))return renderSelfLicenses(profile.id,{contextLabel:profile.tipo==='competidor'?'MI COMPETIDOR':'MI ACTIVIDAD',onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='account_licenses')return renderSelfLicenses(null,{contextLabel:'MI CUENTA',subjectLabel:'Mis licencias personales',onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='authorized_licenses'&&profile.tipo==='profesional')return renderProfessionalLicenses(profile.id,{onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='preparation'&&profile.tipo==='competidor')return renderCompetitionPreparation({competitorProfileId:profile.id,title:'Mis competiciones',onBack:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='discovery_availability'&&['competidor','profesional'].includes(profile.tipo))return openDiscoveryAvailabilityEditor(profile,{onDone:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(mod==='fight_opportunities'&&profile.tipo==='competidor')return openFighterOpportunityCenter(profile,{onDone:()=>renderManagedProfileHub(profileId,{onBack,onSocial,onShowcase,onEvents,onProfessionalOps,onDiscover})});if(['brand_business','brand_campaigns','brand_collaborations','brand_sponsorships','brand_analytics','brand_team'].includes(mod)&&profile.tipo==='marca')return openBrandBusinessHub(profile,{focus:mod==='brand_business'?'overview':mod.replace('brand_','')});if(mod==='brand_opportunities'&&['competidor','profesional'].includes(profile.tipo))return openBrandCollaborationCenter(profile);if(mod==='migration_guide'&&['federacion','marca'].includes(profile.tipo))return openMigrationGuide({profileId:profile.id,profileType:profile.tipo});if(mod==='privacy_support')return openPrivacy();
      return openBlockedModulePreview(mod,profile);
    };
    document.querySelectorAll('.kx-managed-hub [data-module]').forEach(button=>button.addEventListener('click',()=>openModule(button.dataset.module)));
    const group=document.querySelector('.kx-profile-context-nav');
    setPersonalWorkspaceNavigation({profileId:profile.id,profileType:profile.tipo,verified:profile.verificacion_estado==='verificado',helpModules:modules.filter(m=>moduleAllowed(m,caps,profile)),name:profile.nombre_publico,title:meta.title,avatar:presentation.avatar,navigationHtml:group?.outerHTML||'',onModule:openModule,onSelect:()=>import('./gateway.js').then(m=>m.openWorkspaceIdentitySelector()).catch(setError)});
    bindWorkspaceNavigation(document.getElementById('app'));
  }catch(error){if(renderGeneration!==managedRenderGeneration||viewerId!==state.session?.id||viewerContext!==accountContextKey(state.session))return;if(!document.querySelector('.kx-managed-hub'))return;clearPersonalWorkspaceNavigation();setError(error);onBack?.();}
}

export function managedHubTitle(type){return HUB_META[type]?.title||'Mi perfil KOMBAX';}


