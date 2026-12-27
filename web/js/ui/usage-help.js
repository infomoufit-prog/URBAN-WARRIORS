import {assistWorkspaceCopy} from '../i18n/assist-workspace-copy.js';
import {mountWorkspaceTasks} from './assist-workspace-tasks.js';
import {assistAttachmentReviewCopy} from '../i18n/assist-attachment-review-copy.js';
import {attachmentScope,inspectMigrationFiles,migrationAttachmentHandoff,migrationAccept} from '../core/assist-attachments.js';
import {attachmentPreparationCopy,attachmentPreviewCopy,assistModeCopy,assistSuggestionLabel,assistSuggestionKeys,assistAccessCopy as accessCopy,assistProviderUnavailable as providerUnavailable} from '../i18n/assist-guide-privacy-copy.js';
import {assistCreationIntent} from '../core/assist-actions.js';
import {mountAssistCreation} from './assist-actions.js';
import {createAssistGuideMemory,guideAiQuestion,guideAiConsentCopy} from '../core/assist-guide-memory.js';
import {assistBillingIntent} from '../core/assist-billing-docs.js';
import {mountBillingAssist} from './assist-billing-docs.js';
import {assistGroundedCopy as C} from '../i18n/assist-grounded-copy.js';
import {assistReadIntent} from '../core/assist-grounded.js';
import {mountAssistTools} from './assist-grounded-tools.js';
import {state} from '../core/state.js';
import {roleLabel,PERMISSIONS} from '../core/permissions.js';
import {canUseClubChargeShortcut} from '../core/kombax-quick-access.js';
import {identityTypeLabel} from '../core/identity-context.js';
import {accountContextChanged,accountContextKey} from '../core/account-context.js';
import {esc} from '../core/utils.js';
import {getLocale} from '../i18n/index.js';
import {localizeSystemText} from '../i18n/legacy-runtime.js';
import {resolveUsageHelpContext,helpSmallTalk,helpQuestionIntent,helpSafeHistory,helpConversationTopics,helpAudienceAllowed,selectHelpTopics,helpTopicAllowed,usageHelpVisible,usageHelpAiEligible,usageHelpContextKey} from '../core/usage-help-knowledge.js';
import {usageWorkspaceContext,openUsageWorkspaceModule,workspaceIdentityChanged} from './personal-navigation.js';
let helpLocale=getLocale,publicOnly=false,publicRoute='public-directory';
const Mode=i=>assistModeCopy(i,helpLocale());
const A=i=>attachmentPreparationCopy(i,helpLocale());
const L=value=>localizeSystemText(value,helpLocale());
const customerOps=async()=>(await import('../core/repositories.js')).repos.customerOps;
const avatar=new URL('../../assets/assist/assistant-avatar.webp',import.meta.url).href;
const copy=()=>accessCopy[helpLocale().split('-')[0]]||accessCopy.en;
function syncLauncher(){
 if(!root)return;
 const hint=root.querySelector('[data-assist-launcher-hint]');
 const label='Kombax Assist · '+copy()[context.userId?'member':'guest'];
 const title=root?.querySelector('[data-assist-launcher-title]');if(title&&title.textContent!==dockText().help)title.textContent=dockText().help;
 if(hint&&hint.textContent!==label)hint.textContent=label;
 const launcher=root.querySelector('.kx-usage-help-launcher'),dismiss=root.querySelector('[data-assist-dismiss-label]');
 const help=dockText().help,closeLabel=dockText().dismiss;
 launcher?.setAttribute('aria-label',help+' · '+label);launcher?.setAttribute('title',help);
 dismiss?.setAttribute('aria-label',closeLabel);dismiss?.setAttribute('title',closeLabel);
}
import {ASSIST_DOCK_COPY as dockCopy} from '../i18n/r339-release-copy.js';
const dockText=()=>dockCopy[helpLocale().split('-')[0]]||dockCopy.en;
const dockPreference='kombax.assist.dock.v1';
function readDock(){try{return localStorage.getItem(dockPreference)==='left'?'left':'right';}catch{return 'right';}}
let dockSide=readDock();
function syncDock(){if(!root)return;root.dataset.assistSide=dockSide;const toggle=root.querySelector('[data-help-dock]');if(toggle)toggle.textContent=dockText()[dockSide==='left'?'right':'left'];}
function moveDock(){dockSide=dockSide==='left'?'right':'left';try{localStorage.setItem(dockPreference,dockSide);}catch{}syncDock();}
let launcherOrigin=null,replyTimer=0;
// Keep a dismissed invitation quiet across navigation and ordinary reloads.
// v1 also persisted ordinary chat closing as a dismissal. Reset that
// ambiguous legacy value once; only the invitation's own X can dismiss v2.
const launcherDismissKey='kombax.assist.launcher.dismissed.v2';
let launcherDismissed=false;
try{launcherDismissed=sessionStorage.getItem(launcherDismissKey)==='1'||localStorage.getItem(launcherDismissKey)==='1';}catch{}
function dismissLauncher(){launcherDismissed=true;try{sessionStorage.setItem(launcherDismissKey,'1');localStorage.setItem(launcherDismissKey,'1');}catch{}setLauncherLabel(false,{focus:true});}
function restoreLauncher(){launcherDismissed=false;try{sessionStorage.removeItem(launcherDismissKey);localStorage.removeItem(launcherDismissKey);}catch{}setLauncherLabel(true);}

