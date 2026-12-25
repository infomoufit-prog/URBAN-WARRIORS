import {backend} from '../core/backend.js';
import {sportIdCopy as C,sportIdUuid,sportIdBadgeHtml,sportIdRoleLabel} from '../core/sport-id-model.js';
import {esc} from '../core/utils.js';
const status=document.getElementById('sport-id-status'),out=document.getElementById('sport-id-result');
document.getElementById('sport-id-disclaimer').textContent=C('disclaimer');
const token=location.hash.slice(1);
status.textContent=C('loading');
if(!sportIdUuid(token)){status.textContent=C('invalid');status.dataset.valid='false';}
else try{const value=await backend.publicRpc('kx_sport_id_verify_v1',{p_token:token});status.textContent=C(value?.valid?'active':'invalid');status.dataset.valid=String(value?.valid===true);if(value?.valid){const roleTitle=esc(sportIdRoleLabel(value.role));out.innerHTML=sportIdBadgeHtml(value)+'<p>'+esc(C('declaredRole'))+': '+roleTitle+'</p><p>'+esc(C('declarationNote'))+'</p>'+(value.name?'<p>'+esc(value.name)+'</p>':'<p>'+esc(C('namePrivate'))+'</p>')+'<p>ID KOMBAX: '+esc(value.number)+'</p><p>'+esc(C('validUntil'))+': '+esc(String(value.expires_at||'').slice(0,10))+'</p>';}}
catch{status.textContent=C('notAvailable');status.dataset.valid='false';}
