import {notice,copy,staffHints} from '../i18n/arena-private-portrait-copy.js';
import {state} from './state.js';
import {client} from './backend.js';
import {releaseReady} from './release-readiness.js';
import {getLocale} from '../i18n/index.js';
import {arenaRows} from '../ui/arena-board.js';
const version='arena-internal-staff-portrait-v1';
const labels=()=>copy[getLocale()]||copy.en;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const actor=()=>state.session;
export const arenaPortraitGate=()=>releaseReady('arenaPrivatePortraitNext');
const holderGate=()=>arenaPortraitGate()||releaseReady('arenaPrivatePortraitWithdrawalsNext');
const staff=(s,c)=>Boolean(s?.id&&s.club_id===c&&!s.support_mode&&['direccion','secretaria'].includes(s.rol));
export const arenaPortraitStaffHint=c=>arenaPortraitGate()&&staff(actor(),c)?(staffHints[getLocale()]||staffHints.en):'';
const holder=(s,c)=>Boolean(s?.id&&s.club_id===c&&!s.support_mode&&s.rol==='alumno');
const call=(name,args,current)=>client.request('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(args),assertCurrent:current,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',timeoutMs:8000});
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
    const known=Object.fromEntries(ids.filter(id=>cache.has(id)).map(id=>[id,cache.get(id).grant]));
    const out=await read('kx_arena_portraits_read_next',{p_club:club,p_event:event,p_registrations:ids,p_known:known},()=>valid()&&ticket===seq);
    if(!valid()||ticket!==seq)throw Error('ARENA_PORTRAIT_UNAVAILABLE');
    if(out?.club!==club||out?.event!==event||!Array.isArray(out.rows)||out.rows.length>ids.length)throw Error('ARENA_PORTRAIT_UNAVAILABLE');
    for(const x of out.rows){
     if(!ids.includes(x?.registration)||!uuid(x.grant)||next.has(x.registration))throw Error('ARENA_PORTRAIT_UNAVAILABLE');
     const prev=cache.get(x.registration),image=x.photo===null&&prev?.grant===x.grant?prev.image:jpeg(x.photo);
     if(!image)throw Error('ARENA_PORTRAIT_UNAVAILABLE');
     next.set(x.registration,{grant:x.grant,image});
    }
   }));
   if(!valid()||ticket!==seq)return rows;
   const remaining=12000-(Date.now()-started);if(remaining<=0){invalidate();return rows;}
   clearTimeout(expiry);
   // New generation after a timeout/context invalidation causes actual Arena redraw.
   cache=next;expiry=setTimeout(()=>{if(!dead)invalidate();},remaining);
   for(const r of rows){const f=fightMap.get(r.id);if(!f)continue;for(const k of ['a','b']){const id=f['participante_'+k+'_id'],v=cache.get(id);if(v)r[k].photo=renderEpoch+':'+id+':'+v.grant;}}
   return rows;
  }catch{if(ticket===seq)strip();return rows;}
 }
 const photoUrl=key=>{if(!valid()||typeof key!=='string')return '';const [epoch,id,grant]=key.split(':');const v=cache.get(id);return epoch===String(renderEpoch)&&v?.grant===grant?v.image:'';};
 return {project,photoUrl,dispose};
}
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
export function mountArenaPortraitChoice(host,{club,event,registration,isCurrent,read=call}){
 if(!host||!holderGate()||!holder(actor(),club)||![club,event,registration].every(uuid))return {dispose(){}};
 let dead=false,seq=0,busy=false;
 const valid=()=>!dead&&host.isConnected&&isCurrent()&&holder(actor(),club)&&holderGate();
 const dispose=()=>{dead=true;seq++;host.replaceChildren();};
 const L=labels(),status=el('p');status.setAttribute('role','status');
 const refresh=async()=>{
  if(!valid()||busy)return;const ticket=++seq;host.replaceChildren(status);status.textContent=L[6];
  let out;try{out=await read('kx_arena_portrait_choice_status_next',{p_club:club,p_event:event,p_registration:registration},()=>valid()&&ticket===seq);}catch{if(valid())status.textContent=L[7];return;}
  if(!valid()||ticket!==seq)return;
  if(out?.registration!==registration||out.version!==version||out.notice!==notice||![out.active,out.can_authorize,out.can_withdraw].every(v=>typeof v==='boolean')||(out.grant!==null&&!uuid(out.grant))){status.textContent=L[7];return;}
  if(!out.can_authorize&&!out.can_withdraw){host.replaceChildren();return;}
  const heading=el('strong',L[0]),description=el('p',L[1]),actions=el('div');actions.className='row-actions';
  status.textContent=out.active?L[4]:L[5];host.replaceChildren(heading,description,status,actions);
  const choice=(authorize)=>{
   const label=el('label'),check=el('input');check.type='checkbox';label.append(check,document.createTextNode(' '+L[authorize?2:3]));
   const button=el('button',L[authorize?2:3]);button.type='button';button.className='btn btn-ghost';button.disabled=true;
   check.onchange=()=>{button.disabled=!check.checked;};
   button.onclick=async()=>{if(!valid()||busy||!check.checked||(authorize&&!arenaPortraitGate()))return;busy=true;button.disabled=true;const writeTicket=++seq;
    try{const data=await read('kx_arena_portrait_choice_next',{p_club:club,p_event:event,p_registration:registration,p_expected:out.grant,p_revision:authorize?out.revision:null,p_authorize:authorize,p_confirm:true,p_notice_version:version,p_choice_revision:authorize?out.choice_revision:null},()=>valid()&&writeTicket===seq);if(!valid()||writeTicket!==seq)return;if(data?.registration!==registration||data.active!==authorize)throw Error();}catch{if(valid())status.textContent=L[7];}finally{busy=false;if(valid())void refresh();}
   };actions.append(label,button);
  };
  if(arenaPortraitGate()&&out.can_authorize&&!out.active&&uuid(out.revision)&&typeof out.choice_revision==='string'&&/^[a-f0-9]{64}$/.test(out.choice_revision))choice(true);
  if(out.can_withdraw&&uuid(out.grant))choice(false);
  const retry=el('button',L[6]);retry.type='button';retry.className='btn btn-ghost';retry.onclick=()=>void refresh();actions.append(retry);
 };
 void refresh();return {dispose};
}