function setLauncherLabel(expanded,{focus=false}={}){
 if(!root)return;
 root.dataset.assistLabel=expanded?'expanded':'collapsed';
 const dismiss=root.querySelector('[data-assist-dismiss-label]'),copy=root.querySelector('.kx-assist-launcher-copy'),launcher=root.querySelector('.kx-usage-help-launcher');
 if(dismiss){dismiss.disabled=!expanded;dismiss.tabIndex=expanded?0:-1;dismiss.setAttribute('aria-hidden',String(!expanded));}
 copy?.setAttribute('aria-hidden',String(!expanded));
 if(focus)launcher?.focus({preventScroll:true});
}
function signalReply(){if(!root||!opened||!question)return;clearTimeout(replyTimer);root.dataset.assistReply='true';const currentRoot=root;replyTimer=setTimeout(()=>{if(root===currentRoot)delete currentRoot.dataset.assistReply;},1150);}
function clearReply(){clearTimeout(replyTimer);if(root)delete root.dataset.assistReply;}
const guideMemory=createAssistGuideMemory();
let aiGuideQuestion='',guideMode='local';
let quotaSeq=0,expandedWorkspace=false,workspaceCleanup=null;
const W=k=>assistWorkspaceCopy(k,helpLocale());
function workspaceTab(tab,{focus=false}={}){const panel=root?.querySelector('#kx-usage-help-panel');if(!panel)return;panel.dataset.helpTab=tab;panel.querySelectorAll('[data-help-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.helpTab===tab)));if(tab==='files'){const attachment=panel.querySelector('[data-help-attachments]');if(attachment&&!attachment.hidden)attachment.open=true;}if(focus||tab==='results')panel.querySelector(`[data-help-tab="${tab}"]`)?.focus({preventScroll:true});if(expandedWorkspace)panel.scrollTop=0;}
function toggleWorkspace(force=!expandedWorkspace){const panel=root?.querySelector('#kx-usage-help-panel');if(!panel)return;expandedWorkspace=force;root.dataset.assistWorkspace=force?'expanded':'compact';const b=panel.querySelector('[data-help-expand]');b.textContent=W(force?'shrink':'expand');b.setAttribute('aria-expanded',String(force));if(!force)workspaceTab('conversation');else{if(!panel.dataset.helpTab)workspaceTab('conversation');panel.scrollIntoView({block:'nearest'});}b.focus({preventScroll:true});}
let installed=false,root=null,context={},key='',epoch=0,opened=false,catalog=null,audienceInfo=null,quota=null,credits=null,ticketId='',question='',pending=null,busy=false,channel='',conversation=[],questionHistory=[],getClubRoutes=()=>[];


async function loadOrgModes(){
 const captured=epoch,snapshot=context;
 const holder=root.querySelector('[data-help-org-modes]');if(!holder)return;
 holder.hidden=true;holder.replaceChildren();
 const attachment=root.querySelector('[data-help-attachments]');if(attachment)attachment.hidden=true;
 const club=snapshot.kind==='club'&&['direccion','coordinacion','secretaria','economia'].includes(snapshot.role);
 const profile=snapshot.kind==='profile'&&['marca','federacion','competidor','profesional'].includes(snapshot.type);
 if(!snapshot.userId||!snapshot.tenantRef||(!club&&!profile))return;
 try{
  const ops=await customerOps();
  if(!sameScope(captured))return;
  const permission=await ops.guideAccess(snapshot.tenantRef);
  if(!opened||!sameScope(captured)||!holder.isConnected||permission?.allowed!==true)return;
  const make=(mode,label,note)=>{
    const button=document.createElement('button');button.type='button';button.className='kx-help-mode btn btn-ghost';button.dataset.helpMode=mode;
    const name=document.createElement('strong');name.textContent=L(label);const description=document.createElement('small');description.textContent=L(note);button.append(name,description);
    button.addEventListener('click',async()=>{
      if(!sameScope(captured))return;
      if(club){close();window.dispatchEvent(new CustomEvent('kx-club-route',{detail:{route:mode==='migration'?'migrations':'assist'}}));return;}
      button.disabled=true;
      try{
        const gateway=await import('../modules/gateway.js');
        if(!sameScope(captured))return;
        close();await gateway.openProfileAssistArea({profileId:snapshot.tenantRef.slice(8),profileType:snapshot.type,mode});
      }finally{if(button.isConnected)button.disabled=false;}
    });
    holder.append(button);
  };
  if(club||(snapshot.modules||[]).includes('assist_management'))make('management','Ayuda de gestión','Especialistas e historial de tu espacio.');
  make('migration',['competidor','profesional'].includes(snapshot.type)?'Preparar documentos':'Importar datos','Prepara y revisa antes de confirmar.');
  holder.hidden=!holder.childElementCount;
  if(attachment&&attachmentScope(state.session,usageWorkspaceContext(),snapshot.tenantRef))attachment.hidden=false;
 }catch{/* La guía básica sigue disponible sin acceso de organización. */}
}

function activeSurface(){const explorer=document.querySelector('[data-public-explorer]')?.dataset.publicExplorer;if(['events','social'].includes(explorer))return explorer;if(document.querySelector('.kx-conversations-page,[data-kx-messaging-view]'))return 'conversations';if(document.querySelector('.kombax-social-page'))return 'social';if(document.querySelector('.kombax-events-page'))return 'kombax-events';if(document.querySelector('.kombax-showcase-page,.kx-public-showcase'))return 'showcase';if(document.querySelector('.fv2-shell'))return 'finance';if(document.querySelector('[data-kombax-view="directory"]'))return 'public-directory';return state.route;}
function current(){if(publicOnly)return resolveUsageHelpContext(state.session,null,publicRoute,true);const initial=Boolean(document.querySelector('[data-kx-usage-help-initial],.kx-type-picker,[data-kombax-view="profiles"],[data-kombax-view="identity-intro"],[data-kombax-view="member-family-intro"]'));return resolveUsageHelpContext(state.session,usageWorkspaceContext(),activeSurface(),initial);}
// Do not cover sensitive credentials or a payment confirmation; normal module help remains available.
function sensitiveOverlay(){return Boolean(document.querySelector('#modal-layer input[type="password"],#modal-layer input[autocomplete="one-time-code"],#modal-layer input[autocomplete^="cc-"],#modal-layer .kx-terminal-pos,#modal-layer [data-kx-pos-result],#modal-layer .kx-social-immersive-modal'))||new URLSearchParams(location.search).has('payment')||new URLSearchParams(location.search).has('payments');}
function syncModalHelp(blocked){
 const modal=document.getElementById('modal-layer'),header=modal?.querySelector('.modal-head');
 const existing=modal?.querySelector('[data-assist-modal-entry]');
 if(blocked||!header){existing?.remove();delete root.dataset.assistInline;return;}
 let row=existing;
 if(!row){row=document.createElement('div');row.className='kx-assist-modal-entry';row.dataset.assistModalEntry='true';const button=document.createElement('button');button.type='button';button.dataset.kxOpenAssist='';button.setAttribute('aria-controls','kx-usage-help-panel');button.setAttribute('aria-expanded','false');const image=document.createElement('img');image.src=avatar;image.alt='';image.width=26;image.height=26;const label=document.createElement('span');button.append(image,label);row.append(button);header.insertAdjacentElement('afterend',row);}
 const label=row.querySelector('span');if(label.textContent!==dockText().help)label.textContent=dockText().help;
 root.dataset.assistInline='true';
}
let modalHost=null;
function sameScope(captured){const next=current();return opened&&captured===epoch&&contextScope(next)===key&&next.route===context.route&&!sensitiveOverlay();}
function contextScope(snapshot){return usageHelpContextKey(snapshot)+'|'+accountContextKey(state.session);}
function resetInteraction(){
 workspaceCleanup?.();workspaceCleanup=null;expandedWorkspace=false;if(root)delete root.dataset.assistWorkspace;
 opened=false;clearReply();launcherOrigin?.setAttribute('aria-expanded','false');launcherOrigin=null;epoch++;quotaSeq++;audienceInfo=null;quota=null;credits=null;channel='';conversation=[];questionHistory=[];ticketId='';question='';pending=null;busy=false;aiGuideQuestion='';guideMode='local';
 const panel=root?.querySelector('#kx-usage-help-panel');if(panel){panel.hidden=true;panel.replaceChildren();delete panel.dataset.helpEpoch;}
}
function syncPlacement(){
 const authenticated=Boolean(context.userId)&&!publicOnly;
 const main=document.querySelector('#app #main-view'),personal=document.querySelector('#app .kx-personal-content'),app=document.getElementById('app');
 // The finance dialog is the actual help host, not a second floating overlay.
 const activeModal=authenticated&&!sensitiveOverlay()?document.querySelector('#modal-layer .modal'):null;
 if(modalHost!==activeModal&&opened)resetInteraction();
 modalHost=activeModal||null;
 const financeModal=activeModal&&main?.querySelector('.fv2-workspace-nav');
 const host=activeModal||(authenticated?(main?.parentElement||personal||app):document.body);
 root.dataset.assistAuthenticated=String(authenticated);
 if(financeModal)root.dataset.financeModal='true';else delete root.dataset.financeModal;
 if(activeModal)root.dataset.assistModal='true';else delete root.dataset.assistModal;
 if(host&&root.parentElement!==host){
   if(activeModal){const header=activeModal.querySelector('.modal-head');if(header)header.insertAdjacentElement('afterend',root);else activeModal.prepend(root);}
   else if(authenticated&&main&&main.parentElement===host)host.insertBefore(root,main);
   else if(authenticated&&personal===host&&personal.firstElementChild)host.insertBefore(root,personal.firstElementChild.nextSibling);
   else host.appendChild(root);
 }
}
function sync(force=false){
 const next=current(),nextKey=contextScope(next),routeChanged=context.route!==next.route,identityChanged=nextKey!==key;context=next;
 if(identityChanged||routeChanged||force){guideMemory.sync(next);key=nextKey;resetInteraction();if(identityChanged||force)migrationAttachmentHandoff.clear();}
 if(!usageHelpVisible(context))resetInteraction();
 if(!root)mount();
 syncPlacement();
 if(routeChanged||identityChanged)setLauncherLabel(!launcherDismissed);
 const blocked=!usageHelpVisible(context)||sensitiveOverlay();root.hidden=blocked;syncModalHelp(blocked);root.dataset.assistSurface=String(context.route||"");if(root.hidden&&opened){resetInteraction();}else if(routeChanged&&opened&&!question&&!busy)suggest();
 syncLauncher();syncDock();setAvatarState();
 if(!opened){root.querySelector('#kx-usage-help-panel').hidden=true;root.querySelector('.kx-usage-help-launcher').setAttribute('aria-expanded','false');}
}
function setAvatarState(){if(root)root.dataset.assistState=opened?(busy?'thinking':'open'):'idle';}
function mount(){
 root=document.createElement('div');root.id='kx-usage-help-root';root.className='kx-usage-help';setAvatarState();
 root.innerHTML=`<div class="kx-assist-launcher-shell"><button type="button" class="kx-usage-help-launcher" aria-controls="kx-usage-help-panel" aria-expanded="false"><span class="kx-assist-orbit" aria-hidden="true"><img src="${avatar}" alt="" decoding="async" width="44" height="44"></span><span class="kx-assist-launcher-copy"><strong data-assist-launcher-title></strong><small data-assist-launcher-hint></small></span></button><button type="button" class="kx-assist-dismiss-label" data-assist-dismiss-label aria-label="${esc(dockText().dismiss)}">×</button></div><section id="kx-usage-help-panel" class="kx-usage-help-panel" role="dialog" aria-modal="false" aria-label="${esc(L('Ayuda KOMBAX'))}" hidden></section>`;
 document.body.appendChild(root);setLauncherLabel(!launcherDismissed);
 root.querySelector('[data-assist-dismiss-label]').addEventListener('click',dismissLauncher);
 root.querySelector('.kx-usage-help-launcher').addEventListener('click',()=>{if(opened){close();return;}if(launcherDismissed)restoreLauncher();open(root.querySelector('.kx-usage-help-launcher'));});
 if(opened)renderPanel();
}
function close(){if(expandedWorkspace)toggleWorkspace(false);workspaceCleanup?.();workspaceCleanup=null;setLauncherLabel(!launcherDismissed);if(busy){const origin=launcherOrigin;resetInteraction();launcherOrigin=origin;}opened=false;clearReply();setAvatarState();root.querySelector('#kx-usage-help-panel').hidden=true;const button=root.querySelector('.kx-usage-help-launcher');button.setAttribute('aria-expanded','false');launcherOrigin?.setAttribute('aria-expanded','false');(launcherOrigin?.isConnected&&launcherOrigin.getClientRects().length?launcherOrigin:button).focus();launcherOrigin=null;}
async function open(origin){sync();if(!usageHelpVisible(context)||root.hidden)return;if(origin){launcherOrigin?.setAttribute('aria-expanded','false');launcherOrigin=origin;origin.setAttribute('aria-expanded','true');}opened=true;setAvatarState();const panel=root.querySelector('#kx-usage-help-panel');if(panel.dataset.helpEpoch!==String(epoch))renderPanel();else {panel.hidden=false;mountFullTasks(panel);}root.querySelector('.kx-usage-help-launcher').setAttribute('aria-expanded','true');const captured=epoch;quotaLine();panel.scrollIntoView({block:'nearest'});root.querySelector("#kx-help-question")?.focus({preventScroll:true});
 try{if(!catalog)catalog=await loadGuideCatalog();if(sameScope(captured)){suggest();root.querySelector('#kx-help-question')?.focus({preventScroll:true});}}catch{if(sameScope(captured))message(L('No se pudo cargar la guía. Puedes contactar con Soporte.'),'assistant');}
 loadQuota();loadOrgModes();
}
function renderPanel(){
 const panel=root?.querySelector('#kx-usage-help-panel');if(!panel)return;
 workspaceCleanup?.();workspaceCleanup=null;panel.dataset.helpEpoch=String(epoch);panel.hidden=false;panel.dataset.helpTab='conversation';panel.innerHTML=`<header><span class="kx-assist-orbit" aria-hidden="true"><img src="${avatar}" alt="" decoding="async" width="44" height="44"></span><div><strong>KOMBAX Assist</strong><div class="kx-help-identity-chips"><small data-user-content>${esc(context.name||'KOMBAX')}</small>${context.role?`<small>${esc(roleLabel(context.role))}</small>`:context.type&&context.type!=='club'?`<small>${esc(L(identityTypeLabel[context.type]||context.type))}</small>`:''}</div></div><button type="button" class="btn btn-ghost btn-sm kx-help-expand" data-help-expand aria-expanded="false">${esc(W('expand'))}</button><button type="button" class="icon-btn" data-help-close aria-label="${esc(L('Cerrar'))}">×</button></header><div class="kx-help-workspace-nav" role="group" aria-label="${esc(W('intro'))}">${['conversation','tasks','files','results'].map(tab=>`<button type="button" data-help-tab="${tab}" aria-pressed="${tab==='conversation'}" class="btn btn-ghost">${esc(W(tab))}</button>`).join('')}</div><div class="kx-help-workspace-info"><strong>${esc(W('intro'))}</strong><p>${esc(W('tasksIntro'))}</p></div><p class="kx-help-provider">${esc(copy()[context.userId?'memberNote':'publicNote'])}</p><div class="kx-help-mode-selector" data-help-response-modes role="group" aria-label="${esc(Mode(5))}" ${context.userId?'':'hidden'}><button type="button" class="btn btn-ghost btn-sm" data-help-response-local aria-pressed="true">${esc(Mode(0))}</button><button type="button" class="btn btn-ghost btn-sm" data-help-response-ai aria-pressed="false" disabled>${esc(Mode(1))}</button><small data-help-mode-description>${esc(Mode(3))}</small></div><div class="kx-help-org-modes" data-help-org-modes hidden></div><details data-help-attachments class="kx-help-attachments" hidden><summary>${esc(A(0))}</summary><p>${esc(A(1))}</p><small>${esc(A(2))}</small><label class="kx-help-file-picker">${esc(A(3))}<input data-help-files type="file" multiple accept="${migrationAccept}"></label><p data-help-file-status role="status"></p><ul data-help-file-list></ul><div class="kx-help-file-actions"><button type="button" class="btn btn-primary" data-help-file-prepare disabled>${esc(A(4))}</button><button type="button" class="btn btn-ghost" data-help-file-clear>${esc(A(5))}</button></div><small>${esc(A(14))}</small></details><div data-workspace-files-note class="kx-help-workspace-tab"><p>${esc(W('filesIntro'))}</p><p data-workspace-file-unavailable>${esc(W('unavailable'))}</p></div><section data-workspace-tasks class="kx-help-workspace-tab"></section><section data-workspace-results class="kx-help-workspace-tab"></section><div class="kx-help-thread" role="log" aria-live="polite" aria-relevant="additions"></div><p class="kx-help-status" data-help-status role="status" aria-live="polite" hidden></p><div class="kx-help-suggestions"></div><form data-help-composer><label for="kx-help-question">${esc(L('Escribe tu pregunta'))}</label><textarea id="kx-help-question" rows="2" maxlength="1500" enterkeyhint="send" aria-describedby="kx-help-keyboard" required placeholder="${esc(L('Por ejemplo: ¿qué es una cuota?'))}"></textarea><small id="kx-help-keyboard">${esc(L('Enter para enviar · Mayús+Enter para otra línea'))}</small><small class="kx-help-followup-hint">${esc(L('¿Te falta algo? Dime qué parte necesitas aclarar o escribe «necesito más ayuda».'))}</small><div class="kx-help-composer-actions"><button type="submit" class="btn btn-primary">${esc(L('Enviar'))}</button></div></form><footer><button type="button" data-help-new>${esc(L('Nueva conversación'))}</button><button type="button" class="kx-help-dock-action" data-help-dock></button><a href="mailto:soporte@kombax.es">${esc(L('Contactar con Soporte'))}</a></footer>`;
 bindHelpAttachments(panel);
 panel.querySelector('[data-help-expand]').onclick=()=>toggleWorkspace();panel.querySelectorAll('[data-help-tab]').forEach(b=>b.onclick=()=>workspaceTab(b.dataset.helpTab));mountFullTasks(panel);if(expandedWorkspace)toggleWorkspace(true);
 panel.querySelector('[data-help-response-local]').onclick=()=>{if(!busy){guideMode='local';quotaLine();}};
 panel.querySelector('[data-help-response-ai]').onclick=()=>{if(!busy&&canUseAi()){guideMode='ai';quotaLine();}};
 panel.querySelector('[data-help-dock]').addEventListener('click',moveDock);syncDock();
 panel.querySelector('[data-help-close]').addEventListener('click',close);panel.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close();}};
 panel.querySelector('#kx-help-question').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229){event.preventDefault();if(!busy)panel.querySelector('[data-help-composer]').requestSubmit();}});
 panel.querySelector('[data-help-composer]').addEventListener('submit',e=>{e.preventDefault();answer();});
 panel.querySelector('[data-help-new]').addEventListener('click',()=>{if(busy)return;ticketId='';pending=null;question='';conversation=[];questionHistory=[];aiGuideQuestion='';guideMode='local';guideMemory.forget(context);renderPanel();suggest();quotaLine();loadOrgModes();});
 message(L('Hola. ¿Qué te gustaría saber sobre KOMBAX?'),'assistant');suggest();quotaLine();
}
function mountFullTasks(panel){
 workspaceCleanup?.();const captured=epoch;workspaceCleanup=mountWorkspaceTasks({target:panel.querySelector('[data-workspace-tasks]'),results:panel.querySelector('[data-workspace-results]'),locale:helpLocale(),isCurrent:()=>sameScope(captured)&&!publicOnly&&!context.initial,enabled:!publicOnly&&!context.initial,onTab:workspaceTab,close,clubRoutes:getClubRoutes});
}
function bindHelpAttachments(panel){
 const input=panel.querySelector('[data-help-files]'),prepare=panel.querySelector('[data-help-file-prepare]'),status=panel.querySelector('[data-help-file-status]'),list=panel.querySelector('[data-help-file-list]'),clear=panel.querySelector('[data-help-file-clear]');
 if(!input)return;let checked=null,revision=0;
 const attachedScope=()=>attachmentScope(state.session,usageWorkspaceContext(),context.tenantRef);
 const currentScope=attachedScope(),captured=epoch;
 const current=()=>panel.isConnected&&opened&&sameScope(captured)&&currentScope&&attachedScope()===currentScope;
 clear.onclick=()=>{revision++;checked=null;input.value='';prepare.disabled=true;list.replaceChildren();status.textContent='';};
 input.onchange=async()=>{const rev=++revision;checked=null;prepare.disabled=true;list.replaceChildren();status.textContent='';
  const inspect=await inspectMigrationFiles(input.files,{localReview:true});if(rev!==revision||!current())return;
  if(!inspect.ok){status.textContent=A({format:7,size:8,count:9}[inspect.reason]||7);return;}
  checked=inspect;for(const row of inspect.rows){const li=document.createElement('li');li.textContent=row.name+' · '+Math.ceil(row.size/1024)+' KB';li.dataset.userContent='';if(row.summary){const info=document.createElement('small');const P=i=>attachmentPreviewCopy(i,helpLocale());const summary=row.summary;info.textContent=[A(18)+': '+summary.rows,summary.duplicates===null?'':P(0)+': '+summary.duplicates,summary.missingNames===null?'':P(1)+': '+summary.missingNames,!summary.studentColumns?P(2):'',P(3)].filter(Boolean).join(' · ');li.append(info);}if(row.localReview){const review=document.createElement('small');review.textContent=assistAttachmentReviewCopy(row.localReview.reason,helpLocale());li.append(review);}list.append(li);}status.textContent=A(6);prepare.disabled=false;
 };
 prepare.onclick=async()=>{if(!current()||!checked)return;prepare.disabled=true;const snapshot=context;const ref=snapshot.tenantRef;
  try{const permission=await (await customerOps()).guideAccess(ref);if(!current()||permission?.allowed!==true)throw Error('KX_ATTACH_DENIED');
   if(!migrationAttachmentHandoff.put(currentScope,checked))throw Error('KX_ATTACH_DENIED');
   clear.click();close();
   if(snapshot.kind==='club')window.dispatchEvent(new CustomEvent('kx-club-route',{detail:{route:'migrations'}}));
   else{const gateway=await import('../modules/gateway.js');if(attachedScope()!==currentScope)throw Error('KX_ATTACH_DENIED');await gateway.openProfileAssistArea({profileId:ref.slice(8),profileType:snapshot.type,mode:'migration'});}
  }catch{migrationAttachmentHandoff.clear();if(current()){status.textContent=A(10);prepare.disabled=!checked;}}
 };
}
function message(text,role='assistant',html=''){
 if(role==='assistant')signalReply();else if(role==='user')clearReply();
 conversation=helpSafeHistory([...conversation,{role,content:String(text)}]);
 const thread=root.querySelector('.kx-help-thread'),article=document.createElement('article');article.className=`kx-help-message ${role}`;
 article.innerHTML=`<small>${esc(role==='user'?L('Tú'):L('Ayuda KOMBAX'))}</small><div>${esc(text)}</div>${html}`;thread.appendChild(article);thread.scrollTop=thread.scrollHeight;return article;
}
function clubSuggestions(role){
 if(['alumno','familia'].includes(role))return ['Mis clases','Mis cuotas','Comunicaciones del club'];
 const actions=[];
 if(PERMISSIONS.session.includes(role))actions.push('Crear una sesión');
 if(PERMISSIONS.member.includes(role))actions.push('Añadir un alumno');
 if(canUseClubChargeShortcut(state.session))actions.push('Registrar un cargo');
 if(role==='economia')actions.push('Conciliar pagos','Consultar facturas de proveedor');
 if(PERMISSIONS.attendance.includes(role))actions.push('Pasar asistencia');
 if(PERMISSIONS.communication.includes(role))actions.push(assistSuggestionKeys.createNotice);
 actions.push(assistSuggestionKeys.permissions,'Descubrir eventos');
 return actions.slice(0,3);
}
function suggest(){
 if(!catalog)return;
 const queries=["events","event-workspace","kombax-events"].includes(context.route)?["Descubrir eventos","Crear una cuenta","Recuperar contraseña"]:context.route==="social"?["Explorar Social","Crear una cuenta","Recuperar contraseña"]:context.route==="showcase"?["Explorar Showcase","Crear una cuenta","Recuperar contraseña"]:context.kind==="public"&&context.route==="public-directory"?["Explorar Kombax","Crear una cuenta","Recuperar contraseña"]:context.route==='conversations'?['Canales de mensajería','Grupos y avisos','Consultas de Showcase']:context.kind==='club'?clubSuggestions(context.role):context.kind==='profile'?(['marca','federacion'].includes(context.type)?['Editar foto y banner','Activar servicios','Showcase y vendedor']:context.type==='competidor'?['Editar foto y banner','Disponibilidad','Descubrir eventos']:context.type==='profesional'?['Editar foto y banner','Acreditaciones','Activar servicios']:['Editar foto y banner','Explorar Social','Descubrir eventos']):context.userId?['Crear una identidad','Explorar Social','Descubrir eventos']:['Crear una cuenta','Recuperar contraseña','Seleccionar identidad'];
 const box=root.querySelector('.kx-help-suggestions');box.hidden=Boolean(question);box.innerHTML=queries.map(q=>`<button type="button" class="btn btn-ghost btn-sm" data-help-query="${esc(q)}">${esc(assistSuggestionLabel(q,helpLocale())||L(q))}</button>`).join('');
 box.querySelectorAll('[data-help-query]').forEach(button=>button.addEventListener('click',()=>{root.querySelector('#kx-help-question').value=button.dataset.helpQuery;answer();}));
}
function guideAction(topic){
 if(!helpTopicAllowed(topic,context))return false;
 if(context.kind==='club')return topic.route&&getClubRoutes().includes(topic.route);
 return context.kind==='profile'&&topic.module&&(context.modules||[]).includes(topic.module);
}
function showTopic(topic){
 if(!sameScope(epoch)||!helpAudienceAllowed(topic,audienceContext()))return;
 const allowed=guideAction(topic),steps=(topic.steps||[]).map(step=>`<li>${esc(L(step))}</li>`).join('');
 const rules=(topic.rules||[]).length?`<details class="kx-help-notes"><summary>${esc(L('Detalles que conviene revisar'))}</summary><ul>${topic.rules.map(rule=>`<li>${esc(L(rule))}</li>`).join('')}</ul></details>`:'';
 const article=message(L(topic.title),'assistant',`<ol data-guide-full>${steps}</ol><div data-guide-tutorial hidden></div><button type="button" class="btn btn-ghost btn-sm" data-guide-mode>${esc(L('Guiarme paso a paso'))}</button>${!helpTopicAllowed(topic,context)?`<p>${esc(L('Esta función requiere otro rol. Consulta con la administración.'))}</p>`:''}${rules}${allowed?`<button type="button" class="btn btn-ghost btn-sm" data-help-open="${esc(topic.id)}">${esc(L('Ir a esa pantalla'))}</button>`:''}`);
 let guided=false,step=0;
 const mode=article.querySelector('[data-guide-mode]'),tutorial=article.querySelector('[data-guide-tutorial]'),full=article.querySelector('[data-guide-full]');
 const draw=()=>{full.hidden=guided;tutorial.hidden=!guided;mode.textContent=L(guided?'Ver guía completa':'Guiarme paso a paso');if(!guided)return;tutorial.innerHTML=`<small>${esc(L('Paso'))} ${step+1} ${esc(L('de'))} ${topic.steps.length}</small><p>${esc(L(topic.steps[step]))}</p><div><button type="button" class="btn btn-ghost btn-sm" data-guide-prev ${step===0?'disabled':''}>${esc(L('Anterior'))}</button><button type="button" class="btn btn-ghost btn-sm" data-guide-next ${step===topic.steps.length-1?'disabled':''}>${esc(L('Siguiente'))}</button></div>`;tutorial.querySelector('[data-guide-prev]').onclick=()=>{step=Math.max(0,step-1);draw()};tutorial.querySelector('[data-guide-next]').onclick=()=>{step=Math.min(topic.steps.length-1,step+1);draw()};};
 mode.addEventListener('click',()=>{guided=!guided;draw();});
 const button=[...root.querySelectorAll(`[data-help-open="${topic.id}"]`)].at(-1);button?.addEventListener('click',()=>{if(!sameScope(epoch)||!helpAudienceAllowed(topic,audienceContext())||!guideAction(topic))return;close();if(context.kind==='club')window.dispatchEvent(new CustomEvent('kx-club-route',{detail:{route:topic.route}}));else Promise.resolve(openUsageWorkspaceModule(topic.module)).catch(()=>message(L('No he podido abrir esa pantalla. Puedes acceder desde el menú de tu espacio.')));});
}
function showChoices(topics){
 if(!topics.length)return;
 const article=root.querySelector('.kx-help-thread article:last-child');
 article.insertAdjacentHTML('beforeend',`<details class="kx-help-related"><summary>${esc(L('Otras opciones relacionadas'))}</summary><div class="kx-help-choices">${topics.slice(0,3).map(topic=>`<button type="button" class="btn btn-ghost btn-sm" data-help-topic="${esc(topic.id)}">${esc(L(topic.title))}</button>`).join('')}</div></details>`);
 article.querySelectorAll('[data-help-topic]').forEach(button=>button.addEventListener('click',()=>{const topic=topics.find(x=>x.id===button.dataset.helpTopic);if(!topic||busy||!sameScope(epoch)||!helpAudienceAllowed(topic,audienceContext()))return;question=topic.title;message(L(topic.title),'user');showTopic(topic);quotaLine();}));
}
function confirmedAudience(a){
 if(!a||a.userId!==context.userId||a.kind!==context.kind)return null;
 if(context.kind==='club'&&(a.type!==context.type||a.role!==context.role))return null;
 if(context.kind==='profile'&&(a.type!==context.type||a.role!=='todos'))return null;
 return {paid:a.paid===true,premium:a.paid===true&&a.premium===true,verified:a.verified===true};
}
function audienceContext(){return {...context,paid:audienceInfo?.paid===true,premium:audienceInfo?.premium===true,verified:context.kind==='profile'?context.verified===true&&audienceInfo?.verified===true:audienceInfo?.verified===true};}
function relatedGuide(article,topics){
 const topic=topics.find(t=>helpAudienceAllowed(t,audienceContext()));if(!topic)return;
 const button=document.createElement('button');button.type='button';button.className='btn btn-ghost btn-sm';button.textContent=L('Ver guía relacionada');
 button.addEventListener('click',()=>{if(busy||!sameScope(epoch)||!helpAudienceAllowed(topic,audienceContext()))return;button.disabled=true;showTopic(topic);});article.appendChild(button);
}
function localReply(text,topics){
 const intent=helpQuestionIntent(text);let topic=topics[0];
 if(!topic){message(L('Cuéntame un poco más sobre tu duda para poder orientarte.'));return;}
 const detail=selectHelpTopics((topic.explanations||[]).map(x=>({...topic,title:x.title,keywords:x.keywords,concept:x.meaning,steps:x.steps,rules:[...(topic.rules||[]),...x.checks]})),text,audienceContext(),1)[0];
 if(detail)topic=detail;
 if(intent==='procedure'){showTopic(topic);return;}
 const explanation=intent==='purpose'?(topic.purpose||topic.concept):topic.concept;
 const reply=message(explanation?L(explanation):L('La guía recoge la información disponible sobre esta función. Puedes abrirla aquí para revisarla.'));
 relatedGuide(reply,[topic,...topics.slice(1)]);
}
async function loadGuideCatalog(){
 let response=await fetch(new URL('../../assets/guides/usage-help-master-r278.json?v=r278',import.meta.url));
 if(!response.ok)response=await fetch(new URL('../../assets/guides/usage-help-r272.json?v=r275-natural',import.meta.url));
 if(!response.ok)throw Error('guide_unavailable');return (await response.json()).guides;
}
async function answer(){
 sync();if(busy||!opened||root.hidden)return;const input=root.querySelector('#kx-help-question'),text=String(input?.value||'').trim().slice(0,1500);if(!text)return;
 const captured=epoch;questionHistory=helpSafeHistory(conversation);question=text;message(question,'user');input.value='';root.querySelector('.kx-help-suggestions').hidden=true;busy=true;quotaLine();
 try{
  await new Promise(resolve=>requestAnimationFrame(resolve));if(!sameScope(captured))return;
  const billingIntent=assistBillingIntent(question);
  if(billingIntent){if(sameScope(captured)){const article=message(C('localRead'));mountBillingAssist(article,context.tenantRef,{intent:billingIntent});}return;}
  const creationIntent=assistCreationIntent(question);
  if(creationIntent){if(sameScope(captured)){const article=message(C('localRead'));mountAssistCreation(article,context.tenantRef,{intent:creationIntent,request:question});}return;}
  const readIntent=context.userId?assistReadIntent(question):'';
  if(readIntent){if(sameScope(captured)){const article=message(C('localRead'));mountAssistTools(article,context.tenantRef,{intent:readIntent,question,identityLabel:context.name});}return;}
  const greeting=helpSmallTalk(question);if(greeting){if(sameScope(captured))message(L(greeting));return;}
  // Resolve entitlement before choosing AI or guide. A catalog hit no longer bypasses conversation.
  if(context.userId)await loadQuota();if(!sameScope(captured))return;
  if(!catalog){try{catalog=await loadGuideCatalog();}catch{}}
  if(!sameScope(captured))return;
  const audience=audienceContext();
  const remembered=guideMemory.recall(context,catalog||[],audience);
  const hintHistory=questionHistory.length?questionHistory:remembered?[{role:'user',content:remembered.title}]:[];
  const topics=helpConversationTopics(catalog||[],question,audience,hintHistory,4);
  if(topics[0])guideMemory.remember(context,topics[0],catalog||[],audience);
  aiGuideQuestion=guideAiQuestion(topics[0],catalog||[],audience,helpQuestionIntent(question),helpLocale());
  busy=false;quotaLine();
  if(guideMode==='ai'&&canUseAi()&&aiGuideQuestion&&window.confirm([guideAiConsentCopy(helpLocale(),channel==='paid'),aiGuideQuestion].join('\n\n'))){const answered=await askAi({quiet:true});if(!sameScope(captured)||answered)return;}
  localReply(question,topics);
 }catch{if(sameScope(captured))message(L('No he podido consultar la información ahora. Tu pregunta sigue aquí; puedes intentarlo de nuevo.'));}
 finally{if(sameScope(captured)){busy=false;quotaLine();}}
}
async function loadQuota(){
 if(publicOnly||!opened||!context.userId||state.session?.support_mode||state.session?.platform_legal_required||state.session?.birth_date_required)return;
 const ref=context.tenantRef,captured=epoch,sequence=++quotaSeq;
 const live=()=>sameScope(captured)&&sequence===quotaSeq;
 audienceInfo=null;quota=null;credits=null;channel='';quotaLine();
 try{
  const ops=await customerOps();if(!live())return;
  if(usageHelpAiEligible(context)){
   const feature=await ops.usageHelpStatus(ref);if(!live())return;
   if(feature?.usage_help!=='r272')throw Error('usage_help_unavailable');
   // The server's entitlement is independent of whether a provider key exists.
   audienceInfo=confirmedAudience(feature.audience);
   if(audienceInfo?.paid===true){
    if(feature.ai_configured!==true||feature.ai_allowed!==true)throw Error('usage_help_unavailable');
    const [a,c]=await Promise.all([ops.allowance(ref),ops.aiCredits(ref)]);if(!live())return;
    channel='paid';quota={...a};credits=c;quotaLine();return;
   }
  }
  const free=await ops.freeHelpStatus(ref);if(!live())return;
  if(free?.version==='r274')audienceInfo=confirmedAudience(free.audience);
  channel='free';quota=free?.version==='r274'&&free.configured===true&&audienceInfo?.paid===false?{allowance_remaining:free.remaining}:{unavailable:true};credits=null;quotaLine();
 }catch{if(live()){quota={unavailable:true};credits=null;channel='';quotaLine();}}
}
function canUseAi(){
 const remaining=Number(quota?.allowance_remaining),available=Number(credits?.available);
 return !publicOnly&&sameScope(epoch)&&Boolean(context.userId)&&!state.session?.support_mode&&!state.session?.platform_legal_required&&!state.session?.birth_date_required&&Boolean(audienceInfo)&&Boolean(quota)&&!quota.unavailable&&(channel==='free'?remaining>0:channel==='paid'&&credits?.trial!==true&&(Boolean(ticketId)||remaining>0)&&available>0);
}
function quotaLine(){
 if(!root||!opened)return;
 setAvatarState();
 const available=Number(credits?.available);
 const status=root.querySelector('[data-help-status]');status.hidden=!busy;status.textContent=busy?L('Preparando respuesta…'):'';root.querySelector('.kx-help-thread').setAttribute('aria-busy',String(busy));

 let balance=root.querySelector('[data-help-balance]');
 if(channel==='paid'&&credits&&Number.isFinite(available)){
  if(!balance){balance=document.createElement('details');balance.dataset.helpBalance='';balance.className='kx-help-notes';root.querySelector('footer').before(balance);}
  const expanded=balance.open,monthly=Number(credits.plan_total);
  balance.innerHTML=`<summary>${esc(L('Créditos del mes'))}: ${esc(String(available))} ${esc(L('disponibles'))}</summary><p>${Number.isFinite(monthly)?`${esc(L('Asignación mensual'))}: ${esc(String(monthly))}. `:''}${esc(L('Saldo compartido entre Ayuda, Assist y Migrations de este espacio.'))}</p>`;balance.open=expanded;
 }else balance?.remove();

 const local=root.querySelector('[data-help-response-local]'),ai=root.querySelector('[data-help-response-ai]'),modeDescription=root.querySelector('[data-help-mode-description]');
 if(local&&ai&&modeDescription){const allowed=canUseAi();if(!allowed&&!busy)guideMode='local';local.disabled=busy;ai.disabled=busy||!allowed;local.setAttribute('aria-pressed',String(guideMode==='local'));ai.setAttribute('aria-pressed',String(guideMode==='ai'));ai.textContent=Mode(channel==='free'?2:1);modeDescription.textContent=quota?.unavailable?(providerUnavailable[helpLocale().split('-')[0]]||providerUnavailable.en):Mode(guideMode==='ai'?4:3);}
 root.querySelector('[data-help-composer] button[type="submit"]').disabled=busy;root.querySelector('[data-help-new]').disabled=busy;
}
async function askAi({quiet=false}={}){
 if(busy||!question||!aiGuideQuestion||!context.userId)return;
 if(!canUseAi())return false;
 const captured=epoch,ref=context.tenantRef,requestQuestion=aiGuideQuestion;busy=true;quotaLine();
 try{
  const ops=await customerOps();if(!sameScope(captured))return;
  if(!pending||pending.question!==requestQuestion)pending={question:requestQuestion,id:crypto.randomUUID()};
  if(channel==='free'){
   const response=await ops.freeHelpChat(requestQuestion,pending.id,ref,[]);
   if(!sameScope(captured))return;const reply=message(response.message||L('No hay respuesta disponible. Contacta con Soporte.'));relatedGuide(reply,helpConversationTopics(catalog||[],requestQuestion,audienceContext(),questionHistory,2));pending=null;await loadQuota();return true;
  }
  if(channel!=='paid')return;
  if(!ticketId){const created=await ops.createTicket({category:'MANAGEMENT',subject:'Ayuda KOMBAX',module:'assist',tenant_ref:ref});if(!sameScope(captured))return;ticketId=created.ticket_id;if(!ticketId)throw Error('case_unavailable');}
  if(!pending||pending.question!==requestQuestion)pending={question:requestQuestion,id:crypto.randomUUID()};
  const response=await ops.chat(ticketId,requestQuestion,'usage',pending.id,[]);
  if(!sameScope(captured))return;const reply=message(response.message||L('No hay respuesta disponible. Contacta con Soporte.'));relatedGuide(reply,helpConversationTopics(catalog||[],requestQuestion,audienceContext(),questionHistory,2));pending=null;await loadQuota();return true;
 }catch(error){if(sameScope(captured)){if(error?.status===502||(error?.status===409&&error.message==='turn_retry_required'))pending=null;if(!quiet)message(L('Ahora mismo no puedo ampliar la respuesta. Puedes seguir con la guía, volver a intentarlo o escribir a Soporte. Tu pregunta sigue aquí.'));}}
 finally{if(sameScope(captured)){busy=false;quotaLine();}}
}
export function installUsageHelp({clubRoutes=()=>[],locale=getLocale,publicOnly:guestOnly=false,publicSurface:surface='public-directory'}={}){
 if(installed)return;installed=true;getClubRoutes=clubRoutes;helpLocale=locale;publicOnly=guestOnly;publicRoute=["public-directory","event-workspace","legal"].includes(surface)?surface:"public-directory";
 const start=()=>{sync();const observer=new MutationObserver(records=>{if(records.every(r=>r.target.closest?.('#kx-usage-help-root')))return;requestAnimationFrame(()=>sync());});const app=document.getElementById('app');if(app)observer.observe(document.body,{childList:true,subtree:true});document.addEventListener('click',event=>{const trigger=event.target.closest?.('[data-kx-open-assist]');if(trigger)void open(trigger).then(()=>{if(opened&&trigger.hasAttribute('data-kx-expand-assist'))toggleWorkspace(true);});});window.addEventListener('hashchange',()=>requestAnimationFrame(()=>sync()));window.addEventListener(accountContextChanged,()=>sync(true));window.addEventListener(workspaceIdentityChanged,()=>sync(true));window.addEventListener('kombax:localechange',()=>{if(opened){renderPanel();loadOrgModes();}syncLauncher();if(root)syncModalHelp(root.hidden);});};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}
