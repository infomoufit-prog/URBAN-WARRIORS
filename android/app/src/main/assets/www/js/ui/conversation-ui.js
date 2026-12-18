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


const MESSAGING_CHANNELS=Object.freeze({
  social:['navigation.inbox.socialTitle','navigation.inbox.socialBody','network'],
  showcase:['navigation.inbox.showcaseTitle','navigation.inbox.showcaseBody','shoppingBag'],
  events:['navigation.routes.events','navigation.inbox.private','calendar'],
  groups:['navigation.inbox.groupsTitle','navigation.inbox.groupsBody','users']
});
const CHANNEL_ART=Object.freeze({social:'hero-social.webp',showcase:'hero-showcase.webp',events:'hero-events.webp',groups:'hero-group-messaging.svg'});
function channelContent(channel,copy={}){
  const [title,body,symbol]=MESSAGING_CHANNELS[channel]||MESSAGING_CHANNELS.social;
  return {title:copy.title||t(title),body:copy.body||t(body),symbol};
}
export function messagingCards({showEvents=false,showGroups=false,eventCopy={}}={}){
  const channels=['social','showcase',...(showEvents?['events']:[]),...(showGroups?['groups']:[])];
  return '<nav class="kx-messaging-grid" aria-label="'+esc(t('navigation.routes.conversations'))+'">'+channels.map(key=>{
    const {title,body,symbol}=channelContent(key,key==='events'?eventCopy:{});
    const attrs=key==='groups'?' data-kx-conversations-club-groups hidden':' data-kx-conversation-channel="'+key+'"';
    return '<button type="button" class="kx-messaging-tile kx-messaging-art-tile kx-msg-'+key+'"'+attrs+'><img class="kx-messaging-art" src="./assets/brand-heroes/'+CHANNEL_ART[key]+'" width="640" height="320" alt="" decoding="async"><span class="kx-messaging-tile-icon" aria-hidden="true">'+icon(symbol,{size:21})+'</span><span class="kx-messaging-tile-copy"><strong'+(key==='groups'?' data-group-quick-label':'')+'>'+esc(title)+'</strong><small>'+esc(body)+'</small><small class="kx-messaging-unread" data-kx-messaging-unread="'+key+'" aria-live="polite" hidden></small></span><span class="kx-messaging-tile-arrow" aria-hidden="true">'+icon('chevronRight',{size:17})+'</span></button>';
  }).join('')+'</nav>';
}
export function messagingChannelHeader(channel,actions='',copy={}){
  const {title,body,symbol}=channelContent(channel,copy);
  return '<header class="page-head kx-messaging-channel-head kx-messaging-channel-branded kx-msg-'+(Object.hasOwn(CHANNEL_ART,channel)?channel:'social')+'"><div class="kx-messaging-channel-copy"><span class="kx-messaging-tile-icon" aria-hidden="true">'+icon(symbol,{size:21})+'</span><div><h1>'+esc(title)+'</h1><p>'+esc(body)+'</p></div></div><div class="page-actions">'+actions+'</div></header>';
}

export function chatInitialsAvatar(name=''){
  const tokens=String(name||'').trim().split(/\s+/).filter(Boolean).slice(0,2);
  return '<span class="kx-chat-avatar" aria-hidden="true">'+(tokens.length?esc(tokens.map(x=>Array.from(x)[0]).join('').toLocaleUpperCase()):icon('users',{size:14}))+'</span>';
}
export function eventAnonymousAvatar(){
  const avatar=document.createElement('span');avatar.className='kx-chat-avatar kx-chat-avatar-neutral';avatar.setAttribute('aria-hidden','true');avatar.textContent='•';return avatar;
}
export function chatProfileAvatar(name='',src='',{anonymous=false}={}){
  if(anonymous)return '<span class="kx-chat-avatar kx-chat-avatar-neutral" aria-hidden="true">•</span>';
  let safe='';
  try{
    if(src&&typeof window!=='undefined'){
      const u=new URL(String(src),window.location.href), here=window.location.origin;
      const media=window.UW_CONFIG?.supabase?.url;
      if(!u.username&&!u.password&&((u.origin===here&&/^(https?:)$/.test(u.protocol))||(media&&u.origin===new URL(media).origin&&u.protocol==='https:'&&u.pathname.startsWith('/storage/v1/object/public/kombax-public-media/'))))safe=u.href;
    }
  }catch{}
  return chatInitialsAvatar(name).replace('</span>',(safe?'<img src="'+esc(safe)+'" alt="" referrerpolicy="no-referrer" decoding="async">':'')+'</span>');
}
export function threadIdentityCard(channel,{name='',subtitle='',avatar='',iconName='',anonymous=false}={}){
  const key=Object.hasOwn(CHANNEL_ART,channel)?channel:'social';
  const {title,symbol}=channelContent(key);
  return '<div class="kx-thread-card kx-msg-'+key+'"><span class="kx-thread-card-avatar">'+(avatar?chatProfileAvatar(name,avatar,{anonymous}):(key==='social'||key==='showcase'?chatProfileAvatar(name,'',{anonymous}):icon(iconName||symbol,{size:23})))+'</span><div class="kx-thread-card-copy"><small>'+esc(title)+'</small><strong>'+esc(name||title)+'</strong>'+(subtitle?'<span>'+esc(subtitle)+'</span>':'')+'</div><span class="kx-thread-card-mark" aria-hidden="true">'+icon(iconName||symbol,{size:17})+'</span></div>';
}
