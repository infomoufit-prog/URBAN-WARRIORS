import { brandHero } from '../ui/brand-hero.js';
import { state } from '../core/state.js';
import { repos } from '../core/repositories.js';
import { esc } from '../core/utils.js';
import { pageHeader, setMainHtml, empty, toast, setError, openForm } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { openClubPublicProfile, openClubAlbum, editClubPublicProfile } from './club-profile.js';
import { openKombaxPublicProfile } from './public-profile.js';
import { openAuthenticatedPasswordChange } from './account-security.js';
import { renderClubFederationAdmin } from './federation-licenses.js';
import { migrationAssistBanner } from './competition-preparation.js';
import { openMigrationPreparation, openMigrationGuide } from './customer-operations.js';
import { openClubBrandCollaborationSettings } from './brand-business.js';
import { contentTranslationAttrs } from '../i18n/user-content-translation.js';
import { t } from '../i18n/index.js';

const PERMISSIONS=[
  ['social.act_as_club','Publicar y actuar como Club'],['profile.public.manage','Editar perfil público'],['showcase.manage','Gestionar Showcase'],['relations.manage','Gestionar Mi red'],['contacts.manage','Gestionar contactos']
];
function go(route){location.hash=`#${route}`;}
async function clubSocialProfile(){const rows=await repos.kombaxSocial.myProfiles();return rows.find(x=>x.sujeto_tipo==='club'&&String(x.club_id)===String(state.session?.club_id))||null;}
async function editPermissions(){
  try{
    const rows=await repos.kombaxIdentity.team();
    const targetOptions=rows.filter(x=>x.rol!=='direccion').map(x=>({value:x.perfil_id,label:`${x.nombre||'Miembro'} · ${x.coordinacion?'Coordinación':x.rol}`}));
    if(!targetOptions.length){toast('No hay otros miembros del equipo para configurar.');return;}
    openForm({title:'Permisos KOMBAX del equipo',subtitle:'Estos permisos permiten actuar públicamente en nombre del Club. Toda acción conserva el usuario real en auditoría.',fields:[{name:'perfil_id',label:'Miembro del equipo',type:'select',required:true,options:targetOptions},{name:'permiso',label:'Permiso',type:'select',required:true,options:PERMISSIONS.map(([value,label])=>({value,label}))},{name:'activo',label:'Conceder permiso',type:'checkbox',value:true,full:true}],submitText:'Guardar permiso',onSubmit:async v=>{await repos.kombaxIdentity.setTeamPermission(v.perfil_id,v.permiso,v.activo===true);toast('Permiso actualizado');await renderClubKombaxHub();}});
  }catch(error){setError(error);}
}
function section(title,body){
  return `<details class="kx-profile-secondary" style="border:1px solid var(--kx-line);border-radius:16px;background:#0d0f13;margin-top:12px;padding:12px 16px"><summary style="cursor:pointer;min-height:44px;font-weight:700;display:list-item;padding:12px 0">${esc(title)}</summary><div style="padding-top:8px">${body}</div></details>`;
}
function card(id,title,text,ico,actionLabel='Abrir'){
  return `<article class="kx-hub-card"><div class="kx-hub-icon">${icon(ico,{size:24})}</div><div><h3>${esc(title)}</h3><p>${esc(text)}</p></div><button type="button" class="btn btn-ghost" data-kx-hub="${esc(id)}">${esc(actionLabel)}</button></article>`;
}
export async function renderClubKombaxHub(){
  const club=state.session?.club,clubId=state.session?.club_id,actor=state.session?.id,role=state.session?.rol;const current=()=>state.session?.club_id===clubId&&state.session?.id===actor&&state.session?.rol===role;if(!club){setMainHtml(empty('Club no disponible','Selecciona un club para gestionar su identidad KOMBAX.'));return;}
  let publicProfile=null,social=null,album=[];
  try{[publicProfile,social,album]=await Promise.all([repos.clubPublic.one(state.session.club_id).catch(()=>null),clubSocialProfile().catch(()=>null),repos.clubPublic.album(state.session.club_id).catch(()=>[])]);}catch{}
  if(!current())return;
  const photos=(album||[]).filter(x=>x.tipo==='photo'&&x.estado!=='removed').length,videos=(album||[]).filter(x=>x.tipo==='video'&&x.estado!=='removed').length;
  const acting=social?`${social.nombre_publico||club.nombre} · Club`:`${publicProfile?.nombre_publico||club.nombre} · Club`;
  setMainHtml(`<div class="kx-club-hub">${brandHero({area:"profile",headline:"Mi perfil · Club",body:club.nombre_publico||club.nombre||""})}
    <section class="kx-acting-banner"><div>${icon('shieldCheck',{size:24})}</div><div><small>ESTÁS GESTIONANDO</small><strong>${esc(acting)}</strong><span>Las acciones públicas se atribuyen al Club; KOMBAX registra internamente qué miembro del equipo las realiza.</span></div></section>
    <section class="kx-hub-summary"><div class="kx-hub-brand">${publicProfile?.logo_url?`<img src="${esc(publicProfile.logo_url)}" alt="">`:`<span>${esc((club.nombre||'C').slice(0,2).toUpperCase())}</span>`}</div><div><span class="page-kicker">PERFIL PÚBLICO KOMBAX</span><h2>${esc(publicProfile?.nombre_publico||club.nombre)}</h2><p ${contentTranslationAttrs({contentId:publicProfile?.club_id||publicProfile?.id||club.id,contentType:'club_editorial',fieldName:publicProfile?.descripcion?'description':'motto',sourceLocale:publicProfile?.source_locale||publicProfile?.idioma||'',visibility:'public'})}>${esc(publicProfile?.descripcion||club.lema||'Completa el perfil público para presentar el club en KOMBAX.')}</p><div class="kx-hub-stats"><span>${photos}/10 fotos</span><span>${videos}/3 vídeos</span><span>${social?'Social activo':'Social pendiente'}</span></div></div><button class="btn btn-primary" id="kx-hub-public-preview">Ver como público</button></section>
    <div class="kx-hub-grid" data-kx-profile-primary>
      ${state.session?.support_mode?'':card('personal-sport-id','KOMBAX Sport ID',t('profile.sportId.personalAccess'),'idCard',t('prepilot.open'))}
      ${card('public','Perfil público','Logo, banner, descripción, disciplinas, ubicación, enlaces y datos visibles.','user','Gestionar')}
      ${card('album','Álbum','Hasta 10 fotos y 3 vídeos de 15 segundos. Avatar y portada no cuentan.','image','Gestionar')}
      ${card('personal','Mi perfil personal','Tu cuenta personal permanece separada de la identidad pública del Club.','user','Abrir')}
    </div>
    ${section('Gestión y servicios del club',`<div class="kx-hub-grid">
      ${card('community','Comunidad del Club','Publicaciones internas para miembros del club. No se muestran automáticamente en la red pública.','users','Abrir comunidad')}
      ${card('social','KOMBAX Social','Publica texto, fotos y vídeos en la red pública utilizando la identidad del Club.','activity','Ir a Social')}
      ${card('showcase','Showcase','Crea y gestiona el escaparate del Club. Club incluye 15 modelos; Premium amplía a 25 y ya incluye Commerce.','shoppingBag','Gestionar productos')}
      ${card('kombax-events','KOMBAX Events','Crea y gestiona eventos públicos. Premium incluye hasta 2 publicaciones al mes; Ticketing se activa aparte.','calendar','Gestionar eventos')}
      ${card('relations','Mi red','Federaciones, competidores, marcas y profesionales conectados de forma privada y confirmada.','network','Gestionar')}
      ${card('plans-services','Plan y servicios','Consulta tu plan KOMBAX, límites, fees y servicios puntuales disponibles.','creditCard','Ver planes')}
      ${card('federations','Federaciones y licencias','Gestiona múltiples Federaciones, federados, licencias, vencimientos y documentación administrativa de forma privada.','shieldCheck','Gestionar')}
      ${card('brand-collaboration','Colaboraciones y patrocinios','Decide expresamente si las Marcas pueden localizar al Club y enviar propuestas comerciales.','sparkles','Configurar')}
      ${card('contacts','Contactos','Solicitudes estructuradas recibidas y enviadas como Club.','message','Gestionar')}
      ${state.session?.rol==='direccion'?card('permissions','Permisos del equipo','Decide quién puede actuar como Club y gestionar cada área pública.','shield','Configurar'):''}
    </div>`)}
    ${section('Ayuda y seguridad',`${migrationAssistBanner()}<div class="kx-hub-grid">
      ${card('guides',t('prepilot.guides'),t('prepilot.guidesLead'),'fileText',t('prepilot.open'))}
      ${card('consulting',t('prepilot.consulting'),t('prepilot.consultingLead'),'sparkles',t('prepilot.open'))}
      ${card('migration-guide','Guía de migración','Tutorial para trasladar alumnos, grupos, cuotas, licencias y documentos desde Excel, CSV, PDF o imágenes, con revisión antes de importar.','fileText','Abrir guía')}
      ${card('security','Seguridad y acceso','Cambia la contraseña de tu cuenta personal verificando primero la contraseña actual.','lock','Cambiar contraseña')}
    </div>`)}
    <section class="kx-internal-separation"><div>${icon('lock',{size:22})}</div><div><strong>Información interna separada</strong><p>Alumnos, cuotas, asistencia, documentación, teléfonos, emails y datos familiares nunca forman parte del perfil público KOMBAX.</p></div></section>
  </div>`);
  document.querySelector('[data-kx-migration-assist]')?.addEventListener('click',openMigrationPreparation);
  document.getElementById('kx-hub-public-preview')?.addEventListener('click',()=>{if(current())return social?openKombaxPublicProfile(social.id):openClubPublicProfile(clubId);});
  document.querySelectorAll('[data-kx-hub]').forEach(b=>b.addEventListener('click',async()=>{
    if(!current())return;const a=b.dataset.kxHub;
    if(a==='community')go('community');
    else if(a==='public'){await openClubPublicProfile(clubId);}
    else if(a==='album'){const p=publicProfile||await repos.clubPublic.one(clubId);if(p&&current())openClubAlbum(p);}
    else if(a==='social')go('social');
    else if(a==='showcase')go('my-showcase');
    else if(a==='kombax-events')go('kombax-events');
    else if(a==='relations'){sessionStorage.setItem('kombax_social_view','relations');go('social');}
    else if(a==='plans-services')go('plans-services');
    else if(a==='guides')go('guides');
    else if(a==='consulting')go('consulting');
    else if(a==='migration-guide')openMigrationGuide();
    else if(a==='federations')renderClubFederationAdmin(state.session.club_id,{onBack:renderClubKombaxHub});
    else if(a==='brand-collaboration')openClubBrandCollaborationSettings(state.session.club_id);
    else if(a==='contacts'){sessionStorage.setItem('kombax_social_view','contacts');go('social');}
    else if(a==='permissions')editPermissions();
    else if(a==='personal')go('personal-profile');
    else if(a==='personal-sport-id')import('../ui/sport-id.js').then(m=>{if(current())return import('../core/sport-id-model.js').then(({sportIdClubRoleHint})=>m.openSportId({roleHint:sportIdClubRoleHint(state.session?.rol)}));}).catch(setError);
    else if(a==='security')openAuthenticatedPasswordChange({onComplete:()=>location.reload()});
  }));
}

