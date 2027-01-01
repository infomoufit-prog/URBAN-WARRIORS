import {openRoundTimer,roundTimerEntryMarkup} from '../ui/round-timer.js';
import {timerCopy as TimerCopy} from '../i18n/round-timer-copy.js';
import {interclubHolderEntryHtml,bindInterclubHolderEntry} from './interclub-private-20249.js';
import {mountWebPushSettings} from '../core/web-push.js';
import {mountPlatformLegalNotice,platformLegalNoticeLabels} from '../ui/platform-legal-notice.js';
import {readWorkspaceLocation,writeWorkspaceLocation,sessionWorkspaceKey} from '../core/workspace-location.js';
import {accountSpacesTitle,accountCenterCopy} from '../i18n/r283-workspace-copy.js';
import {availableClubSpaces} from '../core/club-workspaces.js';
import { brandHero } from '../ui/brand-hero.js';
import {publicEntryCopy} from '../i18n/public-entry-r334-copy.js';
import {publicEntryMarkup,bindPublicEntry} from '../ui/public-entry-r334.js';
import {validShowcaseId,saveShowcaseContinuation,readShowcaseContinuation,clearShowcaseContinuation,readShowcaseView,saveShowcaseView,clearShowcaseView} from '../core/showcase-continuation-r330.js';
import {savePublicExplorerContinuation,clearPublicExplorerContinuation} from '../core/public-explorer-continuation.js';
import {explorerCopy} from '../i18n/explorers-r316-copy.js';
import {exploreSignInCopy} from '../i18n/gateway-explore-r326-copy.js';
import {releaseReady} from '../core/release-readiness.js';
import {mountPublicProductOverview} from '../public-product-overview.js';
import {pwaInstallState,requestPwaInstall} from './pwa-install.js';
import { GATEWAY_HOME_ACTIONS, GATEWAY_HOME_SIGNED_LABEL } from '../i18n/r280-gateway-home-copy.js';
import { readConfirmedStudentInvitation } from '../core/club-invite-entry.js';
import { accessCopy } from '../i18n/r281-access-copy.js';
import { publicDirectoryEnabled } from '../core/public-directory-config.js';
import { getLocale as kxGetLocale, t } from '../i18n/index.js';
import { languageSelectorHtml, bindLanguageSelectors } from '../i18n/ui.js';
import { backend, client } from '../core/backend.js';
import { accountContextKey } from '../core/account-context.js';
import { identityServiceSubjects } from '../core/identity-services.js';
import { activeMembershipRows,selectApprovedMember } from '../core/private-membership-context.js';
import { DEMO_CLUBS } from '../core/demo-directory.js';
import { KOMBAX_BRAND, platformFeatures, publicPlatformIntroduction, themeDefinition } from '../core/platform.js';
import { esc, humanError } from '../core/utils.js';
import { validateBirthDate } from '../core/account-birth-date.js';
import { setAppHtml, openDetail, openForm, closeModal, setError, toast, confirmDialog, openImmersiveMedia } from '../ui/components.js';
import { icon, featureIcon, kombaxProductIcon } from '../ui/icons.js';
import { repos } from '../core/repositories.js';
import { state } from '../core/state.js';
import { rolesLabel } from '../core/permissions.js';
import { mediaFrameAttrs, openMediaFramingEditor } from '../ui/media-framing.js';
import { openVideoCoverEditor } from '../ui/video-cover.js';
import {gatewayIntroVideoMarkup,installGatewayIntroVideo} from '../ui/gateway-intro-video-r329.js';

const GATEWAY_HERO_IMAGE=new URL('../../assets/brand-heroes/gateway-kombax-community.webp',import.meta.url).href;
const GATEWAY_LEGAL_LABELS=Object.freeze({
  es:['Privacidad','Condiciones','Contacto'],en:['Privacy','Terms','Contact'],fr:['Confidentialité','Conditions','Contact'],
  pt:['Privacidade','Condições','Contacto'],it:['Privacy','Condizioni','Contatti'],de:['Datenschutz','Bedingungen','Kontakt'],
  th:['ความเป็นส่วนตัว','ข้อกำหนด','ติดต่อ'],fil:['Privacy','Mga tuntunin','Makipag-ugnayan']
});
const isInternalDirectoryClub=club=>/^\s*(?:qa[-_ ]club|\[qa(?:\s+test)?\])/i.test(String(club?.nombre||''))||/^qa[-_]/i.test(String(club?.slug||''));
const gatewayLazyModules=new Map();
function gatewayLazy(path){if(!gatewayLazyModules.has(path))gatewayLazyModules.set(path,import(path).catch(error=>{gatewayLazyModules.delete(path);throw error;}));return gatewayLazyModules.get(path);}
const renderKombaxConversations=(...args)=>gatewayLazy('./kombax-social.js').then(m=>m.renderKombaxConversations(...args));
const renderKombaxSocial=(...args)=>gatewayLazy('./kombax-social.js').then(m=>m.renderKombaxSocial(...args));
const renderShowcase=(...args)=>gatewayLazy('./showcase.js').then(m=>m.renderShowcase(...args));
const renderMyShowcase=(...args)=>gatewayLazy('./showcase.js').then(m=>m.renderMyShowcase(...args));
const renderKombaxEvents=(...args)=>gatewayLazy('./kombax-events.js').then(m=>m.renderKombaxEvents(...args));
import { renderManagedProfileHub, managedHubTitle } from './managed-profile-hub.js';
import { workspaceOverviewHtml, bindWorkspaceOverview, workspaceCardsHtml, workspaceCopy, withPersonalWorkspace, workspaceOwnerHtml } from '../ui/workspace-overview.js';
import { clearPersonalWorkspaceNavigation, usageWorkspaceContext } from '../ui/personal-navigation.js';
import { CLUB_SPACE_LABELS } from '../core/club-workspaces.js';
import { profileRequestOptionsHtml } from '../ui/profile-request-options.js';
import { accountWorkspaceTargets, automaticWorkspaceTarget, accountEntryDestination } from '../core/workspace-access.js';
import { selectPersonalExploration } from '../core/identity-context.js';
import { openProfileAdministration } from './profile-administration.js';
import { renderProfessionalOperations } from './professional-operations.js';
import { renderPendingFederationInvitations } from './federation-licenses.js';
import { openPasswordRecovery } from './auth-recovery.js';
import { openAuthenticatedPasswordChange } from './account-security.js';
import { openKombaxPublicProfile } from './public-profile.js';
import { showPlatformLegalGate } from './platform-legal.js';
import { promptMissingAccountBirthDate } from './account-birth-date.js';
import { SUPPORT_EMAIL, openSupportPrivacyCenter } from './support-privacy.js';
import { DIRECT_PROFILE_TYPES, PROFILE_TYPE_LABEL, PROFESSIONAL_SPECIALTIES } from '../core/profile-registry.js';
import { accountProfilePolicy, canRequestAccountProfile } from '../core/account-profile-policy.js';
import { FALLBACK_COMMERCIAL_CATALOG } from '../core/commercial-pricing.js';
import { renderPlanServices, renderCommercialDiscovery } from './plan-services.js';
import { renderResourceCenter } from './resource-center.js';
import { renderKombaxHome } from './kombax-home.js';
import { personalSpaceModel } from '../core/personal-space.js';
// Compatibilidad de regresión histórica 20023–20055: «Entrar con mi club» · «Crear o acceder a un perfil KOMBAX» · «Solicitar o gestionar un perfil KOMBAX» · «ALTA + VERIFICACIÓN» · «Crear perfil» · «Espectador continúa cerrado».
// Taxonomía histórica preservada para contratos estáticos · Profesional / Representante: id:'competidor' · id:'marca' · id:'federacion' · id:'profesional' · id:'espectador'.
// Contrato legacy 20044 (no ejecutable): {id:'profesional',disabled:true} · {id:'espectador',disabled:true}. R28 los habilita en profile-registry.js.
// Contrato legacy 20052 (no ejecutable): {id:'club',label:'Club',icon:'club',applicationOnly:true}. El registro activo vive en profile-registry.js.
// Fixtures legacy 20055 (no ejecutables): {id:'competidor',benefits:[]} · {id:'club',applicationOnly:true,benefits:[]} · {id:'marca',benefits:[]} · {id:'federacion',benefits:[]}
// Contrato legacy 20062 (no ejecutable): {id:'competidor',label:'Competidor',icon:'fighter',benefits:['Insignia KOMBAX','Perfil deportivo avanzado','Trayectoria y oportunidades']} · ['competidor','marca','federacion'].includes(pendingType) · Club, Competidor, Marca o Federación · Competidor ya admite solicitud y verificación KOMBAX.

const directTypes=DIRECT_PROFILE_TYPES.map(x=>({...x}));
const MEMBER_FAMILY_ONBOARDING=Object.freeze({
  id:'miembro_familia',label:'Miembro / Familiar',icon:'identity',accent:'#5B8CFF',
  description:'Vincula tu cuenta con un club como practicante/miembro o familiar/tutor. La publicación Social como Miembro solo se habilita cuando el club confirma la membresía.',
  benefits:['Buscar o invitar a mi club','Membresía aprobada por el club','Compatible con Competidor y Profesional']
});
const ONBOARDING_PROFILE_ORDER=Object.freeze(['espectador','miembro_familia','competidor','club','federacion','marca','profesional','media']);
function onboardingProfileTypes(){
  const byId=new Map(directTypes.map(x=>[x.id,x]));
  byId.set(MEMBER_FAMILY_ONBOARDING.id,MEMBER_FAMILY_ONBOARDING);
  return ONBOARDING_PROFILE_ORDER.map(id=>byId.get(id)).filter(Boolean);
}
let activeAccountPolicy=null;
function requireProfileChoice(type){
  if(!activeAccountPolicy||canRequestAccountProfile(type,activeAccountPolicy))return true;
  toast(type==='club'?'Esta cuenta ya gestiona un Club o tiene un alta de Club pendiente.':'Ya existe este tipo de perfil o una solicitud equivalente en esta cuenta.','warning');
  return false;
}
const TYPE_LABEL=PROFILE_TYPE_LABEL;
const WORKFLOW_LABEL={
  draft:t('marketing.gateway.workflow.draft'),submitted:t('marketing.gateway.workflow.submitted'),under_review:t('marketing.gateway.workflow.underReview'),needs_information:t('marketing.gateway.workflow.needsInformation'),
  verified:t('marketing.gateway.workflow.verified'),limited:t('marketing.gateway.workflow.limited'),suspended:t('marketing.gateway.workflow.suspended'),rejected:t('marketing.gateway.workflow.rejected'),withdrawn:t('marketing.gateway.workflow.withdrawn')
};
const workflowLabel=value=>{const key=String(value||'').toLowerCase();return key==='no_iniciada'||key==='not_started'?t('common.states.unverified'):WORKFLOW_LABEL[key]||value||t('common.states.unverified');};
const workflowTone=stateValue=>stateValue==='verified'?'ok':stateValue==='rejected'||stateValue==='suspended'?'danger':stateValue==='needs_information'||stateValue==='limited'?'warn':'neutral';
const reviewStatusCopy=stateValue=>({
  submitted:t('marketing.gateway.review.submitted'),
  under_review:t('marketing.gateway.review.underReview'),
  needs_information:t('marketing.gateway.review.needsInformation'),
  verified:t('marketing.gateway.review.verified'),
  rejected:t('marketing.gateway.review.rejected')
}[stateValue]||'');

const COMMERCIAL_TYPE_AUDIENCE=Object.freeze({club:'club',marca:'brand',federacion:'federation'});
const commercialAudienceForType=type=>COMMERCIAL_TYPE_AUDIENCE[String(type||'')]||null;
const commercialKeys=type=>({plan:`kombax_${type}_plan_selection`,billing:`kombax_${type}_billing_selection`});
function rememberCommercialSelection(type,plan,billing='monthly'){const keys=commercialKeys(type);sessionStorage.setItem(keys.plan,String(plan||''));sessionStorage.setItem(keys.billing,String(billing||'monthly'));}
function clearCommercialSelection(type){const keys=commercialKeys(type);sessionStorage.removeItem(keys.plan);sessionStorage.removeItem(keys.billing);}
function selectedCommercialPlan(type){const keys=commercialKeys(type);return {plan_code:sessionStorage.getItem(keys.plan)||'',billing_cycle:sessionStorage.getItem(keys.billing)||'monthly'};}
const commercialPlansForType=type=>FALLBACK_COMMERCIAL_CATALOG.plans.filter(p=>p.audience===commercialAudienceForType(type));
const commercialPlanOptions=type=>commercialPlansForType(type).map(p=>({value:p.plan_code,label:p.name}));

const identityI18nKey=type=>({club:'club',marca:'brand',federacion:'federation',competidor:'fighter',profesional:'professional',media:'media',espectador:'spectator'}[type]||type);
const IDENTITY_META=Object.freeze({
  club:{icon:'club',commercial:true},marca:{icon:'brand',commercial:true},federacion:{icon:'federation',commercial:true},competidor:{icon:'fighter',commercial:false},profesional:{icon:'professional',commercial:false},media:{icon:'sparkles',commercial:false},espectador:{icon:'spectator',commercial:false}
});
const translatedList=(base,count)=>Array.from({length:count},(_,i)=>t(`${base}.${i}`)).filter(Boolean);
const identityCopy=type=>{const key=identityI18nKey(type),base=`marketing.gateway.identity.${key}`;return {
  ...IDENTITY_META[type],
  eyebrow:t(`${base}.eyebrow`),headline:t(`${base}.headline`),lead:t(`${base}.lead`),forWho:t(`${base}.forWho`),privateNote:t(`${base}.privateNote`),
  benefits:translatedList(`${base}.benefits`,5),steps:translatedList(`${base}.steps`,4)
};};

function identityPresentation(type){
  const profile=directTypes.find(x=>x.id===type)||DIRECT_PROFILE_TYPES.find(x=>x.id===type);
  const extra=identityCopy(type)||{};
  return {...profile,...extra,id:type,label:profile?.label||TYPE_LABEL[type]||type};
}

export function renderIdentityPresentation(type,{onBack,memberProfiles=[],profile=null,application=null}={}){
  const item=identityPresentation(type);if(!item?.id)return;
  const isCommercial=Boolean(item.commercial&&commercialAudienceForType(type));
  const action=type==='espectador'?t('marketing.gateway.actions.continueSpectator'):profile?t('marketing.gateway.actions.continueProfile'):isCommercial?`Crear identidad ${item.label} gratuita`:t('marketing.gateway.actions.createProfile',{profile:item.label});
  setAppHtml(`<main class="kombax-gateway direct-mode gateway-premium kx-identity-intro-page" data-kombax-view="identity-intro" data-identity-type="${esc(type)}">
    <div class="gateway-ambient" aria-hidden="true"><i></i><i></i><i></i></div>
    <section class="gateway-directory premium-surface kx-identity-intro-shell" style="--identity-accent:${esc(item.accent||'#E21D2D')}">
      <div class="gateway-directory-top"><button class="gateway-icon-button" id="kx-identity-intro-back" type="button" aria-label="${t('marketing.gateway.actions.back')}">${icon('chevronLeft',{size:22})}</button>${mark({compact:true})}<span class="gateway-directory-step">${t('marketing.gateway.identity.common.profileIntro')}</span></div>
      <section class="kx-identity-intro-hero"><div class="kx-identity-intro-icon">${featureIcon(item.icon||'identity',{size:76})}</div><div><span>${esc(item.eyebrow||item.label)}</span><h1>${esc(item.headline||item.label)}</h1><p>${esc(item.lead||item.description||'')}</p><div class="kx-identity-intro-tags"><b>${t('marketing.gateway.identity.common.account')}</b><b>${isCommercial?'Identidad pública gratuita · plan opcional':t('marketing.gateway.identity.common.noOrgPlan')}</b>${type==='espectador'?`<b>${t('marketing.gateway.identity.common.free')}</b>`:''}</div></div></section>
      <section class="kx-identity-intro-grid"><article><small>${t('marketing.gateway.identity.common.forWho')}</small><h2>${esc(item.label)}</h2><p>${esc(item.forWho||item.description||'')}</p></article><article><small>${t('marketing.gateway.identity.common.whatYouGet')}</small><ul>${(item.benefits||[]).map(x=>`<li>${icon('checkCircle',{size:16})}<span>${esc(x)}</span></li>`).join('')}</ul></article></section>
      <section class="kx-identity-intro-privacy"><span>${icon('shieldCheck',{size:24})}</span><div><small>${t('marketing.gateway.identity.common.privacy')}</small><strong>${t('marketing.gateway.identity.common.privacyTitle')}</strong><p>${esc(item.privateNote||t('marketing.gateway.identity.common.privacyFallback'))}</p></div></section>
      <section class="kx-identity-intro-steps"><div class="kx-section-title"><div><span>${t('marketing.gateway.identity.common.journey')}</span><h2>${t('marketing.gateway.identity.common.howStart')}</h2></div></div><div>${(item.steps||[]).map((x,i)=>`<article><b>${i+1}</b><span>${esc(x)}</span></article>`).join('')}</div></section>
      <footer class="kx-identity-intro-actions"><button class="btn btn-ghost" id="kx-identity-intro-back-bottom" type="button">${t('marketing.gateway.identity.common.notNow')}</button>${isCommercial?`<button class="btn btn-ghost" id="kx-identity-intro-pricing" type="button">${t('marketing.gateway.identity.common.comparePlans')}</button>`:''}<button class="btn btn-primary" id="kx-identity-intro-continue" type="button">${esc(action)}</button></footer>
    </section>
  </main>`);
  const back=()=>typeof onBack==='function'&&onBack();
  document.getElementById('kx-identity-intro-back')?.addEventListener('click',back);
  document.getElementById('kx-identity-intro-back-bottom')?.addEventListener('click',back);
  document.getElementById('kx-identity-intro-pricing')?.addEventListener('click',()=>renderPlanServices({audience:commercialAudienceForType(type),onBack:()=>renderIdentityPresentation(type,{onBack,memberProfiles,profile,application}),onSelectPlan:selection=>{rememberCommercialSelection(type,selection.plan_code,selection.billing_cycle);if(!globalAuthenticated()){sessionStorage.setItem('kombax_pending_profile_type',type);authChoice({onBack,pendingType:type});return;}if(type==='club'||profile){saveAndSubmitApplication(type,{profile,application,onBack});return;}profileEditor(type,{onBack,memberProfiles});}}));
  document.getElementById('kx-identity-intro-continue')?.addEventListener('click',()=>{
    if(type==='espectador'){if(globalAuthenticated())return profile?.id?profileEditor(type,{profile,onBack,memberProfiles}):enterPersonalExploration({onBack});sessionStorage.removeItem('kombax_pending_profile_type');authChoice({onBack,destination:'explore'});return;}
    if(isCommercial){if(!globalAuthenticated()){sessionStorage.setItem('kombax_pending_profile_type',type);authChoice({onBack,pendingType:type});return;}if(type==='club'||profile){saveAndSubmitApplication(type,{profile,application,onBack});return;}profileEditor(type,{onBack,memberProfiles});return;}
    if(globalAuthenticated())profileEditor(type,{profile,onBack,memberProfiles});else authChoice({onBack,pendingType:type});
  });
}



const mark=({compact=false}={})=>`<div class="gateway-brand ${compact?'compact':''}"><span class="gateway-brand-symbol"><img src="${esc(KOMBAX_BRAND.symbolWhite||KOMBAX_BRAND.symbol)}" alt=""></span><div><strong>${esc(KOMBAX_BRAND.name)}</strong><small>${esc(KOMBAX_BRAND.tagline)}</small></div></div>`;

function bindHiddenAdminTrigger(onAdminAccess){
  if(typeof onAdminAccess!=='function')return;
  const target=document.querySelector('.gateway-directory-top .gateway-brand-symbol');if(!target)return;
  let taps=[];
  target.setAttribute('role','presentation');
  target.addEventListener('click',event=>{
    const now=Date.now();taps=taps.filter(at=>now-at<=5000);taps.push(now);
    if(taps.length<8)return;
    taps=[];event.preventDefault();event.stopPropagation();onAdminAccess();
  });
}

export function renderMemberFamilyPresentation({onBack}={}){
  setAppHtml(`<main class="kombax-gateway direct-mode gateway-premium kx-identity-intro-page" data-kombax-view="member-family-intro">
    <div class="gateway-ambient" aria-hidden="true"><i></i><i></i><i></i></div>
    <section class="gateway-directory premium-surface kx-identity-intro-shell" style="--identity-accent:#5B8CFF">
      <div class="gateway-directory-top"><button class="gateway-icon-button" id="kx-member-family-back" type="button" aria-label="${t('marketing.gateway.actions.back')}">${icon('chevronLeft',{size:22})}</button>${mark({compact:true})}<span class="gateway-directory-step">MIEMBRO / FAMILIAR</span></div>
      <section class="kx-identity-intro-hero"><div class="kx-identity-intro-icon">${featureIcon('identity',{size:76})}</div><div><span>PERFIL PÚBLICO + VINCULACIÓN CON CLUB</span><h1>Miembro, practicante o familiar</h1><p>Tu cuenta KOMBAX es gratuita. Como Miembro/Practicante puedes crear tu perfil público aunque tu club todavía no use KOMBAX: foto, banner, información deportiva y álbum propio. La publicación en el feed Social permanece bloqueada hasta que un club confirme una membresía real y activa.</p><div class="kx-identity-intro-tags"><b>Perfil público gratuito</b><b>Álbum sin publicar en el feed</b><b>Club confirma la publicación</b></div></div></section>
      <section class="kx-identity-intro-body"><div class="kx-identity-intro-panel"><span>QUÉ PUEDES HACER DESDE EL PRINCIPIO</span><ul><li>Crear y compartir tu perfil público de Miembro/Practicante.</li><li>Añadir foto de perfil, banner, bio e información deportiva.</li><li>Subir fotos y vídeos a tu álbum: forman parte de tu perfil y no se publican automáticamente en el feed.</li><li>Explorar Social, Showcase y Events y buscar tu club cuando quieras vincularte.</li></ul></div><div class="kx-identity-intro-panel"><span>PUBLICACIÓN SOCIAL</span><ul><li>Crear el perfil o subir contenido al álbum no concede publicación en el feed.</li><li>El club debe confirmar una membresía real y activa.</li><li>Después se habilita la capacidad de publicar como Miembro, respetando edad y consentimientos.</li><li>Desde Miembro puedes evolucionar a Competidor conservando la misma identidad.</li></ul></div></section>
      <div class="kx-identity-intro-actions"><button class="btn btn-primary" id="kx-member-public-profile" type="button">Crear / abrir mi perfil público</button><button class="btn btn-ghost" id="kx-member-family-link" type="button">Buscar y vincular mi club</button><button class="btn btn-ghost" id="kx-member-family-competitor" type="button">Solicitar perfil Competidor</button><button class="btn btn-ghost" id="kx-member-family-explore" type="button">Explorar KOMBAX</button></div>
    </section>
  </main>`);
  document.getElementById('kx-member-family-back')?.addEventListener('click',onBack);
  document.getElementById('kx-member-public-profile')?.addEventListener('click',()=>openMemberPublicProfileSetup({onBack}));
  document.getElementById('kx-member-family-link')?.addEventListener('click',()=>renderClubDirectory({onBack:()=>renderMemberFamilyPresentation({onBack}),mode:'member'}));
  document.getElementById('kx-member-family-competitor')?.addEventListener('click',()=>renderIdentityPresentation('competidor',{onBack:()=>renderMemberFamilyPresentation({onBack})}));
  document.getElementById('kx-member-family-explore')?.addEventListener('click',()=>globalAuthenticated()?renderGlobalHome({onBack}):authChoice({onBack}));
}

