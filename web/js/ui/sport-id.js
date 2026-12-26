import {state} from '../core/state.js';
import {readWorkspaceLocation} from '../core/workspace-location.js';
import {has} from '../core/permissions.js';
import {backend} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {KOMBAX_BRAND} from '../core/platform.js';
import {esc,humanError} from '../core/utils.js';
import {openDetail,toast} from './components.js';
import {qrSvg} from '../modules/kombax-event-visuals.js';
import {releaseReady} from '../core/release-readiness.js';
import {readSportIdPortrait,saveSportIdPortrait,removeSportIdPortrait,sportIdPhotoAdultReady,sportIdPhotoSameCard,sportIdPhotoPayload} from '../core/sport-id-photo.js';
import {sportIdCopy as C,SPORT_ID_TIERS,sportIdUuid,sportIdNumber,sportIdLink,sportIdTier,sportIdTierName,sportIdRoleLabel,sportIdRolesFor,sportIdMayRequestHigher,sportIdActive,sportIdBadgeHtml,sportIdClubEligibleRows,sportIdClubIssueResult} from '../core/sport-id-model.js';
const styleUrl=()=>new URL('/css/kombax-sport-id.css',location.origin).href;
const logoUrl=()=>new URL(KOMBAX_BRAND.symbolWhite,new URL('/',location.origin)).href;
function ensureStyle(){if(document.getElementById('kx-sid-styles'))return;const el=document.createElement('link');el.id='kx-sid-styles';el.rel='stylesheet';el.href=styleUrl();document.head.appendChild(el);}
const field=(name,label,max,value='')=>'<label><span>'+esc(C(label))+'</span><input name="'+esc(name)+'" maxlength="'+max+'" value="'+esc(value??'')+'"></label>';
const option=(value,label)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>';
const date=value=>value?String(value).slice(0,10):'—';
import {makeClubPortrait,clubPortraitData} from '../core/club-card-portrait.js';
import {sportPrintPhotoCopy as P} from '../i18n/sport-print-photo-copy.js';
import {sportIdDesignCopy as D} from '../i18n/sport-id-design-copy.js';
import {sportIdDesignStyle,sportIdDesignKey} from '../core/sport-id-design.js';
import {mountSportIdDesignPicker} from './sport-id-design-picker.js';
const localPhoto=async(file,current)=>{try{return await makeClubPortrait(file,current);}catch{throw Error(C('photoError'));}};
export function sportIdFaces(card,{photo='',preview=false,design=null}={}){
 const tier=sportIdTier(card?.tier),name=card?.name||'—',link=!preview&&sportIdActive(card)?sportIdLink(card.token):'';
 const number=link?sportIdNumber(card.id):'—';
 const portrait=clubPortraitData(photo)?'<img alt="" src="'+photo+'">':'<div class="kx-sid-portrait-placeholder" aria-hidden="true"><i></i><b></b></div>';
 const logo='<img class="kx-sid-symbol" src="'+esc(logoUrl())+'" alt="">';
 const brand='<div class="kx-sid-brand">'+logo+'<strong>KOMBAX</strong></div>';
 const style=sportIdDesignStyle(design),appearance=style?' data-sid-custom="'+esc(style.theme)+'" data-sid-mono="'+esc(style.mono)+'" style="'+esc(style.css)+'"':'';
 const watermark=preview?'<div class="kx-sid-watermark">'+esc(C('preview'))+'</div>':'';
 const details=[['discipline',card?.discipline],['club',card?.club],['federation',card?.federation]].filter(x=>x[1]).map(([k,v])=>'<div><small>'+esc(C(k))+'</small><b>'+esc(v)+'</b></div>').join('');
 return '<div class="kx-sid-faces"><article class="kx-sid-face kx-sid-front" data-tier="'+tier+'"'+appearance+'>'+watermark+brand+'<div class="kx-sid-heading">SPORT ID</div><div class="kx-sid-role">'+esc(C('declaredRole'))+': '+esc(sportIdRoleLabel(card?.role))+'</div><div class="kx-sid-person"><div class="kx-sid-portrait">'+portrait+'</div><div class="kx-sid-holder"><small>'+esc(C('holder'))+'</small><h2>'+esc(name)+'</h2><span>'+esc(sportIdTierName(tier))+'</span></div></div><div class="kx-sid-fields"><div><small>ID KOMBAX</small><b>'+esc(number)+'</b></div>'+details+'</div><div class="kx-sid-validity"><span>'+esc(C('validUntil'))+'</span><b>'+esc(link?date(card.expires_at):'—')+'</b></div><div class="kx-sid-foot">KOMBAX.ES</div></article><article class="kx-sid-face kx-sid-back" data-tier="'+tier+'"'+appearance+'>'+watermark+brand+'<div class="kx-sid-heading">'+esc(C('verification'))+'</div><p>'+esc(C('scan'))+'</p><div class="kx-sid-qr">'+(link?qrSvg(link,{size:320,margin:4}):'<span>'+esc(C('previewQr'))+'</span>')+'</div><strong class="kx-sid-number">'+esc(number)+'</strong><p>'+esc(C('privacyQr'))+'</p><div class="kx-sid-disclaimer">'+esc(C('declarationNote'))+' '+esc(C('disclaimer'))+'</div><div class="kx-sid-foot">CONNECT · COMPETE · GROW</div></article></div>';
}
export async function fillSportIdBadges(root){
 if(!root?.isConnected)return;ensureStyle();
 const nodes=[...root.querySelectorAll('[data-kx-sid-social],[data-kx-sid-athlete]')];
 if(!nodes.length)return;
 const ids=[...new Set(nodes.map(n=>n.dataset.kxSidSocial).filter(sportIdUuid))].slice(0,60);
 const athlete=nodes.map(n=>n.dataset.kxSidAthlete).find(sportIdUuid)||null;
 try{const data=await backend.publicRpc('kx_sport_id_badges_v1',{p_social:ids,p_athlete:athlete});for(const n of nodes){if(!n.isConnected)continue;const id=n.dataset.kxSidSocial||n.dataset.kxSidAthlete;n.innerHTML=sportIdBadgeHtml(data?.[id]);}}catch{/* Feature remains hidden until server is enabled. */}
}
async function printCard(card,photo,isCurrent,loadCurrent=null,verifyPhoto=null,design=null){
 const popup=window.open('','_blank','width=850,height=1040');
 if(!popup){toast(C('popup'),'warning');return;}
 popup.opener=null;
 let interval=0;
 const closePrivate=()=>{clearInterval(interval);window.removeEventListener('pagehide',closePrivate);try{if(!popup.closed){popup.document.body?.replaceChildren();popup.close();}}catch{}};
 interval=window.setInterval(()=>{if(popup.closed||!isCurrent())closePrivate();},400);window.addEventListener('pagehide',closePrivate,{once:true});
 try{
  const verifyCurrent=async()=>{
   if(!isCurrent()||!sportIdActive(card))throw Error(C('invalid'));
   const verified=await backend.publicRpc('kx_sport_id_verify_v1',{p_token:card.token});
   if(loadCurrent){const current=await loadCurrent();if(!current||current.id!==card.id||current.token!==card.token||current.updated_at!==card.updated_at||!sportIdActive(current))throw Error(C('invalid'));}
   if(verifyPhoto)await verifyPhoto();
   if(!isCurrent()||!sportIdActive(card)||!verified?.valid||verified.tier!==card.tier||verified.number!==sportIdNumber(card.id)||verified.role!==card.role||Date.parse(verified.expires_at)!==Date.parse(card.expires_at))throw Error(C('invalid'));
  };
  await verifyCurrent();
  const response=await fetch(styleUrl(),{credentials:'same-origin',signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error(C('notAvailable'));
  const css=await response.text();if(!css.trim()||css.length>100000)throw Error(C('notAvailable'));
  const imageResponse=await fetch(logoUrl(),{credentials:'same-origin',signal:AbortSignal.timeout(6000)});
  if(!imageResponse.ok)throw Error(C('notAvailable'));const imageBlob=await imageResponse.blob();
  if(!/^image\/(svg\+xml|webp|png|jpeg)$/i.test(imageBlob.type)||imageBlob.size>524288)throw Error(C('notAvailable'));
  const logoData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(imageBlob);});
  const d=popup.document;d.open();
  d.write('<!doctype html><html lang="'+esc(document.documentElement.lang||'es')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>KOMBAX Sport ID</title><style>@page{size:A4 portrait;margin:12mm}body{margin:0;background:#fff;color:#161616;font:14px Arial,sans-serif}.kx-sid-print-sheet{padding:10mm;display:grid;gap:8mm;justify-content:center}.kx-sid-print-sheet .kx-sid-faces{display:grid;grid-template-columns:repeat(2,54mm);gap:10mm}.kx-sid-print-sheet .kx-sid-face{width:54mm;height:85.6mm;font-size:2.6mm;break-inside:avoid}.kx-sid-print-sheet .kx-sid-face{outline:1px dashed #737373;outline-offset:1mm}.kx-sid-print-help{text-align:center}.kx-sid-print-button{padding:10px 20px;cursor:pointer}@media print{.kx-sid-print-help,.kx-sid-print-button{display:none!important}.kx-sid-print-sheet{padding:0}.kx-sid-face{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><main class="kx-sid-print-sheet"><p class="kx-sid-print-help">'+esc(C('printHint'))+'</p>'+sportIdFaces(card,{photo,design})+'<button class="kx-sid-print-button" type="button">'+esc(C('print'))+'</button></main></body></html>');d.close();
  const sheet=d.createElement('style');sheet.textContent=css;d.head.insertBefore(sheet,d.querySelector('style'));for(const img of d.querySelectorAll('.kx-sid-symbol'))img.src=logoData;
  const printButton=d.querySelector('button');
  printButton.disabled=true;
  printButton.onclick=async()=>{printButton.disabled=true;try{await verifyCurrent();popup.print();}catch(e){closePrivate();toast(humanError(e)||C('invalid'),'error');}finally{printButton.disabled=false;}};
  await Promise.all([...d.images].map(img=>img.decode?.().catch(()=>{})));
  await verifyCurrent();printButton.disabled=false;popup.focus();popup.print();
 }catch(e){closePrivate();toast(humanError(e)||C('invalid'),'error');}
}
function mountSportIdQuickTools(preview,picker,file,live){
 const bar=document.createElement('div');bar.className='kx-sid-quick-tools';bar.innerHTML='<button class="btn btn-ghost" type="button" data-sid-quick-design>'+esc(D(5))+'</button><button class="btn btn-primary" type="button" data-sid-quick-photo>'+esc(D(6))+'</button>';
 preview.before(bar);bar.querySelector('[data-sid-quick-design]').onclick=()=>{if(live())picker.root.scrollIntoView({block:'start'});};bar.querySelector('[data-sid-quick-photo]').onclick=()=>{if(live()&&!file.disabled)file.click();};
 return {disablePhoto(v){bar.querySelector('[data-sid-quick-photo]').disabled=Boolean(v);}};
}
export async function openSportId({profileId=null,studentContext=false,roleHint=null}={}){
 if(!state.session?.id||state.session.support_mode)return;
 ensureStyle();
 const sessionId=state.session.id,sessionClub=state.session.club_id,sessionRole=state.session.rol,space=readWorkspaceLocation();
 const {wrap}=openDetail({title:'KOMBAX Sport ID',subtitle:C('intro'),width:'980px',body:'<div class="kx-sid-workspace"><div data-kx-sid-preview></div><div data-kx-sid-form><p role="status">'+esc(C('loading'))+'</p></div></div>'});
 const live=()=>wrap.isConnected&&state.session?.id===sessionId&&state.session.club_id===sessionClub&&state.session.rol===sessionRole&&readWorkspaceLocation()===space&&!state.session.support_mode;
 const preview=wrap.querySelector('[data-kx-sid-preview]'),host=wrap.querySelector('[data-kx-sid-form]');
 let available=true,card=null,photo='',photoSeq=0,busy=false;
 const persistEnabled=releaseReady('sportIdPrivatePortrait');
 let portraitId=null,photoSource='none',portraitState='idle',portraitRequest=null,stalePhoto=false,localChoice=false,photoDecoding=false;
 const [profilesRes,memberRes,cardRes]=await Promise.allSettled([repos.kombaxProfiles.mine(),repos.kombaxMemberships.active(),backend.globalReadRpc('kx_sport_id_mine_v1',{})]);
 if(!live())return;
 available=cardRes.status==='fulfilled';card=available?cardRes.value:null;
 const profiles=(profilesRes.status==='fulfilled'&&Array.isArray(profilesRes.value)?profilesRes.value:[]).filter(p=>sportIdUuid(p.id)&&p.estado==='activo'&&(!p.moderacion_estado||p.moderacion_estado==='normal')&&sportIdRolesFor(p).length);
 const member=(memberRes.status==='fulfilled'&&Array.isArray(memberRes.value)?memberRes.value:[]).some(m=>m.modo==='alumno');
 const options=new Map(profiles.map(p=>[p.id,p]));
 if(profileId&&!options.has(profileId)){host.textContent=C('notAvailable');return;}
 const requestedProfile=studentContext?'':options.has(profileId)?profileId:options.has(card?.profile_id)?card.profile_id:'';
 const cardMatchesSelection=card&&(card.profile_id??'')===requestedProfile;
 const roleTitle=esc(C('role'));
 host.innerHTML='<form class="kx-sid-form"><label><span>'+esc(C('identity'))+'</span><select name="profile">'+option('',C('account'))+profiles.map(p=>option(p.id,p.nombre_publico||p.tipo)).join('')+'</select></label><label><span>'+roleTitle+'</span><select name="role"></select></label><label><span>'+esc(C('requestedTier'))+'</span><select name="tier">'+SPORT_ID_TIERS.map(v=>option(v,sportIdTierName(v))).join('')+'</select></label><small>'+esc(C('tierPolicy'))+'</small><small>'+esc(C('declarationNote'))+'</small>'+field('discipline','discipline',80,cardMatchesSelection?card.discipline:'')+field('club','club',100,cardMatchesSelection?card.club:'')+field('federation','federation',100,cardMatchesSelection?card.federation:'')+'<label><span>'+esc(P(0))+'</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"><small>'+esc(P(2))+'</small></label>'+(persistEnabled?'<fieldset class="kx-sid-photo-private" data-sid-photo-panel><legend>'+esc(C('photoPrivateTitle'))+'</legend><p>'+esc(C('photoPrivateAdultOnly'))+'</p><p data-sid-photo-state role="status" aria-live="polite"></p><label class="kx-sid-check"><input type="checkbox" data-sid-photo-consent><span>'+esc(C('photoPrivateConsent'))+'</span></label><div class="kx-sid-actions"><button type="button" class="btn btn-ghost" data-sid-photo-save>'+esc(C('photoPrivateSave'))+'</button><button type="button" class="btn btn-ghost" data-sid-photo-remove>'+esc(C('photoPrivateRemove'))+'</button><button type="button" class="btn btn-ghost" data-sid-photo-refresh>'+esc(C('photoPrivateRefresh'))+'</button></div></fieldset>':'')+'<label class="kx-sid-check"><input name="share_name" type="checkbox"><span>'+esc(C('shareName'))+'</span></label><label class="kx-sid-check"><input name="show_badge" type="checkbox"><span>'+esc(C('shareBadge'))+'</span></label><p class="kx-sid-policy">'+esc(C('adultPolicy'))+' '+esc(C('disclaimer'))+'</p><div class="kx-sid-actions"><button type="submit" class="btn btn-primary" data-kx-sid-save>'+esc(C('save'))+'</button><button type="button" class="btn btn-ghost" data-kx-sid-print disabled>'+esc(C('print'))+'</button></div><p role="status" data-kx-sid-status aria-live="polite"></p></form>';
 const revocation=document.createElement('div');revocation.className='kx-sid-actions';revocation.innerHTML='<label class="kx-sid-check"><input type="checkbox" data-kx-revoke-confirm><span>'+esc(C('selfRevokeConfirm'))+'</span></label><button type="button" class="btn btn-danger" data-kx-sid-revoke disabled>'+esc(C('selfRevoke'))+'</button>';host.append(revocation);const revokeCheck=revocation.querySelector('input'),revokeButton=revocation.querySelector('button');
 const form=host.querySelector('form'),control=k=>form.elements.namedItem(k),status=host.querySelector('[data-kx-sid-status]'),save=host.querySelector('[data-kx-sid-save]'),print=host.querySelector('[data-kx-sid-print]');
 const photoStatus=host.querySelector('[data-sid-photo-state]'),photoConsent=host.querySelector('[data-sid-photo-consent]'),persistSave=host.querySelector('[data-sid-photo-save]'),persistRemove=host.querySelector('[data-sid-photo-remove]'),persistRefresh=host.querySelector('[data-sid-photo-refresh]');
 const clearLocal=document.createElement('button');clearLocal.type='button';clearLocal.className='btn btn-ghost';clearLocal.textContent=P(1);control('photo').closest('label').after(clearLocal);
 const clearConsent=()=>{if(photoConsent)photoConsent.checked=false;portraitRequest=null;};
 control('profile').value=requestedProfile;if(studentContext)control('profile').disabled=true;
 const designPicker=mountSportIdDesignPicker(control('photo').closest('label'),{scope:sportIdDesignKey(sessionId,requestedProfile),live,persist:true,onChange:()=>draw()});
 const quickTools=mountSportIdQuickTools(preview,designPicker,control('photo'),live);

 function syncPrivacy(){const matches=card&&(card.profile_id??'')===control('profile').value;control('share_name').checked=matches&&card.share_name===true;control('show_badge').checked=matches&&card.show_badge===true;control('share_name').disabled=control('show_badge').disabled=card?.can_share_public===false;}
 syncPrivacy();
 function refreshRoles(preferred){const p=options.get(control('profile').value),roles=sportIdRolesFor(p),old=preferred||control('role').value;control('role').innerHTML=roles.map(v=>option(v,sportIdRoleLabel(v))).join('');control('role').value=roles.includes(old)?old:roles[0];for(const o of control('tier').options)o.disabled=o.value!=='sport'&&!sportIdMayRequestHigher(p);if(control('tier').selectedOptions[0]?.disabled)control('tier').value='sport';control('show_badge').disabled=!p||card?.can_share_public===false;if(!p||card?.can_share_public===false)control('show_badge').checked=false;}
 refreshRoles(cardMatchesSelection?card.role:card?null:studentContext&&member?'athlete':roleHint);control('tier').value=cardMatchesSelection&&SPORT_ID_TIERS.includes(card.requested_tier)?card.requested_tier:'sport';if(control('tier').selectedOptions[0]?.disabled)control('tier').value='sport';
 function draft(){const p=options.get(control('profile').value);return {profile_id:p?.id||null,role:control('role').value,requested_tier:control('tier').value,name:p?.nombre_publico||[state.session?.nombre,state.session?.apellidos].filter(Boolean).join(' '),discipline:control('discipline').value.trim(),club:control('club').value.trim(),federation:control('federation').value.trim(),share_name:control('share_name').checked,show_badge:control('show_badge').checked};}
 const same=(d)=>card&&['profile_id','role','requested_tier','discipline','club','federation','share_name','show_badge'].every(k=>(card[k]??null)===(d[k]??null));
 const exactScope=()=>card&&(card.profile_id??null)===draft().profile_id&&card.role===draft().role;
 const canPersist=()=>persistEnabled&&exactScope()&&same(draft())&&sportIdPhotoAdultReady(card);
 function draw(message=''){
  const d=draft(),valid=same(d)&&sportIdActive(card);
  preview.innerHTML=sportIdFaces(valid?card:{...d,tier:d.requested_tier},{photo,preview:!valid,design:designPicker.value()});designPicker.disable(busy);control('photo').disabled=busy;quickTools.disablePhoto(busy);save.disabled=!available||busy||card?.state==='revoked';
  clearLocal.disabled=busy||(!photo&&!photoDecoding);print.title=valid?'':P(4);
  print.disabled=!valid||busy||photoDecoding||portraitState==='loading'||(stalePhoto&&!localChoice);
  revocation.hidden=!available||!card||card.state!=='active'||(card.profile_id??null)!==d.profile_id;revocation.style.display=revocation.hidden?'none':'';revokeButton.disabled=revocation.hidden||busy||!revokeCheck.checked;
  if(photoStatus){const usable=canPersist(),ready=['ready','missing'].includes(portraitState);photoConsent.disabled=!usable||!ready||busy||photoDecoding||photoSource!=='local'||!photo;persistSave.disabled=photoConsent.disabled||!photoConsent.checked;persistRemove.disabled=!usable||!ready||busy||!portraitId;persistRefresh.disabled=!usable||busy||portraitState==='loading';photoStatus.textContent=!usable?C('photoPrivateRequiresCard'):portraitState==='loading'?C('loading'):['error','missing'].includes(portraitState)?C('photoPrivateLoadError'):photoSource==='stored'?C('photoPrivateStored'):C('photoPrivateLocal');}
  status.textContent=message||(!available?C('loadFailed'):card?.state==='revoked'?C('selfRevoked'):valid?card.requested_tier!==card.tier?C('pending'):C('active'):C('draft'));
 }
 function resetPhoto(){++photoSeq;photo='';photoSource='none';portraitId=null;portraitState='idle';stalePhoto=false;localChoice=false;photoDecoding=false;control('photo').value='';clearConsent();}
 function safelyDispose(){resetPhoto();preview.querySelectorAll('.kx-sid-portrait img').forEach(img=>img.remove());}
 clearLocal.onclick=()=>{if(!live()||busy)return;++photoSeq;clearConsent();photo='';photoSource='local';localChoice=true;photoDecoding=false;control('photo').value='';if(portraitState==='loading')portraitState='idle';draw();if(canPersist()&&portraitState==='idle')void refreshPortrait({preserveLocal:true});};
 const observer=new MutationObserver(()=>{if(!live()){observer.disconnect();safelyDispose();window.removeEventListener('pagehide',safelyDispose);}});observer.observe(document.body,{childList:true,subtree:true});window.addEventListener('pagehide',safelyDispose,{once:true});
 async function refreshPortrait({preserveLocal=false}={}){
  if(!canPersist())return;
  const issued=card,n=++photoSeq;portraitState='loading';clearConsent();draw();
  try{const out=await readSportIdPortrait(issued);if(!live()||n!==photoSeq||!canPersist()||!sportIdPhotoSameCard(card,issued))return;portraitId=out.id;portraitState=out.unavailable?'missing':'ready';stalePhoto=out.unavailable===true;if(!preserveLocal||!localChoice){photo=out.photo;photoSource=out.id&&!out.unavailable?'stored':'none';localChoice=false;}draw();}
  catch{if(!live()||n!==photoSeq||!sportIdPhotoSameCard(card,issued))return;portraitId=null;portraitState='error';stalePhoto=true;if(!localChoice){photo='';photoSource='none';}draw(C('photoPrivateLoadError'));}
 }
 function identityChanged(){resetPhoto();draw();void refreshPortrait();}
 control('profile').addEventListener('change',()=>{revokeCheck.checked=false;const matched=card&&(card.profile_id??'')===control('profile').value;for(const field of ['discipline','club','federation'])control(field).value=matched?card[field]||'':'';control('tier').value=matched?card.requested_tier:'sport';syncPrivacy();refreshRoles(matched?card.role:null);designPicker.setScope(sportIdDesignKey(sessionId,control('profile').value));identityChanged();});
 control('role').addEventListener('change',identityChanged);
 revokeCheck.addEventListener('change',()=>draw());revokeButton.addEventListener('click',async()=>{if(!live()||busy||!revokeCheck.checked||revocation.hidden)return;busy=true;draw(C('loading'));try{const out=await backend.globalWriteRpc('kx_sport_id_self_revoke_v1',{p_card:card.id,p_expected_updated_at:card.updated_at});if(!live())return;if(out?.id!==card.id||out.state!=='revoked')throw Error(C('notAvailable'));card={...card,...out,token:null,share_name:false,show_badge:false};resetPhoto();syncPrivacy();toast(C('selfRevoked'));}catch(e){if(live())toast(humanError(e),'error');}finally{busy=false;if(live())draw();}});
 function changeDraft(){clearConsent();if(photoDecoding){++photoSeq;photoDecoding=false;control('photo').value='';photo='';photoSource='none';localChoice=false;}if(persistEnabled&&exactScope()&&!same(draft())){++photoSeq;portraitState='idle';portraitId=null;if(photoSource==='stored'){photo='';photoSource='none';stalePhoto=true;}}draw();if(canPersist()&&portraitState==='idle')void refreshPortrait({preserveLocal:true});}
 form.addEventListener('input',e=>{if(e.target.name&&e.target.name!=='photo'&&e.target.name!=='profile'&&e.target.name!=='role')changeDraft();});
 form.addEventListener('change',e=>{if(e.target.name&&e.target.name!=='photo'&&e.target.name!=='profile'&&e.target.name!=='role')changeDraft();});
 control('photo').addEventListener('change',async()=>{const seq=++photoSeq;clearConsent();if(portraitState==='loading')portraitState='idle';photoDecoding=true;photo='';photoSource='none';localChoice=false;draw();try{const file=control('photo').files[0];const next=file?await localPhoto(file,()=>live()&&seq===photoSeq):'';if(live()&&seq===photoSeq){photoDecoding=false;photo=next;photoSource='local';localChoice=true;draw(next?P(3):'');if(canPersist()&&portraitState==='idle')void refreshPortrait({preserveLocal:true});}}catch(e){if(live()&&seq===photoSeq){photoDecoding=false;photo='';photoSource='none';localChoice=false;control('photo').value='';draw(humanError(e)||C('photoError'));if(canPersist()&&portraitState==='idle')void refreshPortrait();}}});
 if(photoConsent)photoConsent.onchange=()=>{portraitRequest=null;draw();};
 if(persistRefresh)persistRefresh.onclick=()=>{if(live()&&!busy)void refreshPortrait({preserveLocal:true});};
 if(persistSave)persistSave.onclick=async()=>{if(!live()||busy||!canPersist()||!photoConsent.checked||photoSource!=='local'||!photo||!['ready','missing'].includes(portraitState))return;const issued=card,expected=portraitId,local=photo,n=photoSeq;portraitRequest??=crypto.randomUUID();busy=true;draw();
  try{const id=await saveSportIdPortrait(issued,local,expected,true,portraitRequest);if(!live()||n!==photoSeq||!canPersist()||!sportIdPhotoSameCard(card,issued))return;const out=await readSportIdPortrait(issued);if(!live()||n!==photoSeq||!canPersist()||!sportIdPhotoSameCard(card,issued))return;if(out.id!==id||out.unavailable)throw Error('SID_PHOTO_STALE');photo=out.photo;photoSource='stored';portraitId=out.id;portraitState='ready';localChoice=false;stalePhoto=false;control('photo').value='';clearConsent();toast(C('photoPrivateStored'));}
  catch{if(live()&&n===photoSeq){portraitState='error';stalePhoto=true;status.textContent=C('photoPrivateLoadError');}}
  finally{busy=false;if(live())draw(status.textContent);}
 };
 if(persistRemove)persistRemove.onclick=async()=>{if(!live()||busy||!canPersist()||!portraitId||!['ready','missing'].includes(portraitState)||!window.confirm(C('photoPrivateRemoveConfirm')))return;const issued=card,expected=portraitId,n=photoSeq;busy=true;draw();try{await removeSportIdPortrait(issued,expected);if(!live()||n!==photoSeq||!canPersist()||!sportIdPhotoSameCard(card,issued))return;resetPhoto();portraitState='ready';toast(C('photoPrivateRemoved'));}catch{if(live()&&n===photoSeq){portraitState='error';stalePhoto=true;photo='';photoSource='none';localChoice=false;status.textContent=C('photoPrivateLoadError');}}finally{busy=false;if(live())draw();}};
 form.addEventListener('submit',async e=>{e.preventDefault();if(!live()||busy||!available||card?.state==='revoked'||!form.reportValidity())return;const d=draft(),before=card;busy=true;draw(C('loading'));try{const out=await backend.globalWriteRpc('kx_sport_id_request_v1',{p_profile:d.profile_id,p_role:d.role,p_tier:d.requested_tier,p_discipline:d.discipline,p_club:d.club,p_federation:d.federation,p_share_name:d.share_name,p_show_badge:d.show_badge});if(!live())return;if(!sportIdUuid(out?.id)||!sportIdUuid(out?.token))throw Error(C('notAvailable'));card=out;syncPrivacy();refreshRoles(card.role);if(!sportIdPhotoSameCard(before,card)){const keepLocal=localChoice&&photoSource==='local'&&(d.profile_id??null)===(card.profile_id??null)&&d.role===card.role;const kept=keepLocal?photo:'';resetPhoto();if(keepLocal){photo=kept;photoSource='local';localChoice=true;}}toast(C('saved'));}catch(e){if(live()){const msg=String(e?.message||'');status.textContent=msg.includes('SPORT_ID_ADULT_REQUIRED')?C('ageMissing')+' '+C('adultPolicy'):msg.includes('SPORT_ID_VERIFICATION_REQUIRED')?C('tierPolicy'):humanError(e);return;}}finally{busy=false;if(live()){draw(status.textContent===C('loading')?'':status.textContent);if(canPersist()&&portraitState==='idle')void refreshPortrait({preserveLocal:true});}}});
 print.addEventListener('click',()=>{if(live()&&!busy&&!print.disabled&&same(draft())&&sportIdActive(card)){const issued=card,issuedPhoto=photo,issuedVersion=photoSeq,storedId=photoSource==='stored'?portraitId:null,style=designPicker.value(),styleVersion=designPicker.serial();void printCard(issued,issuedPhoto,()=>live()&&!busy&&card===issued&&same(draft())&&photoSeq===issuedVersion&&photo===issuedPhoto&&designPicker.serial()===styleVersion,()=>backend.globalReadRpc('kx_sport_id_mine_v1',{}),storedId?async()=>{const latest=await readSportIdPortrait(issued);if(latest.id!==storedId||latest.photo!==issuedPhoto)throw Error(C('invalid'));}:null,style);}});
 draw();void refreshPortrait();
}

// Club issuance is deliberately separate from personal requests. Only server-supplied
// eligible members can be selected; the issue RPC authenticates and rechecks every rule.
export async function openClubSportId(){
 const session=state.session,clubId=session?.club_id,actor=session?.id,role=session?.rol,space=readWorkspaceLocation();
 if(!sportIdUuid(clubId)||!sportIdUuid(actor)||session.support_mode||!has(session,'member'))return;
 ensureStyle();
 const {wrap}=openDetail({title:'KOMBAX Sport ID',subtitle:C('clubIssueIntro'),width:'980px',body:'<div class="kx-sid-workspace"><div data-kx-sid-preview></div><div data-kx-sid-form><p role="status">'+esc(C('loading'))+'</p></div></div>'});
 const live=()=>wrap.isConnected&&state.session?.id===actor&&state.session.club_id===clubId&&!state.session.support_mode&&has(state.session,'member')&&state.session.rol===role&&readWorkspaceLocation()===space;
 const preview=wrap.querySelector('[data-kx-sid-preview]'),host=wrap.querySelector('[data-kx-sid-form]');
 let rows=[];
 try{
  const result=await backend.globalReadRpc('kx_sport_id_club_eligible_v1',{p_club:clubId});
  if(!live())return;
  rows=sportIdClubEligibleRows(result);
 }catch{if(live())host.textContent=C('clubUnavailable')+' '+C('clubPolicy');return;}
 if(!rows.length){host.textContent=C('clubEmpty')+' '+C('clubPolicy')+' '+C('clubEligibilityDetails');return;}
 const eligible=new Map(rows.map(r=>[r.socio_id,r]));
 host.innerHTML='<form class="kx-sid-form"><label><span>'+esc(C('clubStudent'))+'</span><select name="student" required>'+option('',C('clubChoose'))+rows.map(r=>option(r.socio_id,r.name)).join('')+'</select></label><p>'+esc(C('clubPolicy'))+'</p><label><span>'+esc(P(0))+'</span><input name="photo" type="file" accept="image/jpeg,image/png,image/webp"><small>'+esc(C('photoNote'))+'</small></label><label class="kx-sid-check"><input name="confirm" type="checkbox" required><span>'+esc(C('clubConfirm'))+'</span></label><div class="kx-sid-actions"><button type="submit" class="btn btn-primary" data-club-issue>'+esc(C('clubIssue'))+'</button><button type="button" class="btn btn-ghost" data-club-print disabled>'+esc(C('print'))+'</button></div><p role="status" aria-live="polite" data-club-status></p></form>';
 const form=host.querySelector('form'),student=form.elements.namedItem('student'),file=form.elements.namedItem('photo'),confirm=form.elements.namedItem('confirm'),issue=host.querySelector('[data-club-issue]'),print=host.querySelector('[data-club-print]'),status=host.querySelector('[data-club-status]');
 let card=null,photo='',seq=0,busy=false,decoding=false;const clearLocal=document.createElement('button');clearLocal.type='button';clearLocal.className='btn btn-ghost';clearLocal.textContent=P(1);file.closest('label').after(clearLocal);
 const designPicker=mountSportIdDesignPicker(file.closest('label'),{live,persist:false,onChange:()=>draw()});const quickTools=mountSportIdQuickTools(preview,designPicker,file,live);
 function draw(message=''){
  const row=eligible.get(student.value);
  preview.innerHTML=sportIdFaces(card||{name:row?.name,role:'athlete',tier:'sport'},{photo,preview:!card,design:designPicker.value()});designPicker.disable(busy||!row);quickTools.disablePhoto(busy||!row);
  student.disabled=busy||!!card;file.disabled=busy||!row;confirm.disabled=issue.disabled=busy||!!card||!row;clearLocal.disabled=busy||(!photo&&!decoding);print.disabled=busy||decoding||!sportIdActive(card);print.title=card?'':P(4);
  status.textContent=message||(decoding?P(5):card?C('clubIssued'):C('draft'));
 }
 student.onchange=()=>{++seq;decoding=false;photo='';file.value='';confirm.checked=false;designPicker.setScope(null);draw();};
 clearLocal.onclick=()=>{if(!live()||busy)return;++seq;decoding=false;photo='';file.value='';draw();};
 const clearOnExit=()=>{++seq;decoding=false;photo='';file.value='';preview.querySelectorAll('.kx-sid-portrait img').forEach(img=>img.remove());};
 const track=new MutationObserver(()=>{if(!live()){clearOnExit();track.disconnect();window.removeEventListener('pagehide',clearOnExit);}});track.observe(document.body,{childList:true,subtree:true});window.addEventListener('pagehide',clearOnExit,{once:true});
 file.onchange=async()=>{const n=++seq;decoding=true;photo='';draw();try{const next=file.files[0]?await localPhoto(file.files[0],()=>live()&&n===seq):'';if(live()&&n===seq){decoding=false;photo=next;draw(next?P(3):'');}}catch{if(live()&&n===seq){decoding=false;photo='';file.value='';draw(C('photoError'));}}};
 form.onsubmit=async e=>{
  e.preventDefault();const selected=eligible.get(student.value);
  if(!live()||busy||card||!selected||!confirm.checked||!form.reportValidity())return;
  busy=true;draw(C('loading'));
  try{
   const result=await backend.globalWriteRpc('kx_sport_id_club_issue_v1',{p_club:clubId,p_socio:selected.socio_id});
   if(!live())return;
   if(!sportIdClubIssueResult(result))throw Error(C('notAvailable'));
   card=result;toast(C('clubIssued'));
  }catch(e){if(live())draw(String(e?.message||'').includes('SPORT_ID_ALREADY_EXISTS')?C('clubAlready'):C('clubUnavailable'));return;}
  finally{busy=false;if(live())draw(status.textContent===C('loading')?'':status.textContent);}
 };
 print.onclick=()=>{if(live()&&!busy&&!decoding&&sportIdActive(card)){const issued=card,socio=student.value,version=seq,issuedPhoto=photo,style=designPicker.value(),styleVersion=designPicker.serial();void printCard(issued,issuedPhoto,()=>live()&&!busy&&!decoding&&seq===version&&photo===issuedPhoto&&card===issued&&designPicker.serial()===styleVersion,async()=>{const allowed=await backend.globalReadRpc('kx_sport_id_club_print_check_v1',{p_club:clubId,p_socio:socio,p_card:issued.id,p_token:issued.token});return allowed===true?issued:null;},null,style);}};
 draw();
}
