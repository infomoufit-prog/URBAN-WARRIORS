import {t} from '../i18n/index.js';
import {accessCopy} from '../i18n/r281-access-copy.js';
import {brandWorkspaceCopy as L} from '../i18n/brand-workspace-copy.js';
import {esc} from '../core/utils.js';
import {icon} from './icons.js';

// Presentation only. Server grants remain authoritative; a tile confers no capability.
export const brandPrimaryRoutes=Object.freeze(['brand_business','brand_orders','brand_catalog','brand_campaigns','organization_finance']);
const brandSecondaryRoutes=new Set(['public_profile','social','events','showcase','discover','contacts','managers','conversations','profile_archive','seller_center','operational_planning','plans_services','assist_management','migration_guide','brand_discovery','brand_collaborations','brand_sponsorships','brand_analytics','brand_team','profile_team','payments']);
const primaryLabels={brand_business:'businessHub',brand_orders:'orders',brand_catalog:'catalogTitle',brand_campaigns:'campaignsSponsors',organization_finance:'brandFinance'};
const glyphs={brand_business:'brandMark',brand_orders:'receipt',brand_catalog:'shoppingBag',brand_campaigns:'megaphone',organization_finance:'wallet',brand_discovery:'search',brand_collaborations:'network',brand_sponsorships:'heart',brand_analytics:'chart',brand_team:'users',seller_center:'shieldCheck',profile_archive:'folder',operational_planning:'clipboard',public_profile:'user',social:'network',events:'calendar',showcase:'shoppingBag',discover:'mapPin',conversations:'message',plans_services:'layers',assist_management:'sparkles',migration_guide:'folder',payments:'wallet',profile_team:'users'};
export function brandHomeModel({modules=[],allowed=()=>true,actionable=new Set(),canOpen=()=>true}={}){
 const available=new Set(modules);
 const ready=id=>available.has(id)&&allowed(id)&&(actionable.has(id)||id==='discover')&&canOpen(id);
 const item=id=>({id,ready:ready(id)});
 const excluded=new Set([...brandPrimaryRoutes,'overview','identity_profile','account_licenses','privacy_support','explore','resources']);
 // The assistant offers the same migration guide; don't duplicate it when the assistant is available.
 if(ready('assist_management'))excluded.add('migration_guide');
 return {primary:brandPrimaryRoutes.map(item),more:[...available].filter(id=>!excluded.has(id)&&brandSecondaryRoutes.has(id)).map(item)};
}
export function brandHomeHtml({profile={},meta={},labels={},summaryHtml='',...options}={}){
 const model=brandHomeModel(options);
 const title=id=>primaryLabels[id]?L(primaryLabels[id]):id==='seller_center'?L('sellerActivation'):id==='discover'?t('social.tabs.discover'):id==='showcase'?t('navigation.products.exploreShowcase'):id==='events'?t('navigation.products.exploreEvents'):labels[id]||id;
 const tile=({id,ready})=>`<button class="kx-club-quick-link kx-managed-module ${ready?'actionable':'planned'}" data-module="${esc(id)}" type="button"><span aria-hidden="true">${icon(glyphs[id]||'layers',{size:19})}</span><strong>${esc(title(id))}${ready?'':`<small>${esc(L('preview'))}</small>`}</strong>${icon('chevronRight',{size:16})}</button>`;
 return `<section class="kx-club-quick kx-managed-quick kx-brand-home-quick" aria-label="${esc(accessCopy('quick'))}"><header><div><h2>${esc(accessCopy('quick'))}</h2><p>${esc([meta.title,profile.nombre_publico].filter(Boolean).join(' · '))}</p></div></header><div class="kx-club-quick-grid kx-managed-grid" data-brand-primary>${model.primary.map(tile).join('')}</div>${summaryHtml}</section>`;
}
