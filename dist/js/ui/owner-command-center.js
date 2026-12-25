import {ownerCommandCenterCopy as C} from '../i18n/owner-command-center-copy.js';
import {esc} from '../core/utils.js';
import {icon} from './icons.js';
import {t} from '../i18n/index.js';
export const ownerHqUrl='https://kombax-hq-workspace.infomoufit.chatgpt.site';
const groups=Object.freeze({
 overview:['owner-summary','owner-alerts','owner-pilot','owner-pilot-requests'],
 identities:['owner-clubs','owner-identities','owner-verifications','owner-professional-credentials','owner-sport-id','owner-club-card-guardians','owner-market-verifications'],
 business:['owner-showcase','owner-commercial','owner-plan-requests','owner-event-publication'],
 intelligence:['owner-analytics','owner-ai-economy','owner-help-learning','owner-agents'],
 operations:['owner-operations','owner-support-entity','owner-reports','owner-privacy','owner-readiness','owner-audit','owner-technical']
});
const groupIcons={overview:'activity',identities:'users',business:'wallet',intelligence:'sparkles',operations:'shieldCheck'};
const activeBySession=new WeakMap(),mounts=new WeakMap();
export const ownerGroupForId=id=>Object.keys(groups).find(key=>groups[key].includes(id))||null;
export function ownerHqLink({className='btn btn-ghost',label=C('hqOpen')}={}){return `<a class="${esc(className)}" href="${ownerHqUrl}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${icon('message',{size:17})} ${esc(label)}</a>`;}
export function mountOwnerCommandCenter(box,{session,build,valid=()=>true}={}){
 if(!box?.isConnected||!session?.id||session.platform_admin!==true||!valid())return;
 const hero=document.createElement('section');hero.className='kx-owner-command-hero';
 hero.innerHTML=`<div class="kx-owner-hero-copy"><span>${esc(C('eyebrow'))}</span><h2>${esc(C('title'))}</h2><p>${esc(C('subtitle'))}</p><small>BUILD ${esc(Number.isInteger(Number(build))?String(build):'—')}</small></div><div class="kx-owner-hq-access" data-kx-owner-hq><div class="kx-owner-hq-logo">${icon('message',{size:24})}</div><div><h3>${esc(C('hqTitle'))}</h3><p>${esc(C('hqDesc'))}</p>${ownerHqLink({className:'btn btn-primary'})}<small>${esc(C('privateNote'))}</small></div></div>`;
 const tabs=document.createElement('nav');tabs.className='kx-owner-section-nav';tabs.setAttribute('aria-label',C('quick'));
 tabs.innerHTML=Object.keys(groups).map(key=>`<button type="button" class="kx-owner-section-tab" data-owner-group="${key}" aria-pressed="false">${icon(groupIcons[key],{size:20})}<span><strong>${esc(C(key))}</strong><small>${esc(C(key+'Desc'))}</small></span></button>`).join('');
 const legacy=box.querySelector(':scope > .kx-owner-control-nav');if(!legacy)return;
 box.insertBefore(hero,legacy);box.insertBefore(tabs,legacy);
 const sections=[...box.children].filter(el=>el.id&&ownerGroupForId(el.id));
 const buttons=[...legacy.querySelectorAll('[data-owner-jump]')];
 const switchGroup=(key,{scroll=false}={})=>{
  if(!valid()||!groups[key]||!box.isConnected)return false;
  activeBySession.set(session,key);
  for(const node of sections)node.hidden=ownerGroupForId(node.id)!==key;
  const first=sections.find(node=>!node.hidden&&node.classList.contains('kx-platform-section'));if(first?.classList.contains('is-collapsed')){first.classList.remove('is-collapsed');const toggle=first.querySelector('[data-owner-section-toggle]');toggle?.setAttribute('aria-expanded','true');const label=toggle?.querySelector('span');if(label)label.textContent=t('common.actions.close');}
  for(const button of buttons)button.hidden=ownerGroupForId(button.dataset.ownerJump)!==key;
  legacy.hidden=!buttons.some(button=>!button.hidden);
  for(const button of tabs.querySelectorAll('[data-owner-group]')){button.setAttribute('aria-pressed',String(button.dataset.ownerGroup===key));button.classList.toggle('is-active',button.dataset.ownerGroup===key);}
  if(scroll)tabs.scrollIntoView({block:'nearest',behavior:'smooth'});
  return true;
 };
 for(const button of tabs.querySelectorAll('[data-owner-group]'))button.addEventListener('click',()=>switchGroup(button.dataset.ownerGroup,{scroll:true}));
 mounts.set(box,switchGroup);switchGroup(activeBySession.get(session)||'overview');
 return switchGroup;
}
export function revealOwnerGroupForSection(section){const box=section?.closest('#kx-platform-admin-body'),key=ownerGroupForId(section?.id);if(box&&key)mounts.get(box)?.(key);}
