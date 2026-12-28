import {backend} from '../core/backend.js';
import {optimizeImage} from '../core/media.js';
import {accountContextChanged} from '../core/account-context.js';
import {state} from '../core/state.js';
import {releaseReady} from '../core/release-readiness.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {clubEventCoverCopy as C} from '../i18n/club-event-cover-copy.js';
const bucket='kx-club-event-covers', uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const el=(tag,txt='')=>{const e=document.createElement(tag);e.textContent=txt;return e};
const allowed=()=>releaseReady('clubEventCover20235')&&state.session?.club_id&&state.session?.id&&!state.session.support_mode;
const matches=(path,c,e)=>typeof path==='string'&&path.startsWith(c+'/'+e+'/')&&uuid.test(path.split('/')[2])&&path.split('/').length===3;
const hostOwners=new WeakMap();
function clearOnContext(hosts,valid){const ticket={};for(const h of hosts)hostOwners.set(h,ticket);const owns=h=>hostOwners.get(h)===ticket;const events=[accountContextChanged,'kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed','hashchange','popstate'];let observer;const cleanup=()=>{events.forEach(e=>window.removeEventListener(e,check));observer?.disconnect()};const check=()=>{if(!valid()){hosts.filter(owns).forEach(h=>h.replaceChildren());cleanup()}else if(!hosts.some(h=>owns(h)&&h.isConnected))cleanup()};events.forEach(e=>window.addEventListener(e,check));observer=new MutationObserver(check);observer.observe(document.body,{childList:true,subtree:true});return owns}
const linked=/^[0-9a-f-]{36}\/events\/[0-9a-f-]{36}\/cartel-[0-9]+-[0-9a-zA-Z-]+\.(jpg|png|webp)$/;
async function show(host,data,c,e,current,{small=false}={}){
 let src;
 if(matches(data?.private_path,c,e))src=await backend.signedUrl(bucket,data.private_path,60);
 else if(linked.test(data?.linked_path||''))src=backend.publicUrl('kombax-public-media',data.linked_path);
 if(!current())return;host.replaceChildren();
 if(!src)return;
 const img=el('img');img.alt=C('title');img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
 img.style.cssText='display:block;width:100%;max-width:100%;height:auto;object-fit:contain;max-height:'+(small?'120px':'440px')+';background:#10141c;border-radius:12px';
 img.onerror=()=>{if(current())img.replaceWith(el('p',C('error')))};
 img.src=src;host.append(img);
}
export async function mountClubEventCover20235(host,eventId,{manage=false}={}){
 if(!host||!allowed()||!uuid.test(eventId))return;const c=state.session.club_id,valid=captureCommerceContext(),owns=clearOnContext([host],valid),current=()=>valid()&&owns(host)&&host.isConnected;
 const call=async(action,p={})=>{if(!current())throw Error();const v=await backend.globalWriteRpc('app_kx_club_event_cover_20235',{p_club:c,p_event:eventId,p_action:action,p},current);if(!current())throw Error();return v};
 const load=async()=>{const rows=await backend.globalReadRpc('app_kx_club_event_cover_list_20235',{p_club:c,p_events:[eventId]});return rows.find(x=>x.event_id===eventId)};
 const draw=async(data)=>{
  if(!current()||!data)return;host.replaceChildren();const imageArea=el('div');host.append(imageArea);
  await show(imageArea,data,c,eventId,current);
  if(!current()||!manage||!data.can_manage)return;
  host.classList.add('event-panel');
  host.append(el('h3',C('title')),el('p',C('notice')));
  const result=el('p');result.setAttribute('role','status');
  const btn=(txt,fn)=>{const b=el('button',txt);b.type='button';b.className='btn btn-ghost';b.onclick=async()=>{if(b.disabled)return;for(const x of host.querySelectorAll('button,input'))x.disabled=true;try{await fn()}catch{if(current())result.textContent=C('error')}finally{for(const x of host.querySelectorAll('button,input'))x.disabled=false}};return b};
  const label=el('label',C('file')),file=el('input');file.type='file';file.accept='image/jpeg,image/png,image/webp';file.style.maxWidth='100%';label.style.display='block';label.append(file);
  let request=null,selectedFile,prepared;
  const actions=el('div');actions.className='row-actions';actions.style.flexWrap='wrap';
  actions.append(btn(C('save'),async()=>{const f=file.files?.[0];if(!f||!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size<1||f.size>5242880)throw Error();
   if(selectedFile!==f){prepared=(await optimizeImage(f,{maxEdge:1920,maxBytes:5242880,forceReencode:true})).file;if(!current())return;request=crypto.randomUUID();selectedFile=f}
   const r=await call('reserve',{id:request,mime:prepared.type,bytes:prepared.size});if(r.id!==request||!matches(r.path,c,eventId))throw Error();
   if(r.status==='reserved')try{await backend.upload(bucket,r.path,prepared,false,current)}catch{/* exact metadata checked by finalize */}
   const saved=await call('finalize',{id:request});if(saved.private_path!==r.path||saved.mode!=='private')throw Error();
   await draw(saved);
  }));
  if(data.linked_available)actions.append(btn(C('linked'),async()=>{if(!window.confirm(C('confirmLink')))return;const saved=await call('linked');if(saved.mode!=='linked'||!saved.linked_path)throw Error();await draw(saved)}));
  if(data.mode!=='none')actions.append(btn(C('remove'),async()=>{if(!window.confirm(C('confirmRemove')))return;const saved=await call('none');if(saved.mode!=='none')throw Error();await draw(saved)}));
  if(data.retired_paths?.length)actions.append(btn(C('clean'),async()=>{if(!window.confirm(C('confirmClean')))return;for(const p of data.retired_paths){if(!current()||!matches(p,c,eventId))throw Error();await backend.remove(bucket,p,current)}await draw(await load())}));
  for(const pending of data.pending||[]){if(!uuid.test(pending.id))continue;if(pending.has_upload)actions.append(btn(C('retry'),async()=>await draw(await call('finalize',{id:pending.id}))));if(Date.now()-Date.parse(pending.created_at)>3600000)actions.append(btn(C('cancel'),async()=>{if(window.confirm(C('confirmClean')))await draw(await call('cancel_pending',{id:pending.id}))}));}
  host.append(label,actions,result);
 };
 try{await draw(await load())}catch{if(current()&&manage)host.textContent=C('error')}
}
export async function mountClubEventCoverCards20235(nodes){
 if(!allowed())return;const c=state.session.club_id,valid=captureCommerceContext(),hosts=[...nodes].filter(n=>uuid.test(n.dataset.clubEventCoverCard));
 const owns=clearOnContext(hosts,valid);
 for(let i=0;i<hosts.length;i+=40){const slice=hosts.slice(i,i+40);if(!valid())return;try{
 const rows=await backend.globalReadRpc('app_kx_club_event_cover_list_20235',{p_club:c,p_events:slice.map(n=>n.dataset.clubEventCoverCard)});if(!valid())return;
 const map=new Map(rows.map(x=>[x.event_id,x]));for(const host of slice){const id=host.dataset.clubEventCoverCard,d=map.get(id);if(d)void show(host,d,c,id,()=>valid()&&owns(host)&&host.isConnected,{small:true}).catch(()=>{})}
 }catch{/* existing cards remain readable */}}
}
