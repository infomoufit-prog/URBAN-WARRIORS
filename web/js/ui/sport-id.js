import {state} from '../core/state.js';
import {readWorkspaceLocation} from '../core/workspace-location.js';
import {has} from '../core/permissions.js';
import {backend} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {KOMBAX_BRAND} from '../core/platform.js';
import {esc,humanError} from '../core/utils.js';
import {openDetail,toast} from './components.js';
import {qrSvg} from '../modules/kombax-event-visuals.js';
import {sportIdCopy as C,SPORT_ID_TIERS,sportIdUuid,sportIdNumber,sportIdLink,sportIdTier,sportIdTierName,sportIdRoleLabel,sportIdRolesFor,sportIdMayRequestHigher,sportIdActive,sportIdBadgeHtml,sportIdClubEligibleRows,sportIdClubIssueResult} from '../core/sport-id-model.js';
const styleUrl=()=>new URL('/css/kombax-sport-id.css',location.origin).href;
const logoUrl=()=>new URL(KOMBAX_BRAND.symbolWhite,new URL('/',location.origin)).href;
function ensureStyle(){if(document.getElementById('kx-sid-styles'))return;const el=document.createElement('link');el.id='kx-sid-styles';el.rel='stylesheet';el.href=styleUrl();document.head.appendChild(el);}
const field=(name,label,max,value='')=>'<label><span>'+esc(C(label))+'</span><input name="'+esc(name)+'" maxlength="'+max+'" value="'+esc(value??'')+'"></label>';
const option=(value,label)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>';
const date=value=>value?String(value).slice(0,10):'—';
const localPhoto=async file=>{
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw new Error(C('photoError'));
 const img=await createImageBitmap(file);
 try{if(img.width*img.height>36000000)throw new Error(C('photoError'));const c=document.createElement('canvas');c.width=360;c.height=460;const ctx=c.getContext('2d',{alpha:false}),ratio=Math.max(c.width/img.width,c.height/img.height),w=img.width*ratio,h=img.height*ratio;ctx.drawImage(img,(c.width-w)/2,(c.height-h)/2,w,h);return c.toDataURL('image/jpeg',.9);}finally{img.close();}
};
export function sportIdFaces(card,{photo='',preview=false}={}){
 const tier=sportIdTier(card?.tier),name=card?.name||'—',link=!preview&&sportIdActive(card)?sportIdLink(card.token):'';
 const number=link?sportIdNumber(card.id):'—';
 const portrait=/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo)?'<img alt="" src="'+photo+'">':'<div class="kx-sid-portrait-placeholder" aria-hidden="true"><i></i><b></b></div>';
 const logo='<img class="kx-sid-symbol" src="'+esc(logoUrl())+'" alt="">';
 const brand='<div class="kx-sid-brand">'+logo+'<strong>KOMBAX</strong></div>';
 const watermark=preview?'<div class="kx-sid-watermark">'+esc(C('preview'))+'</div>':'';
 const details=[['discipline',card?.discipline],['club',card?.club],['federation',card?.federation]].filter(x=>x[1]).map(([k,v])=>'<div><small>'+esc(C(k))+'</small><b>'+esc(v)+'</b></div>').join('');
 return '<div class="kx-sid-faces"><article class="kx-sid-face kx-sid-front" data-tier="'+tier+'">'+watermark+brand+'<div class="kx-sid-heading">SPORT ID</div><div class="kx-sid-role">'+esc(sportIdRoleLabel(card?.role))+'</div><div class="kx-sid-person"><div class="kx-sid-portrait">'+portrait+'</div><div class="kx-sid-holder"><small>'+esc(C('holder'))+'</small><h2>'+esc(name)+'</h2><span>'+esc(sportIdTierName(tier))+'</span></div></div><div class="kx-sid-fields"><div><small>ID KOMBAX</small><b>'+esc(number)+'</b></div>'+details+'</div><div class="kx-sid-validity"><span>'+esc(C('validUntil'))+'</span><b>'+esc(link?date(card.expires_at):'—')+'</b></div><div class="kx-sid-foot">KOMBAX.ES</div></article><article class="kx-sid-face kx-sid-back" data-tier="'+tier+'">'+watermark+brand+'<div class="kx-sid-heading">'+esc(C('verification'))+'</div><p>'+esc(C('scan'))+'</p><div class="kx-sid-qr">'+(link?qrSvg(link,{size:320,margin:4}):'<span>'+esc(C('previewQr'))+'</span>')+'</div><strong class="kx-sid-number">'+esc(number)+'</strong><p>'+esc(C('privacyQr'))+'</p><div class="kx-sid-disclaimer">'+esc(C('disclaimer'))+'</div><div class="kx-sid-foot">CONNECT · COMPETE · GROW</div></article></div>';
}
export async function fillSportIdBadges(root){
 if(!root?.isConnected)return;ensureStyle();
 const nodes=[...root.querySelectorAll('[data-kx-sid-social],[data-kx-sid-athlete]')];
 if(!nodes.length)return;
 const ids=[...new Set(nodes.map(n=>n.dataset.kxSidSocial).filter(sportIdUuid))].slice(0,60);
 const athlete=nodes.map(n=>n.dataset.kxSidAthlete).find(sportIdUuid)||null;
 try{const data=await backend.publicRpc('kx_sport_id_badges_v1',{p_social:ids,p_athlete:athlete});for(const n of nodes){if(!n.isConnected)continue;const id=n.dataset.kxSidSocial||n.dataset.kxSidAthlete;n.innerHTML=sportIdBadgeHtml(data?.[id]);}}catch{/* Feature remains hidden until server is enabled. */}
}
async function printCard(card,photo,isCurrent,loadCurrent=null){
 const popup=window.open('','_blank','width=850,height=1040');
 if(!popup){toast(C('popup'),'warning');return;}
 popup.opener=null;
 try{
  const verifyCurrent=async()=>{
   if(!isCurrent()||!sportIdActive(card))throw Error(C('invalid'));
   const verified=await backend.publicRpc('kx_sport_id_verify_v1',{p_token:card.token});
   if(loadCurrent){const current=await loadCurrent();if(!current||current.id!==card.id||current.token!==card.token||current.updated_at!==card.updated_at||!sportIdActive(current))throw Error(C('invalid'));}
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
  d.write('<!doctype html><html lang="'+esc(document.documentElement.lang||'es')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>KOMBAX Sport ID</title><style>@page{size:A4 portrait;margin:12mm}body{margin:0;background:#fff;color:#161616;font:14px Arial,sans-serif}.kx-sid-print-sheet{padding:10mm;display:grid;gap:8mm;justify-content:center}.kx-sid-print-sheet .kx-sid-faces{display:grid;grid-template-columns:repeat(2,54mm);gap:10mm}.kx-sid-print-sheet .kx-sid-face{width:54mm;height:85.6mm;font-size:2.6mm;break-inside:avoid}.kx-sid-print-sheet .kx-sid-face{outline:1px dashed #737373;outline-offset:1mm}.kx-sid-print-help{text-align:center}.kx-sid-print-button{padding:10px 20px;cursor:pointer}@media print{.kx-sid-print-help,.kx-sid-print-button{display:none!important}.kx-sid-print-sheet{padding:0}.kx-sid-face{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><main class="kx-sid-print-sheet"><p class="kx-sid-print-help">'+esc(C('printHint'))+'</p>'+sportIdFaces(card,{photo})+'<button class="kx-sid-print-button" type="button">'+esc(C('print'))+'</button></main></body></html>');d.close();
  const sheet=d.createElement('style');sheet.textContent=css;d.head.insertBefore(sheet,d.querySelector('style'));for(const img of d.querySelectorAll('.kx-sid-symbol'))img.src=logoData;
  const printButton=d.querySelector('button');
  printButton.disabled=true;
  printButton.onclick=async()=>{printButton.disabled=true;try{await verifyCurrent();popup.print();}catch(e){try{popup.close();}catch{}toast(humanError(e)||C('invalid'),'error');}finally{printButton.disabled=false;}};
  await Promise.all([...d.images].map(img=>img.decode?.().catch(()=>{})));
  await verifyCurrent();printButton.disabled=false;popup.focus();popup.print();
 }catch(e){try{popup.close();}catch{}toast(humanError(e)||C('invalid'),'error');}
}
export async function openSportId({profileId=null,studentContext=false}={}){
 if(!state.session?.id||state.session.support_mode)return;
 ensureStyle();
 const sessionId=state.session.id,sessionClub=state.session.club_id,sessionRole=state.session.rol,space=readWorkspaceLocation();
 const {wrap}=openDetail({title:'KOMBAX Sport ID',subtitle:C('intro'),width:'980px',body:'<div class="kx-sid-workspace"><div data-kx-sid-preview></div><div data-kx-sid-form><p role="status">'+esc(C('loading'))+'</p></div></div>'});
 const live=()=>wrap.isConnected&&state.session?.id===sessionId&&state.session.club_id===sessionClub&&state.session.rol===sessionRole&&readWorkspaceLocation()===space&&!state.session.support_mode;
 const preview=wrap.querySelector('[data-kx-sid-preview]'),host=wrap.querySelector('[data-kx-sid-form]');
 let available=true,card=null,photo='',photoSeq=0,busy=false;
 const [profilesRes,memberRes,cardRes]=await Promise.allSettled([repos.kombaxProfiles.mine(),repos.kombaxMemberships.active(),backend.globalReadRpc('kx_sport_id_mine_v1',{})]);
 if(!live())return;
 available=cardRes.status==='fulfilled';card=available?cardRes.value:null;
 const profiles=(profilesRes.status==='fulfilled'&&Array.isArray(profilesRes.value)?profilesRes.value:[]).filter(p=>sportIdUuid(p.id)&&p.estado==='activo'&&sportIdRolesFor(p).length);
 const member=(memberRes.status==='fulfilled'&&Array.isArray(memberRes.value)?memberRes.value:[]).some(m=>m.modo==='alumno');
 const options=new Map(profiles.map(p=>[p.id,p]));
 if(profileId&&!options.has(profileId)){host.textContent=C('notAvailable');return;}
 const requestedProfile=studentContext?'':options.has(profileId)?profileId:options.has(card?.profile_id)?card.profile_id:'';
 const cardMatchesSelection=card&&(card.profile_id??'')===requestedProfile;
 const roleTitle=esc(C('role'));
 host.innerHTML='<form class="kx-sid-form"><label><span>'+esc(C('identity'))+'</span><select name="profile">'+option('',C('account'))+profiles.map(p=>option(p.id,p.nombre_publico||p.tipo)).join('')+'</select></label><label><span>'+roleTitle+'</span><select name="role"></select></label><label><span>'+esc(C('requestedTier'))+'</span><select name="tier">'+SPORT_ID_TIERS.map(v=>option(v,sportIdTierName(v))).join('')+'</select></label><small>'+esc(C('tierPolicy'))+'</small>'+field('discipline','discipline',80,cardMatchesSelection?card.discipline:'')+field('club','club',100,cardMatchesSelection?card.club:'')+field('federation','federation',100,cardMatchesSelection?card.federation:'')+'<label><span>'+esc(C('photo'))+'</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"><small>'+esc(C('photoNote'))+'</small></label><label class="kx-sid-check"><input name="share_name" type="checkbox"><span>'+esc(C('shareName'))+'</span></label><label class="kx-sid-check"><input name="show_badge" type="checkbox"><span>'+esc(C('shareBadge'))+'</span></label><p class="kx-sid-policy">'+esc(C('adultPolicy'))+' '+esc(C('disclaimer'))+'</p><div class="kx-sid-actions"><button type="submit" class="btn btn-primary" data-kx-sid-save>'+esc(C('save'))+'</button><button type="button" class="btn btn-ghost" data-kx-sid-print disabled>'+esc(C('print'))+'</button></div><p role="status" data-kx-sid-status aria-live="polite"></p></form>';
 const revocation=document.createElement('div');revocation.className='kx-sid-actions';revocation.innerHTML='<label class="kx-sid-check"><input type="checkbox" data-kx-revoke-confirm><span>'+esc(C('selfRevokeConfirm'))+'</span></label><button type="button" class="btn btn-danger" data-kx-sid-revoke disabled>'+esc(C('selfRevoke'))+'</button>';host.append(revocation);const revokeCheck=revocation.querySelector('input'),revokeButton=revocation.querySelector('button');
 const form=host.querySelector('form'),control=k=>form.elements.namedItem(k),status=host.querySelector('[data-kx-sid-status]'),save=host.querySelector('[data-kx-sid-save]'),print=host.querySelector('[data-kx-sid-print]');
 control('profile').value=requestedProfile;if(studentContext)control('profile').disabled=true;
 function syncPrivacy(){const matches=card&&(card.profile_id??'')===control('profile').value;control('share_name').checked=matches&&card.share_name===true;control('show_badge').checked=matches&&card.show_badge===true;control('share_name').disabled=control('show_badge').disabled=card?.can_share_public===false;}
 syncPrivacy();
 function refreshRoles(preferred){const p=options.get(control('profile').value),roles=sportIdRolesFor(p,{athlete:member}),old=preferred||control('role').value;control('role').innerHTML=roles.map(v=>option(v,sportIdRoleLabel(v))).join('');control('role').value=roles.includes(old)?old:roles[0];for(const o of control('tier').options)o.disabled=o.value!=='sport'&&!sportIdMayRequestHigher(p);if(control('tier').selectedOptions[0]?.disabled)control('tier').value='sport';control('show_badge').disabled=!p||card?.can_share_public===false;if(!p||card?.can_share_public===false)control('show_badge').checked=false;}
 refreshRoles(studentContext&&member?'athlete':cardMatchesSelection?card.role:null);control('tier').value=cardMatchesSelection&&SPORT_ID_TIERS.includes(card.requested_tier)?card.requested_tier:'sport';if(control('tier').selectedOptions[0]?.disabled)control('tier').value='sport';
 function draft(){const p=options.get(control('profile').value);return {profile_id:p?.id||null,role:control('role').value,requested_tier:control('tier').value,name:p?.nombre_publico||[state.session?.nombre,state.session?.apellidos].filter(Boolean).join(' '),discipline:control('discipline').value.trim(),club:control('club').value.trim(),federation:control('federation').value.trim(),share_name:control('share_name').checked,show_badge:control('show_badge').checked};}
 const same=(d)=>card&&['profile_id','role','requested_tier','discipline','club','federation','share_name','show_badge'].every(k=>(card[k]??null)===(d[k]??null));
 function draw(message=''){const d=draft(),valid=same(d)&&sportIdActive(card);preview.innerHTML=sportIdFaces(valid?card:{...d,tier:d.requested_tier},{photo,preview:!valid});save.disabled=!available||busy||card?.state==='revoked';print.disabled=!valid||busy;revocation.hidden=!available||!card||card.state!=='active'||(card.profile_id??null)!==d.profile_id;revocation.style.display=revocation.hidden?'none':'';revokeButton.disabled=revocation.hidden||busy||!revokeCheck.checked;status.textContent=message||(!available?C('loadFailed'):card?.state==='revoked'?C('selfRevoked'):valid?card.requested_tier!==card.tier?C('pending'):C('active'):C('draft'));}
 control('profile').addEventListener('change',()=>{revokeCheck.checked=false;++photoSeq;photo='';control('photo').value='';const matched=card&&(card.profile_id??'')===control('profile').value;for(const field of ['discipline','club','federation'])control(field).value=matched?card[field]||'':'';control('tier').value=matched?card.requested_tier:'sport';syncPrivacy();refreshRoles(matched?card.role:null);draw();});
 revokeCheck.addEventListener('change',()=>draw());revokeButton.addEventListener('click',async()=>{if(!live()||busy||!revokeCheck.checked||revocation.hidden)return;busy=true;draw(C('loading'));try{const out=await backend.globalWriteRpc('kx_sport_id_self_revoke_v1',{p_card:card.id,p_expected_updated_at:card.updated_at});if(!live())return;if(out?.id!==card.id||out.state!=='revoked')throw Error(C('notAvailable'));card={...card,...out,token:null,share_name:false,show_badge:false};photo='';syncPrivacy();toast(C('selfRevoked'));}catch(e){if(live())toast(humanError(e),'error');}finally{busy=false;if(live())draw();}});
 form.addEventListener('input',e=>{if(e.target.name!=='photo')draw();});
 form.addEventListener('change',e=>{if(e.target.name!=='photo'&&e.target.name!=='profile')draw();});
 control('photo').addEventListener('change',async()=>{const seq=++photoSeq;try{const file=control('photo').files[0];const next=file?await localPhoto(file):'';if(live()&&seq===photoSeq){photo=next;draw();}}catch(e){if(live()&&seq===photoSeq){photo='';control('photo').value='';draw(humanError(e)||C('photoError'));}}});
 form.addEventListener('submit',async e=>{e.preventDefault();if(!live()||busy||!available||card?.state==='revoked'||!form.reportValidity())return;const d=draft();busy=true;draw(C('loading'));try{const out=await backend.globalWriteRpc('kx_sport_id_request_v1',{p_profile:d.profile_id,p_role:d.role,p_tier:d.requested_tier,p_discipline:d.discipline,p_club:d.club,p_federation:d.federation,p_share_name:d.share_name,p_show_badge:d.show_badge});if(!live())return;if(!sportIdUuid(out?.id)||!sportIdUuid(out?.token))throw Error(C('notAvailable'));card=out;syncPrivacy();refreshRoles(card.role);toast(C('saved'));}catch(e){if(live()){const msg=String(e?.message||'');status.textContent=msg.includes('SPORT_ID_ADULT_REQUIRED')?C('ageMissing')+' '+C('adultPolicy'):msg.includes('SPORT_ID_VERIFICATION_REQUIRED')?C('tierPolicy'):humanError(e);return;}}finally{busy=false;if(live())draw(status.textContent===C('loading')?'':status.textContent);}});
 print.addEventListener('click',()=>{if(live()&&!busy&&same(draft())&&sportIdActive(card)){const issued=card;void printCard(issued,photo,()=>live()&&!busy&&card===issued&&same(draft()),()=>backend.globalReadRpc('kx_sport_id_mine_v1',{}));}});
 draw();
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
 host.innerHTML='<form class="kx-sid-form"><label><span>'+esc(C('clubStudent'))+'</span><select name="student" required>'+option('',C('clubChoose'))+rows.map(r=>option(r.socio_id,r.name)).join('')+'</select></label><p>'+esc(C('clubPolicy'))+'</p><label><span>'+esc(C('photo'))+'</span><input name="photo" type="file" accept="image/jpeg,image/png,image/webp"><small>'+esc(C('photoNote'))+'</small></label><label class="kx-sid-check"><input name="confirm" type="checkbox" required><span>'+esc(C('clubConfirm'))+'</span></label><div class="kx-sid-actions"><button type="submit" class="btn btn-primary" data-club-issue>'+esc(C('clubIssue'))+'</button><button type="button" class="btn btn-ghost" data-club-print disabled>'+esc(C('print'))+'</button></div><p role="status" aria-live="polite" data-club-status></p></form>';
 const form=host.querySelector('form'),student=form.elements.namedItem('student'),file=form.elements.namedItem('photo'),confirm=form.elements.namedItem('confirm'),issue=host.querySelector('[data-club-issue]'),print=host.querySelector('[data-club-print]'),status=host.querySelector('[data-club-status]');
 let card=null,photo='',seq=0,busy=false;
 function draw(message=''){
  const row=eligible.get(student.value);
  preview.innerHTML=sportIdFaces(card||{name:row?.name,role:'athlete',tier:'sport'},{photo,preview:!card});
  student.disabled=busy||!!card;file.disabled=busy||!row;confirm.disabled=issue.disabled=busy||!!card||!row;print.disabled=busy||!sportIdActive(card);
  status.textContent=message||(card?C('clubIssued'):C('draft'));
 }
 student.onchange=()=>{++seq;photo='';file.value='';confirm.checked=false;draw();};
 file.onchange=async()=>{const n=++seq;try{const next=file.files[0]?await localPhoto(file.files[0]):'';if(live()&&n===seq){photo=next;draw();}}catch{if(live()&&n===seq){photo='';file.value='';draw(C('photoError'));}}};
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
 print.onclick=()=>{if(live()&&!busy&&sportIdActive(card)){const issued=card,socio=student.value;void printCard(issued,photo,live,async()=>{const allowed=await backend.globalReadRpc('kx_sport_id_club_print_check_v1',{p_club:clubId,p_socio:socio,p_card:issued.id,p_token:issued.token});return allowed===true?issued:null;});}};
 draw();
}
