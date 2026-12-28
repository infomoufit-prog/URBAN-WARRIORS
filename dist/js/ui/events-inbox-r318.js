import {eventParticipationScope} from '../core/event-participation-scope.js';
import {mountEventInformation,eventInformationReady} from '../modules/event-information-groups.js';
import {eventInformationCopy as IC} from '../i18n/event-information-copy.js';
import { icon } from './icons.js';
import { backend } from '../core/backend.js';
import { state } from '../core/state.js';
import { captureCommerceContext, bindCommerceViewGuard } from '../core/commerce-context-guard.js';
import { eventOrganizerScope } from '../core/event-creation-model.js';
import { usageWorkspaceContext } from './personal-navigation.js';
import { esc } from '../core/utils.js';
import { releaseReady } from '../core/release-readiness.js';
import { getLocale,t } from '../i18n/index.js';
import { eventWorkCopy } from '../i18n/event-work-r323-copy.js';
import { eventInboxCopy } from '../i18n/explorers-r316-copy.js';
import { setMainHtml, goBackOrFallback } from './components.js';
import { messagingChannelHeader } from './conversation-ui.js';
import { mountEventParticipantChat } from '../modules/event-participant-chat-r315.js';

const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const eventInboxReady = () => Boolean(state.session?.id&&!state.session.support_mode&&!state.session.platform_legal_required&&!state.session.birth_date_required&&(releaseReady('eventParticipantChat')||releaseReady('eventWorkspace')||eventInformationReady()));
// Personal participation/invitations belong to the account, not to an arbitrary
// selected organization. An organizer view gets only the exact active subject.
export function eventInboxScope(context={}){
 if(!eventInboxReady())return null;
 const workspace=usageWorkspaceContext();
 if(!state.session.club_id&&!workspace?.profileId&&!context.profileId)return {kind:'account'};
 const subject=eventOrganizerScope(state.session,workspace);
 if(!subject||!uuid.test(String(subject.id))||(context.profileId&&context.profileId!==workspace?.profileId))return null;
 return {kind:'organizer',subject};
}
export async function renderEventsInbox({context={},onSocial,onShowcase}={}){
 const scope=eventInboxScope(context);
 if(!scope)return;
 const subject=scope.subject||null,account=scope.kind==='account';
 const [coverTitle,,coverBody,loading,emptyLabel,errorLabel,openLabel,consentLabel,backLabel]=eventInboxCopy(getLocale());
 const session=state.session, tools=eventWorkCopy(getLocale());
 setMainHtml('<div class="kx-conversations-page kx-events-inbox">'+messagingChannelHeader('events','<button type="button" class="btn btn-ghost" id="kx-events-inbox-back" data-event-inbox-back>'+icon('chevronLeft',{size:16})+esc(backLabel)+'</button><button type="button" class="icon-btn kx-subview-close" data-event-inbox-close aria-label="'+esc(t('common.actions.close'))+'">'+icon('close',{size:18})+'</button>',{title:coverTitle,body:coverBody})+'<section class="kx-event-workspace-index" data-events-workspace hidden></section><div class="kx-inbox-event-workspace"><section class="kx-inbox-event-list"></section><div class="kx-inbox-event-pane"></div></div></div>');
 const page=document.querySelector('.kx-events-inbox');
 const list=page?.querySelector('.kx-inbox-event-list');
 const pane=page?.querySelector('.kx-inbox-event-pane');
 if(!list||!pane)return;
 const valid=captureCommerceContext({anchor:page});
 const live=()=>valid()&&page.isConnected&&state.session===session&&eventInboxReady()&&JSON.stringify(eventInboxScope(context))===JSON.stringify(scope);
 bindCommerceViewGuard(live,{wrap:page});
 let dispose=null,sequence=0;
 page.querySelectorAll('[data-event-inbox-back],[data-event-inbox-close]').forEach(control=>control.addEventListener('click',()=>typeof context.onBack==='function'?context.onBack():goBackOrFallback('#kombax-events')));
 const work=page.querySelector('[data-events-workspace]');
 let scopedRows=[];
 if(!account){
  try{const rows=await backend.globalReadRpc('app_kx_event_inbox_subject_20234',{p_subject_type:subject.type,p_subject_id:subject.id});if(!live())return;if(!Array.isArray(rows))throw Error('EVENT_INBOX_INDEX');scopedRows=rows.filter(r=>uuid.test(String(r?.event_id||''))&&typeof r.title==='string');}
  catch{if(live())list.textContent=errorLabel;return;}
 }
 if(work&&releaseReady('eventWorkspace')){
  const rows=account?await backend.globalReadRpc('app_kx_event_workspace_index_r323',{p_limit:40}).catch(()=>[]):scopedRows.filter(r=>r.work===true);
  if(!live())return;
  const heading=document.createElement('h2');heading.textContent=tools.title;work.append(heading);
  const a=document.createElement('a');a.className='btn btn-ghost';a.href='./event-workspace.html';a.textContent=tools.all;if(account)work.append(a);
  for(const row of Array.isArray(rows)?rows:[]){if(!uuid.test(String(row?.event_id||''))||typeof row.title!=='string')continue;
   const link=document.createElement('a');link.className='btn btn-ghost';link.href='./event-workspace.html?event='+encodeURIComponent(row.event_id);link.textContent=row.title.slice(0,180);link.onclick=e=>{if(!live())e.preventDefault();};work.append(link);
  }
  work.hidden=false;
 }
 if(eventInformationReady()){
  const info=document.createElement('section');info.className='card kx-event-info-index';const heading=document.createElement('h2');heading.textContent=IC('title');info.append(heading);const entries=document.createElement('div'),detail=document.createElement('div');entries.className='row-actions';info.append(entries,detail);list.before(info);
  try{
   const actor=releaseReady('eventProfessionalParticipation20235')?eventParticipationScope(state.session,usageWorkspaceContext()):null;
   const joined=actor?await backend.globalReadRpc('app_kx_event_information_subject_index_20235',{p_actor_type:actor.type,p_subject_id:actor.id}):[];
   const sources=account?await backend.globalReadRpc('app_kx_event_information_index_v1',{}):scopedRows.filter(r=>r.information===true);
   const rows=[...new Map([...sources,...joined].map(r=>[r.event_id,r])).values()];if(!live())return;if(!Array.isArray(rows))throw Error('EVENT_INFORMATION_INDEX');
   for(const r of rows.filter(x=>uuid.test(String(x?.event_id))&&typeof x.title==='string')){
    const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=r.title.slice(0,180);b.addEventListener('click',()=>{if(!live())return;detail.replaceChildren();const host=document.createElement('div');detail.append(host);void mountEventInformation(host,r.event_id,{subject,actor:releaseReady('eventProfessionalParticipation20235')?eventParticipationScope(state.session,usageWorkspaceContext()):null});});entries.append(b);
   }
   if(!entries.childElementCount){const note=document.createElement('p');note.textContent=IC('empty');entries.append(note);}
  }catch{if(live())entries.textContent=IC('unavailable');}
 }
 if(!account||!releaseReady('eventParticipantChat'))return;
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
