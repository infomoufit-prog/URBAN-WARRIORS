import {markPushSeen} from '../core/web-push.js';
import { chatProfileAvatar, messagingChannelHeader, threadIdentityCard } from '../ui/conversation-ui.js';
import {clubGroupsCopy,clubGroupReportReasons} from '../i18n/club-groups-pilot-copy.js';
import {backend,client} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {createGroupImageView} from './group-image-client-r313.js';
import {clubGroupAccess} from './club-group-access.js';
import {state} from '../core/state.js';
import {setMainHtml} from '../ui/components.js';
import {esc} from '../core/utils.js';
import {icon} from '../ui/icons.js';
import {t} from '../i18n/index.js';
import {createAdaptivePoller} from '../core/adaptive-poller.js';
const L=k=>clubGroupsCopy(k,document.documentElement.lang);
export async function offerClubGroups(target,onBack){
 const session=state.session;
 if(!session?.club_id||session.support_mode||!target)return;
 try{
  const access=clubGroupAccess(session.club_id,backend,session.id);
  if(!await access.available()||state.session!==session||!target.isConnected)return;
  const label=target.querySelector('[data-group-quick-label]')||target;
  label.textContent=L('title');target.hidden=false;
  if(target.hasAttribute('data-kx-conversations-club-groups'))target.style.removeProperty('display');
  target.addEventListener('click',()=>{if(state.session===session&&target.isConnected)void show(session,access,onBack);});
 }catch{} // Old or disabled backend: do not advertise a dead route.
}
async function show(session,access,onBack){
 const dialogClose=(attrs)=>`<button type="button" class="icon-btn kx-subview-close" ${attrs} aria-label="${esc(t('common.actions.close'))}">${icon('close',{size:18})}</button>`;
 const title=messagingChannelHeader('groups',`<button type="button" class="btn btn-ghost" id="kx-live-group-back">${esc(t('marketing.gateway.actions.back'))}</button>`+dialogClose('id="kx-live-group-close"'), {title:L('title'),body:L('subtitle')});
 setMainHtml(title+'<section id="kx-live-group" class="card kx-live-group"></section>');
 const root=document.getElementById('kx-live-group');
 for(const id of ['kx-live-group-back','kx-live-group-close'])document.getElementById(id)?.addEventListener('click',onBack);
 if(!document.querySelector('link[data-kx-live-group]')){
   const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('../../css/kx-live-groups.css',import.meta.url).href;css.dataset.kxLiveGroup='';document.head.append(css);
 }
 const live=()=>root?.isConnected&&state.session===session;
 const call=(...a)=>{if(!live())throw Error('GROUPS_CONTEXT_CHANGED');return access.command(...a);};
 let rooms=[],invitations=[],manager=false,current=null,messages=[],reply=null,requestId=null,pendingBody=null,status='',tab='notices';
 const button=(action,key,extra='')=>`<button type="button" class="btn btn-ghost btn-sm" data-act="${action}" ${extra}>${esc(L(key))}</button>`;
 let busy=false,privateReady=false,blockReady=false,blockProbeDone=false;
 const images=createGroupImageView({root,session,enabled:releaseReady('groupImages'),live,label:L,token:async()=>{const auth=await client.fresh();return auth?.user?.id===session.id?auth.access_token:null;},onUploaded:async roomId=>{if(live()&&current===roomId){await load();draw();}}});
 let audioContext=null;
 const prefsKey=id=>['kx-group-alerts-v1',session.id,session.club_id,id].join(':');
 const getPrefs=id=>{try{return JSON.parse(localStorage.getItem(prefsKey(id))||'{}')||{};}catch{return {};}};
 const putPrefs=(id,prefs)=>{try{localStorage.setItem(prefsKey(id),JSON.stringify(prefs));}catch{}};
 const audioClass=()=>window.AudioContext||window.webkitAudioContext;
 const canVibrate=()=>typeof navigator.vibrate==='function';
 async function readyAudio(){
  const Audio=audioClass();if(!Audio)return false;
  try{audioContext??=new Audio();if(audioContext.state!=='running')await audioContext.resume();return audioContext.state==='running';}catch{return false;}
 }
 function cue(room){
  if(!live()||room?.id!==current||room.muted)return false;
  const prefs=getPrefs(room.id);
  let requested=false;
  if(prefs.vibration&&canVibrate()){try{requested=navigator.vibrate([75,60,75])===true;}catch{}}
  if(prefs.sound&&audioContext?.state==='running'){
   try{const tone=audioContext.createOscillator(),gain=audioContext.createGain(),now=audioContext.currentTime;
    tone.type='sine';tone.frequency.setValueAtTime(660,now);tone.frequency.setValueAtTime(810,now+.12);
    gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.13,now+.035);gain.gain.exponentialRampToValueAtTime(.0001,now+.29);
    tone.connect(gain);gain.connect(audioContext.destination);tone.start();tone.stop(now+.3);requested=true;
   }catch{}
  }
  return requested;
 }
 function openAlerts(room){
  if(!live()||!room)return;
  const dialog=document.createElement('dialog');dialog.className='kx-private-roster';
  const p=getPrefs(room.id);
  dialog.innerHTML=`<form method="dialog"><header><h2>${esc(L('alertSettings'))}</h2>${dialogClose('data-kx-alert-close')}</header><p>${esc(L('alertScope'))}</p><label><input type="checkbox" data-room-sound ${p.sound?'checked':''} ${audioClass()?'':'disabled'}>${esc(L('alertSound'))}</label><label><input type="checkbox" data-room-vibration ${p.vibration?'checked':''} ${canVibrate()?'':'disabled'}>${esc(L('alertVibration'))}</label><p role="status" data-room-alert-result></p><button class="btn btn-ghost" type="button" data-room-alert-test>${esc(L('alertTest'))}</button><button class="btn btn-ghost" type="button" data-room-alert-permission>${esc(L('alertPermission'))}</button><p>${esc(L('alertPermissionNote'))}</p><button class="btn btn-ghost">${esc(L('cancel'))}</button></form>`;
  root.append(dialog);
  dialog.querySelector('[data-kx-alert-close]').onclick=()=>dialog.close('cancel');
  const sound=dialog.querySelector('[data-room-sound]'),vibration=dialog.querySelector('[data-room-vibration]'),status=dialog.querySelector('[data-room-alert-result]');
  const check=()=>live()&&dialog.isConnected&&dialog.open&&current===room.id;
  const save=()=>putPrefs(room.id,{sound:sound.checked,vibration:vibration.checked});
  sound.onchange=async()=>{if(!check())return;save();if(sound.checked&&!await readyAudio()&&check())status.textContent=L('alertNoDevice');};
  vibration.onchange=()=>{if(check())save();};
  dialog.querySelector('[data-room-alert-test]').onclick=async()=>{
   if(!check())return;
   if(room.muted){status.textContent=L('alertMuted');return;}
   if(!sound.checked&&!vibration.checked){status.textContent=L('alertNothing');return;}
   if(sound.checked)await readyAudio();
   if(check())status.textContent=L(cue(room)?'alertRan':'alertNoDevice');
  };
  dialog.querySelector('[data-room-alert-permission]').onclick=async()=>{
   if(!check())return;
   try{
    const native=window.UrbanWarriorsNative;
    if(typeof native?.requestNotifications==='function'){native.requestNotifications();if(check())status.textContent=L('alertPermissionNote');return;}
    if(!window.isSecureContext||typeof window.Notification?.requestPermission!=='function'){status.textContent=L('alertNoDevice');return;}
    const permission=Notification.permission==='default'?await Notification.requestPermission():Notification.permission;
    if(check())status.textContent=L(permission==='granted'?'alertPermissionNote':'alertPermissionBlocked');
   }catch{if(check())status.textContent=L('fail');}
  };
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 }

 async function openBlocked(){
  if(!live()||!blockReady)return;
  const dialog=document.createElement('dialog');dialog.className='kx-private-roster';
  const heading=document.createElement('h2');heading.id='kx-private-block-list-heading';heading.textContent=L('privateBlocked');dialog.setAttribute('aria-labelledby',heading.id);
  const header=document.createElement('header');const x=document.createElement('button');x.type='button';x.className='icon-btn kx-subview-close';x.setAttribute('aria-label',t('common.actions.close'));x.innerHTML=icon('close',{size:18});x.onclick=()=>dialog.close();header.append(heading,x);
  const scope=document.createElement('p');scope.textContent=L('privateBlockScope');
  const close=document.createElement('button');close.type='button';close.className='btn btn-ghost';
  close.textContent=L('cancel');close.onclick=()=>dialog.close();
  const results=document.createElement('div');const hint=document.createElement('p');hint.setAttribute('role','status');
  dialog.append(header,scope,hint,results,close);root.append(dialog);
  const usable=()=>live()&&dialog.isConnected&&dialog.open;
  const drawBlocked=async()=>{
   try{
    const rows=await access.blocked();if(!usable())return;
    if(!Array.isArray(rows))throw Error('PRIVATE_BLOCK_UNAVAILABLE');
    results.replaceChildren();
    if(!rows.length){results.textContent=L('privateBlockEmpty');return;}
    rows.forEach(row=>{
     const line=document.createElement('p'),name=document.createElement('span'),unblock=document.createElement('button');
     name.textContent=row.name||L('privateNoName');unblock.type='button';unblock.className='btn btn-ghost btn-sm';unblock.textContent=L('privateUnblock');
     unblock.onclick=async()=>{if(!usable()||unblock.disabled)return;unblock.disabled=true;hint.textContent='';
      try{await access.unblock(row.id);if(usable())await drawBlocked();}
      catch{if(usable()){hint.textContent=L('fail');unblock.disabled=false;}}};
     line.append(name,' ',unblock);results.append(line);
    });
   }catch{if(usable())hint.textContent=L('fail');}
  };
  dialog.addEventListener('close',()=>{dialog.remove();if(live())void task(async()=>{await load();draw();});},{once:true});
  dialog.showModal();await drawBlocked();
 }
 async function openRoster(ownerRoom=null){
  if(!live()||!privateReady)return;
  const dialog=document.createElement('dialog');
  dialog.className='kx-private-roster';
  const create=!ownerRoom;
  dialog.innerHTML=`<form><header><div><h2>${esc(L(create?'privateNew':'privateManage'))}</h2><p>${esc(L('privateExplain'))}</p></div><button type="button" class="btn btn-ghost" data-roster-close>${esc(L('cancel'))}</button>${dialogClose('data-roster-close')}</header>${create?`<label>${esc(L('roomName'))}<input name="name" maxlength="90" required autocomplete="off"></label>`:''}<label>${esc(L('privateSearch'))}<input name="query" type="search" maxlength="80" autocomplete="off"></label><p data-roster-error role="status"></p><div data-roster-results class="kx-roster-results" aria-live="polite"></div>${create?`<div data-roster-selected></div><footer><strong data-roster-count></strong><button class="btn btn-primary" type="submit" disabled>${esc(L('privateNew'))}</button></footer>`:''}</form>`;
  root.append(dialog);
  const form=dialog.querySelector('form'),query=form.elements.query,results=dialog.querySelector('[data-roster-results]'),error=dialog.querySelector('[data-roster-error]'),submit=form.querySelector('button[type="submit"]');
  const chosen=new Map();
  let activeRows=[],timer,seq=0,saving=false,attempt=null;
  const usable=()=>live()&&dialog.isConnected&&dialog.open;
  const nameOf=row=>row?.name||L('privateNoName');
  const setError=key=>{if(usable())error.textContent=key?L(key):'';};
  function showSelected(){
   if(!create)return;
   dialog.querySelector('[data-roster-count]').textContent=L('privateSelected')+': '+chosen.size;
   submit.disabled=saving||!chosen.size;
   dialog.querySelector('[data-roster-selected]').innerHTML=[...chosen].map(([id,row])=>`<button class="btn btn-ghost btn-sm" type="button" data-roster-unselect="${esc(id)}" aria-label="${esc(L('privateRemove')+' '+nameOf(row))}">${esc(nameOf(row))} ×</button>`).join('');
  }
  function showRows(){
   if(!usable())return;
   results.innerHTML=activeRows.map(row=>`<label class="kx-roster-row"><span><strong>${esc(nameOf(row))}</strong><small>${esc(L(row.staff?'privateStaff':'privateMember'))}</small></span>${create?`<input type="checkbox" value="${esc(row.id)}" ${chosen.has(row.id)?'checked':''}>`:`<button type="button" class="btn btn-ghost btn-sm" data-roster-member="${esc(row.id)}">${esc(L(row.included?'privateRemove':'privateInvite'))}</button>`}</label>`).join('')||`<p>${esc(L('privateEmpty'))}</p>`;
   showSelected();
  }
  async function search(){
   const i=++seq;
   try{const rows=await access.people(query.value.trim(),ownerRoom?.id||null);if(!usable()||i!==seq)return;activeRows=Array.isArray(rows)?rows:[];setError('');showRows();}
   catch{if(i===seq)setError('fail');}
  }
  query.addEventListener('input',()=>{clearTimeout(timer);++seq;timer=setTimeout(search,180);});
  results.addEventListener('change',e=>{
   const box=e.target;
   if(!create||box.type!=='checkbox'||saving)return;
   const row=activeRows.find(x=>x.id===box.value);if(!row)return;
   if(box.checked&&chosen.size>=25){box.checked=false;setError('privateMaximum');return;}
   if(box.checked)chosen.set(row.id,row);else chosen.delete(row.id);setError('');showSelected();
  });
  dialog.addEventListener('click',async e=>{
   const close=e.target.closest('[data-roster-close]');if(close&&!saving){dialog.close();return;}
   const chip=e.target.closest('[data-roster-unselect]');
   if(chip&&!saving){chosen.delete(chip.dataset.rosterUnselect);showRows();query.focus();return;}
   const btn=e.target.closest('[data-roster-member]');
   if(!btn||saving||!usable())return;
   const row=activeRows.find(x=>x.id===btn.dataset.rosterMember);if(!row)return;
   if(row.included&&!window.confirm(L('privateConfirmRemove')))return;
   saving=true;btn.disabled=true;setError('');
   try{await call(row.included?'remove_member':'invite',{roomId:ownerRoom.id,memberId:row.id});await search();}
   catch{setError('fail');if(btn.isConnected)btn.disabled=false;}finally{saving=false;}
  });
  dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
  dialog.addEventListener('close',()=>{clearTimeout(timer);++seq;dialog.remove();},{once:true});
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(!create||!usable()||saving||!chosen.size)return;
   const name=form.elements.name.value.trim(),ids=[...chosen.keys()].sort();if(!name)return;
   const signature=JSON.stringify([name,ids]);if(attempt?.signature!==signature)attempt={signature,id:crypto.randomUUID()};
   saving=true;form.querySelectorAll('input,button').forEach(el=>el.disabled=true);setError('');
   try{const out=await access.createPrivate(name,ids,attempt.id);if(!usable())return;tab='group';current=out.id;dialog.close();await load();draw();}
   catch{setError('fail');if(usable()){form.querySelectorAll('input,button').forEach(el=>el.disabled=false);showSelected();}}
   finally{saving=false;if(usable())showSelected();}
  });
  dialog.showModal();(create?form.elements.name:query).focus();void search();
 }
 function draw(){
  if(!live())return;
  images.clear();
  const room=rooms.find(g=>g.id===current);
  const items=rooms.filter(g=>g.kind===tab);
  const bound=id=>`data-id="${esc(id)}"`;
  const pending=tab==='group'&&invitations.length?`<section class="kx-live-room-invitations" aria-label="${esc(L('privateInvitations'))}"><h3>${esc(L('privateInvitations'))}</h3>${invitations.map(item=>`<div class="kx-group-invitation"><p>${esc(item.title)}</p>${button('accept-invitation','privateAccept',bound(item.id))}${button('decline-invitation','privateDecline',bound(item.id))}</div>`).join('')}</section>`:'';
  root.innerHTML=`<aside aria-label="${esc(L('title'))}"><div class="kx-live-tabs">${button('notices','notices',`aria-pressed="${tab==='notices'}"`)}${button('group','groups',`aria-pressed="${tab==='group'}"`)}</div>${pending}${items.map(g=>`<button class="btn btn-ghost kx-live-room" data-act="room" ${bound(g.id)} aria-pressed="${g.id===current}">${icon(g.kind==='notices'?'bell':'users',{size:17})}${esc(g.name)}</button>`).join('')||`<p>${esc(L('none'))}</p>`}${manager&&tab==='notices'&&!items.length?button('create-notices','noticeNew'):''}${manager&&tab==='group'&&privateReady?button('private-new','privateNew'):''}${manager&&tab==='group'? `<form data-form="group"><label>${esc(L('roomName'))}<input name="name" maxlength="90" required></label><button class="btn btn-primary">${esc(L('clubWide'))}</button></form>`:''}</aside><div class="kx-live-thread"><header>${threadIdentityCard('groups',{name:room?.name||L(tab==='notices'?'notices':'groups'),subtitle:L(tab==='notices'?'notices':'groups'),avatar:room?.avatar_url,iconName:tab==='notices'?'bell':'users'})}${tab==="group"&&blockReady?button('private-blocks','privateBlocked'):''}${room?.can_manage_private&&privateReady?button('private-manage','privateManage'):''}${room?button('room-alerts','alertSettings')+button(room.muted?'room-unmute':'room-mute',room.muted?'alertUnmute':'alertMute'):''}${button('refresh','reload')}</header><p data-live-status role="status">${esc(status)}</p>
  ${room?`<div class="kx-live-messages">${messages.length>=60?button('older','older'):''}${[...messages].reverse().map(m=>`<article class="${m.mine?'own':''}" data-group-message-id="${esc(m.id)}"><small>${chatProfileAvatar(m.author,m.author_avatar_url||(m.mine?session.avatar_url:''))}${esc(m.author||L('privateMember'))} · ${esc(new Date(m.created_at).toLocaleString())}</small>${m.reply_to?`<small>↳ ${esc(L('replying'))}</small>`:''}<p>${esc(m.body)}</p><details><summary>${esc(L('more'))}</summary><div>${room.restricted?'':button('reply','reply',bound(m.id))}${!m.mine?button(m.liked?'unlike':'like',m.liked?'unlike':'like',bound(m.id))+(room.restricted?(blockReady?button('block','block',bound(m.id)):''):button('report','report',bound(m.id))+button('block','block',bound(m.id))):''}<span>${Number(m.likes)||0} ♥</span></div></details></article>`).join('')||`<p>${esc(L('empty'))}</p>`}</div>${room.can_post?`<form data-form="message">${reply?`<div>${esc(L('replying'))} ${button('cancel','cancel')}</div>`:''}<label>${esc(L('compose'))}<textarea name="body" rows="2" maxlength="4000" required></textarea></label><button class="btn btn-primary">${esc(L('send'))}</button></form>`:`<p>${esc(L(room.archived_at?'archive':'readonly'))}</p>`}`:''}</div>`;
  if(room&&current)markPushSeen((name,args)=>client.rpc(name,args),room.privateProtocol?'private_groups':'groups',current,messages,live);
  void images.refresh(room?.privateProtocol?null:room,messages);
 }
 async function load(reset=true){
   const data=await call('rooms');
   rooms=data.rooms||[];manager=data.canManage===true;invitations=Array.isArray(data.invitations)?data.invitations:[];
   if(!blockProbeDone){blockProbeDone=true;blockReady=Array.isArray(await access.blocked().catch(()=>null));}
   current=rooms.find(x=>x.kind===tab&&x.id===current)?.id??rooms.find(x=>x.kind===tab)?.id??null;
   if(reset)messages=current?(await call('history',{roomId:current})).messages:[];
 }
 function alert(key){if(live())root.querySelector('[data-live-status]').textContent=L(key);}
 async function task(fn){if(busy||images.uploading())return;busy=true;try{await fn();}catch{alert('fail');}finally{busy=false;}}
 root.onclick=e=>{
  const b=e.target.closest('button[data-act]');if(!b)return;
  const {act,id}=b.dataset;
  task(async()=>{
   if(act==='private-blocks'){void openBlocked();return;}
   if(act==='accept-invitation'||act==='decline-invitation'){
    if(!invitations.some(item=>item.id===id))return;
    await call(act==='accept-invitation'?'accept_invitation':'decline_invitation',{roomId:id});
    if(act==='accept-invitation'){current=id;reply=null;requestId=null;pendingBody=null;}
    status=L('done');await load();draw();return;
   }
   if(act==='room-alerts'){openAlerts(rooms.find(x=>x.id===current));return;}
   if(act==='room-mute'||act==='room-unmute'){await call(act==='room-mute'?'mute':'unmute',{roomId:current});await load();draw();return;}
   if(act==='private-new'||act==='private-manage'){await openRoster(act==='private-manage'?rooms.find(x=>x.id===current):null);return;}
   if(act==='reply'||act==='cancel'){
      if(!root.querySelector('[data-form="message"]'))return;
      const body=root.querySelector('textarea').value;reply=act==='reply'?id:null;draw();
      const t=root.querySelector('textarea');t.value=body;t.focus();return;
   }
   if(act==='group'||act==='notices'){tab=act;reply=null;requestId=null;pendingBody=null;}
   else if(act==='room'){current=id;reply=null;requestId=null;pendingBody=null;}
   else if(act==='create-notices'){await call('create',{kind:'notices',name:L('notices')});}
   else if(act==='older'){const last=messages.at(-1),past=await call('history',{roomId:current,beforeAt:last.created_at,beforeId:last.id});messages.push(...past.messages);draw();return;}
   else if(act==='report'){
      const d=document.createElement('dialog');
      const reasons=clubGroupReportReasons;
      d.innerHTML=`<form method="dialog">${dialogClose('data-kx-report-close')}<label>${esc(L('reason'))}<select>${L('reasons').split('|').map((x,i)=>`<option value="${reasons[i]}">${esc(x)}</option>`).join('')}</select></label><button value="cancel">${esc(L('cancel'))}</button><button value="submit">${esc(L('report'))}</button></form>`;
      root.append(d);
      d.querySelector('[data-kx-report-close]').onclick=()=>d.close('cancel');
      const accept=await new Promise(resolve=>{d.addEventListener('close',()=>resolve(d.returnValue==='submit'),{once:true});d.showModal();});
      const reason=d.querySelector('select').value;d.remove();if(!accept)return;
      await call('report',{roomId:current,messageId:id,reason});status=L('done');
   }else if(act==='block'){if(!window.confirm(L(rooms.find(room=>room.id===current)?.privateProtocol?'privateBlockScope':'confirmBlock')))return;await call('block',{roomId:current,messageId:id});status=L('done');}
   else if(act==='like'||act==='unlike'){await call(act,{roomId:current,messageId:id});}
   await load();draw();
  });
 };
 root.onsubmit=e=>{
   e.preventDefault();const f=e.target;const values=new FormData(f);
   task(async()=>{
     if(f.dataset.form==='group'){
       const res=await call('create',{kind:'group',audience:'scope',name:String(values.get('name')).trim()});
       tab='group';current=res.id;reply=null;
     }else{
       const body=String(values.get('body')).trim();if(!body)return;
       const signature=JSON.stringify([current,body,reply]);
       if(pendingBody!==signature){requestId=crypto.randomUUID();pendingBody=signature;}
       await call('send',{roomId:current,body,replyTo:reply,requestId});reply=null;pendingBody=null;requestId=null;f.reset();
     }
     await load();draw();
   });
 };
 const poller=createAdaptivePoller(async()=>{
  if(!live()){images.clear();poller.stop();if(audioContext?.state!=='closed')void audioContext?.close().catch(()=>{});return 'idle';}
  const composer=root.querySelector('textarea');
  if(busy||images.busy()||!current||root.querySelector('dialog[open]')||reply||composer?.value||document.activeElement===composer)return 'idle';
  const rid=current,known=new Set(messages.map(m=>m.id));
  let result;
  try{result=await call('history',{roomId:rid});}catch{
   if(live()&&current===rid&&!busy){messages=[];rooms=rooms.filter(room=>room.id!==rid);current=null;status=L('unavailable');draw();}
   return false;
  }
  if(!live()||current!==rid||busy||root.querySelector('dialog[open]')||root.querySelector('textarea')?.value)return 'idle';
  const latest=result.messages||[];
  if(JSON.stringify(latest)===JSON.stringify(messages)){if(releaseReady('groupImages')){const activeRoom=rooms.find(r=>r.id===rid);if(activeRoom&&!activeRoom.privateProtocol)void images.refresh(activeRoom,messages);}return 'idle';}
  messages=latest;
  if(latest.some(m=>!m.mine&&!known.has(m.id)))cue(rooms.find(r=>r.id===rid));
  draw();return true;
 },{activeMs:5000,idleMaxMs:20000,maxMs:60000});
 const observer=new MutationObserver(()=>{if(!live()){observer.disconnect();images.clear();poller.stop();if(audioContext?.state!=='closed')void audioContext?.close().catch(()=>{});}});
 observer.observe(root.parentNode,{childList:true});
 draw();try{await load();if(manager)privateReady=Array.isArray(await access.people().catch(()=>null));draw();if(live())poller.start({immediate:false});}catch{if(live()){status=L('unavailable');draw();}}

}




