import {client} from '../core/backend.js';
import {sportIdCopy as C,sportIdUuid,sportIdBadgeHtml,sportIdRoleLabel} from '../core/sport-id-model.js';
import {clubCardCopy as CC} from '../i18n/club-card-copy.js';
import {esc} from '../core/utils.js';
import {credentialQrControls,bindCredentialQrReader} from './credential-qr-reader.js';
const status=document.getElementById('sport-id-status'),out=document.getElementById('sport-id-result'),form=document.getElementById('sport-id-reader');
document.getElementById('sport-id-disclaimer').textContent=C('disclaimer');
let epoch=0,busy=false;
async function verify(token){
 const current=++epoch;if(!sportIdUuid(token)){status.textContent=C('invalid');status.dataset.valid='false';out.replaceChildren();return;}
 busy=true;status.textContent=C('loading');delete status.dataset.valid;out.replaceChildren();
 try{const value=await client.request('/rest/v1/rpc/kx_sport_id_verify_v1',{method:'POST',useAuth:false,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',timeoutMs:10000,body:JSON.stringify({p_token:token})},false);if(current!==epoch||document.hidden)return;status.textContent=C(value?.valid===true?'active':'invalid');status.dataset.valid=String(value?.valid===true);if(value?.valid===true){const roleTitle=esc(sportIdRoleLabel(value.role));out.innerHTML=sportIdBadgeHtml(value)+'<p>'+esc(C('declaredRole'))+': '+roleTitle+'</p><p>'+esc(C('declarationNote'))+'</p>'+(value.name?'<p>'+esc(value.name)+'</p>':'<p>'+esc(C('namePrivate'))+'</p>')+'<p>ID KOMBAX: '+esc(value.number)+'</p><p>'+esc(C('validUntil'))+': '+esc(String(value.expires_at||'').slice(0,10))+'</p>';}}
 catch{if(current===epoch){status.textContent=C('notAvailable');status.dataset.valid='false';}}
 finally{if(current===epoch){busy=false;form?.dispatchEvent(new Event('kx-credential-ready'));}}
}
const controls=credentialQrControls();
if(form&&controls){
 form.innerHTML=`<label><span>Sport ID · QR</span><input name="token" autocomplete="off" spellcheck="false" autocapitalize="off" maxlength="36" required></label><button type="submit">${esc(CC('verify'))}</button>${controls}`;
 const input=form.elements.token,submit=form.querySelector('button[type=submit]');
 bindCredentialQrReader(form,{method:'sport_id',input,submit,isCurrent:()=>true,canStart:()=>!busy});
 form.querySelector('[data-credential-start]').addEventListener('click',()=>{if(!busy){out.replaceChildren();status.textContent='';delete status.dataset.valid;}});
 form.addEventListener('submit',e=>{e.preventDefault();if(busy)return;const value=input.value;input.value='';void verify(value);});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){epoch++;busy=false;out.replaceChildren();status.textContent='';delete status.dataset.valid;}});
window.addEventListener('hashchange',()=>{void verify(location.hash.slice(1));});
void verify(location.hash.slice(1));
