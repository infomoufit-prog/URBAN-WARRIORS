import {releaseReady} from '../core/release-readiness.js';
import {clubFighterDelegationCopy as D} from '../i18n/club-fighter-delegation-copy.js';
import {esc} from '../core/utils.js';
import {clubCardOnboardingCopy as CO} from '../i18n/club-card-onboarding-copy.js';
export function clubCardOnboardingFields(info){
 if(!info)return [];
 return [{name:'noticeRead',label:CO('noticeRead'),type:'checkbox',required:true,full:true,value:false},
  ...(info.canChoose?[{name:'cardAllow',label:CO('allow'),type:'checkbox',full:true,value:false},{name:'cardPrint',label:CO('print'),type:'checkbox',full:true,value:false}]:[]),...(releaseReady('clubFighterDelegation20220')&&info.mode==='adult'?[{name:'directoryAllow',label:D('allow'),type:'checkbox',full:true,value:false}]:[])];
}
export function mountClubCardOnboardingNotice(form,info,openPrivacy){
 const grid=form?.querySelector('.form-grid');if(!grid||!info)return null;
 const section=document.createElement('section');section.className='field full registration-legal-links kx-card-onboarding';
 section.innerHTML=`<strong>${esc(CO('title'))}</strong><p>${esc(info.notice_text)}</p><div class="row-actions"><button type="button" class="btn btn-ghost btn-sm" data-card-club-privacy>${esc(CO('clubPrivacy'))} · ${esc(info.club_privacy.version)}</button><a href="./privacy.html" target="_blank" rel="noopener noreferrer">${esc(CO('privacyLink'))}</a></div><p>${esc(CO(info.mode==='minor_requires_guardian'?'minor':info.canChoose?info.mode:'unavailable'))}</p>${info.canChoose?`<details><summary>${esc(CO('title'))} · ${esc(info.policy_version)}</summary><p>${esc(info.policy_text)}</p></details><small>${esc(CO('optional'))}</small>`:''}`;
 if(releaseReady('clubFighterDelegation20220')&&info.mode==='adult'){const notice=document.createElement('details');const summary=document.createElement('summary');summary.textContent=D('title');const body=document.createElement('p');body.textContent=D('notice');notice.open=true;notice.append(summary,body);section.append(notice);}
 grid.prepend(section);section.querySelector('[data-card-club-privacy]')?.addEventListener('click',()=>openPrivacy(info.club_privacy));
 const allow=form.elements.cardAllow,print=form.elements.cardPrint;if(allow&&print){print.disabled=true;allow.addEventListener('change',()=>{print.disabled=!allow.checked;if(!allow.checked)print.checked=false;});}
 return section;
}
