import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {releaseReady} from '../core/release-readiness.js';
import {esc} from '../core/utils.js';
import {openDetail} from './components.js';
import {promotionOwnerCopy as C} from '../i18n/event-promotions-owner-copy.js';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const promotionsDraftReady=()=>releaseReady('eventPromotions2027')||releaseReady('eventPromotionsP0');
export async function eventPromotionsCapability(eventId,valid){
 if(!promotionsDraftReady()||!uuid.test(eventId)||typeof valid!=='function'||!valid())return false;
 try{const r=await backend.globalReadRpc('app_kx_event_promotions_capability_v1',{p_event_id:eventId});return valid()&&r?.event_id===eventId&&r.allowed===true;}catch{return false;}
}
export async function openEventPromotionsOwner(){
 if(!releaseReady('eventPromotionsP0')||state.session?.platform_level!=='owner'||state.session?.support_mode)return;
 const context=captureCommerceContext({anchor:null});const current=()=>context()&&releaseReady('eventPromotionsP0')&&state.session?.platform_level==='owner';
 const modal=openDetail({title:C('title'),subtitle:C('scope'),width:'720px',body:'<form data-p0-find><label class="field"><span>'+esc(C('event'))+'</span><input name="event" required maxlength="36" autocomplete="off"></label><button class="btn btn-primary" type="submit">'+esc(C('lookup'))+'</button></form><p role="alert" tabindex="-1" data-p0-status></p><section data-p0-result></section>'});
 bindCommerceViewGuard(current,modal);const wrap=modal.wrap,valid=()=>current()&&wrap.isConnected;
 const find=wrap.querySelector('[data-p0-find]'),result=wrap.querySelector('[data-p0-result]'),status=wrap.querySelector('[data-p0-status]');
 let busy=false,uncertain=false;
 const notice=message=>{status.textContent=message;if(message)status.focus()};
 const failure=e=>String(e?.message||'').includes('OWNER_AAL2_REQUIRED')?C('mfa'):String(e?.message||'').includes('ENTITLEMENT_CONFLICT')?C('conflict'):String(e?.message||'').includes('EVENT_NOT_FOUND')?C('notFound'):C('unconfirmed');
 const disable=v=>{busy=v;wrap.querySelectorAll('button,input,textarea,select').forEach(x=>{x.disabled=v});};
 const read=async eventId=>{
  const data=await backend.globalReadRpc('app_kx_event_promotions_owner_status_v1',{p_event_id:eventId});
  if(!valid())return;
  if(data?.event_id!==eventId||!Number.isInteger(data.revision)||!Array.isArray(data.history))throw Error('READBACK_INVALID');
  render(data);
 };
 function render(data){
  if(!valid())return;const eventId=data.event_id;
  result.innerHTML='<section class="card"><h3>'+esc(data.name)+'</h3><p><code>'+esc(eventId)+'</code></p><p>'+esc(C('state'))+': <strong>'+esc(data.allowed?C('active'):C('inactive'))+'</strong></p><p>'+esc(C('expires'))+': '+esc(data.expires_at?new Date(data.expires_at).toLocaleString(): '—')+'</p><p>'+esc(C('scope'))+'</p></section>'+
  '<form data-p0-decide><label class="field"><span>'+esc(C('days'))+'</span><input name="days" type="number" min="1" max="365" step="1" value="30"></label><label class="field"><span>'+esc(C('reason'))+'</span><textarea name="reason" minlength="10" maxlength="500" required rows="3"></textarea></label><label class="field"><span><input type="checkbox" name="confirm" required> '+esc(C('confirm'))+'</span></label><div class="row-actions">'+(data.event_status!=='cancelado'?'<button type="submit" class="btn btn-primary" name="action" value="grant">'+esc(C('grant'))+'</button>':'')+(data.enabled?'<button type="submit" class="btn btn-ghost" name="action" value="revoke">'+esc(C('revoke'))+'</button>':'')+'</div></form><section class="card"><h3>'+esc(C('audit'))+'</h3>'+data.history.map(h=>'<p>'+esc(h.action==='grant'?C('grant'):C('revoke'))+' · '+esc(new Date(h.occurred_at).toLocaleString())+' · '+esc(h.reason)+'</p>').join('')+'</section>';
  result.querySelector('[data-p0-decide]').onsubmit=async e=>{
   e.preventDefault();if(!valid()||busy||uncertain)return;
   const action=e.submitter?.value,form=e.target,v=new FormData(form),reason=String(v.get('reason')||'').trim(),days=action==='grant'?Number(v.get('days')):null;
   if(!['grant','revoke'].includes(action)||!v.has('confirm')||reason.length<10||reason.length>500||(action==='grant'&&(!Number.isInteger(days)||days<1||days>365)))return;
   disable(true);notice('');
   try{const r=await backend.globalWriteRpc('app_kx_event_promotions_owner_decide_v1',{p_event_id:eventId,p_action:action,p_days:days,p_expected_revision:data.revision,p_reason:reason},valid);
    if(!valid())return;if(r?.ok!==true||r.event_id!==eventId||r.action!==action||r.revision!==data.revision+1)throw Error('READBACK_INVALID');
    await read(eventId);if(valid())notice(C('saved'));
   }catch(error){if(valid()){uncertain=true;notice(failure(error));result.replaceChildren();}}
   finally{if(valid())disable(false);}
  };
 }
 find.onsubmit=async e=>{e.preventDefault();if(!valid()||busy)return;const eventId=String(new FormData(find).get('event')||'').trim().toLowerCase();if(!uuid.test(eventId)){notice(C('uuid'));return;}disable(true);result.replaceChildren();notice('');try{await read(eventId);uncertain=false;}catch(error){if(valid())notice(failure(error));}finally{if(valid())disable(false);}};
}