async function openMemberPublicProfileSetup({onBack}={}){
  if(!globalAuthenticated()){
    sessionStorage.setItem('kombax_pending_profile_type','miembro_familia');
    authChoice({onBack,pendingType:'miembro_familia'});
    return;
  }
  try{
    const existing=await repos.kombaxIdentity.memberPublicProfile().catch(()=>({}));
    if(existing?.id){openKombaxPublicProfile(existing.id);return;}
    openForm({
      usageHelpInitial:true,title:'Crear mi perfil público',
      subtitle:'No necesitas pertenecer a un club. El perfil y el álbum son independientes del permiso para publicar en el feed.',
      width:'720px',
      fields:[
        {name:'fecha_nacimiento',label:'Fecha de nacimiento',type:'date',required:true,full:true,help:'Se usa de forma privada para aplicar las reglas de edad. Si eres menor de 18 años, el chat directo y las compras sujetas a mayoría de edad seguirán bloqueados.'},
        {name:'acepta_normas',label:'Acepto las normas de uso del espacio público KOMBAX',type:'checkbox',required:true,value:false,full:true},
        {name:'acepta_privacidad',label:'He leído la información de privacidad aplicable al perfil público',type:'checkbox',required:true,value:false,full:true}
      ],
      submitText:'Crear perfil público',
      onSubmit:async v=>{
        if(!v.acepta_normas||!v.acepta_privacidad)throw new Error('Debes aceptar las normas y la información de privacidad.');
        const result=await repos.kombaxIdentity.activateMember({fecha_nacimiento:v.fecha_nacimiento,acepta_normas:true,acepta_privacidad:true});
        const socialId=result?.data?.social_profile_id||result?.social_profile_id;
        closeModal();toast('Perfil público de Miembro/Practicante creado. La publicación Social seguirá bloqueada hasta que un club confirme tu membresía.');
        if(socialId)openKombaxPublicProfile(socialId);else await renderDirectProfileHub({onBack});
      }
    });
  }catch(error){setError(error);}
}



const GATEWAY_EXPLORE_COPY={
  es:['Explorar Kombax','Explorar Showcase','Mira productos sin cuenta.','Kombax Social','Entra con tu cuenta.','Inicia sesión o crea una cuenta para entrar en Kombax Social.'],
  ca:['Explora Kombax','Explora Showcase','Mira productes sense compte.','Kombax Social','Accedeix amb el teu compte.','Inicia sessió o crea un compte per entrar a Kombax Social.'],
  en:['Explore Kombax','Explore Showcase','Browse products without an account.','Kombax Social','Sign in to enter.','Sign in or create an account to enter Kombax Social.']
};
const gatewayExploreCopy=()=>GATEWAY_EXPLORE_COPY[kxGetLocale().split('-')[0]]||GATEWAY_EXPLORE_COPY.en;
function gatewayExploreTile(id,label,description,tone,href=''){
  const content=`<span class="gateway-discover-icon" aria-hidden="true">${kombaxProductIcon(tone,{size:25})}</span><span class="gateway-discover-copy"><strong>${esc(label)}</strong><small>${esc(description)}</small></span><span class="gateway-discover-arrow" aria-hidden="true">${icon('arrowUpRight',{size:16})}</span>`;
  return href?`<a class="gateway-discover-strip" data-explore="${tone}" id="${id}" href="${esc(href)}">${content}</a>`:`<button class="gateway-discover-strip" data-explore="${tone}" id="${id}" type="button">${content}</button>`;
}
export function openProfileAssistArea({profileId,profileType,mode}={}){
 const workspace=usageWorkspaceContext();
 if(!state.session?.id||state.session.support_mode||state.session.platform_legal_required||state.session.birth_date_required||workspace?.profileId!==profileId||workspace?.type!==profileType||!['marca','federacion','competidor','profesional'].includes(profileType))return;
 if(mode==='management'&&!workspace.modules.includes('assist_management'))return;
 const back=()=>openManagedIdentity(profileId),ctx={profileId,profileType,onBack:back};
 return openGlobalArea(async()=>{
  const customer=await gatewayLazy('./customer-operations.js');
  const currentWorkspace=usageWorkspaceContext();
  if(currentWorkspace?.profileId!==profileId||state.session?.support_mode)return;
  return (mode==='migration'?customer.renderKombaxMigrationsHome:customer.renderKombaxAssistHome)(ctx);
 },{onBack:back,title:'KOMBAX Assist'});
}

function gatewayExploreSocial(onBack){
  const open=()=>{
    if(!state.session?.id||state.session?.support_mode)return;
    if(state.session.platform_legal_required||state.session.birth_date_required)return finishAccountEntry({onBack,destination:'account'});
    return openGlobalArea(renderKombaxSocial,{onBack,title:'KOMBAX Social'});
  };
  if(state.session?.id)return open();
  if(releaseReady('publicSocialExplorer'))return openGatewayPublicExplorer({kind:'social',onBack});
  return openGlobalAuth({onBack,onAuthenticated:open,entryMessage:gatewayExploreCopy()[5],onEmailConfirmation:onBack});
}
function gatewayExploreWithAccount(kind,onBack){
 const events=kind==='events',copy=exploreSignInCopy();
 if(events&&releaseReady('publicEventsExplorer'))return openGatewayPublicExplorer({kind,onBack});
 const open=()=>{
  if(!state.session?.id||state.session.support_mode)return;
  if(state.session.platform_legal_required||state.session.birth_date_required)return finishAccountEntry({onBack,destination:'account'});
  if(events)return openGlobalArea(renderKombaxEvents,{onBack,title:'KOMBAX Events'});
  return openGlobalArea(async()=>{
    const discovery=await gatewayLazy('./kombax-discovery.js');
    return discovery.renderDiscoverPage({onBack,view:'opportunities'});
  },{onBack,title:copy[0]});
 };
 if(state.session?.id)return open();
 return openGlobalAuth({onBack,onAuthenticated:open,onEmailConfirmation:onBack,entryMessage:copy[events?2:1]});
}

export function openGatewayPublicExplorer({kind,selection=null,onBack=()=>renderKombaxGateway()}={}){
 const events=kind==='events';if(!['social','events'].includes(kind)||!releaseReady(events?'publicEventsExplorer':'publicSocialExplorer'))return;
 const valid=id=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id||'');let selected=valid(selection)?selection:null;
 const update=id=>{selected=valid(id)?id:null;const u=new URL(location.href);u.searchParams.set('explore',kind);if(selected)u.searchParams.set('selection',selected);else u.searchParams.delete('selection');history.replaceState({},'',u);};
 const back=()=>{clearPublicExplorerContinuation();const u=new URL(location.href);u.searchParams.delete('explore');u.searchParams.delete('selection');history.replaceState({},'',u);return onBack();};
 const browse=(id=selected)=>{update(id);return openGlobalArea(async()=>{const {mountPublicExplorer}=await gatewayLazy('./public-explorers-r316.js');return mountPublicExplorer({kind,selection:selected,onSelect:update,onAuthenticate:(target,mode='login')=>{update(target);savePublicExplorerContinuation(kind,target);if(state.session?.id)return finishAccountEntry({onBack:()=>browse(target),destination:'account'});return openGlobalAuth({mode,onBack:()=>browse(target),onAuthenticated:()=>{clearPublicExplorerContinuation();return browse(target);},onEmailConfirmation:()=>{setTimeout(()=>{const u=new URL(location.href);if(u.searchParams.get('explore')===kind&&u.searchParams.get('selection')===target)void browse(target);},350);},entryMessage:explorerCopy().authReturn});},onProfile:()=>renderDirectProfiles({onBack:()=>browse(selected)}),onContinue:target=>{if(!state.session?.id||state.session.support_mode||state.session.platform_legal_required||state.session.birth_date_required)return;return events?openGlobalArea(async()=>{const m=await gatewayLazy('./kombax-events.js');await m.renderKombaxEvents();if(valid(target))await m.openEvent(target);},{onBack:()=>browse(target),title:'KOMBAX Events'}):openGlobalArea(renderKombaxSocial,{onBack:()=>browse(target),title:'KOMBAX Social'});}});},{onBack:back,title:events?explorerCopy().eventTile:explorerCopy().socialTile});};
 return browse(selected);
}
export function openGatewayShowcaseReturn({entry=null,onBack=()=>renderKombaxGateway(),preview=null}={}){
  if(!releaseReady('showcaseExactDetail'))return gatewayExploreShowcase(onBack,preview);
  let selected=validShowcaseId(entry?.id)?entry.id.toLowerCase():null;
  if(selected&&entry?.expiresAt)saveShowcaseView(selected,entry.expiresAt);
  const known=id=>{const view=readShowcaseView(),pending=readShowcaseContinuation();return view?.id===id?view:pending?.id===id?pending:null;};
  const remember=(id,{restored=false}={})=>{if(!validShowcaseId(id))return false;const record=known(id);if(restored&&!record)return false;selected=id;saveShowcaseView(id,record?.expiresAt);return true;};
  const unavailable=id=>{clearShowcaseContinuation(id);clearShowcaseView(id);if(selected===id)selected=null;};
  const leave=()=>{if(selected)unavailable(selected);return onBack();};
  const dismissAuth=id=>{clearShowcaseContinuation(id);};
  const openAuthenticated=(id,{inquiry=false,purchaseIntent=null}={})=>{
    if(!state.session?.id||state.session.support_mode||!validShowcaseId(id))return;
    if(state.session.platform_legal_required||state.session.birth_date_required)return finishAccountEntry({onBack:()=>browse(id),destination:'account'});
    const record=known(id);if(!record){unavailable(id);return browse();}
    selected=id;saveShowcaseView(id,record.expiresAt);clearShowcaseContinuation(id);
    return openGlobalArea(()=>renderShowcase({entryProduct:{id,expiresAt:record.expiresAt,onUnavailable:unavailable,inquiry:inquiry===true,purchaseIntent:purchaseIntent==='cart'||purchaseIntent==='buy'?purchaseIntent:null}}),{onBack:()=>browse(id),title:'KOMBAX Showcase'});
  };
  const authenticate=(id,{inquiry=false,purchaseIntent=null}={})=>{
    if(!validShowcaseId(id))return;
    if(state.session?.id)return openAuthenticated(id,{inquiry,purchaseIntent});
    saveShowcaseContinuation(id);const pending=readShowcaseContinuation();saveShowcaseView(id,pending?.expiresAt);
    return openGlobalAuth({onBack:()=>{dismissAuth(id);return browse(id);},onDismiss:()=>dismissAuth(id),onAuthenticated:()=>openAuthenticated(id,{inquiry,purchaseIntent}),onEmailConfirmation:()=>{setTimeout(()=>{if(known(id)&&document.querySelector('.kx-public-showcase'))void browse(id);},350);}});
  };
  const browse=(id=selected)=>openGlobalArea(async()=>{
    const {mountPublicShowcase}=await gatewayLazy('./showcase-public.js');
    const config=preview&&['127.0.0.1','localhost'].includes(location.hostname)?preview:{};
    mountPublicShowcase({...config,exactDetail:true,entryProduct:validShowcaseId(id)?{id}:null,onSelected:remember,onUnavailable:unavailable,onPurchase:selection=>authenticate(selection.id,{inquiry:selection.inquiry===true,purchaseIntent:selection.purchaseIntent}),onAccount:mode=>openGlobalAuth({mode,onBack:()=>browse(selected),onAuthenticated:()=>openGlobalArea(renderShowcase,{onBack:()=>browse(selected),title:'KOMBAX Showcase'}),onEmailConfirmation:()=>browse(selected)}),onProfile:()=>renderDirectProfiles({onBack:()=>browse(selected)})});
  },{onBack:leave,title:'KOMBAX Showcase'});
  return selected&&state.session?.id?openAuthenticated(selected):browse(selected);
}
function gatewayExploreShowcase(onBack,preview){
  if(releaseReady('showcaseExactDetail'))return openGatewayShowcaseReturn({onBack,preview});
  const open=(selection)=>{
    if(!state.session?.id||state.session?.support_mode)return;
    if(state.session.platform_legal_required||state.session.birth_date_required)return finishAccountEntry({onBack,destination:'account'});
    return openGlobalArea(()=>renderShowcase({entryProduct:selection}),{onBack:()=>openBrowse(selection),title:'KOMBAX Showcase'});
  };
  const openBrowse=(entryProduct=null)=>openGlobalArea(async()=>{
    const {mountPublicShowcase}=await gatewayLazy('./showcase-public.js');
    const config=preview&&['127.0.0.1','localhost'].includes(location.hostname)?preview:{};
    mountPublicShowcase({...config,entryProduct,onAccount:mode=>openGlobalAuth({mode,onBack:()=>openBrowse(entryProduct),onAuthenticated:()=>openGlobalArea(renderShowcase,{onBack:()=>openBrowse(entryProduct),title:'KOMBAX Showcase'}),onEmailConfirmation:()=>openBrowse(entryProduct)}),onProfile:()=>renderDirectProfiles({onBack:()=>openBrowse(entryProduct)}),onPurchase:selection=>{
      if(state.session?.id)return open(selection);
      return openGlobalAuth({onBack:()=>openBrowse(selection),onAuthenticated:()=>open(selection),onEmailConfirmation:()=>{setTimeout(()=>openBrowse(selection),350);}});
    }});
  },{onBack,title:'Showcase'});
  return openBrowse();
}

export function renderKombaxGateway({onClubDirectory,onDirectProfiles,onAccountAccess,showcasePreview}){
  const previewEntry=['127.0.0.1','localhost'].includes(location.hostname)&&(!publicDirectoryEnabled||location.pathname==='/inicio-prueba');
  const directoryHref=previewEntry?'/directorio-deportivo.html?demo=1':publicDirectoryEnabled?'/directorio-deportivo':'';
  const explore=gatewayExploreCopy();
  const publicCopy=publicEntryCopy(kxGetLocale());
  const exploreSignIn=exploreSignInCopy();
  const assistIntro={
    es:['Asistente virtual','¿Necesitas ayuda?','Soy Kombax Assist. Pregúntame gratis cómo usar Kombax, sin crear una cuenta.','Hablar con Assist'],
    ca:['Assistent virtual','Necessites ajuda?','Soc Kombax Assist. Pregunta’m gratis com fer servir Kombax, sense crear cap compte.','Parla amb Assist'],
    en:['Virtual assistant','Need help?','I’m Kombax Assist. Ask me how to use Kombax for free, no account needed.','Chat with Assist']
  }[kxGetLocale().split('-')[0]]||['Virtual assistant','Need help?','Ask how to use Kombax for free, no account needed.','Chat with Assist'];
  const installLabel={es:'Instalar Kombax',ca:'Instal·lar Kombax',en:'Install Kombax'}[kxGetLocale().split('-')[0]]||'Install Kombax';
  const showInstall=!pwaInstallState().installed;
  const quickHelp={es:'¿Necesitas ayuda?',ca:'Necessites ajuda?',en:'Need help?'}[kxGetLocale().split('-')[0]]||'Free help';
  const back=()=>renderKombaxGateway({onClubDirectory,onDirectProfiles,onAccountAccess,showcasePreview});
  const homeActions=GATEWAY_HOME_ACTIONS[kxGetLocale().split('-')[0]]||GATEWAY_HOME_ACTIONS.es;
  const homeSignedLabel=GATEWAY_HOME_SIGNED_LABEL[kxGetLocale().split('-')[0]]||GATEWAY_HOME_SIGNED_LABEL.es;


  setAppHtml(`<main class="kombax-gateway gateway-premium" data-kombax-view="gateway">
    <div class="gateway-ambient" aria-hidden="true"><i></i><i></i><i></i></div>
    <section class="gateway-hero premium-surface gateway-brand-stage">
      <div class="gateway-brand-watermark gateway-brand-watermark-legacy" aria-hidden="true" hidden>
        <span class="gateway-brand-watermark-symbol"><img src="${esc(KOMBAX_BRAND.symbolRed||KOMBAX_BRAND.symbolWhite||KOMBAX_BRAND.symbol)}" alt=""></span>
        <span class="gateway-brand-watermark-word">${esc(KOMBAX_BRAND.name)}</span>
        <span class="gateway-brand-watermark-tagline">${esc(KOMBAX_BRAND.tagline)}</span>
      </div>
      <div class="gateway-entry-visual" aria-hidden="true">
        <div class="gateway-entry-media"><img src="${esc(GATEWAY_HERO_IMAGE)}" alt="" loading="eager" decoding="async" fetchpriority="high"></div>
        <span class="gateway-entry-smoke smoke-red"></span>
        <span class="gateway-entry-smoke smoke-blue"></span>
        <span class="gateway-entry-smoke smoke-neutral"></span>
        <span class="gateway-entry-vignette"></span>
      </div>
      <header class="gateway-topline">${mark()}
      <div class="gateway-top-actions">
        <button class="btn btn-primary gateway-account-login" id="gateway-account-login" type="button">${esc(state.session?.id?homeSignedLabel:homeActions[1])}</button>
        <button class="gateway-assist-quick" type="button" data-kx-open-assist aria-controls="kx-usage-help-panel" aria-expanded="false">${kombaxProductIcon("assist",{size:21})}<span>${esc(quickHelp)}</span></button>
        <button class="gateway-assist-quick kx-gateway-timer-quick" type="button" data-kx-free-timer-quick>${icon('clock',{size:20})}<span>${esc(TimerCopy('freeTraining'))}</span></button>
        ${showInstall?`<button class="gateway-assist-quick gateway-install-quick" type="button" data-kx-public-install>${kombaxProductIcon('install',{size:21})}<span>${esc(installLabel)}</span></button>`:""}
      </div><div class="gateway-onboarding-language" data-kx-onboarding-language>${languageSelectorHtml({id:'kombax-language-onboarding',compact:true})}<small>${t('common.language.onboardingHint')}</small></div></header>
      <div class="gateway-intro">
        <span class="gateway-eyebrow">${t('marketing.gateway.home.eyebrow')}</span>
        <h1>${t('marketing.gateway.home.title')}</h1>
        <p>${esc(publicPlatformIntroduction())}</p>
        <p class="gateway-intro-secondary">${t('marketing.gateway.home.secondary')}</p>
      </div>
      <div class="gateway-paths" role="group" aria-label="${esc(t('marketing.gateway.home.accessAria'))}">
        <button class="gateway-path primary" id="gateway-club" type="button">
          <span class="gateway-path-icon">${featureIcon('club',{size:68})}</span>
          <span class="gateway-path-copy"><em>${t('marketing.gateway.home.clubEyebrow')}</em><strong>${t('marketing.accountAccess.clubTitle')}</strong><small>${t('marketing.accountAccess.clubBody')}</small></span>
          <span class="gateway-path-arrow">${icon('arrowUpRight',{size:22})}</span>
        </button>
        <button class="gateway-path" id="gateway-direct" type="button">
          <span class="gateway-path-icon">${featureIcon('identity',{size:68})}</span>
          <span class="gateway-path-copy"><em>${t('marketing.gateway.home.identityEyebrow')}</em><strong>${t('marketing.gateway.home.identityTitle')}</strong><small>${t('marketing.gateway.home.identityBody')}</small></span>
          <span class="gateway-path-arrow">${icon('arrowUpRight',{size:22})}</span>
        </button>
      </div>
      <section class="gateway-explore" aria-labelledby="gateway-explore-title"><h2 id="gateway-explore-title">${esc(explore[0])}</h2><div class="gateway-explore-grid">
        ${gatewayExploreTile("gateway-fight-directory",exploreSignIn[0],directoryHref?(previewEntry?accessCopy("demo"):publicCopy.discover):exploreSignIn[1],"discover",directoryHref)}
        ${gatewayExploreTile("gateway-marketplace",explore[1],publicCopy.showcase,"showcase")}
        ${gatewayExploreTile("gateway-social-entry",explore[3],releaseReady("publicSocialExplorer")?publicCopy.social:explore[4],"social")}${gatewayExploreTile("gateway-events-entry",explorerCopy().eventTile,releaseReady("publicEventsExplorer")?publicCopy.events:exploreSignIn[2],"events")}
      </div>${roundTimerEntryMarkup()}${publicEntryMarkup({area:'home',signedIn:Boolean(state.session?.id)})}</section>
      ${gatewayIntroVideoMarkup()}
      <div id="gateway-pilot-entry" class="gateway-pilot-entry" hidden></div>
      <div class="gateway-commercial-entry"><button class="btn btn-ghost" id="gateway-pricing" type="button">${t('marketing.gateway.home.pricing')}</button><small>${t('marketing.gateway.home.pricingHint')}</small></div>
      <footer class="gateway-footer" aria-label="CONNECT · COMPETE · GROW"><span>CONNECT</span><i></i><span>COMPETE</span><i></i><span>GROW</span><b>Built for combat sports</b><nav class="gateway-footer-legal" aria-label="Legal">${[["./privacy.html",GATEWAY_LEGAL_LABELS[kxGetLocale()]?.[0]||GATEWAY_LEGAL_LABELS.es[0]],["./terms.html",GATEWAY_LEGAL_LABELS[kxGetLocale()]?.[1]||GATEWAY_LEGAL_LABELS.es[1]],[`mailto:${SUPPORT_EMAIL}`,GATEWAY_LEGAL_LABELS[kxGetLocale()]?.[2]||GATEWAY_LEGAL_LABELS.es[2]]].map(([href,label])=>`<a href="${esc(href)}" ${href.startsWith('mailto:')?'':'target="_blank" rel="noopener noreferrer"'}>${esc(label)}</a>`).join('')}</nav></footer>
    </section>
    <section class="gateway-assist-feature" aria-labelledby="gateway-assist-title"><span class="gateway-assist-portrait" aria-hidden="true"><img src="./assets/assist/assistant-avatar.webp" alt="" width="58" height="58" decoding="async"></span><div class="gateway-assist-copy"><span>${esc(assistIntro[0])}</span><h2 id="gateway-assist-title">${esc(assistIntro[1])}</h2><p>${esc(assistIntro[2])}</p></div><button type="button" data-kx-open-assist aria-controls="kx-usage-help-panel" aria-expanded="false">${icon("message",{size:16})} ${esc(assistIntro[3])}</button></section>
  </main>`);
  bindLanguageSelectors(document,{onChange:back});
  bindPublicEntry(document.querySelector('[data-kombax-view="gateway"]'),{onAccount:mode=>openGlobalAuth({mode,onBack:back,onAuthenticated:()=>finishAccountEntry({onBack:back,destination:'account'}),onEmailConfirmation:back}),onProfile:()=>typeof onDirectProfiles==='function'?onDirectProfiles():renderDirectProfiles({onBack:back})});
  mountPublicProductOverview(document.querySelector('[data-kombax-view="gateway"]'));
  document.querySelectorAll('#kx-free-training-timer,[data-kx-free-timer-quick]').forEach(freeTimer=>freeTimer.addEventListener('click',()=>openRoundTimer({kind:'freeTraining',scopeId:'free-training',isCurrent:()=>freeTimer.isConnected})));
  installGatewayIntroVideo();
  document.querySelector('[data-kx-public-install]')?.addEventListener('click',event=>void requestPwaInstall({trigger:event.currentTarget}));
  document.getElementById('gateway-club')?.addEventListener('click',onClubDirectory);
  document.getElementById('gateway-marketplace')?.addEventListener('click',()=>gatewayExploreShowcase(back,showcasePreview));
  document.getElementById('gateway-social-entry')?.addEventListener('click',()=>gatewayExploreSocial(back));
  if(!directoryHref)document.getElementById('gateway-fight-directory')?.addEventListener('click',()=>gatewayExploreWithAccount('discover',back));
  document.getElementById('gateway-events-entry')?.addEventListener('click',()=>gatewayExploreWithAccount('events',back));
  document.getElementById('gateway-direct')?.addEventListener('click',onDirectProfiles);
  document.getElementById('gateway-account-login')?.addEventListener('click',()=>typeof onAccountAccess==='function'?onAccountAccess():openMyAccount({onBack:back}));
  document.getElementById('gateway-pricing')?.addEventListener('click',()=>renderCommercialDiscovery({onBack:back,onSelectPlan:selection=>startCommercialOnboarding(selection,{onBack:back})}));
  hydratePilotClubEntry({onBack:back}).catch(()=>{});
}

