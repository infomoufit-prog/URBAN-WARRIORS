import {nutritionCopy as nutritionNavCopy} from '../i18n/nutrition-copy-20236.js';
import {t} from '../i18n/index.js';
import {accountCenterCopy} from '../i18n/r283-workspace-copy.js';
import {accessCopy} from '../i18n/r281-access-copy.js';
/**
 * KOMBAX Fase 4. Navegación coherente para identidades directas.
 * Este módulo solo presenta rutas ya existentes. La autoridad continúa en Supabase.
 */
import { esc } from '../core/utils.js';
import { icon, featureIcon, navIcon } from './icons.js';

const SECTIONS={
  competidor:[
    {title:'Actividad deportiva',icon:'fighter',items:['nutrition','preparation','fight_opportunities','my_licenses','discovery_availability','sport_profile','fight_cards']},
    {title:'Oportunidades y equipo',icon:'users',items:['representation_requests','brand_opportunities','conversations','profile_team']}
  ],
  federacion:[
    {title:'Gestión federativa',icon:'federation',items:['federation_admin','federates','licenses','affiliated_clubs','federation_team']},
    {title:'Administración y planificación',icon:'clipboard',items:['operational_planning','organization_finance','profile_archive','payments','assist_management','migration_guide','migration_preparation','plans_services']},
    {title:'Comunicación y relaciones',icon:'network',items:['conversations','communications','documents','profile_team']}
  ],
  profesional:[
    {title:'Actividad profesional',icon:'professional',items:['professional_operations','professional_finance','discovery_availability','schedule','services']},
    {title:'Licencias y oportunidades',icon:'idCard',items:['my_licenses','authorized_licenses','brand_opportunities','representation_requests','conversations','profile_team']},
    {title:'Producción de eventos',icon:'calendar',items:['operational_planning','organizer_events','payments']}
  ],
  marca:[
    {title:'Negocio y catálogo',icon:'brandMark',items:['brand_business','brand_discovery','brand_campaigns','brand_collaborations','brand_sponsorships','brand_analytics','brand_team']},
    {title:'Gestión de la marca',icon:'wallet',items:['operational_planning','organization_finance','profile_archive','payments','assist_management','migration_guide','migration_preparation','plans_services','profile_team']},
    {title:'Relaciones',icon:'message',items:['conversations']}
  ],
  media:[
    {title:'Actividad del creador',icon:'image',items:['content_center','seller_center','profile_team']},
    {title:'Comunidad',icon:'network',items:['conversations','saved']}
  ],
  espectador:[
    {title:'Mi actividad',icon:'user',items:['saved','event_interests','notifications']}
  ]
};

const DEFAULT_ICONS={
  public_profile:'user',conversations:'message',organization_finance:'wallet',operational_planning:'clipboard',
  profile_archive:'folder',seller_center:'shoppingBag',professional_operations:'professional',professional_finance:'wallet',
  representation_requests:'users',federation_admin:'federation',federates:'users',licenses:'idCard',
  identity_admin:'shieldCheck',activation_checklist:'clipboard',brand_orders:'receipt',brand_catalog:'shoppingBag',federation_team:'users',my_licenses:'idCard',account_licenses:'idCard',authorized_licenses:'shieldCheck',
  affiliated_clubs:'dojo',payments:'wallet',plans_services:'layers',assist_management:'sparkles',
  nutrition:'activity',migration_guide:'folder',discovery_availability:'mapPin',preparation:'fighter',fight_opportunities:'fighter',
  brand_business:'brandMark',brand_discovery:'search',brand_campaigns:'megaphone',brand_collaborations:'network',
  brand_sponsorships:'heart',brand_analytics:'chart',brand_team:'users',brand_opportunities:'network',
  content_center:'image',profile_team:'users',saved:'heart',event_interests:'calendar',
  notifications:'bell',privacy_support:'shield',resources:'sparkles',sport_profile:'fighter',fight_cards:'fighter'
};

