import {client} from '../core/backend.js';
import {state} from '../core/state.js';
import {releaseReady} from '../core/release-readiness.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {withdrawAllSportIdPortraits} from '../core/sport-id-photo.js';
import {sportIdCopy as C,sportIdUuid} from '../core/sport-id-model.js';
import {esc} from '../core/utils.js';
export function sportIdPhotoPrivacyAccount(subjectType,id){
 const s=state.session;
 return subjectType==='account'&&sportIdUuid(id)&&s?.id===id&&client.session?.user?.id===id&&Boolean(client.session?.access_token)&&!s.club_id&&!s.support_mode&&releaseReady('sportIdPrivatePortraitWithdrawals');
}
export function sportIdPhotoPrivacyMarkup(){return '<section class="kx-support-contact-card" data-sid-photo-account-privacy><div><h3>'+esc(C('photoPrivateWithdrawAccountTitle'))+'</h3><p>'+esc(C('photoPrivateWithdrawAccountNote'))+'</p><p role="status" aria-live="polite" data-sid-photo-account-status></p></div><button type="button" class="btn btn-ghost" data-sid-photo-account-withdraw>'+esc(C('photoPrivateWithdrawAccountAction'))+'</button></section>';}
export function bindSportIdPhotoPrivacy(wrap,subjectType,id,openingContext){
 const button=wrap.querySelector('[data-sid-photo-account-withdraw]'),status=wrap.querySelector('[data-sid-photo-account-status]');
 if(!button||!status)return;
 let invalidated=false;
 const current=()=>!invalidated&&(wrap.isConnected||wrap.dataset.kxModalSuspended==='true')&&sportIdPhotoPrivacyAccount(subjectType,id)&&openingContext===accountContextKey(state.session);
 const live=()=>current()&&wrap.isConnected&&document.getElementById('modal-layer')===wrap;
 const observer=new MutationObserver(()=>{if(!current())invalidate();});
 const invalidate=()=>{if(invalidated)return;invalidated=true;button.disabled=true;button.closest('section')?.remove();observer.disconnect();window.removeEventListener(accountContextChanged,invalidate);wrap.removeEventListener('kx:modal-before-close',invalidate);};
 observer.observe(document.body,{childList:true,subtree:true});window.addEventListener(accountContextChanged,invalidate,{once:true});wrap.addEventListener('kx:modal-before-close',invalidate,{once:true});
 if(!current()){invalidate();return;}
 button.onclick=async()=>{if(!live()||button.disabled||!window.confirm(C('photoPrivateWithdrawAccountConfirm'))||!live())return;button.disabled=true;status.textContent=C('loading');
  try{await withdrawAllSportIdPortraits(()=>{if(!live())throw Error('SID_PHOTO_CONTEXT_CHANGED')});if(current())status.textContent=C('photoPrivateWithdrawAccountDone');}
  catch{if(current())status.textContent=C('photoPrivateWithdrawAccountError');}
  finally{if(current())button.disabled=false;}
 };
}