async function searchClubs(query=''){
  let remote=[];
  try{const rows=await client.rpc('app_buscar_clubes_kombax_v040',{p_query:query,p_limit:40});if(Array.isArray(rows))remote=rows;}catch(error){if(!/404|schema cache|could not find|app_buscar_clubes_kombax_v040/i.test(String(error?.message||'')))throw error;}
  const local=platformFeatures().demoDirectory?DEMO_CLUBS:DEMO_CLUBS.filter(x=>!x.demo);
  const term=String(query||'').trim().toLowerCase();
  const filtered=local.filter(c=>!term||[c.nombre,c.slug,c.ciudad,c.provincia,...(c.disciplinas||[])].some(x=>String(x||'').toLowerCase().includes(term)));
  const bySlug=new Map(filtered.map(c=>[c.slug,c]));for(const row of remote)bySlug.set(row.slug,{...bySlug.get(row.slug),...row,demo:false});
  return [...bySlug.values()].filter(club=>!isInternalDirectoryClub(club)).sort((a,b)=>Number(a.demo)-Number(b.demo)||String(a.nombre).localeCompare(String(b.nombre),'es'));
}

function demoDetail(club){
  const {wrap}=openDetail({title:club.nombre,subtitle:t('marketing.gateway.directory.demoSubtitle'),body:`<div class="demo-club-detail ${esc(themeDefinition(club.theme_id).className)}"><span>${t('marketing.gateway.directory.demoLabel')}</span><h3>${esc(club.lema||'')}</h3><p>${esc([club.ciudad,club.provincia].filter(Boolean).join(', '))}</p><div>${(club.disciplinas||[]).map(x=>`<b>${esc(x)}</b>`).join('')}</div><small>${t('marketing.gateway.directory.demoBody')}</small></div>`,actions:`<button class="btn btn-primary" id="close-demo-club">${t('marketing.gateway.directory.understood')}</button>`});
  wrap.querySelector('#close-demo-club')?.addEventListener('click',closeModal);
}

async function openMemberClubLink(club,{onBack,onSelect,onAdminAccess}){
  if(!globalAuthenticated()){
    toast('Accede con tu cuenta KOMBAX para solicitar la vinculación con un club.','warning');
    openGlobalAuth({onBack:()=>renderClubDirectory({onBack,onSelect,onAdminAccess,mode:'member'}),onAuthenticated:()=>openMemberClubLink(club,{onBack,onSelect,onAdminAccess})});
    return;
  }
  const clubId=club.club_id||club.id;
  if(!clubId){toast('Este club todavía no admite solicitudes desde KOMBAX.','warning');return;}
  try{
    const [pending,memberships,ownLinks]=await Promise.all([repos.kombaxMemberships.pending(),repos.kombaxMemberships.active(),repos.kombaxMemberships.myLinkRequests().catch(()=>null)]);
    const activeRows=(Array.isArray(memberships)?memberships:[]).filter(row=>String(row.club_id)===String(clubId)&&row.estado==='activo');
    const participantLinked=activeRows.some(row=>row.modo==='alumno');
    const familyLinked=activeRows.some(row=>row.modo==='tutor');
    const match=participantLinked?null:(Array.isArray(pending)?pending:[]).find(row=>String(row.club_id)===String(clubId));
    if(match){
      confirmDialog('Vincular mi ficha existente',`Hemos encontrado una ficha en ${club.nombre} asociada a tu correo confirmado. El club debe verificar y aprobar la vinculación. No crearemos otra ficha.`,async()=>{
        const result=await repos.kombaxMemberships.requestClaim(match.socio_id);
        toast(result?.already_linked?'Esta ficha ya está vinculada a tu cuenta.':result?.already_pending?'Ya existe una solicitud pendiente para esta ficha.':'Solicitud de vinculación enviada para revisión del club.');
      },{confirmText:'Solicitar vinculación'});
      return;
    }
    const pendingLink=Array.isArray(ownLinks)?ownLinks.find(row=>String(row.club_id)===String(clubId)&&row.estado==='abierta'):null;
    if(pendingLink){
      openDetail({title:'Solicitud de vinculación pendiente',subtitle:club.nombre||'',body:'<p>Tu solicitud ya está registrada. El club debe revisarla antes de concederte acceso.</p>'});
      return;
    }
    const requestOptions=participantLinked
      ?[{value:'family',label:'Familiar / Tutor (otro espacio)'}]
      :[{value:'member',label:'Miembro / Practicante'},{value:'family',label:'Familiar / Tutor'}];
    openForm({
      title:participantLinked?`Añadir mi espacio familiar en ${club.nombre}`:`Solicitar vinculación con ${club.nombre}`,
      subtitle:participantLinked
        ?'Tu acceso como participante ya está aprobado. Puedes solicitar también un vínculo familiar para gestionar a tus hijos, sin otra cuenta.'
        :familyLinked?'Tu relación familiar sigue activa. También puedes solicitar acceso como participante desde esta cuenta.':'No necesitas código. El club revisará tu solicitud antes de darte acceso. Si ya existe tu ficha, se vinculará sin duplicarla.',
      fields:[
        {name:'request_kind',label:'Quiero vincularme como',type:'select',required:true,value:requestOptions[0].value,options:requestOptions},
        {name:'mensaje',label:'Mensaje para el club',type:'textarea',rows:4,required:true,full:true,value:participantLinked?'Ya participo en el club y solicito también acceso como padre, madre o tutor. Por favor, revisad mi relación familiar.':'Solicito vincular mi cuenta KOMBAX con el club. Por favor, revisad y autorizad mi acceso.'}
      ],
      submitText:'Enviar solicitud al club',
      onSubmit:async values=>{
        const kind=participantLinked?'family':values.request_kind||'member';
        const result=await repos.kombaxMemberships.contactClub(clubId,values.mensaje,kind);
        if(result?.ok!==true||(!result?.thread_id&&result?.already_linked!==true))throw new Error('No se pudo confirmar la solicitud. Revisa Solicitudes antes de volver a enviarla.');
        toast(result?.already_linked?'Ya tienes el acceso de participante activo.':result?.already_pending?'Ya existe una solicitud pendiente para este club.':'Solicitud recibida. El club revisará tu vinculación; no necesitas otra cuenta ni código.');
        closeModal();
      }
    });
  }catch(error){setError(error);toast('No se pudo comprobar la vinculación. Revisa que tu correo esté confirmado.','error');}
}

