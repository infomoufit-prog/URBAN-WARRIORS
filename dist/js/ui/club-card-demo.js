import {state} from '../core/state.js';
import {client} from '../core/backend.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {readWorkspaceLocation} from '../core/workspace-location.js';
import {clubCardDemoAvailable,clubCardDemoToken,clubCardDemoFixture,demoInitial,demoState,demoQrRecognized,demoFixtureMatches} from '../core/club-card-demo-model.js';
import {clubCardStyles,clubCardPalettes} from '../core/club-card-model.js';
import {makeClubPortrait} from '../core/club-card-portrait.js';
import {clubCardFaces} from './club-card.js';
import {downloadClubCardPdf} from '../core/club-card-pdf.js';
import {clubCardDemoCopy as D} from '../i18n/club-card-demo-copy.js';
import {clubCardCopy as C} from '../i18n/club-card-copy.js';
import {esc} from '../core/utils.js';
import {openDetail} from './components.js';

const key='kombax:club-card-demo:20241';
const auth=()=>Boolean(client.session?.access_token&&client.session?.user?.id===state.session?.id);
const context=()=>accountContextKey(state.session,client.session?.user?.id);
const css='/css/kombax-club-card.css';
function stored(scope){try{const d=JSON.parse(sessionStorage.getItem(key));if(d?.scope===scope)return demoState(d.value);sessionStorage.removeItem(key);}catch{}return demoInitial();}
function save(scope,value){try{sessionStorage.setItem(key,JSON.stringify({scope,value:demoState(value)}));return true;}catch{return false;}}
function clear(){try{sessionStorage.removeItem(key);}catch{}}
// Account/role transitions must also clear the fixture selection when the demo
// is closed; normal route navigation and same-context reload do not erase it.
if(typeof window!=='undefined')window.addEventListener(accountContextChanged,()=>{
 try{const row=JSON.parse(sessionStorage.getItem(key));if(row&&row.scope!==context())clear();}catch{clear();}
});
function button(label,action,disabled=false){return '<button type="button" class="btn btn-ghost" data-demo-action="'+action+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';}
export function mountClubCardDemo(root,{onDispose=()=>{}}={}){
 if(!root?.isConnected||!clubCardDemoAvailable(state.session)||!auth())return null;
 const scope=context(),workspace=readWorkspaceLocation();let data=stored(scope),photo='',dead=false,busy=false,popup=null,generation=0,keyboardAction='';
 const live=()=>!dead&&root.isConnected&&auth()&&clubCardDemoAvailable(state.session)&&context()===scope&&readWorkspaceLocation()===workspace;
 function dispose(erase=false){if(dead)return;dead=true;generation++;clearInterval(timer);window.removeEventListener(accountContextChanged,changed);window.removeEventListener('hashchange',navigate);window.removeEventListener('popstate',navigate);window.removeEventListener('pagehide',leave);root.removeEventListener('kx:modal-before-close',leave);if(erase)clear();photo='';root.replaceChildren();popup?.close();onDispose();}
 // Route changes inside the same authenticated club are not an account switch.
 const changed=()=>dispose(true),navigate=()=>dispose(context()!==scope||!auth()),leave=()=>dispose(false);
 const timer=setInterval(()=>{if(!live())dispose(context()!==scope||!auth());},200);
 window.addEventListener(accountContextChanged,changed);window.addEventListener('hashchange',navigate);window.addEventListener('popstate',navigate);window.addEventListener('pagehide',leave);root.addEventListener('kx:modal-before-close',leave,{once:true});
 if(!document.getElementById('kx-club-card-style')){const link=document.createElement('link');link.id='kx-club-card-style';link.rel='stylesheet';link.href=css;document.head.append(link);}
 const snapshot=()=>({state:'demo',revision:0,name:D(13),club_name:D(14),discipline:'',group:'',grade:'',expires_on:'—',portrait_local_allowed:true,print_copy:false,template:{revision:0,style:data.style,primary_color:data.primary,secondary_color:data.secondary,rules:D(1)}});
 const faces=()=>clubCardFaces(snapshot(),{demo:true,token:data.issued?clubCardDemoToken:null,photo});
 const notice=(message)=>{const n=root.querySelector('[data-demo-status]');if(n)n.textContent=message;};
 function persist(){return save(scope,data);}
 function draw(message=''){
  if(!live())return;
  root.innerHTML=`<div class="kxcc-root"><header class="kxcc-hero"><span class="kxcc-kicker">${esc(D(1))}</span><strong>${esc(D(0))}</strong><p>${esc(D(2))}</p></header><section class="kxcc-panel"><div class="kxcc-form"><div class="kxcc-actions">${button(D(21),'fixture',busy)}${button(D(6),'issue',busy)}</div><p data-demo-status role="status" aria-live="polite">${esc(message||(data.issued?D(7):''))}</p><div data-demo-face>${faces()}</div><div class="kxcc-actions">${button(D(16),'pdf',!data.issued||busy||data.fixture&&!photo)}${button(C('print'),'print',!data.issued||busy||data.fixture&&!photo)}${button(D(11),'reset',busy)}</div><small>${esc(D(15))}</small><label>${esc(C('style'))}<select data-demo-style>${clubCardStyles.map(x=>'<option value="'+x+'" '+(x===data.style?'selected':'')+'>'+esc(C(x))+'</option>').join('')}</select></label><div class="kxcc-palette-options">${clubCardPalettes.map(p=>'<button type="button" class="kxcc-palette-option" data-demo-palette="'+p.id+'" aria-pressed="'+(data.primary===p.primary&&data.secondary===p.secondary)+'"><span class="kxcc-palette-chip" aria-hidden="true" style="--cc-swatch-a:'+p.primary+';--cc-swatch-b:'+p.secondary+'"></span><strong>'+esc(C(p.label))+'</strong></button>').join('')}</div><div class="kxcc-pair"><label>${esc(C('primary'))}<input type="color" data-demo-primary value="${data.primary}"></label><label>${esc(C('secondary'))}<input type="color" data-demo-secondary value="${data.secondary}"></label></div><p>${esc(D(5))}</p><a class="btn btn-ghost" href="${clubCardDemoFixture}" download="DEMO.png">${esc(D(3))}</a><label>${esc(D(4))}<input type="file" accept="image/png" data-demo-file ${busy?'disabled':''}></label>${button(C('removePortrait'),'remove',!data.fixture||busy)}${data.issued?`<form data-demo-verify><label>${esc(D(8))}<input name="token" autocomplete="off" maxlength="64" required></label><button type="submit" class="btn btn-ghost">${esc(D(8))}</button><p role="status" data-demo-result></p></form>`:''}</div></section></div>`;
  root.querySelector('[data-demo-style]').onchange=e=>{if(live()&&!busy){data=demoState({...data,style:e.target.value});persist();draw();}};
  for(const name of ['primary','secondary'])root.querySelector('[data-demo-'+name+']').onchange=e=>{if(live()&&!busy){data=demoState({...data,[name]:e.target.value});persist();draw();}};
  root.querySelectorAll('[data-demo-palette]').forEach(b=>b.onclick=()=>{if(!live()||busy)return;const p=clubCardPalettes.find(x=>x.id===b.dataset.demoPalette);if(p){data={...data,primary:p.primary,secondary:p.secondary};persist();draw();}});
  root.querySelector('[data-demo-file]').onchange=e=>void upload(e.target.files?.[0]);
  root.querySelectorAll('[data-demo-action]').forEach(b=>b.onclick=e=>{if(!live()||busy||b.disabled)return;keyboardAction=e.detail===0&&['fixture','issue'].includes(b.dataset.demoAction)?b.dataset.demoAction:'';switch(b.dataset.demoAction){
   case 'fixture':void restore(true);break;
   case 'remove':photo='';data.fixture=false;persist();draw();break;
   case 'issue':data.issued=true;draw(persist()?D(7):C('unavailable'));break;
   case 'reset':clear();data=demoInitial();photo='';popup?.close();draw();break;
   case 'print':void print();break;
   case 'pdf':void download();break;
  }});
  if(keyboardAction&&!busy){const target=root.querySelector('[data-demo-action="'+keyboardAction+'"]');keyboardAction='';if(!document.activeElement||document.activeElement===document.body)target?.focus({preventScroll:true});}
  const form=root.querySelector('[data-demo-verify]');form?.addEventListener('submit',e=>{e.preventDefault();if(!live())return;form.querySelector('[data-demo-result]').textContent=demoQrRecognized(form.elements.token.value,data.issued)?D(9):D(10);form.elements.token.value='';});
 }
 async function upload(file){if(!live()||busy||!file)return;busy=true;const id=++generation;draw(C('loading'));try{if(!await demoFixtureMatches(file)||!live()||id!==generation)throw Error();const image=await makeClubPortrait(file,()=>live()&&id===generation);if(!live()||id!==generation)return;photo=image;data.fixture=true;persist();}catch{if(live()&&id===generation){busy=false;draw(D(12));return;}}finally{if(live()&&id===generation&&busy){busy=false;draw();}}}
 async function restore(select=false){
  if(!live()||busy||(!data.fixture&&!select))return;busy=true;const id=++generation;draw(C('loading'));
  try{
   // Only the fixed, hash-pinned synthetic fixture may be restored from cache.
   const r=await fetch(clubCardDemoFixture,{credentials:'omit',cache:'force-cache',redirect:'error'});
   if(!r.ok||!live()||id!==generation)throw Error();
   const file=new File([await r.blob()],'DEMO.png',{type:'image/png'});
   if(!await demoFixtureMatches(file)||!live()||id!==generation)throw Error();
   const image=await makeClubPortrait(file,()=>live()&&id===generation);
   if(live()&&id===generation){photo=image;if(select){data.fixture=true;if(!persist()){busy=false;draw(C('unavailable'));return;}}}
  }catch{if(live()&&id===generation){busy=false;draw(D(12));return;}}
  finally{if(live()&&id===generation&&busy){busy=false;draw();}}
 }
 async function download(){
  if(!live()||!data.issued||busy||data.fixture&&!photo)return;
  busy=true;draw(C('loading'));const id=++generation;
  try{await downloadClubCardPdf(snapshot(),{demo:true,token:clubCardDemoToken,photo},()=>{if(!live()||id!==generation||!data.issued)throw Error();});if(live())notice(D(17));}
  catch{if(live())notice(C('printError'));}
  finally{if(live()&&id===generation){const msg=root.querySelector('[data-demo-status]')?.textContent;busy=false;draw(msg);}}
 }
 async function print(){
  if(!live()||!data.issued||data.fixture&&!photo)return;try{popup?.close();popup=window.open('','_blank');if(!popup)throw Error();const response=await fetch(css,{credentials:'omit',cache:'no-store',redirect:'error'});if(!response.ok||!live()||popup.closed||!data.issued)throw Error();const sheet=await response.text();if(!live()||sheet.length>100000||popup.closed)throw Error();const doc=popup.document;doc.open();doc.write(`<!doctype html><html lang="${esc(document.documentElement.lang)}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline';"><title>${esc(D(1))}</title><style>${sheet}
@page{size:A4 portrait;margin:12mm}body{margin:0;background:#fff;color:#161616;font:14px Arial,sans-serif}.kxcc-print{padding:10mm;display:grid;gap:8mm;justify-content:center}.kxcc-print .kxcc-faces{grid-template-columns:repeat(2,54mm);gap:10mm;margin:0}.kxcc-print .kxcc-face{width:54mm;height:85.6mm;aspect-ratio:auto;padding:2.5mm;border-radius:3mm;outline:1px dashed #737373;outline-offset:1mm;box-shadow:inset 0 1mm var(--cc-primary),inset 0 -1mm var(--cc-secondary)}@media screen and (max-width:560px){.kxcc-print{padding:10px;justify-items:center}.kxcc-print .kxcc-faces{grid-template-columns:54mm;gap:12mm}}@media print{.kxcc-print-retry{display:none!important}.kxcc-print{padding:0}.kxcc-face{-webkit-print-color-adjust:exact;print-color-adjust:exact;break-inside:avoid}}</style></head><body><main class="kxcc-print"><strong>${esc(D(1))}</strong>${faces()}<button type="button" class="kxcc-print-retry">${esc(C('print'))}</button></main></body></html>`);doc.close();await Promise.all([...doc.images].map(img=>img.decode?.().catch(()=>{})));if(!live()||popup.closed)throw Error();const retry=doc.querySelector('.kxcc-print-retry');retry.onclick=()=>{if(live()&&!popup.closed){popup.focus();popup.print();}};retry.click();
  }catch{popup?.close();if(live())notice(C('printError'));}
 }
 draw();void restore();return {dispose:leave};
}
export function openClubCardDemo(){if(!clubCardDemoAvailable(state.session)||!auth())return;const d=openDetail({title:D(0),subtitle:D(1),width:'760px',className:'kx-club-card-modal',body:'<div data-club-card-demo></div>',closeMode:'back'});let closing=false;const controller=mountClubCardDemo(d.wrap.querySelector('[data-club-card-demo]'),{onDispose:()=>{if(!closing&&d.wrap.isConnected){closing=true;d.close();}}});d.wrap.addEventListener('kx:modal-before-close',()=>{closing=true;controller?.dispose();},{once:true});return controller;}
