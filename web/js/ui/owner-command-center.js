import {ownerAnalyticsVisualCopy as AV} from '../i18n/owner-analytics-visual-copy.js';
import {ownerCommandCenterCopy as C} from '../i18n/owner-command-center-copy.js';
import {esc} from '../core/utils.js';
import {icon} from './icons.js';
import {t} from '../i18n/index.js';
import {ownerModularCopy as M} from '../i18n/owner-modular-copy.js';
export const ownerHqUrl='https://kombax-hq-workspace.infomoufit.chatgpt.site';
const groups=Object.freeze({
 overview:['owner-summary','owner-alerts','owner-pilot','owner-pilot-requests'],
 identities:['owner-clubs','owner-organizations'],
 people:['owner-identities','owner-accounts'],
 verification:['owner-verifications','owner-event-compliance','owner-professional-credentials','owner-sport-id','owner-club-card-guardians','owner-market-verifications'],
 business:['owner-capabilities','owner-plan-bonuses','owner-commercial','owner-event-publication','owner-showcase'],
 finance:['owner-finance','owner-plan-requests'],
 intelligence:['owner-analytics','owner-ai-economy','owner-help-learning','owner-agents'],
 operations:['owner-operations','owner-contracts','owner-team','owner-qa-review','owner-work-center','owner-support-entity','owner-reports','owner-privacy','owner-readiness','owner-audit','owner-technical']
});
const groupIcons={overview:'activity',identities:'users',people:'user',verification:'shieldCheck',business:'wallet',finance:'wallet',intelligence:'sparkles',operations:'shieldCheck'};
const descriptions={identities:'organizationsDesc',people:'peopleDesc',verification:'verificationDesc',business:'businessDesc',finance:'financeDesc'};
const activeBySession=new WeakMap(),mounts=new WeakMap();
// UTC date matches the daily aggregate collector. Unknown is never presented as zero or fresh.
export function ownerAnalyticsFreshness(metrics,now=Date.now()){
 const day=String(metrics?.latest?.metric_date||'');
 const timestamp=/^\d{4}-\d{2}-\d{2}$/.test(day)?Date.parse(day+'T00:00:00Z'):NaN;
 const today=Math.floor(now/86400000)*86400000;
 if(!Number.isFinite(timestamp)||timestamp>today||new Date(timestamp).toISOString().slice(0,10)!==day)return {date:null,stale:true};
 return {date:day,stale:today-timestamp>86400000};
}
export function ownerAnalyticsSeries(daily,key){
 const rows=[];
 for(const raw of Array.isArray(daily)?daily:[]){
  const date=String(raw?.metric_date||'');
  const at=/^\d{4}-\d{2}-\d{2}$/.test(date)?Date.parse(date+'T00:00:00Z'):NaN;
  if(!Number.isFinite(at)||new Date(at).toISOString().slice(0,10)!==date)continue;
  const v=raw?.[key],num=(typeof v==='number'||typeof v==='string'&&v.trim())?Number(v):NaN;
  rows.push({date,at,value:Number.isFinite(num)&&num>=0?num:null});
 }
 rows.sort((a,b)=>a.at-b.at);
 const segments=[];let segment=[],previous=null;
 for(const row of rows){
  if(row.value===null||(previous!==null&&row.at-previous>86400000)){if(segment.length)segments.push(segment);segment=[];}
  if(row.value!==null)segment.push(row);
  previous=row.at;
 }
 if(segment.length)segments.push(segment);
 const values=rows.filter(r=>r.value!==null).map(r=>r.value);
 return {rows,segments,max:values.length?Math.max(...values):null};
}
// Local navigation search; never queries entities, documents or permissions.
export function ownerSectionSearch(entries,query){
 if(typeof query!=='string')return [];
 const normalize=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
 const terms=normalize(query.slice(0,120)).split(/\s+/).filter(Boolean);
 if(!terms.length||!Array.isArray(entries))return [];
 return entries.filter(entry=>{
  if(typeof entry?.id!=='string'||typeof entry.label!=='string'||!entry.label.trim())return false;
  const hay=normalize(entry.label+' '+(typeof entry.group==='string'?entry.group:''));
  return terms.every(term=>hay.includes(term));
 });
}
export const ownerGroupForId=id=>Object.keys(groups).find(key=>groups[key].includes(id))||null;
export function ownerHqLink({className='btn btn-ghost',label=C('hqOpen')}={}){return `<a class="${esc(className)}" href="${ownerHqUrl}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${icon('message',{size:17})} ${esc(label)}</a>`;}
export function mountOwnerCommandCenter(box,{session,build,valid=()=>true}={}){
 if(!box?.isConnected||!session?.id||session.platform_admin!==true||!valid())return;
 const hero=document.createElement('section');hero.className='kx-owner-command-hero';
 hero.innerHTML=`<div class="kx-owner-hero-copy"><span>${esc(C('eyebrow'))}</span><h2>${esc(C('title'))}</h2><p>${esc(C('subtitle'))}</p><small>BUILD ${esc(Number.isInteger(Number(build))?String(build):'—')}</small><div class="kx-owner-hero-quick"><button type="button" class="btn btn-ghost" data-owner-analytics-shortcut aria-controls="owner-analytics">${icon('activity',{size:17})} ${esc(C('analyticsShortcut'))}</button><button type="button" class="btn btn-ghost" data-owner-report-shortcut aria-controls="owner-analytics">${icon('clipboard',{size:17})} ${esc(AV('reports'))}</button></div></div><div class="kx-owner-hq-access" data-kx-owner-hq><div class="kx-owner-hq-logo">${icon('message',{size:24})}</div><div><h3>${esc(C('hqTitle'))}</h3><p>${esc(C('hqDesc'))}</p>${ownerHqLink({className:'btn btn-primary'})}<small>${esc(C('privateNote'))}</small></div></div>`;
 const tabs=document.createElement('nav');tabs.className='kx-owner-section-nav';tabs.setAttribute('aria-label',C('quick'));
 tabs.innerHTML=Object.keys(groups).map(key=>`<button type="button" class="kx-owner-section-tab" data-owner-group="${key}" aria-pressed="false">${icon(groupIcons[key],{size:20})}<span><strong>${esc(M(key)||C(key))}</strong><small>${esc(descriptions[key]?M(descriptions[key]):C(key+'Desc'))}</small></span></button>`).join('');
 const legacy=box.querySelector(':scope > .kx-owner-control-nav');if(!legacy)return;
 box.insertBefore(hero,legacy);box.insertBefore(tabs,legacy);
 const sections=[...box.children].filter(el=>el.id&&ownerGroupForId(el.id));
 const selectedByGroup=new Map();
 // Create one compact sub-navigation for all existing sections; never mount a second copy.
 legacy.replaceChildren();
 for(const node of sections){const button=document.createElement('button');button.type='button';button.dataset.ownerJump=node.id;button.textContent=node.querySelector('h3')?.textContent?.trim()|| (node.id==='owner-summary'?M('overview'):node.id==='owner-analytics'?C('analyticsShortcut'):node.id);legacy.append(button);}
 const buttons=[...legacy.querySelectorAll('[data-owner-jump]')];
 const switchGroup=(key,{scroll=false,target=null}={})=>{
  if(!valid()||!groups[key]||!box.isConnected)return false;
  const ids=groups[key].filter(id=>sections.some(node=>node.id===id));if(!ids.length)return false;
  const chosen=ids.includes(target)?target:ids.includes(selectedByGroup.get(key))?selectedByGroup.get(key):ids[0];
  selectedByGroup.set(key,chosen);activeBySession.set(session,key);
  for(const node of sections)node.hidden=node.id!==chosen;
  const first=sections.find(node=>node.id===chosen);if(first?.classList.contains('is-collapsed')){first.classList.remove('is-collapsed');const toggle=first.querySelector('[data-owner-section-toggle]');toggle?.setAttribute('aria-expanded','true');const label=toggle?.querySelector('span');if(label)label.textContent=t('common.actions.close');}
  for(const button of buttons){button.hidden=ownerGroupForId(button.dataset.ownerJump)!==key;button.setAttribute('aria-pressed',String(button.dataset.ownerJump===chosen));}
  legacy.hidden=!buttons.some(button=>!button.hidden);
  for(const button of tabs.querySelectorAll('[data-owner-group]')){button.setAttribute('aria-pressed',String(button.dataset.ownerGroup===key));button.classList.toggle('is-active',button.dataset.ownerGroup===key);}
  box.dispatchEvent(new CustomEvent('kx-owner-page',{detail:{id:chosen}}));
  if(scroll)tabs.scrollIntoView({block:'nearest',behavior:'smooth'});
  return true;
 };
 for(const button of tabs.querySelectorAll('[data-owner-group]'))button.addEventListener('click',()=>switchGroup(button.dataset.ownerGroup,{scroll:true}));
 // Search only actual mounted Owner sections. Recheck context before navigation.
 const searchBox=document.createElement('section');searchBox.className='kx-owner-search';
 const searchLabel=document.createElement('label');searchLabel.textContent=C('sectionSearch');
 const searchInput=document.createElement('input');searchInput.type='search';searchInput.placeholder=C('sectionSearchPlaceholder');searchInput.maxLength=120;searchInput.autocomplete='off';searchInput.spellcheck=false;searchLabel.append(searchInput);
 const searchStatus=document.createElement('p');searchStatus.className='muted';searchStatus.setAttribute('role','status');searchStatus.hidden=true;
 const searchResults=document.createElement('div');searchResults.className='kx-owner-search-results';searchResults.hidden=true;
 searchBox.append(searchLabel,searchStatus,searchResults);box.insertBefore(searchBox,legacy);
 const resetSearch=()=>{searchResults.replaceChildren();searchResults.hidden=true;searchStatus.textContent='';searchStatus.hidden=true;};
 const renderSearch=()=>{
  resetSearch();
  if(!valid()||!box.isConnected||!searchBox.isConnected||!searchInput.value.trim())return;
  const entries=sections.filter(s=>s.isConnected&&s.parentElement===box).map(s=>({id:s.id,label:s.querySelector('h3')?.textContent?.trim()||'',group:M(ownerGroupForId(s.id))||C(ownerGroupForId(s.id))||''}));
  const matches=ownerSectionSearch(entries,searchInput.value);
  if(!matches.length){searchStatus.textContent=C('sectionSearchEmpty');searchStatus.hidden=false;return;}
  for(const entry of matches){
   const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=entry.label;
   b.onclick=()=>{
    if(!valid()||!box.isConnected||!searchBox.isConnected||!b.isConnected||!sections.some(s=>s.id===entry.id&&s.isConnected&&s.parentElement===box))return;
    if(switchGroup(ownerGroupForId(entry.id),{target:entry.id,scroll:true})){searchInput.value='';resetSearch();}
   };
   searchResults.append(b);
  }
  searchResults.hidden=false;
 };
 searchInput.addEventListener('input',renderSearch);
 searchInput.addEventListener('keydown',event=>{if(event.key==='Escape'){searchInput.value='';resetSearch();}else if(event.key==='Enter'&&searchResults.children.length===1){event.preventDefault();searchResults.firstElementChild?.click();}});

 const showAnalytics=(reports=false)=>{if(!switchGroup('intelligence',{target:'owner-analytics'}))return;const section=box.querySelector('#owner-analytics');if(!section)return;const panel=section.querySelector('#kx-owner-analytics-panel');for(const node of [section,panel].filter(Boolean)){node.classList.remove('is-collapsed');const toggle=node.querySelector(':scope > .section-title [data-owner-section-toggle]');toggle?.setAttribute('aria-expanded','true');const label=toggle?.querySelector('span');if(label)label.textContent=t('common.actions.close');}(reports?section.querySelector('.kx-owner-report-index')||section:section).scrollIntoView({block:'start',behavior:'smooth'});};
 hero.querySelector('[data-owner-analytics-shortcut]')?.addEventListener('click',()=>showAnalytics());
 hero.querySelector('[data-owner-report-shortcut]')?.addEventListener('click',()=>showAnalytics(true));
 mounts.set(box,switchGroup);switchGroup(activeBySession.get(session)||'overview');
 return switchGroup;
}
export function revealOwnerGroupForSection(section){const box=section?.closest('#kx-platform-admin-body'),key=ownerGroupForId(section?.id);if(box&&key)mounts.get(box)?.(key,{target:section.id});}
