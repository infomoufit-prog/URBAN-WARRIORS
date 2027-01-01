import {state} from './state.js';
import {client} from './backend.js';
import {releaseReady} from './release-readiness.js';
import {arenaEventPortraitCopy as labels,arenaPortraitNoticeVersion as version,arenaPortraitNotice as notice} from '../i18n/arena-private-portrait-copy.js';
import {makeClubPortrait} from './club-card-portrait.js';
import {arenaRows} from '../ui/arena-board.js';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const actor=()=>state.session;
export const arenaPortraitGate=()=>releaseReady('arenaPrivatePortraitNext');
const holderGate=()=>arenaPortraitGate()||releaseReady('arenaPrivatePortraitWithdrawalsNext');
const staff=(s,c)=>Boolean(s?.id&&s.club_id===c&&!s.support_mode&&['direccion','secretaria'].includes(s.rol));
export const arenaPortraitStaffHint=c=>arenaPortraitGate()&&staff(actor(),c)?labels()[8]:'';
const holder=(s,c)=>Boolean(s?.id&&s.club_id===c&&!s.support_mode&&s.rol==='alumno');
const call=(name,args,current)=>client.request('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(args),assertCurrent:current,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',timeoutMs:8000});
const uploadCall=(args,current)=>client.request('/functions/v1/arena-event-portrait-next',{method:'POST',body:JSON.stringify(args),assertCurrent:current,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',timeoutMs:30000});
const jpeg=x=>{
 if(typeof x!=='string'||x.length<8||x.length>174764||!/^[A-Za-z0-9+/]+={0,2}$/.test(x))return '';
 try{const b=atob(x);return b.length>=4&&b.length<=131072&&b.charCodeAt(0)===255&&b.charCodeAt(1)===216&&b.charCodeAt(b.length-2)===255&&b.charCodeAt(b.length-1)===217?'data:image/jpeg;base64,'+x:'';}catch{return '';}
};
const events=['kombax-account-context-changed','kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed','hashchange','popstate','pagehide'];
// No persistent URL, cache, storage or public fallback. Photos are held only in this view.
export function privateArenaPortraitProjection({host,club,event,isCurrent,read=call}){
 let cache=new Map(),seq=0,dead=false,expiry=null,renderEpoch=0;
 const valid=()=>!dead&&host?.isConnected&&isCurrent()&&arenaPortraitGate()&&staff(actor(),club)&&uuid(club)&&uuid(event)&&!document.hidden;
 const strip=()=>{renderEpoch++;cache.clear();clearTimeout(expiry);expiry=null;for(const img of host?.querySelectorAll('.arena-side img')||[]){img.removeAttribute('src');const n=document.createElement('div');n.className='arena-initial';n.textContent=(img.parentElement?.querySelector('b')?.textContent||'').slice(0,2).toUpperCase();img.replaceWith(n);}};
 const invalidate=()=>{seq++;strip();};
 const changed=()=>{if(!valid())invalidate();};
 const contextChanged=e=>{if(e?.type==='pagehide'||!host?.isConnected||!isCurrent())dispose();else invalidate();};
 const observer=new MutationObserver(()=>{if(!host?.isConnected)dispose();});
 const dispose=()=>{if(dead)return;dead=true;observer.disconnect();invalidate();for(const ev of events)window.removeEventListener(ev,contextChanged);document.removeEventListener('visibilitychange',changed);};
 observer.observe(document.body,{childList:true,subtree:true});for(const ev of events)window.addEventListener(ev,contextChanged);document.addEventListener('visibilitychange',changed);
 async function project(fights,participants){
  const rows=arenaRows(fights,participants,true), ticket=++seq,started=Date.now();
  if(!valid()){strip();return rows;}
  // Exact registration identifiers only, never names. Unconfirmed/external excluded twice.
  const allowed=new Set(participants.filter(p=>p?.club_id===club&&p.evento_id===event&&p.estado==='confirmado'&&p.externo===false&&uuid(p.id)&&uuid(p.socio_id)).map(p=>p.id));
  const fightMap=new Map(fights.filter(f=>f?.club_id===club&&f.evento_id===event&&f.estado!=='cancelado').map(f=>[String(f.id),f]));
  const wanted=[...new Set([...fightMap.values()].flatMap(f=>[f.participante_a_id,f.participante_b_id]).filter(id=>allowed.has(id)))];
  if(wanted.length>120){strip();return rows;} // sanity cap, never request unbounded photos.
  const next=new Map();
  try{
   const batches=[];for(let i=0;i<wanted.length;i+=12){batches.push(wanted.slice(i,i+12));}
   await Promise.all(batches.map(async ids=>{
    const known=Object.fromEntries(ids.filter(id=>cache.has(id)).map(id=>[id,cache.get(id).revision]));
    const out=await read('kx_arena_portraits_read_next',{p_club:club,p_event:event,p_registrations:ids,p_known:known},()=>valid()&&ticket===seq);
    if(!valid()||ticket!==seq)throw Error('ARENA_PORTRAIT_UNAVAILABLE');
    if(out?.club!==club||out?.event!==event||!Array.isArray(out.rows)||out.rows.length>ids.length)throw Error('ARENA_PORTRAIT_UNAVAILABLE');
    for(const x of out.rows){
     if(!ids.includes(x?.registration)||!uuid(x.grant)||!uuid(x.revision)||next.has(x.registration))throw Error('ARENA_PORTRAIT_UNAVAILABLE');
     const prev=cache.get(x.registration),image=x.photo===null&&prev?.grant===x.grant&&prev?.revision===x.revision?prev.image:jpeg(x.photo);
     if(!image)throw Error('ARENA_PORTRAIT_UNAVAILABLE');
     next.set(x.registration,{grant:x.grant,revision:x.revision,image});
    }
   }));
   if(!valid()||ticket!==seq)return rows;
   const remaining=12000-(Date.now()-started);if(remaining<=0){invalidate();return rows;}
   clearTimeout(expiry);
   // New generation after a timeout/context invalidation causes actual Arena redraw.
   cache=next;expiry=setTimeout(()=>{if(!dead)invalidate();},remaining);
   for(const r of rows){const f=fightMap.get(r.id);if(!f)continue;for(const k of ['a','b']){const id=f['participante_'+k+'_id'],v=cache.get(id);if(v)r[k].photo=renderEpoch+':'+id+':'+v.revision;}}
   return rows;
  }catch{if(ticket===seq)strip();return rows;}
 }
 const photoUrl=key=>{if(!valid()||typeof key!=='string')return '';const [epoch,id,revision]=key.split(':');const v=cache.get(id);return epoch===String(renderEpoch)&&v?.revision===revision?v.image:'';};
 return {project,photoUrl,dispose};
}
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
export function mountArenaPortraitChoice(host,{club,event,registration,isCurrent,read=call,upload=uploadCall}){
 if(!host||!holderGate()||!holder(actor(),club)||![club,event,registration].every(uuid))return {dispose(){}};
 let dead=false,seq=0,busy=false,localPhoto='';
 const valid=()=>!dead&&!document.hidden&&host.isConnected&&isCurrent()&&holder(actor(),club)&&holderGate();
 const clear=()=>{localPhoto='';for(const img of host.querySelectorAll('img[data-arena-portrait-local]')){img.removeAttribute('src');img.remove();}for(const input of host.querySelectorAll('input[type=file]'))input.value='';};
 const contextChanged=()=>dispose();
 const visibility=()=>{seq++;clear();if(document.hidden){host.replaceChildren(status);status.textContent=L[6];}else if(!busy)void refresh();};
 const observer=new MutationObserver(()=>{if(!host.isConnected||!isCurrent())dispose();});
 const dispose=()=>{if(dead)return;dead=true;seq++;clear();observer.disconnect();for(const ev of events)window.removeEventListener(ev,contextChanged);document.removeEventListener('visibilitychange',visibility);host.replaceChildren();};
 observer.observe(document.body,{childList:true,subtree:true});for(const ev of events)window.addEventListener(ev,contextChanged);
 const L=labels(),status=el('p');status.setAttribute('role','status');
 const checkStatus=out=>out?.registration===registration&&out.version===version&&out.notice===notice&&[out.active,out.can_authorize,out.can_withdraw,out.can_upload,out.present].every(v=>typeof v==='boolean')&&(out.grant===null||uuid(out.grant))&&(out.revision===null||uuid(out.revision));
 const statusArgs={p_club:club,p_event:event,p_registration:registration};
 const refresh=async()=>{
  if(!valid()||busy)return;clear();const ticket=++seq;host.replaceChildren(status);status.textContent=L[6];
  let out;try{out=await read('kx_arena_portrait_choice_status_next',statusArgs,()=>valid()&&ticket===seq);}catch{if(valid())status.textContent=L[7];return;}
  if(!valid()||ticket!==seq)return;
  if(!checkStatus(out)){status.textContent=L[7];return;}
  if(!out.can_authorize&&!out.can_withdraw){host.replaceChildren();return;}
  const heading=el('strong',L[0]),description=el('p',L[1]),actions=el('div');actions.className='row-actions';
  status.textContent=out.active?(out.present?L[12]:L[11]):L[5];host.replaceChildren(heading,description,status,actions);
  const choice=(authorize)=>{
   const label=el('label'),check=el('input');check.type='checkbox';label.append(check,document.createTextNode(' '+L[authorize?2:3]));
   const button=el('button',L[authorize?2:3]);button.type='button';button.className='btn btn-ghost';button.disabled=true;
   check.onchange=()=>{button.disabled=!check.checked;};
   button.onclick=async()=>{if(!valid()||busy||!check.checked||(authorize&&!arenaPortraitGate()))return;busy=true;button.disabled=true;const writeTicket=++seq;
    try{const data=await read('kx_arena_portrait_choice_next',{...statusArgs,p_expected:out.grant,p_revision:authorize?out.revision:null,p_authorize:authorize,p_confirm:true,p_notice_version:version,p_choice_revision:authorize?out.choice_revision:null},()=>valid()&&writeTicket===seq);if(!valid()||writeTicket!==seq)return;if(data?.registration!==registration||data.active!==authorize)throw Error();}catch{if(valid())status.textContent=L[7];}finally{busy=false;if(valid())void refresh();}
   };actions.append(label,button);
  };
  if(arenaPortraitGate()&&out.can_authorize&&!out.active&&typeof out.choice_revision==='string'&&/^[a-f0-9]{64}$/.test(out.choice_revision))choice(true);
  if(arenaPortraitGate()&&out.active&&out.can_upload&&uuid(out.grant)){
   const box=el('div'),label=el('label',L[9]),input=el('input'),preview=el('div'),submit=el('button',L[out.present?15:10]);box.dataset.arenaPortraitUpload='';input.type='file';input.accept='image/jpeg,image/png,image/webp';label.append(input);submit.type='button';submit.className='btn btn-primary';submit.disabled=true;
   box.append(label,preview,submit);host.insertBefore(box,actions);
   input.onchange=async()=>{if(!valid()||busy)return;const file=input.files?.[0];clear();preview.replaceChildren();submit.disabled=true;if(!file)return;const cropTicket=++seq;busy=true;status.textContent=L[14];
    try{const data=await makeClubPortrait(file,()=>valid()&&cropTicket===seq);if(!valid()||cropTicket!==seq)return;localPhoto=data;const image=el('img');image.dataset.arenaPortraitLocal='';image.alt=L[13];image.style.cssText='max-width:160px;width:100%;height:auto;display:block;margin:8px 0';image.src=localPhoto;preview.append(image,el('small',L[13]));status.textContent=L[13];submit.disabled=false;}catch{if(valid())status.textContent=L[7];}finally{busy=false;input.value='';}
   };
   submit.onclick=async()=>{if(!valid()||busy||!localPhoto||!arenaPortraitGate())return;busy=true;submit.disabled=true;input.disabled=true;const writeTicket=++seq,requestId=crypto.randomUUID();
    try{const result=await upload({club,event,registration,grant:out.grant,expectedRevision:out.revision,requestId,noticeVersion:version,jpeg:localPhoto.split(',')[1]},()=>valid()&&writeTicket===seq);
     if(!valid()||writeTicket!==seq)return;
     if(result?.ok!==true||result.registration!==registration||result.grant!==out.grant||!uuid(result.revision))throw Error();
     const fresh=await read('kx_arena_portrait_choice_status_next',statusArgs,()=>valid()&&writeTicket===seq);
     if(!valid()||writeTicket!==seq)return;if(!checkStatus(fresh)||fresh.grant!==out.grant||fresh.revision!==result.revision||fresh.present!==true)throw Error();
     status.textContent=L[12];
    }catch{if(valid())status.textContent=L[7];}finally{busy=false;clear();if(valid())void refresh();}
   };
  }
  if(out.can_withdraw&&uuid(out.grant))choice(false);
  const retry=el('button',L[6]);retry.type='button';retry.className='btn btn-ghost';retry.onclick=()=>void refresh();actions.append(retry);
 };
 document.addEventListener('visibilitychange',visibility);void refresh();return {dispose};
}
