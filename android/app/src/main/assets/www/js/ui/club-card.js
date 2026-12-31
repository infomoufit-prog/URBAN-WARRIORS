import {clubCardIdentificationCopy as I} from '../i18n/club-card-identification-copy.js';
import {clubCardIdentification,cardWithIdentification,clubCardIdentificationFields,cleanIdentificationText,validInstitutionalPhone} from '../core/club-card-identification.js';
import {clubCardDemoToken} from '../core/club-card-demo-model.js';
import {clubCardDemoCopy as DC} from '../i18n/club-card-demo-copy.js';
import {clubFederationSeal,clubFederationSealStatus} from '../core/club-card-federation-seal-model.js';
import {clubFederationSealCopy as FS,clubFederationSealState} from '../i18n/club-card-federation-seal-copy.js';
import {clubCardEnrollmentReuseCopy as ER} from '../i18n/club-card-enrollment-reuse-copy.js';
import {credentialQrControls,bindCredentialQrReader} from './credential-qr-reader.js';
import {sportIdDesignCopy as D} from '../i18n/sport-id-design-copy.js';
import {state} from '../core/state.js';
import {client} from '../core/backend.js';
import {optimizeImage,prepareBrandLogo} from '../core/media.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {readWorkspaceLocation} from '../core/workspace-location.js';
import {releaseReady} from '../core/release-readiness.js';
import {esc} from '../core/utils.js';
import {makeClubPortrait,clubPortraitData} from '../core/club-card-portrait.js';
import {readClubPersistentPortrait,saveClubPersistentPortrait,removeClubPersistentPortrait,clubPersistentPortraitScope} from '../core/club-card-persistent-portrait.js';
import {clubCardRosterCopy as R} from '../i18n/club-card-roster-copy.js';
import {clubQrMemberCopy as M} from '../i18n/club-qr-member-copy.js';
import {qrReaderModes} from '../core/qr-reader-center-model.js';
import {clubCardSimpleCopy as S} from '../i18n/club-card-simple-copy.js';
import {clubCardCopy as C} from '../i18n/club-card-copy.js';
import {clubCardOnboardingCopy as CO} from '../i18n/club-card-onboarding-copy.js';
import {clubPersistentPortraitCopy as PC} from '../i18n/club-card-persistent-portrait-copy.js';
import {openDetail} from './components.js';
import {qrSvg} from '../modules/kombax-event-visuals.js';
import {downloadClubCardPdf} from '../core/club-card-pdf.js';
import {clubCardPortraitPolicy,clubCardUuid,clubCardToken,clubCardRevision,clubCardDate,clubCardColor,clubCardStyles,clubCardManager,clubCardPortal,clubCardOwner,clubCardScoped,clubCardTemplate,clubCardSnapshot,clubCardIssueResult,clubCardConsent,clubCardList,clubGuardianRow,clubCardPrintable,clubCardPrintCheck,clubCardLogo,clubCardCrests,clubCardPalette,clubCardPalettes} from '../core/club-card-model.js';
const flag='privateClubCards',prefix='kx_club_card_';
const portraitEnabled=()=>releaseReady('privateClubCardLocalPortrait');
const persistentPortraitEnabled=()=>releaseReady('privateClubCardPersistentPortrait');
const photoFlow20238=()=>releaseReady('privateClubCardPhotoFlow20238');
const federationSealEnabled=()=>releaseReady('privateClubCardFederationSeal20238');
const valid=releaseReady.bind(null,flag);
const role=(mode,s=state.session)=>mode==='withdrawal'?releaseReady('privateClubCardWithdrawals')&&Boolean(s?.id&&!s.support_mode&&s.scope!=='platform-admin'):valid()&&(mode==='manager'?clubCardManager(s):mode==='owner'?clubCardOwner(s):clubCardPortal(s));
export const clubCardsManagerAvailable=()=>role('manager');
export const clubCardsPortalAvailable=()=>role('portal');
export const clubCardsOwnerAvailable=()=>role('owner');
const stateLabel=x=>C(x==='rejected'?'denied':x==='approved'?'approved':x)||C('unavailable');
const button=(key,action,primary=false,attrs='')=>`<button type="button" class="btn ${primary?'btn-primary':'btn-ghost'}" data-cc-action="${esc(action)}" ${attrs}>${esc(C(key))}</button>`;
const recordReaderAllowed=()=>qrReaderModes(state.session,valid()&&releaseReady('privateClubCardWithdrawals')).includes('club_card');
const recordReaderButton=()=>recordReaderAllowed()?`<button type="button" class="btn btn-primary" data-cc-action="record-reader">${esc(C('flowCheckQr'))} · ${esc(M('member'))}</button>`:'';
const pdfButton=(plain,disabled='')=>`<button type="button" class="btn btn-ghost" data-cc-action="${plain?'pdf-plain':'pdf'}" ${disabled}>${esc(DC(plain?18:19))}</button>`;
const status=(text,tone='')=>`<div class="kxcc-status" role="status" aria-live="polite" data-tone="${esc(tone)}">${esc(text)}</div>`;
const stylesheet=()=>new URL('/css/kombax-club-card.css',location.origin).href;
function ensureStyles(){if(document.getElementById('kx-club-card-style'))return;const el=document.createElement('link');el.rel='stylesheet';el.id='kx-club-card-style';el.href=stylesheet();document.head.appendChild(el);}
const fieldLabel=(k,v)=>`<div><span class="kxcc-label">${esc(k)}</span><strong>${esc(v||'—')}</strong></div>`;
const field=(k,v)=>fieldLabel(C(k),v);
const pairs=rows=>`<div class="kxcc-pair">${rows.map(([k,v])=>`<div><small>${esc(C(k))}</small><b>${esc(v||'—')}</b></div>`).join('')}</div>`;
const context=(mode,socio)=>JSON.stringify([accountContextKey(state.session,client.session?.user?.id),readWorkspaceLocation(),mode==='portal'?state.selectedSocioId:null,socio]);
function authMatches(){return client.session?.access_token&&client.session?.user?.id===state.session?.id;}
function sessionLogo(club){if(state.session?.club?.id!==club||state.session?.club_id!==club)return '';try{return clubCardLogo(state.session.club?.logo_url,location.origin,new URL(window.UW_CONFIG?.supabase?.url).origin,club);}catch{return '';}}
function clubMark(name,logos){const initials=String(name||'').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'C';return `<div class="kxcc-clubmark">${logos.length?`<div class="kxcc-crest-row" data-count="${logos.length}">${logos.map(logo=>`<img alt="" src="${esc(logo)}" referrerpolicy="no-referrer" crossorigin="anonymous">`).join('')}</div>`:`<div class="kxcc-initials" aria-hidden="true">${esc(initials)}</div>`}<strong>${esc(name||C('club'))}</strong></div>`;}
export function clubCardFaces(card,{token=null,logo='',crests=[],preview=false,demo=false,club=card?.template?.club_id,photo='',persistentPhoto=false,federationPreview=false,plain=false,federationSeal=null}={}){
 const t=clubCardTemplate(card?.template,{withScope:false});if(!t)return '';if(federationPreview){ensureStyles();preview=true;token=null;photo='';persistentPhoto=false;plain=false;} plain=plain&&!preview&&!demo&&card.state==='active'&&card.print_copy===true;
 let logos=[];try{const origin=new URL(window.UW_CONFIG?.supabase?.url).origin;logos=(Array.isArray(crests)?crests:[]).slice(0,3).map(u=>safeLogoData(u)||clubCardCrests([u],location.origin,origin,club)[0]).filter(Boolean);logo=safeLogoData(logo)||clubCardLogo(logo,location.origin,origin,club);if(!logos.length&&logo)logos=[logo];}catch{logos=[];}
 photo=card.portrait_local_allowed===true||persistentPhoto===true?clubPortraitData(photo):'';
 const seal=!plain&&!preview&&!demo&&!federationPreview&&clubCardToken(token)?clubFederationSeal(federationSeal):null;
 const qr=demo&&token===clubCardDemoToken?qrSvg(clubCardDemoToken,{size:320,margin:4}):!plain&&!preview&&!demo&&clubCardToken(token)&&card.state==='active'&&card.print_copy===true?qrSvg(token,{size:320,margin:4}):'<span>'+esc(C('preview'))+'</span>';
 const watermark=preview||demo?`<div class="kxcc-watermark">${esc(demo?DC(1):C('preview'))}</div>`:'';
 const palette=clubCardPalette(t.primary_color,t.secondary_color);if(!palette)return '';
 const style=`--cc-primary:${palette.primary};--cc-secondary:${palette.secondary};--cc-bg-primary:${palette.bgPrimary};--cc-bg-secondary:${palette.bgSecondary};--cc-deep:${palette.deep};--cc-panel:${palette.panel};--cc-band-primary:${palette.bandPrimary};--cc-band-secondary:${palette.bandSecondary};--cc-ink:${palette.ink};--cc-muted:${palette.muted}`;
 const wrap=(side,html)=>`<article class="kxcc-face kxcc-${side}" data-style="${t.style}" data-tone="${palette.theme}" data-mono="${palette.mono}" data-demo="${demo?'true':'false'}" data-identification="${!federationPreview&&Boolean(card.identification)?'true':'false'}" style="${style}">${watermark}${html}</article>`;
 const head=`<div class="kxcc-top"><span class="kxcc-k"><b>K</b><span>KOMBAX</span></span><span>${esc(demo?'DEMO':federationPreview?'FEDERACIÓN · PRIVADO':C('privateOnly'))}</span></div>`;
 const foot=`<div class="kxcc-bottom"><span>${esc(demo?'DEMO':C('issuer'))}</span><span>#${esc(String(card.revision??'—'))}</span></div>`;
 return '<div class="kxcc-faces">'+wrap('front',head+clubMark(card.club_name,logos)+`<div class="kxcc-holder">${photo?`<div class="kxcc-portrait-photo"><img alt="" src="${photo}"></div>`:`<div class="kxcc-portrait-empty">${esc(C('photoUnavailable').split(' · ')[0])}</div>`}<div><span class="kxcc-label">${esc(C('holder'))}</span><h3 data-name-length="${(card.name||'').length>100?'xl':(card.name||'').length>60?'l':(card.name||'').length>36?'m':'s'}">${esc(card.name||'—')}</h3></div></div><div class="kxcc-fields">${federationPreview?`<div><span class="kxcc-label">Licencia</span><strong>${esc(card.licenseNumber)}</strong></div><div><span class="kxcc-label">Categoría</span><strong>${esc(card.group||'—')}</strong></div><div><span class="kxcc-label">Temporada</span><strong>${esc(card.grade||'—')}</strong></div>`:card.identification?clubCardIdentificationFields(card,C).map(([k,v])=>fieldLabel(k,v)).join(''):(card.group?field('group',card.group):'')+(card.discipline?field('discipline',card.discipline):'')+(card.grade?field('grade',card.grade):'')}${federationPreview?field('discipline',card.discipline):''}${!card.identification||federationPreview?field('validUntil',card.expires_on):''}</div>`+foot)+wrap('back',head+clubMark(card.club_name,logos)+`<div class="kxcc-label" style="text-align:center">${esc(demo?DC(8):plain?S(4):C('verification'))}</div>${plain?'':`<div class="kxcc-qr">${qr}</div>`}<p>${seal?`<strong data-cc-federation-seal>${esc(FS(4)+' · '+seal.federation_name)}</strong><br>${esc(FS(6)+' '+seal.expires_on+' · '+FS(5))}`:esc(demo?DC(2):plain?S(5):federationPreview?'Vista previa de diseño. No es una credencial emitida ni un QR verificable.':C('verifyHint'))}</p><div class="kxcc-rules">${esc(t.rules||C('nothingPublic'))}</div>`+foot)+'</div>';
}
const cardCrests=(card,club)=>{try{return clubCardCrests(card?.crest_urls,location.origin,new URL(window.UW_CONFIG?.supabase?.url).origin,club);}catch{return [];}};
const cardLogo=(card,club)=>{try{return clubCardLogo(card?.logo_url,location.origin,new URL(window.UW_CONFIG?.supabase?.url).origin,club);}catch{return '';}};
const defaultTemplate={revision:0,style:'diagonal',primary_color:'#e92d4e',secondary_color:'#d9af66',rules:''};
const sample=(template,clubName)=>({state:'missing',name:C('student'),club_name:clubName,discipline:'—',group:'—',grade:'—',expires_on:'—',revision:template.revision,print_copy:false,portrait_persistent:false,template});
function safeLogoData(value){
 // Only the canonical club branding URL or a locally generated raster image is accepted.
 return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value||'')?value:'';
}
async function rasterLogo(url){
 if(!url)return '';
 try{
  const response=await fetch(url,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(6000)});
  if(!response.ok)return '';const b=await response.blob();if(!/^image\/(?:png|jpeg|webp)$/i.test(b.type)||b.size>5*1024*1024)return '';
  const src=URL.createObjectURL(b);try{const img=new Image();img.src=src;await img.decode();if(img.naturalWidth*img.naturalHeight>16000000)return '';const canvas=document.createElement('canvas');canvas.width=320;canvas.height=230;const ctx=canvas.getContext('2d');const factor=Math.min(320/img.naturalWidth,230/img.naturalHeight);ctx.drawImage(img,(320-img.naturalWidth*factor)/2,(230-img.naturalHeight*factor)/2,img.naturalWidth*factor,img.naturalHeight*factor);return safeLogoData(canvas.toDataURL('image/png'));}finally{URL.revokeObjectURL(src);}
 }catch{return '';}
}
function createLife(root,{mode,socio=null,onDispose=()=>{},auth=authMatches,allowHidden=()=>false}={}){
 const key=context(mode,socio);let dead=false;
 const live=()=>!dead&&root.isConnected&&(!document.hidden||allowHidden())&&role(mode)&&context(mode,socio)===key&&auth()&&(mode!=='portal'||state.selectedSocioId===socio);
 const dispose=()=>{if(dead)return;dead=true;clearInterval(timer);window.removeEventListener(accountContextChanged,dispose);window.removeEventListener('popstate',dispose);window.removeEventListener('hashchange',dispose);window.removeEventListener('pagehide',dispose);document.removeEventListener('visibilitychange',hidden);root.removeEventListener('kx:modal-before-close',dispose);root.innerHTML='';onDispose();};
 const hidden=()=>{if(document.hidden&&!allowHidden())dispose();};
 const timer=setInterval(()=>{if(!live())dispose();},200);
 window.addEventListener(accountContextChanged,dispose);window.addEventListener('popstate',dispose);window.addEventListener('hashchange',dispose);window.addEventListener('pagehide',dispose);document.addEventListener('visibilitychange',hidden);root.addEventListener('kx:modal-before-close',dispose,{once:true});
 return {live,dispose,assert(){if(!live())throw Error(C('notAuthorized'));}};
}
function callRpc(life,rpc){
 // Deliberately use the authenticated RPC without backend trace/deduplication: token-bearing
 // requests and responses never enter persisted session diagnostics or cache keys.
 return async(name,args={})=>{life.assert();const out=await rpc(name,args,()=>life.assert());life.assert();return out;};
}
const rpcNames=new Set(['kx_club_cards_list_v1',...['issue_v2','save_simple_v1','enrollment_evidence_v1','save_from_enrollment_v1','identification_status_20248','identification_save_20248','issue_identification_from_enrollment_20248','print_plain_v1','design_save_v1','consent_v1','consent_decide_v1','consent_decide_v2','consent_withdraw_v1','guardian_request_v1','guardian_status_v1','guardian_queue_v1','guardian_review_v1','template_v1','template_save_v1','crests_save_v1','crest_orphans_v1','crest_exists_v1','issue_v1','mine_v1','revoke_v1','verify_v1','scan_member_20234','qr_copy_v1','print_check_v1','print_rotate_v1','my_withdrawals_v1','onboarding_pending_v1','onboarding_withdraw_v1','documentary_record_v1','roster_document_record_v1','roster_document_transfer_v1','roster_portrait_record_v1','roster_portrait_revoke_v1','portrait_permission_status_v2','portrait_permission_record_v2','portrait_permission_revoke_v2','portrait_availability_v2','federation_seal_status_20238','federation_seal_request_20238','federation_seal_withdraw_20238'].map(x=>prefix+x),'kx_federation_club_seal_status_20238','kx_federation_club_seal_decide_20238']);
const safeRpcErrors=new Set(['CLUB_CARD_GUARDIAN_REVIEW_REQUIRED','CLUB_CARD_GUARDIAN_EVIDENCE_REQUIRED','CLUB_CARD_STALE','CLUB_CARD_UNAVAILABLE','CLUB_CARD_INVALID','CLUB_CARD_DISABLED','CLUB_CARD_DOCUMENTARY_UNAVAILABLE','CLUB_PORTRAIT_UNAVAILABLE','CLUB_PORTRAIT_INPUT']);
export async function clubCardAuthenticatedRpc(name,args={},assertCurrent=()=>{}){
 // Refresh first, then freeze the exact account token and context for a single POST.
 // Do not auto-retry a mutation after expiry or include request/response data in trace.
 if(!rpcNames.has(name)||!authMatches())throw Error(C('notAuthorized'));
 const before=JSON.stringify([accountContextKey(state.session,client.session.user.id),readWorkspaceLocation(),state.selectedSocioId]);
 await client.fresh();assertCurrent();
 if(!authMatches()||before!==JSON.stringify([accountContextKey(state.session,client.session.user.id),readWorkspaceLocation(),state.selectedSocioId]))throw Error(C('notAuthorized'));
 const authorization='Bearer '+client.session.access_token;
 const response=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 if(!response.ok){const failure=await response.json().catch(()=>null);const error=Error(C('unavailable'));if(safeRpcErrors.has(failure?.message))error.code=failure.message;throw error;}
 return response.json();
}
const defaultRpc=clubCardAuthenticatedRpc;
const uuid=()=>crypto.randomUUID();
const checkId=value=>{if(!clubCardUuid(value))throw Error(C('unavailable'));return value;};
function mountHeader(root,mode,title,subtitle){
 root.innerHTML=`<div class="kxcc-root"><header class="kxcc-hero"><span class="kxcc-kicker">${esc(C('private'))}</span><strong>${esc(title)}</strong><p>${esc(subtitle)}</p></header><div data-cc-msg></div><div data-cc-view></div></div>`;
 return {msg:root.querySelector('[data-cc-msg]'),view:root.querySelector('[data-cc-view]')};
}
function activeScopeRow(data,club,socio){
 if(!clubCardScoped(data,club,socio))throw Error(C('unavailable'));
 return data;
}
async function printCard({snapshot,token,plain=false,logo,life,call,popup,notice,photo='',verifyPhoto=null,federationSeal=null,verifySeal=null,identification=null,verifyIdentification=null,assertPrintCurrent=()=>{},onInvalid=()=>{},downloadOnly=false}){
 const c=cardWithIdentification(snapshot.card,identification),club=snapshot.club_id,socio=snapshot.socio_id;
 const check=async()=>{life.assert();assertPrintCurrent();if(plain?!(snapshot.state==='active'&&c.print_copy===true):!clubCardPrintable(snapshot,token))throw Error(C('printError'));const args={p_club:club,p_socio:socio,p_card:c.card_id,p_revision:c.revision};const d=plain?await call(prefix+'print_plain_v1',{...args,p_appearance_revision:c.appearance_revision}):await call(prefix+'print_check_v1',{...args,p_token:token});if((plain&&d?.appearance_revision!==c.appearance_revision)||!clubCardPrintCheck(d,club,socio,c.revision,{portrait:Boolean(photo)})||photo&&!portraitEnabled())throw Error(C('printError'));if(verifyPhoto)await verifyPhoto();if(verifySeal)await verifySeal();if(verifyIdentification)await verifyIdentification();life.assert();assertPrintCurrent();};
 try{
  await check();
  const response=await fetch(stylesheet(),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error(C('printError'));
  const css=await response.text();if(!css.trim()||css.length>100000)throw Error(C('printError'));const expectedCrests=cardCrests(c,club);const [logoData,crestResults]=await Promise.all([rasterLogo(logo),Promise.all(expectedCrests.map(rasterLogo))]);const crestData=crestResults.filter(Boolean);if(crestData.length!==expectedCrests.length)throw Error(C('printError'));await check();
  if(downloadOnly){
   await downloadClubCardPdf(c,{token,plain,logo:logoData,crests:crestData,photo,federationSeal},()=>{life.assert();assertPrintCurrent();},check);
   notice(DC(20),'ok');return;
  }
  const printed=popup.document;printed.open();
  printed.write(`<!doctype html><html lang="${esc(document.documentElement.lang||'es')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline';"><title>${esc(C('title'))}</title><style>${css}
@page{size:A4 portrait;margin:12mm}body{margin:0;background:#fff;color:#161616;font:14px Arial,sans-serif}.kxcc-print{padding:10mm;display:grid;gap:8mm;justify-content:center}.kxcc-print .kxcc-faces{grid-template-columns:repeat(2,54mm);gap:10mm;margin:0}.kxcc-print .kxcc-face{width:54mm;height:85.6mm;aspect-ratio:auto;padding:2.5mm;border-radius:3mm;outline:1px dashed #737373;outline-offset:1mm;box-shadow:inset 0 1mm var(--cc-primary),inset 0 -1mm var(--cc-secondary)}.kxcc-print-note{text-align:center}.kxcc-print-button{min-height:44px;background:#111a28;color:#fff;border:0;border-radius:8px;cursor:pointer}@media screen and (max-width:560px){.kxcc-print{padding:10px;justify-items:center}.kxcc-print .kxcc-faces{grid-template-columns:54mm;gap:12mm}}@media print{.kxcc-print-note,.kxcc-print-button{display:none!important}.kxcc-print{padding:0}.kxcc-face{-webkit-print-color-adjust:exact;print-color-adjust:exact;break-inside:avoid}}
</style></head><body><main class="kxcc-print"><p class="kxcc-print-note">${esc(C('printHint'))}</p>${clubCardFaces(c,{token,plain,logo:logoData,crests:crestData,photo,federationSeal})}<button class="kxcc-print-button" disabled>${esc(C('print'))}</button></main></body></html>`);printed.close();
  const b=printed.querySelector('button');await Promise.all([...printed.images].map(img=>img.decode?.().catch(()=>{})));
  const doPrint=async()=>{b.disabled=true;try{await check();popup.focus();popup.print();}catch{try{popup.close();}catch{}notice(C(photo?'portraitRevoked':'printError'),'warn');onInvalid();}finally{if(!popup.closed&&life.live())b.disabled=false;}};
  b.onclick=doPrint;b.disabled=false;popup.addEventListener('afterprint',()=>{try{popup.close();}catch{}},{once:true});
  await doPrint();
 }catch{try{popup.close();}catch{}notice(C(photo?'portraitRevoked':'printError'),'warn');onInvalid();}
}
export async function uploadCardCrest(file,club,assertCurrent){
 // Freeze the exact active context before and after preparation/token refresh.
 assertCurrent();if(!authMatches()||!clubCardManager(state.session)||state.session.club_id!==club)throw Error(C('notAuthorized'));
 const sanitized=await optimizeImage(file,{maxEdge:1024,forceReencode:true});assertCurrent();const result=await prepareBrandLogo(sanitized.file);assertCurrent();const f=result.file;if(!['image/png','image/jpeg'].includes(f.type)||f.size>5*1024*1024)throw Error(C('crestError'));
 await client.fresh();assertCurrent();if(!authMatches()||!clubCardManager(state.session)||state.session.club_id!==club)throw Error(C('notAuthorized'));
 const path=club+'/public-club-card-crest/'+crypto.randomUUID()+'.'+(f.type==='image/png'?'png':'jpg'), base=client.url+'/storage/v1/object/';
 const r=await fetch(base+'club-public-media/'+path,{method:'POST',headers:{apikey:client.key,Authorization:'Bearer '+client.session.access_token,'Content-Type':f.type,'x-upsert':'false'},body:f,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error(C('crestError'));assertCurrent();return base+'public/club-public-media/'+path;
}
function dedicatedCrestPath(url,club){try{const u=new URL(url);if(!clubCardUuid(club)||u.origin!==new URL(window.UW_CONFIG?.supabase?.url).origin||u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return '';const prefix='/storage/v1/object/public/club-public-media/'+club+'/public-club-card-crest/';if(!u.pathname.startsWith(prefix)||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png)$/.test(u.pathname.slice(prefix.length)))return '';return club+'/public-club-card-crest/'+u.pathname.slice(prefix.length);}catch{return '';}}
export async function deleteCardCrest(url,club,assertCurrent){
 assertCurrent();const path=dedicatedCrestPath(url,club);if(!path||!authMatches()||!clubCardManager(state.session)||state.session.club_id!==club)throw Error(C('notAuthorized'));
 await client.fresh();assertCurrent();if(!authMatches()||!clubCardManager(state.session)||state.session.club_id!==club)throw Error(C('notAuthorized'));
 const r=await fetch(client.url+'/storage/v1/object/club-public-media/'+path,{method:'DELETE',headers:{apikey:client.key,Authorization:'Bearer '+client.session.access_token},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error(C('crestError'));assertCurrent();
}
export function mountClubCards(root,{mode='manager',socio=null,rpc=defaultRpc,auth=authMatches,onDispose=()=>{},uploadCrest=uploadCardCrest,deleteCrest=deleteCardCrest,holderPrivacy=false}={}){
 if(!root?.isConnected||!role(mode)||!auth()||mode==='portal'&&(!clubCardUuid(socio)||state.selectedSocioId!==socio))return null;
 const studentHolder=mode==='portal'&&state.session.rol==='alumno',studentReadOnly=studentHolder&&!holderPrivacy;
 if(holderPrivacy&&!studentHolder)return null;
 const club=checkId(state.session.club_id),clubName=state.session.club?.id===club?(state.session.club.nombre||C('club')):C('club'),logo=sessionLogo(club);
 ensureStyles();const {msg,view}=mountHeader(root,mode,C(holderPrivacy?'holderPrivacy':'title'),C(studentReadOnly?'holderIntro':holderPrivacy?'nothingPublic':'intro'));let selected=socio,returnMember=null,tab=mode==='portal'?'member':'list',offset=0,total=0,list=[],consent=null,snapshot=null,template=null,guardian=null,token=null,qrState=null,busy=false,popup=null,generation=0,confirmAction=null,noticeText='',noticeTone='',uncertain=false,printing=false,photo='',photoVerified=false,photoSerial=0,photoTimer=null,photoLoading=false,memberFailure=false,individual=null,persistent=null,persistentSerial=0,persistentTimer=null,persistentBusy=false,photoPersistentId=null,portraitPermission=null,portraitAvailability=null,crestOrphans=null,draftPortrait='',draftExpected=null,draftRequest=null,draftConflict=false,sealStatus=null,sealSerial=0,sealTimer=null,managementOpen=false,plainPhoto=true,stopCredentialReader=()=>{},identification=null,identityDraft=null,identityUnavailable=false,printEpoch=0,printingDownload=false;
 const resetPrint=()=>{printEpoch++;if(printingDownload)busy=false;printing=false;printingDownload=false;try{popup?.close();}catch{}popup=null;};
 const clearSeal=()=>{sealStatus=null;sealSerial++;clearInterval(sealTimer);sealTimer=null;};
 const clearDraft=()=>{draftPortrait='';draftExpected=null;draftRequest=null;draftConflict=false;};
 const warnUnload=e=>{if(photoFlow20238()&&(draftPortrait||persistentBusy)){e.preventDefault();e.returnValue='';}};
 window.addEventListener('beforeunload',warnUnload);
 const clearPhoto=()=>{photo='';photoPersistentId=null;photoVerified=false;photoLoading=false;photoSerial++;clearInterval(photoTimer);photoTimer=null;view.querySelectorAll('.kxcc-portrait-photo img').forEach(i=>i.removeAttribute('src'));view.querySelectorAll('.kxcc-portrait-photo').forEach(i=>i.remove());};
 const clearPersistent=()=>{persistentSerial++;clearInterval(persistentTimer);persistentTimer=null;persistent=null;persistentBusy=false;portraitPermission=null;portraitAvailability=null;};
 const life=createLife(root,{mode,socio,allowHidden:()=>printing&&popup&&!popup.closed,onDispose:()=>{window.removeEventListener('beforeunload',warnUnload);stopCredentialReader();clearSeal();clearDraft();clearPersistent();clearPhoto();token=null;qrState=null;snapshot=null;consent=null;guardian=null;identification=null;identityDraft=null;list=[];try{popup?.close();}catch{}onDispose();},auth});
 const call=callRpc(life,rpc);
 const notice=(text='',tone='')=>{if(life.live()){noticeText=text;noticeTone=tone;msg.innerHTML=text?status(text,tone):'';}};
 const clearMember=()=>{identification=null;identityDraft=null;identityUnavailable=false;signedEnrollment=null;managementOpen=false;plainPhoto=true;clearSeal();clearDraft();crestOrphans=null;individual=null;memberFailure=false;clearPersistent();clearPhoto();token=null;qrState=null;snapshot=null;consent=null;guardian=null;confirmAction=null;resetPrint();};
 const identificationEnabled=()=>releaseReady('privateClubCardIdentification20248');
 const identificationScope=()=>({club,socio:selected,card:snapshot?.card?.card_id??null,revision:snapshot?.revision,consentVersion:consent?.version});
 const identificationArgs=scope=>({p_club:scope.club,p_socio:scope.socio,p_card:scope.card,p_revision:scope.revision});
 const initialIdentity=meta=>({discipline:meta?.discipline||'',ageMode:meta?.age_mode||'none',ageRef:meta?.age_scope_ref||'',ageConfirmed:false,phone:meta?.institutional_phone||'',phoneConfirmed:false});
 const pendingIdentification=()=>mode==='manager'&&Boolean(identityDraft&&identification)&&['discipline','ageMode','ageRef','phone'].some(k=>identityDraft[k]!==initialIdentity(identification)[k]);
 const identityPrintBlocked=()=>pendingIdentification()||identityUnavailable;
 async function readIdentification(scope){const raw=await call(prefix+'identification_status_20248',identificationArgs(scope));return clubCardIdentification(raw,scope,{manager:mode==='manager'});}
 async function loadIdentification(){identification=null;identityDraft=null;identityUnavailable=false;if(!identificationEnabled()||holderPrivacy||consent?.state!=='approved'||!snapshot||!snapshot.card&&mode!=='manager')return;const scope=identificationScope();try{const meta=await readIdentification(scope);if(!meta||JSON.stringify(scope)!==JSON.stringify(identificationScope()))throw Error(C('unavailable'));identification=meta;identityDraft=initialIdentity(meta);}catch{if(life.live()&&JSON.stringify(scope)===JSON.stringify(identificationScope()))identityUnavailable=true;}}
 const displayedCard=()=>cardWithIdentification(snapshot?.card,identification);
 function identificationEditor(){if(!identificationEnabled()||mode!=='manager'||consent?.state!=='approved'||!snapshot)return '';if(identityUnavailable)return `<section class="kxcc-panel">${status(I(14),'warn')}</section>`;if(!identification?.can_edit||!identityDraft)return '';const d=identityDraft,m=identification,options=[...new Set(consent.enrollments.map(x=>x.discipline).filter(Boolean))];return `<section class="kxcc-panel" data-cc-identification><h3>${esc(I(0))}</h3><form class="kxcc-form" data-cc-identity-form><label>${esc(I(1))}<input name="discipline" maxlength="64" list="cc-identity-disciplines" value="${esc(d.discipline)}" autocomplete="off"></label><datalist id="cc-identity-disciplines">${options.map(x=>`<option value="${esc(x)}"></option>`).join('')}</datalist><p class="kxcc-flow-hint">${esc(I(2))}</p><label>${esc(I(3))}<select name="ageMode" ${m.age_available?'':'disabled'}>${['none','range','exact'].map((v,i)=>`<option value="${v}" ${d.ageMode===v?'selected':''}>${esc(I(4+i))}</option>`).join('')}</select></label><div data-cc-age-scope ${d.ageMode==='none'?'hidden':''}><label>${esc(I(7))}<input name="ageRef" maxlength="80" value="${esc(d.ageRef)}" autocomplete="off"></label><label class="kxcc-check"><input type="checkbox" name="ageConfirmed" ${d.ageConfirmed?'checked':''}><span>${esc(I(8))}</span></label></div><label>${esc(I(9))}<input name="phone" type="tel" maxlength="24" value="${esc(d.phone)}" autocomplete="off"></label>${m.phone_suggestion?`<button type="button" class="btn btn-ghost" data-cc-identity-club-phone>${esc(I(11))}</button>`:''}<label class="kxcc-check" data-cc-phone-scope ${d.phone?'':'hidden'}><input type="checkbox" name="phoneConfirmed" ${d.phoneConfirmed?'checked':''}><span>${esc(I(10))}</span></label><button class="btn btn-primary" type="submit" ${pendingIdentification()?'':'disabled'}>${esc(I(12))}</button><p role="status" data-cc-identity-hint ${pendingIdentification()?'':'hidden'}>${esc(I(15))}</p></form><div data-cc-identity-preview></div></section>`;}
 const canUsePortrait=()=>portraitEnabled()&&snapshot?.state==='active'&&snapshot.card?.state==='active'&&snapshot.card.print_copy===true&&snapshot.card.portrait_local_allowed===true&&consent?.state==='approved'&&consent.print_copy===true&&consent.portrait_local_allowed===true;
 const canPrintPortrait=()=>canUsePortrait()&&clubCardPrintable(snapshot,token);
 async function readQrCopy(generate=false,replaceLegacy=false){
  const current=snapshot;if(!current?.card||!current.card.print_copy||consent?.state!=='approved'||consent.roster_document_only)return;
  const out=await call(prefix+'qr_copy_v1',{p_club:club,p_socio:current.socio_id,p_card:current.card.card_id,p_revision:current.revision,p_generate:generate,p_replace_legacy:replaceLegacy});
  life.assert();if(snapshot!==current||selected!==current.socio_id||!clubCardScoped(out,club,current.socio_id)||out.card_id!==current.card.card_id||out.revision!==current.revision||!['ready','missing','legacy'].includes(out.state)||(out.state==='ready'?!clubCardToken(out.token):out.token!==null)||generate&&out.state!=='ready')throw Error(C('unavailable'));
  qrState=out.state;token=out.token;
 }

 const photoCurrent=(serial,current,secret)=>life.live()&&!busy&&serial===photoSerial&&snapshot===current&&token===secret&&canUsePortrait();
 async function photoCheck(current,secret){
  if(secret){const d=await call(prefix+'print_check_v1',{p_club:club,p_socio:current.socio_id,p_card:current.card.card_id,p_revision:current.revision,p_token:secret});return clubCardPrintCheck(d,club,current.socio_id,current.revision,{portrait:true});}
  // Preview before preparing the printable QR. Read-only, exact club/member/card and consent version.
  const [a,b]=await Promise.all([call(prefix+'consent_v1',{p_club:club,p_socio:current.socio_id}),call(prefix+'mine_v1',{p_club:club,p_socio:current.socio_id})]);
  const freshConsent=clubCardConsent(a,club,current.socio_id),freshCard=clubCardSnapshot(b,{club,socio:current.socio_id,rev:current.revision});
  return freshConsent?.state==='approved'&&freshConsent.version===consent?.version&&freshConsent.print_copy&&freshConsent.portrait_local_allowed&&freshCard?.card?.card_id===current.card.card_id&&freshCard.card.portrait_local_allowed&&freshCard.card.print_copy;
 }
 function watchPortrait(){clearInterval(photoTimer);if(!photo)return;const serial=photoSerial,current=snapshot,secret=token,still=()=>photoCurrent(serial,current,secret);photoTimer=setInterval(async()=>{if(!still()){if(life.live()&&photoSerial===serial&&!busy){invalidateCopy();notice(C('portraitRevoked'),'warn');}return;}try{if(!await photoCheck(current,secret)&&still()){invalidateCopy();notice(C('portraitRevoked'),'warn');}}catch{if(still()){invalidateCopy();notice(C('portraitRevoked'),'warn');}}},30000);}

 function invalidateCopy(){if(printing&&busy)busy=false;clearSeal();clearDraft();clearPersistent();clearPhoto();token=null;qrState=null;resetPrint();if(snapshot)snapshot={club_id:club,socio_id:snapshot.socio_id,revision:snapshot.revision,state:'unavailable',card:null};consent=null;uncertain=true;if(life.live())render();}
 function persistentCurrent(current,serial){return life.live()&&persistentPortraitEnabled()&&serial===persistentSerial&&snapshot===current&&Boolean(clubPersistentPortraitScope(current))&&!uncertain;}
 function assertPersistent(current,serial){if(!persistentCurrent(current,serial))throw Error(C('notAuthorized'));}
 function dropPersistentCopy(){if(photoPersistentId){clearPhoto();resetPrint();}}
 async function loadPersistent({redraw=false}={}){
  if(consent?.roster_document_only&&!consent.roster_portrait_enabled||!persistentPortraitEnabled()||!clubPersistentPortraitScope(snapshot)||!life.live())return;
  const current=snapshot,serial=++persistentSerial,assert=()=>assertPersistent(current,serial),prior=persistent,priorPermission=JSON.stringify([portraitPermission,portraitAvailability]);
  try{if(redraw){await loadPortraitPermission();assert();if(mode==='manager'&&portraitPermission?.approved!==true)clearDraft();}const out=await readClubPersistentPortrait(current,assert);assert();
   if(photoPersistentId&&(out.id!==photoPersistentId||out.photo!==photo))dropPersistentCopy();
   persistent=out;
   if(out.photo&&canUsePortrait()&&!photo){photo=out.photo;photoPersistentId=out.id;photoVerified=false;}
  }catch{if(!persistentCurrent(current,serial))return;dropPersistentCopy();persistent={error:true};}
  if(!persistentCurrent(current,serial))return;
  if(!persistentTimer)persistentTimer=setInterval(()=>{if(!life.live()){clearPersistent();return;}if(!busy&&!persistentBusy&&snapshot?.card)void loadPersistent({redraw:true});},30000);
  if(redraw&&(prior?.id!==persistent?.id||prior?.photo!==persistent?.photo||prior?.error!==persistent?.error||prior?.canWrite!==persistent?.canWrite||priorPermission!==JSON.stringify([portraitPermission,portraitAvailability])))render();
 }
 async function persistSelected(input){
  const file=input.files?.[0],checked=portraitPermission?.approved===true||view.querySelector('[data-cc-persistent-consent]')?.checked===true;input.value='';
  if(!file||!checked||persistent?.canWrite!==true||portraitAvailability?.uploads_ready!==true||persistentBusy||busy||uncertain||!['manager','portal'].includes(mode)||mode==='manager'&&portraitPermission?.approved!==true||!life.live())return;
  const current=snapshot,serial=++persistentSerial,expected=persistent.id,assert=()=>assertPersistent(current,serial);
  persistentBusy=true;notice(C('loading'));render();
  try{const image=await makeClubPortrait(file,()=>persistentCurrent(current,serial));assert();const id=await saveClubPersistentPortrait(current,image,expected,true,assert);assert();const out=await readClubPersistentPortrait(current,assert);assert();if(out.id!==id||!out.photo)throw Error(C('unavailable'));dropPersistentCopy();persistent=out;if(canUsePortrait()){photo=out.photo;photoPersistentId=out.id;photoVerified=false;}notice(C('saved'),'ok');}
  catch{if(persistentCurrent(current,serial)){try{const confirmed=await readClubPersistentPortrait(current,assert);assert();dropPersistentCopy();persistent=confirmed;if(confirmed.photo&&canUsePortrait()){clearPhoto();photo=confirmed.photo;photoPersistentId=confirmed.id;photoVerified=false;}}catch{if(persistentCurrent(current,serial)){dropPersistentCopy();persistent={error:true};}}if(persistentCurrent(current,serial))notice(C('unknownWrite'),'warn');}}
  finally{if(persistentCurrent(current,serial)){persistentBusy=false;render();}}
 }
 async function removePersistent(){
  if(!persistent?.id||portraitAvailability?.can_remove!==true||persistentBusy||busy||uncertain||!['manager','portal'].includes(mode)||mode==='manager'&&portraitPermission?.approved!==true||!life.live()||!window.confirm(PC(mode==='manager'?18:10)))return;
  const current=snapshot,serial=++persistentSerial,expected=persistent.id,assert=()=>assertPersistent(current,serial);persistentBusy=true;notice(C('loading'));render();
  try{await removeClubPersistentPortrait(current,expected,assert);assert();dropPersistentCopy();const out=await readClubPersistentPortrait(current,assert);assert();if(out.id!==null)throw Error(C('unavailable'));persistent=out;await loadPortraitPermission();assert();notice(C('saved'),'ok');}
  catch{if(persistentCurrent(current,serial)){dropPersistentCopy();persistent={error:true};notice(C('unknownWrite'),'warn');}}
  finally{if(persistentCurrent(current,serial)){persistentBusy=false;render();}}
 }
 async function loadSeal({redraw=false}={}){
  if(!federationSealEnabled()){if(sealStatus||sealTimer){clearSeal();if(redraw&&life.live())render();}return null;}
  if(snapshot?.state!=='active'||!snapshot.card||!life.live())return null;
  const current=snapshot,serial=++sealSerial,before=JSON.stringify(sealStatus),args={p_club:club,p_socio:current.socio_id,p_card:current.card.card_id,p_revision:current.revision};
  const still=()=>life.live()&&snapshot===current&&sealSerial===serial&&federationSealEnabled();
  try{const value=clubFederationSealStatus(await call(prefix+'federation_seal_status_20238',args),args);if(still())sealStatus=value;}catch{if(still())sealStatus=null;}
  if(!still())return null;
  if(!sealTimer)sealTimer=setInterval(()=>{if(!life.live()){clearSeal();return;}if(!busy&&!persistentBusy&&snapshot?.card)void loadSeal({redraw:true});},30000);
  if(redraw&&before!==JSON.stringify(sealStatus))render();
  return sealStatus;
 }
 function sealPanel(){
  if(!federationSealEnabled()||!sealStatus?.enabled||mode!=='manager'||!snapshot?.card||!consent?.can_manage)return '';
  const row=sealStatus.request,open=row&&['pending','approved'].includes(row.state),active=sealStatus.seal;
  const linked=sealStatus.options.find(x=>x.license_id===row?.license_id);
  return `<section class="kxcc-panel" data-cc-federation-panel><h3>${esc(FS(0))}</h3><p class="kxcc-flow-hint">${esc(FS(15))}</p>${linked?`<p>${esc(FS(1)+' · '+linked.federation_name+' · '+FS(6)+' '+linked.expires_on)}</p>`:''}${row?`<p role="status">${esc(clubFederationSealState(row.state))}</p>`:''}${active?`<p><strong>${esc(FS(4)+' · '+active.federation_name)}</strong> · ${esc(FS(6)+' '+active.expires_on)}</p><p>${esc(FS(5))}</p>`:''}
  ${open?`<form data-cc-seal-withdraw class="kxcc-form"><label class="kxcc-check"><input type="checkbox" name="confirm"><span>${esc(FS(9))}</span></label><button type="submit" class="btn btn-ghost" disabled>${esc(FS(8))}</button></form>`:sealStatus.options.length?`<form data-cc-seal-request class="kxcc-form"><label>${esc(FS(1))}<select name="license" required><option value="">—</option>${sealStatus.options.map(x=>`<option value="${esc(x.license_id)}">${esc(x.federation_name+' · '+FS(6)+' '+x.expires_on)}</option>`).join('')}</select></label><label class="kxcc-check"><input type="checkbox" name="confirm"><span>${esc(FS(9))}</span></label><button type="submit" class="btn btn-primary" disabled>${esc(FS(2))}</button></form>`:`<p>${esc(FS(7))}</p>`}</section>`;
 }
 async function mutateSeal({withdraw=false,license=null,confirm=false}={}){
  if(!life.live()||!federationSealEnabled()||busy||persistentBusy||uncertain||!confirm||!snapshot?.card||!sealStatus?.enabled||!consent?.can_manage||pendingDesign())return;
  const current=snapshot,row=sealStatus.request,args={p_club:club,p_socio:current.socio_id,p_card:current.card.card_id,p_revision:current.revision};
  busy=true;render();
  try{
   if(withdraw){if(!row||!['pending','approved'].includes(row.state))throw Error();const out=await call(prefix+'federation_seal_withdraw_20238',{p_club:club,p_socio:current.socio_id,p_card:current.card.card_id,p_card_revision:current.revision,p_request:row.id,p_revision:row.revision,p_confirm:true});life.assert();if(out?.id!==row.id||out?.revision!==row.revision+1||out.state!=='withdrawn')throw Error();const fresh=await loadSeal();if(!fresh||fresh.seal||fresh.request?.id!==row.id||fresh.request?.state!=='withdrawn')throw Error();}
   else{if(!sealStatus.options.some(x=>x.license_id===license))throw Error();const out=clubFederationSealStatus(await call(prefix+'federation_seal_request_20238',{...args,p_license:license,p_confirm:true}),args);life.assert();if(!out?.request||out.request.license_id!==license||out.request.state!=='pending')throw Error();const fresh=await loadSeal();if(!fresh||JSON.stringify(fresh.request)!==JSON.stringify(out.request)||fresh.seal)throw Error();}
   notice(C('saved'),'ok');
  }catch{if(life.live()&&snapshot===current){sealStatus=null;await loadSeal();notice(FS(14),'warn');}}
  finally{if(life.live()&&snapshot===current){busy=false;render();}}
 }
 function scopedPortraitPermission(value,expected){
  return value?.club_id===club&&value.socio_id===expected&&value.consent_version===consent?.version&&['approved','can_record','can_revoke'].every(k=>typeof value[k]==='boolean')?value:null;
 }
 async function loadPortraitPermission(){
  if(!persistentPortraitEnabled()||consent?.state!=='approved')return;
  const exact=selected,version=consent.version;
  const args={p_club:club,p_socio:exact};
  const results=await Promise.allSettled([call(prefix+'portrait_permission_status_v2',args),call(prefix+'portrait_availability_v2',args)]);
  if(life.live()&&selected===exact&&consent?.version===version){
   const value=results[0]?.status==='fulfilled'?results[0].value:null,a=results[1]?.status==='fulfilled'?results[1].value:null;
   portraitPermission=scopedPortraitPermission(value,exact);
   portraitAvailability=a?.club_id===club&&a.socio_id===exact&&['storage_enabled','uploads_ready','can_remove'].every(k=>typeof a[k]==='boolean')?a:null;
  }
 }
 const declinedEnrollmentPhoto=()=>mode==='manager'&&signedEnrollment?.photo_choice==='denied'&&consent?.state==='approved'&&portraitPermission?.approved!==true&&consent?.portrait_local_allowed!==true;
 function permissionEntry(){if(declinedEnrollmentPhoto())return '';if(consent?.roster_document_only&&!consent.roster_portrait_enabled&&!consent.roster_portrait_registered)return '';
  if(!persistentPortraitEnabled()||!portraitPermission)return '';
  const p=portraitPermission,manager=mode==='manager',disabled=busy||persistentBusy||uncertain?'disabled':'';
  return `<section class="kxcc-panel kxcc-portrait-controls" data-cc-portrait-permission><h3>${esc(PC(11))}</h3><p>${esc(PC(p.approved?12:13))}</p>${p.can_record?`<form class="kxcc-form" data-cc-portrait-permission-form>${manager?`<input type="hidden" name="documentRef" value="${esc(uuid())}"><p class="kxcc-flow-hint">${esc(S(8))}</p><label>${esc(C('documentaryDate'))}<input name="signedOn" type="date" required></label>`:''}<label class="kxcc-check"><input name="confirmation" type="checkbox"><span>${esc(consent?.roster_document_only?R(8):PC(manager?14:15))}</span></label>${consent?.roster_document_only&&consent.print_copy?`<label class="kxcc-check"><input name="printPhoto" type="checkbox"><span>${esc(R(9))}</span></label>`:''}<button class="btn btn-primary" type="submit" disabled>${esc(PC(16))}</button></form>`:''}${p.can_revoke?`<button class="btn btn-ghost" type="button" data-cc-action="withdraw-persistent-permission" ${disabled}>${esc(PC(17))}</button>`:''}</section>`;
 }
  function persistentEntry(){if(consent?.roster_document_only&&!consent.roster_portrait_enabled)return '';
  if(mode==='manager')return managerPortraitEntry();
  if(!persistentPortraitEnabled()||!clubPersistentPortraitScope(snapshot))return '';
  const registered=portraitPermission?.approved===true,authorized=(mode==='portal'||mode==='manager'&&registered)&&!persistentBusy&&!busy&&!uncertain,
  writable=authorized&&persistent?.canWrite===true&&portraitAvailability?.uploads_ready===true,removable=authorized&&portraitAvailability?.can_remove===true;
  return `<section class="kxcc-panel kxcc-portrait-controls kxcc-persistent-primary" data-cc-persistent-primary><h3>${esc(PC(0))}</h3><p>${esc(PC(22))}</p><p class="kxcc-flow-hint" role="status">${esc(PC(!portraitAvailability?21:!portraitAvailability.storage_enabled?19:!portraitAvailability.uploads_ready?20:persistent?.error?1:persistent?.photo?2:persistent?.unavailable?3:!registered&&mode==='manager'?13:4))}</p>${writable?`${registered?'':`<label class="kxcc-check"><input type="checkbox" data-cc-persistent-consent><span>${esc(PC(5))}</span></label>`}<label class="kxcc-form"><span>${esc(PC(6))}</span><input type="file" data-cc-persistent-file accept="image/jpeg,image/png,image/webp" autocomplete="off" ${registered?'':'disabled'}></label>`:''}${removable&&persistent?.id?`<button type="button" class="btn btn-ghost" data-cc-action="remove-persistent-photo">${esc(PC(7))}</button>`:''}${persistent?.photo&&canUsePortrait()&&(!photo||!photoPersistentId)?`<button type="button" class="btn btn-ghost" data-cc-action="use-persistent-photo">${esc(PC(8))}</button>`:''}${persistent?.photo&&!canUsePortrait()?`<p class="kxcc-flow-hint">${esc(PC(9))}</p>`:''}</section>`;
 }
 function managerPortraitEntry(){if(declinedEnrollmentPhoto())return '';
  if(!persistentPortraitEnabled()||consent?.state!=='approved')return '';
  const writable=portraitPermission?.approved===true&&portraitAvailability?.storage_enabled===true&&portraitAvailability.uploads_ready===true&&(!snapshot?.card||persistent?.canWrite===true)&&!busy&&!persistentBusy&&!uncertain;
  return `<section class="kxcc-panel kxcc-portrait-controls kxcc-persistent-primary" data-cc-persistent-primary><h3>${esc(PC(0))}</h3><p role="status">${esc(draftPortrait?(draftConflict?PC(1):photoFlow20238()&&snapshot?.card?C('preview')+' · '+C('save')+' '+C('digitalPhoto'):PC(27)):persistent?.photo?PC(2):!portraitPermission?.approved?PC(13):!portraitAvailability?.storage_enabled?PC(19):portraitAvailability?.uploads_ready!==true?PC(20):PC(4))}</p>${portraitPermission?.can_record===true?`<button type="button" class="btn btn-ghost" data-cc-action="photo-storage-permission">${esc(PC(16))}</button>`:''}${draftPortrait?`<img alt="${esc(C('preview'))}" src="${draftPortrait}" width="88" height="110" style="object-fit:cover;border-radius:8px"><div class="kxcc-actions">${photoFlow20238()?snapshot?.state==='active'&&snapshot?.card?`<button type="button" class="btn btn-primary" data-cc-action="save-photo" ${draftConflict||busy||persistentBusy||uncertain?'disabled':''}>${esc(C('save')+' '+C('digitalPhoto'))}</button>`:consent?.can_manage?`<button type="button" class="btn btn-primary" data-cc-action="save-card-photo" ${busy||persistentBusy||uncertain?'disabled':''}>${esc(PC(28)+' + '+C('digitalPhoto'))}</button>`:'':''}<button type="button" class="btn btn-ghost" data-cc-action="discard-photo">${esc(C('cancel'))}</button></div>`:''}${writable?`<label class="kxcc-form"><strong>${esc(PC(6))}</strong><input type="file" data-cc-manager-photo accept="image/jpeg,image/png,image/webp" autocomplete="off"></label>`:''}${persistent?.id&&portraitAvailability?.can_remove===true?`<details><summary>${esc(PC(7))}</summary><button type="button" class="btn btn-ghost" data-cc-action="remove-persistent-photo">${esc(PC(7))}</button></details>`:''}</section>`;
 }
 async function stageManagerPhoto(input){
  const file=input.files?.[0];input.value='';if(!file||busy||persistentBusy||uncertain||!life.live()||portraitPermission?.approved!==true||consent?.state!=='approved')return;
  const exact=selected,version=consent.version,current=snapshot,still=()=>life.live()&&selected===exact&&consent?.version===version&&snapshot===current&&!uncertain;
  persistentBusy=true;if(photoFlow20238()){notice(C('loading'));render();}try{await loadPortraitPermission();if(!still()||portraitPermission?.approved!==true||portraitAvailability?.uploads_ready!==true)throw Error(C('unavailable'));const image=await makeClubPortrait(file,still);await loadPortraitPermission();if(still()&&portraitPermission?.approved===true&&portraitAvailability?.uploads_ready===true){draftPortrait=image;draftExpected=persistent?.id??null;draftRequest=uuid();draftConflict=false;notice();}else throw Error(C('unavailable'));}catch{if(still())notice(C('portraitError'),'warn');}finally{if(still()){persistentBusy=false;render();}}
 }
 async function saveManagerPortrait(){
  if(!draftPortrait)return true;
  const current=snapshot,serial=++persistentSerial,image=draftPortrait,expected=photoFlow20238()?draftExpected:persistent?.id??null,request=draftRequest||uuid(),assert=()=>assertPersistent(current,serial);
  const accept=out=>{dropPersistentCopy();persistent=out;clearDraft();if(canUsePortrait()){clearPhoto();photo=out.photo;photoPersistentId=out.id;photoVerified=false;}return true;};
  try{
   await loadPortraitPermission();assert();if(portraitPermission?.approved!==true||portraitAvailability?.uploads_ready!==true)throw Error(C('unavailable'));
   if(photoFlow20238()){
    const prior=await readClubPersistentPortrait(current,assert);assert();persistent=prior;
    if(prior.id&&prior.photo===image)return accept(prior); // readback of an earlier completed write
    if(prior.id!==expected){draftConflict=true;throw Error(C('unavailable'));}
   }
   if(persistent?.canWrite!==true||draftConflict)throw Error(C('unavailable'));
   const id=await saveClubPersistentPortrait(current,image,expected,true,assert,request);assert();
   const out=await readClubPersistentPortrait(current,assert);assert();if(out.id!==id||!out.photo||photoFlow20238()&&out.photo!==image)throw Error(C('unavailable'));
   return accept(out);
  }catch{
   if(persistentCurrent(current,serial)){try{const out=await readClubPersistentPortrait(current,assert);assert();
    if(photoFlow20238()&&out.id&&out.photo===image&&portraitPermission?.approved===true)return accept(out);
    dropPersistentCopy();persistent=out;if(out.photo&&canUsePortrait()){photo=out.photo;photoPersistentId=out.id;photoVerified=false;}
    if(photoFlow20238()&&out.id!==expected)draftConflict=true;
   }catch{if(persistentCurrent(current,serial)){dropPersistentCopy();persistent={error:true};}}}
   return false;
  }
 }

 async function choosePhoto(input){
  const file=input.files?.[0];input.value='';if(!file||!canUsePortrait()||busy||persistentBusy||!life.live())return;
  clearPhoto();photoLoading=true;const serial=photoSerial,current=snapshot,secret=token,still=()=>photoCurrent(serial,current,secret);
  notice(C('loading'));const printButton=view.querySelector('[data-cc-action="print"]');if(printButton)printButton.disabled=true;
  try{
   if(!await photoCheck(current,secret)){if(still()){invalidateCopy();notice(C('portraitRevoked'),'warn');}return;}if(!still())return;
   const sanitized=await makeClubPortrait(file,still);
   if(!await photoCheck(current,secret)){if(still()){invalidateCopy();notice(C('portraitRevoked'),'warn');}return;}if(!still())return;
   photoLoading=false;photo=sanitized;photoVerified=false;notice();render();watchPortrait();
  }catch{if(still()){clearPhoto();notice(C('portraitError'),'warn');render();}}
 }
 const refresh=async()=>{
  if(!life.live())return;const serial=++generation;busy=true;uncertain=false;confirmAction=null;notice(C('loading'));view.innerHTML='';
  try{
   if(tab==='list'){
    clearMember();const out=clubCardList(await call('kx_club_cards_list_v1',{p_club:club,p_limit:30,p_offset:offset}),club,30);if(!out)throw Error(C('unavailable'));list=out.items;total=out.total;
   }else if(tab==='template'){
    clearMember();template=clubCardTemplate(await call(prefix+'template_v1',{p_club:club}),{club});if(!template)throw Error(C('unavailable'));if(template.crest_revision!==undefined){try{const o=await call(prefix+'crest_orphans_v1',{p_club:club});if(o?.club_id===club&&Array.isArray(o.urls)&&o.urls.length<=30&&new Set(o.urls).size===o.urls.length&&o.urls.every(u=>dedicatedCrestPath(u,club)&&!template.crest_urls.includes(u)))crestOrphans=o.urls;}catch{crestOrphans=null;}}
   }else if(tab==='member'){
    clearMember();const exact=checkId(selected);
    const jobs=[call(prefix+'consent_v1',{p_club:club,p_socio:exact}),call(prefix+'mine_v1',{p_club:club,p_socio:exact})];
    if(mode==='portal'&&state.session.rol==='familia')jobs.push(call(prefix+'guardian_status_v1',{p_club:club,p_socio:exact}));
    if(mode==='manager')jobs.push(call(prefix+'template_v1',{p_club:club}));
    const results=await Promise.allSettled(jobs);life.assert();if(serial!==generation||selected!==exact)return;
    const value=i=>results[i]?.status==='fulfilled'?results[i].value:null;
    consent=clubCardConsent(value(0),club,exact);snapshot=clubCardSnapshot(value(1),{club,socio:exact});
    await loadIdentification();
    if(!holderPrivacy&&(!studentReadOnly||consent?.print_copy===true)){try{await readQrCopy();}catch{qrState='unavailable';token=null;}}
    if(mode==='manager'&&['missing','approved'].includes(consent?.state)&&releaseReady('privateClubCardEnrollmentReuse20236')){try{const e=await call(prefix+'enrollment_evidence_v1',{p_club:club,p_socio:exact});if(clubCardScoped(e,club,exact)&&typeof e.available==='boolean'&&typeof e.photo==='boolean'&&(e.available||e.legacy===true||['denied','approved'].includes(e.photo_choice)))signedEnrollment=e;}catch{signedEnrollment=null;}}
    if(mode==='manager'){template=clubCardTemplate(value(2),{club});const t=snapshot?.card?.template||template;if(t)individual={primary:t.primary_color,secondary:t.secondary_color};}
    if(mode==='portal'&&state.session.rol==='familia'){const d=value(2);guardian=clubCardScoped(d,club,exact)?clubGuardianRow(d):null;if(clubCardScoped(d,club,exact)&&d.state==='missing'&&d.request_id==null&&d.revision===0)guardian={state:'missing'};}
    if(persistentPortraitEnabled()&&(!consent?.roster_document_only||consent.roster_portrait_enabled||consent.roster_portrait_registered)){await loadPortraitPermission();if(snapshot?.card)await loadPersistent();}
    if(snapshot?.card&&!holderPrivacy)await loadSeal();
    if(!consent&&!snapshot&&!guardian){if(mode==='manager'&&list.some(r=>r.socio_id===exact)){memberFailure=true;}else throw Error(C('notAuthorized'));}
   }else if(tab==='verify'){clearMember();}
   if(serial===generation)notice();
  }catch{if(life.live()&&serial===generation){clearMember();notice(C('notAuthorized'),'warn');}}
  finally{if(life.live()&&serial===generation){busy=false;render();}}
 };
 function requirement(r){return {access_required:'flowAccess',birth_required:'flowBirth',membership_required:'flowMembership',unavailable:'flowUnavailable',unknown:'flowUnavailable'}[r?.eligibility]||'flowUnavailable';}
 function blocked(r){return ['access_required','birth_required','membership_required','unavailable'].includes(r?.eligibility);}
 function nav(){if(mode!=='manager')return '';if(tab==='member')return '<div class="kxcc-backnav kxcc-actions">'+button('flowBack','list')+'<button class="btn btn-ghost" type="button" data-cc-action="template">'+esc(D(8))+' · '+esc(C('crestTitle'))+'</button></div>';if(tab==='verify')return `<div class="kxcc-backnav">${button('flowBack','list')}</div>`;return `<div class="kxcc-nav kxcc-flow-nav" role="group" aria-label="${esc(C('manage'))}">${button('flowCreate','list',tab==='list',`aria-pressed="${tab==='list'}"`)}${button('flowDesign','template',tab==='template',`aria-pressed="${tab==='template'}"`)}</div>`; }
 function photoEntry(){if(declinedEnrollmentPhoto())return `<small class="kxcc-flow-hint" data-cc-enrollment-photo-declined>${esc(ER(7))}</small>`;
  if(!portraitEnabled()||consent?.roster_document_only)return '';
  const secondary=persistentPortraitEnabled()&&mode==='manager'&&Boolean(snapshot?.card);
  let result='<section class="kxcc-panel kxcc-photo-entry"><h4>'+esc(C('digitalPhoto'))+'</h4>';
  if(canUsePortrait()){
   const picker='<p>'+esc(secondary?PC(23):C('digitalPhotoHelp'))+'</p><label class="kxcc-form kxcc-portrait-controls"><span>'+esc(C('choosePortrait'))+'</span><input type="file" data-cc-photo accept="image/jpeg,image/png,image/webp" autocomplete="off" '+(busy||persistentBusy||uncertain||photoLoading?'disabled':'')+'></label>';
   result+=secondary?'<details data-cc-temporary-photo'+(photo&&!photoPersistentId?' open':'')+'><summary>'+esc(PC(24))+'</summary>'+picker+'</details>':picker;
   if(photo)result+=`<p class="kxcc-flow-hint">${esc(PC(photoPersistentId?2:23))}</p><label class="kxcc-check"><input type="checkbox" data-cc-photo-confirm ${photoVerified?'checked':''}><span>${esc(C('portraitConfirm'))}</span></label>${photoPersistentId?'':button('removePortrait','remove-photo')}`;
   if(!canPrintPortrait())result+='<p>'+esc(C('photoPreviewCopy'))+'</p>';
  }else if(consent?.portrait_local_allowed===true&&!snapshot?.card){result+='<p>'+esc(C('photoAfterIssue'))+'</p>';}
  else{result+='<p>'+esc(C('portraitAuthorizationMissing'))+'</p>'+button('photoReviewPermission','photo-permission',false,busy||uncertain?'disabled':'');}
  return result+'</section>';
 }
 function pendingDesign(){return mode==='manager'&&(Boolean(draftPortrait)||Boolean(snapshot?.card)&&individualChanged());}
 function allowDiscardDesign(){if(photoFlow20238()&&persistentBusy){notice(C('loading'),'warn');return false;}if(pendingIdentification()&&!window.confirm(I(21)))return false;return !pendingDesign()||window.confirm(draftPortrait&&photoFlow20238()?PC(27)+' · '+PC(26):PC(26));}
 function blockUntilDesignSaved(){if(identityPrintBlocked()){notice(I(identityUnavailable?14:15),'warn');view.querySelector('[data-cc-identity-form] button[type=submit]')?.focus();return true;}if(!snapshot?.card||!pendingDesign())return false;notice(PC(25),'warn');view.querySelector('[data-cc-action="save-individual"]')?.focus();return true;}
 function individualChanged(){const t=snapshot?.card?.template||template;return Boolean(individual&&t&&(individual.primary!==t.primary_color||individual.secondary!==t.secondary_color));}
 function individualCard(){const base=snapshot?.card||{...sample(template,clubName),name:list.find(r=>r.socio_id===selected)?.name||C('student'),discipline:'',group:'',grade:''};return {...base,template:{...base.template,primary_color:individual.primary,secondary_color:individual.secondary}};}
 function individualEditor(){if(mode!=='manager'||!consent?.can_manage||consent.state!=='approved'||!snapshot||!template||!individual)return '';return `<section class="kxcc-panel kxcc-individual"><h3>${esc(D(12))}</h3><p>${esc(D(15))}</p><div class="kxcc-palette-options">${clubCardPalettes.map(p=>`<button type="button" class="kxcc-palette-option" data-cc-individual-preset="${p.id}" aria-pressed="${individual.primary===p.primary&&individual.secondary===p.secondary}"><span class="kxcc-palette-chip" aria-hidden="true" style="--cc-swatch-a:${p.primary};--cc-swatch-b:${p.secondary}"></span><strong>${esc(C(p.label))}</strong></button>`).join('')}</div><div class="kxcc-pair"><label>${esc(C('primary'))}<input type="color" data-cc-individual-primary value="${esc(individual.primary)}"></label><label>${esc(C('secondary'))}<input type="color" data-cc-individual-secondary value="${esc(individual.secondary)}"></label></div><p data-cc-design-unsaved role="status" class="kxcc-warning" ${pendingDesign()?'':'hidden'}>${esc(PC(25))}</p><div class="kxcc-actions kxcc-individual-save"><button type="button" class="btn btn-ghost" data-cc-individual-reset>${esc(D(14))}</button></div><div data-cc-individual-preview>${!snapshot.card||individualChanged()?clubCardFaces(individualCard(),{preview:true,logo:cardLogo(individualCard(),club)||cardLogo(template,club)||logo,crests:cardCrests(snapshot.card||template,club),club}):''}</div> ${!snapshot.card&&!consent.roster_document_only?persistentEntry():''}</section>`;}
 function enrollmentEditor(disabled){const enabled=identificationEnabled(),label=enabled?I(20):S(0),field=`<label>${esc(label)}<select name="enrollment"><option value="">${esc(S(1))}</option>${consent.enrollments.map(e=>`<option value="${esc(e.id)}">${esc([e.discipline,e.group,e.grade].filter(Boolean).join(' · '))}</option>`).join('')}</select></label>`;return `<section class="kxcc-panel"><h3>${esc(PC(28))}</h3><p class="kxcc-flow-hint">${esc(S(10))}</p><form class="kxcc-form" data-cc-enrollment>${enabled?field:`<details><summary>${esc(S(0))}</summary>${field}</details>`}${photoFlow20238()&&consent?.print_copy&&!consent.roster_document_only?`<label class="kxcc-check"><input type="checkbox" name="automaticQr" checked><span>${esc(PC(30))}</span></label>`:''}<button class="btn btn-primary" type="submit" ${disabled}>${esc(PC(28))}</button></form></section>`;}
 function confirmation(action,warning){return `<div class="kxcc-panel"><p class="kxcc-warning">${esc(warning)}</p><label class="kxcc-check"><input type="checkbox" data-cc-confirm><span>${esc(C('confirm'))}</span></label><div class="kxcc-actions">${button('cancel','cancel')}${button('confirm','confirmed',true,'disabled')}</div></div>`;}
 function render(){
  stopCredentialReader();stopCredentialReader=()=>{};
  if(!life.live())return;
  const disabled=busy||persistentBusy||uncertain?'disabled':'';
  let html=nav();if(tab==='template'&&returnMember&&list.some(r=>r.socio_id===returnMember))html+='<button class="btn btn-ghost" type="button" data-cc-action="member" data-socio="'+esc(returnMember)+'">'+esc(D(11))+'</button>';
  if(tab==='list'){
   html+=`<section class="kxcc-panel"><h3>${esc(C('flowCreate'))}</h3><p class="kxcc-flow-hint">${esc(C('flowCreateHint'))}</p>${list.map(r=>`<div class="kxcc-row"><div><strong>${esc(r.name)}</strong><small>${esc(stateLabel(r.state))} · ${esc(C('flowConsentHeading'))}: ${esc(stateLabel(r.consent_state))}</small>${blocked(r)?`<small class="kxcc-flow-blocker">${esc(C(requirement(r)))}</small>`:''}</div>${(r.state!=='active'&&!r.can_issue&&r.eligibility==='ready'&&r.consent_state==='missing'?`<button type="button" class="btn btn-primary" data-cc-action="member" data-socio="${esc(r.socio_id)}" ${disabled}>${esc(R(10))}</button>`:button(r.state==='active'?'flowCurrent':r.can_issue?'issue':'flowRequirements','member',r.can_issue&&r.state!=='active',`data-socio="${esc(r.socio_id)}" ${disabled}`))}</div>`).join('')||`<p>${esc(C('noRows'))}</p>`}<div class="kxcc-actions">${button('prev','prev',false,offset<=0||busy?'disabled':'')}${button('next','next',false,offset+30>=total||busy?'disabled':'')}${button('refresh','refresh')}${recordReaderButton()}</div></section><details class="kxcc-qr-secondary"><summary>${esc(C('flowCheckQr'))}</summary><p>${esc(C('flowVerifyHint'))}</p>${button('flowCheckQr','verify')}</details>`;
  }else if(tab==='template'&&template){
   const canonicalCrest=cardLogo(template,club)||logo;const addCanonical=canonicalCrest.includes('/storage/v1/object/public/club-public-media/'+club+'/public-club-logo/')&&!template.crest_urls?.includes(canonicalCrest)&&template.crest_urls?.length<3;
   const crestFields=template.crest_revision===undefined?'':`<section class="kxcc-panel kxcc-crest-editor"><h3>${esc(C('crestTitle'))}</h3><p>${esc(C('crestHint'))}</p><div class="kxcc-crest-controls">${cardCrests(template,club).map((u,i)=>`<div><img src="${esc(u)}" alt="" referrerpolicy="no-referrer"><button type="button" class="btn btn-ghost" data-cc-crest-remove="${i}">${esc(C('crestRemove'))} ${i+1}</button></div>`).join('')}</div>${addCanonical?`<button type="button" class="btn btn-ghost" data-cc-crest-add-profile>${esc(C('crestAddProfile'))}</button>`:''}${template.crest_urls.length<3?`<label>${esc(C('crestUpload'))}<input type="file" accept="image/png,image/jpeg,image/webp" multiple data-cc-crest-upload></label>`:''}<button type="button" class="btn btn-ghost" data-cc-crest-reset ${template.crest_urls.length?'':'disabled'}>${esc(C('crestReset'))}</button></section>`;
   const cleanupFields=template.crest_revision===undefined?'':`<details class="kxcc-panel kxcc-crest-editor" data-cc-crest-cleanup><summary>${esc(C('crestCleanup'))} · ${crestOrphans===null?'—':crestOrphans.length}</summary>${crestOrphans===null?`<p>${esc(C('crestCleanupUnavailable'))}</p>`:crestOrphans.length?`<p>${esc(C('crestCleanupHint'))}</p><div class="kxcc-crest-controls">${crestOrphans.map((u,i)=>`<div><img src="${esc(u)}" alt="" referrerpolicy="no-referrer"><button type="button" class="btn btn-ghost" data-cc-crest-delete="${i}">${esc(C('crestDelete'))}</button></div>`).join('')}</div>`:`<p>${esc(C('noRows'))}</p>`}</details>`;
   const fields=crestFields+cleanupFields+`<form class="kxcc-form" data-cc-template><label>${esc(C('style'))}<select name="style">${clubCardStyles.map(x=>`<option value="${x}" ${template.style===x?'selected':''}>${esc(C(x))}</option>`).join('')}</select></label><fieldset class="kxcc-palette-picker"><legend>${esc(C('palette'))}</legend><p>${esc(C('paletteHint'))}</p><details class="kxcc-palette-group" data-cc-combined-palettes open><summary><span>${esc(C('combinedPalette'))} · ${clubCardPalettes.filter(p=>!p.mono).length}</span><small data-cc-palette-selection>${esc(C(clubCardPalettes.find(p=>p.primary===template.primary_color&&p.secondary===template.secondary_color)?.label||'customPalette'))}</small></summary><div class="kxcc-palette-options">${clubCardPalettes.filter(p=>!p.mono).map(p=>`<button type="button" class="kxcc-palette-option" data-cc-preset="${p.id}" aria-pressed="${template.primary_color===p.primary&&template.secondary_color===p.secondary}"><span class="kxcc-palette-chip" aria-hidden="true" style="--cc-swatch-a:${p.primary};--cc-swatch-b:${p.secondary}"></span><strong>${esc(C(p.label))}</strong></button>`).join('')}</div></details><div class="kxcc-palette-custom kxcc-palette-mono"><span>${esc(C('monoPalette'))}</span><div class="kxcc-palette-options">${clubCardPalettes.filter(p=>p.mono).map(p=>`<button type="button" class="kxcc-palette-option" data-cc-preset="${p.id}" aria-pressed="${template.primary_color===p.primary&&template.secondary_color===p.secondary}"><span class="kxcc-palette-chip" aria-hidden="true" style="--cc-swatch-a:${p.primary};--cc-swatch-b:${p.secondary}"></span><strong>${esc(C(p.label))}</strong></button>`).join('')}</div></div><div class="kxcc-palette-custom"><span>${esc(C('customPalette'))}</span><div class="kxcc-pair"><label>${esc(C('primary'))}<input type="color" name="primary" value="${esc(template.primary_color)}"></label><label>${esc(C('secondary'))}<input type="color" name="secondary" value="${esc(template.secondary_color)}"></label></div></div></fieldset><label>${esc(C('rules'))}<textarea name="rules" maxlength="160" rows="3">${esc(template.rules)}</textarea></label><div data-cc-template-preview>${clubCardFaces(sample(template,clubName),{logo:cardLogo(template,club)||logo,crests:cardCrests(template,club),preview:true,club})}</div><label class="kxcc-check"><input type="checkbox" name="confirm"><span>${esc(C('flowApplyDesign'))}</span></label><button class="btn btn-primary" type="submit" disabled>${esc(C('save'))}</button></form>`;
   html+=`<section class="kxcc-panel"><h3>${esc(C('flowDesign'))} · #${template.revision}</h3><p class="kxcc-flow-hint">${esc(C('flowDesignHint'))}</p>${fields}<div class="kxcc-panel" data-cc-template-next><p class="kxcc-flow-hint">${esc(R(11))}</p><button class="btn btn-primary" type="button" data-cc-action="list" ${disabled}>${esc(R(12))}</button></div></section>`;
  }else if(tab==='verify'){
   html+=`<section class="kxcc-panel"><h3>${esc(C('flowCheckQr'))}</h3><p class="kxcc-flow-hint">${esc(C('flowVerifyHint'))}</p><p>${esc(C('scanCode'))}</p>${recordReaderButton()}<form class="kxcc-form" data-cc-verify><label>${esc(C('code'))}<input name="token" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64" required></label><button class="btn btn-primary" type="submit" ${disabled}>${esc(C('verify'))}</button>${credentialQrControls()}</form></section>`;
  }else if(tab==='member'){
   if(studentReadOnly){
    if(snapshot?.state==='active'&&snapshot.card&&consent?.state==='approved'){
     const printable=clubCardPrintable(snapshot,token),plainPrintable=snapshot.card.print_copy===true&&consent.print_copy===true;
     html+=`<section class="kxcc-panel" data-cc-student-card><h3>${esc(C('title'))} · ${esc(stateLabel(snapshot.state))}</h3>${clubCardFaces(displayedCard(),{token:plainPrintable?token:null,logo:cardLogo(snapshot.card,club),crests:cardCrests(snapshot.card,club),preview:!plainPrintable,plain:plainPrintable&&!printable,club,photo:persistent?.photo||'',persistentPhoto:Boolean(persistent?.photo),federationSeal:federationSealEnabled()?sealStatus?.seal||null:null})}${identityUnavailable?status(I(14),'warn'):''}${plainPrintable?`<div class="kxcc-actions">${printable?button('print','print',true,identityPrintBlocked()?'disabled':disabled)+pdfButton(false,identityPrintBlocked()?'disabled':disabled):''}${!printable?`<button class="btn btn-ghost" type="button" data-cc-action="print-plain" ${identityPrintBlocked()?'disabled':disabled}>${esc(S(2))}</button>`+pdfButton(true,identityPrintBlocked()?'disabled':disabled):''}</div>`:''}${qrState==='unavailable'?status(S(18),'warn'):['missing','legacy'].includes(qrState)?status(S(19),'warn'):''}</section>`;
    }else{
     const pending=snapshot?.state==='missing'&&consent&&['missing','approved'].includes(consent.state);
     html+=`<section class="kxcc-panel" data-cc-student-card><h3>${esc(C(pending?'holderPending':'title'))}</h3>${pending?`<p>${esc(C('holderPendingHint'))}</p>`:status(stateLabel(snapshot?.state==='active'||snapshot?.state==='missing'?(consent?.state==='denied'||consent?.state==='revoked'?consent.state:'unavailable'):snapshot?.state||'unavailable'),'warn')}${!pending?`<p>${esc(C('holderUnavailableHint'))}</p>`:''}</section>`;
    }
    html+=`<div class="kxcc-actions">${button('refresh','refresh')}</div>`;view.innerHTML=html;bind();return;
   }
   const selectedRow=mode==='manager'?list.find(r=>r.socio_id===selected):null;
   const readyFromSheet=mode==='manager'&&signedEnrollment?.available===true&&snapshot&&template&&consent?.state==='missing';
   if(readyFromSheet){
    if(selectedRow)html+=`<section class="kxcc-panel kxcc-selected"><span class="kxcc-kicker">${esc(C('student'))}</span><h3>${esc(selectedRow.name)}</h3></section>`;
    html+=`<section class="kxcc-panel" data-cc-signed-enrollment-ready><h3>${esc(ER(signedEnrollment.photo?5:6))}</h3><p>${esc(ER(signedEnrollment.photo?1:2))}</p>${identificationEnabled()?`<label class="kxcc-form">${esc(I(1))}<input data-cc-signed-discipline maxlength="64" autocomplete="off"></label><p class="kxcc-flow-hint">${esc(I(2))}</p>`:''}<button class="btn btn-primary" type="button" data-cc-action="issue-signed-enrollment" ${disabled}>${esc(ER(3))}</button></section>`;
    view.innerHTML=html;bind();return;
   }
   if(selectedRow)html+=`<section class="kxcc-panel kxcc-selected"><span class="kxcc-kicker">${esc(C('student'))}</span><h3>${esc(selectedRow.name)}</h3><p>${esc(C('flowCreateHint'))}</p></section>`;
   if(memberFailure){html+=`<section class="kxcc-panel"><h3>${esc(C('flowRequirements'))}</h3>${status(C(requirement(selectedRow)),'warn')}<p>${esc(C('flowConsentHint'))}</p><div class="kxcc-actions">${button('flowRefresh','refresh',true)}</div></section>`;view.innerHTML=html;bind();return;}
   if(managementOpen&&mode==='manager'&&snapshot?.card&&consent?.can_manage){
    html+=`<section class="kxcc-panel" data-cc-management><h3>${esc(consent?.roster_document_only?R(5):S(6))}</h3>${pairs([['holder',snapshot.card.name],['status',stateLabel(snapshot.state)],['validUntil',snapshot.card.expires_on]])}<div class="kxcc-actions"><button type="button" class="btn btn-primary" data-cc-action="close-management">${esc(S(7))}</button>${button('revoke','revoke',false,disabled)}</div></section>`;
    html+=`<details class="kxcc-panel"><summary>${esc(C('reissue'))}</summary>${enrollmentEditor(disabled)}</details>`;
    if(confirmAction)html+=confirmation(confirmAction,confirmAction==='revoke'?C('revocationWarning'):C('rotateWarning'));
    view.innerHTML=html;bind();return;
   }
   const documentaryReady=mode==='manager'&&consent?.state==='missing'&&Boolean(consent.roster_document_available||consent.can_record_document||consent.roster_document_transfer_available);
   if(consent&&!documentaryReady){
    if(mode==='manager'&&consent.state==='approved')html+='<details class="kxcc-panel"><summary>'+esc(C('flowConsentHeading'))+'</summary>';
    html+=`<section class="kxcc-panel" data-cc-consent-panel tabindex="-1"><h3>${esc(C('flowConsentHeading'))}</h3>${pairs([['status',consent.state==='missing'?C('noConsent'):stateLabel(consent.state)],['expiry',consent.expires_on||'—']])}<p>${esc(declinedEnrollmentPhoto()?ER(7):C(!portraitEnabled()?'noPhoto':consent.portrait_local_allowed?'portraitLocal':mode==='portal'&&consent.can_consent?'portraitConsentRevision':'portraitAuthorizationMissing'))}</p>${consent.can_consent&&mode==='portal'?`<div class="kxcc-policy">${esc(consent.policy_text)}</div>${consent.state==='approved'?`<p class="kxcc-warning">${esc(C('revocationWarning'))}</p>`:''}<label class="kxcc-check"><input type="checkbox" data-cc-policy><span>${esc(C('policy'))} · ${esc(consent.policy_version)}</span></label><label class="kxcc-check"><input type="checkbox" data-cc-print-consent><span>${esc(C('printConsent'))}</span></label>${portraitEnabled()&&consent.portrait_policy_version===clubCardPortraitPolicy&&consent.portrait_policy_text?`<div class="kxcc-policy">${esc(consent.portrait_policy_text)}</div><label class="kxcc-check"><input type="checkbox" data-cc-portrait-consent disabled><span>${esc(C('portraitConsent'))} · ${esc(consent.portrait_policy_version)}</span></label>`:''}<div class="kxcc-actions">${button('allow','allow',true,'disabled')}${button('deny','deny',false,'disabled')}${consent.state==='approved'?button('withdraw','withdraw',false,disabled):''}</div>`:''}</section>`;
   }
   if(consent&&mode==='manager'&&consent.state==='approved')html+='</details>';
    if(consent?.authorization_source==='club_document_roster'&&consent.state==='approved')html+=`<section class="kxcc-panel"><h3>${esc(C('documentaryRecorded'))}</h3><p>${esc(R(snapshot?.card?(consent.roster_portrait_enabled?7:3):portraitPermission?.approved===true?18:15))}</p></section>`;
    if(consent?.authorization_source==='club_document')html+=`<section class="kxcc-panel"><h3>${esc(C('documentaryRecorded'))}</h3><p>${esc(C('documentaryRecordedHint'))}</p></section>`;
   if(mode==='manager'&&signedEnrollment?.legacy===true&&!signedEnrollment.available)html+=`<section class="kxcc-panel"><p>${esc(ER(4))}</p></section>`;
   if(mode==='manager'&&consent?.roster_document_available){
    html+=`<section class="kxcc-panel"><h3>${esc(R(13))}</h3><p><strong>${esc(R(0))}</strong></p><p>${esc(R(14))}</p>${consent.roster_portrait_enabled?'':`<p>${esc(R(1))}</p>`}<form class="kxcc-form" data-cc-roster-documentary tabindex="-1"><input type="hidden" name="documentRef" value="${esc(uuid())}"><label>${esc(C('documentaryDate'))}<input type="date" name="signedOn" required></label><label class="kxcc-check"><input type="checkbox" name="private"><span>${esc(R(consent.roster_document_minor?2:4))}</span></label><label class="kxcc-check"><input type="checkbox" name="print"><span>${esc(R(17))}</span></label>${consent.roster_portrait_enabled&&persistentPortraitEnabled()?`<fieldset class="kxcc-form"><legend>${esc(PC(11))}</legend><label class="kxcc-check"><input type="checkbox" name="photo"><span>${esc(R(8))}</span></label><label class="kxcc-check"><input type="checkbox" name="printPhoto" disabled><span>${esc(R(9))}</span></label></fieldset>`:''}<button class="btn btn-primary" type="submit" disabled>${esc(C('documentaryButton'))}</button></form></section>`;
   }else if(mode==='manager'&&(consent?.can_record_document||consent?.roster_document_transfer_available)){
    html+=`<section class="kxcc-panel"><h3>${esc(C('documentaryTitle'))}</h3><p>${esc(C('documentaryHint'))}</p><form class="kxcc-form" data-cc-documentary tabindex="-1"><input type="hidden" name="documentRef" value="${esc(uuid())}"><p class="kxcc-flow-hint">${esc(S(8))}</p><label>${esc(C('documentaryDate'))}<input type="date" name="signedOn" required></label><label class="kxcc-check"><input type="checkbox" name="private"><span>${esc(C('documentaryPrivate'))}</span></label><label class="kxcc-check"><input type="checkbox" name="print"><span>${esc(C('documentaryPrint'))}</span></label>${portraitEnabled()&&!consent.roster_document_transfer_available?`<label class="kxcc-check"><input type="checkbox" name="portrait" disabled><span>${esc(C('documentaryPortrait'))}</span></label>`:''}<label class="kxcc-check"><input type="checkbox" name="confirmation"><span>${esc(C('documentaryConfirm'))}</span></label><button type="submit" disabled>${esc(C('documentaryButton'))}</button></form></section>`;
   }
   if(mode==='portal'&&state.session.rol==='familia'&&guardian&&(!consent?.can_consent||guardian.state!=='verified')){
    html+=`<section class="kxcc-panel"><h3>${esc(C('guardianReview'))}</h3><p>${esc(C('reviewHint'))}</p>${pairs([['status',guardian.state==='missing'?C('guardianNeeded'):stateLabel(guardian.state)]])}${['missing','rejected','denied','revoked','expired'].includes(guardian.state)?button('requestReview','guardian-request',true,disabled):''}</section>`;
   }
   if(mode!=='manager'||consent?.state==='approved')html+=mode==='manager'&&portraitPermission&&!declinedEnrollmentPhoto()?`<details class="kxcc-panel"><summary>${esc(PC(11))}</summary>${permissionEntry()}</details>`:permissionEntry();
   if(holderPrivacy){if(persistent?.id&&portraitAvailability?.can_remove===true)html+=`<section class="kxcc-panel"><button type="button" class="btn btn-ghost" data-cc-action="remove-persistent-photo" ${disabled}>${esc(PC(7))}</button></section>`;if(confirmAction)html+=confirmation(confirmAction,C('revocationWarning'));html+=`<div class="kxcc-actions">${button('refresh','refresh')}</div>`;view.innerHTML=html;bind();return;}
   const rosterCreate=mode==='manager'&&consent?.can_manage&&consent.state==='approved'&&consent.roster_document_only&&snapshot&&template&&!snapshot.card;
   html+=identificationEditor();
   if(rosterCreate)html+=`<section data-cc-roster-next>${persistentEntry()}${enrollmentEditor(disabled)}</section>`;
   html+=individualEditor();
   if(snapshot?.card){
    const printable=clubCardPrintable(snapshot,token),plainPrintable=snapshot.card.print_copy===true&&consent?.state==='approved';
    html+=sealPanel()+`<section class="kxcc-panel"><h3>${esc(C('title'))} · ${esc(stateLabel(snapshot.state))}</h3>${persistentEntry()}${mode==='manager'&&persistentPortraitEnabled()&&portraitPermission?.approved===true?`<details class="kxcc-panel"><summary>${esc(PC(24))}</summary>${photoEntry()}</details>`:photoEntry()}${clubCardFaces(displayedCard(),{token:photo&&!photoVerified&&!photoPersistentId?null:token,logo:cardLogo(snapshot.card,club),crests:cardCrests(snapshot.card,club),preview:!plainPrintable,plain:plainPrintable&&(!printable||Boolean(photo&&!photoVerified&&!photoPersistentId)),club,photo:canUsePortrait()&&photo?photo:persistent?.photo||'',persistentPhoto:Boolean(persistent?.photo),federationSeal:federationSealEnabled()?sealStatus?.seal||null:null})}<p class="kxcc-preview-note">${esc(printable?qrState==='ready'?S(13):C('currentCopy'):plainPrintable?consent?.roster_document_only?R(consent.roster_portrait_enabled?7:3):S(9):C('noToken'))}</p>${qrState==='unavailable'?status(S(18),'warn'):mode==='portal'&&['missing','legacy'].includes(qrState)?status(S(19),'warn'):''}${pairs([['holder',snapshot.card.name],['status',stateLabel(snapshot.state)],['validUntil',snapshot.card.expires_on]])}${plainPrintable&&photo&&canUsePortrait()&&(photoPersistentId||photoVerified)?`<label class="kxcc-check"><input type="checkbox" data-cc-plain-photo ${plainPhoto?'checked':''}><span>${esc(S(12))}</span></label>`:''}<div class="kxcc-actions">${mode==='manager'&&consent?.can_manage&&snapshot.state==='active'?`<button type="button" class="btn btn-primary" data-cc-action="save-individual" ${pendingDesign()?disabled:'disabled'}>${esc(PC(28))}</button>`:''}${plainPrintable?`<button class="btn btn-ghost" type="button" data-cc-action="print-plain" ${photoLoading||pendingDesign()||identityPrintBlocked()?'disabled':disabled}>${esc(printable?S(16):S(2))}</button>`+pdfButton(true,photoLoading||pendingDesign()||identityPrintBlocked()?'disabled':disabled):''}${plainPrintable&&!printable&&mode==='manager'&&consent?.can_manage&&['missing','legacy'].includes(qrState)?`<button type="button" class="btn btn-primary" data-cc-action="persist-qr" ${photoLoading||pendingDesign()||identityPrintBlocked()?'disabled':disabled}>${esc(S(qrState==='legacy'?15:17))}</button>`:''}${printable?`<button class="btn btn-ghost" type="button" data-cc-action="print" ${photoLoading||pendingDesign()||identityPrintBlocked()||photo&&!photoVerified&&!photoPersistentId?'disabled':disabled}>${esc(S(3))}</button>`+pdfButton(false,photoLoading||pendingDesign()||identityPrintBlocked()||photo&&!photoVerified&&!photoPersistentId?'disabled':disabled):''}${mode==='manager'&&consent?.can_manage&&snapshot.state==='active'?`<button type="button" class="btn btn-ghost" data-cc-action="open-management" ${disabled}>${esc(consent?.roster_document_only?R(5):S(6))}</button>`:''}</div></section>`;
   }else if(snapshot){html+=`<section class="kxcc-panel"><h3>${esc(C('title'))}</h3>${status(stateLabel(snapshot.state))}</section>`;}
   if(mode==='manager'&&consent?.can_manage&&consent.state==='approved'&&snapshot&&template&&snapshot.state!=='active'){
    if(!rosterCreate)html+=enrollmentEditor(disabled);
   }else if(mode==='manager'&&consent?.state!=='approved'&&!documentaryReady)html+=`<section class="kxcc-panel"><h3>${esc(C('flowRequirements'))}</h3>${status(C(!consent?'flowUnavailable':consent.state==='denied'||consent.state==='revoked'?'consentDenied':'noConsent'),'warn')}<p>${esc(C(consent?.can_record_document||consent?.roster_document_available||consent?.roster_document_transfer_available?'documentaryHint':'flowConsentHint'))}</p></section>`;
   html+=`<div class="kxcc-actions">${button('refresh','refresh')}</div>`;
  }
  if(confirmAction)html+=confirmation(confirmAction,confirmAction==='revoke'||confirmAction==='withdraw'?C('revocationWarning'):confirmAction==='guardian-request'?C('reviewHint'):confirmAction==='issue'&&snapshot?.revision===0?C('flowIssueConfirm'):C('rotateWarning'));
  view.innerHTML=html;bind();
  if(busy||persistentBusy||uncertain)view.querySelectorAll('button:not([data-cc-action="refresh"]):not([data-cc-action="list"])').forEach(x=>x.disabled=true);
 }
 let pendingEnrollment=null,pendingQr=false,signedEnrollment=null;
 async function mutate(fn,{keep=false,carryPhoto=false}={}){
  if(studentReadOnly||busy||persistentBusy||uncertain||!life.live())return;
  if(!keep&&!allowDiscardDesign())return;
  const retained=carryPhoto&&canUsePortrait()&&photo&&!photoLoading?{photo,verified:photoVerified,socio:selected,version:consent.version,persistentId:photoPersistentId}:null;
  busy=true;clearPhoto();token=null;resetPrint();confirmAction=null;notice(C('loading'));view.querySelectorAll('button,input,select,textarea').forEach(x=>x.disabled=true);
  try{await fn();life.assert();busy=false;
   if(!keep){await refresh();if(life.live()&&!noticeText)notice(C('saved'),'ok');}
   else{await loadIdentification();await loadPersistent();await loadSeal();life.assert();if(draftPortrait&&mode==='manager'){persistentBusy=true;const saved=await saveManagerPortrait();persistentBusy=false;if(!saved){notice(PC(31),'warn');render();return;}}if(retained){if(selected!==retained.socio||consent?.version!==retained.version||!canPrintPortrait()||!await photoCheck(snapshot,token))throw Error(C('portraitRevoked'));life.assert();if(!retained.persistentId||(persistent?.id===retained.persistentId&&persistent.photo===retained.photo)){photo=retained.photo;photoVerified=retained.verified;photoPersistentId=retained.persistentId;watchPortrait();}}managementOpen=false;notice(qrState==='ready'?S(13):token?C('issued'):consent?.roster_document_only?R(consent.roster_portrait_enabled?7:3):S(9),'ok');render();}
  }catch(error){if(life.live()){token=null;clearMember();busy=false;uncertain=true;notice(C(error?.code==='CLUB_CARD_GUARDIAN_REVIEW_REQUIRED'?'reviewHint':error?.code==='CLUB_CARD_UNAVAILABLE'?'notAuthorized':'unknownWrite'),'warn');render();}}
 }
 function renderConfirm(action){confirmAction=action;render();view.querySelector('[data-cc-confirm]')?.focus();}
 function confirmIssue(){
  if(!snapshot||!consent||consent.state!=='approved'||pendingIdentification()){if(pendingIdentification())notice(I(15),'warn');return;}
  const expected=snapshot.revision,exact=selected,req=uuid(),args={p_club:club,p_socio:exact,p_expected_revision:expected,p_request_id:req,p_confirm_rotation:expected>0};
  args.p_enrollment=pendingEnrollment?checkId(pendingEnrollment):null;args.p_template_revision=template.revision;args.p_primary_color=individual?.primary||template.primary_color;args.p_secondary_color=individual?.secondary||template.secondary_color;
  void mutate(async()=>{const out=clubCardIssueResult(await call(prefix+'save_simple_v1',args),club,exact,expected);if(!out)throw Error(C('unavailable'));snapshot=out;token=out.token;qrState=null;try{await readQrCopy((photoFlow20238()?pendingQr:releaseReady('privateClubCardEnrollmentReuse20236'))&&consent?.print_copy===true&&!consent.roster_document_only);}catch{qrState='unavailable';token=null;}if(mode==='manager')individual={primary:out.card.template.primary_color,secondary:out.card.template.secondary_color};}, {keep:true});
 }
 function bind(){
  view.querySelectorAll('[data-cc-action]').forEach(b=>b.onclick=()=>{
   if(!life.live()||busy||persistentBusy||b.disabled)return;
   const a=b.dataset.ccAction;
   if(studentReadOnly&&!['print','print-plain','pdf','pdf-plain','refresh'].includes(a))return;
   if(holderPrivacy&&!['refresh','allow','deny','withdraw','confirmed','cancel','withdraw-persistent-permission','remove-persistent-photo'].includes(a))return;
   if(a==='record-reader'&&recordReaderAllowed()){if(!allowDiscardDesign())return;void import('./qr-reader-center.js').then(({openQrReaderCenter})=>{if(life.live()&&recordReaderAllowed())openQrReaderCenter({initialMode:'club_card'});}).catch(()=>notice(C('unavailable'),'warn'));return;}
   if(['list','template','verify','member','prev','next','refresh'].includes(a)&&!allowDiscardDesign())return;
   if(['list','template','verify'].includes(a)){if(a==='template'&&tab==='member')returnMember=selected;else if(a==='list')returnMember=null;tab=a;clearMember();void refresh();return;}
   if(a==='member'&&mode==='manager'&&list.some(r=>r.socio_id===b.dataset.socio)){selected=b.dataset.socio;returnMember=null;tab='member';void refresh();return;}
   if(a==='prev'){offset=Math.max(0,offset-30);void refresh();return;}
   if(a==='next'){offset+=30;void refresh();return;}
   if(a==='refresh'){void refresh();return;}
   if(a==='cancel'){confirmAction=null;render();return;}
   if(a==='issue-signed-enrollment'&&mode==='manager'&&signedEnrollment?.available&&consent?.state==='missing'&&snapshot&&template){const exact=selected,expected=snapshot.revision;void mutate(async()=>{const discipline=identificationEnabled()?cleanIdentificationText(view.querySelector('[data-cc-signed-discipline]')?.value||''):'';if(discipline===null)throw Error(C('unavailable'));const args={p_club:club,p_socio:exact,p_template_revision:template.revision,p_expected_revision:expected,p_request_id:uuid(),p_confirm_rotation:expected>0,p_primary_color:individual?.primary||template.primary_color,p_secondary_color:individual?.secondary||template.secondary_color};const out=clubCardIssueResult(await call(prefix+(discipline?'issue_identification_from_enrollment_20248':'save_from_enrollment_v1'),discipline?{...args,p_discipline:discipline}:{...args,p_enrollment:null}),club,exact,expected);if(!out)throw Error(C('unavailable'));});return;}
   if(a==='open-management'&&mode==='manager'&&snapshot?.card&&consent?.can_manage){if(pendingDesign()){notice(PC(25),'warn');return;}managementOpen=true;render();return;}
   if(a==='close-management'){managementOpen=false;confirmAction=null;render();return;}
   if(a==='discard-photo'&&mode==='manager'){clearDraft();render();return;}
   if(a==='save-photo'&&photoFlow20238()&&mode==='manager'&&snapshot?.state==='active'&&draftPortrait&&!draftConflict){persistentBusy=true;notice(C('loading'));render();void(async()=>{try{notice(await saveManagerPortrait()?PC(2):PC(1),draftPortrait?'warn':'ok');}finally{if(life.live()){persistentBusy=false;render();}}})();return;}
   if(a==='save-card-photo'&&photoFlow20238()&&mode==='manager'&&draftPortrait&&!snapshot?.card){view.querySelector('[data-cc-enrollment]')?.requestSubmit();return;}
    if(a==='save-individual'&&mode==='manager'&&consent?.can_manage&&consent.state==='approved'&&snapshot?.state==='active'&&draftPortrait&&!individualChanged()){persistentBusy=true;void (async()=>{try{notice(await saveManagerPortrait()?C('saved'):PC(31),draftPortrait?'warn':'ok');}finally{if(life.live()){persistentBusy=false;render();}}})();return;}
    if(a==='save-individual'&&mode==='manager'&&consent?.can_manage&&consent.state==='approved'&&snapshot?.card&&individualChanged()){
    const current=snapshot,secret=token,colors={...individual},retained=photo&&!photoLoading&&canUsePortrait()?{photo,verified:photoVerified,persistentId:photoPersistentId}:null;busy=true;resetPrint();clearPhoto();view.querySelectorAll('button,input,select,textarea').forEach(x=>x.disabled=true);
    void (async()=>{try{const result=clubCardSnapshot(await call(prefix+'design_save_v1',{p_club:club,p_socio:current.socio_id,p_card:current.card.card_id,p_revision:current.revision,p_expected_appearance_revision:current.card.appearance_revision,p_primary_color:colors.primary,p_secondary_color:colors.secondary}),{club,socio:current.socio_id,rev:current.revision});life.assert();if(!result?.card||result.card.card_id!==current.card.card_id||result.card.appearance_revision!==current.card.appearance_revision+1||result.card.template.primary_color!==colors.primary||result.card.template.secondary_color!==colors.secondary)throw Error(C('unavailable'));const fresh=clubCardSnapshot(await call(prefix+'mine_v1',{p_club:club,p_socio:current.socio_id}),{club,socio:current.socio_id,rev:current.revision});life.assert();if(!fresh?.card||fresh.card.card_id!==result.card.card_id||fresh.card.appearance_revision!==result.card.appearance_revision||fresh.card.template.primary_color!==colors.primary||fresh.card.template.secondary_color!==colors.secondary)throw Error(C('unavailable'));snapshot=fresh;token=secret;await loadPortraitPermission();await loadPersistent();life.assert();if(retained){if(!canUsePortrait()||!await photoCheck(snapshot,token))throw Error(C('portraitRevoked'));life.assert();if(!retained.persistentId||(persistent?.id===retained.persistentId&&persistent.photo===retained.photo)){photo=retained.photo;photoVerified=retained.verified;photoPersistentId=retained.persistentId;watchPortrait();}}if(draftPortrait&&!await saveManagerPortrait())notice(PC(31),'warn');else notice(C('saved'),'ok');}catch{if(life.live()){clearMember();uncertain=true;notice(C('unknownWrite'),'warn');}}finally{if(life.live()){busy=false;render();}}})();return;
   }
   if(a==='withdraw-persistent-permission'&&portraitPermission?.can_revoke&&window.confirm(PC(10))){const version=portraitPermission.consent_version;void mutate(async()=>{if(await call(prefix+(consent?.roster_document_only?'roster_portrait_revoke_v1':'portrait_permission_revoke_v2'),{p_club:club,p_socio:selected,p_expected_version:version})!==true)throw Error(C('unavailable'));});return;}
   if(a==='remove-persistent-photo'){void removePersistent();return;}
   if(a==='use-persistent-photo'&&persistent?.photo&&canUsePortrait()){clearPhoto();photo=persistent.photo;photoPersistentId=persistent.id;photoVerified=false;render();return;}
   if(a==='remove-photo'){clearPhoto();render();return;}
   if(a==='photo-storage-permission'){const panel=view.querySelector('[data-cc-portrait-permission]');if(panel?.closest('details'))panel.closest('details').open=true;panel?.scrollIntoView({block:'start',behavior:'smooth'});panel?.querySelector('input:not([type=hidden])')?.focus({preventScroll:true});return;}
   if(a==='photo-permission'){const panel=view.querySelector(consent?.can_record_document?'[data-cc-documentary]':'[data-cc-consent-panel]');if(panel?.closest('details'))panel.closest('details').open=true;panel?.scrollIntoView({block:'start',behavior:'smooth'});panel?.focus({preventScroll:true});return;}
   if(a==='allow'||a==='deny'){
    const print=a==='allow'&&view.querySelector('[data-cc-print-consent]')?.checked===true;
    const portrait=print&&portraitEnabled()&&view.querySelector('[data-cc-portrait-consent]')?.checked===true&&consent?.portrait_policy_version===clubCardPortraitPolicy;
    if(!view.querySelector('[data-cc-policy]')?.checked||!consent?.can_consent||mode!=='portal')return;
    void mutate(async()=>{const args={p_club:club,p_socio:selected,p_expected_version:consent.version,p_policy_version:consent.policy_version,p_approved:a==='allow',p_print_copy:print};if(portrait){args.p_portrait_local=true;args.p_portrait_policy_version=consent.portrait_policy_version;}const out=clubCardConsent(await call(prefix+(portrait?'consent_decide_v2':'consent_decide_v1'),args),club,selected);if(out&&out.portrait_local_allowed!==portrait)throw Error(C('unavailable'));if(!out||out.version!==consent.version+1||out.state!==(a==='allow'?'approved':'denied'))throw Error(C('unavailable'));});
    return;
   }
   if(a==='persist-qr'){
    if(mode!=='manager'||!consent?.can_manage||blockUntilDesignSaved()||!['missing','legacy'].includes(qrState))return;
    const replace=qrState==='legacy';
    if(replace&&!window.confirm(S(14)))return;
    void mutate(async()=>{await readQrCopy(true,replace);},{keep:true,carryPhoto:true});return;
   }
   if(['withdraw','revoke','guardian-request'].includes(a)){renderConfirm(a);return;}
   if(a==='confirmed'){
    if(!view.querySelector('[data-cc-confirm]')?.checked||!confirmAction)return;
    const action=confirmAction;
    if(action==='issue'){confirmIssue();return;}
    if(action==='revoke'&&mode==='manager'&&consent?.can_manage&&snapshot){void mutate(async()=>{const d=activeScopeRow(await call(prefix+'revoke_v1',{p_club:club,p_socio:selected,p_expected_revision:snapshot.revision,p_confirm:true}),club,selected);if(d.state!=='revoked'||d.revision!==snapshot.revision)throw Error(C('unavailable'));});}
    if(action==='withdraw'&&mode==='portal'&&consent?.can_consent){void mutate(async()=>{const d=activeScopeRow(await call(prefix+'consent_withdraw_v1',{p_club:club,p_socio:selected,p_expected_version:consent.version}),club,selected);if(d.state!=='revoked'||d.version!==consent.version)throw Error(C('unavailable'));});}
    if(action==='guardian-request'&&mode==='portal'&&state.session.rol==='familia'){void mutate(async()=>{const d=clubGuardianRow(await call(prefix+'guardian_request_v1',{p_club:club,p_socio:selected,p_request_id:uuid()}));if(!d||d.state!=='pending')throw Error(C('unavailable'));});}
    return;
   }
   if(['print','print-plain','pdf','pdf-plain'].includes(a)&&(!studentReadOnly||consent?.state==='approved'&&consent.print_copy===true)&&!pendingDesign()&&!identityPrintBlocked()&&!photoLoading&&(['print','pdf'].includes(a)?clubCardPrintable(snapshot,token):snapshot?.state==='active'&&snapshot.card?.print_copy===true&&consent?.state==='approved')){
     const plain=['print-plain','pdf-plain'].includes(a),downloadOnly=['pdf','pdf-plain'].includes(a);
     if(!plain&&photo&&!photoVerified&&mode==='manager'&&photoPersistentId&&canPrintPortrait()&&window.confirm(C('portraitConfirm')))photoVerified=true;
     if(!plain&&photo&&(!canPrintPortrait()||!photoVerified&&!(studentReadOnly&&photoPersistentId)))return;
    if(printing&&popup?.closed)resetPrint();if(printing||popup&&!popup.closed)return;
    if(!downloadOnly){popup=window.open('','_blank','width=800,height=1000');if(!popup){notice(C('printError'),'warn');return;}popup.opener=null;}else{popup=null;busy=true;notice(C('loading'));render();}
    const current=snapshot,secret=token,includePhoto=Boolean(photo&&canUsePortrait()&&(plain?plainPhoto&&(photoVerified||photoPersistentId):photoVerified||studentReadOnly&&photoPersistentId)),storedId=includePhoto?photoPersistentId:null,storedPhoto=photo;
    const verifyPhoto=storedId?async()=>{const assert=()=>{life.assert();if(snapshot!==current||token!==secret||photoPersistentId!==storedId||photo!==storedPhoto)throw Error(C('printError'));};const out=await readClubPersistentPortrait(current,assert);assert();if(out.id!==storedId||out.photo!==storedPhoto)throw Error(C('printError'));}:null;
    const frozenSeal=!plain&&federationSealEnabled()?clubFederationSeal(sealStatus?.seal):null;
    const verifySeal=frozenSeal?async()=>{life.assert();if(snapshot!==current||token!==secret||!federationSealEnabled())throw Error(C('printError'));const args={p_club:club,p_socio:current.socio_id,p_card:current.card.card_id,p_revision:current.revision};const fresh=clubFederationSealStatus(await call(prefix+'federation_seal_status_20238',args),args);if(snapshot!==current||JSON.stringify(fresh?.seal)!==JSON.stringify(frozenSeal))throw Error(C('printError'));}:null;
    const frozenIdentification=identification,scope=identificationScope(),verifyIdentification=frozenIdentification?async()=>{life.assert();if(snapshot!==current||!identificationEnabled())throw Error(C('printError'));const fresh=await readIdentification(scope);if(snapshot!==current||JSON.stringify(fresh)!==JSON.stringify(frozenIdentification))throw Error(C('printError'));}:null;
    const run=++printEpoch,assertPrintCurrent=()=>{life.assert();if(printEpoch!==run||snapshot!==current||token!==secret)throw Error(C('printError'));};printing=true;printingDownload=downloadOnly;void printCard({identification:frozenIdentification,verifyIdentification,assertPrintCurrent,snapshot:current,token:plain?null:secret,plain,logo:cardLogo(current.card,club),life,call,popup,notice:(...args)=>{if(printEpoch===run)notice(...args);},photo:includePhoto?photo:'',verifyPhoto,federationSeal:frozenSeal,verifySeal,downloadOnly,onInvalid:()=>{if(printEpoch===run&&snapshot===current&&token===secret)invalidateCopy();}}).finally(()=>{if(printEpoch!==run)return;printing=false;printingDownload=false;if(downloadOnly&&life.live()){busy=false;render();}});
   }
  });
  const identityForm=view.querySelector('[data-cc-identity-form]');if(identityForm){const f=identityForm.elements;const update=()=>{identityDraft={discipline:f.discipline.value.trim(),ageMode:f.ageMode.value,ageRef:f.ageMode.value==='none'?'':f.ageRef.value.trim(),ageConfirmed:f.ageConfirmed.checked,phone:f.phone.value.trim(),phoneConfirmed:f.phoneConfirmed.checked};const d=identityDraft,m=identification,dirty=pendingIdentification(),ageOk=d.ageMode==='none'||m.age_available&&d.ageRef.length>=3&&Boolean(cleanIdentificationText(d.ageRef,80))&&(d.ageConfirmed||d.ageMode===m.age_mode&&d.ageRef===m.age_scope_ref),phoneOk=!d.phone||validInstitutionalPhone(d.phone)&&(d.phoneConfirmed||d.phone===m.institutional_phone);identityForm.querySelector('[data-cc-age-scope]').hidden=d.ageMode==='none';identityForm.querySelector('[data-cc-phone-scope]').hidden=!d.phone;identityForm.querySelector('button[type=submit]').disabled=!dirty||cleanIdentificationText(d.discipline)===null||!ageOk||!phoneOk||busy||uncertain||persistentBusy;identityForm.querySelector('[data-cc-identity-hint]').hidden=!dirty;for(const b of view.querySelectorAll('[data-cc-action="print"],[data-cc-action="print-plain"],[data-cc-action="pdf"],[data-cc-action="pdf-plain"],[data-cc-action="persist-qr"]'))b.disabled=busy||persistentBusy||uncertain||photoLoading||pendingDesign()||identityPrintBlocked()||(['print','pdf'].includes(b.dataset.ccAction)&&Boolean(photo&&!photoVerified&&!photoPersistentId));const el=view.querySelector('[data-cc-identity-preview]');if(el&&dirty){const base=snapshot.card||individualCard();el.innerHTML=clubCardFaces(cardWithIdentification(base,{discipline:d.discipline,age_mode:d.ageMode===m.age_mode?m.age_mode:'none',age:m.age,institutional_phone:phoneOk?d.phone:''}),{preview:true,logo:cardLogo(base,club)||logo,crests:cardCrests(base,club),club});}else if(el)el.innerHTML='';};identityForm.addEventListener('input',update);identityForm.addEventListener('change',update);identityForm.querySelector('[data-cc-identity-club-phone]')?.addEventListener('click',()=>{f.phone.value=identification.phone_suggestion||'';f.phoneConfirmed.checked=false;update();});identityForm.addEventListener('submit',async e=>{e.preventDefault();update();if(identityForm.querySelector('button[type=submit]').disabled||!life.live())return;const scope=identificationScope(),d={...identityDraft},prior=identification;busy=true;notice(C('loading'));try{const args={...identificationArgs(scope),p_expected:prior.revision,p_consent_version:scope.consentVersion,p_discipline:d.discipline||null,p_age_mode:d.ageMode,p_age_scope_ref:d.ageRef||null,p_age_written_scope:d.ageConfirmed,p_phone:d.phone||null,p_institutional_phone_confirmed:d.phoneConfirmed};const saved=clubCardIdentification(await call(prefix+'identification_save_20248',args),scope,{manager:true}),fresh=await readIdentification(scope);life.assert();if(!saved||!fresh||JSON.stringify(scope)!==JSON.stringify(identificationScope())||saved.revision!==prior.revision+1||JSON.stringify(saved)!==JSON.stringify(fresh)||fresh.discipline!==(d.discipline||null)||fresh.age_mode!==d.ageMode||fresh.institutional_phone!==(d.phone||null))throw Error(C('unavailable'));identification=fresh;identityDraft=initialIdentity(fresh);notice(I(13),'ok');}catch{if(life.live()){identityUnavailable=true;identification=null;identityDraft=null;notice(I(14),'warn');}}finally{if(life.live()){busy=false;render();}}});update();}
  if(studentReadOnly)return;
  for(const [selector,withdraw] of [['[data-cc-seal-request]',false],['[data-cc-seal-withdraw]',true]]){
   const f=view.querySelector(selector);if(!f)continue;const update=()=>{f.querySelector('[type=submit]').disabled=busy||persistentBusy||uncertain||!f.elements.confirm.checked||(!withdraw&&!f.elements.license.value);};f.addEventListener('change',update);f.addEventListener('submit',e=>{e.preventDefault();if(!f.elements.confirm.checked)return;void mutateSeal({withdraw,license:f.elements.license?.value,confirm:true});});update();
  }
  const ip=view.querySelector('[data-cc-individual-primary]'),is=view.querySelector('[data-cc-individual-secondary]');if(ip&&is){const update=()=>{if(!life.live()||busy||uncertain||!clubCardColor(ip.value)||!clubCardColor(is.value))return;individual={primary:ip.value.toLowerCase(),secondary:is.value.toLowerCase()};resetPrint();view.querySelector('[data-cc-individual-preview]').innerHTML=!snapshot.card||individualChanged()?clubCardFaces(individualCard(),{preview:true,logo:cardLogo(individualCard(),club)||cardLogo(template,club)||logo,crests:cardCrests(snapshot.card||template,club),club}):'';view.querySelectorAll('[data-cc-individual-preset]').forEach(b=>{const p=clubCardPalettes.find(x=>x.id===b.dataset.ccIndividualPreset);b.setAttribute('aria-pressed',String(p?.primary===individual.primary&&p?.secondary===individual.secondary));});const save=view.querySelector('[data-cc-action="save-individual"]');if(save)save.disabled=!pendingDesign();const dirty=view.querySelector('[data-cc-design-unsaved]');if(dirty)dirty.hidden=!pendingDesign();const print=view.querySelector('[data-cc-action="print"]');if(print)print.disabled=pendingDesign()||identityPrintBlocked()||photoLoading||Boolean(photo&&!photoVerified&&!photoPersistentId);const plainPrint=view.querySelector('[data-cc-action="print-plain"]');if(plainPrint)plainPrint.disabled=pendingDesign()||identityPrintBlocked()||photoLoading;const pdf=view.querySelector('[data-cc-action="pdf"]'),pdfPlain=view.querySelector('[data-cc-action="pdf-plain"]');if(pdf)pdf.disabled=pendingDesign()||identityPrintBlocked()||photoLoading||Boolean(photo&&!photoVerified&&!photoPersistentId);if(pdfPlain)pdfPlain.disabled=pendingDesign()||identityPrintBlocked()||photoLoading;for(const a of ['persist-qr']){const rotate=view.querySelector('[data-cc-action="'+a+'"]');if(rotate)rotate.disabled=pendingDesign()||identityPrintBlocked()||photoLoading;}};ip.oninput=update;is.oninput=update;view.querySelectorAll('[data-cc-individual-preset]').forEach(b=>b.onclick=()=>{const p=clubCardPalettes.find(x=>x.id===b.dataset.ccIndividualPreset);if(p){ip.value=p.primary;is.value=p.secondary;update();}});view.querySelector('[data-cc-individual-reset]').onclick=()=>{ip.value=template.primary_color;is.value=template.secondary_color;update();};}
  const chk=view.querySelector('[data-cc-confirm]');chk?.addEventListener('change',()=>view.querySelector('[data-cc-action="confirmed"]').disabled=!chk.checked||busy||uncertain);
  const printConsentBox=view.querySelector('[data-cc-print-consent]'),portraitConsentBox=view.querySelector('[data-cc-portrait-consent]');printConsentBox?.addEventListener('change',()=>{if(portraitConsentBox){portraitConsentBox.disabled=!printConsentBox.checked;if(!printConsentBox.checked)portraitConsentBox.checked=false;}});
  const pf=view.querySelector('[data-cc-portrait-permission-form]');if(pf){
   const f=pf.elements,args=()=>{const manager=mode==='manager',ref=manager?f.documentRef.value.trim():null,date=manager?f.signedOn.value:null;
    if(!life.live()||busy||persistentBusy||uncertain||portraitPermission?.can_record!==true||f.confirmation.checked!==true||manager&&(!clubCardUuid(ref)||ref==='00000000-0000-0000-0000-000000000000'||!clubCardDate(date)))return null;
    return {p_club:club,p_socio:selected,p_expected_version:portraitPermission.consent_version,p_policy:consent?.roster_document_only?'club-card-roster-portrait-20234-v1':'club-card-persistent-manager-v2',p_document_ref:ref,p_signed_on:date,p_confirm:true,...(consent?.roster_document_only?{p_print_photo:f.printPhoto?.checked===true}:{})};
   };
   const update=e=>{if(e&&e.target!==f.confirmation)f.confirmation.checked=false;pf.querySelector('[type=submit]').disabled=!args();};
   pf.addEventListener('input',update);pf.addEventListener('change',update);
   pf.querySelector('[data-cc-portrait-document-ref]')?.addEventListener('click',()=>{if(!life.live()||busy||uncertain)return;f.documentRef.value=uuid();update({target:f.documentRef});f.documentRef.focus();});
   pf.addEventListener('submit',e=>{e.preventDefault();const values=args();if(!values)return;const exact=selected;void mutate(async()=>{const out=scopedPortraitPermission(await call(prefix+(consent?.roster_document_only?'roster_portrait_record_v1':'portrait_permission_record_v2'),values),exact);if(out?.approved!==true)throw Error(C('unavailable'));});});
  }
   const persistentConsent=view.querySelector('[data-cc-persistent-consent]'),persistentFile=view.querySelector('[data-cc-persistent-file]');persistentConsent?.addEventListener('change',()=>{if(persistentFile)persistentFile.disabled=!persistentConsent.checked||persistentBusy||busy||uncertain;});persistentFile?.addEventListener('change',e=>void persistSelected(e.target));
  view.querySelector('[data-cc-manager-photo]')?.addEventListener('change',e=>void stageManagerPhoto(e.target));
   view.querySelector('[data-cc-photo]')?.addEventListener('change',e=>void choosePhoto(e.target));
  view.querySelector('[data-cc-plain-photo]')?.addEventListener('change',e=>{plainPhoto=e.target.checked;});
  const photoConfirm=view.querySelector('[data-cc-photo-confirm]');photoConfirm?.addEventListener('change',()=>{photoVerified=photoConfirm.checked===true&&canUsePortrait()&&Boolean(photo);render();view.querySelector('[data-cc-photo-confirm]')?.focus();});
  const policy=view.querySelector('[data-cc-policy]');policy?.addEventListener('change',()=>view.querySelectorAll('[data-cc-action="allow"],[data-cc-action="deny"]').forEach(x=>x.disabled=!policy.checked||busy||uncertain));
  const enroll=view.querySelector('[data-cc-enrollment]');enroll?.addEventListener('submit',e=>{e.preventDefault();const choice=enroll.elements.enrollment.value;if(!life.live()||busy||(choice&&!consent?.enrollments.some(x=>x.id===choice))||!template||mode!=='manager'||blockUntilDesignSaved())return;pendingEnrollment=choice||null;pendingQr=enroll.elements.automaticQr?.checked===true;if(snapshot?.revision===0)confirmIssue();else renderConfirm('issue');});
  const rf=view.querySelector('[data-cc-roster-documentary]');if(rf){
   const f=rf.elements,valid=()=>life.live()&&!busy&&!uncertain&&mode==='manager'&&consent?.roster_document_available===true&&clubCardUuid(f.documentRef.value)&&clubCardDate(f.signedOn.value)&&f.private.checked===true;
   const update=e=>{if(f.photo&&f.printPhoto){if(e?.target===f.signedOn){f.photo.checked=false;f.printPhoto.checked=false;f.private.checked=false;f.print.checked=false;}f.printPhoto.disabled=!f.print.checked||!f.photo.checked;if(f.printPhoto.disabled)f.printPhoto.checked=false;}rf.querySelector('[type=submit]').disabled=!valid();};
   rf.addEventListener('input',update);rf.addEventListener('change',update);
   rf.addEventListener('submit',e=>{e.preventDefault();if(!valid())return;const exact=selected,args={p_club:club,p_socio:exact,p_document_ref:f.documentRef.value,p_signed_on:f.signedOn.value,p_policy:consent.roster_document_policy,p_private:true,p_print:f.print.checked===true,p_guardian_document:consent.roster_document_minor===true,p_confirm:true};const photoRequested=f.photo?.checked===true&&consent.roster_portrait_enabled&&persistentPortraitEnabled(),printPhoto=photoRequested&&args.p_print&&f.printPhoto?.checked===true;let photoUnconfirmed=false;void mutate(async()=>{const out=clubCardConsent(await call(prefix+'roster_document_record_v1',args),club,exact);if(!out||out.version!==1||out.authorization_source!=='club_document_roster'||out.state!=='approved'||out.print_copy!==args.p_print||out.portrait_local_allowed!==false)throw Error(C('unavailable'));if(photoRequested){try{life.assert();const photo=await call(prefix+'roster_portrait_record_v1',{p_club:club,p_socio:exact,p_expected_version:out.version,p_policy:'club-card-roster-portrait-20234-v1',p_document_ref:args.p_document_ref,p_signed_on:args.p_signed_on,p_print_photo:printPhoto,p_confirm:true});if(!clubCardScoped(photo,club,exact)||photo.consent_version!==out.version||photo.approved!==true)throw Error(C('unavailable'));}catch{photoUnconfirmed=true;}}}).then(()=>{if(life.live()&&selected===exact&&consent?.state==='approved'){if(photoUnconfirmed&&portraitPermission?.approved!==true)notice(R(16),'warn');else notice(R(portraitPermission?.approved===true?18:15),'ok');}});});
  }
  const df=view.querySelector('[data-cc-documentary]');if(df){
   const f=df.elements,docArgs=()=>{
    const ref=f.documentRef.value.trim(),date=f.signedOn.value,print=f.print.checked===true,portrait=f.portrait?.checked===true;
    if(!life.live()||busy||uncertain||mode!=='manager'||!(consent?.can_record_document||consent?.roster_document_transfer_available)||!clubCardUuid(ref)||ref==='00000000-0000-0000-0000-000000000000'||!clubCardDate(date)||f.private.checked!==true||f.confirmation.checked!==true||portrait&&(!print||!portraitEnabled()))return null;
    return {p_club:club,p_socio:selected,p_document_ref:ref,p_signed_on:date,p_policy:consent.documentary_policy,p_private:true,p_print:print,p_portrait:portrait,p_confirm:true};
   };
   const update=(e)=>{if(e&&e.target!==f.confirmation)f.confirmation.checked=false;if(f.portrait){f.portrait.disabled=!f.print.checked;if(!f.print.checked)f.portrait.checked=false;}df.querySelector('[type=submit]').disabled=!docArgs();};
   df.addEventListener('input',update);df.addEventListener('change',update);df.querySelector('[data-cc-document-ref]')?.addEventListener('click',()=>{if(!life.live()||busy||uncertain||mode!=='manager'||!consent?.can_record_document)return;f.documentRef.value=uuid();update({target:f.documentRef});f.documentRef.focus();f.documentRef.select();});
   df.addEventListener('submit',e=>{e.preventDefault();const args=docArgs();if(!args)return;const exact=selected;void mutate(async()=>{const transfer=consent?.roster_document_transfer_available===true;const callArgs=transfer?{p_club:args.p_club,p_socio:args.p_socio,p_expected_version:1,p_document_ref:args.p_document_ref,p_signed_on:args.p_signed_on,p_policy:args.p_policy,p_private:args.p_private,p_print:args.p_print,p_confirm:args.p_confirm}:args;const out=clubCardConsent(await call(prefix+(transfer?'roster_document_transfer_v1':'documentary_record_v1'),callArgs),club,exact);if(!out||out.version!==(transfer?2:1)||out.authorization_source!=='club_document'||out.state!=='approved'||out.print_copy!==args.p_print||out.portrait_local_allowed!==args.p_portrait)throw Error(C('unavailable'));});});
  }
  const saveCrests=async urls=>{const out=clubCardTemplate(await call(prefix+'crests_save_v1',{p_club:club,p_expected_revision:template.crest_revision,p_urls:urls}),{club});if(!out||out.crest_revision!==template.crest_revision+1||JSON.stringify(out.crest_urls)!==JSON.stringify(urls))throw Error(C('unavailable'));};
  const crestProfile=view.querySelector('[data-cc-crest-add-profile]');if(crestProfile)crestProfile.onclick=()=>{const src=cardLogo(template,club)||logo;if(life.live()&&!busy&&!uncertain&&src.includes('/storage/v1/object/public/club-public-media/'+club+'/public-club-logo/')&&template.crest_urls.length<3&&!template.crest_urls.includes(src)&&window.confirm(C('crestConfirm')))void mutate(()=>saveCrests([...template.crest_urls,src]));};
  const crestReset=view.querySelector('[data-cc-crest-reset]');if(crestReset)crestReset.onclick=()=>{if(life.live()&&!busy&&!uncertain&&window.confirm(C('crestConfirm')))void mutate(()=>saveCrests([]));};
  view.querySelectorAll('[data-cc-crest-remove]').forEach(b=>b.onclick=()=>{if(life.live()&&!busy&&!uncertain&&window.confirm(C('crestConfirm')))void mutate(()=>saveCrests(template.crest_urls.filter((_,i)=>i!==Number(b.dataset.ccCrestRemove))));});
  view.querySelectorAll('[data-cc-crest-delete]').forEach(b=>b.onclick=()=>{const src=crestOrphans?.[Number(b.dataset.ccCrestDelete)];if(!life.live()||busy||uncertain||!src||!dedicatedCrestPath(src,club)||template.crest_urls.includes(src)||!window.confirm(C('crestDeleteConfirm')))return;void mutate(async()=>{await deleteCrest(src,club,()=>life.assert());const result=await call(prefix+'crest_exists_v1',{p_club:club,p_url:src});if(result?.club_id!==club||result.url!==src||result.exists!==false)throw Error(C('unavailable'));});});
  const crestInput=view.querySelector('[data-cc-crest-upload]');if(crestInput)crestInput.onchange=()=>{const files=Array.from(crestInput.files||[]);crestInput.value='';if(!life.live()||busy||uncertain||!files.length||files.length+template.crest_urls.length>3||files.some(f=>!['image/png','image/jpeg','image/webp'].includes(f.type)||!f.size||f.size>5*1024*1024)){notice(C('crestError'),'warn');return;}if(!window.confirm(C('crestConfirm')))return;void mutate(async()=>{const urls=[...template.crest_urls];for(const f of files){life.assert();const url=await uploadCrest(f,club,()=>life.assert());life.assert();if(!cardCrests({crest_urls:[url]},club).length)throw Error(C('unavailable'));urls.push(url);}await saveCrests(urls);});};
  const tf=view.querySelector('[data-cc-template]');if(tf){
   const draft=()=>({revision:template.revision,style:tf.elements.style.value,primary_color:tf.elements.primary.value,secondary_color:tf.elements.secondary.value,rules:tf.elements.rules.value.trim()});
   const updateDraft=(resetConfirm=false)=>{if(!life.live())return;if(resetConfirm)tf.elements.confirm.checked=false;const d=clubCardTemplate(draft(),{withScope:false});tf.querySelector('[type=submit]').disabled=!tf.elements.confirm.checked||!d||busy||uncertain;const matching=clubCardPalettes.find(p=>d&&p.primary===d.primary_color&&p.secondary===d.secondary_color);tf.querySelector('[data-cc-palette-selection]').textContent=C(matching?.label||'customPalette');tf.querySelectorAll('[data-cc-preset]').forEach(b=>b.setAttribute('aria-pressed',String(Boolean(matching&&matching.id===b.dataset.ccPreset))));if(d)tf.querySelector('[data-cc-template-preview]').innerHTML=clubCardFaces(sample(d,clubName),{logo:cardLogo(template,club)||logo,crests:cardCrests(template,club),preview:true,club});};
   tf.addEventListener('input',e=>updateDraft(e.target!==tf.elements.confirm));
   tf.querySelectorAll('[data-cc-preset]').forEach(b=>b.addEventListener('click',()=>{if(!life.live()||busy||uncertain)return;const p=clubCardPalettes.find(x=>x.id===b.dataset.ccPreset);if(!p)return;tf.elements.primary.value=p.primary;tf.elements.secondary.value=p.secondary;updateDraft(true);const group=tf.querySelector('[data-cc-combined-palettes]');if(group?.open){group.open=false;group.querySelector('summary')?.focus();}}));
   tf.addEventListener('submit',e=>{e.preventDefault();const d=clubCardTemplate(draft(),{withScope:false});if(!life.live()||busy||!d||!tf.elements.confirm.checked)return;void mutate(async()=>{const out=clubCardTemplate(await call(prefix+'template_save_v1',{p_club:club,p_expected_revision:template.revision,p_style:d.style,p_primary_color:d.primary_color,p_secondary_color:d.secondary_color,p_rules:d.rules}),{club});if(!out||out.revision!==template.revision+1)throw Error(C('unavailable'));});});
  }
  const vf=view.querySelector('[data-cc-verify]');if(vf)stopCredentialReader=bindCredentialQrReader(vf,{method:'club_card',input:vf.elements.token,submit:vf.querySelector('[type=submit]'),isCurrent:()=>life.live()&&tab==='verify',canStart:()=>!busy});vf?.addEventListener('submit',async e=>{e.preventDefault();const code=vf.elements.token.value.trim().toLowerCase();vf.elements.token.value='';if(!clubCardToken(code)||busy||!life.live()){notice(C('invalid'),'warn');return;}busy=true;vf.querySelector('button').disabled=true;notice(C('loading'));try{const out=await call(prefix+'verify_v1',{p_club:club,p_token:code});const verified=out?.valid===true&&out.club_id===club&&out.state==='active'&&clubCardDate(out.expires_on);notice(verified?C('valid')+' · '+out.expires_on:C('invalid'),verified?'ok':'warn');}catch{notice(C('invalid'),'warn');}finally{busy=false;if(life.live()){vf.querySelector('button').disabled=false;vf.dispatchEvent(new Event('kx-credential-ready'));}}});
 }
 void refresh();return {dispose:life.dispose,allowDiscardDesign};
}
export function openClubCards(mode='manager',socio=null,{holderPrivacy=false}={}){
 if(!role(mode)||!authMatches()||mode==='portal'&&state.selectedSocioId!==socio)return;
 if(holderPrivacy&&(mode!=='portal'||state.session.rol!=='alumno'))return;
 const d=openDetail({title:C(holderPrivacy?'holderPrivacy':'title'),subtitle:C('private'),width:'870px',className:'kx-club-card-modal',body:'<div data-cc-mount></div>',closeMode:'back'});
 let closing=false;const controller=mountClubCards(d.wrap.querySelector('[data-cc-mount]'),{mode,socio,holderPrivacy,onDispose:()=>{if(!closing&&d.wrap.isConnected){closing=true;d.close();}}});
 d.wrap.addEventListener('click',e=>{if((e.target===d.wrap||e.target.closest?.('#modal-back,#modal-close'))&&controller&&!controller.allowDiscardDesign()){e.preventDefault();e.stopImmediatePropagation();}},true);
 d.wrap.addEventListener('kx:modal-before-close',()=>{closing=true;controller?.dispose();},{once:true});
 return controller;
}
export function mountClubCardOwner(root,{rpc=defaultRpc,auth=authMatches}={}){
 if(!root?.isConnected||!role('owner')||!auth())return null;
 ensureStyles();const {msg,view}=mountHeader(root,'owner',C('queue'),C('reviewWarning'));
 const life=createLife(root,{mode:'owner',auth});const call=callRpc(life,rpc);let rows=[],offset=0,total=0,busy=false,selected=null;
 const notice=(x,tone)=>{if(life.live())msg.innerHTML=x?status(x,tone):'';};
 async function load(){if(!life.live())return;busy=true;view.innerHTML='';notice(C('loading'));selected=null;
 try{const d=await call(prefix+'guardian_queue_v1',{p_limit:30,p_offset:offset});if(!d||!Array.isArray(d.items)||d.items.length>30||!Number.isSafeInteger(d.total)||d.total<0)throw Error(C('unavailable'));
  rows=d.items.map(r=>{const basic=clubGuardianRow(r);if(!basic||!clubCardUuid(r.club_id)||!clubCardUuid(r.socio_id))throw Error(C('unavailable'));return {...basic,club_id:r.club_id,socio_id:r.socio_id};});total=d.total;notice();
 }catch{rows=[];notice(C('notAuthorized'),'warn');}finally{busy=false;if(life.live())draw();}}
 function draw(){if(!life.live())return;view.innerHTML=`<section class="kxcc-panel">${rows.map(r=>`<div class="kxcc-row"><div><strong>${esc(stateLabel(r.state))} · #${r.revision}</strong><small>${esc(C('club'))}: ${esc(r.club_id)}<br>${esc(C('student'))}: ${esc(r.socio_id)}<br>${esc(r.request_id)}</small></div><div class="kxcc-actions">${r.state==='pending'?button('approve','review',true,`data-request="${r.request_id}" data-decision="approve"`)+button('reject','review',false,`data-request="${r.request_id}" data-decision="reject"`):['approved','verified'].includes(r.state)?button('revoke','review',false,`data-request="${r.request_id}" data-decision="revoke"`):''}</div></div>`).join('')||`<p>${esc(C('noRows'))}</p>`}<div class="kxcc-actions">${button('prev','prev',false,offset<=0?'disabled':'')}${button('next','next',false,offset+30>=total?'disabled':'')}${button('refresh','refresh')}</div></section>${selected?`<section class="kxcc-panel"><form class="kxcc-form" data-cc-review><h3>${esc(C(selected.decision))}</h3><p class="kxcc-warning">${esc(C(selected.decision==='approve'?'reviewWarning':selected.decision==='revoke'?'revocationWarning':'confirm'))}</p>${selected.decision==='approve'?`<label>${esc(C('evidence'))}<input name="evidence" required maxlength="36" autocomplete="off"></label>`: ''}${selected.decision==='approve'?`<label>${esc(C('expiry'))}<input name="expires" type="date" required></label>`:''}<label class="kxcc-check"><input name="confirm" type="checkbox"><span>${esc(C('confirm'))}</span></label><div class="kxcc-actions">${button('cancel','cancel')}<button class="btn btn-primary" type="submit" disabled>${esc(C('confirm'))}</button></div></form></section>`:''}`;
  view.querySelectorAll('[data-cc-action]').forEach(b=>b.onclick=()=>{if(!life.live()||busy||b.disabled)return;const a=b.dataset.ccAction;if(a==='prev')offset=Math.max(0,offset-30);if(a==='next')offset+=30;if(['prev','next','refresh'].includes(a)){void load();return;}if(a==='cancel'){selected=null;draw();return;}if(a==='review'){const row=rows.find(r=>r.request_id===b.dataset.request);if(row&&['approve','reject','revoke'].includes(b.dataset.decision)){selected={...row,decision:b.dataset.decision};draw();}}});
  const form=view.querySelector('[data-cc-review]');form?.addEventListener('input',()=>{form.querySelector('[type=submit]').disabled=!form.elements.confirm.checked||selected.decision==='approve'&&(!clubCardUuid(form.elements.evidence?.value.trim())||!clubCardDate(form.elements.expires?.value));});
  form?.addEventListener('submit',async e=>{e.preventDefault();if(!life.live()||busy||!selected||!form.elements.confirm.checked||selected.decision==='approve'&&!clubCardUuid(form.elements.evidence?.value.trim()))return;
   const chosen=selected,expires=chosen.decision==='approve'?form.elements.expires.value:null;if(expires&&!clubCardDate(expires))return;
   busy=true;view.querySelectorAll('button,input').forEach(x=>x.disabled=true);notice(C('loading'));
   try{const d=clubGuardianRow(await call(prefix+'guardian_review_v1',{p_request_id:chosen.request_id,p_expected_revision:chosen.revision,p_decision:chosen.decision,p_evidence_ref:chosen.decision==='approve'?form.elements.evidence.value.trim():null,p_expires_on:expires,p_confirm:true}));if(!d||d.request_id!==chosen.request_id||d.revision<=chosen.revision||!(chosen.decision==='approve'?['verified','approved']:chosen.decision==='reject'?['rejected','denied']:['revoked']).includes(d.state))throw Error(C('unavailable'));await load();if(life.live())notice(C('saved'),'ok');}
   catch{if(life.live()){rows=[];selected=null;busy=false;notice(C('unknownWrite'),'warn');draw();}}
  });
 }
 void load();return {dispose:life.dispose};
}
export function mountClubCardWithdrawals(root,{rpc=defaultRpc,auth=authMatches,onDispose=()=>{}}={}){
 if(!root?.isConnected||!role('withdrawal')||!auth())return null;
 ensureStyles();const {msg,view}=mountHeader(root,'withdrawal',C('consent'),C('intro'));
 const life=createLife(root,{mode:'withdrawal',auth,onDispose});const call=callRpc(life,rpc);
 let rows=[],total=0,offset=0,selected=null,busy=false,pendingRows=[],pendingTotal=0,pendingOffset=0,pendingError=false,selectedPending=null;
 const showPending=()=>releaseReady('privateClubCardOnboardingWithdrawals');
 const notice=(x,tone)=>{if(life.live())msg.innerHTML=x?status(x,tone):'';};
 async function load(){if(!life.live()||busy)return;busy=true;selected=null;selectedPending=null;rows=[];pendingRows=[];pendingError=false;view.innerHTML='';notice(C('loading'));
  try{const d=await call(prefix+'my_withdrawals_v1',{p_limit:30,p_offset:offset});if(!d||!Array.isArray(d.items)||d.items.length>30||!Number.isSafeInteger(d.total)||d.total<0)throw Error(C('unavailable'));
   rows=d.items.map(r=>{if(!clubCardUuid(r.club_id)||!clubCardUuid(r.socio_id)||!clubCardRevision(r.version)||!['approved','revoked'].includes(r.state)||r.expires_on!=null&&!clubCardDate(r.expires_on))throw Error(C('unavailable'));return {club_id:r.club_id,socio_id:r.socio_id,version:r.version,state:r.state,expires_on:r.expires_on};});total=d.total;notice();
  }catch{notice(C('unavailable'),'warn');}
  if(life.live()&&showPending())try{
   const d=await call(prefix+'onboarding_pending_v1',{p_limit:30,p_offset:pendingOffset});
   if(!d||!Array.isArray(d.items)||d.items.length>30||!Number.isSafeInteger(d.total)||d.total<0)throw Error(C('unavailable'));
   pendingRows=d.items.map(r=>{if(!clubCardUuid(r.invitation_id)||!clubCardUuid(r.club_id)||!clubCardUuid(r.socio_id)||!clubCardUuid(r.guardian_request_id)||!clubCardDate(r.intent_expires_on))throw Error(C('unavailable'));return {invitation_id:r.invitation_id,club_id:r.club_id,socio_id:r.socio_id,expires:r.intent_expires_on};});pendingTotal=d.total;
  }catch{pendingError=true;}
  busy=false;if(life.live())draw();
 }
 const pendingBtn=(text,action,attrs='')=>`<button type="button" class="btn btn-ghost" data-cc-action="${action}" ${attrs}>${esc(text)}</button>`;
 function pendingHtml(){if(!showPending())return '';return `<section class="kxcc-panel"><h3>${esc(CO('pendingTitle'))}</h3>${pendingError?status(CO('pendingError'),'warn'):pendingRows.map((r,i)=>`<div class="kxcc-row"><div><strong>${esc(C('pending'))}</strong><small>${esc(C('club'))}: ${esc(r.club_id)}<br>${esc(C('student'))}: ${esc(r.socio_id)}<br>${esc(C('expiry'))}: ${esc(r.expires)}</small></div>${pendingBtn(CO('pendingWithdraw'),'pending-select',`data-index="${i}"`)}</div>`).join('')||`<p>${esc(C('noRows'))}</p>`}<div class="kxcc-actions">${button('prev','pending-prev',false,pendingOffset<=0?'disabled':'')}${button('next','pending-next',false,pendingOffset+30>=pendingTotal?'disabled':'')}</div></section>${selectedPending?`<section class="kxcc-panel"><p class="kxcc-warning">${esc(CO('pendingHelp'))}</p><label class="kxcc-check"><input type="checkbox" data-cc-consent-confirm><span>${esc(C('confirm'))}</span></label><div class="kxcc-actions">${button('cancel','cancel')}${pendingBtn(CO('pendingWithdraw'),'pending-confirmed','disabled')}</div></section>`:''}`;}
 function draw(){if(!life.live())return;view.innerHTML=`<section class="kxcc-panel">${rows.map((r,i)=>`<div class="kxcc-row"><div><strong>${esc(stateLabel(r.state))} · #${r.version}</strong><small>${esc(C('club'))}: ${esc(r.club_id)}<br>${esc(C('student'))}: ${esc(r.socio_id)}<br>${esc(C('expiry'))}: ${esc(r.expires_on||'—')}</small></div>${r.state==='approved'?button('withdraw','select',false,`data-index="${i}"`):''}</div>`).join('')||`<p>${esc(C('noRows'))}</p>`}<div class="kxcc-actions">${button('prev','prev',false,offset<=0?'disabled':'')}${button('next','next',false,offset+30>=total?'disabled':'')}${button('refresh','refresh')}</div></section>${selected?`<section class="kxcc-panel"><p class="kxcc-warning">${esc(C('revocationWarning'))}</p><label class="kxcc-check"><input type="checkbox" data-cc-consent-confirm><span>${esc(C('confirm'))}</span></label><div class="kxcc-actions">${button('cancel','cancel')}${button('withdraw','confirmed',true,'disabled')}</div></section>`:''}`+pendingHtml();
  view.querySelectorAll('[data-cc-action]').forEach(b=>b.onclick=async()=>{if(!life.live()||busy||b.disabled)return;const a=b.dataset.ccAction;if(a==='prev')offset=Math.max(0,offset-30);if(a==='next')offset+=30;if(a==='pending-prev')pendingOffset=Math.max(0,pendingOffset-30);if(a==='pending-next')pendingOffset+=30;if(['prev','next','refresh','pending-prev','pending-next'].includes(a)){await load();return;}if(a==='select'){selected=rows[Number(b.dataset.index)]||null;selectedPending=null;draw();return;}if(a==='pending-select'&&showPending()){selectedPending=pendingRows[Number(b.dataset.index)]||null;selected=null;draw();return;}if(a==='cancel'){selected=null;selectedPending=null;draw();return;}
   if(a==='pending-confirmed'&&showPending()&&selectedPending&&view.querySelector('[data-cc-consent-confirm]')?.checked){const r=selectedPending;busy=true;view.querySelectorAll('button,input').forEach(x=>x.disabled=true);notice(C('loading'));try{const d=await call(prefix+'onboarding_withdraw_v1',{p_invitation_id:r.invitation_id});if(d?.invitation_id!==r.invitation_id||d.state!=='withdrawn')throw Error(C('unavailable'));busy=false;await load();if(life.live())notice(C('saved'),'ok');}catch{if(life.live()){selectedPending=null;pendingRows=[];busy=false;pendingError=true;notice(C('unknownWrite'),'warn');draw();}}return;}
   if(a==='confirmed'&&selected?.state==='approved'&&view.querySelector('[data-cc-consent-confirm]')?.checked){const r=selected;busy=true;view.querySelectorAll('button,input').forEach(x=>x.disabled=true);notice(C('loading'));
    try{const d=activeScopeRow(await call(prefix+'consent_withdraw_v1',{p_club:r.club_id,p_socio:r.socio_id,p_expected_version:r.version}),r.club_id,r.socio_id);if(d.state!=='revoked'||d.version!==r.version)throw Error(C('unavailable'));busy=false;await load();if(life.live())notice(C('saved'),'ok');}
    catch{if(life.live()){selected=null;rows=[];busy=false;notice(C('unknownWrite'),'warn');draw();}}
   }
  });
  const chk=view.querySelector('[data-cc-consent-confirm]');chk?.addEventListener('change',()=>{const confirm=view.querySelector('[data-cc-action="confirmed"],[data-cc-action="pending-confirmed"]');if(confirm)confirm.disabled=!chk.checked||busy;});
 }
 void load();return {dispose:life.dispose};
}
export function openClubCardWithdrawals(){
 if(!role('withdrawal')||!authMatches())return;
 const d=openDetail({title:C('consent'),subtitle:C('private'),width:'760px',className:'kx-club-card-modal',body:'<div data-cc-withdrawals></div>',closeMode:'back'});
 let closing=false;const root=d.wrap.querySelector('[data-cc-withdrawals]');const controller=mountClubCardWithdrawals(root,{onDispose:()=>{if(!closing&&d.wrap.isConnected){closing=true;d.close();}}});
 d.wrap.addEventListener('kx:modal-before-close',()=>{closing=true;controller?.dispose();},{once:true});
 return controller;
}
