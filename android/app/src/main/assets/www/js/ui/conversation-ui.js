import { esc } from '../core/utils.js';
import { state } from '../core/state.js';
import { icon } from './icons.js';
import { getLocale,t } from '../i18n/index.js';
import { MESSAGING_OVERVIEW_COPY } from '../i18n/messaging-overview-copy.js';

export const CONVERSATION_CHANNELS=['social','showcase','events','assist'];

export function conversationChannelTabs(active='social',{showAssist=true,showEvents=false,showClubGroups=Boolean(state.session?.club_id&&!state.session.support_mode)}={}){
  if(active==='migrations')active='assist';
  const tabs=[
    ['social','Social'],
    ['showcase','Showcase'],...(showEvents?[['events','Events']]:[]),
    ...(showAssist?[['assist','KOMBAX Assist']]:[])
  ];
  return `<nav class="kx-conversation-channels" aria-label="${esc(t('navigation.routes.conversations'))}">${tabs.map(([id,label])=>`<button type="button" data-kx-conversation-channel="${id}" class="${active===id?'active':''}" aria-current="${active===id?'page':'false'}">${esc(label)}</button>`).join('')}${showClubGroups?'<button type="button" data-kx-conversations-club-groups hidden style="display:none" aria-current="false"></button>':''}</nav>`;
}

export function bindConversationChannelTabs(root=document,{context={},onSocial=null,onShowcase=null,onEvents=null,onAssist=null,onGroupsBack=null}={}){
  const groupTab=root.querySelector('[data-kx-conversations-club-groups]');
  if(groupTab&&onGroupsBack)void import('../modules/club-groups-pilot.js').then(m=>m.offerClubGroups(groupTab,onGroupsBack)).catch(()=>{});
  root.querySelectorAll('[data-kx-conversation-channel]').forEach(button=>button.addEventListener('click',()=>{
    const channel=String(button.dataset.kxConversationChannel||'social');
    try{
      sessionStorage.setItem('kombax_conversation_channel',channel);
      if(context?.profileId)sessionStorage.setItem('kombax_conversation_profile_id',String(context.profileId));
      else sessionStorage.removeItem('kombax_conversation_profile_id');
    }catch{}
    if(channel==='social'&&typeof onSocial==='function')return onSocial();
    if(channel==='showcase'&&typeof onShowcase==='function')return onShowcase();
    if(channel==='events'&&typeof onEvents==='function')return onEvents();
    if(channel==='assist'&&typeof onAssist==='function')return onAssist();
    if(channel==='social'||channel==='showcase'){location.hash='#conversations';return;}
    if(channel==='assist')location.hash='#assist';
  }));
}

export function messagingHeader(actions=''){
  const [title,subtitle]=MESSAGING_OVERVIEW_COPY[getLocale().split('-')[0]]||MESSAGING_OVERVIEW_COPY.en;
  return '<header class="page-head kx-messaging-overview"><div class="kx-messaging-overview-copy"><span class="kx-messaging-overview-kicker">'+icon('message',{size:16})+' KOMBAX</span><h1>'+esc(title)+'</h1><p>'+esc(subtitle)+'</p></div><div class="page-actions">'+actions+'</div></header>';
}

const INBOX_CHANNELS=Object.freeze({
  social:{title:'navigation.inbox.socialTitle',body:'navigation.inbox.socialBody',asset:'hero-social.webp',icon:'network',brand:'KOMBAX SOCIAL'},
  showcase:{title:'navigation.inbox.showcaseTitle',body:'navigation.inbox.showcaseBody',asset:'hero-showcase.webp',icon:'shoppingBag',brand:'KOMBAX SHOWCASE'},
  events:{title:'navigation.inbox.private',body:'navigation.inbox.private',asset:'hero-events.webp',icon:'calendar',brand:'KOMBAX EVENTS'},
  groups:{title:'navigation.inbox.groupsTitle',body:'navigation.inbox.groupsBody',asset:'hero-group-messaging.svg',icon:'users',brand:'KOMBAX'}
});
export function messagingCover(channel){
  const key=Object.hasOwn(INBOX_CHANNELS,channel)?channel:'social';
  const data=INBOX_CHANNELS[key];
  const image=new URL('../../assets/brand-heroes/'+data.asset,import.meta.url).href;
  return `<section class="kx-inbox-cover kx-inbox-cover-${key}"><img src="${esc(image)}" alt="" aria-hidden="true" decoding="async"><div class="kx-inbox-cover-copy"><span>${icon(data.icon,{size:17})}${data.brand}</span><h2>${esc(t(data.title))}</h2><p>${esc(t(data.body))}</p></div></section>`;
}

export function chatInitialsAvatar(name=''){
  const tokens=String(name||'').trim().split(/\s+/).filter(Boolean).slice(0,2);
  return '<span class="kx-chat-avatar" aria-hidden="true">'+(tokens.length?esc(tokens.map(x=>Array.from(x)[0]).join('').toLocaleUpperCase()):icon('users',{size:14}))+'</span>';
}
export function eventAnonymousAvatar(){
  const avatar=document.createElement('span');avatar.className='kx-chat-avatar kx-chat-avatar-neutral';avatar.setAttribute('aria-hidden','true');avatar.textContent='•';return avatar;
}