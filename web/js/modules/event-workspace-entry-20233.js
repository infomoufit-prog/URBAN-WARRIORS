// Event detail: private work groups and public event-information room remain separate.
import {accountContextChanged} from '../core/account-context.js';
import {state} from '../core/state.js';
import {backend} from '../core/backend.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {releaseReady} from '../core/release-readiness.js';
import {getLocale} from '../i18n/index.js';
import {eventWorkspaceActivationCopy} from '../i18n/event-workspace-activation-copy.js';
const U=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
export async function mountEventWorkspaceEntry(wrap,eventId,{subject=null,api=backend,getSession=()=>state.session,enabled=releaseReady('eventWorkspace'),activationEnabled=releaseReady('eventWorkspaceActivation20233'),confirm=message=>window.confirm(message)}={}){
 const session=getSession(),valid=captureCommerceContext(),C=key=>eventWorkspaceActivationCopy(key,getLocale());
 if(!enabled||!session?.id||session.support_mode||session.platform_legal_required||session.birth_date_required||!U.test(eventId)||!wrap?.isConnected||wrap.querySelector('[data-kx-event-private-groups]'))return;
 const principal=subject&&['club','perfil_directo'].includes(subject.type)&&U.test(subject.id||'')?subject:null;
 const section=el('section','','card kx-event-private-groups');section.dataset.kxEventPrivateGroups='';section.hidden=true;
 const anchor=wrap.querySelector('#kx-event-community');if(anchor)anchor.before(section);else wrap.append(section);
 const current=()=>wrap.isConnected&&section.isConnected&&getSession()===session&&valid();
 const events=[accountContextChanged,'kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed','hashchange','popstate','pagehide'];
 const cleanup=()=>{observer.disconnect();for(const e of events)window.removeEventListener(e,check);wrap.removeEventListener('kx:modal-before-close',cleanup);section.remove();};
 const check=()=>{if(!current())cleanup();};const observer=new MutationObserver(check);observer.observe(document.body,{childList:true,subtree:true});for(const e of events)window.addEventListener(e,check);wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
 let busy=false;
 const index=async()=>{if(!current())return false;const rows=await api.globalReadRpc('app_kx_event_workspace_index_r323',{p_limit:60});return current()&&Array.isArray(rows)&&rows.some(x=>x.event_id===eventId);};
 const activation=async(action)=>{
  if(!principal||!current())throw Error('EVENT_CONTEXT_CHANGED');
  const args={p_event:eventId,p_subject_type:principal.type,p_subject_id:principal.id,p_action:action};
  // Canonical scoped RPC checks the captured actor and identity through refresh.
  if(api===backend){const {client}=await import('../core/backend.js');const check=()=>current()&&client.session?.user?.id===session.id&&!!client.session.access_token;if(!check())throw Error('EVENT_CONTEXT_CHANGED');return client.rpc('app_kx_event_workspace_activation_20233',args,check);}
  return api[action==='status'?'globalReadRpc':'globalWriteRpc']('app_kx_event_workspace_activation_20233',args);
 };
 const headline=()=>{section.hidden=false;section.replaceChildren(el('h3',C('title')),el('p',C('privateNote')));};
 const showLink=()=>{if(!current())return;headline();const link=el('a',C('open'),'btn btn-primary');link.dataset.kxOpenEventWorkspace='';link.href='./event-workspace.html?event='+encodeURIComponent(eventId);link.onclick=e=>{if(!current())e.preventDefault();};section.append(link);};
 const showNotice=key=>{if(!current())return;headline();const note=el('p',C(key));note.setAttribute('role','status');section.append(note);};
 try{
  if(await index()){showLink();return;}
  if(!current())return;
  if(!principal){cleanup();return;}
  if(!activationEnabled){showNotice('notAvailable');return;}
  showNotice('pending');const status=await activation('status');if(!current())return;
  if(status?.status==='active'){if(await index())showLink();else showNotice('notConfirmed');return;}
  if(status?.status==='disabled'){showNotice('ownerDisabled');return;}
  if(status?.status!=='ready'||status.can_activate!==true){showNotice('notAvailable');return;}
  headline();const activate=el('button',C('enable'),'btn btn-primary');activate.type='button';activate.dataset.kxEventActivateGroups='';section.append(activate);
  activate.onclick=async()=>{if(busy||!current()||confirm(C('confirm'))!==true)return;busy=true;activate.disabled=true;try{const result=await activation('activate');if(!current())return;if(result?.status!=='active'||!await index())throw Error('UNVERIFIED');showLink();}catch{if(current())showNotice('notConfirmed');}finally{busy=false;}};
 }catch{if(current()){if(principal)showNotice('notAvailable');else cleanup();}}
}
