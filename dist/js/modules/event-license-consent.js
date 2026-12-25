import {backend} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {isManagedWorkspaceActive} from '../ui/personal-navigation.js';
import {openDetail,confirmDialog,toast,closeModal} from '../ui/components.js';
import {esc} from '../core/utils.js';
import {eventLicenseConsentCopy as T} from '../i18n/event-license-consent-copy.js';

export const eventLicenseConsentAvailable=()=>releaseReady('eventLicenseConsentWithdrawals');
const canGrant=()=>eventLicenseConsentAvailable()&&releaseReady('eventFederationCoordination');
export async function openEventLicenseConsent({profileId,licenseId,isCurrent=()=>false}={}){
 const current=()=>eventLicenseConsentAvailable()&&isManagedWorkspaceActive(profileId)&&isCurrent();
 if(!current()||!profileId||!licenseId)return;
 const validState=async()=>{
  const withdrawalOnly=!canGrant();
  const result=await backend.globalReadRpc('app_kx_event_license_holder_index_v1',{p_direct_profile_id:profileId,p_license_id:licenseId,p_withdrawals_only:withdrawalOnly});
  if(!current())return null;
  if(result?.profile_id!==profileId||result?.license_id!==licenseId||typeof result.withdrawals_only!=='boolean'||(withdrawalOnly&&!result.withdrawals_only)||!Array.isArray(result.items)||result.items.some(x=>!x.event_id||!x.registration_id||!['review','consented','withdrawn','stale'].includes(x.status)||typeof x.can_consent!=='boolean'||typeof x.can_withdraw!=='boolean'))throw Error('KX_EVENT_LICENSE_SCOPE');
  const restricted=withdrawalOnly||result.withdrawals_only||!canGrant();
  return restricted?result.items.filter(x=>x.can_withdraw||x.status==='withdrawn').map(x=>({...x,event_name:'',federation_name:'',can_consent:false})):result.items;
 };
 const call=(row,action,version=null)=>backend[action==='preview'?'globalReadRpc':'globalWriteRpc']('app_kx_event_license_consent_v1',{p_event_id:row.event_id,p_registration_id:row.registration_id,p_license_id:licenseId,p_action:action,p_scope_version:version});
 const acknowledged=(ack,row,status)=>ack?.event_id===row.event_id&&ack.registration_id===row.registration_id&&ack.status===status;
 try{
  const rows=await validState();if(!rows)return;
  const labels={review:'pending',consented:'granted',withdrawn:'withdrawn',stale:'stale'};
  const modal=openDetail({title:T('heading'),subtitle:T(canGrant()?'description':'confirmWithdraw'),body:`<div class="kx-fed-table">${rows.length?rows.map((r,i)=>`<article><div class="kx-fed-main"><strong>${esc(r.event_name||T('stale'))}</strong><small>${esc(r.federation_name)} · ${esc(T(labels[r.status]))}</small></div>${r.can_consent?`<button class="btn btn-primary btn-sm" data-license-grant="${i}">${esc(T('grant'))}</button>`:''}${r.can_withdraw?`<button class="btn btn-ghost btn-sm" data-license-withdraw="${i}">${esc(T('withdraw'))}</button>`:''}</article>`).join(''):`<p>${esc(T('none'))}</p>`}</div>`});
  let busy=false;
  modal.wrap.querySelectorAll('[data-license-grant],[data-license-withdraw]').forEach(button=>button.addEventListener('click',async()=>{
   if(busy||!current()||!modal.wrap.isConnected)return;busy=true;button.disabled=true;
   const grant=button.hasAttribute('data-license-grant'),row=rows[Number(grant?button.dataset.licenseGrant:button.dataset.licenseWithdraw)];
   try{
    if(!row||!(grant?row.can_consent&&canGrant():row.can_withdraw))return;
    let version=null;
    if(grant){
      const p=await call(row,'preview');if(!current()||!canGrant()||!modal.wrap.isConnected)return;
      if(!acknowledged(p,row,'review')||!/^[0-9a-f]{64}$/.test(p.scope_version||''))throw Error('KX_EVENT_LICENSE_SCOPE');version=p.scope_version;
    }
    if(!current()||!modal.wrap.isConnected)return;
    closeModal();
    confirmDialog(T(grant?'grant':'withdraw'),T(grant?'confirmGrant':'confirmWithdraw')+' · '+(row.event_name||T('stale'))+' · '+(row.federation_name||''),async()=>{
      if(!current()||(grant&&!canGrant()))throw Error('KOMBAX_CONTEXT_CHANGED');
      const result=await call(row,grant?'consent':'withdraw',version);if(!current())return;
      const expected=grant?'consented':'withdrawn';if(!acknowledged(result,row,expected))throw Error(T('error'));
      const updated=await validState();if(!updated)return;
      if(!updated.some(x=>x.event_id===row.event_id&&x.registration_id===row.registration_id&&x.status===expected))throw Error(T('error'));
      toast(T(grant?'granted':'withdrawn'));
    },{confirmText:T(grant?'grant':'withdraw'),danger:!grant});
   }catch{if(current())toast(T('error'),'error');}finally{busy=false;if(button.isConnected)button.disabled=false;}
  }));
 }catch{if(current())toast(T('error'),'error');}
}
