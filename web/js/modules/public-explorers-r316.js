import {publicEntryCopy,publicEventDateCopy,PUBLIC_SOCIAL_PREVIEW_LIMIT} from '../i18n/public-entry-r334-copy.js';
import {publicEntryMarkup,bindPublicEntry} from '../ui/public-entry-r334.js';
import {backend} from '../core/backend.js';import {state} from '../core/state.js';import {esc} from '../core/utils.js';import {openDetail} from '../ui/components.js';import {brandHero} from '../ui/brand-hero.js';import {getLocale} from '../i18n/index.js';
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;const date=v=>{try{return new Date(v).toLocaleString(getLocale());}catch{return '';}};
import {explorerCopy as L} from '../i18n/explorers-r316-copy.js';
const eventVisual=record=>{
  for(const raw of [record?.banner_url,record?.poster_url]){
    try{const u=new URL(String(raw||''));if(u.protocol==='https:'&&u.hostname==='poggsobhtutbuagjiydc.supabase.co'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/storage\/v1\/object\/public\/(kombax-public-media|club-public-media)\/[a-z0-9/_.-]+\.(webp|png|jpe?g)$/i.test(u.pathname))return u.href;}catch{}
  }
  return '';
};
const addEventVisual=(mount,record)=>{
 const src=eventVisual(record);if(!mount||!src)return;
 const image=document.createElement('img');image.src=src;image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';image.addEventListener('error',()=>image.remove(),{once:true});mount.append(image);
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
 if(!host||!['social','events'].includes(kind))return;const events=kind==='events',copy=L(),entry=publicEntryCopy(getLocale()),rpc=events?'app_kx_public_events_explorer_r316':'app_kx_public_social_explorer_r316';let page=0,seq=0,detailSeq=0,query='',type='',retry=false;const pageSize=events?18:PUBLIC_SOCIAL_PREVIEW_LIMIT;
 host.innerHTML=`<div class="kombax-showcase-page kx-public-showcase" data-public-explorer="${kind}">${brandHero({area:events?'events':'social',headline:events?copy.events:copy.social,accent:copy.public,body:events?entry.events:entry.social})}<section><h2>${esc(events?copy.public:entry.socialPreview)}</h2>${events?`<form class="kx-public-shop-search"><label>${esc(copy.search)}<input type="search" maxlength="100"></label><label>${esc(copy.type)}<select><option value="">${esc(copy.all)}</option><option value="open">Open</option><option value="torneo">Torneo</option><option value="velada">Velada</option><option value="seminario">Seminario</option><option value="campeonato">Campeonato</option></select></label><button class="btn btn-primary">${esc(copy.search)}</button></form>`:''}<p role="status" data-explorer-status></p><div class="showcase-grid" data-explorer-results></div><button type="button" class="btn btn-ghost" data-explorer-more hidden>${esc(copy.more)}</button></section>${publicEntryMarkup({area:kind,signedIn:Boolean(getSession()?.id)})}${getSession()?.id?`<button type="button" class="btn btn-primary" data-explorer-continue>${esc(events?copy.continue:copy.socialGo)}</button>`:''}</div>`;
 bindPublicEntry(host,{onAccount:mode=>onAuthenticate(null,mode),onProfile});host.querySelector('[data-explorer-continue]')?.addEventListener('click',()=>engage(null));
 const status=host.querySelector('[data-explorer-status]'),results=host.querySelector('[data-explorer-results]'),more=host.querySelector('[data-explorer-more]');const active=()=>host.isConnected&&results.isConnected;
 const args=(id=null,offset=0)=>({p_id:id,p_limit:pageSize,p_offset:offset,...(events?{p_query:id?'':query,p_type:id?'':type}:{})});const read=async(id,offset)=>{let rows;if(events){try{rows=await api.publicRpc('app_kx_public_event_visuals_r335',args(id,offset));}catch(error){if(!/PGRST202|42883|could not find the function|does not exist/i.test([error?.code,error?.message].join(' ')))throw error;rows=await api.publicRpc(rpc,args(id,offset));}}else rows=await api.publicRpc(rpc,args(id,offset));return Array.isArray(rows)?rows.filter(r=>uuid.test(r?.id)):[];};
 const dateCopy=publicEventDateCopy(getLocale());
 const eventDateStatus=r=>new Date(r.start_at).getTime()>=Date.now()?dateCopy[0]:dateCopy[1];
 const engage=id=>{onSelect(id);const s=getSession();if(!s?.id||s.platform_legal_required||s.birth_date_required||s.support_mode)return onAuthenticate(id);return onContinue(id);};
 async function detail(id){if(!uuid.test(id)||!active())return;onSelect(id);const generation=++detailSeq;let record;try{record=(await read(id,0))[0];}catch{}if(!active()||generation!==detailSeq)return;if(!record){status.textContent=copy.removed;return;}const title=events?record.name:record.title,body=events?`<div class="kx-guest-social-media" data-event-visual></div><p>${esc(record.city||'')} · ${esc(date(record.start_at))}</p><p class="page-kicker">${esc(eventDateStatus(record))}</p><p>${esc(record.venue||'')}</p><p>${esc(record.description||record.summary||'')}</p>`:`<p>${esc(record.caption||'')}</p><div data-explorer-media></div>`;const label=getSession()?.id?(events?copy.continue:copy.socialGo):copy.account;const {wrap}=openDetail({title:String(title||''),body,actions:`<button type="button" class="btn btn-primary" data-explorer-engage>${esc(label)}</button>`});wrap.querySelector('[data-explorer-engage]').onclick=()=>engage(id);if(events)addEventVisual(wrap.querySelector('[data-event-visual]'),record);else addMedia(wrap.querySelector('[data-explorer-media]'),record,copy);}
 function renderRows(rows){for(const r of rows){const article=document.createElement('article');article.className='card showcase-product-card kx-guest-explorer-card';const h=document.createElement('h3');h.textContent=String(events?r.name:r.title||'');const p=document.createElement('p');p.textContent=events?[eventDateStatus(r),r.city,date(r.start_at),r.kind].filter(Boolean).join(' · '):String(r.caption||'');const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=events?copy.open:copy.media;b.onclick=()=>void detail(r.id);if(events&&eventVisual(r)){const media=document.createElement('div');media.className='kx-guest-social-media';addEventVisual(media,r);article.append(media);}else if(!events&&['photo','video'].includes(r.kind)){const media=document.createElement('div');media.className='kx-guest-social-media';addMedia(media,r,copy);article.append(media);}article.append(h,p,b);results.append(article);}}
 async function load(reset=true){const generation=++seq;if(reset){detailSeq++;page=0;results.replaceChildren();}retry=false;status.textContent=copy.loading;more.hidden=true;try{const rows=await read(null,page*pageSize);if(!active()||generation!==seq)return;renderRows(events?rows:rows.slice(0,PUBLIC_SOCIAL_PREVIEW_LIMIT));status.textContent=!rows.length&&!results.children.length?(events?copy.empty:entry.socialEmpty):'';more.hidden=!events||rows.length!==pageSize;page++;}catch{if(active()&&generation===seq){retry=true;status.textContent=copy.error;more.hidden=false;more.textContent=copy.error;}}}
 more.onclick=()=>{more.textContent=copy.more;void load(retry&&page===0);};host.querySelector('form')?.addEventListener('submit',e=>{e.preventDefault();query=e.target.querySelector('input').value;type=e.target.querySelector('select').value;void load(true);});await load();if(uuid.test(selection||''))await detail(selection);
}



