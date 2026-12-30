import {inlineConfirm} from '../core/safe-inline-confirm.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {directoryCardScopedWrite} from '../core/directory-card-rpc.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {openDetail,discardModalLayer} from '../ui/components.js';
import {releaseReady} from '../core/release-readiness.js';
import {makeClubPortrait,clubPortraitData} from '../core/club-card-portrait.js';
import {directoryPortraitData} from './directory-web-portrait.js';
import {clubFighterPortraitCopy as T} from '../i18n/club-fighter-portrait-copy.js';
import {esc} from '../core/utils.js';
export async function openClubFighterPortrait(club,member){
 const session=state.session,context=accountContextKey(session),scope=captureCommerceContext({anchor:null});
 const allowed=()=>state.session===session&&accountContextKey(state.session)===context&&scope()&&session?.club_id===club&&!session.support_mode&&['direccion','secretaria'].includes(session.rol)&&releaseReady('clubFighterPortrait20241')&&releaseReady('directoryWebPortrait')&&releaseReady('clubFighterDelegation20220');
 if(!allowed())return;
 const modal=openDetail({title:T('entry'),subtitle:T('notice'),body:'<p data-cfp-status role="status" aria-live="polite"></p><div data-cfp-controls></div>'});const {wrap}=modal;modal.discard=()=>discardModalLayer(wrap);bindCommerceViewGuard(allowed,modal);
 const live=()=>allowed()&&wrap.isConnected,host=wrap.querySelector('[data-cfp-controls]'),msg=wrap.querySelector('[data-cfp-status]');let turn=0,busy=false;
 const args={p_club:club,p_socio:member};const read=()=>backend.globalReadRpc('kx_club_fighter_portrait_status_20241',args);
 const btn=(key,fn)=>{const b=document.createElement('button');b.type='button';b.className='btn btn-primary';b.textContent=T(key);b.onclick=fn;host.append(b);return b;};
 async function refresh(success=''){
  const n=++turn;host.replaceChildren();let photo='';try{const st=await read();if(!live()||n!==turn)return;msg.textContent=success||'';
   // An attested grant is withdrawable even while the server gate is closed.
   // 'attested' does not mean an image is present.
   const withdraw=()=>btn('withdrawAuthority',e=>inlineConfirm(e.currentTarget,T('withdrawConfirm'),async()=>{if(!live()||n!==turn||busy)throw Error(T('unavailable'));if(await backend.globalWriteRpc('kx_club_fighter_portrait_remove_20241',{p_grant:st.grant},()=>live()&&n===turn)!==true)throw Error(T('unavailable'));const checked=await read();if(!live()||n!==turn||checked.grant!==st.grant||checked.present!==false||checked.revoked!==true)throw Error(T('unavailable'));await refresh(T('removed'));}));
   const canWithdraw=st?.attested===true&&st.revoked!==true&&typeof st.grant==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(st.grant);
   if(!st?.enabled){msg.textContent=success||T('pendingActivation');if(canWithdraw)withdraw();return;}
   if(!st.eligible){msg.textContent=success||T('missing');if(canWithdraw)withdraw();return;}
   if(!st.attested){const lab=document.createElement('label'),c=document.createElement('input');c.type='checkbox';lab.append(c,document.createTextNode(' '+T('attest')));host.append(lab);const b=btn('save',async()=>{if(!live()||n!==turn||busy||!c.checked)return;busy=true;b.disabled=true;try{const r=await backend.globalWriteRpc('kx_club_fighter_portrait_attest_20241',{...args,p_grant:st.grant,p_confirm:true},()=>live()&&n===turn&&c.checked);if(!live()||n!==turn)return;if(r?.attested!==true||r.grant!==st.grant)throw Error();busy=false;await refresh();}catch{if(live()){busy=false;b.disabled=!c.checked;msg.textContent=T('unavailable');}}});b.disabled=true;c.onchange=()=>b.disabled=busy||!c.checked;return;}
   const img=document.createElement('img');img.alt='';img.hidden=true;img.style.cssText='max-width:100%;width:140px;height:auto';host.append(img);
   if(st.present){const p=directoryPortraitData(await backend.publicRpc('kx_directory_web_portrait_v1',{p_slug:st.slug}));if(!live()||n!==turn)return;if(p){img.src=p;img.hidden=false;}}
   const l=document.createElement('label'),f=document.createElement('input');l.textContent=T('choose');f.type='file';f.accept='image/jpeg,image/png,image/webp';l.append(f);host.append(l);
   const save=btn('save',async()=>{if(!live()||n!==turn||busy||!photo)return;busy=true;save.disabled=true;f.disabled=true;try{const out=await directoryCardScopedWrite('portrait',{club,member,grant:st.grant,publicationAt:st.publication_at,expectedRevision:st.revision,consentVersion:'club-directory-photo-20241',jpeg:photo.slice('data:image/jpeg;base64,'.length)},()=>{if(!live()||n!==turn)throw Error();});if(out?.ok!==true||!live()||n!==turn)throw Error();const checked=await read();if(!live()||n!==turn||checked.grant!==st.grant||!checked.present||checked.revision===st.revision)throw Error();const p=directoryPortraitData(await backend.publicRpc('kx_directory_web_portrait_v1',{p_slug:st.slug}));if(!live()||n!==turn||!p)throw Error();photo='';busy=false;await refresh(T('saved'));}catch{if(live()&&n===turn){busy=false;save.disabled=false;f.disabled=false;msg.textContent=T('unavailable');}}});save.disabled=true;
   f.onchange=async()=>{if(!live()||n!==turn||busy||!f.files[0])return;busy=true;photo='';save.disabled=true;try{const p=await makeClubPortrait(f.files[0],()=>live()&&n===turn);if(!live()||n!==turn)return;photo=clubPortraitData(p);img.src=photo;img.hidden=!photo;msg.textContent='';}catch{if(live()&&n===turn)msg.textContent=T('unavailable');}finally{busy=false;if(live()&&n===turn)save.disabled=!photo;}};
   if(canWithdraw)withdraw();
  }catch{if(live()&&n===turn)msg.textContent=T('unavailable');}
 }
 await refresh();
}
