import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {releaseReady} from '../core/release-readiness.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {openDetail,discardModalLayer} from './components.js';
import {eventCourtesyCopy as C} from '../i18n/event-courtesy-copy.js';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses=['eligible','available','unavailable','expired','revoked','consumed','included','not_eligible'];
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;};
const button=(text,action,primary=false)=>{const b=el('button',text,primary?'btn btn-primary':'btn btn-ghost');b.type='button';b.onclick=action;return b;};
const safeRow=r=>uuid.test(r?.event_id)&&uuid.test(r?.subject_id)&&['club','direct_profile'].includes(r.subject_type)&&statuses.includes(r.status)&&typeof r.event_name==='string'&&Number.isInteger(r.plan_used)&&r.plan_used>=0&&typeof r.can_revoke==='boolean';
export const eventCourtesyAvailable=()=>releaseReady('eventPublicationCourtesy20257');
export const eventCourtesyTitle=()=>C('title');
export async function mountEventCourtesy(host,{eventId=null,owner=false,expectedSubject=null,valid=()=>true,read=a=>backend.globalReadRpc('kx_event_publication_courtesy_read_v1',a),write=(a,g)=>backend.globalWriteRpc('kx_event_publication_courtesy_owner_v1',a,g)}={}){
 const opened=state.session,live=()=>host?.isConnected&&valid()&&eventCourtesyAvailable()&&state.session===opened&&opened?.id&&!opened.support_mode&&(!owner||opened.platform_level==='owner');
 if(!live()||(!owner&&!uuid.test(eventId))||expectedSubject&&(!owner||!uuid.test(eventId)||!uuid.test(expectedSubject.id)||!['club','direct_profile'].includes(expectedSubject.type)))return;
 let gen=0,busy=false,pending=null;
 const intro=el('p',C(owner?'ownerIntro':'managerIntro')),msg=el('p','','muted'),list=el('div','','kx-platform-review-list'),formHost=el('div');
 msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');const tools=el('div','','row-actions'),query=el('input');query.type='search';query.maxLength=80;query.placeholder=C('search');query.setAttribute('aria-label',C('search'));if(owner&&!eventId)tools.append(query);tools.append(button(C('review'),()=>{if(!busy&&!pending)void load();}));
 host.replaceChildren(intro,el('p',C('notPayment'),'muted'),tools,msg,list,formHost);
 async function fetchRows(id=eventId){const r=await read({p_event:id,p_limit:40,p_query:owner&&!id?query.value.trim():''});if(!live()||r?.ok!==true||typeof r.enabled!=='boolean'||!Array.isArray(r.items)||r.items.some(x=>!safeRow(x)||(id&&x.event_id!==id)||(expectedSubject&&(x.subject_type!==expectedSubject.type||x.subject_id!==expectedSubject.id))))throw Error('unconfirmed');return r;}
 async function load(){const seq=++gen;list.replaceChildren();formHost.replaceChildren();try{const r=await fetchRows();if(!live()||seq!==gen)return;msg.textContent='';if(!r.enabled){msg.textContent=C('disabled');return;}if(!r.items.length){msg.textContent=C('empty');return;}for(const row of r.items){const n=el('article','','card');n.append(el('strong',row.event_name),el('p',C(row.status)),el('p',C('quota')+': '+row.plan_used));if(row.expires_at&&Number.isFinite(Date.parse(row.expires_at)))n.append(el('p',C('expires')+': '+new Date(row.expires_at).toLocaleDateString()));const a=el('div','','row-actions');if(owner&&row.status==='eligible')a.append(button(C('grant'),()=>prepare(row,'grant'),true));if(owner&&row.can_revoke)a.append(button(C('revoke'),()=>prepare(row,'revoke')));n.append(a);list.append(n);}}catch{if(live()&&seq===gen)msg.textContent=C('error');}}
 function prepare(row,action){if(!live()||!owner||busy||pending)return;formHost.replaceChildren();list.hidden=true;tools.hidden=true;
  const form=el('form','','form-grid');form.style.gridTemplateColumns='minmax(0,1fr)';form.append(el('strong',row.event_name));const days=el('input');days.type='number';days.min='1';days.max='90';days.value='30';days.required=true;if(action==='grant'){const l=el('label',C('days'),'field full');l.append(days);form.append(l);}
  const check=el('input');check.type='checkbox';check.required=true;const lab=el('label',C(action==='grant'?'confirmGrant':'confirmRevoke'),'field full');lab.append(check);form.append(lab);
  const submit=el('button',C('save'),'btn btn-primary');submit.type='submit';submit.disabled=true;
  const cancel=button(C('close'),()=>{if(busy)return;pending=null;formHost.replaceChildren();list.hidden=false;tools.hidden=false;void load();});
  form.append(cancel,submit);formHost.append(form);check.onchange=()=>{submit.disabled=!check.checked||busy;};
  form.onsubmit=async e=>{e.preventDefault();if(!live()||busy||!check.checked)return;if(!pending){const n=action==='grant'?Number(days.value):null;if(action==='grant'&&(!Number.isInteger(n)||n<1||n>90))return;pending={p_event:row.event_id,p_subject_type:row.subject_type,p_subject:row.subject_id,p_action:action,p_days:n,p_request:crypto.randomUUID(),p_confirm:true};}
   busy=true;submit.disabled=true;cancel.disabled=true;days.disabled=true;check.disabled=true;const req=pending;
   try{const r=await write(req,live);if(!live()||r?.ok!==true||r.event_id!==req.p_event||r.subject_type!==req.p_subject_type||r.subject_id!==req.p_subject||r.request_id!==req.p_request||r.payment_activation_performed!==false||r.status!==(action==='grant'?'available':'revoked'))throw Error('unconfirmed');const out=await fetchRows(row.event_id),stored=out.items[0];if(!live()||!out.enabled||stored?.event_id!==req.p_event||stored.subject_type!==req.p_subject_type||stored.subject_id!==req.p_subject||stored.status!==(action==='grant'?'available':'revoked'))throw Error('unconfirmed');pending=null;formHost.replaceChildren();list.hidden=false;tools.hidden=false;await load();if(live())msg.textContent=C('saved');}
   catch{if(live()){msg.textContent=C('error');submit.textContent=C('retry');submit.disabled=false;cancel.disabled=false;}}
   finally{busy=false;}
  };
 }
 await load();
}
export async function openEventPublicationCourtesy({event=null,owner=false,isCurrent=()=>true}={}){
 if(!eventCourtesyAvailable()||!state.session?.id||state.session.support_mode||owner&&state.session.platform_level!=='owner'||!owner&&(!event?.can_manage||!uuid.test(event.id)))return;
 const ctx=captureCommerceContext(),valid=()=>ctx()&&isCurrent()&&eventCourtesyAvailable();if(!valid())return;
 const modal=openDetail({title:C('title'),subtitle:event?.nombre||'KOMBAX',width:'760px',body:'<section data-kx-event-courtesy></section>'});
 bindCommerceViewGuard(valid,{wrap:modal.wrap,discard:()=>discardModalLayer(modal.wrap)});
 await mountEventCourtesy(modal.wrap.querySelector('[data-kx-event-courtesy]'),{eventId:event?.id||null,owner,valid:()=>valid()&&modal.wrap.isConnected});
}
