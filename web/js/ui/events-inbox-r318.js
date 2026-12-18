import { icon } from './icons.js';
import { backend } from '../core/backend.js';
import { state } from '../core/state.js';
import { esc } from '../core/utils.js';
import { releaseReady } from '../core/release-readiness.js';
import { getLocale } from '../i18n/index.js';
import { eventWorkCopy } from '../i18n/event-work-r323-copy.js';
import { eventInboxCopy } from '../i18n/explorers-r316-copy.js';
import { setMainHtml, pageHeader, goBackOrFallback } from './components.js';
import { bindConversationChannelTabs, conversationChannelTabs, messagingCover } from './conversation-ui.js';
import { mountEventParticipantChat } from '../modules/event-participant-chat-r315.js';

const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const eventInboxReady = () => Boolean(state.session?.id&&!state.session.support_mode&&!state.session.platform_legal_required&&!state.session.birth_date_required&&(releaseReady('eventParticipantChat')||releaseReady('eventWorkspace')));
export async function renderEventsInbox({context={},onSocial,onShowcase}={}){
 if(!eventInboxReady())return;
 const [tab,title,subtitle,loading,emptyLabel,errorLabel,openLabel,consentLabel,backLabel,coverTitle,coverBody]=eventInboxCopy(getLocale());
 const session=state.session, tools=eventWorkCopy(getLocale());
 setMainHtml('<div class="kx-conversations-page kx-events-inbox">'+pageHeader(title,subtitle,'<button type="button" class="btn btn-ghost" id="kx-events-inbox-back" data-event-inbox-back>'+icon('chevronLeft',{size:16})+esc(backLabel)+'</button>')+conversationChannelTabs('events',{showEvents:true,showAssist:false})+messagingCover('events')+'<section class="kx-event-workspace-index" data-events-workspace hidden></section><div class="kx-inbox-event-workspace"><section class="kx-inbox-event-list"></section><div class="kx-inbox-event-pane"></div></div></div>');
 const page=document.querySelector('.kx-events-inbox');
 const cover=page?.querySelector('.kx-inbox-cover-events');
 if(cover){cover.querySelector('h2').textContent=coverTitle;cover.querySelector('p').textContent=coverBody;}
 const list=page?.querySelector('.kx-inbox-event-list');
 const pane=page?.querySelector('.kx-inbox-event-pane');
 if(!list||!pane)return;
 const live=()=>page.isConnected&&state.session===session&&eventInboxReady();
 let dispose=null,sequence=0;
 bindConversationChannelTabs(page,{context,onSocial,onShowcase,onEvents:()=>{},onGroupsBack:()=>renderEventsInbox({context,onSocial,onShowcase})});
 page.querySelector('[data-event-inbox-back]')?.addEventListener('click',()=>typeof context.onBack==='function'?context.onBack():goBackOrFallback('#kombax-events'));
 const work=page.querySelector('[data-events-workspace]');
 if(work&&releaseReady('eventWorkspace')){
  const rows=await backend.globalReadRpc('app_kx_event_workspace_index_r323',{p_limit:40}).catch(()=>[]);
  if(!live())return;
  const heading=document.createElement('h2');heading.textContent=tools.title;work.append(heading);
  const a=document.createElement('a');a.className='btn btn-ghost';a.href='./event-workspace.html';a.textContent=tools.all;work.append(a);
  for(const row of Array.isArray(rows)?rows:[]){if(!uuid.test(String(row?.event_id||''))||typeof row.title!=='string')continue;
   const link=document.createElement('a');link.className='btn btn-ghost';link.href='./event-workspace.html?event='+encodeURIComponent(row.event_id);link.textContent=row.title.slice(0,180);work.append(link);
  }
  work.hidden=false;
 }
 if(!releaseReady('eventParticipantChat'))return;
 const note=(text)=>{const a=document.createElement('p');a.className='card';a.textContent=text;list.replaceChildren(a);};
 note(loading);
 try{
  const result=await backend.globalReadRpc('app_kx_event_conversation_index_r318',{p_limit:30});
  if(!live())return;
  const rows=(Array.isArray(result)?result:[]).filter(row=>uuid.test(String(row?.event_id||''))&&typeof row.title==='string').slice(0,30);
  if(!rows.length){note(emptyLabel);return;}
  list.replaceChildren();
  for(const row of rows){
   const b=document.createElement('button');b.type='button';b.className='card kx-event-inbox-link';b.dataset.eventConversation=row.event_id;b.setAttribute('aria-pressed','false');
   const titleNode=document.createElement('strong');titleNode.textContent=row.title.slice(0,180);
   const detail=document.createElement('small');detail.textContent=row.opted_in===true?openLabel:consentLabel;
   const content=document.createElement('span');content.className='kx-event-room-copy';content.append(titleNode,detail);
   const decoration=(name,cls)=>{const s=document.createElement('span');s.className=cls;s.setAttribute('aria-hidden','true');s.innerHTML=icon(name,{size:17});return s;};
   b.append(decoration('calendar','kx-event-room-icon'),content,decoration('chevronRight','kx-event-room-arrow'));
   b.addEventListener('click',async()=>{
    if(!live()||!b.isConnected)return;
    const generation=++sequence;dispose?.();dispose=null;
    for(const n of list.querySelectorAll('button'))n.setAttribute('aria-pressed',String(n===b));
    const host=document.createElement('div'),anchor=document.createElement('div');
    anchor.id='kx-event-community';anchor.hidden=true;host.append(anchor);pane.replaceChildren(host);
    const cleanup=await mountEventParticipantChat(host,row.event_id,{eventTitle:row.title});
    if(!live()||generation!==sequence){cleanup?.();return;}
    dispose=cleanup;
    if(!host.querySelector('[data-event-participant-chat]:not([hidden])')){const p=document.createElement('p');p.className='card';p.textContent=errorLabel;host.append(p);}
   });
   list.append(b);
  }
 }catch{if(live())note(errorLabel);}
}
