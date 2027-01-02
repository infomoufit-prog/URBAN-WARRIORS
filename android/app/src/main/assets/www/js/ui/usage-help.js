import {routineGuideIntent} from '../core/class-timer-routine-model.js';
import {customClassRole} from '../core/custom-class-model.js';
import {fightDeskGuideIntent,fightDeskGuideAnswer} from '../core/assist-fight-desk-guide.js';
import {openRoundTimer} from './round-timer.js';
import {timerGuideRequest,timerGuideRoute} from '../core/round-timer.js';
import {timerCopy as TimerCopy} from '../i18n/round-timer-copy.js';
import {renderAssistReadableReply} from './assist-readable-reply.js';
import {clubTeamEditIntent,clubTeamReadIntent,readClubTeamOverview} from '../core/assist-team-edits.js';
import {archiveIntent,archiveCategory,createPrivateArchive} from '../core/assist-private-archive.js';
import {assistArchiveCopy} from '../i18n/assist-private-archive-copy.js';
import {conversationReadIntent,projectConversationRead} from '../core/assist-conversation-read.js';
import {createConversationFlow,isConversationCancel,extractConversationLabels,extractFinanceFields,extractFeeVoidFields,nativeGuideOnlyIntent} from '../core/assist-conversation-flow.js';
import {assistConversationCopy,neutralProviderCopy,nativeGuideRouteCopy} from '../i18n/assist-conversation-copy.js';
import {inlineAnalysisBatch,createInlineFileAnalysis} from '../core/assist-inline-file-analysis.js';
import {inlineFileCopy} from '../i18n/assist-inline-file-copy.js';
import {classifyAssistRequest,managementEntitlement,isReportPreviewRequest,isPlatformBillingQuestion} from '../core/assist-request-routing.js';
import {assistRoutingCopy} from '../i18n/assist-routing-copy.js';
import {assistWorkspaceCopy} from '../i18n/assist-workspace-copy.js';
import {workspaceTaskSuggestion,workspaceTaskIdAvailable,conversationWorkflowAdapter} from './assist-workspace-tasks.js';
import {assistAttachmentReviewCopy} from '../i18n/assist-attachment-review-copy.js';
import {attachmentScope,inspectMigrationFiles,migrationAttachmentHandoff,migrationAccept} from '../core/assist-attachments.js';
import {attachmentPreparationCopy,attachmentPreviewCopy,assistSuggestionLabel,assistSuggestionKeys,assistAccessCopy as accessCopy} from '../i18n/assist-guide-privacy-copy.js';
import {assistCreationIntent} from '../core/assist-actions.js';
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
import {contextRouteSourceCopy} from '../i18n/assist-context-route-copy.js';
import {resolveUsageHelpContext,helpSmallTalk,helpQuestionIntent,helpSafeHistory,helpConversationTopics,helpAudienceAllowed,selectHelpTopics,helpTopicAllowed,usageHelpVisible,usageHelpAiEligible,usageHelpContextKey} from '../core/usage-help-knowledge.js';
import {usageWorkspaceContext,workspaceIdentityChanged} from './personal-navigation.js';
let helpLocale=getLocale,publicOnly=false,publicRoute='public-directory';
const Q=k=>assistConversationCopy(k,helpLocale());
const neutral=text=>neutralProviderCopy(text,helpLocale());
const R=k=>neutral(assistRoutingCopy(k,helpLocale()));
const A=i=>neutral(attachmentPreparationCopy(i,helpLocale()));
const L=value=>contextRouteSourceCopy(value,helpLocale())??localizeSystemText(value,helpLocale());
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
 root.querySelector('#kx-usage-help-panel')?.setAttribute('aria-label',dockText().dialog);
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
let managementTicketId='',managementResumeToken='',resumeSuppressed=false,managementOffer=null,managementRevision=0,reportDisposers=[],freeGuideMode=false,freeGuideAvailable=false,freeRemaining=0;
let quotaSeq=0,activeConversation=null,conversationVersion=0,expanded=false,attachmentConversation=null;
function clearAttachmentConversation(){attachmentConversation?.dispose?.();attachmentConversation=null;}
function cancelDialogue(){conversationVersion++;activeConversation?.dispose?.();activeConversation=null;}
function setExpanded(value){expanded=Boolean(value);if(!root)return;root.dataset.assistExpanded=String(expanded);const b=root.querySelector('[data-help-expand]');if(b){b.textContent=expanded?'↙':'↗';b.setAttribute('aria-label',Q(expanded?'collapse':'expand'));b.setAttribute('aria-pressed',String(expanded));}}
const W=k=>assistWorkspaceCopy(k,helpLocale());
function scrollInline(thread,node){const panel=root?.querySelector('#kx-usage-help-panel');if(panel)panel.scrollTop=0;if(!thread||!node)return;requestAnimationFrame(()=>{if(node.isConnected)thread.scrollTop+=node.getBoundingClientRect().top-thread.getBoundingClientRect().top;});}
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
  if(attachment&&attachmentScope(state.session,usageWorkspaceContext(),snapshot.tenantRef)&&!root.querySelector('[data-help-federation-files]'))attachment.hidden=false;suggest();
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
 cancelDialogue();clearAttachmentConversation();setExpanded(false);clearPendingManagement();clearReports();managementTicketId='';managementResumeToken='';resumeSuppressed=false;freeGuideMode=false;freeGuideAvailable=false;opened=false;clearReply();launcherOrigin?.setAttribute('aria-expanded','false');launcherOrigin=null;epoch++;quotaSeq++;audienceInfo=null;conversation=[];questionHistory=[];question='';busy=false;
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
 // Public application entry points reserve real space for the idle dock.
 // Do not relocate into a modal: its dedicated help entry and sensitive guard remain authoritative.
 const publicHeader=!authenticated&&!document.getElementById('modal-layer')&&app?.querySelector('.kombax-gateway[data-kombax-view="gateway"] .gateway-top-actions');
 const publicArea=!authenticated&&!document.getElementById('modal-layer')&&main?.closest('.kx-global-module-shell');
 const publicHost=publicHeader||publicArea;
 const host=activeModal||(authenticated?(main?.parentElement||personal||app):publicHost||document.body);
 root.dataset.assistAuthenticated=String(authenticated);
 if(publicHost)root.dataset.assistPublicDock=publicHeader?'header':'area';else delete root.dataset.assistPublicDock;
 if(financeModal)root.dataset.financeModal='true';else delete root.dataset.financeModal;
 if(activeModal)root.dataset.assistModal='true';else delete root.dataset.assistModal;
 if(host&&root.parentElement!==host){
   if(activeModal){const header=activeModal.querySelector('.modal-head');if(header)header.insertAdjacentElement('afterend',root);else activeModal.prepend(root);}
   else if((authenticated||publicArea)&&main&&main.parentElement===host)host.insertBefore(root,main);
   else if(authenticated&&personal===host&&personal.firstElementChild)host.insertBefore(root,personal.firstElementChild.nextSibling);
   else host.appendChild(root);
 }
}
function sync(force=false){
 const next=current(),nextKey=contextScope(next),routeChanged=context.route!==next.route,identityChanged=nextKey!==key;context=next;
 if(identityChanged||force){managementWallet=null;}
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
 root.innerHTML=`<div class="kx-assist-launcher-shell"><button type="button" class="kx-usage-help-launcher" data-kx-managed-i18n-attrs aria-controls="kx-usage-help-panel" aria-expanded="false"><span class="kx-assist-orbit" aria-hidden="true"><img src="${avatar}" alt="" decoding="async" width="44" height="44"></span><span class="kx-assist-launcher-copy"><strong data-assist-launcher-title></strong><small data-assist-launcher-hint></small></span></button><button type="button" class="kx-assist-dismiss-label" data-assist-dismiss-label data-kx-managed-i18n-attrs aria-label="${esc(dockText().dismiss)}">×</button></div><section id="kx-usage-help-panel" class="kx-usage-help-panel" data-kx-managed-i18n-attrs role="dialog" aria-modal="false" aria-label="${esc(dockText().dialog)}" hidden></section>`;
 document.body.appendChild(root);setLauncherLabel(!launcherDismissed);
 root.querySelector('[data-assist-dismiss-label]').addEventListener('click',dismissLauncher);
 root.querySelector('.kx-usage-help-launcher').addEventListener('click',()=>{if(opened){close();return;}if(launcherDismissed)restoreLauncher();open(root.querySelector('.kx-usage-help-launcher'));});
 if(opened)renderPanel();
}
function close(){cancelDialogue();clearAttachmentConversation();setExpanded(false);freeGuideMode=false;clearPendingManagement();clearReports();setLauncherLabel(!launcherDismissed);if(busy){const origin=launcherOrigin;resetInteraction();launcherOrigin=origin;}opened=false;clearReply();setAvatarState();root.querySelector('#kx-usage-help-panel').hidden=true;const button=root.querySelector('.kx-usage-help-launcher');button.setAttribute('aria-expanded','false');launcherOrigin?.setAttribute('aria-expanded','false');(launcherOrigin?.isConnected&&launcherOrigin.getClientRects().length?launcherOrigin:button).focus();launcherOrigin=null;}
async function open(origin){sync();if(!usageHelpVisible(context)||root.hidden)return;if(origin){launcherOrigin?.setAttribute('aria-expanded','false');launcherOrigin=origin;origin.setAttribute('aria-expanded','true');}opened=true;setAvatarState();const panel=root.querySelector('#kx-usage-help-panel');if(panel.dataset.helpEpoch!==String(epoch))renderPanel();else panel.hidden=false;root.querySelector('.kx-usage-help-launcher').setAttribute('aria-expanded','true');const captured=epoch;quotaLine();panel.scrollIntoView({block:'nearest'});root.querySelector("#kx-help-question")?.focus({preventScroll:true});
 try{if(!catalog)catalog=await loadGuideCatalog();if(sameScope(captured))suggest();}catch{if(sameScope(captured))message(L('No se pudo cargar la guía. Puedes contactar con Soporte.'),'assistant');}
 loadQuota();loadOrgModes();void refreshApprovedWallet(captured,true);void offerResume(captured);
}
// Federation files use the exact same Assist chat and canonical private archive; no migration modal.
let federationIntakeDispose=null;
async function openFederationFilesInAssist(origin){
 await open(origin);const captured=epoch,clubId=origin.dataset.kxAssistFederationFiles;
 if(!sameScope(captured)||context.tenantRef!=='club:'+clubId||state.session?.club_id!==clubId||!origin.isConnected)return;
 const [{canFederationDocumentIntake,federationDocumentPanel,mountFederationDocuments},{federationIntakeContextCopy}]=await Promise.all([import('../modules/federation-document-intake.js'),import('../i18n/federation-document-intake-copy.js')]);
 if(!sameScope(captured)||!origin.isConnected||!canFederationDocumentIntake(clubId))return;
 federationIntakeDispose?.();const article=message(federationIntakeContextCopy('chatIntro',helpLocale()));article.dataset.helpFederationFiles='true';const generic=root.querySelector('[data-help-attachments]');if(generic){generic.hidden=true;generic.open=false;}clearAttachmentConversation();const draftFiles=generic?.querySelector('[data-help-files]');if(draftFiles)draftFiles.value='';suggest();const host=document.createElement('div');host.innerHTML=federationDocumentPanel({contextual:true});article.append(host);
 const live=()=>sameScope(captured)&&origin.isConnected&&article.isConnected&&context.tenantRef==='club:'+clubId&&canFederationDocumentIntake(clubId);
 const dispose=mountFederationDocuments(host.querySelector('.kx-fed-file-intake'),{clubId,isCurrent:live,contextual:true});
 let closed=false;const cleanup=()=>{if(closed)return;closed=true;dispose?.();article.remove();if(federationIntakeDispose===cleanup)federationIntakeDispose=null;};federationIntakeDispose=cleanup;reportDisposers.push(cleanup);article.scrollIntoView({block:'nearest'});
}
function renderPanel(){
 const panel=root?.querySelector('#kx-usage-help-panel');if(!panel)return;
 clearPendingManagement();clearReports();panel.dataset.helpEpoch=String(epoch);panel.hidden=false;panel.innerHTML=`<header><span class="kx-assist-orbit" aria-hidden="true"><img src="${avatar}" alt="" decoding="async" width="44" height="44"></span><div><strong>KOMBAX Assist</strong><div class="kx-help-identity-chips"><small data-user-content>${esc(context.name||'KOMBAX')}</small>${context.role?`<small>${esc(roleLabel(context.role))}</small>`:context.type&&context.type!=='club'?`<small>${esc(L(identityTypeLabel[context.type]||context.type))}</small>`:''}</div></div><button type="button" class="kx-help-credit-chip" data-help-credit hidden aria-controls="kx-help-credit-details" aria-expanded="false" aria-label="${esc(Q('creditDetails'))}"></button><button type="button" class="icon-btn" data-help-expand aria-pressed="false" aria-label="${esc(Q('expand'))}">↗</button><button type="button" class="icon-btn" data-help-close aria-label="${esc(L('Cerrar'))}">×</button></header><section class="kx-help-credit-details" id="kx-help-credit-details" hidden><p data-help-credit-description></p><button type="button" class="btn btn-ghost btn-sm" data-help-credit-revoke hidden>${esc(Q('revokeCredits'))}</button></section><div class="kx-help-org-modes" data-help-org-modes hidden></div><details data-help-attachments class="kx-help-attachments" hidden><summary>${esc(A(0))}</summary><p>${esc(A(1))}</p><small>${esc(A(2))}</small><label class="kx-help-file-picker">${esc(A(3))}<input data-help-files type="file" multiple accept="${migrationAccept},.docx"></label><p data-help-file-status role="status"></p><ul data-help-file-list></ul><div class="kx-help-file-actions"><button type="button" class="btn btn-primary" data-help-file-prepare disabled>${esc(A(4))}</button><button type="button" class="btn btn-ghost" data-help-file-clear>${esc(A(5))}</button></div><small>${esc(A(14))}</small></details><div class="kx-help-thread" role="log" aria-live="polite" aria-relevant="additions"></div><p class="kx-help-status" data-help-status role="status" aria-live="polite" hidden></p><div class="kx-help-suggestions"></div><form data-help-composer><label for="kx-help-question">${esc(L('Escribe tu pregunta'))}</label><textarea id="kx-help-question" rows="2" maxlength="1500" enterkeyhint="send" aria-describedby="kx-help-guide kx-help-keyboard" required placeholder="${esc(Q('placeholder'))}"></textarea><small id="kx-help-guide" class="kx-help-followup-hint">${esc(Q('composerGuide'))}</small><small id="kx-help-keyboard">${esc(L('Enter para enviar · Mayús+Enter para otra línea'))}</small><small class="kx-help-followup-hint">${esc(L('¿Te falta algo? Dime qué parte necesitas aclarar o escribe «necesito más ayuda».'))}</small><div class="kx-help-composer-actions"><button type="submit" class="btn btn-primary">${esc(L('Enviar'))}</button></div></form><footer><button type="button" data-help-new>${esc(L('Nueva conversación'))}</button><button type="button" class="kx-help-dock-action" data-help-dock></button><a href="mailto:soporte@kombax.es">${esc(L('Contactar con Soporte'))}</a></footer>`;
 bindHelpAttachments(panel);panel.querySelector('[data-help-credit]').onclick=()=>{const details=panel.querySelector('#kx-help-credit-details');details.hidden=!details.hidden;panel.querySelector('[data-help-credit]').setAttribute('aria-expanded',String(!details.hidden));};panel.querySelector('[data-help-credit-revoke]').onclick=()=>{revokeManagementApproval();void refreshApprovedWallet(epoch,true);};panel.querySelector('[data-help-expand]').onclick=()=>setExpanded(!expanded);setExpanded(expanded);
 panel.querySelector('[data-help-dock]').addEventListener('click',moveDock);syncDock();
 panel.querySelector('[data-help-close]').addEventListener('click',close);panel.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();if(expanded)setExpanded(false);else close();}};
 panel.querySelector('#kx-help-question').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229){event.preventDefault();if(!busy)panel.querySelector('[data-help-composer]').requestSubmit();}});
 panel.querySelector('[data-help-composer]').addEventListener('submit',e=>{e.preventDefault();answer();});
 panel.querySelector('[data-help-new]').addEventListener('click',()=>{if(busy)return;cancelDialogue();clearAttachmentConversation();question='';conversation=[];questionHistory=[];clearResumeToken(context);managementTicketId='';managementResumeToken='';resumeSuppressed=true;freeGuideMode=false;clearPendingManagement();guideMemory.forget(context);renderPanel();suggest();quotaLine();loadOrgModes();});
 message(Q('welcome'),'assistant');suggest();quotaLine();
}
function bindHelpAttachments(panel){
 const input=panel.querySelector('[data-help-files]'),prepare=panel.querySelector('[data-help-file-prepare]'),status=panel.querySelector('[data-help-file-status]'),list=panel.querySelector('[data-help-file-list]'),clear=panel.querySelector('[data-help-file-clear]');
 if(!input)return;let checked=null,revision=0,controller=null,working=false,reviewRunning=false,archiveRequested=false,archiveController=null;
 const attachedScope=()=>attachmentScope(state.session,usageWorkspaceContext(),context.tenantRef);
 const currentScope=attachedScope(),captured=epoch,snapshot=context;
 const current=()=>panel.isConnected&&opened&&sameScope(captured)&&currentScope&&attachedScope()===currentScope;
 const F=k=>neutral(inlineFileCopy(k,helpLocale()));const reason=e=>['scope','configuration','permission','credits','allowance'].includes(e?.message)?R(e.message):F(e?.message==='unsupported'?'unsupported':e?.message==='changed'?'changed':'partial');
 const button=(key,data)=>{const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.dataset[data]='true';b.textContent=F(key);b.hidden=true;return b;};
 const stage=button('stage','helpFileStageInline'),analyze=button('analyze','helpFileAnalyzeInline'),review=button('review','helpFileReviewInline');prepare.after(stage,analyze,review);
 const details=input.closest('details');
 const setWorking=value=>{working=value;busy=value;input.disabled=value||Boolean(controller?.hasTicket());clear.disabled=input.disabled;prepare.disabled=value||Boolean(controller?.hasTicket())||!checked;stage.disabled=prepare.disabled;analyze.disabled=value;review.disabled=value;if(current())quotaLine();};
 const clearLocal=()=>{revision++;archiveRequested=false;archiveController?.dispose();archiveController=null;clearAttachmentConversation();checked=null;input.value='';prepare.disabled=true;list.replaceChildren();status.textContent='';stage.hidden=true;analyze.hidden=review.hidden=true;controller=null;};
 clear.onclick=()=>{if(!working&&!controller?.hasTicket())clearLocal();};
 input.onchange=async()=>{if(working||controller?.hasTicket())return;const rev=++revision;archiveRequested=false;archiveController?.dispose();archiveController=null;checked=null;prepare.disabled=true;stage.hidden=true;analyze.hidden=review.hidden=true;controller=null;list.replaceChildren();status.textContent='';
  clearAttachmentConversation();
  try{const mod=await import('../core/assist-conversational-attachments.js'),copies=await import('../i18n/assist-conversational-attachment-copy.js');if(rev!==revision||!current())return;
   const ctrl=mod.createConversationalAttachments({sessionSource:()=>state.session,workspaceSource:usageWorkspaceContext,tenantRef:snapshot.tenantRef,isCurrent:()=>current()&&rev===revision,locale:helpLocale()});
   const copy=key=>copies.conversationAttachmentCopy(key,helpLocale());const local=await ctrl.attach(input.files);if(rev!==revision||!current()){ctrl.dispose();return;}
   if(local.kind==='blocked'){status.textContent=copy(local.reason)||A(7);ctrl.dispose();return;}
   attachmentConversation={dispose:()=>{ctrl.dispose();archiveController?.dispose();archiveController=null;archiveRequested=false;},takeForProduct:()=>{if(!current()||rev!==revision||![...input.files].length||[...input.files].some(f=>!/\.(?:jpg|jpeg|png|webp)$/i.test(f.name)))return [];const result=ctrl.respond('product');if(!result.canProduct||result.target!=='product')return [];const data=ctrl.takeProduct(result.token,{confirmed:true});clearLocal();details.open=false;return data.initialFiles;},respond:async text=>{if(!current()||rev!==revision)return false;
    if(archiveRequested||archiveIntent(text)){
     const D=k=>assistArchiveCopy(k,helpLocale());const still=()=>current()&&rev===revision;
     if(isConversationCancel(text)){archiveRequested=false;archiveController?.dispose();archiveController=null;message(Q('cancelled'));return true;}
     if(!archiveController){const {backend}=await import('../core/backend.js');if(!still())return true;archiveController=createPrivateArchive({getContext:()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef}),isCurrent:still,allowManagement:()=>nativeManagementAllowed(captured),transport:{write:(name,args,guard)=>backend.globalWriteRpc(name,args,guard),read:(name,args)=>backend.globalReadRpc(name,args),upload:(...args)=>backend.upload(...args)}});}
     const archive=archiveController;if(!archive.categories.length){message(D('denied'));return true;}archiveRequested=true;const category=archiveCategory(text)||archive.categories.find(k=>D(k).toLocaleLowerCase(helpLocale())===text.trim().toLocaleLowerCase(helpLocale()));
     if(!category||!archive.categories.includes(category)){message(D('category')+' '+archive.categories.map(D).join(' · '));return true;}
     try{const offer=await archive.prepare(input.files,category);if(!still())return true;const article=message(D('review'));const list=document.createElement('ul');for(const item of offer.items){const row=document.createElement('li');row.dataset.userContent='';row.textContent=item.name+' · '+Math.ceil(item.size/1024)+' KB';list.append(row);}article.append(list);const info=document.createElement('p');info.textContent=D(category)+' · '+D('private');article.append(info);
     const confirm=helpButton(D('confirm'),async()=>{if(!still()||working||busy)return;confirm.disabled=true;cancel.disabled=true;setWorking(true);try{const result=await archive.confirm(offer.token,{confirmed:true});if(!still())return;const lines=result.completed.map(x=>x.name).join(' · ');message(D(result.ok?'done':'partial')+' '+(lines||'0'));clearLocal();details.open=false;}catch{if(still())message(D('partial'));}finally{if(current())setWorking(false);}});
     const cancel=helpButton(D('cancel'),()=>{archive.cancel();archiveRequested=false;confirm.disabled=true;cancel.disabled=true;message(Q('cancelled'));});article.append(confirm,cancel);return true;}catch(error){if(still())message(D(error?.message==='ARCHIVE_FORMAT'||error?.message==='ARCHIVE_DUPLICATE'?'format':'denied'));return true;}
    }
    const result=ctrl.respond(text);if(result.kind==='blocked'){message(copy(result.reason));return true;}const article=message(copy(result.reason));if(result.canProduct&&result.target==='product'){const open=helpButton(copy('productHandoff'),async()=>{if(!current()||rev!==revision)return;try{if(!await nativeManagementAllowed(captured)){if(current())message(R('permission'));return;}const data=ctrl.takeProduct(result.token,{confirmed:true});clearLocal();details.open=false;await beginProduct(text,{fields:data.initialFields,files:data.initialFiles});}catch{message(Q('unsupported'));}});article.append(open);return true;}
    if(result.privatePreview){const preview=helpButton(Q('review'),()=>{try{if(!current())return;const data=ctrl.preview(result.token);const card=document.createElement('section');card.className='kx-assist-preview';for(const row of data.studentRows||[]){const node=document.createElement('p');node.textContent=[row.name,row.surname,row.duplicate?'· '+copy('serverDuplicates'):''].filter(Boolean).join(' ');card.append(node);}for(const row of data.productRows||[]){const node=document.createElement('p');node.textContent=[row.fields?.name,row.fields?.price].filter(Boolean).join(' · ');card.append(node);}for(const doc of data.documents||[]){const node=document.createElement('p');node.textContent=doc.name+' · '+doc.excerpt;card.append(node);}article.append(card);preview.disabled=true;}catch{message(Q('unsupported'));}});article.append(preview);}
    if(result.canStage){const inspected=await inspectMigrationFiles(input.files,{localReview:true});if(!current()||rev!==revision)return true;if(inspected.ok&&inlineAnalysisBatch(inspected)){checked=inspected;details.open=true;stage.hidden=false;stage.disabled=false;}else article.append(document.createTextNode(' '+copy('localOnly')));}else article.append(document.createTextNode(' '+copy('localOnly')));return true;}};
   if(!local.canStage){for(const row of local.files){const li=document.createElement('li');li.textContent=row.name+' · '+(copy(row.reason)||row.status);list.append(li);}status.textContent=copy(local.reason);message(copy(local.reason));return;}
  }catch{if(!current())return;}
  const inspect=await inspectMigrationFiles(input.files,{localReview:true});if(rev!==revision||!current())return;
  if(!inspect.ok){status.textContent=A({format:7,size:8,count:9}[inspect.reason]||7);return;}
  checked=inspect;for(const row of inspect.rows){const li=document.createElement('li');li.textContent=row.name+' · '+Math.ceil(row.size/1024)+' KB';li.dataset.userContent='';if(row.summary){const info=document.createElement('small');const P=i=>attachmentPreviewCopy(i,helpLocale());const summary=row.summary;info.textContent=[A(18)+': '+summary.rows,summary.duplicates===null?'':P(0)+': '+summary.duplicates,summary.missingNames===null?'':P(1)+': '+summary.missingNames,!summary.studentColumns?P(2):'',P(3)].filter(Boolean).join(' · ');li.append(info);}if(row.localReview){const reviewText=document.createElement('small');reviewText.textContent=assistAttachmentReviewCopy(row.localReview.reason,helpLocale());li.append(reviewText);}list.append(li);}status.textContent=A(6);prepare.disabled=false;
  if(inlineAnalysisBatch(inspect)){stage.hidden=false;stage.disabled=false;}else status.textContent+=' '+F('unsupported');
 };
 // Files stay within the same conversation; final import is not falsely certified.
 prepare.hidden=true;
 const nativeReview=async(target=controller)=>{if(!current()||!target?.hasTicket()||working||reviewRunning)return;reviewRunning=true;review.disabled=true;try{const id=await target.reviewTicket();if(!current()||!id)return;status.textContent=Q('attachmentLimit');message(Q('attachmentLimit'));}catch(e){if(current())status.textContent=reason(e);}finally{reviewRunning=false;if(current())review.disabled=false;}};review.onclick=()=>void nativeReview(controller);
 stage.onclick=async()=>{if(!current()||working||busy||!checked||controller?.hasTicket())return;const rev=revision;try{setWorking(true);status.textContent=F('processing');const ops=await customerOps(),{client}=await import('../core/backend.js');if(!current()||rev!==revision)return;
  const live=()=>current()&&rev===revision&&client.session?.user?.id===snapshot.userId&&Boolean(client.session?.access_token);
  controller=createInlineFileAnalysis({ops,tenantRef:snapshot.tenantRef,userId:snapshot.userId,isCurrent:live,authenticate:async()=>{if(!live())return false;await client.fresh();return live();},prompt:F('prompt')});
  const ready=await controller.inspect(checked);if(!live())return;status.textContent=F('quota')+': '+ready.available+' · '+F('estimate')+': '+ready.estimate;
  if(!window.confirm([F('confirmStage'),A(15),status.textContent].join('\n\n'))||!live()){controller=null;return;}
  await controller.stage({confirmed:true,progress:p=>{if(live())status.textContent=p.done+' / '+p.total;}});if(!live())return;checked=null;input.value='';clearAttachmentConversation();status.textContent=F('uploaded');stage.hidden=true;analyze.hidden=false;review.hidden=false;
 }catch(e){if(current()){status.textContent=reason(e);if(controller?.hasTicket()){checked=null;input.value='';clearAttachmentConversation();stage.hidden=true;analyze.hidden=true;review.hidden=false;}else controller=null;}}
 finally{if(current())setWorking(false);}};
 analyze.onclick=async()=>{if(!current()||working||busy||!controller?.hasTicket())return;let sent=false;try{setWorking(true);status.textContent=F('processing');const quota=await controller.analysisStatus();if(!current())return;const line=F('quota')+': '+quota.available+' · '+F('estimate')+': '+quota.hold;status.textContent=line;
  if(!window.confirm([F('confirmAnalyze'),A(16),line].join('\n\n'))||!current())return;
  status.textContent=F('analyzing');sent=true;const result=await controller.analyze({confirmed:true,expectedHold:quota.hold});if(!current())return;analyze.hidden=true;review.hidden=false;details.open=false;
  // Private analysis is deliberately not inserted into generic guide history.
  const thread=panel.querySelector('.kx-help-thread'),article=document.createElement('article');article.className='kx-help-message assistant';article.dataset.helpPrivateAnalysis='true';const title=document.createElement('strong');title.textContent=F('result')+': '+result.analyzed+' / '+result.count;const text=document.createElement('div');renderAssistReadableReply(text,result.message);const finalController=controller,open=helpButton(F('review'),()=>void nativeReview(finalController));article.append(title,text,open);thread.append(article);scrollInline(thread,article);status.textContent=title.textContent;
 }catch(e){if(current()){status.textContent=reason(e);if(sent)analyze.hidden=true;review.hidden=false;}}
 finally{if(current()){setWorking(false);if(sent)void refreshApprovedWallet(epoch,true);}}};
}
function message(text,role='assistant',html=''){
 if(role==='assistant'){text=neutral(text);signalReply();}else if(role==='user')clearReply();
 conversation=helpSafeHistory([...conversation,{role,content:String(text)}]);
 const thread=root.querySelector('.kx-help-thread'),article=document.createElement('article');article.className=`kx-help-message ${role}`;
 article.innerHTML=`<small>${esc(role==='user'?L('Tú'):L('Ayuda KOMBAX'))}</small><div data-help-reply></div>${html}`;const body=article.querySelector('[data-help-reply]');if(role==='assistant')renderAssistReadableReply(body,text);else body.textContent=String(text);thread.appendChild(article);thread.scrollTop=thread.scrollHeight;return article;
}
function suggest(){const box=root.querySelector('.kx-help-suggestions');if(!box)return;box.hidden=Boolean(question);box.replaceChildren();if(box.hidden)return;const details=root.querySelector('[data-help-attachments]');if(details&&!details.hidden)box.append(helpButton(Q('import'),()=>{if(!sameScope(epoch))return;details.open=true;details.querySelector('input')?.focus();}));box.append(helpButton(Q('help'),()=>{if(!sameScope(epoch))return;message(Q('clarify'));root.querySelector('#kx-help-question')?.focus();}));}
function guideAction(){return false;}
function showTopic(topic){
 if(!sameScope(epoch)||!helpAudienceAllowed(topic,audienceContext()))return;
 const allowed=guideAction(topic),steps=(topic.steps||[]).map(step=>`<li>${esc(L(step))}</li>`).join('');
 const rules=(topic.rules||[]).length?`<details class="kx-help-notes"><summary>${esc(L('Detalles que conviene revisar'))}</summary><ul>${topic.rules.map(rule=>`<li>${esc(L(rule))}</li>`).join('')}</ul></details>`:'';
 const article=message(L(topic.title),'assistant',`<ol data-guide-full>${steps}</ol><div data-guide-tutorial hidden></div><button type="button" class="btn btn-ghost btn-sm" data-guide-mode>${esc(L('Guiarme paso a paso'))}</button>${!helpTopicAllowed(topic,context)?`<p>${esc(L('Esta función requiere otro rol. Consulta con la administración.'))}</p>`:''}${rules}${allowed?`<button type="button" class="btn btn-ghost btn-sm" data-help-open="${esc(topic.id)}">${esc(L('Ir a esa pantalla'))}</button>`:''}`);
 let guided=false,step=0;
 const mode=article.querySelector('[data-guide-mode]'),tutorial=article.querySelector('[data-guide-tutorial]'),full=article.querySelector('[data-guide-full]');
 const draw=()=>{full.hidden=guided;tutorial.hidden=!guided;mode.textContent=L(guided?'Ver guía completa':'Guiarme paso a paso');if(!guided)return;tutorial.innerHTML=`<small>${esc(L('Paso'))} ${step+1} ${esc(L('de'))} ${topic.steps.length}</small><p>${esc(L(topic.steps[step]))}</p><div><button type="button" class="btn btn-ghost btn-sm" data-guide-prev ${step===0?'disabled':''}>${esc(L('Anterior'))}</button><button type="button" class="btn btn-ghost btn-sm" data-guide-next ${step===topic.steps.length-1?'disabled':''}>${esc(L('Siguiente'))}</button></div>`;tutorial.querySelector('[data-guide-prev]').onclick=()=>{step=Math.max(0,step-1);draw()};tutorial.querySelector('[data-guide-next]').onclick=()=>{step=Math.min(topic.steps.length-1,step+1);draw()};};
 mode.addEventListener('click',()=>{guided=!guided;draw();});

}
function showChoices(){}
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
 const normalized=String(text).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 const routeRequested=intent==='location'||/\b(?:rutas?|paths?)\b/.test(normalized);
 // Explicit navigation questions must actually return navigation. When the
 // question names prealta and image authorization, use both reviewed enrollment
 // steps, not the short conceptual summary from the top-ranked explanation.
 // Never infer access or execute a form/action from this static guide.
 if(routeRequested&&/\b(?:prealta|preinscripcion|inscripcion|nuevo alumno)\b/.test(normalized)&&/\b(?:imagen|foto|autorizacion)\b/.test(normalized)&&audienceContext().kind==='club'){
  const source=(catalog||[]).find(g=>g.id==='enrollments'&&helpAudienceAllowed(g,audienceContext()));
  const steps=source?.steps||[];
  const createStep=steps.find(s=>s.includes('Personas → Nuevo alumno'));
  const eligibilityStep=steps.find(s=>s.includes('Crear inscripción')&&s.includes('prealta'));
  const imageStep=steps.find(s=>s.includes('canales concretos')&&s.includes('Sí público'));
  if(createStep&&eligibilityStep&&imageStep){const reply=message([createStep,eligibilityStep,imageStep].map(L).join('\n\n'));relatedGuide(reply,[source]);return;}
  if(!source){message(R('permission'));return;}
 }
 const detail=selectHelpTopics((topic.explanations||[]).map(x=>({...topic,title:x.title,keywords:x.keywords,concept:x.meaning,steps:x.steps,rules:[...(topic.rules||[]),...x.checks]})),text,audienceContext(),1)[0];
 if(detail)topic=detail;
 if(intent==='procedure'||routeRequested){showTopic(topic);return;}
 const explanation=intent==='purpose'?(topic.purpose||topic.concept):topic.concept;
 const reply=message(explanation?L(explanation):L('La guía recoge la información disponible sobre esta función. Puedes abrirla aquí para revisarla.'));
 relatedGuide(reply,[topic,...topics.slice(1)]);
}
async function loadGuideCatalog(){
 // The previous PWA worker may still control this page during release activation.
 // Give each public guide an exact build URL so it cannot return the old catalog.
 const build=String(window.UW_CONFIG?.release?.build||'');
 const guideUrl=path=>{const url=new URL(path,import.meta.url);if(/^\d{1,10}$/.test(build))url.searchParams.set('build',build);return url;};
 let response=await fetch(guideUrl('../../assets/guides/usage-help-master-r278.json?v=r278'));
 if(!response.ok)response=await fetch(guideUrl('../../assets/guides/usage-help-r272.json?v=r275-natural'));
 if(!response.ok)throw Error('guide_unavailable');return (await response.json()).guides;
}
function clearPendingManagement(){managementRevision++;if(managementOffer){managementOffer.querySelectorAll('button').forEach(button=>button.disabled=true);managementOffer=null;}}
function clearReports(){for(const dispose of reportDisposers.splice(0))try{dispose();}catch{}}
function nativeNavigate(route,captured){if(sameScope(captured))message(Q('unsupported'));}
async function showNativeInlineForm(kind,request='',initial=null){const captured=epoch,snapshot=context,article=message(W('prepare'));article.dataset.helpNativeInline=kind;const valid=()=>sameScope(captured)&&article.isConnected;const setup=await import('../core/repositories.js');const {backend}=await import('../core/backend.js');if(!valid())return true;try{let mounted;const onSaved=()=>{if(valid()&&kind!=='student')message(W('completed'));};if(kind==='student'){const module=await import('./assist-member-form.js');if(!valid())return true;mounted=await module.mountAssistMemberForm(article,{getContext:()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:snapshot.tenantRef}),repos:setup.repos,backend,isCurrent:valid,initialRecords:initial?.records||module.parseAssistMemberInput?.(request)?.records||[],initialMode:initial?.mode||(/\b(?:preinscripci[oó]n|pre-registration|preenrollment)\b/i.test(request)?'new':'existing'),onSaved,locale:helpLocale()});}else{const module=await import('./assist-product-form.js');if(!valid())return true;mounted=await module.mountAssistProductForm(article,{sessionSource:()=>state.session,workspaceSource:usageWorkspaceContext,tenantRef:snapshot.tenantRef,repos:setup.repos,backend,assertCurrent:valid,initialFields:initial?.fields||{},initialFiles:initial?.files||[],reviewOnMount:initial?.review===true,locale:helpLocale(),onSaved});}const dispose=typeof mounted==='function'?mounted:mounted?.dispose;if(!valid()){dispose?.();return true;}if(typeof dispose==='function')reportDisposers.push(dispose);return true;}catch{if(valid())article.remove();return false;}}
function helpButton(label,action){const button=document.createElement('button');button.type='button';button.className='btn btn-ghost btn-sm';button.textContent=label;button.onclick=action;return button;}
function showPlatformBilling(){message(R('platformBillingNotice'));}
function nativeHandoff(article,captured){if(sameScope(captured))article.append(document.createTextNode(' '+Q('unsupported')));}
function offerFileRoute(){const captured=epoch,article=message(R('fileNotice'));const details=root.querySelector('[data-help-attachments]');if(details&&!details.hidden){const button=helpButton(R('fileOpen'),()=>{if(!sameScope(captured)||details.hidden)return;details.open=true;details.scrollIntoView({block:'nearest'});details.querySelector('input')?.focus();});article.append(button);}else{article.append(document.createTextNode(' '+R('permission')));nativeHandoff(article,captured);}}
async function showReportPreview(){const captured=epoch, article=message(W('preview'));try{const module=await import('./assist-report-preview.js');if(!sameScope(captured)||!article.isConnected)return;const dispose=module.mountAssistReportPreview(article,{tenantRef:context.tenantRef,isCurrent:()=>sameScope(captured)&&article.isConnected,locale:helpLocale(),kind:/\b(?:evento|eventos|event|tickets|entradas|competicion|competición)\b/i.test(question)?'event':'auto',onNavigate:route=>nativeNavigate(route,captured),allowNavigation:false});if(typeof dispose==='function')reportDisposers.push(dispose);}catch{if(sameScope(captured))nativeHandoff(article,captured);}}
async function replyFree(text,captured){if(!sameScope(captured))return;if(!catalog)try{catalog=await loadGuideCatalog();}catch{}if(!sameScope(captured))return;const audience=audienceContext(),topics=helpConversationTopics(catalog||[],text,audience,[],4);if(topics.length){guideMemory.remember(context,topics[0],catalog||[],audience);localReply(text,topics);}else message(R('noGuide'));}
function offerClarification(){message(Q('clarify'));}
// A versioned per-device preference, never a credential or permission grant.
const managementApprovalPrefix='kx.assist.credit-consent.v1:';
const managementCreditFallback=new Map();let managementWallet=null,walletSequence=0,quotaWasBusy=false;
function managementApprovalKey(scope){const role=context.role||context.type;return scope?.ref&&scope?.userId&&role?managementApprovalPrefix+encodeURIComponent(JSON.stringify([scope.userId,scope.ref,role])):null;}
function managementApprovalMatches(scope){const k=managementApprovalKey(scope);if(!k)return false;const fallback=managementCreditFallback.get(k);if(fallback===false)return false;try{return localStorage.getItem(k)==='enabled'||fallback===true;}catch{return fallback===true;}}
function rememberManagementApproval(scope){const k=managementApprovalKey(scope);if(!k)return false;try{localStorage.setItem(k,'enabled');managementCreditFallback.delete(k);return true;}catch{managementCreditFallback.set(k,true);return true;}}
function setManagementWallet(scope,credits){walletSequence++;managementWallet=walletLine(credits,scope?.ref)?{scope,credits,at:Date.now()}:null;quotaLine();}
function revokeManagementApproval(){const k=managementApprovalKey(managementScope());if(k){managementCreditFallback.set(k,false);let saved=false;try{localStorage.removeItem(k);saved=localStorage.getItem(k)!=='enabled';}catch{try{localStorage.setItem(k,'disabled');saved=localStorage.getItem(k)==='disabled';}catch{}}if(saved)managementCreditFallback.delete(k);else message(Q('creditRevokeFailure'));}managementWallet=null;clearPendingManagement();quotaLine();}
async function refreshApprovedWallet(captured,force=false){const scope=managementScope();if(!scope||!opened||busy||!sameScope(captured))return;if(!force&&managementWallet?.scope?.ref===scope.ref&&managementWallet?.scope?.userId===scope.userId&&Date.now()-managementWallet.at<15000)return;const version=managementRevision,sequence=++walletSequence,live=()=>opened&&sameScope(captured)&&version===managementRevision&&sequence===walletSequence&&!busy;if(!live())return;try{const ops=await customerOps();if(!live())return;const balance=await ops.aiCredits(scope.ref);if(live())setManagementWallet(scope,balance);}catch{if(live())setManagementWallet(scope,null);}}
function managementScope(){const ref=context.tenantRef;return !publicOnly&&!context.initial&&context.userId&&ref&&(context.kind==='club'&&['direccion','coordinacion','secretaria','economia'].includes(context.role)||context.kind==='profile'&&['marca','federacion','competidor','profesional'].includes(context.type))&&!state.session?.support_mode&&!state.session?.platform_legal_required&&!state.session?.birth_date_required?{ref,userId:context.userId}:null;}
async function verifyManagement(scope,current){if(!scope||!current())return {reason:'scope'};try{const ops=await customerOps();if(!current())return {reason:'scope'};const ticketId=managementTicketId||null;const status=await ops.managementStatus(scope.ref,ticketId);if(!current())return {reason:'scope'};if(status?.ok!==true||status.management!=='20231'||status.tenant_ref!==scope.ref||status.user_id!==scope.userId)return {reason:'scope'};if(status.ai_configured!==true)return {reason:'configuration'};const [dashboard,credits]=await Promise.all([ops.dashboard(scope.ref),ops.aiCredits(scope.ref)]);if(!current())return {reason:'scope'};return {reason:managementEntitlement({status,dashboard,credits,tenantRef:scope.ref,userId:scope.userId,ticketId}),credits,ops};}catch{return {reason:'permission'};}}
function resumeStorageKey(c){if(!c?.userId||!c?.tenantRef||!(c.role||c.type))return null;return 'kx.assist.resume.20232:'+encodeURIComponent([c.userId,c.tenantRef,c.role||c.type].join('|'));}
function clearResumeToken(c){try{const key=resumeStorageKey(c);if(key)sessionStorage.removeItem(key);}catch{}}
function saveResumeToken(c,token){if(typeof token!=='string'||token.length<16||token.length>4096)return;try{const key=resumeStorageKey(c);if(key)sessionStorage.setItem(key,token);}catch{}}
function getResumeToken(c){try{const key=resumeStorageKey(c),v=key&&sessionStorage.getItem(key);return typeof v==='string'&&v.length>=16&&v.length<=4096?v:'';}catch{return '';}}
async function offerResume(captured){
 if(resumeSuppressed||managementTicketId||question||!managementScope())return;
 const snapshot=context,token=getResumeToken(snapshot),role=snapshot.role||snapshot.type;if(!token||!sameScope(captured))return;
 const valid=r=>r?.ok===true&&r.tenant_ref===snapshot.tenantRef&&r.user_id===snapshot.userId&&r.role===role&&typeof r.ticket_id==='string'&&r.ticket_id.length>0&&r.ticket_id.length<=128;
 try{const ops=await customerOps();if(!sameScope(captured)||question||resumeSuppressed)return;const r=await ops.managementResume(snapshot.tenantRef,token);if(!sameScope(captured)||question||resumeSuppressed)return;if(!valid(r)){clearResumeToken(snapshot);return;}
 const article=message(Q('resume')),button=helpButton(Q('resume'),async()=>{if(!sameScope(captured)||question||resumeSuppressed||button.disabled)return;button.disabled=true;try{const fresh=await ops.managementResume(snapshot.tenantRef,token);if(!sameScope(captured)||question||resumeSuppressed)return;if(!valid(fresh)||fresh.ticket_id!==r.ticket_id){clearResumeToken(snapshot);message(R('scope'));return;}managementTicketId=fresh.ticket_id;managementResumeToken=token;message(Q('resumeReady'));}catch{if(sameScope(captured))message(R('permission'));}});article.append(button);
 }catch{if(sameScope(captured))clearResumeToken(snapshot);}
}
function walletLine(credits,tenantRef){if(!credits||!tenantRef||credits.tenant_ref!==tenantRef||credits.available==null||String(credits.available).trim()===''||typeof credits.available==='boolean'||!Number.isFinite(Number(credits.available))||Number(credits.available)<0)return '';const total=Number(credits.plan_total);return R('ready')+': '+String(credits.available)+(credits.plan_total!=null&&String(credits.plan_total).trim()!==''&&typeof credits.plan_total!=='boolean'&&Number.isFinite(total)&&total>=0?' / '+String(total):'')+'\n'+R('sharedWallet');}
async function routeManagementRequest(text){
 const intent=classifyAssistRequest(text);if(intent==='sensitive'){message(R('sensitive'));return;}if(!root.querySelector('[data-help-files]')?.files?.length&&isPlatformBillingQuestion(text)){showPlatformBilling();return;}if(intent==='file'||root.querySelector('[data-help-files]')?.files?.length){offerFileRoute();return;}if(intent==='information'){await replyFree(text,epoch);return;}const localCreation=assistCreationIntent(text);if(!root.querySelector('[data-help-files]')?.files?.length&&localCreation?.kind==='student'&&!localCreation.blocked&&PERMISSIONS.member.includes(context.role)){await beginMember(text);return;}
 clearPendingManagement();const captured=epoch,revision=++managementRevision,scope=managementScope(),article=message(R('processing'));managementOffer=article;article.hidden=managementApprovalMatches(scope);const status=article.querySelector('div');const current=()=>sameScope(captured)&&revision===managementRevision&&article.isConnected;
 const stop=(reason,credits)=>{if(!current())return;setManagementWallet(scope,credits);article.hidden=false;status.textContent=R(reason);article.querySelectorAll('button').forEach(button=>button.disabled=true);nativeHandoff(article,captured);managementOffer=null;};
 const checked=await verifyManagement(scope,current);if(!current())return;if(checked.reason!=='ready'){stop(checked.reason,checked.credits);return;}
 setManagementWallet(scope,checked.credits);
 let consumed=false;
 const cancel=helpButton(R('cancel'),()=>{if(!current()||consumed)return;clearPendingManagement();quotaLine();});
 const send=async(auto=false)=>{
  if(!current()||consumed||(!auto&&busy))return;consumed=true;consent.disabled=cancel.disabled=true;busy=true;
  if(!auto&&!rememberManagementApproval(scope)){busy=false;quotaLine();return;}
  quotaLine();article.hidden=true;status.textContent=L('Preparando respuesta…');
  try{const auth=await verifyManagement(scope,current);if(!current()||!managementApprovalMatches(scope))return;if(auth.reason!=='ready'){setManagementWallet(scope,auth.credits);stop(auth.reason,auth.credits);return;}
   if(!managementTicketId){const created=await auth.ops.createTicket({category:'MANAGEMENT',subject:'KOMBAX Assist',module:'assist',tenant_ref:scope.ref},current);if(!current())return;if(typeof created?.ticket_id!=='string'||!created.ticket_id)throw Error('management_ticket_unverified');managementTicketId=created.ticket_id;}
   const requestId=crypto.randomUUID();const approvedCurrent=()=>current()&&managementApprovalMatches(scope);if(!approvedCurrent())return;
   const result=await auth.ops.chat(managementTicketId,text,'management',requestId,[],{management_requested:true,management_consent:true,tenant_ref:scope.ref,resume_token:managementResumeToken||undefined,assertCurrent:approvedCurrent});
   if(!current())return;if(result?.ok!==true||result.ticket_id!==managementTicketId||typeof result.message!=='string')throw Error('management_result_unverified');
   if(typeof result.resume_token==='string'&&result.resume_token.length>=16&&result.resume_token.length<=4096){managementResumeToken=result.resume_token;saveResumeToken(context,managementResumeToken);}
   article.hidden=true;const reply=message(result.message);
   managementWallet=null;quotaLine();try{const updated=await auth.ops.aiCredits(scope.ref);if(current())setManagementWallet(scope,updated);}catch{/* Balance is unavailable: never invent a value. */}if(!current())return;const action=result.action;if(Array.isArray(result.sources))for(const src of result.sources.slice(0,8)){if(typeof src?.label!=='string'||typeof src?.as_of!=='string')continue;const line=document.createElement('p');line.className='kx-assist-source';line.textContent=Q('source')+': '+src.label.slice(0,120)+' · '+src.as_of.slice(0,40);reply.append(line);}
   managementOffer=null;
   if(action?.requires_confirmation===true&&['workflow_handoff','club_workflow_proposal'].includes(action.type)&&typeof action.workflow_id==='string'&&sameScope(captured))await beginTask(action.workflow_id,text);
  }catch(error){if(current()){article.hidden=false;managementWallet=null;quotaLine();if(error?.status===409&&String(error?.message||error?.code)==='resume_stale'){clearResumeToken(context);managementTicketId='';managementResumeToken='';resumeSuppressed=true;status.textContent=Q('resumeStale');}else{status.textContent=R('failed');nativeHandoff(article,captured);}managementOffer=null;}}
  finally{if(sameScope(captured)){busy=false;quotaLine();}}
 };
 const consent=helpButton(R('consent'),()=>void send(false));
 consent.dataset.helpManagementConsent='true';consent.className='btn btn-primary btn-sm';
 if(managementApprovalMatches(scope)){await send(true);return;}
 status.textContent=Q('management')+' · '+String(context.name||'KOMBAX')+'\n'+walletLine(checked.credits,scope.ref)+'\n'+Q('consent')+'\n'+Q('consentSession');
 article.append(consent,cancel);quotaLine();
}
function dialoguePrompt(field){
 const label=field.label||field.key;
 const lines=[Q('prompt')+' '+label];
 if(field.type==='date')lines.push(Q('formatDate'));if(field.type==='time')lines.push(Q('formatTime'));if(field.type==='weekdays')lines.push(Q('formatDays'));
 if(field.options?.length&&(field.type!=='entity'||field.options.length<=8))lines.push(field.options.map(o=>typeof o==='object'?o.label:o).join(' · '));
 if(!field.required)lines.push(Q('optional'));message(lines.join('\n'));
}
async function collectDialogue({fields,initial={},finish,label,dispose=()=>{},transform=null,intercept=null,resolveField=null}){
 cancelDialogue();const captured=epoch,version=conversationVersion,flow=createConversationFlow(fields,initial);
 const current=()=>sameScope(captured)&&version===conversationVersion;let ended=false;
 const complete=async()=>{if(!current()||ended)return;ended=true;activeConversation=null;await finish(flow.values(),current);};
 const prompt=async field=>{if(!field||!current())return;try{if(resolveField)await resolveField(field,flow.values());if(!current())return;if(field.type==='entity'&&!field.options?.length){cancelDialogue();message(Q('unsupported'));return;}dialoguePrompt(field);}catch{if(current()){cancelDialogue();message(R('permission'));}}};
 activeConversation={dispose:()=>{flow.cancel();dispose();},consume:async value=>{if(!current()||ended)return false;if(intercept&&await intercept(value)){if(current()&&flow.next())await prompt(flow.next());return true;}const result=flow.submit(transform?transform(flow.next(),value):value);if(result.status==='cancelled'){cancelDialogue();message(Q('cancelled'));return true;}if(result.status==='invalid'){message(Q('invalid'));const f=result.field;if(f?.type==='entity'&&f.options?.length>8){const normalized=String(value||'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase();const candidates=f.options.filter(o=>typeof o?.label==='string'&&normalized.length>=3&&o.label.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().includes(normalized)).slice(0,8);if(candidates.length)message(candidates.map(o=>o.label).join(' · '));}await prompt(f);return true;}if(result.status==='done'){await complete();return true;}await prompt(result.field);return true;}};
 if(label)message(label);const next=flow.next();if(next)await prompt(next);else await complete();return true;
}
async function nativeManagementAllowed(captured=epoch){
 if(!sameScope(captured)||!context.tenantRef||!context.userId||state.session?.support_mode)return false;
 const ref=context.tenantRef;try{const ops=await customerOps();if(!sameScope(captured))return false;
 const [access,status]=await Promise.all([ops.guideAccess(ref),ops.usageHelpStatus(ref)]);
 return sameScope(captured)&&access?.allowed===true&&confirmedAudience(status?.audience)?.paid===true;
 }catch{return false;}
}
async function beginMember(request){
 if(!context.userId||context.kind!=='club'||!PERMISSIONS.member.includes(context.role)){message(R('permission'));return true;}
 const captured=epoch;if(!await nativeManagementAllowed(captured)){if(sameScope(captured))message(R('permission'));return true;}const module=await import('./assist-member-form.js');if(!sameScope(captured))return true;
 const mode=/\b(?:preinscripci[oó]n|pre-registration|preenrollment)\b/i.test(request)?'new':'existing';
 const parsed=module.parseAssistMemberInput?.(request)?.records||[];
 if(parsed.length>1){await showNativeInlineForm('student',request,{records:parsed,mode});return true;}
 const initial=parsed[0]?.values||{},actualMode=parsed[0]?.mode||mode;
 const fields=[{key:'nombre',label:Q('memberName'),type:'text',required:true,max:120},{key:'apellidos',label:Q('memberSurname'),type:'text',required:true,max:160},{key:'fecha_nacimiento',label:Q('memberDob'),type:'date',required:true},{key:'email',label:Q('memberEmail'),type:'email',required:false,max:254},{key:'telefono',label:Q('memberPhone'),type:'text',required:false,max:50}];
 return collectDialogue({fields,initial:{...extractConversationLabels(fields,request),...initial},finish:async values=>{await showNativeInlineForm('student',request,{records:[{mode:actualMode,values}],mode:actualMode});}});
}
async function beginFeeVoid(request){cancelDialogue();const captured=epoch;if(!await nativeManagementAllowed(captured)||!['direccion','economia'].includes(context.role)){if(sameScope(captured))message(R('permission'));return true;}const {mountAssistFeeVoid}=await import('./assist-fee-void.js');if(!sameScope(captured))return true;const version=conversationVersion,article=message(Q('review')),current=()=>sameScope(captured)&&version===conversationVersion&&article.isConnected;const mounted=mountAssistFeeVoid(article,{fields:extractFeeVoidFields(request),getContext:()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef}),isCurrent:current,locale:helpLocale(),beforeConfirm:()=>nativeManagementAllowed(captured),onSaved:r=>{if(current()&&r.verified){activeConversation=null;message(Q('completed'));}},onCancel:()=>{if(current())activeConversation=null;}});activeConversation={dispose:()=>mounted.dispose(),consume:async value=>{if(!current())return false;if(isConversationCancel(value)){if(!mounted.hasAttempt?.()){cancelDialogue();message(Q('cancelled'));}return true;}return mounted.consume(value);}};return true;}
async function beginFinance(id,request,fields={}){fields={...extractFinanceFields(request),...fields};
 cancelDialogue();const captured=epoch;if(!await nativeManagementAllowed(captured)){if(sameScope(captured))message(R('permission'));return true;}const version=conversationVersion,article=message(Q('review'));const current=()=>sameScope(captured)&&version===conversationVersion&&article.isConnected;
 try{const module=await import('./assist-finance-chat.js');if(!current())return true;let ended=false;const end=()=>{ended=true;if(current())activeConversation=null;};const mounted=await module.mountAssistFinanceForm(article,{workflowId:id,fields,getContext:()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef}),isCurrent:current,locale:helpLocale(),onSaved:result=>{if(current()){end();if(result?.verified===true||result?.ok===true)message(Q('completed'));}},onCancel:explicit=>{end();if(explicit&&current())message(Q('cancelled'));}});
 if(!current()){mounted?.dispose?.();return true;}if(!ended)activeConversation={dispose:()=>mounted?.dispose?.(),consume:async value=>{if(!current())return false;if(isConversationCancel(value)){if(mounted?.requestCancel)mounted.requestCancel();else{cancelDialogue();message(Q('cancelled'));}return true;}return mounted?.consume?.(value)??false;}};return true;}catch{if(current())article.querySelector('div').textContent=Q('unsupported');return true;}
}
async function teamAdapter(id,locale,current){
 const mod=await import('../core/assist-team-federation-workflows.js');if(!current())return null;
 const spec=mod.teamFederationConversationWorkflows.find(s=>s.id===id);if(!spec)return null;
 const {repos}=await import('../core/repositories.js'),{backend}=await import('../core/backend.js'),{releaseReady}=await import('../core/release-readiness.js');
 const ctx=()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef,fields:{},isCurrent:current,assertCurrent:current,repos,backend,releaseReady,readRpc:(n,a)=>backend.globalReadRpc(n,a),writeRpc:(n,a)=>backend.globalWriteRpc(n,a),locale});
 const base=ctx();const type=context.kind==='club'?'club':context.type;
 if(!current()||!spec.contexts.includes(type)||!(mod.teamFederationWorkflowAvailable?.(id,base)??mod.availableTeamFederationWorkflows?.(base)?.some(s=>s.id===id)??false))return null;
 const fields=[];for(const f of spec.fields){let options=(f.options||[]).map(o=>({value:o,label:mod.teamFederationCopy(o,locale)}));if(f.type==='entity'){const rows=await mod.teamFederationOptions(id,ctx(),f.key);if(!current())return null;options=rows.map(o=>({value:o.id,label:o.label}));}fields.push({...f,label:mod.teamFederationCopy(f.labelKey,locale),options});}
 let prepared=null,used=false;
 return {id,label:mod.teamFederationCopy(spec.labelKey,locale),fields,direct:true,live:current,async prepare(values){prepared=await spec.prepare({...ctx(),fields:values});return prepared;},canExecute:p=>current()&&!used&&p===prepared&&p?.actionId===id,renderPreview(host,p){for(const [key,value] of Object.entries(p?.preview||{})){if(/Id$/.test(key)||value==null||typeof value==='object')continue;const node=document.createElement('p');node.textContent=mod.teamFederationCopy(key,locale)+': '+(typeof value==='string'?mod.teamFederationCopy(value,locale)||value:String(value));host.append(node);}},formatResult(r){return [mod.teamFederationCopy(r.status,locale),mod.teamFederationCopy(r.delivery,locale)].filter(Boolean).join(' · ')||Q('completed');},async execute(p,confirmed){if(!this.canExecute(p)||confirmed!==true)throw Error('confirmation');used=true;const requestId=crypto.randomUUID();let once=false;return mod.executeTeamFederationWorkflow({ctx:ctx(),prepared:p,requestId,consumeConfirmation:proof=>{if(once||!current()||proof?.requestId!==requestId||proof?.actionId!==p.actionId||JSON.stringify(proof.scope)!==JSON.stringify(p.scope)||JSON.stringify(proof.normalized)!==JSON.stringify(p.normalized))return false;once=true;return true;}});},cancel(){used=true;prepared=null;}};
}
async function trainingAdapter(id,locale,current){
 const mod=await import('../core/assist-training-event-workflows.js'),{trainingEventCopy}=await import('../i18n/assist-training-event-copy.js');const C=k=>trainingEventCopy(k,locale);if(!current())return null;
 const spec=mod.trainingEventConversationWorkflows.find(x=>x.id===id);if(!spec)return null;
 const ctx=fields=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef,fields,isCurrent:current,locale});if(!mod.trainingEventWorkflowAvailable(id,ctx({})))return null;
 const fields=[];for(const f of spec.fields){let options=f.options?.map(value=>({value,label:C(value)}));if(f.type==='entity'&&!['member','license'].includes(f.key))options=await mod.trainingEventOptions(id,f.key,ctx({}));if(!current())return null;fields.push({...f,label:C(f.labelKey),options});}
 let prepared=null,used=false;return {id,label:C(spec.labelKey),fields,direct:true,live:current,async resolveField(field,values){if(field.type==='entity'&&['member','license'].includes(field.key))field.options=await mod.trainingEventOptions(id,field.key,ctx(values),values);},async prepare(values){prepared=await mod.prepareTrainingEventWorkflow(id,ctx(values));return prepared;},canExecute:p=>current()&&!used&&p===prepared&&p?.actionId===id,renderPreview(host,p){for(const row of p.preview||[]){const node=document.createElement('p');node.textContent=row.label+': '+row.value;host.append(node);}if(p.hint){const node=document.createElement('p');node.textContent=p.hint;host.append(node);}},formatResult:r=>r.message||Q('completed'),async execute(p,confirmed){if(!this.canExecute(p)||confirmed!==true)throw Error('confirmation');used=true;let once=false;return mod.executeTrainingEventWorkflow({ctx:ctx({}),prepared:p,consumeConfirmation:proof=>{if(once||!current()||proof!==p)return false;once=true;return true;}});},cancel(){used=true;prepared=null;}};
}
function extraTaskIntent(text){
 const t=String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 if(/\b(?:no|nunca|elimina|borra|revoca|cancela)\b/.test(t))return '';
 if(context.kind==='club'&&/\b(?:crea|crear|prepara|registra|programa)\w*\b.*\b(?:clase|sesion|horario)\w*\b/.test(t))return /\b(?:semanal|recurrente|cada semana)\b/.test(t)?'club.schedule.weekly':'club.class.create';
 if(context.kind==='club'&&/\b(?:registra|anota|marca|actualiza)\w*\b.*\basistencia\b/.test(t))return 'club.attendance.record';
 if(context.kind==='club'&&/\b(?:crea|crear|prepara)\w*\b.*\bevento\b.*\binterno\b/.test(t))return 'club.event.internal.create';
 if(context.kind==='club'&&/\b(?:inscribe|inscribir|proponer|propone)\w*\b.*\b(?:federad[oa]|competidor|inscripcion)\w*\b/.test(t))return 'club.registration.propose';
 if(context.kind==='club'&&/\b(?:crea|prepara|redacta|escribe)\w*\b.*\b(?:aviso|comunicado)\w*\b/.test(t)&&!/\b(?:evento|competicion)\w*\b/.test(t))return workspaceTaskIdAvailable('club.notice.draft',helpLocale())?'club.notice.draft':'club.notice.coordinator';
 if(context.kind==='club'&&/\b(?:crea|registra|prepara|genera)\w*\b.*\b(?:cobro|cargo|cuota)\w*\b/.test(t)){if(/\b(?:recurrente|mensual|automatizado)\b/.test(t))return 'club.charge.recurring';if(/\b(?:puntual|inmediato|externo)\b/.test(t))return 'club.charge.oneoff';if(/\b(?:alumno|socio)\w*\b/.test(t))return 'club.charge.member';if(/\b(?:cobro|cargo)\b/.test(t))return 'club.charge.oneoff';}

 if(/\b(?:invita|invitar|incorpora|anade|crea)\w*\b.*\b(?:equipo|administrador|secretari[oa]|tesorer[oa]|monitor|tecnic[oa]|colaborador)\w*\b/.test(t))return context.kind==='club'?'club.team.invite':context.type==='federacion'?'federation.team.invite':'profile.team.invite';
 if(/\b(?:solicita|tramita|presenta)\w*\b.*\blicencia\w*\b/.test(t)&&context.kind==='club')return 'club.license.submit';
 if(/\b(?:revisa|aprueba|rechaza|valida)\w*\b.*\blicencia\w*\b/.test(t)&&context.type==='federacion')return 'federation.license.review';
 if(/\b(?:crea|prepara|solicita|coordina)\w*\b.*\b(?:coordinacion|afiliacion|club afiliado)\w*\b/.test(t))return context.kind==='club'?'club.coordination.create':context.type==='federacion'?'federation.coordination.create':'';
 return '';
}
async function beginEditorial(kind,mode,request,providedFile=null){
 const captured=epoch,{releaseReady}=await import('../core/release-readiness.js');if(!sameScope(captured))return true;if(!releaseReady('assistEditorialDrafts20233')){message(Q('unsupported'));return true;}if(mode!=='list'&&!await nativeManagementAllowed(captured)){if(sameScope(captured))message(R('permission'));return true;}
 const [{mountAssistEditorialDraft},{socialDraftCopy},{noticeImageAllowed}]=await Promise.all([import('./assist-social-drafts.js'),import('../i18n/assist-social-drafts-copy.js'),import('../core/assist-notice-draft.js')]);if(!sameScope(captured))return true;const L=k=>socialDraftCopy(k,helpLocale());let file=providedFile;
 const mount=async(values,current)=>{if(!current())return;const article=message(Q('review')),take=()=>{const files=Array.from(root?.querySelector('[data-help-files]')?.files||[]);if(files.length!==1||!noticeImageAllowed(files[0]))return false;file=files[0];return true;};if(kind==='social')take();const mounted=mountAssistEditorialDraft(article,{kind,mode,body:values.body||'',file,getContext:()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef}),isCurrent:()=>current()&&article.isConnected,locale:helpLocale(),beforeConfirm:()=>nativeManagementAllowed(captured),onSaved:r=>{if(current()){activeConversation=null;if(r?.verified===true||r?.ok===true)message(Q('completed'));}},onCancel:()=>{if(current())activeConversation=null;}});activeConversation={dispose:()=>mounted.dispose(),consume:async text=>{if(!current())return false;if(isConversationCancel(text)){cancelDialogue();message(Q('cancelled'));return true;}if(kind==='social'&&/^(?:adjunta|añade|anade|usa|attach|use)\b/i.test(text)&&take())return mounted.attach(file);return mounted.consume(text);}};};
 if(mode!=='create'){cancelDialogue();const version=conversationVersion;await mount({},()=>sameScope(captured)&&version===conversationVersion);return true;}
 const fields=[{key:'body',label:L('editText'),required:true,type:'textarea',max:4000,aliases:['texto','contenido','body','text']}];return collectDialogue({fields,initial:extractConversationLabels(fields,request),finish:mount});
}
async function beginNotice(request,notice,providedFile=null){
 const captured=epoch;if(!await nativeManagementAllowed(captured)){if(sameScope(captured))message(R('permission'));return true;}
 const [{mountAssistNoticeDraft},{noticeDraftCopy},{clubWorkflowCopy},{noticeImageAllowed}]=await Promise.all([import('./assist-notice-draft.js'),import('../i18n/assist-notice-draft-copy.js'),import('../i18n/assist-club-workflows-copy.js'),import('../core/assist-notice-draft.js')]);if(!sameScope(captured))return true;
 const copy=k=>clubWorkflowCopy(k,helpLocale());const fields=[{key:'title',label:copy('title'),required:true,type:'text',max:160},{key:'body',label:copy('body'),required:true,type:'textarea',max:4000},{key:'audience',label:copy('audience'),required:true,type:'choice',options:['todos','familias','monitores'].map(value=>({value,label:copy(value)}))}];
 let file=providedFile;const take=()=>{const files=Array.from(root?.querySelector('[data-help-files]')?.files||[]);if(files.length!==1||!noticeImageAllowed(files[0]))return false;file=files[0];return true;};

 return collectDialogue({fields,initial:extractConversationLabels(fields,request),intercept:async value=>/^(?:adjunta|añade|anade|usa|attach|use)\b/i.test(value)&&take(),finish:async(values,current)=>{
 if(!current())return;take();const article=message(Q('review'));const mounted=mountAssistNoticeDraft(article,{getContext:()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef}),isCurrent:()=>current()&&article.isConnected,locale:helpLocale(),fields:{...values,type:notice.type},file,beforeConfirm:()=>nativeManagementAllowed(captured),onSaved:r=>{if(current()){activeConversation=null;if(r?.verified)message(Q('completed'));}},onCancel:()=>{if(current())activeConversation=null;}});
 activeConversation={dispose:()=>mounted.dispose(),consume:async text=>{if(!current())return false;if(isConversationCancel(text)){cancelDialogue();message(Q('cancelled'));return true;}if(/^(?:adjunta|añade|anade|usa|attach|use)\b/i.test(text)&&take())return mounted.attach(file);message(noticeDraftCopy('review',helpLocale()));return true;}};
 }});
}
async function beginPublicEventDraft(kind,request){
 const captured=epoch;if(!await nativeManagementAllowed(captured)){if(sameScope(captured))message(R('permission'));return true;}
 const [{createAssistEventDraft},{assistEventDraftCopy},{repos}]=await Promise.all([import('../core/assist-event-draft.js'),import('../i18n/assist-event-draft-copy.js'),import('../core/repositories.js')]);if(!sameScope(captured))return true;
 const copy=k=>assistEventDraftCopy(k,helpLocale());
 if(kind==='choose'){const choices=[...(context.kind==='club'?[{value:'internal',label:copy('internal')}]:[]),{value:'open',label:copy('open')},{value:'federated',label:copy('federated')}];return collectDialogue({fields:[{key:'kind',label:copy('choose'),type:'choice',required:true,options:choices}],finish:async values=>{if(!sameScope(captured))return;if(values.kind==='internal')await beginTask('club.event.internal.create',request);else await beginPublicEventDraft(values.kind,request);}});}
 if(kind==='internal')return beginTask('club.event.internal.create',request);
 const ctx=()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef});
 const draft=createAssistEventDraft({getContext:ctx,isCurrent:()=>sameScope(captured),repos});
 if(kind==='federated'&&!draft.model){message(copy('federatedPending'));return true;}
 try{await draft.authority();}catch{if(sameScope(captured))message(copy('denied'));return true;}
 const fields=[{key:'title',type:'text',required:true,max:180},{key:'date',type:'date',required:true},{key:'start',type:'time',required:true},{key:'end',type:'time',required:false},{key:'location',type:'text',required:true,max:220},{key:'city',type:'text',max:120},{key:'country',type:'text',max:120},{key:'summary',type:'text',max:500},{key:'description',type:'textarea',max:4000},{key:'audience',type:'choice',required:true,options:['public','selected_clubs'].map(value=>({value,label:copy(value)}))}].filter(f=>draft.model||f.key!=='audience').map(f=>({...f,label:copy(f.key)}));

 return collectDialogue({fields,initial:extractConversationLabels(fields,request),finish:async (values,current)=>{
  let p;try{p=await draft.prepare({...values,eventClass:kind});if(!current())return;}catch{if(current())message(copy('denied'));return;}
  const article=message(copy('preview'));const list=document.createElement('dl');for(const [k,v] of Object.entries({title:p.nombre,date:p.fecha_inicio+' · '+p.zone,end:p.fecha_fin,location:p.lugar_nombre,city:p.municipio,country:p.pais,summary:p.resumen,description:p.descripcion,audience:p.audience?copy(p.audience):null}).filter(([,v])=>v)){const term=document.createElement('dt'),data=document.createElement('dd');term.textContent=copy(k);data.textContent=String(v);list.append(term,data);}article.append(list);
  let used=false;const cancel=helpButton(Q('cancel'),()=>{used=true;confirm.disabled=cancel.disabled=true;activeConversation=null;message(Q('cancelled'));});
  const confirm=helpButton(copy('confirm'),async()=>{if(used||busy||!current())return;used=true;confirm.disabled=cancel.disabled=true;activeConversation=null;busy=true;quotaLine();try{if(!await nativeManagementAllowed(captured)||!current())return;const out=await draft.confirm(true);if(current()&&out.verified){message(copy('saved'));message(copy('visual'));message(copy('tickets'));}}catch{if(current())message(copy('failed'));}finally{if(sameScope(captured)){busy=false;quotaLine();}}});
  confirm.className='btn btn-primary';article.append(confirm,cancel);activeConversation={dispose:()=>{used=true;},consume:async text=>{if(!current())return false;if(isConversationCancel(text)){cancel.click();return true;}message(copy('preview'));return true;}};
 }});
}
async function eventShowcaseRequest(question,captured){
 const [{assistEventDraftIntent},{assistEventDraftCopy}]=await Promise.all([import('../core/assist-event-draft.js'),import('../i18n/assist-event-draft-copy.js')]);if(!sameScope(captured))return true;
 const kind=assistEventDraftIntent(question);if(kind){await beginPublicEventDraft(kind,question);return true;}
 const q=String(question||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase(),L=k=>assistEventDraftCopy(k,helpLocale());
 if(/\b(?:evento|events|eventos|ticketing|entradas|tickets)\b/.test(q)&&/\b(?:banner|cartel|portada|foto|imagen)\b/.test(q)){message(L('visual'));return true;}
 if(/\b(?:ticketing|entradas|tickets|billetterie|biglietti)\b/.test(q)&&/\b(?:configur\w*|activ\w*|emit\w*|compr\w*|vend\w*|solicit\w*|mis)\b/.test(q)){message(L('tickets'));return true;}
 if(/\b(?:solicit\w*|particip\w*|inscrib\w*)\b.*\b(?:evento|events|eventos)\b/.test(q)&&!/\b(?:competidor|federado|licencia)\b/.test(q)){message(L('request'));return true;}
 if(/\b(?:public\w*|activ\w*|vend\w*)\b.*\b(?:producto|showcase|ficha)\b/.test(q)){message(L('publish'));return true;}
 return false;
}
async function assistNewClubFlows(question,captured){
 const norm=String(question||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 const [{assistCustomClassIntent,createAssistCustomClass},{customClassCopy},{repos},{client},{releaseReady}]=await Promise.all([import('../core/assist-custom-class.js'),import('../i18n/custom-class-copy.js'),import('../core/repositories.js'),import('../core/backend.js'),import('../core/release-readiness.js')]);if(!sameScope(captured))return true;
 const L=k=>customClassCopy(k,helpLocale());const isClass=assistCustomClassIntent(question),isSheet=/^(?:prepara\w*|crea\w*|genera\w*|prepare|create)\b/.test(norm)&&/\b(?:hoja de inscripcion|enrollment sheet|registration sheet)\b/.test(norm);
 if(!isClass&&!isSheet)return false;
 if(context.kind!=='club'||!await nativeManagementAllowed(captured)||!sameScope(captured)){if(sameScope(captured))message(R('permission'));return true;}
 const getContext=()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef});
 const uniqueOptions=(rows,label)=>{const counts=new Map();for(const r of rows){const k=label(r);counts.set(k,(counts.get(k)||0)+1);}return rows.filter(r=>counts.get(label(r))===1).map(r=>({value:r.id,label:label(r)}));};
 if(isSheet){const mod=await import('../modules/enrollment-sheet-admin.js'),{enrollmentSheetCopy:S}=await import('../i18n/enrollment-sheet-copy.js');if(!sameScope(captured)||!mod.enrollmentSheetAllowed()){message(R('permission'));return true;}const club=state.session.club_id,actor=state.session.id,live=()=>sameScope(captured)&&state.session.club_id===club&&state.session.id===actor&&mod.enrollmentSheetAllowed();
  let options;try{const p=new URLSearchParams();p.set('select',['id','club_id','nombre','apellidos','estado'].join(','));p.set('club_id',['eq',club].join('.'));p.set('estado','in.(activo,prealta)');p.set('limit','500');p.set('order',['apellidos','nombre','id'].map(field=>field+'.asc').join(','));const rows=await client.request('/rest/v1/socios?'+p,{method:'GET',assertCurrent:live});if(!live()||!Array.isArray(rows)||rows.some(r=>r.club_id!==club))throw Error('scope');options=uniqueOptions(rows,r=>[r.nombre,r.apellidos].join(' '));}catch{if(live())message(R('permission'));return true;}
  if(!options.length){message(Q('unsupported'));return true;}const fields=[{key:'member',label:S.student,aliases:['alumno','socio'],type:'entity',required:true,options},{key:'title',label:S.documentTitle,aliases:['titulo'],type:'text',required:false,max:100},{key:'fee',label:S.fee,aliases:['cuota','coste'],type:'textarea',required:false,max:350},{key:'terms',label:S.terms,aliases:['avisos','condiciones'],type:'textarea',required:false,max:2200}];const initial=extractConversationLabels(fields,question);const natural=question.match(/hoja de inscripci[oó]n (?:para|de) (?:el |la )?(?:alumno |alumna )?([^;,]+)(?:;|,|$)/i);if(natural&&!initial.member)initial.member=natural[1].trim();
  return collectDialogue({fields:[fields[0]],initial,finish:async values=>{if(!live())return;const article=message(S.prepareHint);let closed=false,dispose=null;const valid=()=>!closed&&live()&&article.isConnected;reportDisposers.push(()=>{closed=true;dispose?.();article.replaceChildren();});dispose=await mod.openEnrollmentSheet(values.member,{host:article,isCurrent:valid,initial,beforePrepare:()=>nativeManagementAllowed(captured)});if(!valid())dispose?.();}});
 }
 if(!releaseReady('customClasses20236')){message(Q('unsupported')+' · '+L('title'));return true;}const ctl=createAssistCustomClass({getContext,isCurrent:()=>sameScope(captured),repos,client,locale:helpLocale()});if(!ctl.live()){message(R('permission'));return true;}let groups;try{groups=await ctl.groups();}catch{message(R('permission'));return true;}if(!ctl.live())return true;
 const options=[{value:'none',label:L('standalone')},...uniqueOptions(groups,g=>g.nombre)];const fields=[{key:'group',label:L('optionalGroup'),aliases:['grupo'],type:'entity',required:false,options},{key:'title',label:L('name'),aliases:['nombre','titulo'],type:'text',max:100},{key:'date',label:L('date'),aliases:['fecha'],type:'date',required:true},{key:'start',label:L('start'),aliases:['inicio','hora'],type:'time',required:true},{key:'end',label:L('end'),aliases:['fin'],type:'time'},{key:'exercises',label:L('exercises')+' · '+L('limit')+' (A; B|reps=10|rounds=3)',aliases:['ejercicios'],type:'textarea',required:true,max:1500}];const monitorField={key:'monitor',label:L('standaloneMonitor'),aliases:['monitor','entrenador','coach'],type:'entity'};const initial=extractConversationLabels([...fields,monitorField],question);if(/\b(?:sin grupo|individual|independiente|standalone)\b/.test(norm))initial.group=L('standalone');
 const review=async values=>{if(!ctl.live())return;let p;try{p=await ctl.prepare(values);}catch{if(ctl.live())message(L('invalid'));return;}const article=message(Q('review'));const list=document.createElement('ul');for(const line of [p.plan.title||L('title'),p.groupName||L('standalone'),L('monitor')+': '+(p.monitorName||(ctl.role==='monitor'?L('monitor'):L('noMonitor'))),p.date+' · '+p.start+(p.end?'–'+p.end:''),...p.plan.exercises.map(x=>[x.kind==='custom'?x.name:L(x.kind),x.duration_min?L('duration')+': '+x.duration_min:'',x.rounds?L('rounds')+': '+x.rounds:'',x.reps?L('reps')+': '+x.reps:'',x.intensity?L(x.intensity):''].filter(Boolean).join(' · '))]){const li=document.createElement('li');li.textContent=line;list.append(li);}article.append(list);let used=false;const cancel=helpButton(Q('cancel'),()=>{used=true;confirm.disabled=cancel.disabled=true;activeConversation=null;message(Q('cancelled'));});const confirm=helpButton(L('save'),async()=>{if(used||busy||!ctl.live())return;used=true;confirm.disabled=cancel.disabled=true;activeConversation=null;busy=true;quotaLine();try{if(!await nativeManagementAllowed(captured)||!ctl.live())throw Error('scope');await ctl.execute(p,true);if(ctl.live())message(L('saved'));}catch{if(ctl.live())message(L('unconfirmed'));}finally{if(sameScope(captured)){busy=false;quotaLine();}}});confirm.className='btn btn-primary';article.append(confirm,cancel);activeConversation={dispose:()=>{used=true;},consume:async value=>{if(isConversationCancel(value))cancel.click();else message(Q('review'));return true;}};};
 return collectDialogue({fields,initial,finish:async values=>{if(!ctl.live())return;if(values.group&&values.group!=='none'||ctl.role==='monitor')return review(values);try{const ms=await ctl.monitors();if(!ctl.live())return;const opts=[{value:'none',label:L('noMonitor')},...uniqueOptions(ms,m=>m.name)];return collectDialogue({fields:[{...monitorField,options:opts}],initial:{monitor:initial.monitor},finish:v=>review({...values,...v})});}catch{if(ctl.live())message(R('permission'));}}});
}
async function beginTask(id,request='',initial={}){
 if(!id||!context.userId||publicOnly||context.initial)return false;
 if(id==='club.student.create')return beginMember(request);
 if(['club.notice.draft','club.notice.coordinator'].includes(id))return beginNotice(request,{kind:'notice',type:/cartel/i.test(request)?'cartel':'noticia'});
 if(/^club\.charge\.(?:oneoff|member|recurring)$/.test(id))return beginFinance(id,request,initial);
 if(id==='club.report.generate'){await showReportPreview();return true;}
 if(id==='brand.catalog.product')return beginProduct(request);
 const captured=epoch;if(id==='buyer.showcase.save'){message(Q('unsupported'));return true;}if(!await nativeManagementAllowed(captured)){if(sameScope(captured))message(R('permission'));return true;}let adapter;
 try{const training=['club.class.create','club.schedule.weekly','club.attendance.record','club.event.internal.create','club.registration.propose'].includes(id);if(id==='club.license.internalDraft'){const {credentialDialogueAdapter}=await import('./assist-credential-workflows.js');adapter=await credentialDialogueAdapter(id,{getContext:()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef}),isCurrent:()=>sameScope(captured),locale:helpLocale()});}else adapter=training?await trainingAdapter(id,helpLocale(),()=>sameScope(captured)):await conversationWorkflowAdapter(id,helpLocale(),()=>sameScope(captured));if(!adapter&&/^(?:club\.team\.|federation\.team\.|profile\.team\.|(?:federation|club)\.coordination\.|federation\.license\.review|club\.license\.submit)/.test(id))adapter=await teamAdapter(id,helpLocale(),()=>sameScope(captured));}catch{}
 if(!sameScope(captured))return true;if(!adapter){message(R('permission'));return true;}
 // Form-only capabilities are never redirected or falsely presented as executed.
 if(!adapter.direct){message(adapter.help||adapter.label+' · '+Q('unsupported'));return true;}
 const ask=async fields=>collectDialogue({fields:adapter.fields,initial:fields,label:adapter.label,resolveField:adapter.resolveField,dispose:()=>adapter.cancel(),finish:async(values,current)=>{
  let p;try{p=await adapter.prepare(values);if(!current())return;}catch{if(current()){message(Q('invalid'));await ask({});}return;}
  const article=message(Q('review'));adapter.renderPreview(article,p);
  if(!adapter.canExecute(p)){article.append(document.createTextNode(' '+Q('unsupported')));return;}
  let consumed=false;const live=()=>current()&&article.isConnected&&!consumed;const edit=helpButton(Q('edit'),async()=>{if(!live())return;consumed=true;adapter.cancel();edit.disabled=confirm.disabled=cancel.disabled=true;await beginTask(id,request,values);});
  const cancel=helpButton(Q('cancel'),()=>{if(!live())return;consumed=true;activeConversation=null;adapter.cancel();edit.disabled=confirm.disabled=cancel.disabled=true;message(Q('cancelled'));});
  const confirm=helpButton(Q('confirm'),async()=>{if(!live()||busy)return;consumed=true;activeConversation=null;edit.disabled=confirm.disabled=cancel.disabled=true;busy=true;quotaLine();try{if(!await nativeManagementAllowed(captured)||!current()){if(current())message(R('permission'));return;}const result=await adapter.execute(p,true);if(current()){message(result?.ok===true||result?.verified===true||result?.status==='saved'?(adapter.formatResult?.(result)||Q('completed')):R('failed'));if(id==='club.event.internal.create'&&result?.verified===true&&typeof result.eventId==='string'){const {releaseReady}=await import('../core/release-readiness.js');if(current()&&releaseReady('clubEventCover20235')){const cover=message(''),{mountClubEventCover20235}=await import('../modules/club-event-cover-20235.js');if(current())await mountClubEventCover20235(cover,result.eventId,{manage:true});}}}}catch{if(current())message(R('failed'));}finally{if(sameScope(captured)){busy=false;quotaLine();}}});confirm.className='btn btn-primary';article.append(confirm,edit,cancel);
  activeConversation={dispose:()=>{consumed=true;adapter.cancel();},consume:async text=>{if(!current())return false;if(isConversationCancel(text)){cancel.click();activeConversation=null;return true;}message(Q('review'));return true;}};
 }});
 return ask({...extractConversationLabels(adapter.fields,request),...initial});
}
async function beginProduct(request,provided={}){
 const captured=epoch;if(!await nativeManagementAllowed(captured)){if(sameScope(captured))message(R('permission'));return true;}
 const [module,dialogue,{assistProductCopy},setup,{backend}]=await Promise.all([import('./assist-product-form.js'),import('../core/assist-product-dialogue.js'),import('../i18n/assist-product-form-copy.js'),import('../core/repositories.js'),import('../core/backend.js')]);
 if(!sameScope(captured))return true;const label=k=>assistProductCopy(k,helpLocale())||k;
 let controller;try{controller=await module.createAssistProductController({sessionSource:()=>state.session,workspaceSource:usageWorkspaceContext,tenantRef:context.tenantRef,repos:setup.repos,backend,assertCurrent:()=>sameScope(captured)});}catch{if(sameScope(captured))message(label('blocked'));return true;}
 if(!sameScope(captured))return true;
 const fields=dialogue.productDialogueFields(controller.categories,label),initial=dialogue.productDialogueSeed(request,fields,provided.fields||{});let files=[...(provided.files||[])];
 const takePhotos=()=>{try{const selected=attachmentConversation?.takeForProduct?.()||[];if(selected.length){files=selected.slice(0,4);message(label('photos')+': '+files.length);return true;}}catch{}return false;};
 const intercept=async value=>/^(?:adjunta|anade|añade|usa|utiliza|attach|use|add)\s+(?:esta|estas|la|las|this|these|the)?\s*(?:foto|fotos|imagen|imagenes|imágenes|photo|photos|image|images)\b/i.test(String(value||'').trim())&&takePhotos();
 return collectDialogue({fields:fields.filter(f=>f.required),initial,transform:dialogue.normalizeProductAnswer,intercept,finish:async values=>{
  if(!sameScope(captured))return;const price=dialogue.productPriceField(values.mode,label);
  const review=async priceValues=>{if(!sameScope(captured))return;takePhotos();await showNativeInlineForm('product',request,{fields:{...values,...(initial.type?{type:initial.type}:{}),...priceValues},files,review:true});};
  // Price is required only for the intended sale. For an informative display,
  // keep an explicitly supplied reference price, or leave it empty.
  if(!price.required){await review(initial.price!=null?{price:initial.price}:{});return;}
  await collectDialogue({fields:[price],initial:{price:initial.price},transform:dialogue.normalizeProductAnswer,intercept,finish:review});
 }});
}
async function beginChargeRead(intent,request,captured,parse){
 const {releaseReady}=await import('../core/release-readiness.js'),{chargeCopy}=await import('../i18n/assist-charge-read-copy.js');const copy=k=>chargeCopy(k,helpLocale());
 if(!sameScope(captured))return;if(!releaseReady('assistChargeRead20232')){message(copy('failed'));return;}
 const render=async exact=>{if(!sameScope(captured)||!releaseReady('assistChargeRead20232')||exact.needsInput)return;const article=message('');const {backend}=await import('../core/backend.js'),ui=await import('./assist-charge-read.js');if(!sameScope(captured)||!article.isConnected)return;const dispose=ui.mountAssistChargeRead(article,{intent:exact,tenantRef:context.tenantRef,isCurrent:()=>sameScope(captured)&&article.isConnected,locale:helpLocale(),sessionSource:()=>state.session,backend,conversation:true});if(typeof dispose==='function')reportDisposers.push(dispose);};
 if(!intent.needsInput){await render(intent);return;}
 cancelDialogue();const version=conversationVersion,live=()=>sameScope(captured)&&version===conversationVersion;message(copy('clarify'));
 // Unsupported state/month filters are never silently dropped. The follow-up
 // must either be an unambiguous new read or a supported exact member/ref/year.
 const unsupported=/\b(?:pendiente|pagado|vencido|mes|month|paid|pending|overdue|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/i.test(request);
 activeConversation={dispose:()=>{},consume:async value=>{if(!live())return false;if(isConversationCancel(value)){cancelDialogue();message(Q('cancelled'));return true;}const fresh=parse(value);if(fresh&&!fresh.needsInput){activeConversation=null;await render(fresh);return true;}
  const v=String(value||'').trim();let exact=null;
  if(!unsupported){const ref=v.match(/^(?:referencia\s*:\s*)?((?:DEMO-)?CP-\d{8,20}|KX-[0-9A-F]{32})$/i)?.[1];const year=v.match(/^(?:a[nñ]o\s*:\s*)?(20\d{2})$/i)?.[1];const full=v.replace(/^(?:alumno|socio|member|student)\s*:\s*/i,'');
   if(ref)exact={...intent,reference:ref,member:'',needsInput:false};else if(year)exact={...intent,year:Number(year),needsInput:false};else if(full.length<=120&&/^[\p{L}][\p{L} .'-]*\s+[\p{L}][\p{L} .'-]*$/u.test(full))exact={...intent,member:full,needsInput:false};}
  if(exact){activeConversation=null;await render(exact);return true;}message(copy('clarify'));return true;}};
}
async function readNativeConversation(request,captured){
 const query=conversationReadIntent(request,context);if(!query||!context.tenantRef||!context.userId)return false;
 const ref=context.tenantRef,actor=context.userId;
 try{const ops=await customerOps();if(!sameScope(captured))return true;const result=await ops.managementRead(ref,query.kind,query.period);if(!sameScope(captured))return true;
 if(result?.ok!==true||result.tenant_ref!==ref||result.user_id!==actor||result.query_kind!==query.kind||result.provider_used!==false){message(R('scope'));return true;}
 const rows=projectConversationRead(result.data,helpLocale());if(!rows.length){message(R('noGuide'));return true;}
 const article=message(rows.map(row=>row.label+': '+row.display).join('\n'));
 const period=result.period;if(period&&typeof period==='object'){const y=Number(period.year),m=Number(period.month),from=String(period.from||period.start||''),to=String(period.to||period.end||'');const validDate=v=>/^20\d{2}-\d{2}-\d{2}$/.test(v);const line=document.createElement('p');line.className='kx-assist-source';line.textContent=validDate(from)&&validDate(to)?from+' – '+to:Number.isInteger(y)&&y>=2000&&y<=2099?String(y)+(Number.isInteger(m)&&m>=1&&m<=12?' / '+String(m).padStart(2,'0'):''):'';if(line.textContent)article.append(line);}
 if(result.period_unsupported===true||Array.isArray(result.unavailable)&&result.unavailable.length){const line=document.createElement('p');line.className='kx-assist-source';line.textContent=Q('partial');article.append(line);}
 for(const src of (Array.isArray(result.sources)?result.sources:[]).slice(0,8)){if(typeof src?.label!=='string'||typeof src?.as_of!=='string')continue;const line=document.createElement('p');line.className='kx-assist-source';line.textContent=Q('source')+': '+src.label.slice(0,120)+' · '+src.as_of.slice(0,40);article.append(line);}return true;
 }catch{if(sameScope(captured))message(R('permission'));return true;}
}
// Preserve keyboard continuity after disabling a focused submit button. Browsers differ:
// some blur to BODY/HTML, others retain the original submit until it is re-enabled.
// A later pointer/key/focus transition is user intent: do not reclaim that focus.
function trackComposerFocus(input){
 const form=input?.closest('[data-help-composer]'),panel=input?.closest('#kx-usage-help-panel'),origin=document.activeElement;
 if(!form?.contains(origin))return ()=>{};
 let interrupted=false;const interaction=()=>{interrupted=true;};
 const focus=e=>{if(e.target!==origin&&e.target!==document.body&&e.target!==document.documentElement)interaction();};
 document.addEventListener('pointerdown',interaction,true);document.addEventListener('keydown',interaction,true);document.addEventListener('focusin',focus,true);
 return restore=>{
  document.removeEventListener('pointerdown',interaction,true);document.removeEventListener('keydown',interaction,true);document.removeEventListener('focusin',focus,true);
  if(!restore||interrupted||!input?.isConnected||input.disabled||!panel?.isConnected||panel.hidden||root?.hidden||root?.querySelector('#kx-help-question')!==input||!input.getClientRects().length)return;
  const active=document.activeElement,originSubmit=origin===form.querySelector('button[type="submit"]');
  if(active===document.body||active===document.documentElement||(originSubmit&&active===origin))input.focus({preventScroll:true});
 };
}
async function answer(){
 sync();if(busy||!opened||root.hidden)return;const input=root.querySelector('#kx-help-question'),text=String(input?.value||'').trim().slice(0,1500);if(!text)return;
 const captured=epoch,returnFocus=trackComposerFocus(input);
 try{questionHistory=helpSafeHistory(conversation);question=text;const creditDetails=root.querySelector('#kx-help-credit-details');if(creditDetails){creditDetails.hidden=true;root.querySelector('[data-help-credit]')?.setAttribute('aria-expanded','false');}message(question,'user');input.value='';root.querySelector('.kx-help-suggestions').hidden=true;busy=true;quotaLine();
  await new Promise(resolve=>requestAnimationFrame(resolve));if(!sameScope(captured))return;
  clearPendingManagement();const fileSelected=Boolean(root.querySelector('[data-help-files]')?.files?.length);
  const intent=classifyAssistRequest(question,{fileSelected});if(intent==='sensitive'){message(R('sensitive'));return;}
  if(activeConversation&&await activeConversation.consume(question))return;
  if(!fileSelected&&context.userId&&!publicOnly&&!context.initial&&context.kind==='club'){const {assistDebtForgivenessIntent}=await import('../core/assist-fee-void.js');if(!sameScope(captured))return;if(assistDebtForgivenessIntent(question)){message(Q('debtForgiveness'));return;}}
  if(context.userId&&!publicOnly&&!context.initial&&!fileSelected){const {interclubGuideIntent,interclubGuideAnswer}=await import('../core/assist-interclub-guide-20249.js');if(!sameScope(captured))return;if(/\binterclub\b/i.test(question)&&interclubGuideIntent(question)){const {releaseReady}=await import('../core/release-readiness.js');if(!sameScope(captured))return;message(interclubGuideAnswer(question,{session:state.session,enabled:releaseReady('interclubPrivate20249'),cameraEnabled:releaseReady('interclubCamera20249'),locale:helpLocale()}));return;}}
  if(routineGuideIntent(question,{fileSelected})){const {releaseReady}=await import('../core/release-readiness.js');if(sameScope(captured))message(TimerCopy(!customClassRole(state.session)?'routineGuideDenied':releaseReady('classTimerRoutineNext')?'routineGuideOn':'routineGuideOff'));return;}
  if(!fileSelected&&/(?:multimedia|portada|galer|cover|gallery|couverture|capa|copertina|titelbild|ภาพปก|แกลเลอรี|larawan)/iu.test(question)){const {clubEventMediaGuide,clubEventMediaGuideAnswer}=await import('../core/assist-club-event-media-guide.js');if(!sameScope(captured))return;const plan=clubEventMediaGuide(question,{session:publicOnly||context.initial||!context.userId?null:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef},{fileSelected,clubRoutes:getClubRoutes()});if(plan){message(clubEventMediaGuideAnswer(plan,helpLocale()));return;}}
  if(!fileSelected&&/(?:arena|resultad|results board|tableau des r|tabellone|ergebnistafel|กระดานผล|resulta na board)/iu.test(question)){const {arenaResultsGuide,arenaResultsGuideAnswer}=await import('../core/assist-arena-results-guide.js');if(!sameScope(captured))return;const plan=arenaResultsGuide(question,{session:publicOnly||context.initial||!context.userId?null:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef},{fileSelected,clubRoutes:getClubRoutes()});if(plan){message(arenaResultsGuideAnswer(plan,helpLocale()));return;}}
  if(fightDeskGuideIntent(question,{fileSelected})){message(fightDeskGuideAnswer({session:state.session,locale:helpLocale()}));return;}
  if(!fileSelected&&!/\binterclub\b/i.test(question)&&(!/\bmesa de combate\b/i.test(question)||/\b(?:temporizador|cron[oó]metro|tabata|timer)\b/i.test(question))){const timer=timerGuideRequest(question);if(timer){const reply=TimerCopy(timerGuideRoute(context));const article=message(reply+' '+TimerCopy('freeTrainingNote')+(timer.needsValues?' '+TimerCopy('guideReview'):''), 'assistant','<button type="button" class="btn btn-ghost btn-sm" data-help-timer>'+esc(TimerCopy(timer.kind==='free'?'freeAction':'freeTraining'))+'</button>');const b=article.querySelector('[data-help-timer]');b.onclick=()=>{if(sameScope(captured)&&b.isConnected)openRoundTimer({kind:timer.kind,scopeId:timer.kind==='free'?'events-free':'free-training',isCurrent:()=>sameScope(captured)&&b.isConnected,initialConfig:timer.config,initialMode:timer.mode});};return;}}

  // The explicitly scoped Arena photo guide is free and read-only; never
  // confuse its natural language with chat attachment analysis or upload.
  if(!fileSelected&&/\barena\b/i.test(question)){
    const {arenaPortraitGuide,arenaPortraitGuideAnswer}=await import('../core/assist-arena-portrait-guide.js');if(!sameScope(captured))return;
    const plan=arenaPortraitGuide(question,{session:publicOnly||context.initial||!context.userId?null:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef},{fileSelected,clubRoutes:getClubRoutes()});if(plan){message(arenaPortraitGuideAnswer(plan,helpLocale()));return;}
  }
  // New credential routes are deterministic guidance, not authority to execute.
  // Intercept before attachment analysis/provider routing, without reading files.
  if(context.userId&&!publicOnly&&!context.initial&&!fileSelected){
    const {contextualRouteGuide,contextualRouteAnswer}=await import('../core/assist-context-route-guide.js');if(!sameScope(captured))return;
    const plan=contextualRouteGuide(question,{session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef},{fileSelected,clubRoutes:getClubRoutes()});if(plan){message(contextualRouteAnswer(plan,helpLocale()));return;}
  }
  if(context.userId&&!publicOnly&&!context.initial){
    const {assistCredentialGuideIntent,assistCredentialGuideAnswer}=await import('../core/assist-credential-guide-20239.js');if(!sameScope(captured))return;
    const plan=assistCredentialGuideIntent(question,{session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef},{fileSelected});
    if(plan){if(sameScope(captured))message(assistCredentialGuideAnswer(plan,helpLocale()));return;}
  }
  if(!fileSelected){const {governanceGuideIntent,governanceGuideAnswer,ownerGovernanceGuideIntent,ownerGovernanceGuideAnswer}=await import('../core/assist-governance-guide.js');if(!sameScope(captured))return;const ownerIntent=ownerGovernanceGuideIntent(question,{fileSelected});if(ownerIntent){const ownerSession=state.session,ownerBox=document.getElementById('kx-platform-admin-body'),ownerScope=()=>!publicOnly&&state.route==='platform-admin'&&state.session===ownerSession&&ownerSession?.platform_admin===true&&ownerSession.platform_level==='owner'&&!ownerSession.support_mode&&ownerBox?.isConnected&&sameScope(captured);const plan=ownerGovernanceGuideAnswer(ownerIntent,{locale:helpLocale(),ownerScope:ownerScope()});const article=message(plan.summary);for(const target of plan.targets){const find=()=>ownerScope()&&ownerBox.querySelector('#'+CSS.escape(target.id))&&ownerBox.querySelector('.kx-owner-control-nav [data-owner-jump="'+CSS.escape(target.id)+'"]');if(!find())continue;article.append(helpButton(target.label,()=>{const button=find();if(button&&article.isConnected){button.click();if(ownerIntent==='ownerMarketing'&&ownerScope())ownerBox.querySelector('#owner-analytics:not([hidden]) [data-owner-report-select="marketing"]')?.click();}}));}return;}if(governanceGuideIntent(question,{fileSelected})){const plan=governanceGuideAnswer(context,{locale:helpLocale(),publicOnly});const article=message(plan.summary);if(!catalog)try{catalog=await loadGuideCatalog();}catch{}if(!sameScope(captured)||!article.isConnected)return;const audience=audienceContext();for(const id of plan.guideIds){const topic=(catalog||[]).find(x=>x.id===id);if(!topic||!selectHelpTopics([topic],topic.title,audience,1).length)continue;article.append(helpButton(L(topic.title),()=>{if(sameScope(captured)&&article.isConnected&&selectHelpTopics([topic],topic.title,audienceContext(),1).length)showTopic(topic);}));}return;}}
  if(intent!=='information'&&context.userId&&!publicOnly&&!context.initial){const {noticeIntent,noticeImageAllowed}=await import('../core/assist-notice-draft.js');if(!sameScope(captured))return;const notice=noticeIntent(question),normalized=question.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();const files=Array.from(root.querySelector('[data-help-files]')?.files||[]);
   if(!/\b(?:no|nunca|borra|elimina|envia|publica)\b/.test(normalized)&&/\bsocial\b/.test(normalized)&&/\bborradores?\b/.test(normalized)&&/\b(?:edita|editar|modifica|ver|muestra|consulta|mis)\b/.test(normalized)){await beginEditorial('social',/\b(?:edita|editar|modifica)\b/.test(normalized)?'edit':'list',question);return;}
   if(context.kind==='club'&&/\b(?:edita|editar|modifica)\b.*\b(?:aviso|comunicado|cartel|noticia)\b/.test(normalized)&&!/\b(?:no|nunca)\b/.test(normalized)){await beginEditorial('notice','edit',question);return;}
   if(notice?.kind==='social'&&(!files.length||files.length===1&&noticeImageAllowed(files[0]))){await beginEditorial('social','create',question,files[0]||null);return;}
   if(context.kind==='club'&&notice?.kind==='notice'&&(!files.length||files.length===1&&noticeImageAllowed(files[0]))){await beginNotice(question,notice,files[0]||null);return;}}

  if(fileSelected&&attachmentConversation&&await attachmentConversation.respond(question))return;
  const greeting=helpSmallTalk(question);if(greeting){message(neutral(L(greeting)));return;}
  if(!fileSelected&&isPlatformBillingQuestion(question)){showPlatformBilling();return;}
  if(intent==='file'){offerFileRoute();return;}
  if(!fileSelected&&context.userId&&!publicOnly&&!context.initial&&context.kind==='club'){
    const {assistFeeVoidIntent}=await import('../core/assist-fee-void.js');if(!sameScope(captured))return;if(assistFeeVoidIntent(question)){await beginFeeVoid(question);return;}
    const kind=clubTeamReadIntent(question);if(kind){const {releaseReady}=await import('../core/release-readiness.js'),{backend}=await import('../core/backend.js');if(!sameScope(captured))return;if(!releaseReady('assistTeamEdit20232')){message(Q('unsupported'));return;}try{const rows=await readClubTeamOverview({backend,scope:{id:state.session.club_id,role:context.role},kind,isCurrent:()=>sameScope(captured)});if(sameScope(captured)){if(rows.length){const card=message('');const list=document.createElement('ul');for(const row of rows){const item=document.createElement('li');item.textContent=row.name+(row.roles?.length?' · '+row.roles.map(roleLabel).join(', '):'');list.append(item);}card.append(list);}else message(Q('partial'));}}catch{if(sameScope(captured))message(R('permission'));}return;}
    const edit=clubTeamEditIntent(question);if(edit&&intent!=='information'){await beginTask(edit,question);return;}
  }
  if(!fileSelected&&context.userId&&!publicOnly&&!context.initial&&context.tenantRef){const {assistFinanceAuditIntent}=await import('../core/assist-finance-audit.js');if(!sameScope(captured))return;const finance=assistFinanceAuditIntent(question,context);if(finance){const article=message('');const ui=await import('./assist-finance-audit.js');if(!sameScope(captured))return;const mounted=ui.mountAssistFinanceAudit(article,{intent:finance,tenantRef:context.tenantRef,isCurrent:()=>sameScope(captured)&&article.isConnected,locale:helpLocale(),beforeWrite:()=>nativeManagementAllowed(captured),onSaved:r=>{if(sameScope(captured)&&r?.verified===true)message(Q('completed'));}});if(mounted?.dispose)reportDisposers.push(mounted.dispose);return;}}
  if(!fileSelected&&await readNativeConversation(question,captured))return;
  if(/\b(?:y luego|despu[eé]s|tambi[eé]n|y adem[aá]s|and then|as well)\b/i.test(question)||/\by\s+(?:crea|registra|prepara|env[ií]a|analiza|busca)\w*\b/i.test(question)){message(Q('combined'));return;}
  if(!fileSelected&&context.userId&&!publicOnly&&!context.initial&&context.kind==='club'){
    const {assistChargeReadIntent}=await import('../core/assist-charge-read.js');if(!sameScope(captured))return;
    const chargeIntent=assistChargeReadIntent(question);if(chargeIntent){await beginChargeRead(chargeIntent,question,captured,assistChargeReadIntent);return;}
  }
  const creation=assistCreationIntent(question);
  if(!fileSelected&&intent!=='information'&&context.userId&&!publicOnly&&!context.initial){
    if(await assistNewClubFlows(question,captured))return;
    if(await eventShowcaseRequest(question,captured))return;
    if(creation?.kind==='student'&&!creation.blocked){await beginMember(question);return;}
    if(isReportPreviewRequest(question)&&!/\b(?:asistencia|entrenamiento|alumnos|socios|marketing|usuarios|uso|attendance|students)\b/i.test(question)){await showReportPreview();return;}
    if(/^(?:(?:crea|crear|anade|registra|sube|prepara|genera)(?: (?:un|una))?|nuevo) producto\b/i.test(question.trim().normalize('NFD').replace(/\p{M}/gu,''))){await beginProduct(question);return;}
    const routeOnly=context.kind==='club'&&nativeGuideOnlyIntent(question);if(routeOnly){message(nativeGuideRouteCopy(routeOnly,helpLocale()));return;}
    const directTask=extraTaskIntent(question);
    if(!directTask||/\bintern[ao]\b/i.test(question)||!/^(?:club\.license\.submit|federation\.license\.review)$/.test(directTask)){
     const {credentialIntent}=await import('../core/assist-credential-workflows.js');if(!sameScope(captured))return;const getContext=()=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:context.tenantRef}),credential=credentialIntent(question,getContext());
     if(credential?.kind==='clarify'){const {credentialWorkflows}=await import('../core/assist-credential-workflows.js'),{credentialCopy}=await import('../i18n/assist-credential-copy.js');if(sameScope(captured))message(Q('clarify')+' '+credential.options.map(id=>credentialCopy(credentialWorkflows.find(w=>w.id===id)?.label,helpLocale())).filter(Boolean).join(' · '));return;}
     if(credential?.kind==='workflow'){if(credential.id==='club.license.internalDraft'){await beginTask(credential.id,question);return;}const {credentialDialogueAdapter}=await import('./assist-credential-workflows.js');const a=await credentialDialogueAdapter(credential.id,{getContext,isCurrent:()=>sameScope(captured),locale:helpLocale()});if(sameScope(captured))message(a?.help||Q('unsupported'));return;}
    }
    const task=directTask||workspaceTaskSuggestion(question,helpLocale());
    if(task){await beginTask(task,question);return;}
  }
  const reference=question.match(/\b(?:DEMO-)?CP-\d{8}\b/i)?.[0];
  if(reference&&/\b(?:recibo|receipt|reçu|ricevuta|quittung|resibo)\b/i.test(question)&&context.tenantRef){
    const article=message('');try{const mod=await import('./assist-finance-receipt.js');if(!sameScope(captured))return;const dispose=mod.mountAssistFinanceReceipt(article,{tenantRef:context.tenantRef,reference,isCurrent:()=>sameScope(captured)&&article.isConnected,locale:helpLocale()});if(typeof dispose==='function')reportDisposers.push(dispose);}catch{if(sameScope(captured))article.append(document.createTextNode(Q('unsupported')));}return;
  }
  const billingIntent=intent==='native'?assistBillingIntent(question):null;
  if(billingIntent){if(sameScope(captured)){const article=message('');mountBillingAssist(article,context.tenantRef,{intent:billingIntent,openProfileFinance:()=>nativeNavigate('organization_finance',captured),openFinance:()=>nativeNavigate('finance',captured)});article.querySelectorAll('[data-kx-billing-open]').forEach(x=>x.remove());}return;}
  const readIntent=intent==='native'&&context.userId?assistReadIntent(question):'';
  if(readIntent){if(sameScope(captured)){const article=message('');const section=mountAssistTools(article,context.tenantRef,{intent:readIntent,question,identityLabel:context.name});section?.querySelectorAll('[data-agt-archive],[data-agt-migrations],[data-agt-fin-nav]').forEach(x=>x.remove());}return;}
  if(intent==='management'||intent==='clarify'&&managementTicketId){await routeManagementRequest(question);return;}
  if(intent==='clarify'&&!helpSafeHistory(questionHistory).some(x=>x.role==='user')){offerClarification();return;}
  if(context.userId)await loadQuota();if(!sameScope(captured))return;
  if(!catalog){try{catalog=await loadGuideCatalog();}catch{}}
  if(!sameScope(captured))return;
  const audience=audienceContext();
  const remembered=guideMemory.recall(context,catalog||[],audience);
  const hintHistory=questionHistory.length?questionHistory:remembered?[{role:'user',content:remembered.title}]:[];
  const topics=helpConversationTopics(catalog||[],question,audience,hintHistory,4);
  if(topics[0])guideMemory.remember(context,topics[0],catalog||[],audience);
  if(topics.length){if(intent==='information'&&/\b(?:con ia|usar ia|with ai|use ai)\b/i.test(question)&&await optionalFreeGuide(topics[0],captured))return;localReply(question,topics);}else message(R('noGuide'));
 }catch{if(sameScope(captured))message(L('No he podido consultar la información ahora. Tu pregunta sigue aquí; puedes intentarlo de nuevo.'));}
 finally{let currentAnswer=false;try{currentAnswer=sameScope(captured);if(currentAnswer){busy=false;quotaLine();}}finally{returnFocus(currentAnswer);}}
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
 if(!window.confirm([neutral(guideAiConsentCopy(helpLocale(),false)),staticQuestion].join('\n\n'))||!sameScope(captured))return false;
 try{const ops=await customerOps();if(!sameScope(captured))return false;const free=await ops.freeHelpStatus(context.tenantRef);if(!sameScope(captured))return false;const audience=confirmedAudience(free?.audience);if(free?.version!=='r274'||free.configured!==true||audience?.paid!==false||Number(free.remaining)<=0)return false;
  const result=await ops.freeHelpChat(staticQuestion,crypto.randomUUID(),context.tenantRef,[]);if(!sameScope(captured))return false;if(typeof result?.message!=='string')return false;message(result.message);await loadQuota();return true;
 }catch{return false;}
}
function quotaLine(){
 if(!root||!opened)return;setAvatarState();
 const chip=root.querySelector('[data-help-credit]'),scope=managementScope();
 if(chip){const approved=managementApprovalMatches(scope),details=root.querySelector('#kx-help-credit-details'),revoke=root.querySelector('[data-help-credit-revoke]');chip.hidden=publicOnly||!context.userId;chip.disabled=busy;const balance=managementWallet?.scope?.ref===scope?.ref&&managementWallet?.scope?.userId===scope?.userId?managementWallet?.credits:null;const actual=walletLine(balance,scope?.ref);const plan=Number(balance?.plan_total),validPlan=balance?.plan_total!=null&&balance?.plan_total!==''&&typeof balance.plan_total!=='boolean'&&Number.isFinite(plan)&&plan>=0;chip.textContent=Q('creditCount')+' '+(actual?String(balance.available)+(validPlan?' / '+String(plan):''):Q('creditUnavailable'));chip.title=Q('creditDetails');chip.setAttribute('aria-label',Q('creditDetails')+' · '+(actual||Q('creditUnavailable')));if(details){details.querySelector('[data-help-credit-description]').textContent=[actual||Q('creditUnavailable'),validPlan?Q('creditPlan')+': '+plan:'',approved?Q('creditOn'):Q('creditOff'),Q('creditGuide')].filter(Boolean).join('\n');revoke.hidden=!approved;revoke.disabled=busy;}if(chip.hidden&&details)details.hidden=true;}
 const wasBusy=quotaWasBusy;quotaWasBusy=busy;if(wasBusy&&!busy)void refreshApprovedWallet(epoch);
 const status=root.querySelector('[data-help-status]');status.hidden=!busy;status.textContent=busy?L('Preparando respuesta…'):'';root.querySelector('.kx-help-thread').setAttribute('aria-busy',String(busy));
 root.querySelector('[data-help-composer] button[type="submit"]').disabled=busy;root.querySelector('[data-help-new]').disabled=busy;
}
export function installUsageHelp({clubRoutes=()=>[],locale=getLocale,publicOnly:guestOnly=false,publicSurface:surface='public-directory'}={}){
 if(installed)return;installed=true;getClubRoutes=clubRoutes;helpLocale=locale;publicOnly=guestOnly;publicRoute=["public-directory","event-workspace","legal"].includes(surface)?surface:"public-directory";
 const start=()=>{sync();const observer=new MutationObserver(records=>{if(records.every(r=>r.target.closest?.('#kx-usage-help-root')))return;requestAnimationFrame(()=>sync());});const app=document.getElementById('app');if(app)observer.observe(document.body,{childList:true,subtree:true});document.addEventListener('click',event=>{const trigger=event.target.closest?.('[data-kx-open-assist]');if(trigger){if(trigger.dataset.kxAssistFederationFiles)void openFederationFilesInAssist(trigger);else void open(trigger);}});window.addEventListener('hashchange',()=>requestAnimationFrame(()=>sync()));window.addEventListener('storage',e=>{const scope=managementScope(),k=managementApprovalKey(scope);if(k&&(e.key===k||e.key===null)){managementCreditFallback.delete(k);managementWallet=null;if(!managementApprovalMatches(scope))clearPendingManagement();quotaLine();if(opened)void refreshApprovedWallet(epoch);}});window.addEventListener(accountContextChanged,()=>sync(true));window.addEventListener(workspaceIdentityChanged,()=>sync(true));window.addEventListener('kombax:localechange',()=>{if(opened){renderPanel();loadOrgModes();}syncLauncher();if(root)syncModalHelp(root.hidden);});};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}
