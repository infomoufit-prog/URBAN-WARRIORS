import {summaryValidationHtml,boutValidationHtml} from '../core/sport-record-validation-view.js';
import {mergeFederationValidation} from '../core/sport-record-validation.js';
import {federationBoutHistoryCount} from '../i18n/federation-bout-validation-copy.js';
import {sportRecordCopy as recordCopy} from '../i18n/sport-record-copy.js';
import {qrSvg} from './kombax-event-visuals.js';
import {TEACHING_CARD_COPY} from '../i18n/r339-release-copy.js';
import {directoryFullCopy} from '../i18n/public-directory-full-copy.js';
import {publicEntryCopy} from '../i18n/public-entry-r334-copy.js';
import {DIRECTORY_COPY,DIRECTORY_LANGS,DIRECTORY_LANG_NAMES} from '../i18n/r280-pilot-public-directory-copy.js';
import {brandHero} from '../ui/brand-hero.js';
import {SPORT_COUNTRIES,DISCIPLINE_GROUPS} from '../core/sport-catalog-options.js';
import {localSearch,categoryMatch,weight} from '../core/public-directory-model.js';
const $=s=>document.querySelector(s), form=$('#filters'), cards=$('#cards'), dialog=$('#credential'), body=$('#credential-body'), params=new URLSearchParams(location.search);
const fixture=['localhost','127.0.0.1'].includes(location.hostname)&&params.get('demo')==='1';
const requestedLang=(params.get('lang')||'').trim().toLowerCase().split('-')[0];
let lang=DIRECTORY_LANGS.includes(requestedLang)?requestedLang:'es', topRow=null, rows=[], fCurrent={}, offset=0, seq=0, cardSeq=0, returnFocus=null;
const pageSize=24;
const defaults={country:''};
const directoryText=(key)=>DIRECTORY_COPY[lang][key]??key;
const esc=(x)=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const countries=()=>new Intl.DisplayNames([lang],{type:'region'});
const countryLabel=code=>/^[A-Z]{2}$/.test(code??'')?countries().of(code):'';
const dname=(d)=>lang==='en'?({Boxeo:'Boxing','Lucha libre':'Freestyle wrestling','Lucha grecorromana':'Greco-Roman wrestling','Jiu-Jitsu Brasileño':'Brazilian Jiu-Jitsu'}[d]||d):d;
const catLabel=(c)=>[dname(c.discipline),c.mode?directoryText(c.mode):'',weight(c.category_kg,lang)].filter(Boolean).join(' · ');
const option=(v,l)=>new Option(l,v);
const populate=(field, opts)=>{const s=form.elements[field], v=s.value;s.replaceChildren(option('',directoryText('all')),...opts.map(([key,label])=>option(key,label)));if([...s.options].some(o=>o.value===v))s.value=v};
function renderLanguage(){
 document.documentElement.lang=lang;
 document.title=directoryText('documentTitle');
 document.querySelector('meta[name=description]').content=directoryText('description');
 document.querySelectorAll('[data-aria-copy]').forEach(n=>n.setAttribute('aria-label',directoryText(n.dataset.ariaCopy)));
 document.querySelectorAll('[data-copy]').forEach(n=>n.textContent=directoryText(n.dataset.copy));
 document.querySelectorAll('[data-placeholder]').forEach(n=>n.placeholder=directoryText(n.dataset.placeholder));
 $('#kx-discover-surface').innerHTML=brandHero({area:'discover',headline:directoryText('title1'),accent:directoryText('title2'),body:directoryText('intro'),features:[{icon:'idCard',label:directoryText('badgeSpain')},{icon:'search',label:directoryText('badgeWorld')}]});
 const entry=publicEntryCopy(lang);
 let panel=document.getElementById('directory-public-entry-r334');
 if(!panel){panel=document.createElement('aside');panel.id='directory-public-entry-r334';panel.className='kx-public-entry-r334';document.querySelector('.d-directory').after(panel);}
 panel.innerHTML='<div><span class="page-kicker">'+esc(entry.free)+'</span><h3>'+esc(entry.title)+'</h3><p>'+esc(entry.body)+'</p></div><div class="kx-public-entry-actions"><a class="d-primary" href="/?profile=competidor">'+esc(entry.profile)+'</a><a class="d-quick" href="/">'+esc(entry.login)+'</a></div>';
 const selector=document.getElementById('lang');selector.setAttribute('aria-label',directoryText('language'));selector.value=lang;
 populate('country',SPORT_COUNTRIES.map(c=>[c,countryLabel(c)]).sort((a,b)=>a[1].localeCompare(b[1],lang)));
 populate('discipline',[...new Set(Object.values(DISCIPLINE_GROUPS).flat())].map(d=>[d,dname(d)]).sort((a,b)=>a[1].localeCompare(b[1],lang)));
 populate('mode',['amateur','professional'].map(x=>[x,directoryText(x)]));populate('destination',['europe','asia','usa'].map(x=>[x,directoryText(x)]));
}
const keys=['q','country','discipline','mode','min','max','region','club','issuer','destination'];
const filter=()=>({...Object.fromEntries(keys.map(k=>[k,String(form.elements[k].value).trim()])),available:form.elements.available.checked});
function restore(){
 for(const k of keys)if(params.has(k)||k==='country')form.elements[k].value=params.get(k)??defaults[k];
 form.elements.available.checked=params.get('available')==='1';
 if(['region','club','issuer','destination','available'].some(k=>params.has(k)))$('#more').open=true;
}
function saveUrl(slug=''){
 const u=new URL(location.href);u.searchParams.delete('carnet');
 const f=filter();for(const k of keys){u.searchParams.delete(k);if(f[k]||(k==='country'&&f[k]!==defaults.country))u.searchParams.set(k,f[k])}
 if(f.available)u.searchParams.set('available','1');else u.searchParams.delete('available');
 if(lang!=='es')u.searchParams.set('lang',lang);else u.searchParams.delete('lang');
 if(slug)u.searchParams.set('carnet',slug);history.replaceState(null,'',u);
}
function portrait(r){
 const safePhoto=!fixture&&typeof r.webPortrait==='string'&&r.webPortrait.length<=174764&&r.webPortrait.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(r.webPortrait);
 const safeTeaching=r.teaching===true&&/^\/assets\/brand\/sport-card-guide\/modelo-[123]\.png$/.test(r.portrait??'');
 const safeDemo=fixture&&/^\/assets\/demo-sport\/directory-adult-[012]\.png$/.test(r.portrait??'');
 const letters=String(r.public_name??'KX').split(/\s+/).slice(0,2).map(p=>[...p][0]||'').join('').toUpperCase();
 return '<div class="d-portrait" aria-hidden="true">'+(safePhoto?'<img src="data:image/jpeg;base64,'+esc(r.webPortrait)+'" alt="">':safeDemo||safeTeaching?'<img loading="lazy" src="'+esc(r.portrait)+'" alt="" width="142" height="206">':'<b>'+esc(letters)+'</b>')+'</div>';
}
const locationText=r=>[r.public_club,r.training_region,countryLabel(r.training_country)].filter(Boolean).join(' · ');
const badge=x=>'<span>'+esc(x)+'</span>';
function renderRows(hasMore){
 $('#result-status').textContent=directoryText(rows.length===1?'countOne':'countOther').replace('{n}',new Intl.NumberFormat(lang).format(rows.length))+(hasMore?'+':'');
 cards.innerHTML=rows.length?rows.map(r=>{
  const list=r.categories||[], c=list.find(c=>categoryMatch(c,fCurrent))||list[0], detail=c?catLabel(c):'';
  return '<article class="d-card"><figure>'+portrait(r)+'<figcaption><div class="d-badges">'+badge(fixture?directoryText('fictional'):directoryText('kombaxCard'))+(r.matching_available?badge(directoryText('available')):'')+'</div><h3>'+esc(r.public_name)+'</h3><p>'+esc(detail)+'</p><p>'+esc(locationText(r))+'</p><a class="d-link" data-slug="'+esc(r.slug)+'" href="'+esc(cardHref(r.slug))+'">'+esc(directoryText('open'))+' <span aria-hidden="true">↗</span></a></figcaption></figure></article>';
 }).join(''):'<p class="d-empty">'+esc(directoryFullCopy(lang)[keys.some(k=>Boolean(fCurrent[k]))||fCurrent.available?11:12])+'</p>';
 $('#next').hidden=!hasMore;
}
function cardHref(slug){const u=new URL(location.href);u.searchParams.set('carnet',slug);return u.pathname+u.search}
const sources=Object.freeze(['self_reported','club_confirmed','federation_confirmed']);
function renderQr(r){if(fixture||r.teaching||! /^(kx|km)-[a-f0-9]{32}$/.test(r.slug||'')||(/^km-/.test(r.slug)&&r.representation_source!=='club_confirmed'))return '';const u=new URL('https://kombax.es/directorio-deportivo');u.searchParams.set('carnet',r.slug);return '<section class="c-public-qr"><h3>'+esc(directoryFullCopy(lang)[2])+'</h3><a href="'+esc(u.href)+'">'+(u.href.length<=106?qrSvg(u.href,{size:180,margin:4}):esc(u.href))+'</a></section>';}
function fullDetails(r){
 const f=r.full_card,c=directoryFullCopy(lang),demo=r.teaching===true,teaching=TEACHING_CARD_COPY[lang]||TEACHING_CARD_COPY.en;
 if(!f)return '<section><h3>'+esc(c[1])+'</h3><p>'+esc(c[10])+'</p></section>';
 const verifiedCount=f.history_visible===true&&Number.isSafeInteger(f.fights)?(Array.isArray(f.history)?f.history.filter(h=>!!h.verified_issuer).length:0):0;
 const stats=[['fights',4],['wins',5],['losses',6],['draws',7],['no_contests',null]].filter(([k])=>Number.isSafeInteger(f[k])&&f[k]>=0),licenses=Array.isArray(f.licenses)?f.licenses:[];
 return '<section><h3>'+esc(c[1])+'</h3>'+(Array.isArray(f.disciplines)?'<p>'+esc(f.disciplines.join(' · '))+'</p>':'')+(Number.isInteger(f.age)?'<p>'+esc(c[8])+': '+esc(f.age)+'</p>':'')+'<h4>'+esc(c[3])+'</h4>'+(stats.length?'<dl class="c-sport-record">'+stats.map(([k,i])=>'<div><dt>'+esc(i===null?recordCopy('no_contests',lang):c[i])+'</dt><dd>'+esc(f[k])+'</dd></div>').join('')+'</dl>':'<p>'+esc(c[10])+'</p>')+summaryValidationHtml(f,{lang,marks:r.clubRecordMarks,demo})+(verifiedCount?'<p>'+esc(federationBoutHistoryCount(verifiedCount,lang))+'</p>':'')+'<h4>'+esc(demo?teaching[10]:c[9])+'</h4>'+(licenses.length?licenses.map(l=>'<div class="c-row"><strong>'+esc(demo?l.discipline:l.issuer)+'</strong><span>'+esc(demo?(l.status==='expired'?teaching[15]:teaching[16]):[l.discipline,l.category,l.valid_until].filter(Boolean).join(' · '))+'</span></div>').join(''):'<p>'+esc(c[10])+'</p>')+'</section>';
}
const printLabels={es:'Imprimir / Guardar PDF',en:'Print / Save PDF',fr:'Imprimer / Enregistrer PDF',pt:'Imprimir / Guardar PDF',it:'Stampa / Salva PDF',de:'Drucken / PDF speichern',th:'พิมพ์ / บันทึก PDF',fil:'I-print / I-save bilang PDF'};
function printPublicCard(slug){
 if(fixture||! /^(kx|km)-[a-f0-9]{32}$/.test(slug))return;
 const popup=window.open('','_blank','width=800,height=1000');if(!popup)return;popup.opener=null;
 const version=cardSeq;const current=()=>dialog.open&&cardSeq===version&&topRow?.slug===slug&&!popup.closed;
 const close=()=>{try{if(!popup.closed){popup.document.body?.replaceChildren();popup.close();}}catch{}};
 const show=async()=>{
  const fresh=await readCard(slug);if(!fresh||fresh.slug!==slug||!current()){close();return;}
  // Use only the freshly returned anonymous directory DTO; no storage or session URLs.
  const list=fresh.categories||[];
  const history=fresh.full_card?.history||fresh.history||[];
  const card='<article><header>KOMBAX · '+esc(directoryText('card'))+'</header>'+portrait(fresh)+'<h1>'+esc(fresh.public_name)+'</h1><p>'+esc(locationText(fresh))+'</p>'+list.map(c=>'<p>'+esc(catLabel(c))+'</p>').join('')+fullDetails(fresh)+'<section><h3>'+esc(directoryText('history'))+'</h3>'+history.map(h=>'<div class="c-row"><strong>'+esc([h.event,h.opponent].filter(Boolean).join(' · '))+'</strong><span>'+esc([h.date,h.discipline,recordCopy(h.outcome,lang)].filter(Boolean).join(' · '))+'</span>'+boutValidationHtml(h,lang)+'</div>').join('')+'</section>'+renderQr(fresh)+'</article>';
  popup.document.open();popup.document.write('<!doctype html><html lang="'+esc(lang)+'"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>KOMBAX</title><style>@page{size:A4 portrait;margin:14mm}body{font:16px/1.5 system-ui,sans-serif;color:#14251e;background:#fff;margin:0;padding:16px}article{max-width:680px;margin:auto;border:3px solid #197143;border-radius:20px;padding:24px}header{font-weight:bold;letter-spacing:2px;color:#197143}h1,p{overflow-wrap:anywhere}.d-portrait img{width:125px;height:auto;max-width:100%;object-fit:cover}.d-portrait{float:right;padding:16px;border:1px solid #197143;border-radius:12px}.c-row{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #ccc;padding:8px;overflow-wrap:anywhere}svg{width:125px;height:125px}button{padding:10px 24px;font:inherit}@media print{body{padding:0}button{display:none!important}}</style></head><body>'+card+'<button type="button">'+esc(printLabels[lang]||printLabels.es)+'</button></body></html>');popup.document.close();
  popup.document.querySelector('button').onclick=async()=>{const validated=await readCard(slug);if(!validated||validated.slug!==slug||!current()||JSON.stringify(validated)!==JSON.stringify(fresh)){close();return;}popup.print();};
 };
 void show().catch(close);
 const stop=()=>{clearInterval(timer);window.removeEventListener('pagehide',stop);close();};const timer=setInterval(()=>{if(!current())stop();},400);window.addEventListener('pagehide',stop,{once:true});
}
function renderCard(r){
 const teaching=r.teaching===true,exampleCopy=TEACHING_CARD_COPY[lang]||TEACHING_CARD_COPY.en;
 const f=r.full_card||{};const list=r.categories||[], pubs=f.history||r.history||[], primary=list.find(c=>categoryMatch(c,fCurrent))||list[0], regions=(r.matching_regions||[]).filter(s=>['europe','asia','usa'].includes(s));
 const dateFormat=new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeZone:'UTC'});
 const fmtDate=(date)=>/^\d{4}-\d{2}-\d{2}$/.test(date||'')&&Number.isFinite(Date.parse(date))?dateFormat.format(new Date(date)):'';
 dialog.dataset.sportTone=primary?.mode==='professional'?'professional':'amateur';
 body.innerHTML='<header class="c-header"><p class="d-kicker c-sport-brand"><img src="/assets/brand/kombax-symbol-white.png" alt="KOMBAX" width="30" height="30">'+esc(directoryFullCopy(lang)[1])+'</p><button class="c-close" type="button" aria-label="'+esc(directoryText('close'))+'">×</button></header>'+
 '<div class="c-main">'+portrait(r)+'<div><div class="d-badges">'+(teaching?badge(exampleCopy[3]):fixture?badge(directoryText('fictionalExample')):'')+(r.matching_available?badge(directoryText('available')):'')+'</div><h2 id="c-name">'+esc(r.public_name)+'</h2>'+(primary?'<p class="c-division">'+esc(catLabel(primary))+'</p>':'')+'<p>'+esc(locationText(r))+'</p>'+(regions.length&&r.matching_available?'<p>'+esc(directoryText('destination'))+': '+esc(regions.map(directoryText).join(' · '))+'</p>':'')+
 (r.issuer?'<p>'+esc(r.issuer)+(sources.includes(r.representation_source)?' · '+esc(directoryText(r.representation_source)):'')+'</p>':'')+
 '</div></div><div class="c-grid"><section><h3>'+esc(directoryText('classes'))+'</h3>'+(list.length?list.map(c=>'<div class="c-row"><strong>'+esc(dname(c.discipline))+'</strong><span>'+esc([c.mode?directoryText(c.mode):'',weight(c.category_kg,lang)].filter(Boolean).join(' · '))+'</span></div>').join(''):'<p>'+esc(directoryText('noclasses'))+'</p>')+
 '</section>'+fullDetails(r)+renderQr(r)+'<section><h3>'+esc(directoryText('history'))+'</h3>'+(pubs.length?pubs.map(h=>'<div class="c-row"><strong>'+esc([h.event,h.opponent].filter(Boolean).join(' · '))+'</strong><span>'+esc([fmtDate(h.date),h.discipline,recordCopy(h.outcome,lang)].filter(Boolean).join(' · '))+'</span>'+boutValidationHtml(h,lang,teaching)+'</div>').join(''):'<p>'+esc(teaching?exampleCopy[14]:directoryText('nodata'))+'</p>')+
 '</section>'+(teaching?'<p class="c-teaching-warning">'+esc(exampleCopy[2])+'</p>':'<div class="d-actions"><button type="button" class="d-primary" data-capture>'+esc(directoryText('capture'))+'</button>'+(!fixture?'<button type="button" class="d-quick" data-print-public>'+esc(printLabels[lang]||printLabels.es)+'</button>':'')+'<button type="button" class="d-quick" disabled>'+esc(directoryText('contact'))+'</button><p>'+esc(directoryText('soon'))+'</p></div>')+'</div>';
 body.querySelector('[data-print-public]')?.addEventListener('click',()=>printPublicCard(r.slug));
 body.querySelector('.c-close').addEventListener('click',()=>dialog.close());
 body.querySelector('[data-capture]')?.addEventListener('click',async()=>{const fresh=await readCard(r.slug);if(fresh&&dialog.open&&topRow?.slug===r.slug)renderCapture(fresh);else if(dialog.open)dialog.close();});
}
function renderCapture(r){
 const list=r.categories||[], c=list.find(c=>categoryMatch(c,fCurrent))||list[0];
 body.innerHTML='<header class="c-header"><button type="button" class="d-quick">'+esc(directoryText('backCard'))+'</button><button type="button" class="c-close" aria-label="'+esc(directoryText('close'))+'">×</button></header><div class="c-capture-stage"><article class="c-capture"><header><img src="/assets/brand/kombax-symbol-white.png" alt=""><span>'+esc(directoryText('card'))+'</span></header>'+portrait(r)+'<section><p>'+esc(c?catLabel(c):'')+'</p><h2 id="c-name">'+esc(r.public_name)+'</h2><p>'+esc(locationText(r))+'</p>'+(r.matching_available?'<p>'+esc(directoryText('available'))+'</p>':'')+'</section><div class="c-capture-details">'+fullDetails(r)+'</div><footer><span>KOMBAX.ES</span>'+(fixture?'<span>'+esc(directoryText('demoCard'))+'</span>':'')+'</footer>'+renderQr(r)+'</article><p class="c-caption">'+esc(directoryText('caption'))+'</p></div>';
 body.querySelector('.c-close').onclick=()=>dialog.close();body.querySelector('.c-header .d-quick').onclick=()=>{renderCard(r);body.querySelector('[data-capture]').focus()};
 dialog.scrollTop=0;body.querySelector('.c-header .d-quick').focus();
}
async function rpc(name,args){
 if(fixture){
  const res=await fetch('/qa/public-directory-fixture.json',{cache:'no-store'});if(!res.ok)throw Error('fixture');
  const data=await res.json();
  if(name==='kx_directory_profile_v1')return localSearch(data,{}).filter(x=>x.slug===args.p_slug);
  return localSearch(data,fCurrent).slice(args.p_offset,args.p_offset+args.p_limit);
 }
 const cfg=await import('../core/public-directory-config.js');
 if(!cfg.publicDirectoryEnabled)return null;
 const res=await fetch(cfg.backendUrl+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:cfg.publishableKey,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(args)});
 if(!res.ok){const e=Error('directory');e.status=res.status;throw e;}return res.json();
}
async function refresh(append=false){
 const f=filter(), op=++seq;fCurrent=f;
 if(f.min&&f.max&&Number(f.min)>Number(f.max)){
  $('#result-status').textContent=directoryText('weightOrder');cards.textContent='';$('#next').hidden=true;return;
 }
 if(!append){rows=[];offset=0}
 $('#next').hidden=true;$('#result-status').textContent=directoryText('loading');
 const args={p_query:f.q||null,p_country:f.country||null,p_region:f.region||null,p_club:f.club||null,p_issuer:f.issuer||null,p_discipline:f.discipline||null,p_mode:f.mode||null,p_min_kg:f.min?Number(f.min):null,p_max_kg:f.max?Number(f.max):null,p_matching_only:f.available,p_matching_region:f.destination||null,p_limit:pageSize,p_offset:offset};
 try{const out=await rpc('kx_directory_search_v1',args);if(op!==seq)return;
  if(out===null){$('#result-status').textContent=directoryText('disabled');cards.textContent='';return}
  if(!Array.isArray(out))throw Error('directory');rows=rows.concat(out);offset+=out.length;renderRows(out.length===pageSize);
 }catch{if(op!==seq)return;$('#result-status').textContent=directoryText('error');if(!append)cards.textContent=''}
}
async function withClubValidation(detail,slug){if(window.UW_CONFIG?.release?.backendCapabilities?.sportRecordClubValidation20247===true&&Number.isSafeInteger(detail.full_card?.fights)){try{const marks=await rpc('kx_directory_club_record_validation_20247',{p_slug:slug});if(Array.isArray(marks))return {...detail,clubRecordMarks:marks};}catch{}return {...detail,clubRecordMarks:null};}return detail;}
async function readCard(slug){try{if(!fixture){try{let detail=await rpc('kx_directory_profile_v2',{p_slug:slug});if(detail?.slug===slug){
   if(Array.isArray(detail.full_card?.history)){let marks=[];if(window.UW_CONFIG?.release?.backendCapabilities?.federationBoutValidation20239===true&&detail.full_card.history_visible===true){try{const verified=await rpc('kx_directory_verified_history_20239',{p_slug:slug});marks=Array.isArray(verified)?verified:null;}catch{marks=null;}}const history=mergeFederationValidation(detail.full_card.history,marks);detail={...detail,full_card:{...detail.full_card,history}};}

   if(window.UW_CONFIG?.release?.backendCapabilities?.memberSportPublicExtras20241===true&&/^km-[a-f0-9]{32}$/.test(slug)){try{const extra=await rpc('kx_member_sport_public_extras_20241',{p_slug:slug});if(extra){const t=extra.totals;if(t?.source==='club_declared'&&detail.full_card){const totals={};for(const k of ['fights','wins','losses','draws','no_contests'])if(Number.isSafeInteger(t[k])&&t[k]>=0&&t[k]<=99999)totals[k]=t[k];detail={...detail,full_card:{...detail.full_card,...totals,record_source:'club_declared'}};}if(typeof extra.photo==='string'&&extra.photo.length<=174764&&extra.photo.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(extra.photo))detail={...detail,webPortrait:extra.photo};}}catch{/* Minimal public record remains. */}return await withClubValidation(detail,slug);}
   if(detail.representation_source==='federation_confirmed'){if(window.UW_CONFIG?.release?.backendCapabilities?.federationSportPortrait20250===true){try{const photo=await rpc('kx_federation_portrait_public_20250',{p_slug:slug});if(typeof photo==='string'&&photo.length<=174764&&photo.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(photo))return await withClubValidation({...detail,webPortrait:photo},slug);}catch{/* Initials if photo is unavailable. */}}return await withClubValidation(detail,slug);}
   if(window.UW_CONFIG?.release?.backendCapabilities?.directoryWebPortrait===true){try{const photo=await rpc('kx_directory_web_portrait_v1',{p_slug:slug});if(typeof photo==='string'&&photo.length<=174764&&photo.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(photo))return await withClubValidation({...detail,webPortrait:photo},slug);}catch{/* Initials if photo is unavailable. */}}
   return await withClubValidation(detail,slug);
  }if(detail===null)return null;return null;}catch(e){if(e.status!==404)throw e;}}const result=await rpc('kx_directory_profile_v1',{p_slug:slug});return Array.isArray(result)?result.find(x=>x.slug===slug)||null:null;}catch{return null;}}
