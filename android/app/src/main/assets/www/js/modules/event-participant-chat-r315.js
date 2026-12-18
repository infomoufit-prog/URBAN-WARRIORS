import { icon } from '../ui/icons.js';
import { eventAnonymousAvatar } from '../ui/conversation-ui.js';
import {eventWorkCopy} from '../i18n/event-work-r323-copy.js';
import {getLocale} from '../i18n/index.js';
import {explorerCopy} from '../i18n/explorers-r316-copy.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {releaseReady} from '../core/release-readiness.js';
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const node=(tag,text='',cls='')=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;};
// No session / event identity is taken from a displayed Social profile. The RPC derives auth.uid().
export async function mountEventParticipantChat(wrap,eventId,{api=backend,getSession=()=>state.session,enabled=releaseReady('eventParticipantChat'),eventTitle=''}={}){
 const visibleEventTitle=eventTitle||wrap?.querySelector('.kx-event-detail-copy h2')?.textContent||'';
 const copy=explorerCopy(),session=getSession();
 if(releaseReady('eventWorkspace')&&session?.id&&!session.support_mode&&!session.platform_legal_required&&!session.birth_date_required&&uuid.test(eventId)&&wrap?.isConnected&&!wrap.querySelector('[data-kx-open-event-workspace]')){
   void api.globalReadRpc('app_kx_event_workspace_index_r323',{p_limit:60}).then(rows=>{
    if(!wrap.isConnected||getSession()!==session||!Array.isArray(rows)||!rows.some(x=>x.event_id===eventId)||wrap.querySelector('[data-kx-open-event-workspace]'))return;
    const link=node('a',eventWorkCopy(getLocale()).title,'btn btn-ghost');link.dataset.kxOpenEventWorkspace='';link.href='./event-workspace.html?event='+encodeURIComponent(eventId);
    const anchor=wrap.querySelector('#kx-event-community');if(anchor)anchor.before(link);
   }).catch(()=>{});
 }
 if(!enabled||!session?.id||session.support_mode||session.platform_legal_required||session.birth_date_required||!uuid.test(eventId)||!wrap?.isConnected)return;
 const host=node('section','','card kx-event-participant-chat');host.hidden=true;host.dataset.eventParticipantChat='';(wrap.querySelector('#kx-event-community')||wrap).after(host);
 let disposed=false,busy=false,joined=false,requestId=null,pendingBody=null,timer,seq=0;
 const live=()=>!disposed&&wrap.isConnected&&host.isConnected&&getSession()===session;
 const reset=()=>{seq++;joined=false;requestId=null;pendingBody=null;host.replaceChildren();host.hidden=true;};
 const close=()=>{disposed=true;clearInterval(timer);observer.disconnect();reset();host.remove();};
 const observer=new MutationObserver(()=>{if(!live())close();});observer.observe(document.body,{subtree:true,childList:true});wrap.addEventListener('kx:modal-before-close',close,{once:true});
 const rpc=(action,p={})=>{if(!live())throw Error('EVENT_CONTEXT_CHANGED');return api[['availability','history'].includes(action)?'globalReadRpc':'globalWriteRpc']('app_kx_event_participant_chat_r315',{p_event:eventId,p_action:action,p});};
 const button=(label,fn,kind='ghost')=>{const b=node('button',label,'btn btn-'+kind);b.type='button';b.onclick=fn;return b;};
 const glyph=(name)=>{const badge=node('span','','kx-event-chat-glyph');badge.setAttribute('aria-hidden','true');badge.innerHTML=icon(name,{size:20});return badge;};
 const header=()=>{
  const head=node('header','','kx-event-chat-head'),identity=node('div','','kx-event-chat-identity'),labels=node('div');
  labels.append(node('span','KOMBAX EVENTS','kx-event-chat-brand'),node('h3',copy.chatTitle));
  if(visibleEventTitle)labels.append(node('p',String(visibleEventTitle).slice(0,180),'kx-event-chat-name'));
  identity.append(glyph('message'),labels);head.append(identity);return head;
 };
 const task=async(fn)=>{if(!live()||busy)return;busy=true;try{await fn();}catch{if(live())reset();}finally{busy=false;}};
 async function refresh(){if(!live())return close();const generation=++seq;const availability=await rpc('availability');if(!live()||generation!==seq)return;if(availability?.available!==true)return reset();joined=availability.opted_in===true;host.hidden=false;const head=header();host.replaceChildren(head);if(!joined){const notice=node('div','','kx-event-chat-consent'),content=node('div');content.append(node('p',copy.chatConsent),button(copy.chatJoin,()=>task(async()=>{await rpc('join',{consentVersion:'coordination-text-v2'});await refresh();}),'primary'));notice.append(glyph('lock'),content);host.append(notice);return;}
  const messages=await rpc('history');if(!live()||generation!==seq)return;if(!Array.isArray(messages))return reset();const history=node('div','','kx-event-chat-history');history.setAttribute('role','log');history.setAttribute('aria-label',copy.chatTitle);for(const m of [...messages].reverse()){if(!m||typeof m.body!=='string')continue;const article=node('article','',m.mine?'kx-event-bubble own':'kx-event-bubble');const author=node('small',m.mine?copy.chatMine:copy.chatOther);author.prepend(eventAnonymousAvatar());const meta=node('div','','kx-event-bubble-meta');meta.append(author);const date=new Date(m.created_at);if(typeof m.created_at==='string'&&!Number.isNaN(date.valueOf())){const stamp=node('time',new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'}).format(date));stamp.dateTime=date.toISOString();meta.append(stamp);}article.append(meta,node('p',m.body));history.append(article);}if(!messages.length)history.append(node('p',copy.chatEmpty,'kx-event-chat-empty'));const form=document.createElement('form'),label=node('label',copy.chatMessage),field=document.createElement('textarea'),send=node('button',copy.chatSend,'btn btn-primary');form.className='kx-event-chat-compose';field.rows=2;field.maxLength=2000;field.required=true;label.append(field);send.type='submit';form.append(label,send);form.onsubmit=e=>{e.preventDefault();const body=field.value.trim();if(!body)return;task(async()=>{if(pendingBody!==body){pendingBody=body;requestId=crypto.randomUUID();}send.disabled=true;await rpc('send',{requestId,body});requestId=null;pendingBody=null;await refresh();});};const actions=node('div','','kx-event-chat-actions');actions.append(button(copy.chatRefresh,()=>task(refresh)),button(copy.chatLeave,()=>task(async()=>{await rpc('leave');reset();await refresh();})));head.append(actions);host.append(history,form);history.scrollTop=history.scrollHeight;}
 try{await refresh();}catch{if(live())reset();}timer=setInterval(()=>{if(!live())return close();if(busy)return;void(async()=>{try{const a=await rpc('availability');if(!live())return close();if(a?.available!==true||Boolean(a.opted_in)!==joined)reset();}catch{if(live())reset();}})();},5000);return close;
}

