import {publicEventArt} from '../core/public-event-art-r335.js';
import {publicEntryCopy,publicEventDateCopy,publicDemoEventCopy,PUBLIC_SOCIAL_PREVIEW_LIMIT} from '../i18n/public-entry-r334-copy.js';
import {publicEntryMarkup,bindPublicEntry} from '../ui/public-entry-r334.js';
import {backend} from '../core/backend.js';import {state} from '../core/state.js';import {esc} from '../core/utils.js';import {openDetail} from '../ui/components.js';import {brandHero} from '../ui/brand-hero.js';import {getLocale} from '../i18n/index.js';
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;const date=v=>{try{return new Date(v).toLocaleString(getLocale());}catch{return '';}};
import {explorerCopy as L} from '../i18n/explorers-r316-copy.js';
// Only existing published event visuals: same-origin packaged assets or explicit public storage.
export function publicEventAsset(value){
 const raw=String(value||'').trim();
 if(/^(?:\.\/|\/)?assets\/demo-events\/[a-z0-9/_-]+\.(?:webp|png|jpe?g)$/i.test(raw))return '/'+raw.replace(/^\.\//,'').replace(/^\//,'');
 try{const u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.hostname==='poggsobhtutbuagjiydc.supabase.co'&&/^\/storage\/v1\/object\/public\/(?:kombax-public-media|club-public-media)\/[a-z0-9/_\-.]+\.(?:webp|png|jpe?g)$/i.test(u.pathname))return u.href;}catch{}
 return '';
}
// Curated, already packaged demo presentation pieces. No private album or participant records.
const publicPackagedGalleries=Object.freeze({
 '/assets/demo-events/noche-impacto-barcelona/poster.webp':['fight-card-full.webp','main-event.webp','co-main.webp','undercard.webp','album-promo.webp','press-day.webp','highlights.webp','results.webp','tickets-venue.webp'],
 '/assets/demo-events/urban-warriors-jiujitsu-interclub/poster.webp':['main-event.webp','registrations.webp','album-official.webp','results-highlights.webp'],
 '/assets/demo-events/urban-warriors-muay-thai-seminar/poster.webp':['album-01-clinch.webp','album-02-knee-technique.webp']
});
const eventVisual=(record,detail=false)=>{
 const poster=publicEventAsset(record.poster_url),banner=publicEventAsset(record.banner_url),title=esc(record.name||'');
 const img=(src,cls)=>src?`<img class="${cls}" src="${esc(src)}" alt="${title}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:'';
 const pieces=(publicPackagedGalleries[poster]||[]).map(name=>img(poster.slice(0,poster.lastIndexOf('/')+1)+name,'kx-r335-event-album')).join('');
 return detail?`<div class="kx-r335-event-gallery">${img(banner,'kx-r335-event-banner')}${poster!==banner?img(poster,'kx-r335-event-poster'):''}${pieces?`<span class="kx-r335-demo-label">${esc(publicDemoEventCopy(getLocale()))}</span><div class="kx-r335-event-album-grid">${pieces}</div>`:''}</div>`:img(banner||poster,'kx-r335-event-thumb');
};
const addMedia=(mount,record,copy)=>{
 if(!mount||!uuid.test(record?.id||'')||!['photo','video'].includes(record.kind))return;
 const src='/.netlify/functions/kx-public-explorer-media-r316?id='+encodeURIComponent(record.id);
 const video=record.kind==='video',element=document.createElement(video?'video':'img');
 if(video){element.controls=true;element.preload='none';element.playsInline=true;element.setAttribute('aria-label',String(record.title||copy.media));}
 else{element.alt=String(record.title||'');element.loading='lazy';element.decoding='async';}
 element.addEventListener('error',()=>{if(element.isConnected)mount.textContent=copy.removed;},{once:true});
 element.src=src;mount.append(element);
};
export async function mountPublicExplorer({kind,selection=null,onSelect=()=>{},onAuthenticate=()=>{},onContinue=()=>{},onProfile=()=>{},host=document.getElementById('main-view'),api=backend,getSession=()=>state.session}={}){
 if(!host||!['social','events'].includes(kind))return;const events=kind==='events',copy=L(),entry=publicEntryCopy(getLocale()),rpc=events?'app_kx_public_event_visuals_r335':'app_kx_public_social_explorer_r316';let page=0,seq=0,detailSeq=0,query='',type='',retry=false;const pageSize=events?18:PUBLIC_SOCIAL_PREVIEW_LIMIT;
 host.innerHTML=`<div class="kombax-showcase-page kx-public-showcase" data-public-explorer="${kind}">${brandHero({area:events?'events':'social',headline:events?copy.events:copy.social,accent:copy.public,body:events?entry.events:entry.social})}<section><h2>${esc(events?copy.public:entry.socialPreview)}</h2>${events?`<form class="kx-public-shop-search"><label>${esc(copy.search)}<input type="search" maxlength="100"></label><label>${esc(copy.type)}<select><option value="">${esc(copy.all)}</option><option value="open">Open</option><option value="torneo">Torneo</option><option value="velada">Velada</option><option value="seminario">Seminario</option><option value="campeonato">Campeonato</option></select></label><button class="btn btn-primary">${esc(copy.search)}</button></form>`:''}<p role="status" data-explorer-status></p><div class="showcase-grid" data-explorer-results></div><button type="button" class="btn btn-ghost" data-explorer-more hidden>${esc(copy.more)}</button></section>${publicEntryMarkup({area:kind,signedIn:Boolean(getSession()?.id)})}${getSession()?.id?`<button type="button" class="btn btn-primary" data-explorer-continue>${esc(events?copy.continue:copy.socialGo)}</button>`:''}</div>`;
 bindPublicEntry(host,{onAccount:mode=>onAuthenticate(null,mode),onProfile});host.querySelector('[data-explorer-continue]')?.addEventListener('click',()=>engage(null));
 const status=host.querySelector('[data-explorer-status]'),results=host.querySelector('[data-explorer-results]'),more=host.querySelector('[data-explorer-more]');const active=()=>host.isConnected&&results.isConnected;
 const args=(id=null,offset=0)=>({p_id:id,p_limit:pageSize,p_offset:offset,...(events?{p_query:id?'':query,p_type:id?'':type}:{})});const read=async(id,offset)=>{const rows=await api.publicRpc(rpc,args(id,offset));const valid=Array.isArray(rows)?rows.filter(r=>uuid.test(r?.id)):[];if(!events||!valid.length)return valid;let artwork=[];try{artwork=await api.publicRpc('app_kx_public_event_assets_r335',{p_ids:valid.map(r=>r.id)});}catch{}const byId=new Map((Array.isArray(artwork)?artwork:[]).filter(r=>uuid.test(r?.id)).map(r=>[r.id,r]));return valid.map(r=>({...r,...byId.get(r.id)}));};
 const artMarkup=(record,detail=false)=>{const poster=publicEventArt(record.poster_url),banner=publicEventArt(record.banner_url),title=esc(record.name||'');if(!poster&&!banner)return '';return '<div class="kx-public-event-art">'+(banner||poster?'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(banner||poster)+'" alt="'+title+'">':'')+(detail&&poster&&poster!==banner?'<img class="kx-public-event-poster" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(poster)+'" alt="'+title+'">':'')+'</div>';};
 const dateCopy=publicEventDateCopy(getLocale());
 const eventDateStatus=r=>new Date(r.start_at).getTime()>=Date.now()?dateCopy[0]:dateCopy[1];
 const engage=id=>{onSelect(id);const s=getSession();if(!s?.id||s.platform_legal_required||s.birth_date_required||s.support_mode)return onAuthenticate(id);return onContinue(id);};
 async function detail(id){if(!uuid.test(id)||!active())return;onSelect(id);const generation=++detailSeq;let record;try{record=(await read(id,0))[0];}catch{}if(!active()||generation!==detailSeq)return;if(!record){status.textContent=copy.removed;return;}const title=events?record.name:record.title,body=events?`${artMarkup(record,true)}<p>${esc([record.venue,record.city,date(record.start_at)].filter(Boolean).join(' · '))}</p><p class="page-kicker">${esc(eventDateStatus(record))}</p><p>${esc(record.organizer||'')}</p><p>${esc(record.description||record.summary||'')}</p>`:`<p>${esc(record.caption||'')}</p><div data-explorer-media></div>`;const label=getSession()?.id?(events?copy.continue:copy.socialGo):copy.account;const {wrap}=openDetail({title:String(title||''),body,actions:`<button type="button" class="btn btn-primary" data-explorer-engage>${esc(label)}</button>`});wrap.querySelector('[data-explorer-engage]').onclick=()=>engage(id);if(!events)addMedia(wrap.querySelector('[data-explorer-media]'),record,copy);}
 function renderRows(rows){for(const r of rows){const article=document.createElement('article');article.className='card showcase-product-card kx-guest-explorer-card';const h=document.createElement('h3');h.textContent=String(events?r.name:r.title||'');const p=document.createElement('p');p.textContent=events?[eventDateStatus(r),r.city,date(r.start_at),r.kind].filter(Boolean).join(' · '):String(r.caption||'');const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=events?copy.open:copy.media;b.onclick=()=>void detail(r.id);if(events){const visual=document.createElement('div');visual.className='kx-r335-event-card-visual';visual.innerHTML=eventVisual(r);if(visual.children.length)article.append(visual);}if(!events&&['photo','video'].includes(r.kind)){const media=document.createElement('div');media.className='kx-guest-social-media';addMedia(media,r,copy);article.append(media);}if(events){article.insertAdjacentHTML('beforeend',artMarkup(r));}article.append(h,p,b);results.append(article);}}
 async function load(reset=true){const generation=++seq;if(reset){detailSeq++;page=0;results.replaceChildren();}retry=false;status.textContent=copy.loading;more.hidden=true;try{const rows=await read(null,page*pageSize);if(!active()||generation!==seq)return;renderRows(events?rows:rows.slice(0,PUBLIC_SOCIAL_PREVIEW_LIMIT));status.textContent=!rows.length&&!results.children.length?(events?copy.empty:entry.socialEmpty):'';more.hidden=!events||rows.length!==pageSize;page++;}catch{if(active()&&generation===seq){retry=true;status.textContent=copy.error;more.hidden=false;more.textContent=copy.error;}}}
 more.onclick=()=>{more.textContent=copy.more;void load(retry&&page===0);};host.querySelector('form')?.addEventListener('submit',e=>{e.preventDefault();query=e.target.querySelector('input').value;type=e.target.querySelector('select').value;void load(true);});await load();if(uuid.test(selection||''))await detail(selection);
}



