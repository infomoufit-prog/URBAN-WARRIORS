import {repos} from '../core/repositories.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {has} from '../core/permissions.js';
import {openForm,toast} from './components.js';
import {clubMemberLinkCopy as L} from '../i18n/club-member-link-copy.js';

const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const PAGE=50;
export function memberClubLinkError(error){
  const code=String(error?.message||error||'');
  if(code.includes('KOMBAX_CONTEXT_CHANGED'))return L(18);
  if(code.includes('KOMBAX_EXPLICIT_EXISTING_STUDENT_REVIEW_REQUIRED'))return L(20);
  if(/KOMBAX_SELECTED_STUDENT_NOT_FOUND|KOMBAX_MEMBER_EXPLICIT_TARGET_REQUIRED/.test(code))return L(19);
  if(/KOMBAX_STUDENT_NOT_ACTIVE|KOMBAX_STUDENT_ALREADY_LINKED|KOMBAX_ACCOUNT_ALREADY_HAS_STUDENT/.test(code))return L(21);
  if(/KOMBAX_SELECTED_STUDENT_BIRTHDATE_MISMATCH|KOMBAX_SELECTED_STUDENT_EMAIL_MISMATCH|KOMBAX_MEMBER_AGE_REQUIRED|KOMBAX_EMAIL_VERIFICATION_REQUIRED/.test(code))return L(22);
  if(/KOMBAX_CLUB_LINK_REQUEST_NOT_FOUND|KOMBAX_CLUB_LINK_REQUEST_ALREADY_RESOLVED|KOMBAX_CLUB_LINK_REQUEST_FORBIDDEN|KOMBAX_CLUB_NOT_AVAILABLE/.test(code))return L(23);
  if(code==='KOMBAX_LINK_TARGET_REQUIRED')return L(17);
  return L(24);
}
export function openMemberClubLinkResolution(request,reload){
  const clubId=state.session?.club_id,threadId=request?.thread_id;
  if(!uuid(clubId)||!uuid(threadId)||request?.request_kind!=='member'||!has(state.session,'member')||state.session?.support_mode)throw Error('KOMBAX_CONTEXT_CHANGED');
  const openingContext=accountContextKey(state.session),openingRoute=state.route;
  let closed=false,stale=false,sequence=0,ready=false,offset=0,total=0,currentQuery='',candidates=new Set();
  const contextValid=()=>!closed&&!stale&&openingContext===accountContextKey(state.session)&&state.route===openingRoute&&has(state.session,'member')&&!state.session?.support_mode;
  const assertContext=()=>{if(!contextValid())throw Error('KOMBAX_CONTEXT_CHANGED');};
  const modal=openForm({
    title:L(0)+(request.account_name?' · '+String(request.account_name):''),subtitle:L(1),fields:[
      {name:'decision',label:L(2),type:'select',required:true,full:true,options:[{value:'existing',label:L(3)},{value:'new',label:L(4)}]},
      {name:'query',label:L(5),maxLength:120,full:true},
      {name:'socio_id',label:L(7),type:'select',full:true,options:[]},
      {name:'identity_confirmed',label:L(12),type:'checkbox',required:true,value:false,full:true}
    ],submitText:L(13),closeOnlyOwned:true,formatError:memberClubLinkError,onSubmit:async values=>{
      assertContext();
      if(!ready||query.value.trim()!==currentQuery||values.identity_confirmed!==true)throw Error('KOMBAX_LINK_CANDIDATES_INVALID');
      if(!['existing','new'].includes(values.decision))throw Error('KOMBAX_CLUB_LINK_DECISION_REQUIRED');
      const target=values.decision==='existing'?values.socio_id:null;
      if(values.decision==='existing'&&(!uuid(target)||!candidates.has(target)))throw Error('KOMBAX_LINK_TARGET_REQUIRED');
      if(values.decision==='new'&&request.target_socio_id)throw Error('KOMBAX_MEMBER_EXPLICIT_TARGET_REQUIRED');
      const out=await repos.kombaxMemberships.resolveMemberClubLink(threadId,target);
      assertContext();
      if(out?.ok!==true||out.estado!=='aprobada'||out.club_id!==clubId||out.thread_id!==threadId||!uuid(out.socio_id)||typeof out.membership_created!=='boolean'||(target&&out.socio_id!==target)||(target&&out.membership_created))throw Error('KOMBAX_LINK_RESULT_UNCONFIRMED');
      toast(out.membership_created?L(15):L(14));await reload();
    }
  });
  const form=modal.form,wrap=modal.wrap,decision=form.elements.decision,query=form.elements.query,target=form.elements.socio_id,confirmed=form.elements.identity_confirmed,submit=wrap.querySelector('#modal-submit');
  const controls=document.createElement('div');controls.className='row-actions';
  const search=document.createElement('button');search.className='btn btn-ghost btn-sm';search.type='button';search.textContent=L(6);search.dataset.memberLinkSearch='true';
  const previous=document.createElement('button');previous.className='btn btn-ghost btn-sm';previous.type='button';previous.textContent=L(10);previous.dataset.memberLinkPrevious='true';
  const next=document.createElement('button');next.className='btn btn-ghost btn-sm';next.type='button';next.textContent=L(11);next.dataset.memberLinkNext='true';
  const status=document.createElement('p');status.className='muted';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.dataset.memberLinkStatus='true';
  controls.append(search,previous,next);query.closest('.field').append(controls,status);
  if(request.target_socio_id)decision.querySelector('option[value=new]').disabled=true;
  const resetConfirmation=()=>{confirmed.checked=false;};
  let submitting=false;
  function updateControls(){
    const valid=contextValid(),selection=decision.value==='existing',explicitNew=decision.value==='new'&&!request.target_socio_id,dirty=query.value.trim()!==currentQuery;
    target.required=selection;
    target.disabled=!ready||dirty||!selection||!valid||submitting;
    confirmed.disabled=!ready||dirty||(!selection&&!explicitNew)||(selection&&!candidates.has(target.value))||!valid||submitting;
    submit.disabled=confirmed.disabled||!confirmed.checked;
    previous.disabled=!ready||dirty||offset===0||!valid||submitting;
    next.disabled=!ready||dirty||offset+PAGE>=total||!valid||submitting;
    search.disabled=!valid||submitting;
  }
  async function load(requestedOffset){
    if(!contextValid()||submitting)return;
    const seq=++sequence,term=query.value.trim();ready=false;candidates.clear();target.replaceChildren(new Option(L(7),''));resetConfirmation();status.textContent='';updateControls();
    try{
      const data=await repos.kombaxMemberships.memberLinkCandidates(threadId,term,requestedOffset);
      if(seq!==sequence||!contextValid()||query.value.trim()!==term)return;
      if(data?.club_id!==clubId||data.thread_id!==threadId||!Number.isSafeInteger(data.total)||data.total<0||!Array.isArray(data.items)||data.items.length>PAGE||data.items.some(x=>!uuid(x.id)))throw Error('KOMBAX_LINK_RESULT_UNCONFIRMED');
      if(requestedOffset>0&&requestedOffset>=data.total){void load(Math.max(0,requestedOffset-PAGE));return;}
      offset=requestedOffset;total=data.total;currentQuery=term;
      for(const row of data.items){
        if(candidates.has(row.id))throw Error('KOMBAX_LINK_RESULT_UNCONFIRMED');
        const details=[row.email_coincide===true?L(25):'',row.nombre_coincide===true?L(26):'',row.telefono_fin?L(27)+' '+String(row.telefono_fin).slice(-4):''].filter(Boolean);
        target.append(new Option([String(row.nombre||'')+' '+String(row.apellidos||''),...details].join(' · '),row.id));
        candidates.add(row.id);
      }
      ready=true;status.textContent=total?L(9)+': '+total+' · '+(offset+1)+'–'+(offset+data.items.length):L(8);
    }catch(error){if(contextValid()&&seq===sequence)status.textContent=L(16);}
    finally{if(contextValid()&&seq===sequence)updateControls();}
  }
  const invalidate=()=>{stale=true;sequence++;ready=false;candidates.clear();resetConfirmation();target.replaceChildren(new Option(L(7),''));status.textContent=L(18);updateControls();};
  window.addEventListener(accountContextChanged,invalidate);
  wrap.addEventListener('kx:modal-before-close',()=>{closed=true;sequence++;window.removeEventListener(accountContextChanged,invalidate);},{once:true});
  // Search results and the explicit confirmation are invalidated when data changes.
  query.addEventListener('input',()=>{sequence++;ready=false;candidates.clear();target.replaceChildren(new Option(L(7),''));status.textContent='';resetConfirmation();updateControls();});
  query.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void load(0);}});
  search.addEventListener('click',()=>void load(0));
  previous.addEventListener('click',()=>void load(Math.max(0,offset-PAGE)));
  next.addEventListener('click',()=>void load(offset+PAGE));
  decision.addEventListener('change',()=>{if(decision.value!=='existing')target.value='';resetConfirmation();updateControls();});
  target.addEventListener('change',()=>{resetConfirmation();updateControls();});
  confirmed.addEventListener('change',updateControls);
  // openForm captures FormData first in its own submit listener. Prevent extra user changes/reads after the click.
  form.addEventListener('submit',()=>{if(!form.reportValidity()||submit.disabled&&!confirmed.checked)return;submitting=true;search.disabled=true;previous.disabled=true;next.disabled=true;query.disabled=true;decision.disabled=true;target.disabled=true;confirmed.disabled=true;});
  // The form's failed submit re-enables its button; restore controls with the same explicit decision.
  const errorBox=wrap.querySelector('#modal-error');
  const observer=new MutationObserver(()=>{if(!errorBox.hidden&&contextValid()){submitting=false;query.disabled=false;decision.disabled=false;resetConfirmation();updateControls();}});
  observer.observe(errorBox,{attributes:true,attributeFilter:['hidden']});
  wrap.addEventListener('kx:modal-before-close',()=>observer.disconnect(),{once:true});
  updateControls();void load(0);
  return modal;
}
