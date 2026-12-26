import {backend} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {makeClubPortrait,clubPortraitData} from '../core/club-card-portrait.js';
import {getLocale} from '../i18n/index.js';
import {esc} from '../core/utils.js';
import {directoryWebPortraitCopy} from '../i18n/directory-web-portrait-copy.js';
export const directoryPortraitData=s=>typeof s==='string'&&s.length<=174764&&s.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(s)?'data:image/jpeg;base64,'+s:'';
export async function mountDirectoryPortrait({wrap,profileId,live}){
 const withdrawReady=releaseReady('directoryWebPortraitWithdrawals'),writeReady=withdrawReady&&releaseReady('directoryWebPortrait');if(!writeReady&&!withdrawReady)return;
 const C=directoryWebPortraitCopy(getLocale()),active=()=>wrap.isConnected&&live();
 const section=document.createElement('section');section.className='card';section.dataset.directoryPortrait='';section.innerHTML='<h3>'+esc(C[0])+'</h3><p>'+esc(C[1])+'</p><img alt="" hidden style="width:100px;height:auto;max-width:100%"><label>'+esc(C[2])+'<input type="file" accept="image/jpeg,image/png,image/webp" disabled></label><div class="row-actions"><button type="button" class="btn btn-primary" data-directory-photo-save disabled>'+esc(C[3])+'</button><button type="button" class="btn btn-ghost" data-directory-photo-remove disabled>'+esc(C[4])+'</button></div><p role="status" aria-live="polite"></p>';
 wrap.querySelector('.row-actions')?.after(section);
 const file=section.querySelector('input'),img=section.querySelector('img'),save=section.querySelector('[data-directory-photo-save]'),remove=section.querySelector('[data-directory-photo-remove]'),msg=section.querySelector('[aria-live=polite]');
 let status=null,photo='',busy=false,seq=0;
 const draw=()=>{file.disabled=busy||!status?.eligible||!writeReady;save.disabled=file.disabled||!photo;remove.disabled=busy||!status?.present||!withdrawReady;};
 const clear=()=>{photo='';file.value='';img.removeAttribute('src');img.hidden=true;};
 const dispose=()=>{++seq;clear();};const observer=new MutationObserver(()=>{if(!active()){observer.disconnect();window.removeEventListener('pagehide',dispose);dispose();}});observer.observe(document.body,{childList:true,subtree:true});window.addEventListener('pagehide',dispose,{once:true});
 const refresh=async()=>{const token=++seq;status=null;draw();try{const next=await backend.globalReadRpc('kx_directory_web_portrait_status_v1',{p_competitor:profileId});if(!active()||seq!==token)return;status=next;if(status?.present&&status.eligible){const data=directoryPortraitData(await backend.publicRpc('kx_directory_web_portrait_v1',{p_slug:status.slug}));if(active()&&seq===token&&data){img.src=data;img.hidden=false;}}if(!status?.eligible&&!msg.textContent)msg.textContent=C[5];}catch{if(active()&&seq===token)msg.textContent=C[8];}finally{if(active()&&seq===token)draw();}};
 file.onchange=async()=>{if(!active()||file.disabled)return;const token=++seq;busy=true;photo='';img.hidden=true;img.removeAttribute('src');draw();try{const next=await makeClubPortrait(file.files[0],()=>active()&&seq===token);if(!active()||seq!==token)return;photo=clubPortraitData(next);img.src=photo;img.hidden=!photo;msg.textContent='';}catch{if(active()&&seq===token){clear();msg.textContent=C[8];}}finally{if(active()&&seq===token){busy=false;draw();}}};
 save.onclick=async()=>{if(!active()||save.disabled||!photo)return;const token=++seq,st=status;busy=true;draw();try{const res=await backend.invokeFunction('directory-web-portrait-v1',{competitor:profileId,publicationAt:st.publication_at,expectedRevision:st.revision??null,consentVersion:'directory-web-photo-v1',jpeg:photo.slice('data:image/jpeg;base64,'.length)});if(!active()||token!==seq)return;if(!res?.ok)throw Error('UNAVAILABLE');clear();msg.textContent=C[6];}catch{if(active()&&token===seq){clear();msg.textContent=C[8];}}finally{if(active()&&token===seq){busy=false;await refresh();}}};
 remove.onclick=async()=>{if(!active()||remove.disabled)return;const token=++seq;busy=true;draw();try{if(await backend.globalWriteRpc('kx_directory_web_portrait_remove_v1',{p_competitor:profileId})!==true)throw Error('UNAVAILABLE');if(active()&&token===seq){clear();msg.textContent=C[7];}}catch{if(active()&&token===seq)msg.textContent=C[8];}finally{if(active()&&token===seq){busy=false;await refresh();}}};
 await refresh();
}
