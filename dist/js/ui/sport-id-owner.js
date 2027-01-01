import {releaseReady} from '../core/release-readiness.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {esc,humanError} from '../core/utils.js';
import {t} from '../i18n/index.js';
import {openForm,toast} from './components.js';
import {sportIdCopy as C,sportIdRoleLabel,sportIdTierName,sportIdUuid} from '../core/sport-id-model.js';
const decisionCopy={approve:'ownerApprove',reject:'ownerReject',downgrade:'ownerDowngrade',revoke:'ownerRevoke'};
const date=v=>String(v||'').slice(0,10)||'—';
export async function mountSportIdOwner(root){
 if(!root?.isConnected||state.session?.platform_admin!==true)return;
 const ownerId=state.session.id,live=()=>root.isConnected&&state.session?.id===ownerId&&state.session?.platform_admin===true;
 let filter='pending',level='',query='',offset=0,serial=0;const limit=30;
 root.innerHTML=`<p class="muted">${esc(C('ownerIntro'))}</p><form class="kx-platform-search"><select name="filter" aria-label="${esc(C('ownerCurrent'))}"><option value="pending">${esc(t('common.states.pending'))}</option><option value="active">${esc(t('common.states.active'))}</option><option value="revoked">${esc(C('ownerRevoked'))}</option><option value="all">${esc(C('ownerAll'))}</option></select><select name="level" aria-label="${esc(C('ownerLevelFilter'))}"><option value="">${esc(C('ownerAllLevels'))}</option><option value="sport">${esc(sportIdTierName('sport'))}</option><option value="advanced">${esc(sportIdTierName('advanced'))}</option><option value="pro">${esc(sportIdTierName('pro'))}</option></select><input name="query" type="search" maxlength="100" aria-label="${esc(t('common.actions.search'))}"><button type="submit" class="btn btn-ghost">${esc(t('common.actions.search'))}</button></form><div data-sid-owner-status role="status" aria-live="polite"></div><div class="kx-platform-review-list" data-sid-owner-list></div><div class="row-actions"><button type="button" class="btn btn-ghost" data-sid-prev disabled>${esc(C('ownerPrevious'))}</button><button type="button" class="btn btn-ghost" data-sid-next disabled>${esc(C('ownerNext'))}</button></div>`;
 const form=root.querySelector('form'),status=root.querySelector('[data-sid-owner-status]'),list=root.querySelector('[data-sid-owner-list]'),prev=root.querySelector('[data-sid-prev]'),next=root.querySelector('[data-sid-next]');
 const action=(d,id)=>`<button type="button" class="btn ${d==='revoke'?'btn-danger':d==='approve'?'btn-primary':'btn-ghost'} btn-sm" data-sid-decision="${d}" data-sid-card="${esc(id)}">${esc(C(decisionCopy[d]))}</button>`;
 async function load(){
  const n=++serial;prev.disabled=next.disabled=true;list.textContent='';status.textContent=t('common.states.loading');
  try{
   const result=await backend.globalReadRpc('kx_sport_id_owner_queue_v1',{p_limit:limit,p_offset:offset,p_filter:level?filter+':'+level:filter,p_query:query});
   if(!live()||n!==serial)return;
   const rows=Array.isArray(result?.items)?result.items:[];
   status.textContent=rows.length?String(offset+1)+'–'+String(offset+rows.length):t('common.states.empty');
   list.innerHTML=rows.filter(c=>sportIdUuid(c.id)).map(c=>{
    const active=c.state==='active',expired=Date.parse(c.expires_at)<=Date.now(),pending=active&&!expired&&c.tier!==c.requested_tier;
    const history=Array.isArray(c.reviews)?c.reviews:[];
    return `<article><div><strong>${esc(c.name)}</strong><small>${esc(sportIdRoleLabel(c.role))} · ${esc(c.profile_verified?t('common.states.verified'):t('common.states.unverified'))} · ${esc(active?(expired?C('ownerExpired'):t('common.states.active')):C('ownerRevoked'))}</small><p>${esc(C('ownerCurrent'))}: <b>${esc(sportIdTierName(c.tier))}</b> · ${esc(C('ownerRequested'))}: <b>${esc(sportIdTierName(c.requested_tier))}</b></p><p>${esc(C('discipline'))}: ${esc(c.discipline||'—')} · ${esc(C('club'))}: ${esc(c.club||'—')} · ${esc(C('federation'))}: ${esc(c.federation||'—')}</p><small>${esc(C('validUntil'))}: ${esc(date(c.expires_at))} · ${esc(c.id)}</small>${history.length?`<details><summary>${esc(C('ownerHistory'))}</summary>${history.map(h=>`<p><b>${esc(decisionCopy[h.decision]?C(decisionCopy[h.decision]):h.decision)}</b> · ${esc(date(h.reviewed_at))}: ${esc(h.reason)}</p>`).join('')}</details>`:''}</div><div class="row-actions">${pending&&c.profile_verified?action('approve',c.id):''}${pending?action('reject',c.id):''}${active&&c.tier!=='sport'?action('downgrade',c.id):''}${active?action('revoke',c.id):''}</div></article>`;
   }).join('');
   prev.disabled=offset===0;next.disabled=rows.length<limit;
   list.querySelectorAll('[data-sid-decision]').forEach(b=>b.addEventListener('click',()=>{const c=rows.find(x=>x.id===b.dataset.sidCard),d=b.dataset.sidDecision;if(!c||!decisionCopy[d]||!live())return;openForm({title:C(decisionCopy[d]),subtitle:c.name+' · '+C('ownerConfirm'),fields:[{name:'reason',label:C('ownerReason'),type:'textarea',required:true,minLength:5,maxLength:500,full:true,rows:4}],submitText:t('common.actions.confirm'),onSubmit:async v=>{if(!live())throw Error(t('common.states.unavailable'));try{await backend.globalWriteRpc('kx_sport_id_owner_review_v1',{p_card:c.id,p_expected_updated_at:c.updated_at,p_decision:d,p_reason:String(v.reason||'').trim()});}catch(e){if(String(e?.message||'').includes('SPORT_ID_STALE_REVIEW'))throw Error(C('ownerStale'));throw e;}toast(t('common.actions.saved'));offset=0;await load();}});}));
  }catch(e){if(live()&&n===serial)status.textContent=humanError(e)||t('common.states.error');}
 }
 form.addEventListener('submit',e=>{e.preventDefault();filter=form.elements.filter.value;level=form.elements.level.value;query=form.elements.query.value.trim();offset=0;void load();});
 form.elements.filter.addEventListener('change',()=>form.requestSubmit());form.elements.level.addEventListener('change',()=>form.requestSubmit());prev.onclick=()=>{offset=Math.max(0,offset-limit);void load();};next.onclick=()=>{offset+=limit;void load();};await load();
 if(live()&&releaseReady('memberSportDocumentAge20237')&&state.session.platform_level==='owner'){const target=document.createElement('section');target.dataset.memberSportDocAgeOwner='';root.append(target);void import('./member-sport-doc-age-review.js').then(m=>live()&&m.mountMemberSportDocAgeOwner(target)).catch(()=>{});}
 if(live()&&releaseReady('enrollmentAgeReferenceReview20253')&&state.session.platform_level==='owner'){const target=document.createElement('section');target.dataset.enrollmentAgeReferenceOwner='';root.append(target);void import('./enrollment-age-reference-20253.js').then(m=>live()&&m.mountEnrollmentAgeOwner(target,{isCurrent:live})).catch(()=>{});}
 if(live()&&releaseReady('memberSportAgeEvidence20237')&&state.session.platform_level==='owner'){const target=document.createElement('section');target.dataset.memberSportAgeOwner='';root.append(target);void import('./member-sport-age-review.js').then(m=>live()&&m.mountMemberSportAgeOwner(target)).catch(()=>{});}
}