// Dashboard shortcuts use the existing route list and the same controls as Mi Club.
// A shortcut only changes presentation; it never confers a backend capability.
const HOME_ROUTES={
  federacion:['federation_admin','federates','licenses','affiliated_clubs','organization_finance'],
  marca:['brand_business','brand_orders','brand_catalog','brand_campaigns','organization_finance'],
  competidor:['sport_card','preparation','nutrition','training_timer','my_licenses','fight_opportunities'],
  profesional:['professional_operations','professional_finance','my_licenses','discovery_availability','operational_planning'],
  media:['content_center','seller_center'],
  espectador:['social','events','showcase','discover']
};
const HOME_COMMON=['public_profile','social','events','showcase','discover'];
export function managedHomeModel({profile={},modules=[],allowed=()=>true,actionable=new Set(),canOpen=()=>true}={}){
  const available=new Set(modules);
  const type=String(profile.tipo||'').toLowerCase();
  const routes=type==='competidor'&&!available.has('nutrition')?['sport_card','preparation','training_timer','my_licenses','fight_opportunities','discovery_availability']:HOME_ROUTES[type]||HOME_COMMON;
  return [...new Set(routes)].filter(id=>available.has(id)).slice(0,5).map(id=>({id,ready:allowed(id)&&(actionable.has(id)||id==='discover')&&canOpen(id)}));
}
export function managedHomeHtml({profile={},meta={},labels={},...options}={}){
  const entries=managedHomeModel({profile,...options});
  if(!entries.length)return '';
  const title=id=>id==='seller_center'?t('navigation.products.myShowcase'):id==='discover'?t('social.tabs.discover'):id==='showcase'?t('navigation.products.exploreShowcase'):id==='events'?t('navigation.products.exploreEvents'):labels[id]||id;
  const glyph=id=>DEFAULT_ICONS[id]||({social:'network',events:'calendar',showcase:'shoppingBag',discover:'mapPin',training_timer:'clock'})[id]||'layers';
  const tile=({id,ready})=>`<button class="kx-club-quick-link kx-managed-module ${ready?'actionable':'planned'}" data-module="${esc(id)}" type="button"><span aria-hidden="true">${icon(glyph(id),{size:19})}</span><strong>${esc(title(id))}${ready?'':`<small>${esc('Vista previa')}</small>`}</strong>${icon('chevronRight',{size:16})}</button>`;
  return `<section class="kx-club-quick kx-managed-quick" aria-label="${esc(accessCopy('quick'))}"><header><div><h2>${esc(accessCopy('quick'))}</h2><p>${esc([meta.title,profile.nombre_publico].filter(Boolean).join(' · '))}</p></div></header><div class="kx-club-quick-grid kx-managed-grid">${entries.map(tile).join('')}</div></section>`;
}

export const managedIdentityNavigationTypes=Object.freeze(Object.keys(SECTIONS));

/** Pure data model. No privileges are granted, inferred or persisted here. */
export function managedNavigationModel({profile={},modules=[],allowed=()=>true,actionable=new Set(),canManageTeam=false,canOpen=()=>true}={}){
  const type=String(profile?.tipo||'').toLowerCase();
  const eligible=new Set((Array.isArray(modules)?modules:[]).filter(m=>typeof m==='string'&&m.length));
  // Migration retains its own direct route even when Assist is available.
  eligible.add('privacy_support');
  if(type!=='competidor')eligible.delete('nutrition');
  // Free local timer is a home shortcut, never an identity/sidebar entitlement.
  eligible.delete('training_timer');
  if(canManageTeam)eligible.add('profile_team');
  const items=[],used=new Set();
  const add=(m)=>{
    if(!eligible.has(m)||used.has(m))return null;
    used.add(m);
    const permitted=allowed(m);
    const ready=(actionable.has(m)||m==='profile_team'||m==='privacy_support')&&canOpen(m);
    const result={id:m,available:!!permitted&&!!ready,reason:!permitted?'Según capacidades':!ready?'Vista previa':''};
    items.push(result);return result;
  };
  const direct=type==='competidor'?[add('nutrition')].filter(Boolean):[];
  const sections=[];
  for(const section of SECTIONS[type]||[]){
    const available=section.items.filter(m=>!(type==='media'&&m==='seller_center'&&eligible.has('showcase')&&allowed(m)&&actionable.has(m)&&canOpen(m))).map(add).filter(Boolean);
    if(available.length)sections.push({...section,items:available});
  }
  const remaining=[...eligible].filter(m=>!used.has(m)&&!['public_profile','identity_profile','overview','explore','resources','social','events','showcase','discover'].includes(m)&&!(['seller_center','brand_orders','brand_catalog'].includes(m)&&eligible.has('showcase'))&&!(m==='organizer_events'&&eligible.has('events')));
  const other=remaining.map(add).filter(Boolean);
  if(other.length)sections.push({title:'Otras herramientas',icon:'layers',items:other});
  return {type,sections,items,direct};
}