export async function renderClubDirectory({onBack,onSelect,onAdminAccess,mode='manage'}){
  setAppHtml(`<main class="kombax-gateway directory-mode gateway-premium" data-kombax-view="directory">
    <div class="gateway-ambient" aria-hidden="true"><i></i><i></i><i></i></div>
    <section class="gateway-directory premium-surface">
      <div class="gateway-directory-top"><button class="gateway-icon-button" id="directory-back" type="button" aria-label="${t('marketing.gateway.actions.back')}">${icon('chevronLeft',{size:22})}</button>${mark({compact:true})}<span class="gateway-directory-step">${t('marketing.gateway.directory.access')}</span></div>
      <header><span class="gateway-eyebrow">${t('marketing.gateway.directory.eyebrow')}</span><h1>${t('marketing.gateway.directory.title')}</h1><p>${t('marketing.gateway.directory.lead')}</p></header>

      <div class="directory-search">
        <label class="directory-search-field"><span>${icon('search',{size:20})}</span><input id="club-search" type="search" autocomplete="off" placeholder="${esc(t('marketing.gateway.directory.placeholder'))}" aria-label="${esc(t('marketing.gateway.directory.searchAria'))}"></label>
        <button class="btn btn-primary" id="club-search-button" type="button">${icon('search',{size:17})} ${t('marketing.gateway.directory.search')}</button>
        <button class="btn btn-ghost" id="club-link-button" type="button">${icon('qr',{size:17})} ${t('marketing.gateway.directory.openQr')}</button>
      </div>
      <div class="directory-meta"><span><b class="live-dot"></b> ${t('marketing.gateway.directory.directory')}</span><span>${t('marketing.gateway.directory.selectClub')}</span></div>
      <div class="kx-club-onboarding-cta"><div><strong>${mode==='member'?'¿Tu club aún no aparece?':t('marketing.gateway.directory.notYet')}</strong><span>${mode==='member'?'Puedes invitarlo a KOMBAX y solicitar después tu vinculación.':t('marketing.gateway.directory.notYetBody')}</span></div><button class="btn btn-ghost" id="club-register-new" type="button">${mode==='member'?'Invitar a mi club':t('marketing.gateway.directory.knowClub')}</button></div>
      <div id="club-directory-results" class="club-directory-results"><div class="gateway-skeleton"><i></i><i></i><i></i></div></div>

    </section>
  </main>`);
  document.getElementById('directory-back')?.addEventListener('click',onBack);
  document.getElementById('club-directory-manage')?.addEventListener('click',()=>renderClubDirectory({onBack,onSelect,onAdminAccess,mode:'manage'}));
  document.getElementById('club-directory-member')?.addEventListener('click',()=>renderClubDirectory({onBack,onSelect,onAdminAccess,mode:'member'}));
  document.getElementById('club-register-new')?.addEventListener('click',()=>{
    if(mode!=='member'){renderIdentityPresentation('club',{onBack:()=>renderClubDirectory({onBack,onSelect,onAdminAccess})});return;}
    openForm({title:'Invitar a mi club',subtitle:'Prepararemos un correo para que tú mismo se lo envíes al club.',fields:[{name:'email',label:'Correo del club',type:'email',required:true},{name:'nombre',label:'Nombre del club',required:true}],submitText:'Preparar invitación',onSubmit:async values=>{const subject='Invitación a KOMBAX para mi club',body=`Hola, ${values.nombre}. Me gustaría vincular mi cuenta con vuestro club en KOMBAX. Podéis conocer la plataforma y solicitar vuestro perfil público gratuito en ${window.UW_CONFIG?.release?.webUrl||'https://kombax.es'}.`;window.location.href=`mailto:${encodeURIComponent(values.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;closeModal();}});
  });
  bindHiddenAdminTrigger(onAdminAccess);
  const input=document.getElementById('club-search'),box=document.getElementById('club-directory-results');
  const load=async()=>{box.innerHTML='<div class="gateway-skeleton"><i></i><i></i><i></i></div>';try{const clubs=await searchClubs(input.value);box.innerHTML=clubs.length?clubs.map(c=>`<button class="club-directory-card ${esc(themeDefinition(c.theme_id).className)} ${c.demo?'is-demo':'is-real'}" type="button" data-slug="${esc(c.slug)}"><span class="club-directory-logo">${c.logo_url?`<img src="${esc(c.logo_url)}" alt="">`:esc(String(c.nombre||'K').slice(0,2).toUpperCase())}</span><span class="club-directory-copy"><span class="club-card-heading"><strong>${esc(c.nombre)}</strong>${c.demo?`<b>${t('marketing.gateway.directory.example')}</b>`:`<b class="real-club">${t('marketing.gateway.directory.available')}</b>`}</span><small>${esc([c.ciudad,c.provincia].filter(Boolean).join(' · ')||c.lema||'')}</small><em>${esc((c.disciplinas||[]).join(' · '))}</em></span><span class="club-directory-arrow">${icon('chevronRight',{size:20})}</span></button>`).join(''):`<div class="empty premium-empty"><strong>${t('marketing.gateway.directory.noResults')}</strong><p>${t('marketing.gateway.directory.noResultsBody')}</p></div>`;box.querySelectorAll('[data-slug]').forEach(button=>button.addEventListener('click',()=>{const club=clubs.find(c=>c.slug===button.dataset.slug);if(club?.demo)demoDetail(club);else if(club){if(typeof onSelect==='function')onSelect(club);else if(mode==='member')openMemberClubLink(club,{onBack,onSelect,onAdminAccess});else window.dispatchEvent(new CustomEvent('kx-club-entry',{detail:club}));}}));}catch(error){box.innerHTML=`<div class="empty premium-empty"><strong>${t('marketing.gateway.directory.loadError')}</strong><p>${t('marketing.gateway.directory.loadErrorBody')}</p><button class="btn btn-ghost btn-sm" id="directory-retry" type="button">${t('marketing.gateway.directory.retry')}</button></div>`;document.getElementById('directory-retry')?.addEventListener('click',load);setError(error);}};
  document.getElementById('club-search-button')?.addEventListener('click',load);input.addEventListener('keydown',e=>{if(e.key==='Enter')load();});
  document.getElementById('club-link-button')?.addEventListener('click',()=>openForm({title:t('marketing.gateway.directory.qrTitle'),subtitle:t('marketing.gateway.directory.qrSubtitle'),fields:[{name:'value',label:t('marketing.gateway.directory.qrField'),required:true}],submitText:t('marketing.gateway.directory.locate'),onSubmit:async v=>{let slug=String(v.value||'').trim().toLowerCase();try{const url=new URL(slug,location.href);slug=url.searchParams.get('club')||url.pathname.split('/').filter(Boolean).pop()||slug;}catch{}slug=slug.replace(/[^a-z0-9-]/g,'');const clubs=await searchClubs(slug),club=clubs.find(c=>c.slug===slug);if(!club)throw new Error(t('marketing.gateway.directory.notFound'));if(club.demo){closeModal();demoDetail(club);}else if(typeof onSelect==='function')onSelect(club);else window.dispatchEvent(new CustomEvent('kx-club-entry',{detail:club}));}}));
  await load();
}

export async function openMyAccount({onBack,direct=false,openProfilePicker=false,section=null}={}){
  if(!state.session?.id){openGlobalAuth({onBack,mode:'login'});return;}
  if(state.session.support_mode)return;
  const previous=state.session,oldRoute=state.route;
  const back=direct&&previous.club?.slug?async()=>{
    try{
      await backend.switchClub(previous.club.slug,{role:previous.rol});
      location.hash=/^[a-z0-9-]+$/.test(String(oldRoute||''))?oldRoute:'workspace';
      location.reload();
    }catch(error){setError(error);}
  }:onBack;
  try{
    if(state.session.scope!=='kombax')await backend.switchGlobal();
    if(direct)return renderDirectProfileHub({onBack:back,openProfilePicker,section,previousSpace:previous.club_id?`club:${previous.club_id}:${previous.rol||''}`:null});
    await renderGlobalHome({onBack});
  }catch(error){setError(error);}
}

function globalAuthenticated(){return state.session?.scope==='kombax'&&Boolean(state.session?.id);}
const PILOT_PENDING_KEY='kombax_pending_pilot_club';
function pilotPending(){
  try{return localStorage.getItem(PILOT_PENDING_KEY)==='1'||sessionStorage.getItem(PILOT_PENDING_KEY)==='1';}catch{return false;}
}
function setPilotPending(){
  try{localStorage.setItem(PILOT_PENDING_KEY,'1');sessionStorage.setItem(PILOT_PENDING_KEY,'1');}catch{}
}
function clearPilotPending(){
  try{localStorage.removeItem(PILOT_PENDING_KEY);sessionStorage.removeItem(PILOT_PENDING_KEY);}catch{}
}

async function hydratePilotClubEntry({onBack}={}){
  const host=document.getElementById('gateway-pilot-entry');if(!host)return;
  let pilot;try{pilot=await repos.pilot.window();}catch{return;}
  if(!pilot?.open||Number(pilot?.slots_remaining||0)<=0){host.hidden=true;host.innerHTML='';return;}
  host.hidden=false;
  host.innerHTML=`<button type="button" class="gateway-path kx-pilot-club-path" id="gateway-pilot-club"><span class="gateway-path-icon">${featureIcon('club',{size:54})}</span><span class="gateway-path-copy"><em>VENTANA TEMPORAL · ${metricPilotSlots(pilot)}</em><strong>Alta como Club Piloto</strong><small>Alta directa sin código de invitación. El Club se activa como Premium para el piloto y continúa después como Club fundador.</small></span><span class="gateway-path-arrow">${icon('arrowUpRight',{size:22})}</span></button>`;
  host.querySelector('#gateway-pilot-club')?.addEventListener('click',()=>openPilotClubActivation({onBack}));
}

function metricPilotSlots(pilot){const remaining=Math.max(0,Number(pilot?.slots_remaining||0));return `${remaining} ${remaining===1?'plaza disponible':'plazas disponibles'}`;}

function pilotAuthChoice({onBack}={}){
  setPilotPending();
  const {wrap}=openDetail({title:'Alta Club Piloto',subtitle:'Alta directa durante la ventana temporal del piloto.',width:'640px',body:'<div class="gateway-auth-explain"><strong>No necesitas código de invitación</strong><p>Crea o utiliza tu cuenta KOMBAX. Tras confirmar el correo, completarás los datos básicos y, mientras la ventana tenga plazas, el sistema activará directamente el Club Piloto Premium.</p></div>',actions:'<button class="btn btn-primary" id="kx-pilot-login">Ya tengo cuenta</button><button class="btn btn-ghost" id="kx-pilot-register">Crear cuenta KOMBAX</button>'});
  wrap.querySelector('#kx-pilot-login')?.addEventListener('click',()=>openGlobalAuth({onBack,pendingType:'club',mode:'login',onAuthenticated:()=>openPilotClubActivation({onBack})}));
  wrap.querySelector('#kx-pilot-register')?.addEventListener('click',()=>openGlobalAuth({onBack,pendingType:'club',mode:'register',onAuthenticated:()=>openPilotClubActivation({onBack})}));
}

async function openPilotClubActivation({onBack}={}){
  let pilot;try{pilot=await repos.pilot.window();}catch(error){setError(error);return;}
  if(!pilot?.open||Number(pilot?.slots_remaining||0)<=0){clearPilotPending();toast('La ventana de alta Club Piloto está cerrada o ya no quedan plazas.','warning');return;}
  if(!globalAuthenticated()){pilotAuthChoice({onBack});return;}
  if(state.session?.platform_legal_required===true){setPilotPending();toast('Revisa primero las Condiciones y la Política de Privacidad de KOMBAX.','warning');renderDirectProfileHub({onBack,pendingType:'club'});return;}
  openForm({
    title:'Alta Club Piloto',subtitle:'Alta directa · sin código de invitación · Premium piloto · sin documentación inicial.',width:'820px',
    fields:[
      {name:'nombre_publico',label:'Nombre del Club',required:true,minLength:2,maxLength:160,full:true},
      {name:'lema',label:'Lema público',maxLength:180},
      {name:'descripcion',label:'Presentación pública',type:'textarea',rows:4,maxLength:1200,full:true},
      {name:'ubicacion',label:'Ubicación pública · opcional',help:'Puedes completarla después desde el perfil del Club.'},{name:'ciudad',label:'Ciudad'},
      {name:'provincia',label:'Provincia / región'},{name:'pais',label:'País',value:'España'},
      {name:'disciplinas',label:'Disciplinas · opcional',full:true,help:'Separadas por comas; máximo 12. Puedes configurarlas después.'},
      {name:'telefono',label:'Teléfono de contacto del Club · opcional',help:'Puedes completarlo después.'},
      {name:'web_publica',label:'Web pública HTTPS',type:'url',full:true},{name:'instagram',label:'Instagram público',full:true,placeholder:'@username · https://www.instagram.com/username/'},
      {name:'declaration',label:'Confirmo que los datos introducidos son correctos y que solicito activar este Club en el programa piloto KOMBAX',type:'checkbox',required:true,value:false,full:true}
    ],
    submitText:'Activar Club Piloto',
    onSubmit:async v=>{
      if(!v.declaration)throw new Error('Debes confirmar que los datos del Club son correctos.');
      const disciplinas=String(v.disciplinas||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,12);
      const result=await repos.pilot.activateClub({...v,disciplinas,declaration:true});
      clearPilotPending();sessionStorage.removeItem('kombax_pending_profile_type');
      await backend.restore().catch(()=>null);closeModal();toast('Club Piloto activado. Premium piloto y vinculación de miembros disponibles.');
      await renderDirectProfileHub({onBack});
      return result;
    }
  });
}

export function openGlobalAuth({onBack,pendingType='',mode='login',onAuthenticated=null,prefillEmail='',entryMessage='',onEmailConfirmation=null,onDismiss=null,destination='direct'}={}){
  if(mode==='register'){
    const registerModal=openForm({usageHelpInitial:true,
      title:t('marketing.gateway.auth.registerTitle'),subtitle:entryMessage||t('marketing.accountAccess.freeNote'),
      width:'720px',
      fields:[
        {name:'nombre',label:t('marketing.gateway.auth.firstName'),required:true},{name:'apellidos',label:t('marketing.gateway.auth.lastName'),required:true},
        {name:'email',label:'Email',type:'email',required:true},{name:'password',label:t('marketing.gateway.auth.password'),type:'password',required:true,help:t('marketing.gateway.auth.passwordHelp')},
        {name:'fecha_nacimiento',label:'Fecha de nacimiento',type:'date',required:true,full:true,help:'Se usa de forma privada para verificar los requisitos de edad de KOMBAX.'},
        {name:'terms',label:platformLegalNoticeLabels()[5],type:'checkbox',value:false,required:true,full:true},
        {name:'privacy',label:platformLegalNoticeLabels()[6],type:'checkbox',value:false,required:true,full:true}
      ],
      submitText:t('marketing.gateway.auth.create'),
      onSubmit:async v=>{
        const birth=validateBirthDate(v.fecha_nacimiento,{minAge:16,minimumMessage:'La cuenta KOMBAX independiente está disponible a partir de los 16 años. Si eres menor, utiliza el acceso familiar/tutor.'});
        if(!v.terms||!v.privacy)throw new Error(t('marketing.gateway.auth.legalError'));
        if(String(v.password||'').length<8)throw new Error(t('marketing.gateway.auth.passwordError'));
        const result=await backend.registerGlobalAccount({...v,fecha_nacimiento:birth.value,accountType:pendingType});
        activeAccountPolicy=null;
        if(result.confirmationRequired){
          sessionStorage.setItem('kombax_pending_profile_type',pendingType||'');
          toast(t('marketing.gateway.auth.confirmationToast'));
          if(onEmailConfirmation)onEmailConfirmation();else renderDirectProfiles({onBack});
          return;
        }
        toast(t('marketing.gateway.auth.createdToast'));
        setTimeout(()=>Promise.resolve(onAuthenticated?onAuthenticated():finishAccountEntry({onBack,pendingType,destination})).catch(setError),350);
      }
    });
    if(onDismiss)for(const button of registerModal.wrap.querySelectorAll('#modal-close,#modal-cancel,#modal-back'))button.addEventListener('click',onDismiss);
    mountPlatformLegalNotice(registerModal.form);
    return;
  }
  const authModal=openForm({usageHelpInitial:true,
    title:t('marketing.accountAccess.login'),subtitle:entryMessage||t('marketing.gateway.auth.loginSubtitle'),
    fields:[
      {name:'email',label:'Email',type:'email',required:true,value:prefillEmail},
      {name:'password',label:t('marketing.gateway.auth.password'),type:'password',required:true},
      ...(!pendingType&&!onAuthenticated?[{name:'entry_destination',label:'¿Dónde quieres entrar?',type:'select',required:true,value:destination,options:[{value:'direct',label:'Entrar a un perfil o club'},{value:'explore',label:t('marketing.gateway.actions.continueSpectator')},{value:'account',label:'Gestionar mi cuenta e identidades'}],help:'Si tienes varios espacios, podrás elegir cuál abrir. Esta elección no modifica tus perfiles ni tus permisos.',full:true}]:[])
    ],
    submitText:t('marketing.gateway.auth.enter'),
    onSubmit:async v=>{await backend.signInGlobal(v.email,v.password);activeAccountPolicy=null;toast(t('marketing.gateway.auth.sessionStarted'));setTimeout(async()=>{try{if(onAuthenticated)await onAuthenticated();else{const continuation=readConfirmedStudentInvitation(client.session?.user);if(continuation){await renderDirectProfileHub({onBack});window.dispatchEvent(new Event('kx-global-password-login'));}else await finishAccountEntry({onBack,destination:v.entry_destination||'direct',pendingType:pendingType||sessionStorage.getItem('kombax_pending_profile_type')||''});}}catch(error){setError(error);}},350);}
  });
  if(onDismiss)for(const button of authModal.wrap.querySelectorAll('#modal-close,#modal-cancel,#modal-back'))button.addEventListener('click',onDismiss);
  const recover=document.createElement('button');recover.type='button';recover.className='btn btn-ghost';recover.textContent=t('marketing.gateway.auth.forgotPassword');
  recover.addEventListener('click',()=>openPasswordRecovery({prefillEmail:authModal.form.elements.email?.value||'',onComplete:email=>openGlobalAuth({onBack,pendingType,mode:'login',onAuthenticated,prefillEmail:email,entryMessage,onEmailConfirmation,onDismiss,destination})}));
  authModal.form.querySelector('.modal-actions')?.prepend(recover);
  const register=document.createElement('button');register.type='button';register.className='btn btn-ghost';register.textContent=t('marketing.accountAccess.register');
  register.addEventListener('click',()=>openGlobalAuth({onBack,pendingType,mode:'register',onAuthenticated,entryMessage,onEmailConfirmation,onDismiss,destination}));
  authModal.form.querySelector('.modal-actions')?.prepend(register);
}

function authChoice({onBack,pendingType='',destination='direct'}) {
  const type=TYPE_LABEL[pendingType]||(pendingType?t('marketing.gateway.auth.profileFallback'):t('marketing.gateway.auth.spectator'));
  const {wrap}=openDetail({
    title:pendingType?t('marketing.gateway.auth.continueAs',{type}):t('marketing.gateway.auth.accountTitle'),
    subtitle:pendingType?t('marketing.gateway.auth.profileAccountSubtitle'):t('marketing.gateway.auth.freeAccountSubtitle'),
    width:'620px',
    body:pendingType?`<div class="gateway-auth-explain"><strong>${t('marketing.gateway.auth.notVerifiedTitle')}</strong><p>${t('marketing.gateway.auth.notVerifiedBody')}</p></div>`:`<div class="gateway-auth-explain"><strong>${t('marketing.gateway.auth.spectatorStartsTitle')}</strong><p>${t('marketing.gateway.auth.spectatorStartsBody')}</p></div>`,
    actions:`<button class="btn btn-primary" id="kx-auth-login">${t('marketing.gateway.auth.haveAccount')}</button><button class="btn btn-ghost" id="kx-auth-register">${t('marketing.gateway.auth.createKombax')}</button>`
  });
  wrap.querySelector('#kx-auth-login')?.addEventListener('click',()=>openGlobalAuth({onBack,pendingType,mode:'login',destination}));
  wrap.querySelector('#kx-auth-register')?.addEventListener('click',()=>openGlobalAuth({onBack,pendingType,mode:'register',destination}));
}

function profileFields(type,profile={},memberProfiles=[]){
  const fields=[
    {name:'nombre_publico',label:type==='marca'?'Nombre oficial':type==='federacion'?'Nombre institucional':'Nombre público',required:true,minLength:2,maxLength:160,full:true,value:profile.nombre_publico||''},
    {name:'descripcion',label:'Presentación pública',type:'textarea',rows:5,maxLength:1600,full:true,value:profile.descripcion||'',help:'No incluyas teléfono, email, domicilio, fecha de nacimiento ni documentación privada.'},
    {name:'ubicacion',label:'Ubicación pública',value:profile.ubicacion||''},
    {name:'disciplinas',label:'Disciplinas',value:(profile.disciplinas||[]).join(', '),help:'Separadas por comas; máximo 12.'},
    {name:'categoria',label:type==='competidor'?'Categoría / nivel':'Especialidad / categoría',value:profile.categoria||''},
    {name:'club_declarado',label:type==='competidor'?'Club deportivo declarado':'Entidad o vínculo principal',value:profile.club_declarado||''},
    {name:'web_publica',label:'Web pública HTTPS',type:'url',full:true,value:profile.web_publica||''}
  ];
  if(type==='competidor'&&memberProfiles.length)fields.splice(2,0,{name:'miembro_social_id',label:'Mi perfil de Miembro',type:'select',required:true,value:memberProfiles.find(x=>String(x.identidad_social_id||'')===String(profile.origen_identidad_social_id||''))?.id||memberProfiles[0].id,options:memberProfiles.map(x=>({value:x.id,label:`Convertir ${x.nombre_publico} en Competidor (conserva Social)`})),full:true,help:'KOMBAX conservará tu perfil Social, publicaciones y Mi red al activar Competidor.'});
  if(type==='profesional'){
    fields.splice(1,0,{name:'fecha_nacimiento',label:'Fecha de nacimiento · privada',type:'date',required:!profile.id,value:'',help:'Perfil Profesional: alta autónoma 18+. Nunca se muestra públicamente.'});
    fields.splice(2,0,{name:'especialidad_principal',label:'Especialidad principal · opcional',type:'select',value:profile.profesional_especialidad_principal||'',options:[{value:'',label:'Completar más adelante'},...PROFESSIONAL_SPECIALTIES.map(x=>({value:x.code,label:x.name}))],full:true,help:'El Perfil Social puede crearse primero. La especialidad será necesaria cuando actives capacidades profesionales verificadas.'});
    fields.splice(3,0,{name:'especialidades_secundarias',label:'Especialidades secundarias',value:(profile.profesional_especialidades_secundarias||[]).join(', '),full:true,help:'Opcional. Usa códigos separados por comas; máximo 4 y nunca repitas la principal.'});
  }
  if(type==='espectador'){
    fields.splice(1,0,{name:'fecha_nacimiento',label:'Fecha de nacimiento · privada',type:'date',required:!profile.id,value:'',help:'Espectador: alta autónoma 16+. Perfil público básico, sin álbum ni publicación Social.'});
  }
  return fields;
}

function applicationFields(type,profile=null,application=null){
  const data=application?.datos_publicos||{};
  const verify=application?.datos_verificacion||{};
  const fields=[{name:'nombre_publico',label:type==='club'?'Nombre del club':`Nombre público de ${TYPE_LABEL[type]||type}`,required:true,minLength:2,maxLength:160,full:true,value:application?.nombre_publico||profile?.nombre_publico||''}];
  if(type==='competidor')fields.push(
    {name:'ubicacion',label:'Ubicación pública',value:data.ubicacion||profile?.ubicacion||''},
    {name:'disciplinas',label:'Disciplina(s)',required:true,value:Array.isArray(data.disciplinas)?data.disciplinas.join(', '):(profile?.disciplinas||[]).join(', ')},
    {name:'categoria',label:'Categoría / nivel',value:data.categoria||profile?.categoria||''},
    {name:'club_declarado',label:'Club',value:data.club_declarado||profile?.club_declarado||''},
    {name:'nombre_legal',label:'Nombre legal · privado',required:true,value:verify.nombre_legal||''},
    {name:'fecha_nacimiento',label:'Fecha de nacimiento · privada',type:'date',value:verify.fecha_nacimiento||'',help:profile?.origen_identidad_social_id?'Si vienes de un Club, prevalece la edad verificada por el Club.':'Alta autónoma de Competidor: 16+.'},
    {name:'email',label:'Email de verificación · privado',type:'email',required:true,value:verify.email||''}
  );
  if(type==='marca')fields.push(
    {name:'categoria',label:'Categoría comercial',required:true,value:data.categoria||profile?.categoria||''},
    {name:'web_publica',label:'Web corporativa HTTPS',type:'url',required:true,value:data.web_publica||profile?.web_publica||''},
    {name:'razon_social',label:'Razón social · privada',required:true,value:verify.razon_social||''},
    {name:'tax_id',label:'CIF / VAT · privado',value:verify.tax_id||''},
    {name:'email_corporativo',label:'Email corporativo · privado',type:'email',required:true,value:verify.email_corporativo||''},
    {name:'responsable',label:'Responsable autorizado',required:true,value:verify.responsable||''},
    {name:'rol_responsable',label:'Cargo',required:true,value:verify.rol_responsable||''}
  );
  if(type==='federacion')fields.push(
    {name:'pais',label:'País',required:true,value:data.pais||''},{name:'territorio',label:'Territorio / ámbito',required:true,value:data.territorio||profile?.ubicacion||''},
    {name:'disciplinas',label:'Disciplina(s)',required:true,value:Array.isArray(data.disciplinas)?data.disciplinas.join(', '):(profile?.disciplinas||[]).join(', ')},
    {name:'web_publica',label:'Web institucional HTTPS',type:'url',required:true,value:data.web_publica||profile?.web_publica||''},
    {name:'nombre_legal',label:'Nombre legal de la entidad · privado',required:true,value:verify.nombre_legal||''},
    {name:'email_oficial',label:'Email oficial · privado',type:'email',required:true,value:verify.email_oficial||''},
    {name:'registro_entidad',label:'Registro / número oficial · privado',required:true,value:verify.registro_entidad||''},
    {name:'responsable',label:'Representante autorizado',required:true,value:verify.responsable||''},{name:'rol_responsable',label:'Cargo',required:true,value:verify.rol_responsable||''}
  );
  if(type==='marca'||type==='federacion'){
    const selected=selectedCommercialPlan(type);
    fields.push(
      {name:'plan_codigo',label:'Plan opcional',type:'select',value:verify.plan_codigo||selected.plan_code||'',options:[{value:'',label:'Solo identidad pública gratuita'},...commercialPlanOptions(type)],full:true,help:'Puedes solicitar la identidad pública sin plan. La verificación no realiza ningún cobro ni activa funciones de pago.'},
      {name:'billing_cycle',label:'Modalidad si eliges un plan',type:'select',value:verify.billing_cycle||selected.billing_cycle||'monthly',options:[{value:'monthly',label:'Mensual'},{value:'annual',label:'Anual'}],full:true}
    );
  }
  if(type==='profesional')fields.push(
    {name:'especialidad_principal',label:'Especialidad profesional',type:'select',required:true,value:data.especialidad_principal||profile?.profesional_especialidad_principal||'entrenador',options:PROFESSIONAL_SPECIALTIES.map(x=>({value:x.code,label:x.name})),full:true},
    {name:'especialidades_secundarias',label:'Especialidades secundarias',value:Array.isArray(data.especialidades_secundarias)?data.especialidades_secundarias.join(', '):(profile?.profesional_especialidades_secundarias||[]).join(', '),full:true},
    {name:'nombre_legal',label:'Nombre legal · privado',required:true,value:verify.nombre_legal||''},
    {name:'fecha_nacimiento',label:'Fecha de nacimiento · privada',type:'date',value:verify.fecha_nacimiento||'',help:'Debe acreditar 18+; si ya se validó en el perfil puede dejarse sin cambios.'},
    {name:'email',label:'Email profesional · privado',type:'email',required:true,value:verify.email||''}
  );
  if(type==='club')fields.push(
    {name:'lema',label:'Lema público',maxLength:180,value:data.lema||''},{name:'descripcion',label:'Presentación pública',type:'textarea',rows:4,maxLength:1200,full:true,value:data.descripcion||'',help:'Será la presentación inicial del perfil público del Club.'},
    {name:'ubicacion',label:'Ubicación pública',required:true,value:data.ubicacion||''},{name:'ciudad',label:'Ciudad',value:data.ciudad||''},{name:'provincia',label:'Provincia / región',value:data.provincia||''},{name:'pais',label:'País',required:true,value:data.pais||'España'},
    {name:'disciplinas',label:'Disciplina(s)',required:true,value:Array.isArray(data.disciplinas)?data.disciplinas.join(', '):String(data.disciplinas||''),help:'Separadas por comas; máximo 12.'},
    {name:'web_publica',label:'Web HTTPS',type:'url',value:data.web_publica||''},{name:'instagram',label:'Instagram público',value:data.instagram||''},{name:'tiktok',label:'TikTok público',value:data.tiktok||''},{name:'youtube',label:'YouTube público',value:data.youtube||''},
    {name:'forma_entidad',label:'Tipo de club / entidad · privado',type:'select',value:verify.forma_entidad||'club_deportivo',options:[{value:'club_deportivo',label:'Club deportivo'},{value:'asociacion',label:'Asociación'},{value:'autonomo',label:'Profesional / autónomo'},{value:'gimnasio',label:'Gimnasio / centro deportivo'},{value:'escuela',label:'Escuela deportiva'},{value:'otro',label:'Otro'}]},
    {name:'nombre_legal',label:'Nombre legal · privado',required:true,value:verify.nombre_legal||''},{name:'cif',label:'CIF / identificación fiscal · privado',value:verify.cif||verify.tax_id||'',help:'Opcional en la verificación inicial. No todos los clubes operan con la misma forma jurídica.'},
    {name:'email_oficial',label:'Email oficial · privado',type:'email',required:true,value:verify.email_oficial||''},{name:'telefono',label:'Teléfono oficial · privado',required:true,value:verify.telefono||''},{name:'direccion',label:'Dirección administrativa o zona de actividad · privada',value:verify.direccion||'',full:true,help:'Puede ser la dirección del centro o una referencia de zona. La ubicación pública ya identifica la población.'},
    {name:'responsable',label:'Responsable del club',required:true,value:verify.responsable||''},{name:'rol_responsable',label:'Cargo / relación con el club',required:true,value:verify.rol_responsable||''},
    {name:'plan_codigo',label:'Plan opcional',type:'select',value:verify.plan_codigo||selectedCommercialPlan('club').plan_code||'',options:[{value:'',label:'Solo perfil público gratuito'},...commercialPlanOptions('club')],full:true,help:'Puedes solicitar el perfil público sin contratar la gestión privada. La verificación del Club no realiza ningún cobro.'},
    {name:'billing_cycle',label:'Modalidad si eliges un plan',type:'select',value:verify.billing_cycle||selectedCommercialPlan('club').billing_cycle||'monthly',options:[{value:'monthly',label:'Mensual'},{value:'annual',label:'Anual'}],full:true}
  );
  if(type==='club')fields.push({name:'tipo_acreditacion',label:'Tipo de acreditación',type:'select',required:true,value:'Documento del club / centro',options:[{value:'Licencia / acreditación federativa',label:'Licencia / acreditación federativa'},{value:'Registro de club o asociación',label:'Registro de club o asociación'},{value:'Documento fiscal o legal',label:'Documento fiscal o legal'},{value:'Documento del club / centro',label:'Documento del club / centro'},{value:'Otro documento acreditativo',label:'Otro documento acreditativo'}],full:true});
  const mediaVerification=type==='media';
  fields.push(
    {name:'evidencia',label:type==='club'?'Cómo podemos comprobar que el club existe y que puedes representarlo':mediaVerification?'Portfolio / referencias / actividad verificable':'Cómo podemos verificar esta identidad',type:'textarea',rows:4,maxLength:1200,required:true,full:true,value:verify.evidencia||'',help:type==='club'?'Indica web, red social oficial, federación, registro, centro deportivo u otra referencia contrastable. Estos datos son privados.':mediaVerification?'Indica portfolio, web, perfiles públicos, trabajos, acreditaciones o referencias suficientes para revisar tu actividad. Estos datos no se publican automáticamente.':'Describe fuentes verificables. KOMBAX no publica estos datos.'},
    {name:'documento',label:type==='club'?'Documento acreditativo privado':mediaVerification?'Documento adicional · opcional':'Documento acreditativo',type:'file',accept:'.pdf,image/jpeg,image/png,image/webp',required:!mediaVerification&&!application,full:true,help:type==='club'?'Necesario para enviar una solicitud nueva. Puede ser una licencia, registro, documento del centro u otra acreditación razonable; no tiene que ser documentación empresarial compleja. PDF/JPG/PNG/WEBP, máximo 15 MB.':mediaVerification?'Opcional. Úsalo si ayuda a acreditar tu actividad; KOMBAX puede solicitar información adicional durante la revisión. PDF/JPG/PNG/WEBP, máximo 15 MB.':'Es obligatorio disponer de al menos un documento antes del envío. PDF/JPG/PNG/WEBP, máximo 15 MB; almacenamiento privado.'},
    {name:'declaration',label:'Declaro que la información es correcta y que estoy autorizado para representar esta identidad',type:'checkbox',value:application?.declaracion_aceptada===true,required:true,full:true}
  );
  return fields;
}

async function saveAndSubmitApplication(type,{profile=null,application=null,onBack}={}){
  if(!profile&&!application&&!requireProfileChoice(type))return;
  let draftId=application?.id||null,uploadedFileKey=null,uploadedDraftId=null;
  let activeDocuments=null;
  const refreshDocumentCount=async()=>{
    if(!draftId)return;
    try{const status=await repos.kombaxProfiles.applicationDocumentStatus(draftId);if(Number.isInteger(status?.active_documents))activeDocuments=status.active_documents;}catch{}
  };
  await refreshDocumentCount();
  const fields=applicationFields(type,profile,application);
  const documentField=fields.find(field=>field.name==='documento');
  const documentStatusText=()=>activeDocuments===null?'':activeDocuments>0?'Documento acreditativo guardado. No es necesario volver a adjuntarlo.':'No hay documentos acreditativos guardados.';
  if(documentField&&activeDocuments!==null){
    documentField.required=type!=='media'&&activeDocuments===0;
    documentField.help=[documentStatusText(),documentField.help].filter(Boolean).join(' ');
  }
  openForm({
    title:application?.estado==='needs_information'?'Completar solicitud':`Solicitar perfil ${TYPE_LABEL[type]||type}`,
    subtitle:'La solicitud se estudia antes de conceder la identidad oficial. Pagar nunca concede la insignia automáticamente.',
    width:'900px',fields,submitText:'Guardar y enviar',
    onSubmit:async v=>{
      if(!v.declaration)throw new Error('Debes confirmar la declaración de identidad y representación.');
      const list=String(v.disciplinas||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,12);
      const datos_publicos={ubicacion:v.ubicacion||'',ciudad:v.ciudad||'',provincia:v.provincia||'',disciplinas:list,categoria:v.categoria||'',club_declarado:v.club_declarado||'',territorio:v.territorio||'',pais:v.pais||'',web_publica:v.web_publica||'',lema:v.lema||'',descripcion:v.descripcion||'',instagram:v.instagram||'',tiktok:v.tiktok||'',youtube:v.youtube||'',especialidad_principal:v.especialidad_principal||profile?.profesional_especialidad_principal||'',especialidades_secundarias:String(v.especialidades_secundarias||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,4)};
      const datos_verificacion={responsable:v.responsable||'',rol_responsable:v.rol_responsable||'',evidencia:v.evidencia||'',forma_entidad:v.forma_entidad||'',nombre_legal:v.nombre_legal||'',fecha_nacimiento:v.fecha_nacimiento||'',email:v.email||'',razon_social:v.razon_social||'',tax_id:v.tax_id||'',cif:v.cif||'',email_corporativo:v.email_corporativo||'',email_oficial:v.email_oficial||'',telefono:v.telefono||'',direccion:v.direccion||'',registro_entidad:v.registro_entidad||'',plan_codigo:commercialAudienceForType(type)?(v.plan_codigo||selectedCommercialPlan(type).plan_code||''):'',billing_cycle:commercialAudienceForType(type)?(v.billing_cycle||selectedCommercialPlan(type).billing_cycle||'monthly'):''};
      const saved=await repos.kombaxProfiles.saveApplication({solicitud_id:draftId,tipo:type,perfil_directo_id:profile?.id||null,nombre_publico:v.nombre_publico,datos_publicos,datos_verificacion,declaracion_aceptada:true});
      const row=saved?.data||saved;const id=row?.id||draftId;if(!id)throw new Error('No se pudo verificar el identificador de la solicitud guardada.');
      draftId=id;
      if(v.documento){
        const fileKey=[v.documento.name,v.documento.size,v.documento.lastModified,v.documento.type].join('|');
        if(uploadedDraftId!==id||uploadedFileKey!==fileKey){
          await repos.kombaxProfiles.uploadVerificationDocument(id,type==='club'?(v.tipo_acreditacion||'Documento acreditativo'):'acreditacion',v.documento);
          uploadedDraftId=id;uploadedFileKey=fileKey;
        }
        await refreshDocumentCount();
      }
      try{await repos.kombaxProfiles.submitApplication(id);}
      catch(error){
        // A lost response must not trigger a second submission. Reconcile with the server.
        const current=await repos.kombaxProfiles.applications().then(rows=>(Array.isArray(rows)?rows:[]).find(x=>x.id===id)).catch(()=>null);
        if(!current||!['submitted','under_review','verified'].includes(current.estado)){
          toast('Borrador guardado. Revisa los requisitos antes de reenviar.','warning');
          throw error;
        }
      }
      if(commercialAudienceForType(type))clearCommercialSelection(type);toast('Solicitud enviada a revisión KOMBAX');await renderDirectProfileHub({onBack});
    }
  });
}

function profileEditor(type,{profile=null,onBack,memberProfiles=[],onSaved=null}={}){
  if(!profile&&!requireProfileChoice(type))return;
  const editorial=type==='media'&&profile?.verificacion_estado==='verificado';
  openForm({
    usageHelpInitial:!profile,title:profile?'Editar perfil KOMBAX':`Preparar solicitud ${TYPE_LABEL[type]||type}`,
    subtitle:type==='competidor'?'Tu cuenta personal puede solicitar Competidor de forma autónoma. No necesitas un Club; si ya eres Miembro puedes conservar publicaciones y Mi red. La habilitación requiere revisión o autorización de piloto; se mantienen las condiciones de Social.':type==='espectador'?'Perfil público básico 16+. Puede usar foto y banner; no dispone de álbum ni publica en el feed Social.':type==='profesional'?'Actividad profesional 18+. La especialidad define elegibilidad; la verificación habilita capacidades sensibles.':type==='media'?'Canal, medio o creador de contenido. La verificación habilita únicamente Social, Showcase y su identidad pública.':'Primero preparas la identidad. La verificación y el servicio se activan por separado.',
    width:'840px',initial:profile||{},fields:profileFields(type,profile||{},memberProfiles).filter(f=>!editorial||['descripcion','ubicacion','web_publica'].includes(f.name)),submitText:profile?'Guardar cambios':'Guardar borrador',
    onSubmit:async v=>{
      const disciplinas=String(v.disciplinas||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,12);
      const result=editorial?await repos.kombaxProfiles.saveVerifiedMediaEditorial(profile.id,v):await repos.kombaxProfiles.saveProfile({perfil_directo_id:profile?.id||null,tipo:type,nombre_publico:v.nombre_publico,descripcion:v.descripcion||'',ubicacion:v.ubicacion||'',disciplinas,categoria:v.categoria||'',club_declarado:v.club_declarado||'',web_publica:v.web_publica||'',miembro_social_id:v.miembro_social_id||null,fecha_nacimiento:v.fecha_nacimiento||null,especialidad_principal:v.especialidad_principal||null,especialidades_secundarias:String(v.especialidades_secundarias||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,4)});
      const saved=result?.data||result;toast(profile?'Perfil actualizado':saved?.verificacion_version==='pilot-owner-authorized-fix18'?'Perfil Competidor habilitado para el piloto':'Borrador de solicitud creado');if(!profile&&saved?.id&&commercialAudienceForType(type)&&selectedCommercialPlan(type).plan_code)sessionStorage.setItem('kombax_new_profile_id',saved.id);
      if(onSaved)await onSaved();else await renderDirectProfileHub({onBack});
    }
  });
}

async function openAlbum(profile,{onBack,onChanged}={}){
  const rows=await repos.kombaxProfiles.album(profile.id);
  const spectator=profile.tipo==='espectador';
  const photos=spectator?[]:rows.filter(x=>x.tipo==='photo'&&x.estado!=='removed');
  const videos=spectator?[]:rows.filter(x=>x.tipo==='video'&&x.estado!=='removed');
  const avatar=rows.find(x=>x.tipo==='avatar'&&x.estado!=='removed');
  const banner=rows.find(x=>x.tipo==='banner'&&x.estado!=='removed');
  const mediaUrl=m=>m?backend.publicUrl('kombax-public-media',m.storage_path):'';
  const mediaPoster=m=>m?.media_presentation?.cover_storage_path?backend.publicUrl('kombax-public-media',m.media_presentation.cover_storage_path):'';
  const tile=m=>`<article class="kx-album-tile">${m.tipo==='video'?`<div class="kx-album-video-shell"><video ${mediaFrameAttrs(m.media_presentation,'album')} src="${esc(mediaUrl(m))}" ${mediaPoster(m)?`poster="${esc(mediaPoster(m))}"`:''} preload="metadata" controls playsinline></video><button type="button" class="kx-profile-media-expand" data-kx-direct-video-open="${esc(m.id)}" aria-label="Ver vídeo a pantalla completa">${icon('arrowUpRight',{size:18})}</button></div>`:`<button type="button" class="kx-album-photo-open" data-kx-direct-media-open="${esc(m.id)}" aria-label="Ver foto a pantalla completa"><img ${mediaFrameAttrs(m.media_presentation,'album')} src="${esc(mediaUrl(m))}" alt=""></button>`}<footer><span>${esc(m.tipo)}</span>${['photo','video'].includes(m.tipo)?`<button class="btn btn-ghost btn-sm" data-kx-media-frame="${esc(m.id)}">Ajustar álbum</button>`:''}${m.tipo==='video'?`<button class="btn btn-ghost btn-sm" data-kx-direct-video-cover="${esc(m.id)}">Elegir portada</button>`:''}<button class="btn btn-ghost btn-sm" data-kx-media-remove="${esc(m.id)}">Retirar</button></footer></article>`;
  const {wrap}=openDetail({
    title:spectator?`Foto y banner · ${profile.nombre_publico}`:`Álbum · ${profile.nombre_publico}`,
    subtitle:spectator?'El perfil Espectador no dispone de álbum ni de publicación Social.':`${photos.length}/10 fotos · ${videos.length}/3 vídeos · vídeo máximo 60 s`,
    width:'980px',
    body:`<div class="kx-album-hero">${avatar?`<div><img ${mediaFrameAttrs(avatar.media_presentation,'avatar').replace('class="kx-media-frame-img"','class="kx-media-frame-img kx-avatar-preview"')} src="${esc(mediaUrl(avatar))}" alt=""><button class="btn btn-ghost btn-sm" data-kx-media-frame="${esc(avatar.id)}" data-kx-frame-preset="avatar">Ajustar avatar</button></div>`:'<span class="kx-avatar-preview placeholder">KX</span>'}${banner?`<div><img ${mediaFrameAttrs(banner.media_presentation,'banner').replace('class="kx-media-frame-img"','class="kx-media-frame-img kx-banner-preview"')} src="${esc(mediaUrl(banner))}" alt=""><button class="btn btn-ghost btn-sm" data-kx-media-frame="${esc(banner.id)}" data-kx-frame-preset="banner">Ajustar banner</button></div>`:'<div class="kx-banner-preview placeholder">BANNER</div>'}</div><div class="row-actions kx-album-actions">${spectator?'':`<button class="btn btn-primary btn-sm" data-kx-upload="photo">+ Foto</button><button class="btn btn-ghost btn-sm" data-kx-upload="video">+ Vídeo</button>`}<button class="btn btn-ghost btn-sm" data-kx-upload="avatar">Avatar</button><button class="btn btn-ghost btn-sm" data-kx-upload="banner">Banner</button></div>${spectator?'<div class="premium-empty compact"><strong>Perfil Espectador</strong><p>Puedes personalizar foto y banner. El álbum y la publicación en el feed Social no están disponibles para esta identidad.</p></div>':`<div class="kx-album-grid">${[...photos,...videos].map(tile).join('')||'<div class="empty"><strong>Álbum vacío</strong><p>Las fotos y vídeos públicos aparecerán aquí.</p></div>'}</div>`}`,
    actions:'<button class="btn btn-ghost" id="kx-album-close">Cerrar</button>'
  });
  wrap.querySelector('#kx-album-close')?.addEventListener('click',closeModal);
  wrap.querySelectorAll('[data-kx-upload]').forEach(button=>button.addEventListener('click',()=>{
    const type=button.dataset.kxUpload;
    openForm({
      title:`Subir ${type==='photo'?'foto':type==='video'?'vídeo':type}`,
      subtitle:type==='video'?'El vídeo se valida antes de guardar: máximo 60 segundos en MP4/HD recomendado.':'Las imágenes se optimizan antes de almacenarse.',
      fields:[{name:'file',label:'Archivo',type:'file',required:true,accept:type==='video'?'video/mp4,video/webm,video/quicktime':'image/jpeg,image/png,image/webp',full:true}],
      submitText:'Subir',
      onSubmit:async v=>{await repos.kombaxProfiles.uploadMedia(profile.id,type,v.file);toast('Multimedia guardada');await onChanged?.();setTimeout(()=>openAlbum(profile,{onBack,onChanged}).catch(setError),350);}
    });
  }));
  wrap.querySelectorAll('[data-kx-direct-media-open]').forEach(button=>button.addEventListener('click',()=>{const media=rows.find(x=>String(x.id)===String(button.dataset.kxDirectMediaOpen));if(!media)return;openImmersiveMedia({src:mediaUrl(media),type:'image',alt:`Foto del perfil ${profile.nombre_publico}`});}));
  wrap.querySelectorAll('[data-kx-direct-video-open]').forEach(button=>button.addEventListener('click',()=>{const media=rows.find(x=>String(x.id)===String(button.dataset.kxDirectVideoOpen));if(!media)return;openImmersiveMedia({src:mediaUrl(media),type:'video',poster:mediaPoster(media),alt:`Vídeo del perfil ${profile.nombre_publico}`});}));
  wrap.querySelectorAll('[data-kx-media-frame]').forEach(button=>button.addEventListener('click',()=>{const media=rows.find(x=>String(x.id)===String(button.dataset.kxMediaFrame));if(!media)return;const preset=button.dataset.kxFramePreset||(['photo','video'].includes(media.tipo)?'album':media.tipo);openMediaFramingEditor({title:`Ajustar ${['photo','video'].includes(media.tipo)?'contenido del álbum':media.tipo}`,subtitle:'Completo, Equilibrado o Rellenar. El archivo original se conserva intacto.',src:mediaUrl(media),mediaType:media.tipo==='video'?'video':'image',initial:media.media_presentation,preset,onSave:async presentation=>{await repos.mediaFraming.set('profile_media',media.id,presentation);closeModal();setTimeout(()=>openAlbum(profile,{onBack,onChanged}),120);}});}));
  wrap.querySelectorAll('[data-kx-direct-video-cover]').forEach(button=>button.addEventListener('click',()=>{const media=rows.find(x=>String(x.id)===String(button.dataset.kxDirectVideoCover));if(!media||media.tipo!=='video')return;openVideoCoverEditor({src:mediaUrl(media),initial:media.media_presentation,title:'Portada del vídeo · álbum KOMBAX',subtitle:'Automática, fotograma elegido o imagen propia. El vídeo original no se modifica.',onSave:async({file,mode,time})=>{await repos.kombaxProfiles.setVideoCover(profile.id,media,file,{presentation:media.media_presentation||{},mode,time});closeModal();setTimeout(()=>openAlbum(profile,{onBack,onChanged}),120);}});}));
  wrap.querySelectorAll('[data-kx-media-remove]').forEach(button=>button.addEventListener('click',()=>{
    const media=rows.find(x=>x.id===button.dataset.kxMediaRemove);if(!media)return;
    confirmDialog('Eliminar multimedia','Dejará de mostrarse en el perfil. El registro mantiene trazabilidad.',async()=>{await repos.kombaxProfiles.removeMedia(media);toast('Multimedia eliminada');closeModal();await onChanged?.();await openAlbum(profile,{onBack,onChanged});},{confirmText:'Eliminar',danger:true});
  }));
}

function applicationCard(app,profile,onBack){
  const stateLabel=workflowLabel(app.estado);
  const statusCopy=reviewStatusCopy(app.estado);
  const planInfo=commercialAudienceForType(app.tipo)&&app.datos_verificacion?.plan_codigo?`<div class="kx-review-status neutral"><strong>Plan solicitado</strong><span>${esc(app.datos_verificacion.plan_codigo)} · ${app.datos_verificacion.billing_cycle==='annual'?'Anual':'Mensual'}</span></div>`:'';
  const pilotInfo=app.tipo==='club'&&app.datos_verificacion?.pilot_requested===true?'<div class="kx-review-status neutral"><strong>Piloto solicitado</strong><span>La plaza y el nivel de acceso requieren confirmación de KOMBAX. No necesitas tarjeta para el piloto.</span></div>':'';
  return `<article class="kx-application-card"><header><div><span>VERIFICACIÓN</span><strong>${esc(TYPE_LABEL[app.tipo]||app.tipo)}</strong></div><b class="kx-state ${esc(workflowTone(app.estado))}">${esc(stateLabel)}</b></header><p>${esc(app.nombre_publico)}</p>${pilotInfo}${planInfo}${statusCopy?`<div class="kx-review-status ${esc(workflowTone(app.estado))}"><strong>${esc(stateLabel)}</strong><span>${esc(statusCopy)}</span></div>`:''}${app.motivo_revision?`<div class="kx-review-note">${esc(app.motivo_revision)}</div>`:''}<footer>${['draft','needs_information'].includes(app.estado)?`<button class="btn btn-primary btn-sm" data-kx-application-edit="${esc(app.id)}">Completar / enviar</button>`:''}${['submitted','under_review','needs_information'].includes(app.estado)?`<button class="btn btn-ghost btn-sm" data-kx-application-withdraw="${esc(app.id)}">Retirar</button>`:''}</footer></article>`;
}

async function openGlobalDeletionCenter(){
  try{
    const rows=await repos.accountDeletion.list().catch(()=>[]);const open=rows.filter(x=>['requested','in_review','needs_information','confirmed'].includes(x.estado));
    const modal=openDetail({title:'Eliminar cuenta KOMBAX',subtitle:'Solicitud trazable de datos y cuenta',width:'720px',body:`<div class="kx-deletion-center"><div class="alert alert-warning"><strong>No se borra trazabilidad legal de forma indiscriminada</strong><span>La solicitud afecta a tu cuenta y datos eliminables. Los registros sujetos a obligaciones legales se conservan únicamente durante el periodo aplicable.</span></div>${open.length?`<div class="kx-deletion-list">${open.map(r=>`<article><strong>${esc(r.alcance==='account'?'Cuenta personal':r.alcance)}</strong><span>${esc(r.estado)}</span>${['requested','needs_information'].includes(r.estado)?`<button class="btn btn-ghost btn-sm" data-kx-delete-cancel="${esc(r.id)}">Cancelar</button>`:''}</article>`).join('')}</div>`:'<p class="muted">No hay solicitudes abiertas.</p>'}<p><a href="./delete-account.html" target="_blank" rel="noopener noreferrer">Ver recurso público de eliminación</a></p></div>`,actions:'<button class="btn btn-danger" id="kx-delete-request">Solicitar eliminación de mi cuenta</button>'});
    modal.wrap.querySelector('#kx-delete-request')?.addEventListener('click',()=>openForm({title:'Solicitar eliminación',subtitle:'Puedes indicar un motivo opcional.',fields:[{name:'motivo',label:'Motivo',type:'textarea',rows:4,full:true,maxLength:1200}],submitText:'Enviar solicitud',onSubmit:async v=>{await repos.accountDeletion.request({alcance:'account',motivo:v.motivo||''});toast('Solicitud registrada');closeModal();setTimeout(openGlobalDeletionCenter,180);}}));
    modal.wrap.querySelectorAll('[data-kx-delete-cancel]').forEach(b=>b.addEventListener('click',()=>confirmDialog('Cancelar solicitud','La solicitud dejará de tramitarse.',async()=>{await repos.accountDeletion.cancel(b.dataset.kxDeleteCancel);toast('Solicitud cancelada');closeModal();setTimeout(openGlobalDeletionCenter,180);},{confirmText:'Cancelar solicitud'})));
  }catch(error){setError(error);}
}

import { renderSportDirectory,sportDirectoryTitle } from './sport-directory.js';
export function renderGlobalHome({onBack=()=>renderDirectProfileHub({onBack:()=>{}}),pendingType='',restoreLast=false}={}){
 if(['#discover','#discovery','#sport-directory'].includes(location.hash)||new URLSearchParams(location.search).get('view')==='discovery')return openGlobalArea(()=>renderSportDirectory(),{onBack:()=>{history.replaceState({},'',location.pathname);renderGlobalHome({onBack});},title:'Descubrir'});
  if(!globalAuthenticated()){renderDirectProfiles({onBack});return;}
  if(state.session?.platform_legal_required===true){renderDirectProfileHub({onBack,pendingType});return;}
  if(restoreLast){const last=localStorage.getItem('kombax_last_global_view')||'home';if(last==='social')return openGlobalArea(renderKombaxSocial,{onBack:()=>renderGlobalHome({onBack,pendingType}),title:'KOMBAX Social'});if(last==='showcase')return openGlobalArea(renderShowcase,{onBack:()=>renderGlobalHome({onBack,pendingType}),title:'KOMBAX Showcase'});if(last==='events')return openGlobalArea(renderKombaxEvents,{onBack:()=>renderGlobalHome({onBack,pendingType}),title:'KOMBAX Events'});if(last==='workspace')return renderDirectProfileHub({onBack:()=>renderGlobalHome({onBack,pendingType}),pendingType});}
  const sportId=new URLSearchParams(location.search).get('sport_id');if(sportId){return openGlobalArea(()=>renderSportDirectory({detail:sportId}),{onBack:()=>renderGlobalHome({onBack}),title:sportDirectoryTitle()});}
  localStorage.setItem('kombax_last_global_view','home');
  const openHome=()=>renderGlobalHome({onBack,pendingType});
  const rendered=renderKombaxHome({standalone:true,contextName:state.session?.active_identity_name||state.session?.nombre||'Mi KOMBAX',onBack,onNavigate:target=>{
    if(target==='workspace')return renderDirectProfileHub({onBack:openHome,pendingType});
    if(target==='sport-directory'||target==='discover')return openGlobalArea(()=>renderSportDirectory(),{onBack:openHome,title:sportDirectoryTitle()});
    if(target==='social')return openGlobalArea(renderKombaxSocial,{onBack:openHome,title:'KOMBAX Social'});
    if(target==='showcase')return openGlobalArea(renderShowcase,{onBack:openHome,title:'KOMBAX Showcase'});
    if(target==='kombax-events')return openGlobalArea(renderKombaxEvents,{onBack:openHome,title:'KOMBAX Events'});
    if(['guides','consulting','training'].includes(target))return renderResourceCenter({standalone:true,onBack:openHome});
  }});
  if(state.session?.birth_date_required===true)setTimeout(()=>promptMissingAccountBirthDate(),240);
  return rendered;
}

export function openGlobalDiscoverFromSocial(){
  return openGlobalArea(()=>renderSportDirectory(),{title:sportDirectoryTitle(),onBack:()=>openGlobalArea(renderKombaxSocial,{onBack:()=>renderGlobalHome(),title:'KOMBAX Social'})});
}
async function openGlobalArea(renderer,{onBack,title,messaging=false}){
  const key=title==='KOMBAX Social'?'social':title==='KOMBAX Showcase'?'showcase':title==='KOMBAX Events'?'events':'';if(key)localStorage.setItem('kombax_last_global_view',key);
  setAppHtml(`<div class="kx-global-module-shell"${key==='social'?' data-kx-global-social':''}${messaging?' data-kx-messaging-view':''}><header class="kx-global-module-top"><button class="gateway-icon-button" id="kx-global-area-back" type="button" aria-label="${t('marketing.gateway.actions.back')}">${icon('chevronLeft',{size:22})}</button>${mark({compact:true})}<span>${esc(title)}</span></header><main id="main-view" class="main-view"><div class="loading-card">Abriendo ${esc(title)}…</div></main></div>`);
  document.getElementById('kx-global-area-back')?.addEventListener('click',onBack||(()=>renderGlobalHome()));
  try{await renderer();}catch(error){setError(error);}
}

export async function renderDirectProfileHub({onBack,pendingType='',autoSelect=false,openProfilePicker=false,previousSpace=null,section=null}={}){
  const lastClub=state.session?.club_id?`club:${state.session.club_id}:${state.session.rol||''}`:null;
  const lastProfile=usageWorkspaceContext()?.profileId;
  const lastSpace=previousSpace||lastClub||(lastProfile?`profile:${lastProfile}`:readWorkspaceLocation()||'personal');
  clearPersonalWorkspaceNavigation();
  if(state.session?.club_id&&!state.session?.support_mode){await backend.switchGlobal();}
  if(!globalAuthenticated()){renderDirectProfiles({onBack});return;}
  if(!state.session?.support_mode)selectPersonalExploration();
  if(state.session?.platform_legal_required===true){
    setAppHtml(`<main class="kombax-gateway direct-mode gateway-premium" data-kombax-view="platform-legal-required"><div class="gateway-ambient" aria-hidden="true"><i></i><i></i><i></i></div><section class="gateway-directory premium-surface"><div class="gateway-directory-top">${mark({compact:true})}<span class="gateway-directory-step">CONDICIONES KOMBAX</span></div><div class="premium-empty"><strong>Revisión necesaria antes de continuar</strong><p>Lee y acepta las Condiciones de uso y confirma que has leído la Política de Privacidad global.</p><button class="btn btn-primary" id="kx-open-platform-legal">Revisar ahora</button></div></section></main>`);
    const openGate=()=>showPlatformLegalGate({onAccepted:()=>renderGlobalHome({onBack,pendingType}),onExit:()=>renderDirectProfiles({onBack})});
    document.getElementById('kx-open-platform-legal')?.addEventListener('click',openGate);openGate();return;
  }
  if(state.session?.birth_date_required===true)setTimeout(()=>promptMissingAccountBirthDate(),240);
  localStorage.setItem('kombax_last_global_view','workspace');
  setAppHtml(`<main class="kombax-gateway direct-mode gateway-premium" data-kombax-view="profile-hub"><div class="gateway-ambient" aria-hidden="true"><i></i><i></i><i></i></div><section class="gateway-directory premium-surface"><div class="gateway-directory-top"><button class="gateway-icon-button" id="kx-hub-back" type="button" aria-label="${t('marketing.gateway.actions.back')}">${icon('chevronLeft',{size:22})}</button>${mark({compact:true})}<span class="gateway-directory-step">${esc(t('marketing.space.title'))}</span></div><div class="kx-hub-loading"><strong>Cargando identidad KOMBAX…</strong></div></section></main>`);
  document.getElementById('kx-hub-back')?.addEventListener('click',onBack);
  const loadingNode=document.querySelector('.kx-hub-loading');
  const loadedContext=accountContextKey(state.session,client.session?.user?.id);
  const stillLoading=()=>loadingNode?.isConnected&&loadedContext===accountContextKey(state.session,client.session?.user?.id);
  try{
    const [rawProfiles,rawApplications,socialProfiles,rawManagedClubs,memberships,memberPublicRaw,teamMemberships]=await Promise.all([repos.kombaxProfiles.mine(),repos.kombaxProfiles.applications(),repos.kombaxSocial.myProfiles().catch(()=>[]),repos.kombaxProfiles.clubs().catch(()=>[]),repos.kombaxMemberships.active(),repos.kombaxIdentity.memberPublicProfile().catch(()=>({})),state.session?.support_mode?[]:backend.accountClubs()]);
    const supportDirect=state.session?.support_mode===true&&state.session?.support_entity_type&&state.session.support_entity_type!=='club';
    const ownLinkRequests=state.session?.support_mode?[]:await repos.kombaxMemberships.myLinkRequests().catch(()=>null);
    if(!stillLoading())return;
    const linkRows=Array.isArray(ownLinkRequests)?ownLinkRequests:[];
    const linkState={abierta:'Pendiente',respondida:'Respondida',cerrada:'Cerrada'};
    const profiles=supportDirect?(rawProfiles||[]).filter(x=>String(x.id)===String(state.session.support_entity_id)):(rawProfiles||[]);
    const applications=supportDirect?(rawApplications||[]).filter(x=>String(x.perfil_directo_id)===String(state.session.support_entity_id)):(rawApplications||[]);
    const managedClubs=supportDirect?[]:(rawManagedClubs||[]);
    const memberPublicProfile=!supportDirect&&memberPublicRaw?.id?memberPublicRaw:null;
    const memberProfilesBase=supportDirect?[]:(socialProfiles||[]).filter(x=>x.sujeto_tipo==='miembro');
    const memberProfiles=memberPublicProfile&&!memberProfilesBase.some(x=>String(x.id)===String(memberPublicProfile.id))?[...memberProfilesBase,memberPublicProfile]:memberProfilesBase;
    activeAccountPolicy=accountProfilePolicy({profiles:rawProfiles||[],applications:rawApplications||[],managedClubs:rawManagedClubs||[],memberProfiles,memberships:memberships||[]});
    const profileById=new Map(profiles.map(x=>[x.id,x]));
    const clubById=new Map((managedClubs||[]).map(x=>[x.club_id,x]));
    const identityCount=profiles.length+(managedClubs||[]).length;
    const workspaceSettings=await repos.kombaxProfiles.workspaceSettings().catch(()=>null);
    if(!stillLoading())return;
    const preferenceById=new Map((workspaceSettings||[]).map(x=>[String(x.profile_id),x]));
    if(autoSelect&&workspaceSettings){const target=automaticWorkspaceTarget(accountWorkspaceTargets({profiles,clubs:teamMemberships||[],settings:workspaceSettings}),{pendingType,applications,legalRequired:state.session?.platform_legal_required,supportMode:state.session?.support_mode});if(target)return enterWorkspaceTarget(target);}
    const membershipRows=state.session?.support_mode?[]:activeMembershipRows(memberships);
    const memberMemberships=membershipRows.filter(x=>x.modo==='alumno'&&x.estado==='activo');
    const familyMemberships=membershipRows.filter(x=>x.modo==='tutor'&&x.estado==='activo');
    // Match the exact club ID in the authorized account catalogue. Public alias
    // and older membership snapshots may differ, but roles are still separate.
    const canonicalClubNames=new Map((teamMemberships||[]).map(c=>[String(c.club_id||c.club?.id),c.club?.nombre||c.club_nombre]).filter(([,name])=>name));
    const canonicalClubName=(id,fallback)=>canonicalClubNames.get(String(id))||fallback||'Club KOMBAX';
    const knownClubs=new Set((managedClubs||[]).map(c=>String(c.club_id)));
    const teamClubs=supportDirect?[]:(teamMemberships||[]).filter(c=>!knownClubs.has(String(c.club_id))).map(c=>({...c,roles:(c.roles||[]).filter(role=>!['familia','alumno'].includes(role))})).filter(c=>c.roles.length);
    const teamCards=teamClubs.flatMap(c=>c.roles.map(role=>`<article class="kx-profile-owned kx-team-club"><header><div class="direct-profile-icon">${c.club.logo_url?`<img src="${esc(c.club.logo_url)}" alt="" loading="lazy">`:featureIcon('club',{size:44})}</div><div><span>${esc(rolesLabel([role]))}</span><strong>${esc(c.club.nombre)}</strong></div><b class="kx-state ok">${t('common.states.active')}</b></header><footer><button class="btn btn-primary btn-sm" data-kx-membership-enter="${esc(c.club.slug)}" data-kx-membership-role="${esc(role)}">${t('marketing.gateway.auth.enter')}</button></footer></article>`)).join('');
    const workspaceCount=identityCount+membershipRows.length+teamClubs.length+(memberPublicProfile?1:0);
    const spaceModel=personalSpaceModel({profiles,memberPublicProfile});
    const freeUnconfiguredAccount=!supportDirect&&!membershipRows.length&&!identityCount&&!teamClubs.length&&!spaceModel.hasPersonalProfile&&!(socialProfiles||[]).length&&!profiles.some(p=>p.social_profile_id)&&!managedClubs.some(c=>c.social_profile_id);
    const membershipCards=membershipRows.map(m=>`<article class="kx-profile-owned kx-member-identity"><header><div class="direct-profile-icon">${featureIcon('identity',{size:44})}</div><div><span>${m.modo==='alumno'?'MIEMBRO / PRACTICANTE':'FAMILIAR / TUTOR'}</span><strong>${esc(m.modo==='alumno'?`${m.alumno_nombre||''} ${m.alumno_apellidos||''}`.trim():(`${m.alumno_nombre||''} ${m.alumno_apellidos||''}`.trim()||m.club_nombre||'Membresía KOMBAX'))}</strong><small>${esc(canonicalClubName(m.club_id,m.club_nombre))}</small></div><b class="kx-state ok">Confirmado</b></header><p>${m.modo==='alumno'?'Tu club ha confirmado esta membresía. Puedes activar o usar tu identidad Social de Miembro si cumples las reglas de edad/consentimiento; también puedes evolucionar a Competidor sin crear otra cuenta.':'Tu vínculo familiar/tutor está activo. Permite gestionar la relación correspondiente, pero no concede publicación Social como Miembro.'}</p><div class="kx-profile-tags"><span>${m.modo==='alumno'?'Membresía activa':'Vínculo familiar activo'}</span><span>${m.modo==='alumno'?'Social sujeto a activación':'Sin publicación como Miembro'}</span></div><footer>${m.club_slug?`<button class="btn btn-primary btn-sm" data-kx-membership-enter="${esc(m.club_slug)}" data-kx-membership-mode="${esc(m.modo)}" data-kx-membership-socio="${esc(m.socio_id)}">${m.modo==='tutor'?'Entrar como familiar':'Entrar como participante'}</button>`:''}${m.modo==='alumno'?`<button class="btn btn-ghost btn-sm" data-kx-membership-social="${esc(m.club_id)}">Abrir Social</button>`:''}</footer></article>`).join('');
    const memberPublicCard=memberPublicProfile?`<article class="kx-profile-owned kx-member-public-identity"><header><div class="direct-profile-icon">${featureIcon('identity',{size:44})}</div><div><span>PERFIL PÚBLICO · MIEMBRO / PRACTICANTE</span><strong>${esc(memberPublicProfile.nombre_publico||state.session?.nombre||'Mi perfil')}</strong><small>${memberPublicProfile.membership_confirmed?'Membresía de club confirmada':'Independiente de club · cuenta gratuita'}</small></div><b class="kx-state ${memberPublicProfile.membership_confirmed?'ok':'neutral'}">${memberPublicProfile.membership_confirmed?'Confirmado':'Perfil activo'}</b></header><p>${memberPublicProfile.membership_confirmed?'Tu perfil público y tu membresía están vinculados. Puedes publicar como Miembro conforme a las reglas de Social.':'Puedes completar tu perfil, avatar, banner y álbum. El contenido del álbum no se publica automáticamente y el feed Social seguirá bloqueado hasta que un club confirme tu membresía.'}</p><div class="kx-profile-tags"><span>Perfil público</span><span>Álbum habilitado</span><span>${memberPublicProfile.publication_enabled?'Publicación habilitada':'Feed bloqueado hasta club'}</span></div><footer><button class="btn btn-primary btn-sm" data-kx-member-public-open="${esc(memberPublicProfile.id)}">Ver / gestionar perfil</button>${memberPublicProfile.membership_confirmed?'':`<button class="btn btn-ghost btn-sm" data-kx-member-public-link>Buscar mi club</button>`}</footer></article>`:'';
    localStorage.setItem('kombax_last_global_view','workspace');
  setAppHtml(`<main class="kombax-gateway direct-mode gateway-premium" data-kombax-view="profile-hub">
      <div class="gateway-ambient" aria-hidden="true"><i></i><i></i><i></i></div>
      <section class="gateway-directory premium-surface">
        <div class="gateway-directory-top"><button class="gateway-icon-button" id="kx-hub-back" type="button" aria-label="${t('marketing.gateway.actions.back')}">${icon('chevronLeft',{size:22})}</button>${mark({compact:true})}<button class="btn btn-ghost btn-sm" id="kx-hub-home" type="button">${icon('home',{size:16})} Inicio</button><span class="gateway-directory-step">${supportDirect?'MODO SOPORTE KOMBAX':esc(t('marketing.space.title'))}</span></div>
        ${supportDirect?`<div class="kx-support-mode-banner embedded"><div>${icon('shieldCheck',{size:18})}<span><strong>MODO SOPORTE KOMBAX</strong><small>${esc(state.session?.support_name||'Perfil')} · ${esc(state.session?.support_reason||'Acceso administrativo auditado')}</small></span></div><button class="btn btn-ghost btn-sm" id="support-mode-exit" type="button">Salir del modo soporte</button></div>`:''}
        ${supportDirect?'':brandHero({area:'spaces',headline:accountSpacesTitle(),body:t('marketing.accountAccess.chooseSpace')})}
        <header class="kx-hub-header"><div><span class="gateway-eyebrow">${supportDirect?'SOPORTE ADMINISTRATIVO':freeUnconfiguredAccount?'CUENTA KOMBAX GRATUITA':!identityCount&&!teamClubs.length&&memberMemberships.length?'MIEMBRO / PRACTICANTE · CUENTA GRATUITA':!identityCount&&!teamClubs.length&&familyMemberships.length?'FAMILIAR / TUTOR · CUENTA GRATUITA':'IDENTIDAD GLOBAL'}</span><h1>${esc(supportDirect?(state.session?.support_name||'Perfil KOMBAX'):accountSpacesTitle())}</h1><p>${supportDirect?'Gestionas esta identidad con tu cuenta Owner real. No se cambia la propiedad ni se añade tu cuenta a su equipo.':freeUnconfiguredAccount?'Tu cuenta gratuita ya puede explorar KOMBAX. Crear la cuenta no te asigna automáticamente un perfil. Puedes explorar Showcase y comprar productos habilitados si cumples los requisitos de compra; elige un perfil o solicita una vinculación solo cuando quieras añadir esas funciones.':!identityCount&&!teamClubs.length&&memberMemberships.length?'Tu club ha confirmado tu membresía. La publicación Social como Miembro solo se habilita desde esta relación real y activa.':!identityCount&&!teamClubs.length&&familyMemberships.length?'Tu vínculo familiar/tutor está activo. Puedes navegar, comprar y gestionar la relación con el club, sin obtener automáticamente publicación Social como Miembro.':t('marketing.accountAccess.chooseSpace')}</p></div>${supportDirect?'':`<div class="kx-account-actions" data-account-section="settings"><span>${esc(state.session?.email||'')}</span><button class="btn btn-ghost btn-sm" id="kx-global-change-password">Cambiar contraseña</button><button class="btn btn-ghost btn-sm" id="kx-global-logout">Cerrar sesión</button></div>`}</header>
        ${freeUnconfiguredAccount?`<section class="premium-empty" data-profile-onboarding><strong>${esc(t('marketing.space.profile'))}</strong><p>${esc(t('marketing.space.noProfile'))}</p><p>El perfil Espectador es gratuito: permite comentar, dar «me gusta» y guardar, sin publicar. Si eliges otro tipo de perfil, publicar requiere su validación; Miembro necesita vinculación aprobada a un club. Tú decides cuándo crear tu perfil.</p></section>`:''}
        ${supportDirect?'':`<div class="kx-hub-actions ${freeUnconfiguredAccount?'spectator-minimal':''}">${activeAccountPolicy.canCreate?`<button class="btn btn-primary" id="kx-new-profile">Solicitar un perfil</button>`:''}<button class="btn btn-ghost" id="kx-open-social">KOMBAX Social</button><button class="btn btn-ghost" id="kx-open-showcase">Showcase</button><button class="btn btn-ghost" id="kx-open-events">Events</button><button class="btn btn-ghost" id="kx-open-resources">${esc(t('prepilot.resources'))}</button>${(membershipRows.length||managedClubs.length||teamClubs.length||profiles.some(p=>p.tipo!=='espectador'))?`<button type="button" class="btn btn-ghost" id="kx-sport-id" title="${esc(t('profile.sportId.intro'))}">${esc(t('profile.sportId.manage'))}</button>`: ''}<button class="btn btn-ghost" id="kx-open-plans">Planes y precios</button><button class="btn btn-ghost" id="kx-account-privacy">Privacidad y eliminación</button><button class="btn btn-ghost" id="kx-account-support">Privacidad y soporte</button></div>`}
        ${supportDirect?'':`<section class="kx-hub-section" data-account-section="services"><div class="kx-section-title"><h2>${esc(t('marketing.space.servicesTitle'))}</h2></div><div class="kx-profile-owned-grid"><article class="kx-profile-owned"><h3>${esc(t('marketing.space.servicesEvents'))}</h3><p>${esc(t('marketing.space.servicesEventsBody'))}</p><button class="btn btn-primary" type="button" id="kx-services-events">${esc(t('marketing.space.servicesEventsAction'))}</button></article><article class="kx-profile-owned"><h3>${esc(t('marketing.space.servicesTickets'))}</h3><p>${esc(t('marketing.space.servicesTicketsBody'))}</p><button class="btn btn-ghost" type="button" id="kx-services-ticketing">${esc(t('marketing.space.servicesEventsAction'))}</button></article><article class="kx-profile-owned"><h3>${esc(t('marketing.space.servicesSeller'))}</h3><p>${esc(t('marketing.space.servicesSellerBody'))}</p><button class="btn btn-ghost" type="button" id="kx-services-seller">Showcase</button></article><article class="kx-profile-owned"><h3>${esc(t('marketing.space.servicesSubscriptions'))}</h3><p>${esc(t('marketing.space.servicesSubscriptionsBody'))}</p><button class="btn btn-ghost" type="button" id="kx-services-plans">${esc(t('marketing.space.servicesPlans'))}</button></article></div><p>${esc(t('marketing.space.servicesPilot'))}</p></section>`}
        ${supportDirect?'':'<div id="kx-fed-account-invitations"></div>'}${supportDirect?'':interclubHolderEntryHtml()}
        <section class="kx-hub-section" data-account-section="clubs"><div class="kx-section-title"><h2>${t('marketing.accountAccess.clubs')}</h2><button class="btn btn-ghost btn-sm" id="kx-account-join-club" type="button">${t('marketing.accountAccess.join')}</button></div><div class="kx-profile-owned-grid">${teamCards}${membershipCards}${(managedClubs||[]).map(c=>`<article class="kx-profile-owned kx-club-identity"><header><div class="direct-profile-icon">${c.logo_url?`<img src="${esc(c.logo_url)}" alt="" loading="lazy">`:featureIcon('club',{size:44})}</div><div><span>${esc(rolesLabel((teamMemberships||[]).find(m=>String(m.club_id)===String(c.club_id))?.roles||[c.coordinacion?'coordinacion':c.rol||'direccion']))}</span><strong>${esc(canonicalClubName(c.club_id,c.nombre_publico))}</strong><small>${esc([c.ciudad,c.provincia,c.pais].filter(Boolean).join(' · ')||'Perfil oficial de club')}</small></div><b class="kx-state ${c.activo?'ok':'warn'}">${c.activo?'Activo':'Inactivo'}</b></header><p>${esc(c.descripcion||c.lema||'Completa el perfil público de tu Club desde su entorno de gestión.')}</p><div class="kx-profile-tags">${(c.disciplinas||[]).slice(0,4).map(x=>`<span>${esc(x)}</span>`).join('')}<span>Club KOMBAX</span></div><footer><button class="btn btn-primary btn-sm" data-kx-club-enter="${esc(c.club_id)}">Gestionar club</button><button class="btn btn-ghost btn-sm" data-kx-org-services="${esc(c.club_id)}" data-subject-type="club">${esc(t('marketing.space.club'))}</button>${c.social_profile_id?`<button class="btn btn-ghost btn-sm" data-kx-club-public="${esc(c.club_id)}">Ver perfil público</button>`:''}<button class="btn btn-ghost btn-sm" data-kx-club-visibility="${esc(c.club_id)}">${esc(t('profile.contextual.clubVisibility'))}</button><button class="btn btn-ghost btn-sm" data-kx-club-security="${esc(c.club_id)}">Seguridad y acceso</button><button class="btn btn-ghost btn-sm" data-kx-club-support="${esc(c.club_id)}">Privacidad y soporte</button></footer></article>`).join('')}</div>${teamClubs.length||membershipRows.length||managedClubs.length?'':`<div class="premium-empty compact"><p>${t('marketing.accountAccess.noClubs')}</p></div>`}</section>
        <section class="kx-hub-section" data-account-section="organizations"><div class="kx-section-title"><h2>${esc(t('marketing.space.organizations'))}</h2></div><div class="kx-profile-owned-grid">${profiles.filter(p=>!['competidor','profesional','espectador'].includes(p.tipo)).map(p=>`<article class="kx-profile-owned" data-workspace-profile="${esc(p.id)}"><header><div class="direct-profile-icon">${featureIcon(directTypes.find(x=>x.id===p.tipo)?.icon||'identity',{size:44})}</div><div><span>${esc(TYPE_LABEL[p.tipo]||p.tipo)}</span><strong>${esc(p.nombre_publico)}</strong><small>${esc(p.ubicacion||'Sin ubicación pública')}</small></div><b class="kx-state ${esc(workflowTone(p.workflow_estado))}">${esc(workflowLabel(p.workflow_estado))}</b></header><p>${esc(p.descripcion||'Completa la presentación pública de este perfil.')}</p><div class="kx-profile-tags">${(p.disciplinas||[]).slice(0,4).map(x=>`<span>${esc(x)}</span>`).join('')}<span>${esc(p.verificacion_estado==='verificado'?(p.servicio_estado==='activa'||p.servicio_estado==='prueba'?'Insignia activa':'Verificado · pendiente de servicio'):'Sin insignia')}</span></div><footer><button class="btn btn-primary btn-sm" data-kx-profile-open-hub="${esc(p.id)}">Abrir ${esc(managedHubTitle(p.tipo))}</button>${['federacion','marca'].includes(p.tipo)?`<button class="btn btn-ghost btn-sm" data-kx-org-services="${esc(p.id)}" data-subject-type="direct_profile">${esc(t('marketing.space.servicesSubscriptions'))}</button>`:''}${p.social_profile_id?`<button class="btn btn-ghost btn-sm" data-kx-profile-public="${esc(p.id)}">Ver perfil público</button>`:''}<button class="btn btn-ghost btn-sm" data-kx-profile-edit="${esc(p.id)}">Editar</button>${supportDirect?'':`<button class="btn btn-ghost btn-sm" data-kx-profile-security="${esc(p.id)}">Seguridad y acceso</button>`}${supportDirect?'':`<button class="btn btn-ghost btn-sm" data-kx-profile-support="${esc(p.id)}">Privacidad y soporte</button>`}${p.tipo==='espectador'?`<button class="btn btn-ghost btn-sm" data-kx-profile-album="${esc(p.id)}">Foto y banner</button>`:['activa','prueba'].includes(p.servicio_estado)?`<button class="btn btn-ghost btn-sm" data-kx-profile-album="${esc(p.id)}">Álbum</button>`:''}${p.tipo!=='espectador'&&p.verificacion_estado!=='verificado'&&!applications.some(a=>a.perfil_directo_id===p.id&&['submitted','under_review','verified'].includes(a.estado))?`<button class="btn btn-primary btn-sm" data-kx-profile-verify="${esc(p.id)}">Solicitar verificación</button>`:''}</footer></article>`).join('')}</div></section>
        <section class="kx-hub-section" data-account-section="profiles"><div class="kx-section-title"><h2>${t('marketing.space.profile')}</h2></div><div class="kx-profile-owned-grid">${spaceModel.hasPersonalProfile?`<article class="kx-canonical-profile" data-personal-profile><strong>${esc(t('marketing.space.publicProfile'))}</strong><h3>${esc(spaceModel.name||state.session?.nombre||'KOMBAX')}</h3><p>${esc(t('marketing.space.oneProfile'))}</p>${spaceModel.socialId?`<button class="btn btn-primary" type="button" data-kx-canonical-public="${esc(spaceModel.socialId)}">${esc(t('marketing.space.publicProfile'))}</button>`:''}<div class="kx-profile-tags">${spaceModel.facets.map(type=>`<span>${esc(TYPE_LABEL[type]||type)}</span>`).join('')}</div></article>`:`<article class="premium-empty" data-no-public-profile><p>${esc(t('marketing.space.noProfile'))}</p><button class="btn btn-primary" id="kx-create-public-profile" type="button">${esc(t('marketing.space.create'))}</button></article>`}${memberPublicCard?`<div class="kx-member-capability">${memberPublicCard}</div>`:''}${profiles.filter(p=>['competidor','profesional','espectador'].includes(p.tipo)).map(p=>`<article class="kx-profile-owned" data-workspace-profile="${esc(p.id)}"><header><div class="direct-profile-icon">${featureIcon(directTypes.find(x=>x.id===p.tipo)?.icon||'identity',{size:44})}</div><div><span>${esc(TYPE_LABEL[p.tipo]||p.tipo)} · ${esc(t('marketing.space.facets'))}</span><strong>${esc(p.nombre_publico)}</strong><small>${esc(p.ubicacion||'Sin ubicación pública')}</small></div><b class="kx-state ${esc(workflowTone(p.workflow_estado))}">${esc(workflowLabel(p.workflow_estado))}</b></header><p>${esc(p.descripcion||'Completa la presentación pública de este perfil.')}</p><div class="kx-profile-tags">${(p.disciplinas||[]).slice(0,4).map(x=>`<span>${esc(x)}</span>`).join('')}<span>${esc(p.verificacion_estado==='verificado'?(p.servicio_estado==='activa'||p.servicio_estado==='prueba'?'Insignia activa':'Verificado · pendiente de servicio'):'Sin insignia')}</span></div><footer><button class="btn btn-primary btn-sm" data-kx-profile-open-hub="${esc(p.id)}">Abrir ${esc(managedHubTitle(p.tipo))}</button>${['federacion','marca'].includes(p.tipo)?`<button class="btn btn-ghost btn-sm" data-kx-org-services="${esc(p.id)}" data-subject-type="direct_profile">${esc(t('marketing.space.servicesSubscriptions'))}</button>`:''}<button class="btn btn-ghost btn-sm" data-kx-profile-edit="${esc(p.id)}">Editar</button>${supportDirect?'':`<button class="btn btn-ghost btn-sm" data-kx-profile-security="${esc(p.id)}">Seguridad y acceso</button>`}${supportDirect?'':`<button class="btn btn-ghost btn-sm" data-kx-profile-support="${esc(p.id)}">Privacidad y soporte</button>`}${p.tipo==='espectador'?`<button class="btn btn-ghost btn-sm" data-kx-profile-album="${esc(p.id)}">Foto y banner</button>`:['activa','prueba'].includes(p.servicio_estado)?`<button class="btn btn-ghost btn-sm" data-kx-profile-album="${esc(p.id)}">Álbum</button>`:''}${p.tipo!=='espectador'&&p.verificacion_estado!=='verificado'&&!applications.some(a=>a.perfil_directo_id===p.id&&['submitted','under_review','verified'].includes(a.estado))?`<button class="btn btn-primary btn-sm" data-kx-profile-verify="${esc(p.id)}">Solicitar verificación</button>`:''}</footer></article>`).join('')}</div>${memberPublicCard||profiles.length?'':`<div class="premium-empty compact"><p>${t('marketing.accountAccess.noProfiles')}</p></div>`}</section>
        <section class="kx-hub-section" data-account-section="verification"><div class="kx-section-title"><div><span>REVISIÓN</span><h2>Solicitudes</h2></div><small>${applications.length+linkRows.length} solicitud${applications.length+linkRows.length===1?'':'es'}</small></div>${linkRows.length?`<div class="kx-application-grid">${linkRows.map(l=>`<article class="kx-application-card"><header><div><span>VINCULACIÓN CON CLUB</span><strong>${esc(l.club_name)}</strong></div><b class="kx-state ${l.estado==='abierta'?'warn':'neutral'}">${esc(linkState[l.estado]||l.estado)}</b></header><p>${esc(l.request_kind==='family'?'Familiar / Tutor':'Miembro / Practicante')}</p></article>`).join('')}</div>`:''}${ownLinkRequests===null?'<p class="muted">No se pudo consultar el estado de las vinculaciones.</p>':''}${applications.length?`<div class="kx-application-grid">${applications.map(a=>applicationCard(a,profileById.get(a.perfil_directo_id),onBack)).join('')}</div>`:linkRows.length?'':'<div class="premium-empty compact"><strong>Sin solicitudes</strong><p>Las verificaciones enviadas aparecerán aquí con su estado.</p></div>'}</section>
        <div class="gateway-safety-note"><span class="gateway-safety-icon">${icon('shieldCheck',{size:22})}</span><div><strong>Verificación separada del autorregistro</strong><p>Crear una cuenta o un perfil nunca concede una insignia, un club ni permisos sensibles. La revisión es explícita y trazable.</p></div></div>
      </section>
    </main>`);
    document.getElementById('kx-hub-back')?.addEventListener('click',onBack);
    bindInterclubHolderEntry();
    if(managedClubs.length||teamClubs.length||membershipRows.length){const clubNav=document.querySelector('[data-kx-personal-nav="organizations"]');const clubLabel=clubNav?.querySelector('span:last-child');if(clubLabel)clubLabel.textContent=t('marketing.space.club');}
    const openHome=()=>renderGlobalHome({onBack:()=>renderDirectProfileHub({onBack,pendingType}),pendingType});
    document.getElementById('kx-hub-home')?.addEventListener('click',openHome);document.getElementById('kx-sport-id')?.addEventListener('click',()=>import('../ui/sport-id.js').then(m=>m.openSportId()).catch(setError));
    document.getElementById('support-mode-exit')?.addEventListener('click',onBack);
    document.getElementById('kx-global-change-password')?.addEventListener('click',()=>openAuthenticatedPasswordChange({onComplete:()=>renderDirectProfiles({onBack})}));
    document.getElementById('kx-global-logout')?.addEventListener('click',async()=>{await backend.signOut();toast('Sesión cerrada');renderDirectProfiles({onBack});});
    document.getElementById('kx-account-join-club')?.addEventListener('click',()=>renderClubDirectory({onBack:()=>renderDirectProfileHub({onBack}),mode:'member'}));
    document.getElementById('kx-create-public-profile')?.addEventListener('click',()=>chooseProfileType({onBack,memberProfiles,policy:activeAccountPolicy}));
    if(openProfilePicker&&!supportDirect&&!state.session?.birth_date_required){
      if(activeAccountPolicy.canCreate)chooseProfileType({onBack,memberProfiles,policy:activeAccountPolicy});
      else toast('Puedes consultar en Mi cuenta tus perfiles y solicitudes existentes.','warning');
    }
    document.querySelectorAll('[data-kx-org-services]').forEach(button=>button.addEventListener('click',()=>openOrganizationTrial(button.dataset.subjectType,button.dataset.kxOrgServices,{onBack:()=>renderDirectProfileHub({onBack})})));
    document.querySelector('[data-kx-canonical-public]')?.addEventListener('click',event=>openKombaxPublicProfile(event.currentTarget.dataset.kxCanonicalPublic));
    document.getElementById('kx-new-profile')?.addEventListener('click',()=>chooseProfileType({onBack,memberProfiles,policy:activeAccountPolicy}));
    document.getElementById('kx-open-social')?.addEventListener('click',()=>openGlobalArea(renderKombaxSocial,{onBack,title:'KOMBAX Social'}));
    document.getElementById('kx-open-showcase')?.addEventListener('click',()=>openGlobalArea(renderShowcase,{onBack,title:'KOMBAX Showcase'}));
    document.getElementById('kx-open-events')?.addEventListener('click',()=>openGlobalArea(renderKombaxEvents,{onBack,title:'KOMBAX Events'}));
    for(const id of ['kx-services-events','kx-services-ticketing'])document.getElementById(id)?.addEventListener('click',()=>openGlobalArea(renderKombaxEvents,{onBack:()=>renderDirectProfileHub({onBack}),title:'KOMBAX Events'}));
    document.getElementById('kx-services-plans')?.addEventListener('click',()=>document.getElementById('kx-open-plans')?.click());
    if(!state.session?.support_mode){
      const serviceSection=document.querySelector('.kx-account-services-panel')||document.querySelector('[data-account-section="services"]');
      const subjects=identityServiceSubjects({managedClubs,profiles,settings:workspaceSettings||[]});
      gatewayLazy('./organization-billing.js').then(module=>{if(serviceSection?.isConnected&&loadedContext===accountContextKey(state.session,client.session?.user?.id))return module.mountOwnedBilling(serviceSection,{subjects});}).catch(error=>console.warn('Billing list unavailable',error));
    }
    document.getElementById('kx-services-seller')?.addEventListener('click',()=>openWorkspaceIdentitySelector({targets:accountWorkspaceTargets({profiles:profiles.filter(p=>['marca','federacion','profesional','media','competidor'].includes(p.tipo)),clubs:teamMemberships||[],settings:workspaceSettings||[]}),onSelect:async target=>{
      if(target.kind==='club'){await backend.switchClub(target.slug,{role:target.role||null});location.hash='my-showcase';location.reload();return;}
      await openManagedIdentity(target.id);await openGlobalArea(()=>renderMyShowcase({profileId:target.id}),{onBack:()=>openManagedIdentity(target.id),title:'Mi Showcase'});
    }}));
    document.getElementById('kx-spectator-social')?.addEventListener('click',()=>openGlobalArea(renderKombaxSocial,{onBack,title:'KOMBAX Social'}));
    document.getElementById('kx-spectator-showcase')?.addEventListener('click',()=>openGlobalArea(renderShowcase,{onBack,title:'KOMBAX Showcase'}));
    document.getElementById('kx-spectator-events')?.addEventListener('click',()=>openGlobalArea(renderKombaxEvents,{onBack,title:'KOMBAX Events'}));
    document.getElementById('kx-spectator-create-profile')?.addEventListener('click',()=>chooseProfileType({onBack,memberProfiles,policy:activeAccountPolicy}));
    document.getElementById('kx-spectator-profile-info')?.addEventListener('click',()=>chooseProfileType({onBack,memberProfiles,policy:activeAccountPolicy}));
    document.getElementById('kx-spectator-plans')?.addEventListener('click',()=>renderCommercialDiscovery({onBack:()=>renderDirectProfileHub({onBack}),onSelectPlan:selection=>startCommercialOnboarding(selection,{onBack:()=>renderDirectProfileHub({onBack})})}));
    document.getElementById('kx-open-plans')?.addEventListener('click',()=>renderCommercialDiscovery({onBack:()=>renderDirectProfileHub({onBack}),onSelectPlan:selection=>startCommercialOnboarding(selection,{onBack:()=>renderDirectProfileHub({onBack})})}));
    document.getElementById('kx-open-resources')?.addEventListener('click',()=>renderResourceCenter({standalone:true,onBack:()=>renderDirectProfileHub({onBack})}));
    document.getElementById('kx-account-privacy')?.addEventListener('click',openGlobalDeletionCenter);
    document.getElementById('kx-account-support')?.addEventListener('click',()=>openSupportPrivacyCenter({subjectType:'account',subjectId:state.session?.id,title:'Privacidad y soporte de mi cuenta',canAuthorize:true}));
    if(!supportDirect)renderPendingFederationInvitations({container:'#kx-fed-account-invitations',onChanged:()=>renderDirectProfileHub({onBack})});
    document.querySelectorAll('[data-kx-profile-open-hub]').forEach(b=>b.addEventListener('click',()=>openManagedIdentity(b.dataset.kxProfileOpenHub)));
    document.querySelectorAll('[data-kx-profile-public]').forEach(b=>{const p=profileById.get(b.dataset.kxProfilePublic);b.addEventListener('click',()=>{if(p?.social_profile_id)openKombaxPublicProfile(p.social_profile_id);});});
    document.querySelectorAll('[data-kx-profile-edit]').forEach(b=>{const p=profileById.get(b.dataset.kxProfileEdit);b.addEventListener('click',()=>profileEditor(p.tipo,{profile:p,onBack,memberProfiles}));});
    document.querySelectorAll('[data-kx-profile-security]').forEach(b=>b.addEventListener('click',()=>openAuthenticatedPasswordChange({onComplete:()=>renderDirectProfiles({onBack})})));
    document.querySelectorAll('[data-kx-profile-support]').forEach(b=>b.addEventListener('click',()=>openSupportPrivacyCenter({subjectType:'direct_profile',subjectId:b.dataset.kxProfileSupport,title:'Privacidad y soporte del perfil',canAuthorize:true})));
    document.querySelectorAll('[data-kx-club-enter]').forEach(b=>b.addEventListener('click',async()=>{const c=clubById.get(b.dataset.kxClubEnter);if(!c)return;try{const granted=(teamMemberships||[]).find(m=>String(m.club_id)===String(c.club_id))?.roles||[];const role=granted.includes('direccion')?'direccion':granted.includes('coordinacion')?'coordinacion':c.rol||null;await enterWorkspaceTarget({kind:'club',slug:c.slug,role});}catch(error){setError(error);}}));
    document.querySelectorAll('[data-kx-club-public]').forEach(b=>b.addEventListener('click',()=>{const c=clubById.get(b.dataset.kxClubPublic);if(c?.social_profile_id)openKombaxPublicProfile(c.social_profile_id);}));
    document.querySelectorAll('[data-kx-club-visibility]').forEach(button=>{
      const club=clubById.get(button.dataset.kxClubVisibility);
      button.addEventListener('click',async()=>{
        if(!club||button.disabled||state.session?.support_mode)return;
        const actor=accountContextKey(state.session,client.session?.user?.id);
        const current=()=>button.isConnected&&actor===accountContextKey(state.session,client.session?.user?.id);
        button.disabled=true;
        try{
          if(!await repos.clubPublic.canEdit(club.club_id)){if(current())toast(t('profile.contextual.unavailable'),'warning');return;}
          if(!current())return;
          const profile=await repos.clubPublic.one(club.club_id);
          if(!current())return;
          if(!profile||profile.editable!==true||String(profile.club_id)!==String(club.club_id)){toast(t('profile.contextual.unavailable'),'warning');return;}
          const {editClubPublicProfile}=await import('./club-profile.js');
          if(current())editClubPublicProfile(profile);
        }catch(error){if(current())setError(error);}
        finally{if(current())button.disabled=false;}
      });
    });
    document.querySelectorAll('[data-kx-club-security]').forEach(b=>b.addEventListener('click',()=>openAuthenticatedPasswordChange({onComplete:()=>renderDirectProfiles({onBack})})));
    document.querySelectorAll('[data-kx-club-support]').forEach(b=>b.addEventListener('click',()=>openSupportPrivacyCenter({subjectType:'club',subjectId:b.dataset.kxClubSupport,title:'Privacidad y soporte del club',canAuthorize:true})));
    document.querySelectorAll('[data-kx-membership-enter]').forEach(b=>b.addEventListener('click',async()=>{
      if(b.disabled)return;
      b.disabled=true;
      try{
        const mode=b.dataset.kxMembershipMode;
        const role=mode==='tutor'?'familia':mode==='alumno'?'alumno':b.dataset.kxMembershipRole||null;
        await enterWorkspaceTarget({kind:'club',slug:b.dataset.kxMembershipEnter,role,socioId:b.dataset.kxMembershipSocio||null});
      }catch(error){b.disabled=false;setError(error);}
    }));
    document.querySelectorAll('[data-kx-membership-social]').forEach(b=>b.addEventListener('click',()=>openGlobalArea(renderKombaxSocial,{onBack,title:'KOMBAX Social'})));
    document.querySelectorAll('[data-kx-member-public-open]').forEach(b=>b.addEventListener('click',()=>openKombaxPublicProfile(b.dataset.kxMemberPublicOpen)));
    document.querySelectorAll('[data-kx-member-public-link]').forEach(b=>b.addEventListener('click',()=>renderClubDirectory({onBack:()=>renderDirectProfileHub({onBack}),mode:'member'})));
    document.querySelectorAll('[data-kx-profile-verify]').forEach(b=>{const p=profileById.get(b.dataset.kxProfileVerify);b.addEventListener('click',()=>{if(!p||p.tipo==='espectador')return;saveAndSubmitApplication(p.tipo,{profile:p,onBack});});});
    document.querySelectorAll('[data-kx-profile-album]').forEach(b=>{const p=profileById.get(b.dataset.kxProfileAlbum);b.addEventListener('click',()=>openAlbum(p,{onBack}).catch(setError));});
    document.querySelectorAll('[data-kx-application-edit]').forEach(b=>{const a=applications.find(x=>x.id===b.dataset.kxApplicationEdit),p=profileById.get(a?.perfil_directo_id);b.addEventListener('click',()=>saveAndSubmitApplication(a.tipo,{profile:p,application:a,onBack}));});
    document.querySelectorAll('[data-kx-application-withdraw]').forEach(b=>b.addEventListener('click',()=>confirmDialog('Retirar solicitud','La solicitud dejará de revisarse. El historial no se falsifica ni se elimina.',async()=>{await repos.kombaxProfiles.withdrawApplication(b.dataset.kxApplicationWithdraw);toast('Solicitud retirada');await renderDirectProfileHub({onBack});},{confirmText:'Eliminar',danger:true})));
    if(!supportDirect&&!state.session?.support_mode){
      const available=withPersonalWorkspace(workspaceSettings?accountWorkspaceTargets({profiles,clubs:teamMemberships||[],settings:workspaceSettings}):[]);
      document.querySelector('.kx-hub-header')?.insertAdjacentHTML('afterend',workspaceOverviewHtml({targets:available,selected:lastSpace,unavailable:!workspaceSettings,account:state.session}));
      const root=document.querySelector('.kx-space-overview');
      bindWorkspaceOverview(root,available,enterWorkspaceTarget,humanError);
      root?.querySelector('[data-kx-space-discover]')?.addEventListener('click',()=>openGlobalArea(()=>renderSportDirectory({onBack:()=>renderDirectProfileHub({onBack})}),{onBack:()=>renderDirectProfileHub({onBack}),title:sportDirectoryTitle()}));

    }
    mountWorkspaceSearch({profiles,preferenceById,onRefresh:()=>renderDirectProfileHub({onBack})});
    if(!supportDirect&&!state.session?.support_mode){organizeAccountSections({management:!!section,section});if(section)revealAccountSection(section,{focus:true});}
    const newlyCreatedId=sessionStorage.getItem('kombax_new_profile_id');
    const newlyCreated=newlyCreatedId?profileById.get(newlyCreatedId):null;
    if(newlyCreated&&commercialAudienceForType(newlyCreated.tipo)&&selectedCommercialPlan(newlyCreated.tipo).plan_code){
      sessionStorage.removeItem('kombax_new_profile_id');
      setTimeout(()=>saveAndSubmitApplication(newlyCreated.tipo,{profile:newlyCreated,onBack}),420);
    }else if(pilotPending()){
      setTimeout(()=>openPilotClubActivation({onBack}),260);
    }else if(pendingType==='miembro_familia'){
      setTimeout(()=>openMemberPublicProfileSetup({onBack}),220);
    }else if(pendingType&&directTypes.some(t=>t.id===pendingType&&!t.disabled&&!t.baseOnly)&&['competidor','marca','federacion','profesional','media','espectador'].includes(pendingType)){
      profileEditor(pendingType,{onBack,memberProfiles});
    }else if(pendingType==='club'&&!applications.some(a=>a.tipo==='club'&&['submitted','under_review','needs_information'].includes(a.estado))){
      saveAndSubmitApplication('club',{onBack});
    }
    sessionStorage.removeItem('kombax_pending_profile_type');
  }catch(error){if(!stillLoading())return;setError(error);setAppHtml(`<main class="kombax-gateway gateway-premium"><section class="gateway-directory premium-surface"><h1>${t('marketing.accountAccess.loadError')}</h1><button class="btn btn-primary" id="kx-account-retry" type="button">${t('marketing.accountAccess.retry')}</button></section></main>`);document.getElementById('kx-account-retry')?.addEventListener('click',()=>renderDirectProfileHub({onBack,pendingType}));}
}

function chooseCommercialPlan(type,{onBack,application=null,profile=null,memberProfiles=[],returnView=null}={}){
  const audience=commercialAudienceForType(type);
  if(!audience){profileEditor(type,{profile,onBack,memberProfiles});return;}
  closeModal();
  renderPlanServices({audience,onBack:returnView||onBack,onSelectPlan:selection=>{
    rememberCommercialSelection(type,selection.plan_code,selection.billing_cycle);
    if(!globalAuthenticated()){sessionStorage.setItem('kombax_pending_profile_type',type);authChoice({onBack,pendingType:type});return;}
    if(type==='club'||profile){saveAndSubmitApplication(type,{profile,application,onBack});return;}
    profileEditor(type,{onBack,memberProfiles});
  }});
}
function chooseClubPlan(options={}){chooseCommercialPlan('club',options);}
function startCommercialOnboarding(selection,{onBack}={}){
  const type=({club:'club',brand:'marca',federation:'federacion'})[selection?.audience];
  if(!type)return;
  rememberCommercialSelection(type,selection.plan_code,selection.billing_cycle);
  if(!globalAuthenticated()){sessionStorage.setItem('kombax_pending_profile_type',type);authChoice({onBack,pendingType:type});return;}
  if(type==='club')saveAndSubmitApplication('club',{onBack});else profileEditor(type,{onBack});
}

function chooseProfileType({onBack,memberProfiles=[],policy=activeAccountPolicy}={}){
  const available=onboardingProfileTypes().filter(x=>!x.disabled&&canRequestAccountProfile(x.id,policy));
  if(!available.length){toast('No hay nuevos perfiles compatibles pendientes de añadir en esta cuenta.','warning');return;}
  const {wrap}=openDetail({title:'Solicitar un perfil',subtitle:'Elige qué quieres hacer con tu cuenta. Abrir una opción no crea un perfil ni envía una solicitud.',width:'740px',className:'kx-profile-request-modal',body:profileRequestOptionsHtml(available,{isOrganization:t=>Boolean(commercialAudienceForType(t))})});
  wrap.querySelectorAll('[data-kx-pick]').forEach(b=>b.addEventListener('click',()=>{
    const type=b.dataset.kxPick;
    const reopen=()=>renderDirectProfileHub({onBack,openProfilePicker:true});
    closeModal();
    if(type==='miembro_familia'){renderMemberFamilyPresentation({onBack:reopen});return;}
    renderIdentityPresentation(type,{onBack:reopen,memberProfiles});
  }));
}

export function renderDirectProfiles({onBack}){
  if(state.session?.id){openMyAccount({onBack});return;}
  const onboardingTypes=onboardingProfileTypes();
  setAppHtml(`<main class="kombax-gateway direct-mode gateway-premium" data-kombax-view="profiles">
    <div class="gateway-ambient" aria-hidden="true"><i></i><i></i><i></i></div>
    <section class="gateway-directory premium-surface">
      <div class="gateway-directory-top"><button class="gateway-icon-button" id="direct-back" type="button" aria-label="${t('marketing.gateway.actions.back')}">${icon('chevronLeft',{size:22})}</button>${mark({compact:true})}<span class="gateway-directory-step">CUENTA GRATUITA KOMBAX</span></div>
      <div class="kx-direct-auth-row"><button class="btn btn-primary" id="kx-free-account">Crear cuenta gratuita</button><button class="btn btn-ghost" id="kx-existing-account">Ya tengo cuenta KOMBAX</button></div><header><span class="gateway-eyebrow">IDENTIDAD KOMBAX</span><h1>${esc(t('marketing.space.manage'))}</h1><p>Crea una única cuenta KOMBAX gratuita y elige tu recorrido. Crear la cuenta no te convierte automáticamente en Espectador ni concede una identidad oficial. Podrás explorar Social, Showcase y Events mientras completas el perfil que corresponda.</p><button class="btn btn-ghost btn-sm" id="kx-direct-pricing" type="button">Ver todos los planes y precios</button></header>
      <div class="direct-profile-grid">${onboardingTypes.map(t=>`<button class="direct-profile-card ${t.disabled?'is-disabled':''}" type="button" style="--profile-accent:${t.accent}" data-profile-type="${esc(t.id)}" ${t.disabled?'disabled':''}><div class="direct-profile-icon">${featureIcon(t.icon,{size:58})}</div><div class="direct-profile-copy"><span>${esc(t.id==='espectador'?'EXPLORAR GRATIS':t.id==='miembro_familia'?'VINCULACIÓN CON CLUB':t.applicationOnly?'SOLICITUD + VERIFICACIÓN':'PERFIL + VERIFICACIÓN')}</span><h2>${esc(t.label)}</h2><p>${esc(t.description)}</p></div><footer><b>${t.disabled?`${icon('lock',{size:13})} PENDIENTE`:`${icon('arrowUpRight',{size:13})} CONOCER RECORRIDO`}</b><span>${icon('chevronRight',{size:18})}</span></footer></button>`).join('')}</div>
      <div class="gateway-safety-note"><span class="gateway-safety-icon">${icon('shieldCheck',{size:22})}</span><div><strong>Una cuenta, un Perfil Social, varias capacidades</strong><p>Tu Perfil Social personal no se duplica. Puedes ser Miembro, Competidor y Profesional con la misma cuenta. Los roles de Club, las verificaciones y las suscripciones de organizaciones se gestionan por separado.</p></div></div>

    </section>
  </main>`);
  document.getElementById('direct-back')?.addEventListener('click',onBack);
  document.querySelectorAll('[data-profile-type]:not(:disabled)').forEach(card=>card.addEventListener('click',()=>{const type=card.dataset.profileType;if(type==='miembro_familia'){renderMemberFamilyPresentation({onBack:()=>renderDirectProfiles({onBack})});return;}renderIdentityPresentation(type,{onBack:()=>renderDirectProfiles({onBack})});}));
  document.getElementById('kx-direct-pricing')?.addEventListener('click',()=>renderCommercialDiscovery({onBack:()=>renderDirectProfiles({onBack}),onSelectPlan:selection=>startCommercialOnboarding(selection,{onBack})}));
  document.getElementById('kx-free-account')?.addEventListener('click',()=>authChoice({onBack:()=>renderDirectProfiles({onBack})}));
  document.getElementById('kx-existing-account')?.addEventListener('click',()=>openGlobalAuth({onBack,mode:'login'}));
}

// The choice selects a destination, never grants a profile or a permission.
export async function finishAccountEntry({onBack,pendingType='',destination='direct'}={}){
  if(pendingType==='espectador'){pendingType='';destination='explore';sessionStorage.removeItem('kombax_pending_profile_type');}
  if(state.session?.signup_link_error){toast('No se pudo confirmar la solicitud. Revisa la vinculación desde Mis espacios.','warning');return renderDirectProfileHub({onBack,pendingType});}
  if(state.session?.signup_link_pending){toast('Solicitud de vinculación registrada. El club debe aprobar el acceso.');return renderDirectProfileHub({onBack,pendingType});}
  if(pendingType||pilotPending())return renderDirectProfileHub({onBack,pendingType});
  if(destination==='account'||state.session?.platform_legal_required||state.session?.birth_date_required)return renderDirectProfileHub({onBack,pendingType});
  const sportId=new URLSearchParams(location.search).get('sport_id');if(sportId)return openGlobalArea(()=>renderSportDirectory({detail:sportId}),{onBack:()=>renderGlobalHome({onBack}),title:sportDirectoryTitle()});
  try{
    const [profiles,clubs,settings,applications]=await Promise.all([repos.kombaxProfiles.mine(),backend.accountClubs(),repos.kombaxProfiles.workspaceSettings(),repos.kombaxProfiles.applications()]);
    const targets=accountWorkspaceTargets({profiles,clubs,settings}),route=accountEntryDestination(targets,{destination,applications,supportMode:state.session?.support_mode});
    if(route.kind==='workspace')return enterWorkspaceTarget(route.target);
    if(route.kind==='explore')return enterPersonalExploration({onBack});
    await renderDirectProfileHub({onBack});
    if(route.kind==='select')return openWorkspaceIdentitySelector({targets});
  }catch(error){setError(error);return renderDirectProfileHub({onBack});}
}

// The account itself is an independent private context, not a new identity or subscription.
export async function enterPersonalExploration({onBack,preserveLocation=false}={}){
  if(!state.session?.id||state.session?.support_mode)return;
  if(state.session?.club_id||state.session?.scope!=='kombax')await backend.switchGlobal();
  if(state.session?.platform_legal_required||state.session?.birth_date_required)return renderDirectProfileHub({onBack});
  clearPersonalWorkspaceNavigation();selectPersonalExploration();
  if(!preserveLocation)writeWorkspaceLocation('personal',{hash:''});
  return renderGlobalHome({onBack});
}

export async function enterWorkspaceTarget(target){
  if(target?.kind==='personal')return enterPersonalExploration();
  if(target.kind==='club'){
    await backend.switchClub(target.slug,{role:target.role||null});
    if(target.socioId){
      try{const selected=selectApprovedMember(await repos.portal.visibleMembers(),target.socioId,{explicit:true});if(!selected)throw new Error('KOMBAX_MEMBERSHIP_UNAVAILABLE');state.selectSocio(selected.id);}
      catch(error){await backend.switchGlobal();throw error;}
    }
    clearPersonalWorkspaceNavigation();
    writeWorkspaceLocation(sessionWorkspaceKey(state.session),{hash:'workspace'});location.reload();return;
  }
  return openManagedIdentity(target.id);
}

export async function openManagedIdentity(profileId,{navigationGuard=()=>true,preserveLocation=false}={}){
  if(state.session?.club_id&&!state.session?.support_mode)await backend.switchGlobal();
  if(!navigationGuard())return;
  if(!state.session?.support_mode){
    const viewer=accountContextKey(state.session,client.session?.user?.id);
    const [profiles,settings]=await Promise.all([repos.kombaxProfiles.mine(),repos.kombaxProfiles.workspaceSettings()]);
    if(!navigationGuard()||viewer!==accountContextKey(state.session,client.session?.user?.id))return;
    if(!Array.isArray(settings)||!accountWorkspaceTargets({profiles,settings}).some(x=>x.kind==='profile'&&String(x.id)===String(profileId)))throw new Error('KOMBAX_PROFILE_UNAVAILABLE');
  }
  const account=()=>renderDirectProfileHub({onBack:()=>renderGlobalHome()}),back=()=>openManagedIdentity(profileId);
  await renderManagedProfileHub(profileId,{onBack:account,navigationGuard,
    onSocial:()=>openGlobalArea(renderKombaxSocial,{onBack:back,title:'KOMBAX Social'}),
    onShowcase:(view,selectedId,options={})=>openGlobalArea(view==='manage'?()=>renderMyShowcase({profileId:selectedId||profileId,...options,onBack:back}):renderShowcase,{onBack:back,title:view==='manage'?'Mi Showcase':'KOMBAX Showcase'}),
    onEvents:()=>openGlobalArea(renderKombaxEvents,{onBack:back,title:'KOMBAX Events'}),
    onDiscover:()=>openGlobalArea(()=>renderSportDirectory({onBack:back}),{onBack:back,title:sportDirectoryTitle()}),
    onProfessionalOps:id=>renderProfessionalOperations(id,{onBack:back,onEvents:()=>openGlobalArea(renderKombaxEvents,{onBack:back,title:'KOMBAX Events'})})});
  if(!preserveLocation&&navigationGuard()&&!state.session?.support_mode&&String(usageWorkspaceContext()?.profileId)===String(profileId))writeWorkspaceLocation(`profile:${profileId}`,{hash:''});
}

// Resolve URL hints against fresh account grants before entering a workspace.
export async function restoreWorkspaceLocation({renderClub,onBack,navigationGuard=()=>true}={}){
  const key=readWorkspaceLocation();
  if(!navigationGuard()||!key||!state.session?.id||state.session.support_mode||state.session.platform_legal_required||state.session.birth_date_required)return false;
  const actor=state.session.id,authActor=client.session?.user?.id;
  const current=()=>navigationGuard()&&state.session?.id===actor&&client.session?.user?.id===authActor&&readWorkspaceLocation()===key;
  try{
    if(key.startsWith('club:')){
      const clubs=await backend.accountClubs();if(!current())return false;
      const target=accountWorkspaceTargets({clubs}).find(x=>x.key===key);
      if(!target)throw new Error('KOMBAX_MEMBERSHIP_UNAVAILABLE');
      if(sessionWorkspaceKey(state.session)!==key)await backend.switchClub(target.slug,{role:target.role});
      if(!current()||sessionWorkspaceKey(state.session)!==key)return false;
      clearPersonalWorkspaceNavigation();renderClub?.();return true;
    }
    if(state.session.scope!=='kombax')await backend.switchGlobal();
    if(!current())return false;
    if(key==='personal'){await enterPersonalExploration({onBack,preserveLocation:true});return true;}
    const [profiles,settings]=await Promise.all([repos.kombaxProfiles.mine(),repos.kombaxProfiles.workspaceSettings()]);
    if(!current())return false;
    const target=Array.isArray(settings)&&accountWorkspaceTargets({profiles,settings}).find(x=>x.key===key);
    if(!target)throw new Error('KOMBAX_PROFILE_UNAVAILABLE');
    await openManagedIdentity(target.id,{navigationGuard:current,preserveLocation:true});if(!current())return false;
    if(String(usageWorkspaceContext()?.profileId)!==String(target.id))throw new Error('KOMBAX_PROFILE_UNAVAILABLE');
    return true;
  }catch(error){
    if(!current())return false;
    // A revoked link must never restore the former club shell or another Social actor.
    clearPersonalWorkspaceNavigation();closeModal();
    if(state.session?.club_id){try{await backend.switchGlobal();}catch{await backend.signOut().catch(()=>{});}}
    if(!navigationGuard()||readWorkspaceLocation()!==key||(!current()&&state.session?.id))return false;
    writeWorkspaceLocation(null,{replace:true,hash:''});
    if(state.session?.id&&state.session.scope==='kombax'){
      selectPersonalExploration();renderGlobalHome({onBack});
    }else onBack?.();
    toast(humanError(error),'warning');return true;
  }
}
export async function openManagedIdentityMedia(profileId,{onChanged}={}){
  const profile=(await repos.kombaxProfiles.mine()).find(p=>p.id===profileId);
  if(!profile)throw new Error('No tienes acceso a esta identidad.');
  return openAlbum(profile,{onChanged});
}

export async function editManagedIdentity(profileId){
  const profile=(await repos.kombaxProfiles.mine()).find(p=>p.id===profileId);
  if(!profile)throw new Error('No tienes acceso a esta identidad.');
  return profileEditor(profile.tipo,{profile,onSaved:()=>openManagedIdentity(profileId)});
}

export async function openWorkspaceIdentitySelector({targets=null,onSelect=null,onPersonalProfile=null}={}){
  const before=state.session, contextKey=accountContextKey(before,client.session?.user?.id), beforeProfile=usageWorkspaceContext()?.profileId||null;
  const sameContext=()=>contextKey===accountContextKey(state.session,client.session?.user?.id)&&(usageWorkspaceContext()?.profileId||null)===beforeProfile;
  try{
    if(!before?.id||before.support_mode)return;
    if(!targets&&!onSelect){const existing=document.querySelector('[data-kombax-view="profile-hub"] .kx-space-overview');if(existing){if(!existing.offsetParent)document.querySelector('[data-kx-spaces-back]')?.click();existing.scrollIntoView({block:'start'});return;}}
    if(!targets){
      const [profiles,clubs,settings]=await Promise.all([repos.kombaxProfiles.mine().catch(()=>null),backend.accountClubs().catch(()=>null),repos.kombaxProfiles.workspaceSettings().catch(()=>null)]);
      if(!sameContext())return;
      // The server catalog is authoritative after revocation. A cached session
      // facet can supplement presentation only when that exact role remains granted.
      const available=Array.isArray(clubs)?[...clubs]:[];
      const freshRoles=available.find(x=>String(x.club_id)===String(before.club_id))?.roles||[];
      const currentRoles=availableClubSpaces(before.memberships||[],before.club_id,before.club_space_facets||[]).filter(role=>freshRoles.includes(role));
      if(before.club_id&&before.club?.slug&&currentRoles.length)available.push({club_id:before.club_id,club:before.club,roles:currentRoles});
      targets=accountWorkspaceTargets({profiles:Array.isArray(settings)&&Array.isArray(profiles)?profiles:[],clubs:available,settings});
    }
    const session=state.session, context=usageWorkspaceContext();
    if(!onSelect)targets=withPersonalWorkspace(targets);
    const isCurrent=x=>x.kind==='personal'?!session?.club_id&&!context?.profileId:x.kind==='club'?Boolean(session?.club_id&&x.id===session.club_id&&(!x.role||x.role===session.rol)):Boolean(context?.profileId===x.id);
    const current=targets.find(isCurrent)?.key;
    const buttons=workspaceCardsHtml(targets,{selected:current,selectedCopy:'active',compact:true});
    const action=(key,iconName,label)=>`<button class="kx-account-quick-action" type="button" data-account-action="${esc(key)}">${icon(iconName,{size:19})}<span>${esc(label)}</span>${icon('chevronRight',{size:15})}</button>`;
    const owner=!onSelect?workspaceOwnerHtml(session):'';
    const complementary=onSelect?'':`<section class="kx-account-quick-links">${onPersonalProfile?action('personal','user',accountCenterCopy('personalDetails')):action('settings','user',accountCenterCopy('personalDetails'))}${action('account','settings',accountCenterCopy('manage'))}${action('profiles','idCard',accountCenterCopy('publicProfiles'))}${action('billing','wallet',accountCenterCopy('billing'))}${action('expand','plus',accountCenterCopy('createIdentity'))}${before.platform_admin===true?action('owner','shieldCheck','Owner'):''}${action('logout','logOut',accountCenterCopy('logout'))}</section>`;
    const modal=openDetail({title:accountSpacesTitle(),subtitle:workspaceCopy('lead'),body:`<div class="kx-account-quick-panel">${owner}${buttons||'<p>'+esc(workspaceCopy('none'))+'</p>'}${complementary}<p data-workspace-open-error role="alert" hidden></p></div>`});
    const options=[...modal.wrap.querySelectorAll('[data-workspace-target]')];
    const errorBox=modal.wrap.querySelector('[data-workspace-open-error]');
    const valid=()=>sameContext()&&modal.wrap.isConnected;
    options.forEach(b=>b.addEventListener('click',async()=>{
      if(b.disabled||!valid())return;
      errorBox.hidden=true;options.forEach(option=>option.disabled=true);
      try{const target=targets[Number(b.dataset.workspaceTarget)];if(!target)return;await (onSelect?onSelect(target):enterWorkspaceTarget(target));if(modal.wrap.isConnected)closeModal();}
      catch(error){options.forEach(option=>option.disabled=false);errorBox.textContent=humanError(error);errorBox.hidden=false;b.focus();}
    }));
    modal.wrap.querySelectorAll('[data-account-action]').forEach(button=>button.addEventListener('click',async()=>{
      if(!valid())return;
      const key=button.dataset.accountAction;
      closeModal();
      try{
        if(key==='spectator')return await enterPersonalExploration();
        if(key==='personal'&&onPersonalProfile)return await onPersonalProfile();
        if(key==='owner'&&state.session?.platform_admin===true){const {renderPlatformAdminAccess,renderPlatformAdminConsole}=await import('./platform-admin-access.js');return renderPlatformAdminAccess({onCancel:()=>renderGlobalHome(),onSuccess:renderPlatformAdminConsole});}
        if(key==='logout'){await backend.signOut();location.assign('/');return;}
        return await openMyAccount({direct:true,section:['account','profiles'].includes(key)?'profiles':key==='billing'?'services':key==='settings'?'settings':null,openProfilePicker:key==='expand',onBack:beforeProfile?()=>openManagedIdentity(beforeProfile):()=>renderGlobalHome()});
      }catch(error){setError(error);}
    }));
  }catch(error){setError(error);}
}

// The complete account center keeps all existing nodes and listeners, but
// exposes a single compact summary and opens management areas progressively.
function revealAccountSection(section,{focus=false}={}){
 const root=document.querySelector('[data-kombax-view="profile-hub"] .gateway-directory');
 const el=root?.querySelector('[data-account-section="'+section+'"]');
 if(!el)return;
 const panel=el.closest('.kx-account-panel');
 if(panel){for(const p of root.querySelectorAll('.kx-account-panel'))p.open=p===panel;}
 if(focus){el.scrollIntoView({block:'start'});el.setAttribute('tabindex','-1');el.focus({preventScroll:true});}
}
function organizeAccountSections({management=false,section=null}={}){
  const root=document.querySelector('[data-kombax-view="profile-hub"] .gateway-directory');
  const header=root?.querySelector('.kx-hub-header');
  if(!root||!header)return;
  // Hero already contains the main heading; do not repeat it or repeat account email above the chooser.
  header.querySelector('h1')?.remove();
  header.style.display='none'; // Brand hero already explains the selector; details live in account management.
  const accountActions=header.querySelector('[data-account-section="settings"]');
  const filters=root.querySelector('.kx-workspace-filters');
  const invite=root.querySelector('#kx-fed-account-invitations');
  const container=document.createElement('section');container.className='kx-account-center-panels';container.setAttribute('aria-label',accountCenterCopy('manage'));
  const panels=[
    {key:'identities',label:'identities',symbol:'users',sections:['clubs','organizations','profiles'],actions:['kx-new-profile','kx-sport-id']},
    {key:'verification',label:'requests',symbol:'shieldCheck',sections:['verification'],actions:[]},
    {key:'billing',label:'billing',symbol:'wallet',sections:['services'],actions:['kx-open-plans']},
    {key:'settings',label:'security',symbol:'settings',sections:[],actions:['kx-account-privacy','kx-account-support']},
    {key:'activity',label:'activityHelp',symbol:'sparkles',sections:[],actions:['kx-open-social','kx-open-showcase','kx-open-events','kx-open-resources']}
  ];
  for(const item of panels){
    const detail=document.createElement('details');detail.className='kx-account-panel';detail.dataset.accountPanel=item.key;
    detail.innerHTML=`<summary>${icon(item.symbol,{size:20})}<span>${esc(accountCenterCopy(item.label))}</span>${icon('chevronDown',{size:16})}</summary><div class="kx-account-panel-body"></div>`;
    const body=detail.querySelector('.kx-account-panel-body');
    if(item.key==='settings'){const pushAccount=client.session?.user?.id;void mountWebPushSettings(body,{account:pushAccount,rpc:(name,args)=>client.rpc(name,args),locale:document.documentElement.lang,current:()=>!!pushAccount&&client.session?.user?.id===pushAccount&&!state.session?.support_mode});}
    if(item.key==='identities'){if(filters)body.append(filters);if(invite)body.append(invite);const onboarding=root.querySelector('[data-profile-onboarding]');if(onboarding)body.append(onboarding);}
    if(item.key==='settings'&&accountActions){
      const privateDetails=document.createElement('div');privateDetails.className='kx-account-private-info';
      privateDetails.innerHTML=`<strong>${esc(accountCenterCopy('personalDetails'))}</strong><span>${esc([state.session?.nombre,state.session?.apellidos].filter(Boolean).join(' '))}</span>${state.session?.telefono?`<span>${esc(state.session.telefono)}</span>`:''}`;
      body.append(privateDetails,accountActions);
    }
    if(item.key==='activity'){const discover=root.querySelector('[data-kx-space-discover]');if(discover)body.append(discover);}
    const nodes=item.sections.map(key=>root.querySelector('[data-account-section="'+key+'"]')).filter(Boolean);for(const node of nodes)body.append(node);
    const actions=document.createElement('div');actions.className='kx-account-panel-actions';
    for(const id of item.actions){const node=root.querySelector('#'+id);if(node)actions.append(node);}
    if(actions.childElementCount)body.prepend(actions);
    container.append(detail);
  }
  // Existing node references and bound listeners move with their elements.
  const legacyActions=root.querySelector('.kx-hub-actions');if(legacyActions&&!legacyActions.childElementCount)legacyActions.remove();
  (root.querySelector('.kx-space-overview')||header).after(container);
  container.querySelectorAll('summary').forEach(summary=>summary.addEventListener('click',()=>{
    const detail=summary.parentElement;if(!detail.open)for(const other of container.querySelectorAll('.kx-account-panel'))if(other!==detail)other.open=false;
  }));
  // Keep the search inside identity management, rather than a second selector on the landing screen.
  container.querySelectorAll('[data-kx-profile-security],[data-kx-club-security]').forEach(node=>node.remove());
  container.querySelectorAll('[data-kx-profile-support],[data-kx-club-support]').forEach(node=>{
    node.textContent=t('profile.contextual.supportAuthorization');
  });
  const overview=root.querySelector('.kx-space-overview');
  const manage=root.querySelector('[data-kx-space-manage]');
  if(manage)manage.textContent=accountCenterCopy('manage');
  const create=root.querySelector('#kx-new-profile');
  if(create&&manage){const action=document.createElement('button');action.type='button';action.className='btn btn-primary btn-sm';action.dataset.kxSpaceCreate='';action.textContent=accountCenterCopy('createIdentity');action.addEventListener('click',()=>create.click());manage.before(action);}
  const back=document.createElement('button');back.type='button';back.className='btn btn-ghost btn-sm';back.dataset.kxSpacesBack='';back.innerHTML=`${icon('chevronLeft',{size:16})} ${esc(accountSpacesTitle())}`;
  container.insertAdjacentHTML('afterbegin',workspaceOwnerHtml(state.session));container.prepend(back);
  const showManagement=show=>{if(overview)overview.style.display=show?'none':'';container.style.display=show?'':'none';if(show&&!container.querySelector('.kx-account-panel[open]'))container.querySelector('[data-account-panel="identities"]').open=true;};
  manage?.addEventListener('click',()=>showManagement(true));back.addEventListener('click',()=>showManagement(false));
  const quick=root.querySelector('.kx-space-quick');if(quick&&!quick.childElementCount)quick.remove();
  showManagement(management);
}
function mountWorkspaceSearch({profiles,preferenceById,onRefresh}){
  const cards=[...document.querySelectorAll('[data-workspace-profile],.kx-club-identity,.kx-team-club,.kx-member-identity')];
  const box=document.createElement('section');box.className='kx-workspace-filters';box.innerHTML=`<label>Buscar identidades o clubes<input type="search" data-workspace-search placeholder="Nombre del perfil o club"></label><label>Tipo<select data-workspace-type><option value="">Todos</option>${[...new Set(['club',...profiles.map(p=>p.tipo)])].map(type=>`<option value="${esc(type)}">${esc(TYPE_LABEL[type]||type)}</option>`).join('')}</select></label><label>Mostrar<select data-workspace-state><option value="active">Activos</option><option value="archived">Archivados</option><option value="all">Todos</option></select></label><p data-workspace-search-result role="status"></p>`;
  (document.querySelector('.kx-space-overview')||document.querySelector('.kx-hub-header'))?.after(box);

  for(const card of cards){const profile=profiles.find(p=>p.id===card.dataset.workspaceProfile),prefs=preferenceById.get(String(profile?.id));card.dataset.workspaceType=profile?.tipo||'club';card.dataset.workspaceArchived=String(Boolean(prefs?.archived));card.dataset.workspaceName=profile?.nombre_publico||card.querySelector('header strong')?.textContent||card.textContent;
    if(profile){const button=document.createElement('button');button.type='button';button.className='btn btn-ghost btn-sm';button.textContent='Gestionar identidad';button.dataset.workspaceAdministration=profile.id;button.addEventListener('click',()=>openProfileAdministration(profile,{onRefresh}));card.querySelector('footer')?.appendChild(button);}
  }
  const filter=()=>{const text=box.querySelector('[data-workspace-search]').value.trim().toLocaleLowerCase(),type=box.querySelector('[data-workspace-type]').value,status=box.querySelector('[data-workspace-state]').value;let visible=0;
    cards.forEach(card=>{const archived=card.dataset.workspaceArchived==='true',show=(!text||card.dataset.workspaceName.toLocaleLowerCase().includes(text))&&(!type||type===card.dataset.workspaceType)&&(status==='all'||(status==='archived'?archived:!archived));card.hidden=!show;if(show)visible++;});box.querySelector('[data-workspace-search-result]').textContent=`${visible} espacios encontrados`;
  };
  box.querySelectorAll('input,select').forEach(input=>{input.addEventListener('input',filter);if(input.tagName==='SELECT')input.addEventListener('change',filter);});filter();
}
window.addEventListener('kx-personal-navigate',async event=>{
  try{
    if(!state.session?.id||state.session.support_mode)return;
    const target=event.detail?.target;
    if(target==='logout'){await backend.signOut();location.assign('/');return;}
    if(state.session.scope!=='kombax')await backend.switchGlobal();
    if(target==='conversations'){
      const workspace=usageWorkspaceContext();
      const profileId=workspace?.profileId;
      const assistProfile=profileId&&workspace.modules.some(m=>m==='assist_management')?{profileId,profileType:workspace.type}:null;
      const onBack=profileId?()=>openManagedIdentity(profileId):()=>renderGlobalHome();
      const accountId=state.session.id;
      const onPersonalActivity=profileId?()=>{
        // Explicit navigation to the account inbox, never an identity data merge.
        if(state.session?.id!==accountId||state.session?.scope!=='kombax'||state.session?.club_id||state.session?.support_mode||state.session?.platform_legal_required||state.session?.birth_date_required||usageWorkspaceContext()?.profileId!==profileId)return;
        clearPersonalWorkspaceNavigation();selectPersonalExploration();writeWorkspaceLocation('personal',{hash:''});
        const personalBack=()=>renderGlobalHome();return openGlobalArea(()=>renderKombaxConversations({context:{onBack:personalBack}}),{title:t('navigation.products.messaging'),onBack:personalBack,messaging:true});
      }:null;
      return openGlobalArea(()=>renderKombaxConversations({context:{onBack,assistProfile,onPersonalActivity}}),{title:t('navigation.products.messaging'),onBack,messaging:true});
    }
    clearPersonalWorkspaceNavigation();
    if(target==='home')return renderGlobalHome();
    if(target==='help')return renderResourceCenter({standalone:true,onBack:()=>renderGlobalHome()});
    if(target==='social')return openGlobalArea(renderKombaxSocial,{onBack:()=>renderGlobalHome(),title:'KOMBAX Social'});
    if(target==='showcase')return openGlobalArea(renderShowcase,{onBack:()=>renderGlobalHome(),title:'KOMBAX Showcase'});
    if(target==='events')return openGlobalArea(renderKombaxEvents,{onBack:()=>renderGlobalHome(),title:'KOMBAX Events'});
    if(target==='discover')return openGlobalArea(()=>renderSportDirectory({onBack:()=>renderGlobalHome()}),{onBack:()=>renderGlobalHome(),title:sportDirectoryTitle()});
    await renderDirectProfileHub({onBack:()=>renderGlobalHome()});
    const section={profile:'profiles',organizations:'clubs',services:'services',settings:'settings'}[target];
    if(section)revealAccountSection(section,{focus:true});
  }catch(error){setError(error);}
});

async function openOrganizationTrial(subjectType,subjectId){
 const module=await gatewayLazy('./organization-billing.js');return module.openOrganizationBilling(subjectType,subjectId);
}






