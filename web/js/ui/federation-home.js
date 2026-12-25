// Home affordances are presentation only. Every destination retains the exact RPC access checks.
import {esc} from '../core/utils.js';
import {icon} from './icons.js';
import {t} from '../i18n/index.js';
import {federationHomeCopy as C} from '../i18n/federation-home-copy.js';
import {accessCopy} from '../i18n/r281-access-copy.js';

const direct=[
 ['federation_admin','admin','adminHelp','federation'],
 ['federates','federates','federatesHelp','users'],
 ['licenses','licenses','licensesHelp','idCard'],
 ['affiliated_clubs','clubs','clubsHelp','dojo'],
 ['organization_finance','finance','financeHelp','wallet']
];
export const federationDirectRoutes=Object.freeze(direct.map(x=>x[0]));
const readByRoute={federates:'federation.federates.read',licenses:'federation.licenses.read',affiliated_clubs:'federation.clubs.read'};
export function federationRoutePermitted(id,summary={}){
 if(id==='federation_admin')return summary.federationContextAvailable===true;
 if(readByRoute[id])return summary.federationAccess?.has(readByRoute[id])===true;
 if(id==='federation_team')return summary.federationAccess?.has('federation.team.manage')===true||summary.federationAccess?.has('federation.team.communications')===true;
 if(id==='organization_finance')return summary.federationFinanceRead===true;
 return true;
}
const groups=[
 ['institution',['operational_planning','profile_archive','federation_team','conversations','plans_services','payments','calendar','communications','documents','profile_team']],
 ['community',['social','discover','public_profile','events','organizer_events']],
 ['showcase',['showcase','seller_center']],
 ['other',['assist_management','migration_guide','privacy_support','resources']]
];
const glyphs={operational_planning:'clipboard',profile_archive:'folder',federation_team:'users',conversations:'message',plans_services:'layers',payments:'wallet',calendar:'calendar',communications:'message',documents:'folder',profile_team:'users',social:'network',discover:'mapPin',public_profile:'user',events:'calendar',organizer_events:'calendar',showcase:'shoppingBag',seller_center:'shoppingBag',assist_management:'sparkles',migration_guide:'folder',privacy_support:'shield',resources:'sparkles'};
const title=(id,labels)=>id==='profile_archive'?C('documents'):id==='discover'?t('social.tabs.discover'):id==='showcase'?t('navigation.products.exploreShowcase'):id==='seller_center'?t('navigation.products.myShowcase'):id==='events'?t('navigation.products.exploreEvents'):id==='organizer_events'?t('navigation.products.myEvents'):id==='profile_team'?'Equipo y permisos':labels[id]||id;
export function federationHomeModel({modules=[],allowed=()=>true,actionable=new Set(),canOpen=()=>true,summary={}}={}){
 const source=new Set(modules),used=new Set(federationDirectRoutes);
 const status=id=>{
   if(!source.has(id)||(!actionable.has(id)&&id!=='discover')||!canOpen(id))return 'preview';
   return allowed(id)&&federationRoutePermitted(id,summary)?'ready':'denied';
 };
 const primary=direct.map(([id,label,help,glyph])=>({id,label:C(label),help:C(help),glyph,status:status(id)}));
 const secondary=groups.map(([key,ids])=>({key,heading:C(key),items:ids.filter(id=>source.has(id)&&!used.has(id)&&(used.add(id),true)).map(id=>({id,glyph:glyphs[id],status:status(id)}))})).filter(g=>g.items.length);
 // Preserve any other server-provided routes supported by the existing hub, without exposing another sector's unrelated shortcuts.
 const other=[...source].filter(id=>!used.has(id)&&actionable.has(id)&&!id.startsWith('brand_')&&!id.startsWith('professional_')&&!['overview','identity_profile','explore','sport_card','preparation','fight_opportunities','discovery_availability','representation_requests','my_licenses','authorized_licenses','account_licenses','content_center'].includes(id));
 if(other.length)secondary.push({key:'other-routes',heading:C('other'),items:other.map(id=>({id,glyph:glyphs[id]||'layers',status:status(id)}))});
 return {primary,secondary};
}
export function federationHomeHtml({profile={},meta={},labels={},...options}={}){
 const {primary}=federationHomeModel(options);
 const tile=({id,status,label,help,glyph})=>`<button class="kx-club-quick-link kx-managed-module ${status==='ready'?'actionable':'planned'}" data-module="${esc(id)}" data-fed-home-status="${esc(status)}" type="button"${status!=='ready'?` aria-description="${esc(C(status))}"`:''}><span aria-hidden="true">${icon(glyph,{size:20})}</span><strong>${esc(label||title(id,labels))}${help?`<small>${esc(help)}</small>`:''}${status==='ready'?'':`<small class="kx-fed-home-permission">${esc(C(status))}</small>`}</strong>${icon('chevronRight',{size:16})}</button>`;
 return `<section class="kx-club-quick kx-managed-quick kx-fed-home" aria-label="${esc(accessCopy('quick'))}"><header><div><h2>${esc(accessCopy('quick'))}</h2><p>${esc([meta.title,profile.nombre_publico].filter(Boolean).join(' · '))}</p></div></header><div class="kx-fed-home-primary" data-fed-home-primary>${primary.map(tile).join('')}</div></section>${federationSummaryHtml(options.summary)}`;
}
export function federationSummaryHtml(summary={}){
 const metrics=Array.isArray(summary.metrics)?summary.metrics:[];
 return `<section class="kx-workspace-summary kx-fed-home-summary" aria-label="${esc(summary.caption||'')}" data-fed-home-summary><h2>${esc(summary.caption||'')}</h2><div class="kx-workspace-metrics">${metrics.map(([label,value,permitted])=>`<article class="metric"><span>${esc(label)}</span><strong>${esc(Number.isSafeInteger(value)&&value>=0?value:C('unavailable'))}</strong>${permitted===false?`<small>${esc(C('denied'))}</small>`:''}</article>`).join('')}</div>${summary.unavailable?`<p role="status">${esc(summary.unavailable)}</p>`:''}</section>`;
}
