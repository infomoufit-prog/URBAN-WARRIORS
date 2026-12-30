// Local confirmation keeps the originating guarded modal mounted throughout the write.
import {t} from '../i18n/index.js';
export function inlineConfirm(trigger,note,perform){
 if(trigger.nextElementSibling?.dataset.inlineConfirm==='true')return;
 const box=document.createElement('div');box.dataset.inlineConfirm='true';box.className='card';const p=document.createElement('p');p.textContent=note;const status=document.createElement('p');status.setAttribute('role','status');
 const yes=document.createElement('button'),no=document.createElement('button');yes.type=no.type='button';yes.className='btn btn-primary btn-danger';no.className='btn btn-ghost';yes.textContent=t('common.actions.confirm');no.textContent=t('common.actions.cancel');yes.dataset.inlineConfirmSubmit='true';box.append(p,yes,no,status);trigger.after(box);trigger.disabled=true;
 no.onclick=()=>{box.remove();trigger.disabled=false;};yes.onclick=async()=>{yes.disabled=no.disabled=true;try{await perform();box.remove();if(trigger.isConnected)trigger.disabled=false;}catch(e){status.textContent=String(e?.message||note);yes.disabled=no.disabled=false;}};
}
