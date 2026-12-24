import {releaseBuildLabel} from '../core/release-build-label.js';
import {maskContactEmail} from '../core/admin-display-privacy.js';
import {esc} from '../core/utils.js';
import {workspaceContextKind} from '../core/workspace-access.js';
import {roleLabel} from '../core/permissions.js';
import {getLocale,t} from '../i18n/index.js';
import {icon} from './icons.js';

import {workspaceCopy,workspaceTypeMeta,accountCenterCopy} from '../i18n/r283-workspace-copy.js';
export {workspaceCopy};
const isEs=()=>getLocale().startsWith('es');
const familyRoles=new Set(['familia','alumno']);
const lookupGroup=x=>x.kind==='personal'?'account':({club_management:'clubs',organization_profile:'marks',personal_profile:'people',family:'family',member:'members'})[workspaceContextKind(x)]||'people';
const groups=['account','people','members','family','clubs','marks'];
export function workspaceGroupTargets(targets=[]){
 const by=new Map(groups.map(key=>[key,[]]));
 for(const [index,x] of targets.entries())by.get(lookupGroup(x)).push({index,target:x});
 const collator=new Intl.Collator(getLocale(),{sensitivity:'base'});
 return [...by].map(([key,rows])=>[key,rows.sort((a,b)=>collator.compare(a.target.name||'',b.target.name||'')||a.index-b.index)]).filter(([,rows])=>rows.length);
}
export function workspaceCardsHtml(targets=[],{selected=null,selectedCopy='last',compact=false}={}){
 const grouped=workspaceGroupTargets(targets);
 return grouped.map(([group,rows])=>{
 const title=`<span>${esc(group==='account'?accountCenterCopy('account'):workspaceCopy(group))} <small>${rows.length}</small></span>`;
 const open=grouped.length===1||rows.some(x=>x.target.key===selected);
 const top=compact?`<details class="kx-space-group kx-space-group-compact"${open?' open':''}><summary>${title}${icon('chevronDown',{size:16})}</summary>`:`<section class="kx-space-group"><h3>${title}</h3>`;
 return `${top}<div class="kx-space-card-grid">${rows.map(({index,target:x})=>{
 const meta=workspaceTypeMeta(x.type);
 const role=x.kind==='personal'?workspaceCopy('free'):x.kind==='club'?(x.role?roleLabel(x.role):workspaceCopy('roleClub')):x.type==='club'?workspaceCopy('profileClub'):meta[isEs()?0:1];
 const glyph=x.kind==='personal'?'user':x.kind==='club'?(familyRoles.has(x.role)?'users':'dojo'):x.type==='club'?'dojo':meta[2];
 const current=selected===x.key;
 return `<button type="button" class="kx-space-card" data-workspace-target="${index}" data-space-tone="${esc(x.kind==='club'?(familyRoles.has(x.role)?'family':'club'):x.type)}" ${current&&selectedCopy==='active'?'aria-current="true"':''}><span class="kx-space-icon" aria-hidden="true">${icon(glyph,{size:23})}</span><span class="kx-space-label"><strong>${esc(x.name||role)}</strong><small>${esc(role)}</small>${current?`<em>${esc(workspaceCopy(selectedCopy))}</em>`:''}</span><span aria-hidden="true" class="kx-space-arrow">${icon('chevronRight',{size:17})}</span></button>`;
 }).join('')}</div>${compact?'</details>':'</section>'}`;}).join('');
}
// The neutral account is a private navigation context, never a public profile or grant.
export function withPersonalWorkspace(targets=[]){
 return [{key:'personal',kind:'personal',type:'espectador',name:accountCenterCopy('personalActivity')},...targets.filter(x=>x.key!=='personal')];
}
export function workspaceOwnerHtml(account={}){
 const label=[account.nombre,account.apellidos].filter(Boolean).join(' ').trim()||maskContactEmail(account.email)||accountCenterCopy('account');
 return `<p class="kx-space-account-owner"><strong>${esc(accountCenterCopy('account'))}</strong> · ${esc(label)}${releaseBuildLabel()?` <small class="kx-release-build">${esc(releaseBuildLabel())}</small>`:''}</p>`;
}
export function workspaceOverviewHtml({targets=[],selected=null,unavailable=false,account={}}={}){
 return `<section class="kx-space-overview" aria-labelledby="kx-space-title"><header><div><h2 id="kx-space-title">${esc(workspaceCopy('title'))}</h2><p>${esc(workspaceCopy('lead'))}</p>${workspaceOwnerHtml(account)}</div><div class="kx-space-quick"><button type="button" class="btn btn-ghost btn-sm" data-kx-space-discover>${icon('search',{size:16})} ${esc(workspaceCopy('discover'))}</button><button type="button" class="btn btn-ghost btn-sm" data-kx-space-manage>${esc(workspaceCopy('manage'))}</button></div></header>${workspaceCardsHtml(targets,{selected,selectedCopy:'active',compact:true})||`<p class="kx-space-empty">${esc(workspaceCopy('none'))}</p>`}${unavailable?`<p class="kx-space-empty" role="status">${esc(workspaceCopy('unavailable'))}</p>`:''}<p data-workspace-open-error role="alert" hidden></p></section>`;
}
export function bindWorkspaceOverview(root,targets,onSelect,formatError){
 if(!root)return;
 const buttons=[...root.querySelectorAll('[data-workspace-target]')];
 buttons.forEach(button=>button.onclick=async()=>{
  const selected=targets[Number(button.dataset.workspaceTarget)];
  if(button.disabled||!selected)return;
  const error=root.querySelector('[data-workspace-open-error]');if(error)error.hidden=true;
  buttons.forEach(b=>b.disabled=true);root.setAttribute('aria-busy','true');
  try{await onSelect(selected);}
  catch(e){if(error){error.textContent=formatError(e);error.hidden=false;}button.focus();}
  finally{if(root.isConnected){buttons.forEach(b=>b.disabled=false);root.removeAttribute('aria-busy');}}
 });
}