export function managedNavigationHtml({profile={},modules=[],allowed=()=>true,actionable=new Set(),canManageTeam=false,canOpen=()=>true,labels={},meta={},resourceLabel='Recursos',resourceSubtitle='Guías'}={}){
  const source=new Set((Array.isArray(modules)?modules:[]).filter(Boolean));
  const model=managedNavigationModel({profile,modules,allowed,actionable,canManageTeam,canOpen});
  const label=m=>m==='profile_team'?'Equipo y permisos':m==='privacy_support'?'Privacidad y soporte':m==='organizer_events'?t('navigation.products.myEvents'):m==='seller_center'?t('navigation.products.myShowcase'):labels[m]||m;
  const button=(item)=>{
    const m=item.id;
    const isAvailable=item.available;
    if(m==='nutrition'&&isAvailable)return `<button class="nav-item nav-club-item kx-profile-module-link kx-premium-nav-link kx-nutrition-nav-highlight" type="button" data-module="nutrition"><span class="kx-nutrition-nav-symbol" aria-hidden="true">🥗</span><span class="kx-premium-nav-link-copy"><b>${esc(label(m))}</b><small>${esc(nutritionNavCopy('nutritionBenefit'))}</small></span><i class="kx-nutrition-led" aria-hidden="true"></i></button>`;
    return `<button class="nav-item nav-club-item kx-profile-module-link kx-premium-nav-link ${isAvailable?'':'kx-premium-nav-preview'}" type="button" data-module="${esc(m)}"${isAvailable?'':` aria-description="${esc(item.reason)}"`}><span aria-hidden="true">${icon(DEFAULT_ICONS[m]||'layers',{size:18})}</span><span class="kx-premium-nav-link-copy"><b>${esc(item.explore?'Explorar Showcase':label(m))}</b>${isAvailable?'':`<small>${esc(item.reason)}</small>`}</span></button>`;
  };
  const privateModules=(ids)=>ids.filter(m=>source.has(m)&&allowed(m)&&actionable.has(m)&&canOpen(m)).map(m=>({id:m,available:true,reason:''}));
  const productCaption=(m,children)=>privateModules(children).length?t(m==='events'?'navigation.products.myEvents':'navigation.products.myShowcase'):t(m==='events'?'navigation.products.exploreEvents':'navigation.products.exploreShowcase');
  const directProduct=(m,symbol,caption,accent)=>source.has(m)?`<button type="button" class="nav-item nav-primary kx-product-direct ${accent}" data-module="${m}"><span aria-hidden="true">${navIcon(m==='events'?'kombax-events':m)}</span><span class="club-nav-copy"><b>${esc(m==='social'?'KOMBAX Social':t('social.tabs.discover'))}</b><small>${esc(caption)}</small></span><i class="club-nav-chevron" aria-hidden="true">${icon('chevronRight',{size:17})}</i></button>`:'';
  const product=(m,accent,symbol,children=[])=>source.has(m)?`<details class="club-nav-accordion product-nav-accordion ${accent}"><summary><span class="club-nav-icon">${navIcon(m==='events'?'kombax-events':m)}</span><span class="club-nav-copy"><b>${esc(label(m))}</b><small>${esc(productCaption(m,children))}</small></span><span class="club-nav-chevron">${icon('chevronRight',{size:17})}</span></summary><div class="club-nav-panel product-nav-panel">${[{id:m,explore:m==='showcase',available:allowed(m)&&canOpen(m),reason:allowed(m)?'Vista previa':'Según capacidades'},...privateModules(children)].map(button).join('')}</div></details>`:'';
  const summary=(section,index)=>`<details class="club-nav-accordion kx-premium-nav-group ${index===0?'kx-profile-identity-accordion':''}" ><summary><span class="club-nav-icon">${icon(section.icon,{size:19})}</span><span class="club-nav-copy"><b>${esc(section.title)}</b><small>${esc(section.items.length)} herramientas</small></span><span class="club-nav-chevron">${icon('chevronRight',{size:17})}</span></summary><div class="club-nav-panel kx-premium-nav-panel">${section.items.map(button).join('')}</div></details>`;
  return `<div class="kx-profile-context-nav kx-premium-profile-nav" data-nav-type="${esc(model.type)}" role="group" aria-label="Navegación de ${esc(meta.title||'mi identidad')}">
    <button class="nav-item nav-primary kx-premium-nav-home" type="button" data-module="explore">${icon('home',{size:20})}<b>${esc(accountCenterCopy('home'))}</b></button>
    <button class="nav-item nav-primary kx-premium-nav-link kx-context-profile-link" type="button" data-module="identity_profile"><span aria-hidden="true">${navIcon('profile')}</span><b>${esc(t('navigation.routes.profile'))}</b></button>
    ${model.direct.map(item=>button(item)).join('')}
    ${directProduct('social','network',t('social.features.community'),'kx-profile-product-social')}
    ${product('events','events-product-nav','arena',['organizer_events'])}
    ${product('showcase','showcase-product-nav','spotlight',['seller_center','brand_orders','brand_catalog'])}
    ${directProduct('discover','search',t('social.discoveryNavSubtitle'),'kx-profile-product-discover')}
    <details class="club-nav-accordion kx-premium-nav-caption kx-profile-entity-root"><summary><span class="club-nav-icon" aria-hidden="true">${featureIcon(meta.icon||'identity',{size:24})}</span><span class="club-nav-copy"><b>${esc(model.type==='espectador'?accountCenterCopy('personalActivity'):meta.title||'Mi actividad')}</b><small>${esc(profile.nombre_publico||meta.title||'')}</small></span><span class="club-nav-chevron" aria-hidden="true">${icon('chevronRight',{size:17})}</span></summary><div class="club-nav-panel">
    <button class="nav-item nav-club-item kx-premium-nav-link" type="button" data-module="overview">${icon('home',{size:18})}<b>${esc(labels.overview||accountCenterCopy('home'))}</b></button>
    ${model.sections.map(summary).join('')}</div></details>
    <details class="kx-sidebar-resources"><summary><span class="kx-resources-icon">${icon('sparkles',{size:20})}</span><span class="kx-resources-label"><b>${esc(t('navigation.routes.help'))}</b><small>${esc(resourceSubtitle)}</small></span><span class="kx-resources-chevron">${icon('chevronRight',{size:17})}</span></summary><div class="kx-sidebar-resources-panel"><button type="button" data-kx-profile-resource>${esc(resourceLabel)}</button></div></details>

  </div>`;
}
