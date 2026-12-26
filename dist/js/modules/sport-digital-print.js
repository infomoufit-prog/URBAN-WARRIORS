import {esc} from '../core/utils.js';
import {sportIdCopy as C,sportIdUuid} from '../core/sport-id-model.js';
import {sportPrintPhotoCopy as P} from '../i18n/sport-print-photo-copy.js';
import {clubPortraitData} from '../core/club-card-portrait.js';
import {qrSvg} from './kombax-event-visuals.js';

// This is a declared sporting record, not an official physical Sport ID. No
// access token or personal DOB/contact data is ever included in the export.
export function digitalSportPrintHtml(athlete,{title,levelLabel='',weightLabel='',portrait='',publicSlug='',lang='es'}={}){
 if(!sportIdUuid(athlete?.id)||athlete.withdrawn_at)throw Error('DIGITAL_CARD_UNAVAILABLE');
 const value=v=>esc(String(v??'').trim()||'—');
 const fields=[[C('discipline'),Array.isArray(athlete.declared_disciplines)?athlete.declared_disciplines.join(' · '):''],[C('club'),athlete.public_club],[C('digitalLevel'),levelLabel],[C('digitalWeight'),weightLabel]];
 const photo=clubPortraitData(portrait)?'<img class="portrait" alt="" src="'+portrait+'">':'';
 const qr=athlete.visible===true&&/^kx-[a-f0-9]{32}$/.test(publicSlug)?'https://kombax.es/directorio-deportivo?carnet='+encodeURIComponent(publicSlug):'';
 return '<!doctype html><html lang="'+esc(lang)+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>'+esc(title||C('digitalIdentity'))+'</title><style>@page{size:A4 portrait;margin:14mm}body{font:16px/1.5 system-ui,sans-serif;color:#14251e;background:#fff;margin:0;padding:16px}main{max-width:680px;margin:auto}article{border:3px solid #197143;border-radius:20px;padding:24px;break-inside:avoid}header{font-weight:bold;letter-spacing:2px;color:#197143}.portrait{width:125px;height:150px;object-fit:cover;border-radius:12px;float:right;margin-left:12px}h1{font-size:30px;overflow-wrap:anywhere}dl div{display:grid;grid-template-columns:1fr 2fr;border-bottom:1px solid #ccc;padding:8px;gap:12px}dd{margin:0;overflow-wrap:anywhere}p{overflow-wrap:anywhere}.qr svg{display:block;width:130px;height:130px;margin:auto}button{margin:16px 0;padding:10px 24px;font:inherit}@media print{body{padding:0}button{display:none!important}}</style></head><body><main><article><header>KOMBAX · '+esc(C('digitalIdentity'))+'</header>'+photo+'<h1>'+value(athlete.display_name)+'</h1><p>'+esc(C('disclaimer'))+'</p><dl><div><dt>ID KOMBAX</dt><dd>'+value(athlete.id)+'</dd></div><div><dt>'+esc(C('digitalStatus'))+'</dt><dd>'+esc(qr?P(6):C('digitalPrivateCopy'))+'</dd></div>'+fields.filter(([,v])=>String(v??'').trim()).map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+value(v)+'</dd></div>').join('')+'</dl><p>'+esc(C('digitalValidity'))+'</p>'+(qr?'<div class="qr">'+qrSvg(qr,{size:180,margin:4})+'<p>'+esc(P(7))+'</p></div>':'')+'</article><button type="button" disabled>'+esc(C('print'))+'</button></main></body></html>';
}

// Open synchronously from a user click; review rights and fresh data before
// rendering and on each subsequent print. A stale/withdrawn report is closed.
export async function printDigitalSport({load,isCurrent,options={},onError}){
 const popup=window.open('','_blank','width=800,height=1000');
 if(!popup){onError?.(Error(C('popup')));return;}
 popup.opener=null;
 let timer=0;const clear=()=>{clearInterval(timer);window.removeEventListener('pagehide',clear);try{if(!popup.closed){popup.document.body?.replaceChildren();popup.close();}}catch{}};timer=setInterval(()=>{if(popup.closed||!isCurrent())clear();},400);window.addEventListener('pagehide',clear,{once:true});
 try{
  const fresh=async()=>{if(!isCurrent())throw Error(C('invalid'));const snapshot=await load();if(!isCurrent()||!snapshot?.athlete||snapshot.athlete.withdrawn_at)throw Error(C('invalid'));return snapshot;};
  const initial=await fresh();
  const render=snapshot=>digitalSportPrintHtml(snapshot.athlete,{...options,levelLabel:snapshot.levelLabel,weightLabel:snapshot.weightLabel,portrait:snapshot.portrait,publicSlug:snapshot.publicSlug});
  const html=render(initial),d=popup.document;d.open();d.write(html);d.close();
  const button=d.querySelector('button');
  const verified=async()=>{if(render(await fresh())!==html)throw Error(C('invalid'));};
  button.onclick=async()=>{button.disabled=true;try{await verified();popup.print();}catch(e){clear();onError?.(e);}finally{button.disabled=false;}};
  await Promise.all([...d.images].map(img=>img.decode?.().catch(()=>{})));await verified();button.disabled=false;popup.focus();popup.print();
 }catch(e){clear();onError?.(e);}
}