async function openCard(slug){
 if(!/^[a-z0-9][a-z0-9-]{0,89}$/.test(slug??''))return;
 const op=++cardSeq;try{const row=await readCard(slug);if(op!==cardSeq)return;
  if(!row){if(dialog.open)dialog.close();$('#result-status').textContent=directoryText('missing');return}
  topRow=row;renderCard(row);if(!dialog.open){returnFocus=document.activeElement;dialog.showModal()}saveUrl(slug);
 }catch{$('#result-status').textContent=directoryText('error')}
}
$('#demo').hidden=!fixture;
document.getElementById('lang').replaceChildren(...DIRECTORY_LANGS.map((l,i)=>{const o=option(l,DIRECTORY_LANG_NAMES[i]);o.lang=l;return o}));
renderLanguage();restore();
form.addEventListener('submit',e=>{e.preventDefault();saveUrl();void refresh()});
form.addEventListener('reset',()=>setTimeout(()=>{form.elements.country.value=defaults.country;saveUrl();void refresh()},0));
$('#quick').addEventListener('click',()=>{form.elements.mode.value='amateur';form.elements.min.value='68';form.elements.max.value='72';form.requestSubmit()});
$('#next').addEventListener('click',()=>void refresh(true));
cards.addEventListener('click',e=>{const a=e.target.closest('a[data-slug]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;e.preventDefault();void openCard(a.dataset.slug)});
document.addEventListener('kx-teaching-card',event=>{if(!event.detail?.teaching||dialog.open)return;cardSeq++;topRow=event.detail;returnFocus=document.activeElement;renderCard(topRow);dialog.showModal();});
dialog.addEventListener('close',()=>{cardSeq++;const wasTeaching=topRow?.teaching;topRow=null;if(!wasTeaching)saveUrl();returnFocus?.focus()});
$('#lang').addEventListener('change',()=>{const next=$('#lang').value;if(!DIRECTORY_LANGS.includes(next))return;lang=next;renderLanguage();saveUrl(topRow?.slug);if(topRow)renderCard(topRow);void refresh()});
await refresh();
if(params.has('carnet'))void openCard(params.get('carnet'));


