import {backend} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {openDetail} from '../ui/components.js';
import {workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {accountContextChanged} from '../core/account-context.js';
import {esc} from '../core/utils.js';
const isId=x=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
const labels={declared:'Declarado · sin convalidar',verified:'Convalidado por esta federación',stale:'Fuente modificada · actualizar',revoked:'Convalidación retirada'};
export function federationBoutValidationVisible(){return releaseReady('federationBoutValidation20239');}
export async function openFederationBoutValidation({profileId,eventId,eventName='',isCurrent=()=>false}={}){
 if(!isId(profileId)||!isId(eventId)||!isCurrent()||!federationBoutValidationVisible())return;
 const modal=openDetail({title:'Validar resultados oficiales',subtitle:eventName,body:'<section data-fed-bouts aria-live="polite"></section>'});
 const host=modal.wrap.querySelector('[data-fed-bouts]');let busy=false,rows=[];
 const live=()=>modal.wrap.isConnected&&isCurrent()&&federationBoutValidationVisible();
 const cleanup=()=>{window.removeEventListener(workspaceIdentityChanged,onContext);window.removeEventListener(accountContextChanged,onContext);};
 const onContext=()=>{if(!live()){host.replaceChildren();if(modal.wrap.isConnected)modal.close();cleanup();}};
 window.addEventListener(workspaceIdentityChanged,onContext);window.addEventListener(accountContextChanged,onContext);modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
 const error=()=>{if(live())host.replaceChildren(document.createTextNode('No disponible. Verifica los permisos federativos y el resultado oficial del evento.'));};
 function draw(){
  if(!live())return;
  host.innerHTML='<p>Se convalida cada resultado oficial, nunca todo el récord. Los datos sin vínculo exacto no aparecen aquí.</p><div>'+(!rows.length?'<p>No hay resultados compatibles para convalidar.</p>':rows.map((r,i)=>'<article class="kx-fedcomp-stat" style="margin-block:12px;overflow-wrap:anywhere"><strong>'+esc(r.discipline)+' · '+esc(r.date)+'</strong><p>'+esc(r.outcome==='win'?'Victoria':'Derrota')+' · '+esc(labels[r.status])+'</p><small>Combate '+esc(r.fight)+'<br>Ficha '+esc(r.athlete)+'</small><div class="row-actions"><button type="button" class="btn btn-primary" data-verify="'+i+'">'+(r.status==='verified'?'Retirar convalidación':'Convalidar resultado')+'</button></div><div hidden data-confirm="'+i+'"><p>¿Confirmas esta decisión exclusivamente para este combate?</p><button class="btn btn-primary" data-commit="'+i+'">Confirmar</button><button class="btn btn-ghost" data-cancel="'+i+'">Cancelar</button></div></article>').join(''))+'</div><p role="status" data-result></p><button type="button" class="btn btn-ghost" data-refresh>Actualizar</button>';
  host.querySelector('[data-refresh]').onclick=()=>void load();
  host.querySelectorAll('[data-verify]').forEach(x=>x.onclick=()=>{if(live()&&!busy)host.querySelector('[data-confirm="'+x.dataset.verify+'"]').hidden=false});
  host.querySelectorAll('[data-cancel]').forEach(x=>x.onclick=()=>{if(live()&&!busy)host.querySelector('[data-confirm="'+x.dataset.cancel+'"]').hidden=true});
  host.querySelectorAll('[data-commit]').forEach(x=>x.onclick=()=>void decide(rows[Number(x.dataset.commit)]));
 }
 const fetchRows=async()=>{const r=await backend.globalReadRpc('kx_federation_bout_candidates_20239',{p_fed:profileId,p_event:eventId});if(!Array.isArray(r)||r.some(x=>!isId(x.declared)||!isId(x.fight)||!isId(x.athlete)||!Number.isSafeInteger(x.version)||!Object.hasOwn(labels,x.status)||!['win','loss'].includes(x.outcome)))throw Error();return r;};
 async function load(){if(!live()||busy)return;busy=true;try{const r=await fetchRows();if(live()){rows=r;draw();}}catch{error();}finally{busy=false;}}
 async function decide(r){
  if(!live()||busy||!r)return;busy=true;host.querySelectorAll('button').forEach(x=>x.disabled=true);
  try{const action=r.status==='verified'?'revoke':'verify';const decision=await backend.globalWriteRpc('kx_federation_bout_decide_20239',{p_fed:profileId,p_athlete:r.athlete,p_declared:r.declared,p_fight:r.fight,p_expected:r.version,p_action:action,p_confirm:true},live);if(!live()||decision?.version!==r.version+1||decision.status!==(action==='verify'?'verified':'revoked'))throw Error();
   const fresh=await fetchRows();if(!live()||!fresh.some(x=>x.decision===decision.id&&x.version===decision.version&&x.status===decision.status))throw Error();rows=fresh;draw();host.querySelector('[data-result]').textContent='Decisión guardada y comprobada.';
  }catch{if(live()){draw();host.querySelector('[data-result]').textContent='No se ha podido confirmar. Actualiza la lista antes de volver a intentarlo.';}}finally{busy=false;}
 }
 await load();
}
