import {clubGroupsCopy,clubGroupReportReasons} from '../i18n/club-groups-pilot-copy.js';
import {backend} from '../core/backend.js';
import {clubGroupAccess} from './club-group-access.js';
import {state} from '../core/state.js';
import {setMainHtml, pageHeader} from '../ui/components.js';
import {esc} from '../core/utils.js';
import {icon} from '../ui/icons.js';
const L=k=>clubGroupsCopy(k,document.documentElement.lang);
export async function offerClubGroups(target,onBack){
 const session=state.session;
 if(!session?.club_id||!target)return;
 try{
  const access=clubGroupAccess(session.club_id,backend);
  if(!await access.available()||state.session!==session||!target.isConnected)return;
  target.hidden=false;target.textContent=L('title');
  target.addEventListener('click',()=>show(session,access,onBack));
 }catch{} // Old or disabled backend: do not advertise a dead route.
}
async function show(session,access,onBack){
 const title=pageHeader(L('title'),L('subtitle'),`<button type="button" class="btn btn-ghost" id="kx-live-group-back">${esc(L('back'))}</button>`, session.club?.nombre||'Kombax');
 setMainHtml(title+'<section id="kx-live-group" class="card kx-live-group"></section>');
 const root=document.getElementById('kx-live-group');
 document.getElementById('kx-live-group-back')?.addEventListener('click',onBack);
 if(!document.querySelector('link[data-kx-live-group]')){
   const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('../../css/kx-live-groups.css',import.meta.url).href;css.dataset.kxLiveGroup='';document.head.append(css);
 }
 const live=()=>root?.isConnected&&state.session===session;
 const call=(...a)=>{if(!live())throw Error('GROUPS_CONTEXT_CHANGED');return access.command(...a);};
 let rooms=[],manager=false,current=null,messages=[],reply=null,requestId=null,pendingBody=null,status='',tab='notices';
 const button=(action,key,extra='')=>`<button type="button" class="btn btn-ghost btn-sm" data-act="${action}" ${extra}>${esc(L(key))}</button>`;
 let busy=false;
 function draw(){
  if(!live())return;
  const room=rooms.find(g=>g.id===current);
  const items=rooms.filter(g=>g.kind===tab);
  const bound=id=>`data-id="${esc(id)}"`;
  root.innerHTML=`<aside aria-label="${esc(L('title'))}"><div class="kx-live-tabs">${button('notices','notices',`aria-pressed="${tab==='notices'}"`)}${button('group','groups',`aria-pressed="${tab==='group'}"`)}</div>${items.map(g=>`<button class="btn btn-ghost kx-live-room" data-act="room" ${bound(g.id)} aria-pressed="${g.id===current}">${icon(g.kind==='notices'?'bell':'users',{size:17})}${esc(g.name)}</button>`).join('')||`<p>${esc(L('none'))}</p>`}${manager&&tab==='notices'&&!items.length?button('create-notices','noticeNew'):''}${manager&&tab==='group'? `<form data-form="group"><label>${esc(L('roomName'))}<input name="name" maxlength="90" required></label><button class="btn btn-primary">${esc(L('newGroup'))}</button></form>`:''}</aside><div class="kx-live-thread"><header><h2>${esc(room?.name||L(tab==='notices'?'notices':'groups'))}</h2>${button('refresh','reload')}</header><p data-live-status role="status">${esc(status)}</p>
  ${room?`<div class="kx-live-messages">${messages.length>=60?button('older','older'):''}${[...messages].reverse().map(m=>`<article class="${m.mine?'own':''}"><small>${esc(m.author)} · ${esc(new Date(m.created_at).toLocaleString())}</small>${m.reply_to?`<small>↳ ${esc(L('replying'))}</small>`:''}<p>${esc(m.body)}</p><details><summary>${esc(L('more'))}</summary><div>${button('reply','reply',bound(m.id))}${!m.mine?button(m.liked?'unlike':'like',m.liked?'unlike':'like',bound(m.id))+button('report','report',bound(m.id))+button('block','block',bound(m.id)):''}<span>${Number(m.likes)||0} ♥</span></div></details></article>`).join('')||`<p>${esc(L('empty'))}</p>`}</div>${room.can_post?`<form data-form="message">${reply?`<div>${esc(L('replying'))} ${button('cancel','cancel')}</div>`:''}<label>${esc(L('compose'))}<textarea name="body" rows="2" maxlength="4000" required></textarea></label><button class="btn btn-primary">${esc(L('send'))}</button></form>`:`<p>${esc(L(room.archived_at?'archive':'readonly'))}</p>`}`:''}</div>`;
 }
 async function load(reset=true){
   const data=await call('rooms');
   rooms=data.rooms||[];manager=data.canManage===true;
   current=rooms.find(x=>x.kind===tab&&x.id===current)?.id??rooms.find(x=>x.kind===tab)?.id??null;
   if(reset)messages=current?(await call('history',{roomId:current})).messages:[];
 }
 function alert(key){if(live())root.querySelector('[data-live-status]').textContent=L(key);}
 async function task(fn){if(busy)return;busy=true;try{await fn();}catch{alert('fail');}finally{busy=false;}}
 root.onclick=e=>{
  const b=e.target.closest('button[data-act]');if(!b)return;
  const {act,id}=b.dataset;
  task(async()=>{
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
      d.innerHTML=`<form method="dialog"><label>${esc(L('reason'))}<select>${L('reasons').split('|').map((x,i)=>`<option value="${reasons[i]}">${esc(x)}</option>`).join('')}</select></label><button value="cancel">${esc(L('cancel'))}</button><button value="submit">${esc(L('report'))}</button></form>`;
      root.append(d);
      const accept=await new Promise(resolve=>{d.addEventListener('close',()=>resolve(d.returnValue==='submit'),{once:true});d.showModal();});
      const reason=d.querySelector('select').value;d.remove();if(!accept)return;
      await call('report',{roomId:current,messageId:id,reason});status=L('done');
   }else if(act==='block'){if(!window.confirm(L('confirmBlock')))return;await call('block',{roomId:current,messageId:id});status=L('done');}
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
 draw();try{await load();draw();}catch{if(live()){status=L('unavailable');draw();}}
}
