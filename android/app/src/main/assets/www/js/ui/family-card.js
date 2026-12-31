import {state} from '../core/state.js';
import {backend} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {clubCardManager,clubCardPortal} from '../core/club-card-model.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {openDetail} from './components.js';
import {esc} from '../core/utils.js';
import {familyCardCopy as C} from '../i18n/family-card-copy.js';
import {familyCardCanvas,familyCardPdf,familyToken,FAMILY_DEMO_TOKEN} from '../core/family-card-pdf.js';
const flag='familyCard20249';
const familyManagerRole=s=>clubCardManager(s)&&!['platform-admin','owner-support','kombax'].includes(s.scope);
const familyHolderRole=s=>clubCardPortal(s)&&s.rol==='familia';
export const familyManager=s=>releaseReady(flag)&&familyManagerRole(s);
export const familyHolder=s=>releaseReady(flag)&&familyHolderRole(s);
export const familyManagerHtml=s=>familyManagerRole(s)?'<section class="card"><h3>'+esc(C('families'))+'</h3><p class="muted">'+esc(C(releaseReady(flag)?'intro':'unavailable'))+'</p><button class="btn btn-primary" type="button" data-family-manager>'+esc(C(releaseReady(flag)?'manage':'demo'))+'</button></section>':'';
export const familyHolderHtml=s=>familyHolderRole(s)?'<div class="row-actions"><button class="btn btn-ghost" type="button" data-family-holder>'+esc(C('title'))+(releaseReady(flag)?'':' · '+esc(C('demo')) )+'</button></div>':'';
const node=(tag,text,className)=>{const a=document.createElement(tag);if(text)a.textContent=text;if(className)a.className=className;return a;};
const btn=(text,action,cl='btn btn-primary btn-sm')=>{const b=node('button',text,cl);b.type='button';b.addEventListener('click',action);return b;};
const currentState=c=>c?.state==='active';
const label=c=>C(!c||c.state==='pending'?'pending':currentState(c)?'active':'revoked');
function download(blob,demo=false){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=demo?'KOMBAX-DEMO-FAMILY-NOT-VALID.pdf':'KOMBAX-family.pdf';document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}}
export function familyCardPreview(card,{token=null,demo=false}={}){const c=familyCardCanvas(card,{token,demo});c.style.cssText='max-width:100%;height:auto;width:428px;display:block;margin:auto;border-radius:12px';c.setAttribute('role','img');c.setAttribute('aria-label',C('title')+' · '+String(card.club_name||'')+' · '+String(card.holder_name||''));return c;}
export async function openFamilyCard({manager=false,anchor=document.getElementById('main-view')}={}){
 const s=state.session,allowed=()=>manager?familyManager(state.session):familyHolder(state.session),scope=captureCommerceContext({anchor});if(!scope())return;
 if(!releaseReady(flag)){
  const demoAllowed=()=>!releaseReady(flag)&&(manager?familyManagerRole(state.session):familyHolderRole(state.session));if(!demoAllowed())return;
  const modal=openDetail({title:C('demo'),subtitle:C('unavailable'),body:'<div data-family-card-demo></div>',width:'720px'});
  const root=modal.wrap.querySelector('[data-family-card-demo]'),valid=()=>scope()&&demoAllowed()&&root.isConnected&&state.session===s;bindCommerceViewGuard(valid,modal);
  root.append(familyCardPreview(familyDemoCard(),{token:FAMILY_DEMO_TOKEN,demo:true}),btn(C('print'),async()=>{if(!valid())return;try{const pdf=await familyDemoPdf();if(valid())download(pdf,true);}catch{if(valid())root.replaceChildren(node('p',C('failed'),'muted'));}}));return;
 }
 if(!allowed())return;
 const modal=openDetail({title:manager?C('families'):C('title'),subtitle:C('intro'),body:'<div data-family-card-content></div>',width:'720px'});
 const root=modal.wrap.querySelector('[data-family-card-content]'),valid=()=>scope()&&allowed()&&root.isConnected&&state.session===s;
 bindCommerceViewGuard(valid,modal);
 let busy=false,version=0,expiryTimer=null;
 modal.wrap.addEventListener('kx:modal-before-close',()=>{version++;clearTimeout(expiryTimer);root.replaceChildren();},{once:true});
 const request=(name,args)=>backend.globalWriteRpc(name,{p_club:s.club_id,...args},valid);
 const read=(name,args={})=>backend.globalReadRpc(name,{p_club:s.club_id,...args});
 const verify=token=>request('kx_family_card_verify_20249',{p_token:token});
 const fail=()=>{if(valid()){const msg=node('p',C('failed'),'muted');msg.setAttribute('role','status');root.replaceChildren(msg);}};
 function confirmed(host,label,act){
  const check=node('input');check.type='checkbox';const text=node('label',null,'field');text.append(check,document.createTextNode(' '+C('confirm')));
  const b=btn(label,async()=>{if(!valid()||busy||!check.checked)return;busy=true;b.disabled=true;try{await act();}catch{fail();}finally{busy=false;}});b.disabled=true;check.addEventListener('change',()=>b.disabled=!check.checked||busy);host.append(text,b);
 }
 const printButton=(host,card,token,check)=>host.append(btn(C('print'),async()=>{
  if(!valid()||busy||!currentState(card))return;busy=true;
  try{const before=await check();if(!valid()||!before)throw Error('unconfirmed');const pdf=await familyCardPdf(card,{token},valid);if(!valid()||!await check()||!valid())throw Error('unconfirmed');download(pdf);}catch{fail();}finally{busy=false;}
 }));
 async function refresh(){
  const mine=++version;clearTimeout(expiryTimer);if(!valid())return;
  try{
   if(manager){const rows=await read('kx_family_card_list_20249');if(!valid()||mine!==version)return;if(!Array.isArray(rows))throw Error('unconfirmed');renderManager(rows);}
   else{const card=await read('kx_family_card_own_20249');if(!valid()||mine!==version)return;if(!card||card.club_id!==s.club_id)throw Error('unconfirmed');renderHolder(card);}
  }catch{if(valid()&&mine===version)fail();}
 }
 function renderHolder(card){
  const content=node('section');content.append(node('p',label(card),'muted'));root.replaceChildren(content);
  if(!currentState(card))return;
  content.append(familyCardPreview(card));
  const check=async()=>{const v=await read('kx_family_card_own_20249');return currentState(v)&&v.card_id===card.card_id&&v.revision===card.revision;};
  printButton(content,card,null,check);
  const qrArea=node('div');content.append(btn(C('qr'),async()=>{
   if(!valid()||busy)return;busy=true;try{const p=await request('kx_family_card_present_20249',{});if(!valid()||p?.card?.card_id!==card.card_id||p.card.revision!==card.revision||!familyToken(p.token)||!(Date.parse(p.expires_at)>Date.now()))throw Error('unconfirmed');
   qrArea.replaceChildren(familyCardPreview(card,{token:p.token}),node('p',C('short'),'muted'));clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>{if(valid())qrArea.replaceChildren();},Math.min(300000,Math.max(1,Date.parse(p.expires_at)-Date.now())));
   }catch{fail();}finally{busy=false;}
  }),qrArea);
 }
 function renderManager(rows){
  root.replaceChildren();
  const verification=node('section',null,'card'),input=node('input');input.type='text';input.autocomplete='off';input.placeholder='KX-FAMILY-…';input.setAttribute('aria-label',C('verify'));const result=node('div');
  verification.append(node('h4',C('verify')),input,btn(C('submit'),async()=>{if(!valid()||busy||!familyToken(input.value.trim()))return;busy=true;const token=input.value.trim();input.value='';try{const r=await verify(token);if(!valid())return;result.replaceChildren(r?.valid===true&&currentState(r.card)?familyCardPreview(r.card):node('p',C('revoked')));}catch{fail();}finally{busy=false;}}),result);root.append(verification);
  if(!rows.length)root.append(node('p',C('empty'),'muted'));
  for(const row of rows){
   const section=node('article',null,'card');section.append(node('h4',row.holder_name),node('p',label(row.card),'muted'));root.append(section);
   if(currentState(row.card)){
    section.append(familyCardPreview(row.card));
    printButton(section,row.card,null,async()=>{const r=await read('kx_family_card_list_20249');return Array.isArray(r)&&r.some(x=>x.tutor_id===row.tutor_id&&currentState(x.card)&&x.card.card_id===row.card.card_id&&x.card.revision===row.card.revision);});
    section.append(node('p',C('printHint'),'muted'));
    confirmed(section,C('revoke'),async()=>{await request('kx_family_card_revoke_20249',{p_tutor:row.tutor_id,p_revision:row.card.revision,p_confirm:true});await refresh();});
   }else confirmed(section,C('issue'),async()=>{
    const r=await request('kx_family_card_issue_20249',{p_tutor:row.tutor_id,p_revision:row.card?.revision||0,p_confirm:true,p_print:true});
    if(!valid()||!currentState(r?.card)||r.card.club_id!==s.club_id)throw Error('unconfirmed');
    if(!familyToken(r.token)){await refresh();return;}
    root.replaceChildren(node('h4',C('printHint')),familyCardPreview(r.card,{token:r.token}));
    printButton(root,r.card,r.token,async()=>{const checked=await verify(r.token);return checked?.valid===true&&checked.card?.card_id===r.card.card_id&&checked.card?.revision===r.card.revision;});
    root.append(btn(C('manage'),refresh,'btn btn-ghost btn-sm'));
   });
  }
 }
 await refresh();
}
export function familyDemoCard(){return {state:'demo',club_name:'DEMO KOMBAX',holder_name:'DEMO',revision:1};}
export async function familyDemoPdf(){return familyCardPdf(familyDemoCard(),{demo:true,token:FAMILY_DEMO_TOKEN});}
