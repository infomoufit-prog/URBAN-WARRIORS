import {inlineAnalysisBatch,createInlineFileAnalysis} from '../core/assist-inline-file-analysis.js';
import {inlineFileCopy} from '../i18n/assist-inline-file-copy.js';
import {classifyAssistRequest,managementEntitlement,isReportPreviewRequest,isPlatformBillingQuestion} from '../core/assist-request-routing.js';
import {assistRoutingCopy} from '../i18n/assist-routing-copy.js';
import {assistWorkspaceCopy} from '../i18n/assist-workspace-copy.js';
import {mountWorkspaceTasks,workspaceTaskAvailable,workspaceTaskSuggestion,workspaceTaskIdAvailable} from './assist-workspace-tasks.js';
import {assistAttachmentReviewCopy} from '../i18n/assist-attachment-review-copy.js';
import {attachmentScope,inspectMigrationFiles,migrationAttachmentHandoff,migrationAccept} from '../core/assist-attachments.js';
import {attachmentPreparationCopy,attachmentPreviewCopy,assistSuggestionLabel,assistSuggestionKeys,assistAccessCopy as accessCopy} from '../i18n/assist-guide-privacy-copy.js';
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
const R=k=>assistRoutingCopy(k,helpLocale());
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
let managementTicketId='',managementOffer=null,managementRevision=0,reportDisposers=[],freeGuideMode=false,freeGuideAvailable=false,freeRemaining=0;
let quotaSeq=0,workspaceCleanup=null,workspaceArticle=null;
const W=k=>assistWorkspaceCopy(k,helpLocale());
function clearInlineTasks(){workspaceCleanup?.();workspaceCleanup=null;workspaceArticle?.remove();workspaceArticle=null;const panel=root?.querySelector('#kx-usage-help-panel');if(panel){delete panel.dataset.helpInlineActive;panel.querySelector('[data-help-tasks]')?.setAttribute('aria-expanded','false');}}
function scrollInline(thread,node){const panel=root?.querySelector('#kx-usage-help-panel');if(panel)panel.scrollTop=0;if(!thread||!node)return;requestAnimationFrame(()=>{if(node.isConnected)thread.scrollTop+=node.getBoundingClientRect().top-thread.getBoundingClientRect().top;});}
function showInlineTasks(question='',workflowId=null){
 if(publicOnly||context.initial||!context.userId||!sameScope(epoch))return false;
 const requested=question?workspaceTaskSuggestion(question,helpLocale()):workflowId;if(question&&!requested||workflowId&&!workspaceTaskIdAvailable(workflowId,helpLocale()))return false;
 if(workspaceCleanup&&workspaceArticle?.isConnected){if(question&&!workspaceCleanup.suggest?.(question)||workflowId&&!workspaceCleanup.selectId?.(workflowId))return false;scrollInline(root.querySelector('.kx-help-thread'),workspaceArticle);return true;}
 const captured=epoch,thread=root.querySelector('.kx-help-thread'),panel=root.querySelector('#kx-usage-help-panel');clearInlineTasks();panel.dataset.helpInlineActive='true';panel.querySelector('[data-help-tasks]')?.setAttribute('aria-expanded','true');
 const article=document.createElement('article');article.className='kx-help-message assistant kx-assist-inline-task';article.dataset.helpInlineTask='';
 const target=document.createElement('section'),results=document.createElement('section');target.dataset.workspaceTasks='';results.dataset.workspaceResults='';results.hidden=true;article.append(target,results);thread.append(article);workspaceArticle=article;
 workspaceCleanup=mountWorkspaceTasks({target,results,locale:helpLocale(),isCurrent:()=>sameScope(captured),onTab:stage=>{if(!sameScope(captured))return;results.hidden=stage!=='results';if(stage==='results')scrollInline(thread,results);else scrollInline(thread,article);},close,clubRoutes:getClubRoutes,onOpenNative:(id)=>id==='club.student.create'?showNativeInlineForm('student'):false});
 if(question&&!workspaceCleanup.suggest(question)||workflowId&&!workspaceCleanup.selectId?.(workflowId)){clearInlineTasks();return false;}
 scrollInline(thread,article);return true;
}
let installed=false,root=null,context={},key='',epoch=0,opened=false,catalog=null,audienceInfo=null,question='',busy=false,conversation=[],questionHistory=[],getClubRoutes=()=>[];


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
 clearPendingManagement();clearReports();managementTicketId='';freeGuideMode=false;freeGuideAvailable=false;clearInlineTasks();opened=false;clearReply();launcherOrigin?.setAttribute('aria-expanded','false');launcherOrigin=null;epoch++;quotaSeq++;audienceInfo=null;conversation=[];questionHistory=[];question='';busy=false;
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
function close(){freeGuideMode=false;clearPendingManagement();clearReports();clearInlineTasks();setLauncherLabel(!launcherDismissed);if(busy){const origin=launcherOrigin;resetInteraction();launcherOrigin=origin;}opened=false;clearReply();setAvatarState();root.querySelector('#kx-usage-help-panel').hidden=true;const button=root.querySelector('.kx-usage-help-launcher');button.setAttribute('aria-expanded','false');launcherOrigin?.setAttribute('aria-expanded','false');(launcherOrigin?.isConnected&&launcherOrigin.getClientRects().length?launcherOrigin:button).focus();launcherOrigin=null;}
async function open(origin){sync();if(!usageHelpVisible(context)||root.hidden)return;if(origin){launcherOrigin?.setAttribute('aria-expanded','false');launcherOrigin=origin;origin.setAttribute('aria-expanded','true');}opened=true;setAvatarState();const panel=root.querySelector('#kx-usage-help-panel');if(panel.dataset.helpEpoch!==String(epoch))renderPanel();else panel.hidden=false;root.querySelector('.kx-usage-help-launcher').setAttribute('aria-expanded','true');const captured=epoch;quotaLine();panel.scrollIntoView({block:'nearest'});root.querySelector("#kx-help-question")?.focus({preventScroll:true});
 try{if(!catalog)catalog=await loadGuideCatalog();if(sameScope(captured)){suggest();root.querySelector('#kx-help-question')?.focus({preventScroll:true});}}catch{if(sameScope(captured))message(L('No se pudo cargar la guía. Puedes contactar con Soporte.'),'assistant');}
 loadQuota();loadOrgModes();
}
function renderPanel(){
 const panel=root?.querySelector('#kx-usage-help-panel');if(!panel)return;
 clearPendingManagement();clearReports();clearInlineTasks();panel.dataset.helpEpoch=String(epoch);panel.hidden=false;panel.innerHTML=`<header><span class="kx-assist-orbit" aria-hidden="true"><img src="${avatar}" alt="" decoding="async" width="44" height="44"></span><div><strong>KOMBAX Assist</strong><div class="kx-help-identity-chips"><small data-user-content>${esc(context.name||'KOMBAX')}</small>${context.role?`<small>${esc(roleLabel(context.role))}</small>`:context.type&&context.type!=='club'?`<small>${esc(L(identityTypeLabel[context.type]||context.type))}</small>`:''}</div></div><button type="button" class="icon-btn" data-help-close aria-label="${esc(L('Cerrar'))}">×</button></header><p class="kx-help-provider">${esc(copy()[context.userId?'memberNote':'publicNote'])}</p><div class="kx-help-mode-selector" data-help-response-modes role="group" aria-label="${esc(R('modeNote'))}" ${context.userId?'':'hidden'}><button type="button" class="btn btn-ghost btn-sm" data-help-response-local aria-pressed="true">${esc(R('freeLabel'))}</button><button type="button" class="btn btn-ghost btn-sm" data-help-response-ai aria-pressed="false" disabled>${esc(R('freeAiLabel'))}</button><button type="button" class="btn btn-ghost btn-sm" data-help-management-mode aria-pressed="false">${esc(R('managementLabel'))}</button><small data-help-mode-description>${esc(R('modeNote'))}</small></div><div class="kx-help-org-modes" data-help-org-modes hidden></div><details data-help-attachments class="kx-help-attachments" hidden><summary>${esc(A(0))}</summary><p>${esc(A(1))}</p><small>${esc(A(2))}</small><label class="kx-help-file-picker">${esc(A(3))}<input data-help-files type="file" multiple accept="${migrationAccept}"></label><p data-help-file-status role="status"></p><ul data-help-file-list></ul><div class="kx-help-file-actions"><button type="button" class="btn btn-primary" data-help-file-prepare disabled>${esc(A(4))}</button><button type="button" class="btn btn-ghost" data-help-file-clear>${esc(A(5))}</button></div><small>${esc(A(14))}</small></details><div class="kx-help-thread" role="log" aria-live="polite" aria-relevant="additions"></div><p class="kx-help-status" data-help-status role="status" aria-live="polite" hidden></p><div class="kx-help-suggestions"></div><form data-help-composer><label for="kx-help-question">${esc(L('Escribe tu pregunta'))}</label><textarea id="kx-help-question" rows="2" maxlength="1500" enterkeyhint="send" aria-describedby="kx-help-keyboard" required placeholder="${esc(L('Por ejemplo: ¿qué es una cuota?'))}"></textarea><small id="kx-help-keyboard">${esc(L('Enter para enviar · Mayús+Enter para otra línea'))}</small><small class="kx-help-followup-hint">${esc(L('¿Te falta algo? Dime qué parte necesitas aclarar o escribe «necesito más ayuda».'))}</small><div class="kx-help-composer-actions"><button type="submit" class="btn btn-primary">${esc(L('Enviar'))}</button></div></form><footer><button type="button" data-help-tasks aria-expanded="false" hidden>${esc(W('tasks'))}</button><button type="button" data-help-new>${esc(L('Nueva conversación'))}</button><button type="button" class="kx-help-dock-action" data-help-dock></button><a href="mailto:soporte@kombax.es">${esc(L('Contactar con Soporte'))}</a></footer>`;
 bindHelpAttachments(panel);const taskButton=panel.querySelector('[data-help-tasks]');taskButton.hidden=publicOnly||context.initial||!context.userId||!workspaceTaskAvailable(helpLocale());taskButton.onclick=()=>{if(workspaceArticle?.isConnected)clearInlineTasks();else showInlineTasks();};
 panel.querySelector('[data-help-response-local]').onclick=()=>{if(!busy){freeGuideMode=false;clearPendingManagement();quotaLine();panel.querySelector('#kx-help-question')?.focus();}};
 panel.querySelector('[data-help-response-ai]').onclick=()=>{if(!busy&&freeGuideAvailable){freeGuideMode=true;quotaLine();panel.querySelector('#kx-help-question')?.focus();}};
 panel.querySelector('[data-help-management-mode]').onclick=()=>{if(!busy){freeGuideMode=false;const input=panel.querySelector('#kx-help-question');if(input?.value.trim()){const text=input.value.trim().slice(0,1500);if(classifyAssistRequest(text)==='information'){panel.querySelector('[data-help-composer]').requestSubmit();return;}question=text;message(text,'user');input.value='';clearPendingManagement();void routeManagementRequest(text);}else{message(R('modeNote'));input?.focus();}}};
 panel.querySelector('[data-help-dock]').addEventListener('click',moveDock);syncDock();
 panel.querySelector('[data-help-close]').addEventListener('click',close);panel.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close();}};
 panel.querySelector('#kx-help-question').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229){event.preventDefault();if(!busy)panel.querySelector('[data-help-composer]').requestSubmit();}});
 panel.querySelector('[data-help-composer]').addEventListener('submit',e=>{e.preventDefault();answer();});
 panel.querySelector('[data-help-new]').addEventListener('click',()=>{if(busy)return;question='';conversation=[];questionHistory=[];managementTicketId='';freeGuideMode=false;clearPendingManagement();guideMemory.forget(context);renderPanel();suggest();quotaLine();loadOrgModes();});
 message(L('Hola. ¿Qué te gustaría saber sobre KOMBAX?'),'assistant');suggest();quotaLine();
}
function bindHelpAttachments(panel){
 const input=panel.querySelector('[data-help-files]'),prepare=panel.querySelector('[data-help-file-prepare]'),status=panel.querySelector('[data-help-file-status]'),list=panel.querySelector('[data-help-file-list]'),clear=panel.querySelector('[data-help-file-clear]');
 if(!input)return;let checked=null,revision=0,controller=null,working=false,reviewRunning=false;
 const attachedScope=()=>attachmentScope(state.session,usageWorkspaceContext(),context.tenantRef);
 const currentScope=attachedScope(),captured=epoch,snapshot=context;
 const current=()=>panel.isConnected&&opened&&sameScope(captured)&&currentScope&&attachedScope()===currentScope;
 const F=k=>inlineFileCopy(k,helpLocale());const reason=e=>['scope','configuration','permission','credits','allowance'].includes(e?.message)?R(e.message):F(e?.message==='unsupported'?'unsupported':e?.message==='changed'?'changed':'partial');
 const button=(key,data)=>{const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.dataset[data]='true';b.textContent=F(key);b.hidden=true;return b;};
 const stage=button('stage','helpFileStageInline'),analyze=button('analyze','helpFileAnalyzeInline'),review=button('review','helpFileReviewInline');prepare.after(stage,analyze,review);
 const details=input.closest('details');
 const setWorking=value=>{working=value;busy=value;input.disabled=value||Boolean(controller?.hasTicket());clear.disabled=input.disabled;prepare.disabled=value||Boolean(controller?.hasTicket())||!checked;stage.disabled=prepare.disabled;analyze.disabled=value;review.disabled=value;if(current())quotaLine();};
 const clearLocal=()=>{revision++;checked=null;input.value='';prepare.disabled=true;list.replaceChildren();status.textContent='';stage.hidden=true;analyze.hidden=review.hidden=true;controller=null;};
 clear.onclick=()=>{if(!working&&!controller?.hasTicket())clearLocal();};
 input.onchange=async()=>{if(working||controller?.hasTicket())return;const rev=++revision;checked=null;prepare.disabled=true;stage.hidden=true;analyze.hidden=review.hidden=true;controller=null;list.replaceChildren();status.textContent='';
  const inspect=await inspectMigrationFiles(input.files,{localReview:true});if(rev!==revision||!current())return;
  if(!inspect.ok){status.textContent=A({format:7,size:8,count:9}[inspect.reason]||7);return;}
  checked=inspect;for(const row of inspect.rows){const li=document.createElement('li');li.textContent=row.name+' · '+Math.ceil(row.size/1024)+' KB';li.dataset.userContent='';if(row.summary){const info=document.createElement('small');const P=i=>attachmentPreviewCopy(i,helpLocale());const summary=row.summary;info.textContent=[A(18)+': '+summary.rows,summary.duplicates===null?'':P(0)+': '+summary.duplicates,summary.missingNames===null?'':P(1)+': '+summary.missingNames,!summary.studentColumns?P(2):'',P(3)].filter(Boolean).join(' · ');li.append(info);}if(row.localReview){const reviewText=document.createElement('small');reviewText.textContent=assistAttachmentReviewCopy(row.localReview.reason,helpLocale());li.append(reviewText);}list.append(li);}status.textContent=A(6);prepare.disabled=false;
  if(inlineAnalysisBatch(inspect)){stage.hidden=false;stage.disabled=false;}else status.textContent+=' '+F('unsupported');
 };
 // Original local handoff is unchanged; native Migrations owns final import.
 prepare.onclick=async()=>{if(!current()||!checked||working||controller?.hasTicket())return;prepare.disabled=true;stage.disabled=true;const ref=snapshot.tenantRef;
  try{const permission=await (await customerOps()).guideAccess(ref);if(!current()||permission?.allowed!==true)throw Error('KX_ATTACH_DENIED');
   if(!migrationAttachmentHandoff.put(currentScope,checked))throw Error('KX_ATTACH_DENIED');
   clearLocal();close();
   if(snapshot.kind==='club')window.dispatchEvent(new CustomEvent('kx-club-route',{detail:{route:'migrations'}}));
   else{const gateway=await import('../modules/gateway.js');if(attachedScope()!==currentScope)throw Error('KX_ATTACH_DENIED');await gateway.openProfileAssistArea({profileId:ref.slice(8),profileType:snapshot.type,mode:'migration'});}
  }catch{migrationAttachmentHandoff.clear();if(current()){status.textContent=A(10);prepare.disabled=stage.disabled=!checked;}}
 };
 const nativeReview=async(target=controller)=>{if(!current()||!target?.hasTicket()||working||reviewRunning)return;reviewRunning=true;review.disabled=true;try{const id=await target.reviewTicket(),mod=await import('../modules/customer-operations.js');if(!current())return;close();if(attachedScope()!==currentScope)return;await mod.openKombaxMigrations(id,{tenantRef:snapshot.tenantRef,profileType:snapshot.type,...(snapshot.kind==='profile'?{profileId:snapshot.tenantRef.slice(8)}:{})});}catch(e){if(current())status.textContent=reason(e);}finally{reviewRunning=false;if(current())review.disabled=false;}};review.onclick=()=>void nativeReview(controller);
 stage.onclick=async()=>{if(!current()||working||busy||!checked||controller?.hasTicket())return;const rev=revision;try{setWorking(true);status.textContent=F('processing');const ops=await customerOps(),{client}=await import('../core/backend.js');if(!current()||rev!==revision)return;
  const live=()=>current()&&rev===revision&&client.session?.user?.id===snapshot.userId&&Boolean(client.session?.access_token);
  controller=createInlineFileAnalysis({ops,tenantRef:snapshot.tenantRef,userId:snapshot.userId,isCurrent:live,authenticate:async()=>{if(!live())return false;await client.fresh();return live();},prompt:F('prompt')});
  const ready=await controller.inspect(checked);if(!live())return;status.textContent=F('quota')+': '+ready.available+' · '+F('estimate')+': '+ready.estimate;
  if(!window.confirm([F('confirmStage'),A(15),status.textContent].join('\n\n'))||!live()){controller=null;return;}
  await controller.stage({confirmed:true,progress:p=>{if(live())status.textContent=p.done+' / '+p.total;}});if(!live())return;checked=null;input.value='';status.textContent=F('uploaded');stage.hidden=true;analyze.hidden=false;review.hidden=false;
 }catch(e){if(current()){status.textContent=reason(e);if(controller?.hasTicket()){checked=null;input.value='';stage.hidden=true;analyze.hidden=true;review.hidden=false;}else controller=null;}}
 finally{if(current())setWorking(false);}};
 analyze.onclick=async()=>{if(!current()||working||busy||!controller?.hasTicket())return;let sent=false;try{setWorking(true);status.textContent=F('processing');const quota=await controller.analysisStatus();if(!current())return;const line=F('quota')+': '+quota.available+' · '+F('estimate')+': '+quota.hold;status.textContent=line;
  if(!window.confirm([F('confirmAnalyze'),A(16),line].join('\n\n'))||!current())return;
  status.textContent=F('analyzing');sent=true;const result=await controller.analyze({confirmed:true,expectedHold:quota.hold});if(!current())return;analyze.hidden=true;review.hidden=false;details.open=false;
  // Private analysis is deliberately not inserted into generic guide history.
  const thread=panel.querySelector('.kx-help-thread'),article=document.createElement('article');article.className='kx-help-message assistant';article.dataset.helpPrivateAnalysis='true';const title=document.createElement('strong');title.textContent=F('result')+': '+result.analyzed+' / '+result.count;const text=document.createElement('div');text.textContent=result.message;const finalController=controller,open=helpButton(F('review'),()=>void nativeReview(finalController));article.append(title,text,open);thread.append(article);scrollInline(thread,article);status.textContent=title.textContent;
 }catch(e){if(current()){status.textContent=reason(e);if(sent)analyze.hidden=true;review.hidden=false;}}
 finally{if(current())setWorking(false);}};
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
function clearPendingManagement(){managementRevision++;if(managementOffer){managementOffer.querySelectorAll('button').forEach(button=>button.disabled=true);managementOffer=null;}}
function clearReports(){for(const dispose of reportDisposers.splice(0))try{dispose();}catch{}}
function nativeNavigate(route,captured){if(!sameScope(captured))return;if(context.kind==='club'&&getClubRoutes().includes(route)){close();window.dispatchEvent(new CustomEvent('kx-club-route',{detail:{route}}));}else if(context.kind==='profile'&&(context.modules||[]).includes(route)){close();return openUsageWorkspaceModule(route);}else if(context.kind==='profile'&&route==='identity_profile'){const button=document.querySelector('.kx-personal-sidebar [data-module="identity_profile"]');if(button&&!button.disabled){close();button.click();}}else if(context.kind==='public'&&context.userId&&route==='profile'){const button=document.querySelector('.kx-personal-sidebar [data-kx-personal-nav="profile"]');if(button&&!button.disabled){close();button.click();}}}
async function showNativeInlineForm(kind,request=''){const captured=epoch,snapshot=context,article=message(W('prepare'));article.dataset.helpNativeInline=kind;const valid=()=>sameScope(captured)&&article.isConnected;const setup=await import('../core/repositories.js');const {backend}=await import('../core/backend.js');if(!valid())return true;try{let mounted;const onSaved=()=>{if(valid()&&kind!=='student')message(W('completed'));};if(kind==='student'){const module=await import('./assist-member-form.js');if(!valid())return true;mounted=await module.mountAssistMemberForm(article,{getContext:()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:snapshot.tenantRef}),repos:setup.repos,backend,isCurrent:valid,initialRecords:module.parseAssistMemberInput?.(request)?.records||[],initialMode:/\b(?:preinscripci[oó]n|pre-registration|preenrollment)\b/i.test(request)?'new':'existing',onSaved,onHandoff:route=>nativeNavigate(route,captured),locale:helpLocale()});}else{const module=await import('./assist-product-form.js');if(!valid())return true;mounted=await module.mountAssistProductForm(article,{sessionSource:()=>state.session,workspaceSource:usageWorkspaceContext,tenantRef:snapshot.tenantRef,repos:setup.repos,backend,assertCurrent:valid,locale:helpLocale(),onSaved});}const dispose=typeof mounted==='function'?mounted:mounted?.dispose;if(!valid()){dispose?.();return true;}if(typeof dispose==='function')reportDisposers.push(dispose);return true;}catch{if(valid())article.remove();return false;}}
function helpButton(label,action){const button=document.createElement('button');button.type='button';button.className='btn btn-ghost btn-sm';button.textContent=label;button.onclick=action;return button;}
function showPlatformBilling(){const captured=epoch,article=message(R('platformBillingNotice'));const route=context.kind==='club'&&getClubRoutes().includes('plans-services')?'plans-services':context.kind==='profile'&&(context.modules||[]).includes('plans_services')?'plans_services':null;if(route&&context.userId&&!context.initial&&!state.session?.support_mode)article.append(helpButton(R('platformBillingOpen'),()=>nativeNavigate(route,captured)));}
function nativeHandoff(article,captured){if(!sameScope(captured)||publicOnly||context.initial||!context.userId||!workspaceTaskAvailable(helpLocale()))return;if(!article.querySelector('[data-help-native-handoff]')){const button=helpButton(R('native'),()=>{if(sameScope(captured))showInlineTasks();});button.dataset.helpNativeHandoff='true';article.append(button);}}
function offerFileRoute(){const captured=epoch,article=message(R('fileNotice'));const details=root.querySelector('[data-help-attachments]');if(details&&!details.hidden){const button=helpButton(R('fileOpen'),()=>{if(!sameScope(captured)||details.hidden)return;details.open=true;details.scrollIntoView({block:'nearest'});details.querySelector('input')?.focus();});article.append(button);}else{article.append(document.createTextNode(' '+R('permission')));nativeHandoff(article,captured);}}
async function showReportPreview(){const captured=epoch, article=message(W('preview'));try{const module=await import('./assist-report-preview.js');if(!sameScope(captured)||!article.isConnected)return;const dispose=module.mountAssistReportPreview(article,{tenantRef:context.tenantRef,isCurrent:()=>sameScope(captured)&&article.isConnected,locale:helpLocale(),kind:/\b(?:evento|eventos|event|tickets|entradas|competicion|competición)\b/i.test(question)?'event':'auto',onNavigate:route=>nativeNavigate(route,captured)});if(typeof dispose==='function')reportDisposers.push(dispose);}catch{if(sameScope(captured))nativeHandoff(article,captured);}}
async function replyFree(text,captured){if(!sameScope(captured))return;if(!catalog)try{catalog=await loadGuideCatalog();}catch{}if(!sameScope(captured))return;const audience=audienceContext(),topics=helpConversationTopics(catalog||[],text,audience,[],4);if(topics.length){guideMemory.remember(context,topics[0],catalog||[],audience);localReply(text,topics);}else message(R('noGuide'));}
function offerClarification(text){const captured=epoch,revision=++managementRevision,article=message(R('clarify'));managementOffer=article;const valid=()=>sameScope(captured)&&revision===managementRevision&&article.isConnected;const choose=async kind=>{if(!valid())return;clearPendingManagement();if(kind==='information')await replyFree(text,captured);else await routeManagementRequest(text);quotaLine();};article.append(helpButton(R('infoChoice'),()=>void choose('information')),helpButton(R('managementChoice'),()=>void choose('management')));}
function managementScope(){const ref=context.tenantRef;return !publicOnly&&!context.initial&&context.userId&&ref&&(context.kind==='club'&&['direccion','coordinacion','secretaria','economia'].includes(context.role)||context.kind==='profile'&&['marca','federacion','competidor','profesional'].includes(context.type))&&!state.session?.support_mode&&!state.session?.platform_legal_required&&!state.session?.birth_date_required?{ref,userId:context.userId}:null;}
async function verifyManagement(scope,current){if(!scope||!current())return {reason:'scope'};try{const ops=await customerOps();if(!current())return {reason:'scope'};const ticketId=managementTicketId||null;const status=await ops.managementStatus(scope.ref,ticketId);if(!current())return {reason:'scope'};if(status?.ok!==true||status.management!=='20231'||status.tenant_ref!==scope.ref||status.user_id!==scope.userId)return {reason:'scope'};if(status.ai_configured!==true)return {reason:'configuration'};const [dashboard,credits]=await Promise.all([ops.dashboard(scope.ref),ops.aiCredits(scope.ref)]);if(!current())return {reason:'scope'};return {reason:managementEntitlement({status,dashboard,credits,tenantRef:scope.ref,userId:scope.userId,ticketId}),credits,ops};}catch{return {reason:'permission'};}}
function walletLine(credits,tenantRef){if(credits?.tenant_ref!==tenantRef||credits.available==null||credits.available===''||typeof credits.available==='boolean'||!Number.isFinite(Number(credits.available))||Number(credits.available)<0)return '';const total=Number(credits.plan_total);return R('ready')+': '+String(credits.available)+(credits.plan_total!=null&&Number.isFinite(total)&&total>=0?' / '+String(total):'')+'\n'+R('sharedWallet');}
async function routeManagementRequest(text){
 const intent=classifyAssistRequest(text);if(intent==='sensitive'){message(R('sensitive'));return;}if(!root.querySelector('[data-help-files]')?.files?.length&&isPlatformBillingQuestion(text)){showPlatformBilling();return;}if(intent==='file'){offerFileRoute();return;}if(intent==='information'){await replyFree(text,epoch);return;}const localCreation=assistCreationIntent(text);if(!root.querySelector('[data-help-files]')?.files?.length&&localCreation?.kind==='student'&&!localCreation.blocked&&PERMISSIONS.member.includes(context.role)){if(await showNativeInlineForm('student',text))return;}
 clearPendingManagement();const captured=epoch,revision=++managementRevision,scope=managementScope(),article=message(R('processing'));managementOffer=article;const status=article.querySelector('div');const current=()=>sameScope(captured)&&revision===managementRevision&&article.isConnected;
 const stop=(reason,credits)=>{if(!current())return;const balance=walletLine(credits,scope?.ref);status.textContent=R(reason)+(balance?'\n'+balance:'');article.querySelectorAll('button').forEach(button=>button.disabled=true);nativeHandoff(article,captured);managementOffer=null;};
 const checked=await verifyManagement(scope,current);if(!current())return;if(checked.reason!=='ready'){stop(checked.reason,checked.credits);return;}
 status.textContent=R('managementLabel')+' · '+String(context.name||'KOMBAX')+'\n'+walletLine(checked.credits,scope.ref)+'\n'+R('consentNotice');
 let consumed=false;const cancel=helpButton(R('cancel'),()=>{if(!current()||consumed)return;clearPendingManagement();quotaLine();});const consent=helpButton(R('consent'),async()=>{
  if(!current()||consumed||busy)return;consumed=true;consent.disabled=cancel.disabled=true;busy=true;quotaLine();status.textContent=R('processing');
  try{const auth=await verifyManagement(scope,current);if(!current())return;if(auth.reason!=='ready'){stop(auth.reason,auth.credits);return;}
   if(!managementTicketId){const created=await auth.ops.createTicket({category:'MANAGEMENT',subject:'KOMBAX Assist',module:'assist',tenant_ref:scope.ref},current);if(!current())return;if(typeof created?.ticket_id!=='string'||!created.ticket_id)throw Error('management_ticket_unverified');managementTicketId=created.ticket_id;}
   const requestId=crypto.randomUUID();if(!current())return;
   const result=await auth.ops.chat(managementTicketId,text,'management',requestId,[],{management_requested:true,management_consent:true,tenant_ref:scope.ref,assertCurrent:current});
   if(!current())return;if(result?.ok!==true||result.ticket_id!==managementTicketId||typeof result.message!=='string')throw Error('management_result_unverified');
   status.textContent=R('received');const reply=message(result.message);const action=result.action;if(action?.requires_confirmation===true&&['workflow_handoff','club_workflow_proposal'].includes(action.type)&&typeof action.workflow_id==='string'&&workspaceTaskIdAvailable(action.workflow_id,helpLocale()))reply.append(helpButton(W('openForm'),async()=>{if(!sameScope(captured)||!workspaceTaskIdAvailable(action.workflow_id,helpLocale()))return;if(action.workflow_id==='club.student.create'){await showNativeInlineForm('student',text);return;}if(action.workflow_id==='club.report.generate'){await showReportPreview();return;}showInlineTasks('',action.workflow_id);}));nativeHandoff(article,captured);managementOffer=null;
  }catch{if(current()){status.textContent=R('failed');nativeHandoff(article,captured);managementOffer=null;}}
  finally{if(sameScope(captured)){busy=false;quotaLine();}}
 });consent.dataset.helpManagementConsent='true';consent.className='btn btn-primary btn-sm';article.append(consent,cancel);nativeHandoff(article,captured);quotaLine();
}
async function answer(){
 sync();if(busy||!opened||root.hidden)return;const input=root.querySelector('#kx-help-question'),text=String(input?.value||'').trim().slice(0,1500);if(!text)return;
 const captured=epoch;questionHistory=helpSafeHistory(conversation);question=text;message(question,'user');input.value='';root.querySelector('.kx-help-suggestions').hidden=true;busy=true;quotaLine();
 try{
  await new Promise(resolve=>requestAnimationFrame(resolve));if(!sameScope(captured))return;
  clearPendingManagement();const greeting=helpSmallTalk(question);if(greeting){message(L(greeting));return;}
  const fileSelected=Boolean(root.querySelector('[data-help-files]')?.files?.length);
  const intent=classifyAssistRequest(question,{fileSelected});
  if(intent==='sensitive'){message(R('sensitive'));return;}
  if(!fileSelected&&isPlatformBillingQuestion(question)){showPlatformBilling();return;}
  if(isReportPreviewRequest(question)&&!/\b(?:asistencia|entrenamiento|alumnos|socios|marketing|usuarios|uso|attendance|students)\b/i.test(question)&&context.userId&&!publicOnly&&!context.initial){await showReportPreview();return;}
  if(intent==='file'){offerFileRoute();return;}
  // Explicit single-object student request, including labeled user data,
  // opens the native form. No provider or save is triggered by typed data.
  const studentIntent=assistCreationIntent(question);
  if(!fileSelected&&intent!=='information'&&context.userId&&!publicOnly&&!context.initial&&studentIntent?.kind==='student'&&!studentIntent.blocked&&PERMISSIONS.member.includes(context.role)){if(await showNativeInlineForm('student',question))return;}
  if(intent==='management'){const task=workspaceTaskSuggestion(question,helpLocale());if(task&&/^club\.charge\.(?:oneoff|member|recurring)$/.test(task)&&showInlineTasks('',task))return;await routeManagementRequest(question);return;}
  if(intent==='clarify'){offerClarification(question);return;}
  // Short, explicit form requests still open their native validated form; this
  // is a handoff, not paid reasoning or automatic execution.
  const billingIntent=intent==='native'?assistBillingIntent(question):null;
  if(billingIntent){if(sameScope(captured)){const article=message(C('localRead'));mountBillingAssist(article,context.tenantRef,{intent:billingIntent});}return;}
  const creationIntent=intent==='native'?assistCreationIntent(question):null;
  if(intent==='native'&&context.userId&&!publicOnly&&!context.initial){if(creationIntent?.kind==='student'&&!creationIntent.blocked&&PERMISSIONS.member.includes(context.role)&&await showNativeInlineForm('student'))return;if(/^(?:(?:crea|crear|anade|registra) (?:un|una)|nuevo) producto$/i.test(question.trim())&&await showNativeInlineForm('product'))return;if(creationIntent?.kind==='class'&&!creationIntent.blocked&&showInlineTasks(question))return;}
  if(intent==='native'&&(!creationIntent||creationIntent.blocked)&&showInlineTasks(question))return;
  if(creationIntent){if(sameScope(captured)){const article=message(C('localRead'));mountAssistCreation(article,context.tenantRef,{intent:creationIntent,request:question});}return;}
  const readIntent=intent==='native'&&context.userId?assistReadIntent(question):'';
  if(readIntent){if(sameScope(captured)){const article=message(C('localRead'));mountAssistTools(article,context.tenantRef,{intent:readIntent,question,identityLabel:context.name});}return;}
  if(context.userId)await loadQuota();if(!sameScope(captured))return;
  if(!catalog){try{catalog=await loadGuideCatalog();}catch{}}
  if(!sameScope(captured))return;
  const audience=audienceContext();
  const remembered=guideMemory.recall(context,catalog||[],audience);
  const hintHistory=questionHistory.length?questionHistory:remembered?[{role:'user',content:remembered.title}]:[];
  const topics=helpConversationTopics(catalog||[],question,audience,hintHistory,4);
  if(topics[0])guideMemory.remember(context,topics[0],catalog||[],audience);
  if(topics.length){if(intent==='information'&&freeGuideMode&&await optionalFreeGuide(topics[0],captured))return;localReply(question,topics);}else message(R('noGuide'));
 }catch{if(sameScope(captured))message(L('No he podido consultar la información ahora. Tu pregunta sigue aquí; puedes intentarlo de nuevo.'));}
 finally{if(sameScope(captured)){busy=false;quotaLine();}}
}
async function loadQuota(){
 if(publicOnly||!opened||!context.userId||state.session?.support_mode||state.session?.platform_legal_required||state.session?.birth_date_required)return;
 const ref=context.tenantRef,captured=epoch,sequence=++quotaSeq,live=()=>sameScope(captured)&&sequence===quotaSeq;
 audienceInfo=null;freeGuideAvailable=false;freeRemaining=0;quotaLine();
 try{const ops=await customerOps();if(!live())return;
  if(usageHelpAiEligible(context)){const feature=await ops.usageHelpStatus(ref);if(!live())return;audienceInfo=confirmedAudience(feature?.audience);}
  const free=await ops.freeHelpStatus(ref);if(!live())return;const freeAudience=confirmedAudience(free?.audience);if(!audienceInfo)audienceInfo=freeAudience;freeGuideAvailable=free?.version==='r274'&&free.configured===true&&freeAudience?.paid===false&&(!audienceInfo||audienceInfo.paid===false)&&Number(free.remaining)>0;freeRemaining=freeGuideAvailable?Number(free.remaining):0;
 }catch{/* Local usage guide remains available with the conservative audience. */}
 if(live())quotaLine();
}
async function optionalFreeGuide(topic,captured){
 if(!sameScope(captured)||!freeGuideAvailable||root.querySelector('[data-help-files]')?.files?.length||/\b(?:pdf|jpg|jpeg|png|xlsx|xls|csv|archivo|documento|adjunto|file|attachment)\b|[^\s]+@[^\s]+|\d{6,}/i.test(question)||classifyAssistRequest(question)!=='information')return false;
 const staticQuestion=guideAiQuestion(topic,catalog||[],audienceContext(),helpQuestionIntent(question),helpLocale());if(!staticQuestion)return false;
 if(!window.confirm([guideAiConsentCopy(helpLocale(),false),staticQuestion].join('\n\n'))||!sameScope(captured))return false;
 try{const ops=await customerOps();if(!sameScope(captured))return false;const free=await ops.freeHelpStatus(context.tenantRef);if(!sameScope(captured))return false;const audience=confirmedAudience(free?.audience);if(free?.version!=='r274'||free.configured!==true||audience?.paid!==false||Number(free.remaining)<=0)return false;
  const result=await ops.freeHelpChat(staticQuestion,crypto.randomUUID(),context.tenantRef,[]);if(!sameScope(captured))return false;if(typeof result?.message!=='string')return false;message(result.message);await loadQuota();return true;
 }catch{return false;}
}
function quotaLine(){
 if(!root||!opened)return;setAvatarState();
 const status=root.querySelector('[data-help-status]');status.hidden=!busy;status.textContent=busy?L('Preparando respuesta…'):'';root.querySelector('.kx-help-thread').setAttribute('aria-busy',String(busy));
 const local=root.querySelector('[data-help-response-local]'),ai=root.querySelector('[data-help-response-ai]'),management=root.querySelector('[data-help-management-mode]'),modeDescription=root.querySelector('[data-help-mode-description]');
 if(local&&ai&&management&&modeDescription){local.disabled=busy;ai.disabled=busy||!freeGuideAvailable;ai.textContent=R('freeAiLabel')+(freeGuideAvailable?' · '+String(freeRemaining):'');management.disabled=busy;local.setAttribute('aria-pressed',String(!managementOffer&&!freeGuideMode));ai.setAttribute('aria-pressed',String(freeGuideMode&&!managementOffer));management.setAttribute('aria-pressed',String(Boolean(managementOffer)));modeDescription.textContent=R('modeNote');}
 root.querySelector('[data-help-composer] button[type="submit"]').disabled=busy;root.querySelector('[data-help-new]').disabled=busy;
}
export function installUsageHelp({clubRoutes=()=>[],locale=getLocale,publicOnly:guestOnly=false,publicSurface:surface='public-directory'}={}){
 if(installed)return;installed=true;getClubRoutes=clubRoutes;helpLocale=locale;publicOnly=guestOnly;publicRoute=["public-directory","event-workspace","legal"].includes(surface)?surface:"public-directory";
 const start=()=>{sync();const observer=new MutationObserver(records=>{if(records.every(r=>r.target.closest?.('#kx-usage-help-root')))return;requestAnimationFrame(()=>sync());});const app=document.getElementById('app');if(app)observer.observe(document.body,{childList:true,subtree:true});document.addEventListener('click',event=>{const trigger=event.target.closest?.('[data-kx-open-assist]');if(trigger)void open(trigger);});window.addEventListener('hashchange',()=>requestAnimationFrame(()=>sync()));window.addEventListener(accountContextChanged,()=>sync(true));window.addEventListener(workspaceIdentityChanged,()=>sync(true));window.addEventListener('kombax:localechange',()=>{if(opened){renderPanel();loadOrgModes();}syncLauncher();if(root)syncModalHelp(root.hidden);});};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}
