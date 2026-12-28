import {markPushSeen} from '../core/web-push.js';
import {state} from '../core/state.js';
import {backend} from '../core/backend.js';
import {accountContextChanged} from '../core/account-context.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {releaseReady} from '../core/release-readiness.js';
import {eventInformationCopy as C} from '../i18n/event-information-copy.js';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
export const eventInformationReady=()=>releaseReady('eventInformationGroups')&&!!state.session?.id&&!state.session.support_mode&&!state.session.platform_legal_required&&!state.session.birth_date_required;
export async function mountEventInformation(host,eventId,{subject=null,actor=null,api=backend,enabled=releaseReady('eventInformationGroups')}={}){
 if(!enabled||!host?.isConnected||!UUID.test(String(eventId)))return;
 if(!state.session?.id){host.append(el('p',C('login'),'card'));return;}
 if(!eventInformationReady())return;
 const valid=captureCommerceContext(),session=state.session,room=el('section','','card kx-event-information');
 room.dataset.eventInformation='';host.append(room);let closed=false,busy=false,pending=null,renderSeq=0,joined=false,timer=null;
 const events=[accountContextChanged,'kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed','hashchange','popstate'];
 const live=()=>!closed&&valid()&&session===state.session&&room.isConnected;
 const dispose=()=>{if(closed)return;closed=true;clearInterval(timer);observer.disconnect();events.forEach(e=>window.removeEventListener(e,check));window.removeEventListener('pagehide',dispose);room.replaceChildren();room.remove();};
 const check=()=>{if(!live())dispose()};const observer=new MutationObserver(check);observer.observe(document.body,{subtree:true,childList:true});events.forEach(e=>window.addEventListener(e,check));window.addEventListener('pagehide',dispose,{once:true});
 const scope=subject&&['club','perfil_directo'].includes(subject.type)&&UUID.test(String(subject.id))?{subject_type:subject.type,subject_id:subject.id}:{};
 const actorScope=actor&&['club','federacion','competidor','profesional','marca'].includes(actor.type)&&UUID.test(String(actor.id))?{actor_type:actor.type,actor_id:actor.id}:{};
 const rpc=(action,p={})=>{if(!live())throw Error('EVENT_CONTEXT_CHANGED');return api[['status','history'].includes(action)?'globalReadRpc':'globalWriteRpc']('app_kx_event_information_v1',{p_event:eventId,p_action:action,p:{...p,...scope,...actorScope}});};
 const controls=el('div','','row-actions'),messages=el('div','','kx-event-information-messages'),notice=el('p','','kx-event-information-notice');notice.setAttribute('role','status');
 const button=(key,fn,primary=false)=>{const b=el('button',C(key),'btn '+(primary?'btn-primary':'btn-ghost'));b.type='button';b.addEventListener('click',fn);return b;};
 const mutate=async(action,body={})=>{if(busy||!live())return;busy=true;try{const result=await rpc(action,body);if(!live())return;if(result?.ok!==true)throw Error('EVENT_INFORMATION_UNCONFIRMED');await draw();}catch{if(live())notice.textContent=C('error');}finally{busy=false;}};
 async function draw(){
  if(!live())return;
  const seq=++renderSeq;try{
   const status=await rpc('status');if(!live()||seq!==renderSeq)return;joined=status?.available===true&&status?.joined===true;
   if(releaseReady('eventProfessionalParticipation20235')&&!actor&&!status?.joined&&!status?.manager){room.hidden=true;return;}room.hidden=false;
   room.replaceChildren(el('h3',C('title')),el('p',C('note')),controls,messages,notice);controls.replaceChildren();messages.replaceChildren();notice.textContent='';
   if(status?.manager===true)controls.append(button(status.enabled===true?'close':'enable',()=>void mutate(status.enabled===true?'close':'enable'),true));
   if(status?.joined===true)controls.append(button('leave',()=>void mutate('leave')));
   if(status?.available!==true){messages.append(el('p',status?.manager===true?C('closed'):C('unavailable')));return;}
   if(status.joined!==true){controls.append(button('join',()=>void mutate('join',{consent:'event-info-v1'}),true));return;}
   controls.append(button('refresh',()=>{if(!busy)void draw()}));
   const history=await rpc('history');if(!live()||seq!==renderSeq)return;if(!Array.isArray(history))throw Error('EVENT_INFORMATION_HISTORY');
   markPushSeen((name,args)=>api.globalWriteRpc(name,args),'event_info',eventId,history,live);
   messages.append(el('small',C('recent')));
   if(!history.length)messages.append(el('p',C('empty')));
   for(const m of history){if(!UUID.test(String(m.id))||typeof m.body!=='string')continue;
    const article=el('article','','kx-info-message'+(m.mine?' mine':'')),header=el('header');
    header.append(el('strong',m.mine?C('you'):m.organizer?C('organizer'):C('participant')));
    if(m.created_at&&Number.isFinite(Date.parse(m.created_at)))header.append(el('time',new Date(m.created_at).toLocaleString()));
    article.append(header,el('p',m.body));if(status.manager===true)article.append(button('hide',()=>{if(confirm(C('hideConfirm')))void mutate('hide',{message_id:m.id});}));messages.append(article);
   }
   const form=el('form','','kx-info-composer'),body=el('textarea');body.maxLength=1000;body.required=true;body.rows=3;body.placeholder=C('placeholder');body.setAttribute('aria-label',C('placeholder'));
   if(pending)body.value=pending.body;
   const send=el('button',C('send'),'btn btn-primary');send.type='submit';form.append(body,send);
   form.addEventListener('submit',async e=>{e.preventDefault();if(!live()||busy)return;const text=body.value.trim();if(!text||text.length>1000)return;
    if(!pending||pending.body!==text)pending={body:text,request_id:crypto.randomUUID()};
    busy=true;send.disabled=true;notice.textContent='';
    try{const response=await rpc('send',pending);if(!live())return;if(response?.ok!==true)throw Error('EVENT_INFORMATION_UNCONFIRMED');pending=null;await draw();}catch{if(live())notice.textContent=C('error');}finally{busy=false;send.disabled=false;}
   });room.append(form);
  }catch{if(live()&&seq===renderSeq){joined=false;room.replaceChildren(el('h3',C('title')),el('p',C('unavailable')));}}
 }
 await draw();if(live())timer=setInterval(()=>{const draft=room.querySelector('textarea');if(joined&&!busy&&live()&&!document.hidden&&navigator.onLine&&(!draft||(!draft.value&&document.activeElement!==draft)))void draw();},15000);return dispose;
}
