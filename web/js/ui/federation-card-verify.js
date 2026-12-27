import {clubCardUuid} from '../core/club-card-model.js';
import {federationCardCopy as C} from '../i18n/federation-card-copy.js';
const status=document.getElementById('fed-card-status');
document.getElementById('fed-card-title').textContent=C('title');document.getElementById('fed-card-disclaimer').textContent=C('onlyValidity');
const token=location.hash.slice(1);
status.textContent=C('loading');
if(!clubCardUuid(token)){status.textContent=C('invalid');status.dataset.valid='false';}
else try{
 const cfg=window.UW_CONFIG?.supabase;
 if(!cfg?.url||!(cfg.anonKey||cfg.anon_key||cfg.key))throw Error();
 const key=cfg.anonKey||cfg.anon_key||cfg.key;
 const response=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rpc/kx_federation_card_verify_v1',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',body:JSON.stringify({p_token:token}),signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error();const v=await response.json();const ok=v?.valid===true&&Object.keys(v).length===1;
 status.textContent=C(ok?'valid':'invalid');status.dataset.valid=String(ok);
}catch{status.textContent=C('unavailable');status.dataset.valid='false';}
