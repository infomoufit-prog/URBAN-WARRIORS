import {releaseReady} from '../core/release-readiness.js';
import {mountIssuerSeal} from './club-card-federation-seal.js';
import {mountIssuerEventRecognition,eventFederationRecognitionRpc} from './event-federation-credential.js';
import {clubCardAuthenticatedRpc} from './club-card.js';
import {client} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {readWorkspaceLocation} from '../core/workspace-location.js';
import {clubCardUuid,clubCardColor,clubCardPalette,clubCardPalettes} from '../core/club-card-model.js';
import {federationCardActions,federationCardDto,federationCardMine,federationCardQr,federationCardStatusKey} from '../core/federation-card-model.js';
import {federationCardCopy as C} from '../i18n/federation-card-copy.js';
import {clubCardCopy} from '../i18n/club-card-copy.js';
import {esc} from '../core/utils.js';
import {qrSvg} from '../modules/kombax-event-visuals.js';
import {openDetail} from './components.js';
const scope=()=>JSON.stringify([accountContextKey(state.session,client.session?.user?.id),readWorkspaceLocation(),state.selectedSocioId]);
const auth=()=>Boolean(state.session?.id&&!state.session.support_mode&&client.session?.user?.id===state.session.id&&client.session?.access_token);
const CSS='/css/kombax-federation-card.css';
function ensureCss(){if(!document.getElementById('kx-fed-card-css')){const link=document.createElement('link');link.rel='stylesheet';link.href=CSS;link.id='kx-fed-card-css';document.head.appendChild(link);}}
export async function federationCardRpc(action,args={},assertCurrent=()=>{}){
 if(!federationCardActions.includes(action)||!auth())throw Error(C('error'));
 const context=scope();await client.fresh();assertCurrent();if(!auth()||scope()!==context)throw Error(C('error'));
 // Token-bearing request/response never travels via diagnostic wrappers or a cached RPC.
 const response=await fetch(client.url+'/rest/v1/rpc/kx_federation_card_v1',{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+client.session.access_token},body:JSON.stringify({p_action:action,...args}),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assertCurrent();if(!response.ok)throw Error(C('error'));const result=await response.json();assertCurrent();return result;
}
const fld=(key,value)=>'<div><small>'+esc(C(key))+'</small><strong>'+esc(value||'—')+'</strong></div>';
const initials=name=>String(name||'F').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
const pngData=s=>typeof s==='string'&&s.length<800000&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s)?s:'';
export function federationCardFaces(card,{primary=card.primary_color,secondary=card.secondary_color,preview=false,logo=''}={}){
 const palette=clubCardPalette(primary,secondary);if(!palette)return '';
 const style='--fc-accent:'+palette.primary+';--fc-secondary:'+palette.secondary+';--fc-bg-primary:'+palette.bgPrimary+';--fc-bg-secondary:'+palette.bgSecondary+';--fc-deep:'+palette.deep+';--fc-panel:'+palette.panel+';--fc-ink:'+palette.ink+';--fc-muted:'+palette.muted;
 const qrUrl=!preview&&card.state==='active'?federationCardQr(card.token):'';
 const label=qrUrl?'':`<div class="kxfc-preview-label">${esc(C('preview'))}</div>`;
 const head=`<header class="kxfc-top"><strong>KOMBAX</strong><span>${esc(C('private'))}</span></header>`;
 const foot=`<footer class="kxfc-foot"><span>${esc(C('title'))}</span><b>#${esc(String(card.revision||'—'))}</b></footer>`;
 const mark=`<div class="kxfc-logo">${pngData(logo)?`<img alt="" src="${pngData(logo)}">`:`<b aria-hidden="true">${esc(initials(card.federation_name))}</b>`}<span>${esc(card.federation_name||'—')}</span></div>`;
 const front=head+label+mark+`<div class="kxfc-holder"><small>${esc(C('holder'))}</small><h3 data-long="${String(card.holder_name||'').length>38}">${esc(card.holder_name||'—')}</h3></div><div class="kxfc-fields">${fld('license',card.license_number)}${fld('discipline',card.discipline)}${fld('category',card.category)}${fld('season',card.season)}${fld('validUntil',card.expires_at)}</div>`+foot;
 const back=head+label+mark+`<small style="text-align:center">${esc(C('verification'))}</small><div class="kxfc-qr">${qrUrl?qrSvg(qrUrl,{size:320,margin:4}):esc(C('preview'))}</div><p>${esc(C('onlyValidity'))}</p>`+foot;
 return `<div class="kxfc-preview"><article class="kxfc-face" style="${style}">${front}</article><article class="kxfc-face" style="${style}">${back}</article></div>`;
}
async function rasterLogo(card){
 if(!card.logo_path)return '';
 try{
  const path=card.logo_path.split('/').map(encodeURIComponent).join('/'),u=new URL(client.url);
  if(u.protocol!=='https:')return '';
  const response=await fetch(u.origin+'/storage/v1/object/public/kombax-public-media/'+path,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000)});
  if(!response.ok)return '';const b=await response.blob();if(!/^image\/(?:png|jpeg|webp)$/.test(b.type)||b.size>5*1024*1024)return '';
  const uri=URL.createObjectURL(b);try{const img=new Image();img.src=uri;await img.decode();if(img.naturalWidth*img.naturalHeight>16000000)return '';const canvas=document.createElement('canvas');canvas.width=192;canvas.height=192;const factor=Math.min(192/img.naturalWidth,192/img.naturalHeight);canvas.getContext('2d').drawImage(img,(192-img.naturalWidth*factor)/2,(192-img.naturalHeight*factor)/2,img.naturalWidth*factor,img.naturalHeight*factor);return pngData(canvas.toDataURL('image/png'));}finally{URL.revokeObjectURL(uri);}
 }catch{return '';}
}
async function printFederationCard(popup,card,check,logo,onError){
 try{
  await check();
  const response=await fetch(CSS,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error(C('error'));const styles=await response.text();if(!styles.trim()||styles.length>50000)throw Error(C('error'));
  await check();
  popup.document.open();popup.document.write(`<!doctype html><html lang="${esc(document.documentElement.lang||'es')}"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>${esc(C('title'))}</title><style>${styles}
  @page{size:A4 portrait;margin:12mm}body{margin:0;background:#fff;color:#152134;font:14px Arial,sans-serif}.kxfc-print{display:grid;justify-items:center;gap:8mm;padding:10mm}.kxfc-print .kxfc-preview{grid-template-columns:repeat(2,54mm);gap:10mm}.kxfc-print .kxfc-face{width:54mm;height:85.6mm;aspect-ratio:auto;padding:2.5mm;border-radius:3mm;font-size:9px;outline:1px dashed #737373;outline-offset:1mm}.kxfc-print .kxfc-logo{min-height:27px}.kxfc-print .kxfc-logo img,.kxfc-print .kxfc-logo b{width:27px;height:27px;flex-basis:27px}.kxfc-print button{min-height:44px;background:#102030;color:#fff;border:0;border-radius:8px;cursor:pointer}@media print{.kxfc-print>p,.kxfc-print>button{display:none!important}.kxfc-print{padding:0}.kxfc-face{break-inside:avoid}}
  </style></head><body><main class="kxfc-print"><p>${esc(C('printHint'))}</p>${federationCardFaces(card,{logo})}<button disabled>${esc(C('print'))}</button></main></body></html>`);popup.document.close();
  const button=popup.document.querySelector('button');await Promise.all([...popup.document.images].map(img=>img.decode?.().catch(()=>{})));
  await check();button.disabled=false;
  button.onclick=async()=>{button.disabled=true;try{await check();popup.focus();popup.print();}catch{popup.close();onError();}finally{if(!popup.closed)button.disabled=false;}};
  popup.addEventListener('afterprint',()=>popup.close(),{once:true});
 }catch{try{popup.close();}catch{}onError();}
}
export function mountFederationCard(root,{federation=null,license=null,holderFilters=null,isCurrent=()=>true,rpc=federationCardRpc,sealRpc=clubCardAuthenticatedRpc,eventRecognitionRpc=eventFederationRecognitionRpc,authCheck=auth,scopeKey=scope,loadLogo=rasterLogo,openPopup=()=>window.open('','_blank','width=800,height=1000')}={}){
 ensureCss();const initial=scopeKey();let disposed=false,busy=false,card=null,items=null,popup=null,generation=0,printing=false,logo='',notice='';
 const live=()=>!disposed&&root.isConnected&&isCurrent()&&authCheck()&&scopeKey()===initial&&(!document.hidden||printing&&popup&&!popup.closed);
 const check=()=>{if(!live())throw Error(C('error'));};
 const dispose=()=>{if(disposed)return;disposed=true;clearInterval(timer);root.innerHTML='';card=null;items=null;logo='';try{popup?.close();}catch{}popup=null;window.removeEventListener(accountContextChanged,dispose);window.removeEventListener('hashchange',dispose);window.removeEventListener('popstate',dispose);window.removeEventListener('pagehide',dispose);document.removeEventListener('visibilitychange',hidden);root.closest('.modal-layer')?.removeEventListener('kx:modal-before-close',dispose);};
 const hidden=()=>{if(document.hidden&&!printing)dispose();};
 const timer=setInterval(()=>{if(!live())dispose();},200);
 window.addEventListener(accountContextChanged,dispose);window.addEventListener('hashchange',dispose);window.addEventListener('popstate',dispose);window.addEventListener('pagehide',dispose);document.addEventListener('visibilitychange',hidden);root.closest('.modal-layer')?.addEventListener('kx:modal-before-close',dispose,{once:true});
 const call=async(action,args={})=>{check();const result=await rpc(action,args,check);check();return result;};
 const args=()=>({p_federation:federation,p_license:license});
 const actionButton=(k,a,primary=false)=>`<button type="button" class="btn ${primary?'btn-primary':'btn-ghost'}" data-kxfc-action="${a}">${esc(C(k))}</button>`;
 const render=()=>{
  if(!live())return;
  const message=`<p class="kxfc-status" role="status">${esc(notice)}</p>`;
  if(!card){root.innerHTML=message+(items?`<div class="kxfc-list">${items.map(row=>`<button type="button" class="btn btn-ghost" data-kxfc-license="${esc(row.license_id)}">${row.can_guardian_withdraw&&!row.holder_name?esc(C('guardian_withdraw')):`${esc(row.federation_name||'—')} · ${esc(row.discipline||'—')} · ${esc(row.license_number||'—')} · ${esc(C(federationCardStatusKey(row.state)))}`}</button>`).join('')||esc(C('none'))}</div>`:'');root.querySelectorAll('[data-kxfc-license]').forEach(b=>b.onclick=()=>{const row=items.find(r=>r.license_id===b.dataset.kxfcLicense);if(!row||busy)return;federation=row.federation_id;license=row.license_id;void reload();});return;}
  const canEdit=card.can_issue||card.can_renew||card.can_design;
  root.innerHTML=message+`<p class="kxfc-status">${esc(C(federationCardStatusKey(card.state)))}</p>${card.guardian_required?`<p class="kxfc-consent">${esc(C('guardian_required'))}</p>`:''}<div data-kxfc-visual>${federationCardFaces(card,{logo,preview:card.state!=='active'})}</div><p>${esc(C('onlyValidity'))}</p>${canEdit?`<div class="kxfc-pair"><label>${esc(C('primary'))}<input type="color" data-kxfc-primary value="${card.primary_color}"></label><label>${esc(C('secondary'))}<input type="color" data-kxfc-secondary value="${card.secondary_color}"></label></div><label>${esc(C('design'))}<select data-kxfc-presets><option value="">—</option>${clubCardPalettes.map(x=>`<option value="${x.id}">${esc(clubCardCopy(x.label))}</option>`).join('')}</select></label>`:''}${card.can_guardian_allow?`<div class="kxfc-consent">${esc(C('guardian_policy'))}</div>`:''}${canEdit||card.can_revoke||card.can_guardian_allow||card.can_guardian_withdraw?`<div class="kxfc-consent"><label><input type="checkbox" data-kxfc-confirm> ${esc(C('confirm'))}</label><div class="kxfc-actions">${card.can_issue?actionButton('issue','issue',true):''}${card.can_renew?actionButton('renew','renew',true):''}${card.can_design?actionButton('design','design',true):''}${card.can_revoke?actionButton('revoke','revoke'):''}${card.can_guardian_allow?actionButton('guardian_allow','guardian_allow',true):''}${card.can_guardian_withdraw?actionButton('guardian_withdraw','guardian_withdraw'):''}</div></div><p>${esc(C('audit'))}</p>`:''}<div class="kxfc-actions">${card.state==='active'?actionButton('print','print',true):''}${items?actionButton('back','back'):''}</div>`;
  if(!holderFilters&&federation&&license&&releaseReady('privateClubCardFederationSeal20238')){
   const sealRoot=document.createElement('div');sealRoot.dataset.kxfcClubSeal='';root.append(sealRoot);const currentCard=card,currentFed=federation,currentLicense=license;
   void mountIssuerSeal(sealRoot,{federation:currentFed,license:currentLicense,rpc:sealRpc,isCurrent:()=>live()&&card===currentCard&&federation===currentFed&&license===currentLicense});
  }
  if(!holderFilters&&federation&&license&&releaseReady('eventFederationCredential20239')){const eventRoot=document.createElement('div');eventRoot.dataset.kxfcEventRecognition='';root.append(eventRoot);const currentCard=card,currentFed=federation,currentLicense=license;void mountIssuerEventRecognition(eventRoot,{federation:currentFed,license:currentLicense,rpc:eventRecognitionRpc,isCurrent:()=>live()&&card===currentCard&&federation===currentFed&&license===currentLicense});}
  const primary=root.querySelector('[data-kxfc-primary]'),secondary=root.querySelector('[data-kxfc-secondary]'),confirm=root.querySelector('[data-kxfc-confirm]');
  const draw=()=>{if(!canEdit||!live())return;const changed=primary.value!==card.primary_color||secondary.value!==card.secondary_color;root.querySelector('[data-kxfc-visual]').innerHTML=federationCardFaces(card,{logo,primary:primary.value,secondary:secondary.value,preview:changed||card.state!=='active'});const p=root.querySelector('[data-kxfc-action="print"]');if(p)p.disabled=changed||busy;};
  primary?.addEventListener('input',()=>{if(confirm)confirm.checked=false;draw();update();});secondary?.addEventListener('input',()=>{if(confirm)confirm.checked=false;draw();update();});
  root.querySelector('[data-kxfc-presets]')?.addEventListener('change',e=>{const palette=clubCardPalettes.find(x=>x.id===e.target.value);if(!palette)return;primary.value=palette.primary;secondary.value=palette.secondary;if(confirm)confirm.checked=false;draw();update();});
  const update=()=>root.querySelectorAll('[data-kxfc-action]').forEach(b=>{if(!['print','back'].includes(b.dataset.kxfcAction))b.disabled=busy||!confirm?.checked;});
  confirm?.addEventListener('change',update);update();
  root.querySelectorAll('[data-kxfc-action]').forEach(b=>b.onclick=()=>{
   if(!live()||busy)return;const a=b.dataset.kxfcAction;
   if(a==='back'){card=null;logo='';notice='';render();return;}
   if(a==='print'){
    if(b.disabled||card.state!=='active')return;const snapshot=card;try{popup=openPopup();if(!popup)throw Error(C('error'));popup.opener=null;}catch{notice=C('error');render();return;}
    printing=true;
    const valid=async()=>{check();const fresh=federationCardDto(await call('get',args()),{federation,license});if(card!==snapshot||!fresh||fresh.state!=='active'||fresh.revision!==snapshot.revision||fresh.token!==snapshot.token||fresh.logo_path!==snapshot.logo_path)throw Error(C('error'));};
    void printFederationCard(popup,snapshot,valid,logo,()=>{printing=false;if(live()){notice=C('error');card=null;void reload();}});
    return;
   }
   if(!confirm?.checked)return;const allowed=({issue:card.can_issue,renew:card.can_renew,design:card.can_design,revoke:card.can_revoke,guardian_allow:card.can_guardian_allow,guardian_withdraw:card.can_guardian_withdraw})[a];
   if(!allowed)return;const rev=card.revision,p={confirmed:true};if(['issue','renew','design'].includes(a)){if(!clubCardColor(primary?.value)||!clubCardColor(secondary?.value))return;p.primary_color=primary.value;p.secondary_color=secondary.value;}if(a==='guardian_allow')p.policy='federation-private-card-20226-v1';
   busy=true;update();try{popup?.close();}catch{}popup=null;printing=false;
   void (async()=>{try{const fresh=federationCardDto(await call(a,{...args(),p_revision:rev,p_payload:p}),{federation,license});if(!fresh)throw Error(C('error'));card=fresh;notice='';}catch{notice=C('error');card=null;}finally{busy=false;if(live()){render();if(!card)void reload(true);}}})();
  });
 };
 async function reload(keepNotice=false){
  if(!live()||busy)return;const g=++generation;busy=true;card=null;logo='';if(!keepNotice)notice=C('loading');render();
  try{
   if(federation&&license){const value=federationCardDto(await call('get',args()),{federation,license});if(!value)throw Error(C('error'));const img=await loadLogo(value);check();if(g!==generation)return;card=value;logo=pngData(img);}
   else{const result=federationCardMine(await call('mine',{p_payload:holderFilters||{}}));if(!result)throw Error(C('error'));items=result;}
   if(!keepNotice)notice='';
  }catch{if(live())notice=C('error');}
  finally{busy=false;if(live())render();}
 }
 void reload();return {dispose,reload};
}
export function openFederationCard(federation,license,{isCurrent=()=>true}={}){
 if(!clubCardUuid(federation)||!clubCardUuid(license)||!auth()||!isCurrent())return;
 const modal=openDetail({title:C('title'),subtitle:C('private'),width:'870px',body:'<div class="kxfc-root"></div>',closeMode:'back'});
 return mountFederationCard(modal.wrap.querySelector('.kxfc-root'),{federation,license,isCurrent});
}
export function openFederationCardsForHolder({memberId=null,clubId=null,profileId=null,isCurrent=()=>true}={}){
 if(!auth()||!isCurrent()||(memberId===null)!==(clubId===null)||memberId&&(!clubCardUuid(memberId)||!clubCardUuid(clubId)||profileId)||profileId&&!clubCardUuid(profileId))return;
 const modal=openDetail({title:C('title'),subtitle:C('private'),width:'870px',body:'<div class="kxfc-root"></div>',closeMode:'back'});
 return mountFederationCard(modal.wrap.querySelector('.kxfc-root'),{holderFilters:{member_id:memberId,club_id:clubId,profile_id:profileId},isCurrent});
}
