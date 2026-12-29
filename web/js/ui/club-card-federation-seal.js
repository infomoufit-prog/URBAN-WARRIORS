import {federationIssuerSealStatus} from '../core/club-card-federation-seal-model.js';
import {releaseReady} from '../core/release-readiness.js';
import {clubFederationSealCopy as FS,clubFederationSealState} from '../i18n/club-card-federation-seal-copy.js';
import {esc} from '../core/utils.js';
export async function mountIssuerSeal(root,{federation,license,isCurrent,rpc}){
 const live=()=>root.isConnected&&isCurrent()&&releaseReady('privateClubCardFederationSeal20238');
 const guard=()=>{if(!live())throw Error('CLUB_CARD_UNAVAILABLE');};
 const args={p_federation:federation,p_license:license};
 let busy=false,last=null,epoch=0;
 const read=async()=>federationIssuerSealStatus(await rpc('kx_federation_club_seal_status_20238',args,guard),federation,license);
 function render(v,message=''){
  if(!live())return;last=JSON.stringify(v);
  root.innerHTML=`<section class="kxfc-consent"><h3>${esc(FS(10))}</h3><p>${esc(FS(15))}</p><p role="status">${esc(message)}</p>${v.items.map(x=>`<article data-fed-seal-request="${esc(x.id)}"><strong>${esc(x.club_name)}</strong><p>${esc(clubFederationSealState(x.state))}</p>${x.can_approve||x.can_close?`<label class="kxfc-confirm"><input type="checkbox" data-fed-seal-confirm><span>${esc(FS(9))}</span></label><div class="kxfc-actions">${x.can_approve?`<button type="button" class="btn btn-primary" data-fed-seal-action="approve" disabled>${esc(FS(11))}</button>`:''}${x.can_close?`<button type="button" class="btn btn-ghost" data-fed-seal-action="${x.state==='pending'?'reject':'revoke'}" disabled>${esc(x.state==='pending'?FS(12):FS(13))}</button>`:''}</div>`:''}</article>`).join('')||`<p>${esc(FS(16))}</p>`}</section>`;
  for(const a of root.querySelectorAll('[data-fed-seal-request]')){
   const row=v.items.find(x=>x.id===a.dataset.fedSealRequest),check=a.querySelector('[data-fed-seal-confirm]');
   if(!row||!check)continue;
   const update=()=>a.querySelectorAll('[data-fed-seal-action]').forEach(b=>b.disabled=busy||!check.checked);
   check.onchange=update;
   for(const b of a.querySelectorAll('[data-fed-seal-action]'))b.onclick=async()=>{
    if(!live()||busy||!check.checked)return;
    const decision=b.dataset.fedSealAction,state=({approve:'approved',reject:'rejected',revoke:'revoked'})[decision];
    if(!state||decision==='approve'&&!row.can_approve||decision!=='approve'&&!row.can_close)return;
    busy=true;epoch++;root.querySelectorAll('button,input').forEach(el=>el.disabled=true);
    try{const result=await rpc('kx_federation_club_seal_decide_20238',{...args,p_request:row.id,p_revision:row.revision,p_decision:decision,p_confirm:true},guard);guard();const fresh=await read();guard();const checked=fresh?.items.find(x=>x.id===row.id);if(!checked||result?.id!==row.id||result.revision!==row.revision+1||result.state!==state||checked.state!==state||checked.revision!==result.revision)throw Error();busy=false;render(fresh,clubFederationSealState(state));}
    catch{if(live()){busy=false;try{const fresh=await read();guard();if(!fresh)throw Error();render(fresh,FS(14));}catch{if(live())root.textContent=FS(14);}}}
   };
  }
 }
 try{const v=await read();guard();if(v?.enabled||v?.items.length)render(v);}catch{if(live())root.replaceChildren();}
 const timer=setInterval(async()=>{if(!live()){clearInterval(timer);if(root.isConnected)root.replaceChildren();return;}if(busy)return;const serial=epoch;try{const fresh=await read();guard();if(!busy&&serial===epoch&&fresh&&last!==JSON.stringify(fresh))render(fresh);}catch{if(live()&&!busy&&serial===epoch)root.textContent=FS(14);}},30000);
}
