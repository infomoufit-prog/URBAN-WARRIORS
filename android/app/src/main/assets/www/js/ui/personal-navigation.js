import {accountSpacesTitle,accountCenterCopy} from '../i18n/r283-workspace-copy.js';
import { esc } from '../core/utils.js';
import { state } from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import { t } from '../i18n/index.js';
import { icon } from './icons.js';
import { requestPwaInstall } from '../modules/pwa-install.js';
let workspaceNavigation=null;
export const workspaceIdentityChanged='kx-workspace-identity-changed';
export function clearPersonalWorkspaceNavigation(){const prior=workspaceNavigation?.profileId;workspaceNavigation=null;if(prior)window.dispatchEvent(new Event(workspaceIdentityChanged));}
export function setPersonalWorkspaceNavigation(value){const prior=workspaceNavigation?.profileId;workspaceNavigation={...value,userId:state.session?.id,contextKey:accountContextKey(state.session)};if(prior!==value?.profileId)window.dispatchEvent(new Event(workspaceIdentityChanged));syncPersonalWorkspaceNavigation(document);}
export function syncPersonalWorkspaceNavigation(root){
  if(!activeWorkspace())return;
  const nav=root.querySelector('.kx-personal-sidebar nav');
  nav?.querySelectorAll('[data-kx-team-inbox],[data-kx-moderation-notices]').forEach(button=>button.remove());
  nav?.querySelectorAll('[data-kx-personal-nav]').forEach(button=>{
    if(button.dataset.kxPersonalNav!=='logout')button.remove();
  });
  root.querySelectorAll('.kx-personal-sidebar [data-kx-workspace-select]').forEach((button,index)=>{if(index)button.remove();});
  const messages=nav?.querySelector('[data-kx-open-messaging]'), resources=nav?.querySelector('.kx-profile-context-nav .kx-sidebar-resources');if(messages&&resources)resources.before(messages);
}
export function isManagedWorkspaceActive(profileId){return !!profileId&&String(activeWorkspace()?.profileId||'')===String(profileId);}
function activeWorkspace(){if(workspaceNavigation?.userId!==state.session?.id||workspaceNavigation?.contextKey!==accountContextKey(state.session))workspaceNavigation=null;return workspaceNavigation;}
if(typeof window!=='undefined')window.addEventListener(accountContextChanged,()=>activeWorkspace());
export function bindWorkspaceNavigation(root){
  const ctx=activeWorkspace();
  root.querySelectorAll('[data-kx-workspace-select],[data-kx-account-header]').forEach(selector=>{
    if(selector.dataset.kxWorkspaceSelectorBound)return;
    selector.dataset.kxWorkspaceSelectorBound='true';
    selector.addEventListener('click',()=>{
      root.querySelector('.kx-personal-shell')?.classList.remove('menu-open');
      root.querySelector('#kx-personal-menu')?.setAttribute('aria-expanded','false');
      const current=activeWorkspace();
      return current?.onSelect?current.onSelect():import('../modules/gateway.js').then(m=>m.openWorkspaceIdentitySelector());
    });
  });
  if(!ctx)return;
  root.querySelectorAll('.kx-personal-sidebar [data-module],[data-kx-profile-resource]').forEach(b=>{
    if(b.dataset.kxModuleBound)return;b.dataset.kxModuleBound='true';
    b.addEventListener('click',()=>{
      const current=activeWorkspace();
      if(!current||current.profileId!==ctx.profileId)return;
      root.querySelector('.kx-personal-shell')?.classList.remove('menu-open');
      root.querySelector('#kx-personal-menu')?.setAttribute('aria-expanded','false');
      current.onModule?.(b.dataset.kxProfileResource!==undefined?'resources':b.dataset.module);
    });
  });
}
export function messagingNavHtml({personal=false,active=false}={}){
  return `<button type="button" class="nav-item nav-primary kx-product-direct kx-messaging-nav ${active?'active':''}" ${personal?'data-kx-open-messaging':'data-nav="conversations"'}${active?' aria-current="page"':''}><span aria-hidden="true">${icon('message',{size:20})}</span><span class="club-nav-copy"><b>${esc(t('navigation.products.messaging'))}</b><small>${esc(t('navigation.products.messagingSubtitle'))}</small></span><i class="club-nav-chevron" aria-hidden="true">${icon('chevronRight',{size:17})}</i></button>`;
}
export function personalNavigationHtml(content){
  const ctx=activeWorkspace();
  const targets=ctx?[]:[['home',accountCenterCopy('home')],['discover',t('social.tabs.discover')],['social','KOMBAX Social'],['events','KOMBAX Events'],['showcase','KOMBAX Showcase']];
  const symbols={home:'home',discover:'search',social:'network',events:'calendar',showcase:'shoppingBag'};
  const title=content.includes('data-kombax-view="profile-hub"')?accountSpacesTitle():ctx?.title||accountCenterCopy('personalActivity');
  const initials=String(state.session?.nombre||'K').trim().split(/\s+/).slice(0,2).map(p=>p[0]||'').join('').toUpperCase()||'K';
  return `<div class="kx-personal-shell"><aside class="kx-personal-sidebar" id="kx-personal-sidebar" aria-label="${esc(t('marketing.space.title'))}"><div class="kx-personal-brand"><span class="kx-personal-brand-symbol" aria-hidden="true">${ctx?.avatar?`<img class="kx-workspace-avatar" src="${esc(ctx.avatar)}" alt="">`:icon('layers',{size:24})}</span><div><strong>${esc(ctx?.name||'KOMBAX')}</strong><small>${esc(ctx?.title||accountCenterCopy('account'))}</small></div><button type="button" class="icon-btn kx-personal-close" data-kx-personal-menu-close aria-label="${esc(t('common.accessibility.closeMenu'))}">${icon('close')}</button></div><small class="kx-personal-account">${esc(state.session?.nombre||state.session?.email||'')}</small>${state.session?.id&&!state.session.support_mode?`<button type="button" class="btn btn-ghost kx-workspace-selector kx-account-center-entry" data-kx-workspace-select>${icon('layers',{size:19})}<span>${esc(accountSpacesTitle())}</span>${icon('chevronRight',{size:17})}</button>`:''}<nav>${ctx?.navigationHtml||''}${targets.map(([target,label])=>`<button class="btn btn-ghost kx-personal-nav-item" type="button" data-kx-personal-nav="${target}"><span class="kx-personal-nav-icon" aria-hidden="true">${icon(symbols[target],{size:19})}</span><span>${esc(label)}</span></button>`).join('')}${state.session?.id&&!state.session.support_mode?messagingNavHtml({personal:true,active:content.includes('data-kx-messaging-view')}):''}${!ctx?`<button type="button" class="btn btn-ghost kx-personal-nav-item" data-kx-moderation-notices><span class="kx-personal-nav-icon" aria-hidden="true">${icon('bell',{size:19})}</span><span>${esc(t('admin.moderation.notices'))}</span></button>`:''}<button type="button" class="btn btn-ghost kx-personal-nav-item kx-pwa-install-nav" data-kx-install-app><span class="kx-personal-nav-icon" aria-hidden="true">${icon('download',{size:19})}</span><span>${esc(t('navigation.routes.install'))}</span></button><button type="button" class="btn btn-ghost kx-personal-nav-item kx-personal-logout" data-kx-personal-nav="logout"><span class="kx-personal-nav-icon" aria-hidden="true">${icon('logOut',{size:19})}</span><span>Cerrar sesión</span></button></nav></aside><button type="button" class="kx-personal-scrim" data-kx-personal-menu-close aria-label="${esc(t('common.accessibility.closeMenu'))}" tabindex="-1"></button><section class="kx-personal-content"><header class="kx-personal-mobile"><button class="btn btn-ghost" id="kx-personal-menu" type="button" aria-controls="kx-personal-sidebar" aria-expanded="false">${icon('menu',{size:20})}<span>${esc(t('marketing.space.menu'))}</span></button><span>${esc(title)}</span>${state.session?.id&&!state.session.support_mode?`<button type="button" class="kx-personal-account-avatar kx-space-switch" data-kx-account-header aria-label="${esc(accountCenterCopy('account'))}" title="${esc(accountCenterCopy('account'))}"><span>${esc(initials)}</span></button>`:''}<button class="btn btn-ghost btn-sm kx-personal-install-mobile" type="button" data-kx-install-app aria-label="Instalar KOMBAX">${icon('download',{size:17})}<span>Instalar</span></button></header>${content}</section></div>`;
}
export function bindPersonalNavigation(root){
  syncPersonalWorkspaceNavigation(root);
  bindWorkspaceNavigation(root);
  root.querySelectorAll('[data-kx-install-app]').forEach(button=>{if(button.dataset.kxPwaBound)return;button.dataset.kxPwaBound='true';button.addEventListener('click',()=>requestPwaInstall());});
  const shell=root.querySelector('.kx-personal-shell'),toggle=root.querySelector('#kx-personal-menu');
  const setMenuOpen=(open,{restoreFocus=false}={})=>{
    if(!shell)return;
    shell.classList.toggle('menu-open',open);toggle?.setAttribute('aria-expanded',String(open));
    if(open)shell.querySelector('.kx-personal-sidebar button')?.focus();
    else if(restoreFocus)toggle?.focus();
  };
  root.querySelector('[data-kx-open-messaging]')?.addEventListener('click',()=>{setMenuOpen(false);window.dispatchEvent(new CustomEvent('kx-personal-navigate',{detail:{target:'conversations'}}));});
  const notices=root.querySelector('[data-kx-moderation-notices]');
  const nav=root.querySelector('.kx-personal-sidebar nav');
  if(nav&&!activeWorkspace()&&!nav.querySelector('[data-kx-team-inbox]')){const button=document.createElement('button');button.type='button';button.className='btn btn-ghost kx-personal-nav-item';button.dataset.kxTeamInbox='';button.innerHTML=`<span class="kx-personal-nav-icon" aria-hidden="true">${icon('users',{size:19})}</span><span>Invitaciones a equipos</span>`;nav.insertBefore(button,notices||nav.lastElementChild);button.addEventListener('click',async()=>{setMenuOpen(false);const module=await import('../modules/profile-team.js');await module.openProfileTeamInbox();});}
  notices?.addEventListener('click',async()=>{setMenuOpen(false);const module=await import('../modules/moderation-notices.js');await module.openModerationNotices();});
  root.querySelectorAll('[data-kx-personal-nav]').forEach(button=>button.addEventListener('click',()=>{setMenuOpen(false);window.dispatchEvent(new CustomEvent('kx-personal-navigate',{detail:{target:button.dataset.kxPersonalNav}}));}));
  toggle?.addEventListener('click',()=>setMenuOpen(!shell?.classList.contains('menu-open')));
  root.querySelectorAll('[data-kx-personal-menu-close]').forEach(button=>button.addEventListener('click',()=>setMenuOpen(false,{restoreFocus:true})));
  shell?.addEventListener('keydown',event=>{
    if(!shell.classList.contains('menu-open'))return;
    if(event.key==='Escape'){event.preventDefault();setMenuOpen(false,{restoreFocus:true});return;}
    if(event.key!=='Tab')return;
    const buttons=[...shell.querySelectorAll('.kx-personal-sidebar button')].filter(button=>button.getClientRects().length&&!button.disabled),first=buttons[0],last=buttons.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  });
}

export function usageWorkspaceContext(){const w=activeWorkspace();return w?{profileId:w.profileId,type:w.profileType,name:w.name,verified:w.verified===true,modules:w.helpModules||[]}:null;}
export function openUsageWorkspaceModule(id){const w=activeWorkspace();if(w&&(w.helpModules||[]).includes(id))return w.onModule?.(id);}