// Staff context is the selected club, not the account's unrelated personal profile.
// Public editing, if granted at all, is always re-authorized by the server.
export async function renderClubStaffProfile(){
  const club=state.session?.club,clubId=state.session?.club_id,actor=state.session?.id,role=state.session?.rol;
  if(!club||!clubId||!actor||['alumno','familia'].includes(role)){setMainHtml(empty(t('profile.contextual.unavailable')));return;}
  const current=()=>state.session?.club_id===clubId&&state.session?.id===actor&&state.session?.rol===role;
  const p=await repos.clubPublic.one(clubId).catch(()=>null);
  if(!current())return;
  setMainHtml(`<section class="kx-club-hub">${brandHero({area:'profile',headline:t('navigation.routes.profile'),body:club.nombre||''})}${pageHeader(t('profile.contextual.publicProfile'),p?.nombre_publico||club.nombre||'','','KOMBAX')}<div class="kx-hub-grid">${card('staff-public',t('profile.contextual.publicProfile'),p?.nombre_publico||club.nombre||'','user',t('prepilot.open'))}${card('staff-personal',t('navigation.routes.personalProfile'),'', 'user',t('prepilot.open'))}${state.session?.support_mode?'':card('staff-sport-id','KOMBAX Sport ID',t('profile.sportId.personalAccess'),'idCard',t('prepilot.open'))}</div></section>`);
  document.querySelector('[data-kx-hub="staff-public"]')?.addEventListener('click',()=>{if(current())openClubPublicProfile(clubId);});
  document.querySelector('[data-kx-hub="staff-sport-id"]')?.addEventListener('click',()=>import('../ui/sport-id.js').then(m=>{if(current())return import('../core/sport-id-model.js').then(({sportIdClubRoleHint})=>m.openSportId({roleHint:sportIdClubRoleHint(state.session?.rol)}));}).catch(setError));
  document.querySelector('[data-kx-hub="staff-personal"]')?.addEventListener('click',async()=>{if(!current())return;const {renderProfile}=await import('./admin.js');if(current())await renderProfile();});
}
