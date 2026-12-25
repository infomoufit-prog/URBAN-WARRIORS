import {backend} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {openDetail,confirmDialog,closeModal,toast} from '../ui/components.js';
import {esc} from '../core/utils.js';
import {eventClubRegistrationCopy as T} from '../i18n/event-club-registration-copy.js';

export const eventClubRegistrationAvailable=()=>releaseReady('eventClubRegistrationWithdrawals');
const allowNew=()=>eventClubRegistrationAvailable()&&releaseReady('eventClubRegistration');
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
export async function openEventClubRegistration({eventId=null,subjectType,subjectId,isCurrent=()=>false}={}){
 const current=()=>eventClubRegistrationAvailable()&&isCurrent();
 if(!current()||!uuid(subjectId)||!['club','competidor'].includes(subjectType)||eventId&&!uuid(eventId))return;
 const initial=eventId;let data=null,busy=false,error='',modal;
 const rpc=(action,payload={},target=eventId)=>backend[['index','state'].includes(action)?'globalReadRpc':'globalWriteRpc']('app_kx_event_club_registration_v1',{p_event_id:target,p_subject_type:subjectType,p_subject_id:subjectId,p_action:action,p_payload:payload});
 const exact=r=>r?.subject_type===subjectType&&r.subject_id===subjectId&&typeof r.enabled==='boolean'&&Array.isArray(r.items);
 const stateExact=r=>exact(r)&&r.event_id===eventId&&Array.isArray(r.candidates)&&r.candidates.every(x=>uuid(x.license_id)&&hash(x.source_version)&&Number.isFinite(x.weight_min)&&Number.isFinite(x.weight_max))&&r.items.every(x=>uuid(x.id)&&Number.isInteger(x.revision)&&['pending','registered','consent_withdrawn','withdrawn','rejected','cancelled'].includes(x.status)&&['confirm','reject','withdraw','cancel'].every(a=>typeof x['can_'+a]==='boolean'));
 async function read(){if(!current()||busy)return;busy=true;try{const r=await rpc(eventId?'state':'index',{withdrawals_only:!allowNew()});if(!current())return;if(eventId?!stateExact(r):!exact(r)||r.items.some(x=>!uuid(x.event_id)))throw Error('scope');data=r;error='';}catch{error=T('error');data=null;}finally{busy=false;if(current())draw();}}
 function draw(){if(!current())return;const full=allowNew()&&data?.enabled;
  const btn=(a,label,i='')=>`<button class="btn btn-ghost btn-sm" data-cr-action="${a}" data-cr-i="${i}">${esc(T(label))}</button>`;
  const body=!data?`<p>${esc(error||T('refresh'))}</p>`:!eventId?`${data.items.map((r,i)=>`<article><strong>${esc(full?r.event_name:T('disabled'))}</strong>${btn('open','open',i)}</article>`).join('')||esc(T('none'))}`:`
    ${!full?`<p>${esc(T('disabled'))}</p>`:''}
    ${full&&subjectType==='club'?data.candidates.map((r,i)=>`<article><strong>${esc(r.name)}</strong><small>${esc(r.discipline)} · ${esc(r.category)} · ${esc(T('range'))}: ${esc(r.weight_min)}–${esc(r.weight_max)} kg</small><label>${esc(T('weight'))}<input type="number" step=".01" min="${r.weight_min}" max="${r.weight_max}" data-cr-weight="${i}"></label>${btn('propose','propose',i)}</article>`).join(''):''}
    ${data.items.map((r,i)=>`<article><strong>${esc(full?r.name||r.event_name||T(r.status):T(r.status))}</strong><small>${esc(full?[r.club_name,r.federation_name,r.discipline,r.category,r.declared_weight==null?'':r.declared_weight+' kg'].filter(Boolean).join(' · '):'')} · ${esc(T(r.status))}</small>${r.status==='registered'?`<small>${esc(T('registrationPending'))}</small>`:''}<div class="row-actions">${full&&r.can_confirm?btn('confirm','confirm',i):''}${r.can_reject?btn('reject','reject',i):''}${r.can_cancel?btn('cancel','cancel',i):''}${r.can_withdraw?btn('withdraw','withdraw',i):''}</div></article>`).join('')||(!data.candidates.length?esc(T('none')):'')}`;
  if(modal?.wrap.isConnected)modal.close();modal=openDetail({title:T('title'),subtitle:full?T('privacy'):T('disabled'),body:`<div class="kx-fed-table">${body}</div><div class="row-actions">${eventId&&!initial?btn('back','back'):''}${btn('refresh','refresh')}</div>`});
  modal.wrap.querySelectorAll('[data-cr-action]').forEach(b=>b.onclick=async()=>{if(!current()||busy||!modal.wrap.isConnected)return;const a=b.dataset.crAction,i=Number(b.dataset.crI);if(a==='refresh')return read();if(a==='back'){eventId=null;return read();}if(a==='open'){eventId=data.items[i]?.event_id;return read();}
    let p={request_id:crypto.randomUUID()},name='',summary='';const isNew=['propose','confirm'].includes(a);
    if(isNew&&(!allowNew()||!data?.enabled))return;
    if(a==='propose'){const r=data.candidates[i],weight=Number(modal.wrap.querySelector('[data-cr-weight="'+i+'"]')?.value);if(!r||!Number.isFinite(weight)||weight<r.weight_min||weight>r.weight_max)return toast(T('error'),'error');p={...p,license_id:r.license_id,source_version:r.source_version,declared_weight:weight};name=r.name;summary=T('confirmClub')+' · '+[r.discipline,r.category,weight+' kg'].join(' · ');}
    else{const r=data.items[i];if(!r?.['can_'+a])return;p={...p,proposal_id:r.id,expected_revision:r.revision};if(a==='confirm'){if(!hash(r.scope_version))return;p.scope_version=r.scope_version;}else p.withdrawals_only=!allowNew();name=full?[r.event_name,r.club_name,r.federation_name].filter(Boolean).join(' · '):T(r.status);summary=T(a==='confirm'?'confirmHolder':'confirmRemove')+(a==='confirm'?' · '+[r.discipline,r.category,r.declared_weight+' kg'].join(' · '):'');}
    closeModal();confirmDialog(T(a),summary+' · '+name,async()=>{if(!current()||isNew&&!allowNew())throw Error('KOMBAX_CONTEXT_CHANGED');const r=await rpc(a,p);if(!current())return;if(!stateExact(r)||r.receipt?.request_id!==p.request_id||r.receipt?.operation!==a||!uuid(r.receipt?.proposal_id)||p.proposal_id&&(r.receipt.proposal_id!==p.proposal_id||r.receipt.revision!==p.expected_revision+1))throw Error(T('error'));const checked=await rpc('state',{withdrawals_only:!allowNew()});if(!current())return;const expected={propose:'pending',confirm:'registered',reject:'rejected',withdraw:'withdrawn',cancel:'cancelled'}[a];if(!stateExact(checked))throw Error(T('error'));const verified=checked.items.find(x=>x.id===r.receipt.proposal_id&&x.revision===r.receipt.revision&&(x.status===expected||a==='withdraw'&&x.status==='consent_withdrawn'));if(!verified)throw Error(T('error'));toast(T(verified.status==='consent_withdrawn'?'consent_withdrawn':'success'));},{confirmText:T(a),danger:!isNew});
  });
 }
 await read();
}
