import {backend} from '../core/backend.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {openDetail,toast,discardModalLayer} from '../ui/components.js';
import {eventOpsCopy as C} from '../i18n/event-ops-copy.js';
const el=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e};
const label=(txt,field)=>{const l=el('label',txt);l.style.display='block';l.append(field);field.style.maxWidth='100%';return l};
const roles={fight:'event_fight_registry',coord:'event_coordination',media:'event_media_registry'};
export async function openEventOps20235({eventId,eventName,isLaunchCurrent=()=>true}){
 const valid=captureCommerceContext(), modal=openDetail({title:C('title'),subtitle:eventName,body:'<section data-event-ops></section>',width:'760px'});
 modal.discard=()=>discardModalLayer(modal.wrap);bindCommerceViewGuard(valid,modal);
 const host=modal.wrap.querySelector('[data-event-ops]');
 const current=()=>valid()&&isLaunchCurrent()&&host.isConnected;
 const call=async(action,p={})=>{if(!current())throw Error();const v=await backend.globalWriteRpc('app_kx_event_ops_20235',{p_event:eventId,p_action:action,p},current);if(!current())throw Error();return v};
 const btn=(txt,fn)=>{const b=el('button',txt);b.type='button';b.className='btn btn-ghost';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn()}catch{if(current())toast(C('error'),'error')}finally{b.disabled=false;}};return b};
 const path=id=>eventId+'/'+id;
 async function draw(){
  const data=await call('list');host.replaceChildren(el('p',C('notice')));
  const names=new Map((data.registrations||[]).map(r=>[r.id,r.name]));
  for(const n of data.notes||[]){
   const row=el('article');row.style.overflowWrap='anywhere';row.append(el('h3',n.title),el('p',C(n.kind)+' · '+C(n.status)),el('p',n.note));
   if(n.kind==='fight')row.append(el('p',(names.get(n.participant_a)||C('unavailable'))+' / '+(names.get(n.participant_b)||C('unavailable'))));
   if(n.kind==='media'&&['submitted','reviewed','rejected'].includes(n.status))row.append(btn(C('download'),async()=>{const blob=await backend.download('kx-event-ops-private',path(n.id),30);if(!current())return;const u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download='event-'+n.id+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/webm':'webm'}[n.mime]||'bin');a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}));
   if(n.kind==='media'&&n.status==='reserved')row.append(btn(C('retry'),async()=>{const res=await call('finalize',{id:n.id});if(res.status!=='submitted')throw Error();await draw()}));
   if(n.kind==='media'&&n.status==='reserved'&&Date.now()-Date.parse(n.created_at)>=3600000)row.append(btn(C('cancel'),async()=>{if(!window.confirm(C('confirm')))return;const res=await call('cancel_reservation',{id:n.id});if(res.status!=='cancelled')throw Error();await draw()}));
   if(data.organizer&&n.status==='submitted')for(const decision of ['reviewed','rejected'])row.append(btn(C(decision),async()=>{if(!window.confirm(C('confirm')))return;const res=await call('review',{id:n.id,decision});if(res.status!==decision)throw Error();await draw()}));
   host.append(row);
  }
  for(const [kind,role] of Object.entries(roles)){
   if(!data.roles.includes(role))continue;
   const box=el('fieldset');box.style.minWidth='0';box.append(el('legend',C(kind)));
   const title=el('input');title.maxLength=160;const note=el('textarea');note.maxLength=2000;
   box.append(label(C('subject'),title),label(C('note'),note));
   const selects=[];
   if(kind==='fight'){
    if(names.size<2){box.append(el('p',C('noFighters')));host.append(box);continue}
    for(let i=0;i<2;i++){const sel=el('select');const empty=el('option','—');empty.value='';sel.append(empty);for(const [id,name]of names){const o=el('option',name);o.value=id;sel.append(o)}selects.push(sel);box.append(label(C('fighter')+' '+(i+1),sel));}
   }
   const file=el('input');file.type='file';file.accept='image/jpeg,image/png,image/webp,video/mp4,video/webm';if(kind==='media')box.append(label(C('image'),file));
   let id=crypto.randomUUID();
   box.append(btn(C('submit'),async()=>{
    if(title.value.trim().length<3)throw Error();
    const p={id,kind,title:title.value,note:note.value};
    if(kind==='fight'){p.participant_a=selects[0].value;p.participant_b=selects[1].value;if(!p.participant_a||!p.participant_b||p.participant_a===p.participant_b)throw Error()}
    const f=file.files?.[0];
    if(kind==='media'){if(!f||!['image/jpeg','image/png','image/webp','video/mp4','video/webm'].includes(f.type)||f.size>10485760)throw Error();p.mime=f.type;p.bytes=f.size}
    const res=await call('create',p);if(res.id!==id)throw Error();
    if(kind==='media'&&res.status==='reserved'){
     try{await backend.upload('kx-event-ops-private',path(id),f,false,current)}catch{ /* an earlier upload may have succeeded; exact metadata verification below */ }
     const out=await call('finalize',{id});if(out.status!=='submitted')throw Error()
    }else if(res.status!=='submitted')throw Error();
    toast(C('submitted'),'success');await draw();
   }));
   host.append(box);
  }
 }
 try{await draw()}catch{if(current())host.replaceChildren(el('p',C('error')))}
}
