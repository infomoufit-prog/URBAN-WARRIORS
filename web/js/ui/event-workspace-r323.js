import { threadIdentityCard, eventAnonymousAvatar } from './conversation-ui.js';
import {SupabaseClient} from '../core/supabase.js';
import {releaseReady} from '../core/release-readiness.js';
import {getLocale,t} from '../i18n/index.js';
import {eventWorkCopy} from '../i18n/event-work-r323-copy.js';

const root=document.getElementById('event-workspace-r323'), cfg=window.UW_CONFIG, C=eventWorkCopy(getLocale());
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const params=new URLSearchParams(location.search);
const hash=new URLSearchParams(location.hash.slice(1));
let token=/^[a-f0-9]{64}$/.test(hash.get('invitacion')||'')?hash.get('invitacion'):null;
if(hash.has('invitacion'))history.replaceState(null,'',location.pathname+location.search);
let api,user,event=uuid.test(params.get('event')||'')?params.get('event'):'',selected=null,epoch=0, urls=[],openRoomInView=false;
const kinds={organization:C.org,competitors:C.competitors,team:C.team,collections:C.collections};
const MIME=new Set(['image/jpeg','image/png','image/webp','video/mp4','video/webm']);
const node=(tag,text='',cls='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;};
const label=(s,e)=>{const l=node('label',s);l.append(e);return l;};
const input=(type)=>{const f=node('input');f.type=type;return f;};
const opt=(id,text)=>{const o=node('option',text);o.value=id;return o;};
const note=node('div','','ew-status');note.setAttribute('role','status');
const button=(s,fn,cls='')=>{const b=node('button',s,cls);b.type='button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;const g=epoch;note.textContent='';try{await fn();}catch{if(g===epoch)note.textContent=C.notAvailable;}finally{b.disabled=false;}};return b;};
const form=(children,fn,cls='ew-form')=>{const f=node('form','',cls);f.append(...children);f.onsubmit=async e=>{e.preventDefault();const send=f.querySelector('button[type=submit]');if(!send||send.disabled)return;send.disabled=true;const g=epoch;note.textContent='';try{await fn();}catch{if(g===epoch)note.textContent=C.notAvailable;}finally{send.disabled=false;}};return f;};
const submit=(s)=>{const b=node('button',s,'ew-primary');b.type='submit';return b;};
const clear=()=>{urls.forEach(URL.revokeObjectURL);urls=[];};
function shell(){
 clear();root.replaceChildren();const back=node('a',C.back,'ew-back');back.href='./#conversations';
 const nav=node('div','','ew-exit');const close=node('a','×','ew-back ew-close');close.href=back.href;close.setAttribute('aria-label',t('common.actions.close'));nav.append(back,close);
 const hero=node('header','','ew-brand');hero.append(node('strong',C.brand),node('h1',C.title),node('p',C.about));root.append(nav,hero,note);
}
function scopedEventRpc(name,body){
 const captured=api,actor=user?.id,g=epoch,e=event;
 const current=()=>g===epoch&&event===e&&api===captured&&captured?.session?.user?.id===actor&&!!actor;
 if(!current())throw Error('EVENT_WORK_CONTEXT_CHANGED');
 return captured.rpc(name,body,current);
}
function work(op,r,p={}){return scopedEventRpc('app_kx_event_workspace_r323',{p_event:event,p_room:r,p_action:op,p});}
function invite(op,r,p={}){return scopedEventRpc('app_kx_event_invite_r322',{p_event:event||null,p_room:r,p_action:op,p});}
async function mediaRequest(q,file,requestId){
 if(!releaseReady('eventWorkspaceMedia'))throw Error();
 await api.fresh();if(api.session?.user?.id!==user?.id||!api.session?.access_token)throw Error();
 const u=new URL('/.netlify/functions/kx-event-media-r324',location.origin);
 let body=null;
 if(file){body=new FormData();for(const [k,v] of Object.entries(q))body.append(k,v);body.append('requestId',requestId);body.append('file',file);}
 else u.search=new URLSearchParams(q);
 const res=await fetch(u,{method:file?'POST':'GET',headers:{apikey:api.key,Authorization:'Bearer '+api.session.access_token},body,cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});
 if(!res.ok)throw Error();
 if(file)return res.json();
 const mime=res.headers.get('Content-Type')?.split(';')[0];if(!MIME.has(mime))throw Error();return res.blob();
}
function signIn(text=C.signin){
 const panel=node('section','','ew-notice'), a=node('a',C.openAccount,'ew-back');a.href='./';a.target='_blank';a.rel='noopener noreferrer';
 panel.append(node('p',text),a,button(C.check,load));root.append(panel);
}
async function load(){
 const g=++epoch;shell();
 if(!releaseReady('eventWorkspace')||!cfg?.supabase?.enabled){root.append(node('p',C.off));return;}
 api=new SupabaseClient(cfg.supabase);user=null;
 if(!api.session?.access_token){signIn();return;}
 try{const u=await api.request('/auth/v1/user');if(g!==epoch)return;user=u;}catch{if(g===epoch)signIn();return;}
 if(!user?.id||user.is_anonymous||!user.email_confirmed_at){signIn(C.verified);return;}
 const index=await scopedEventRpc('app_kx_event_workspace_index_r323',{p_limit:60}).catch(()=>[]);if(g!==epoch)return;
 if(token){
  const panel=node('section','','ew-notice');panel.append(node('p',C.invitation),node('p',C.current+': '+String(user.email||'')));
  panel.append(button(C.claim,async()=>{const r=await invite('claimLink',null,{token,notice:'event-work-v1'});if(g!==epoch)return;token=null;event=uuid.test(r?.event_id||'')?r.event_id:'';selected=r?.room_id||null;await load();},'ew-primary'));
  root.append(panel);
 }
 if(!Array.isArray(index)||!index.length){root.append(node('p',C.none));return;}
 if(event&&!index.some(x=>x.event_id===event)){
  // An explicit deep link (including an accepted invitation) never silently opens
  // a different event. Only an explicit user choice may change workspace.
  const panel=node('section','','ew-notice');panel.append(node('p',C.notAvailable),button(C.all,async()=>{event='';selected=null;history.replaceState(null,'',location.pathname);await load();},'ew-primary'));root.append(panel);return;
 }
 if(!event){event=index[0].event_id;selected=null;}
 const picker=node('select');for(const r of index)if(uuid.test(r.event_id))picker.append(opt(r.event_id,r.title));picker.value=event;
 picker.onchange=()=>{event=picker.value;selected=null;void load();};const pl=label(C.event,picker);pl.className='ew-picker';root.append(pl);
 const data=await work('rooms',null).catch(()=>null);if(g!==epoch)return;if(!data){note.textContent=C.notAvailable;return;}
 const wrap=node('div','','ew-grid'),side=node('aside'),nav=node('nav'),pane=node('section','','ew-panel');
 side.append(node('h2',C.rooms),nav);pane.id='event-group-conversation';wrap.append(side,pane);root.append(wrap);
 for(const room of data.rooms||[]){const b=button(room.title,()=>{selected=room.id;openRoomInView=true;return load();});b.dataset.ewRoom=room.kind;b.setAttribute('aria-pressed',String(room.id===selected));const secondary=room.accepted?(kinds[room.kind]||''):C.pending;if(secondary&&secondary.toLocaleLowerCase()!==room.title.trim().toLocaleLowerCase())b.append(node('small',secondary));nav.append(b);}
 if(data.manager){const type=node('select');for(const [k,s] of Object.entries(kinds))type.append(opt(k,s));const name=input('text');name.maxLength=72;name.minLength=2;name.required=true;
  const add=node('details','','ew-create');add.append(node('summary',C.create),form([label(C.type,type),label(C.name,name),submit(C.create)],async()=>{const r=await work('create',null,{kind:type.value,title:name.value});if(g!==epoch)return;selected=r.id;openRoomInView=true;await load();}));side.append(add);}
 const room=data.rooms?.find(r=>r.id===selected);
 if(!room){pane.append(node('h2',C.choose));return;}
 const head=node('header','','ew-pan-head');const roomTitle=node('h2',room.title);roomTitle.tabIndex=-1;const identity=node('div','','ew-room-identity'),kind=kinds[room.kind]||C.brand;identity.innerHTML=threadIdentityCard('events',{name:room.title,subtitle:kind,iconName:room.kind==='collections'?'wallet':room.kind==='team'?'users':'calendar'});roomTitle.className='ew-room-title-sr';identity.append(roomTitle);head.append(identity);if(room.accepted)head.append(button(C.refresh,load,'ew-refresh'));pane.append(head);
 if(openRoomInView){openRoomInView=false;const scroll=matchMedia('(max-width:820px)').matches;requestAnimationFrame(()=>{if(g===epoch&&scroll)roomTitle.focus({preventScroll:true});if(g===epoch&&scroll)pane.scrollIntoView({block:'start'});});}
 if(!room.accepted){pane.append(node('p',C.notice),button(C.accept,async()=>{await work('accept',room.id,{notice:'event-work-v1'});if(g===epoch)await load();},'ew-primary'));return;}
 if(room.kind==='collections')pane.append(node('p',C.billing,'ew-notice'));
 if(data.manager)pane.append(managerPanel(room,g));
 const posts=await work('history',room.id).catch(()=>null);if(g!==epoch)return;
 if(!Array.isArray(posts)){pane.append(node('p',C.notAvailable));return;}
 pane.classList.add('ew-active');const log=node('div','','ew-history');log.setAttribute('role','log');
 if(!posts.length)log.append(node('p',C.empty));
 for(const item of posts){const article=node('article','',item.mine?'ew-own':'');const head=node('small',item.mine?C.you:C.other);head.prepend(eventAnonymousAvatar());const date=new Date(item.created_at);
  if(!Number.isNaN(date.valueOf()))head.append(document.createTextNode(' · '+new Intl.DateTimeFormat(getLocale(),{hour:'2-digit',minute:'2-digit'}).format(date)));
  article.append(head);if(item.body)article.append(node('p',item.body));
  if(releaseReady('eventWorkspaceMedia')&&uuid.test(item.media_id||'')&&MIME.has(item.mime)){
   const b=button(item.mime.startsWith('video/')?C.video:C.image,async()=>{const blob=await mediaRequest({eventId:event,room:room.id,id:item.media_id});if(g!==epoch)return;
    const url=URL.createObjectURL(blob);urls.push(url);const content=node(item.mime.startsWith('video/')?'video':'img');content.src=url;if(content.tagName==='VIDEO'){content.controls=true;content.playsInline=true;}else content.alt=C.image;b.replaceWith(content);
   });article.append(b);
  }log.append(article);
 }
 pane.append(log);log.scrollTop=log.scrollHeight;
 const message=node('textarea');message.required=true;message.maxLength=2000;
 let requestId=crypto.randomUUID();
 pane.append(form([label(C.message,message),submit(C.send)],async()=>{await work('send',room.id,{body:message.value,requestId});if(g===epoch)await load();},'ew-inline'));
 message.oninput=()=>{requestId=crypto.randomUUID();};
 if(room.kind!=='collections'&&releaseReady('eventWorkspaceMedia')){
  const file=input('file');file.accept=[...MIME].join(',');file.required=true;let uploadId=crypto.randomUUID();
  file.onchange=()=>{uploadId=crypto.randomUUID();};
  pane.append(form([label(C.media,file),submit(C.attach)],async()=>{const x=file.files?.[0];if(!x||!MIME.has(x.type)||x.size>(x.type.startsWith('video/')?4128768:2097152))throw Error();
   await mediaRequest({eventId:event,room:room.id},x,uploadId);if(g===epoch)await load();
  },'ew-inline'),node('small',C.size));
 }
}
function managerPanel(room,g){
 const details=node('details'),search=input('search'),list=node('div','','ew-roster');details.append(node('summary',C.manage));
 let gen=0;async function results(){const n=++gen;const data=await invite('search',room.id,{query:search.value});if(g!==epoch||n!==gen)return;list.replaceChildren();
  if(!data.length)list.append(node('p',C.foundNone));for(const row of data){const line=node('div');line.append(node('strong',row.label));
   if(['member','pending'].includes(row.member_state))line.append(button(C.revoke,async()=>{await invite('revokeProfile',room.id,{actor:row.actor});await results();if(g===epoch)note.textContent=C.retired;}));
   else if(row.eligible)line.append(button(C.invite,async()=>{await invite('inviteProfile',room.id,{actor:row.actor});await results();if(g===epoch)note.textContent=C.sent;}));
   else line.append(node('small',C.denied));list.append(line);
  }}
 details.append(form([label(C.profile,search),submit(C.search)],results,'ew-inline'),list);
 if(room.kind==='organization'||room.kind==='team'){
  const email=input('email'),result=node('div'),links=node('div','','ew-roster');email.required=true;email.maxLength=254;
  async function listLinks(){const rows=await invite('listLinks',room.id);if(g!==epoch)return;links.replaceChildren();for(const item of rows){if(item.redeemed_at||item.revoked_at||Date.parse(item.expires_at)<=Date.now())continue;
   const line=node('div');line.append(node('span',new Intl.DateTimeFormat(getLocale(),{dateStyle:'short',timeStyle:'short'}).format(new Date(item.created_at))),button(C.cancel,async()=>{await invite('revokeLink',room.id,{id:item.id});result.replaceChildren();await listLinks();}));links.append(line);}}
  details.append(node('p',C.emailHint),form([label(C.email,email),submit(C.link)],async()=>{
   const r=await invite('createLink',room.id,{email:email.value});if(g!==epoch||!/^[a-f0-9]{64}$/.test(r.token||''))return;
   const url=new URL('./event-workspace.html',location.href);url.hash='invitacion='+r.token;const field=input('text');field.value=url.href;field.readOnly=true;
   result.replaceChildren(label(C.privateLink,field),button(C.copy,async()=>{try{await navigator.clipboard.writeText(field.value);note.textContent=C.copied;}catch{field.focus();field.select();}}));await listLinks();
  },'ew-inline'),result,node('h3',C.links),links);
  details.addEventListener('toggle',()=>{if(details.open)listLinks().catch(()=>{if(g===epoch)note.textContent=C.notAvailable;});},{once:true});
 }
 details.addEventListener('toggle',()=>{if(details.open)results().catch(()=>{if(g===epoch)note.textContent=C.notAvailable;});},{once:true});
 details.append(button(C.archive,async()=>{if(!confirm(C.archiveAsk))return;await work('archive',room.id);if(g===epoch){selected=null;await load();}}));return details;
}
window.addEventListener('storage',e=>{if(e.key==='uw2_supabase_session'&&e.newValue!==e.oldValue)void load();});
window.addEventListener('pagehide',clear);
if(root)void load().catch(()=>{note.textContent=C.notAvailable;});
