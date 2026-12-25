import {assistActionCopy as C} from '../i18n/assist-actions-copy.js';
import {creationScope,sameCreationScope} from '../core/assist-actions.js';
import {accountContextChanged} from '../core/account-context.js';
import {state} from '../core/state.js';
import {roleLabel} from '../core/permissions.js';
import {usageWorkspaceContext,workspaceIdentityChanged} from './personal-navigation.js';
import {esc} from '../core/utils.js';
import {toast} from './components.js';

export function mountAssistCreation(target,tenantRef,{intent,request='',scopeSource=()=>state.session,workspaceSource=usageWorkspaceContext,openFormRoute=null}={}){
 const section=document.createElement('section');section.className='card kx-assist-creation';target.append(section);
 const kind=intent?.kind;
 if(intent?.blocked||!kind){section.textContent=C('blocked');return section;}
 const scope=creationScope(scopeSource(),tenantRef,kind,workspaceSource());
 if(!scope){section.textContent=C('denied');return section;}
 section.innerHTML=`<strong>${esc(C('preview'))} · ${esc(C(kind))}</strong><p><b>${esc(C('identity'))}</b>: <span data-user-content>${esc(scope.name)}</span> · ${esc(roleLabel(scope.role))}</p><p><b>${esc(C('request'))}</b>: <span data-user-content>${esc(String(request).slice(0,4000))}</span></p><p>${esc(C(kind+'Info'))}</p><p>${esc(C('local'))}. ${esc(C('manual'))}</p><div class="row-actions"><button type="button" class="btn btn-primary" data-assist-create-open>${esc(C('open'))}</button><button type="button" class="btn btn-ghost" data-assist-create-cancel>${esc(C('cancel'))}</button></div><p data-assist-create-status role="status" hidden></p>`;
 let invalid=false;
 const same=()=>!invalid&&sameCreationScope(scope,creationScope(scopeSource(),tenantRef,kind,workspaceSource()));
 const current=()=>section.isConnected&&same();
 const cleanup=()=>{clearInterval(timer);window.removeEventListener(accountContextChanged,revoke);window.removeEventListener(workspaceIdentityChanged,revoke);};
 const revoke=()=>{invalid=true;cleanup();section.replaceChildren();section.textContent=C('changed');};
 const timer=setInterval(()=>{if(!current())revoke();},300);window.addEventListener(accountContextChanged,revoke);window.addEventListener(workspaceIdentityChanged,revoke);
 section.querySelector('[data-assist-create-cancel]').onclick=()=>{revoke();section.textContent=C('cancel');};
 const open=section.querySelector('[data-assist-create-open]');
 open.onclick=async()=>{
  if(!current()){revoke();return;}open.disabled=true;cleanup(); // The preview is about to leave the chat; route and form check the same actor again.
  const status=section.querySelector('[data-assist-create-status]');
  try{
   const handler=openFormRoute||((expected)=>import('../app.js').then(m=>m.navigateAssistCreation(expected)));
   if(!same())throw Error('KX_ASSIST_CONTEXT_CHANGED');
   const opened=await handler(scope);
   if(!opened){if(section.isConnected){status.hidden=false;status.textContent=C('unavailable');}else toast(C('unavailable'),'warning');}
  }catch{if(section.isConnected){status.hidden=false;status.textContent=C('unavailable');}else toast(C('unavailable'),'warning');}
  // A new attempt requires a new preview: never replay a stale draft route.
  invalid=true;
 };
 return section;
}
