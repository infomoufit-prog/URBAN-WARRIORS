import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {openDetail,toast,discardModalLayer} from '../ui/components.js';
import {eventStaffCopy as C} from '../i18n/event-staff-copy.js';
import {openTicketAccessReader} from './event-ticket-access-reader.js';
import {releaseReady} from '../core/release-readiness.js';
import {esc} from '../core/utils.js';
const opsRoles=['event_fight_registry','event_media_registry','event_coordination'];
const promoRoles=['giveaway_drafts','sponsor_drafts'];
const promoEnabled=()=>releaseReady('eventPromotionsP0')||releaseReady('eventPromotions2027');
const roleCodes=(allowed=false)=>['access_control','box_office','ticketing_manager',...(promoEnabled()&&allowed?promoRoles:[]),...(releaseReady('eventOps20235')?opsRoles:[])];
const make=(tag,txt='')=>{let e=document.createElement(tag);e.textContent=txt;return e};
const label=(txt,field)=>{const l=make('label',txt);l.append(field);return l};
const btn=(txt,fn)=>{const b=make('button',txt);b.type='button';b.className='btn btn-ghost';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn()}catch{toast(C('denied'),'error')}finally{b.disabled=false;}};return b};
export function openEventStaff20235(event=null){
 if(!releaseReady('eventStaff20235')||!state.session?.id||state.session.support_mode)return;
 const valid=captureCommerceContext(),eventId=event?.id||null,modal=openDetail({title: C(event?'team':'mine'),subtitle:event?.nombre||'',body:'<section data-event-staff></section>',width:'760px'});
 modal.discard=()=>discardModalLayer(modal.wrap);bindCommerceViewGuard(valid,modal);
 const host=modal.wrap.querySelector('[data-event-staff]');
 const current=()=>valid()&&host.isConnected;
 const call=async(action,p={},scope=eventId)=>{if(!current())throw Error();const v=await backend.globalWriteRpc('app_kx_event_staff_20235',{p_event:scope,p_action:action,p},current);if(!current())throw Error();return v};
 const link=()=>{const l=make('a',C('coord'));l.href='./event-workspace.html'+(eventId?'?event='+encodeURIComponent(eventId):'');return l};
 const dashboard=d=>'<p>'+esc(C('used'))+': '+esc(String(d?.used??0))+' · '+esc(C('free'))+': '+esc(String(d?.free_used??0))+'</p>';
 async function promotion(row,kind,item){
  const validPromo=()=>current()&&item.isConnected;
  const rpc=async(action,p={})=>{if(!validPromo())throw Error();const v=await backend.globalWriteRpc('app_kx_event_staff_promotion_20235',{p_event:row.event_id,p_kind:kind,p_action:action,p},validPromo);if(!validPromo())throw Error();return v};
  let data;try{data=await rpc('list')}catch{item.replaceChildren(make('p',C('draftNotEnabled')));return}
  item.replaceChildren(make('p',C('draftReview')));
  for(const d of data.drafts||[])item.append(make('p',d.title+' · '+C('draftSaved')));
  const title=make('input'),description=make('textarea'),instructions=make('textarea'),prize=make('input'),sponsor=make('select');title.maxLength=160;description.maxLength=3000;instructions.maxLength=6000;prize.maxLength=1200;
  if(kind==='giveaway'){const empty=make('option','—');empty.value='';sponsor.append(empty);}
  for(const d of data.sponsors||[]){const o=make('option',d.name);o.value=d.id;sponsor.append(o);}
  item.append(label(C('draftTitle'),title),label(C('draftDescription'),description),label(C('draftInstructions'),instructions),label(C('sponsorSelect'),sponsor));
  if(kind==='giveaway')item.append(label(C('draftPrize'),prize));
  const result=make('p');let request=crypto.randomUUID();
  item.append(btn(C('draftSave'),async()=>{if(title.value.trim().length<3||kind==='sponsor'&&!sponsor.value)throw Error();const res=await rpc('create',{request_id:request,title:title.value,description:description.value,instructions:instructions.value,prize:prize.value,sponsor_id:sponsor.value});if(res.id!==request||res.status!=='draft')throw Error();result.textContent=C('draftSaved');title.value='';description.value='';instructions.value='';prize.value='';request=crypto.randomUUID();}),result);
 }
 async function draw(){
  const data=await call(event?'list':'mine');if(!current())return;host.replaceChildren(make('p',C('restricted')),link(),make('p',C('unavailable')));
  if(event){
   if(releaseReady('eventOps20235'))host.append(btn(C('operationsReview'),async()=>{const m=await import('./event-ops-20235.js');if(current())await m.openEventOps20235({eventId,eventName:event.nombre,organizer:true,isLaunchCurrent:valid});}));
   const mail=make('input');mail.type='email';mail.maxLength=254;mail.required=true;
   const box=make('fieldset');box.append(make('legend',C('roles')));
   for(const r of roleCodes(data.promotions_allowed===true)){const check=make('input');check.type='checkbox';check.value=r;box.append(label(C(r),check));}
   const result=make('div');host.append(make('p',C('desc')),label(C('email'),mail),box,btn(C('invite'),async()=>{
    if(!mail.reportValidity())return;const roles=[...box.querySelectorAll('input:checked')].map(e=>e.value);if(!roles.length)throw Error();
    const res=await call('create',{email:mail.value,roles});if(!/^[a-f0-9]{64}$/.test(res.code||''))throw Error();
    const code=make('input');code.readOnly=true;code.value=res.code;result.replaceChildren(label(C('code'),code),btn(C('copy'),()=>{if(current())return navigator.clipboard.writeText(code.value)}),make('p',C('manualSend')));if(typeof navigator.share==='function')result.append(btn(C('shareCode'),async()=>{if(!current())return;try{await navigator.share({title:C('code'),text:code.value})}catch(e){if(e?.name!=='AbortError')throw e;}}));mail.value='';
   }),result);
   const members=new Map();
   for(const g of data.grants||[]){if(!g.active)continue;const row=members.get(g.actor)||{name:g.name,roles:[]};row.roles.push(g.role);members.set(g.actor,row);}
   for(const [actor,row] of members){const item=make('article');item.append(make('h3',row.name||''));const box=make('fieldset');box.append(make('legend',C('editRoles')));
    for(const r of [...new Set([...roleCodes(data.promotions_allowed===true),...row.roles])]){const check=make('input');check.type='checkbox';check.value=r;check.checked=row.roles.includes(r);check.disabled=!roleCodes(data.promotions_allowed===true).includes(r);box.append(label(C(r),check));}
    item.append(box,btn(C('saveRoles'),async()=>{const roles=[...box.querySelectorAll('input:checked')].map(e=>e.value);const res=await call('replace_roles',{actor,roles});if(res.ok!==true||JSON.stringify([...res.roles].sort())!==JSON.stringify([...roles].sort()))throw Error();await draw();}));host.append(item);
   }
   for(const g of data.legacy||[]){if(!g.active)continue;const item=make('p',(g.name||'')+' · '+C(g.role)+' · '+C('legacyNote'));item.append(btn(C('revoke'),async()=>{await call('revoke',{actor:g.actor,role:g.role});await draw()}));host.append(item);}
   host.append(make('h3',C('pending')));
   for(const i of data.invites||[]){if(i.redeemed_at||i.revoked_at||Date.parse(i.expires_at)<=Date.now())continue;const item=make('p',(i.roles||[]).map(r=>C(r)).join(' · '));item.append(btn(C('revoke'),async()=>{await call('revoke_invite',{id:i.id});await draw()}));host.append(item);}
  }else{
   const code=make('input');code.maxLength=64;code.autocomplete='off';const agree=make('input');agree.type='checkbox';
   host.append(label(C('code'),code),label(C('consent'),agree),btn(C('claim'),async()=>{if(!agree.checked||!/^[a-f0-9]{64}$/i.test(code.value.trim()))throw Error();await call('claim',{code:code.value.trim(),notice:'event-staff-v1'});await draw()}));
   if(!data.length)host.append(make('p',C('empty')));
   for(const row of data){const p=make('article');p.append(make('p',row.title+' · '+row.roles.map(r=>C(r)).join(' · ')));if(row.roles.some(r=>['access_control','ticketing_manager'].includes(r)))p.append(btn(C('access_control'),()=>openTicketAccessReader({eventId:row.event_id,eventName:row.title,dashboardHtml:dashboard,isLaunchCurrent:valid})));if(row.roles.some(r=>['box_office','ticketing_manager'].includes(r)))p.append(btn(C('sales'),async()=>{const d=await call('summary',{},row.event_id);p.append(make('p',C('used')+': '+String(d.used)+' · '+C('sales')+': '+String(d.paid)));}));for(const [role,kind] of [['giveaway_drafts','giveaway'],['sponsor_drafts','sponsor']])if(row.roles.includes(role)){if(!promoEnabled()||row.promotions_allowed!==true){p.append(make('p',C(role)+' · '+C('draftNotEnabled')));continue;}const panel=make('section');p.append(btn(C(role),()=>promotion(row,kind,panel)));p.append(panel);}if(releaseReady('eventOps20235')&&row.roles.some(r=>opsRoles.includes(r)))p.append(btn(C('operationsReview'),async()=>{const m=await import('./event-ops-20235.js');if(current())await m.openEventOps20235({eventId:row.event_id,eventName:row.title,roles:row.roles,isLaunchCurrent:valid});}));host.append(p);}
  }
 }
 void draw().catch(()=>{if(current())host.replaceChildren(make('p',C('denied')))});
}
