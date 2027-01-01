import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {releaseReady} from '../core/release-readiness.js';
import {openDetail} from './components.js';
import {enrollmentAgeCopy as T} from '../i18n/enrollment-age-reference-copy-20253.js';

export const enrollmentAgeReviewFeature='enrollmentAgeReferenceReview20253';
const id=x=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>0;
const read=(n,a)=>backend.globalReadRpc(n,a),write=(n,a,valid)=>backend.globalWriteRpc(n,a,valid);
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;if(tag==='p'||/^h[1-6]$/.test(tag))n.style.margin='0';return n;};
const btn=(key,fn,primary=false)=>{const b=el('button',T(key),'btn '+(primary?'btn-primary':'btn-ghost btn-sm'));b.type='button';b.onclick=fn;return b;};
const label=(f,key,input)=>{const l=el('label',T(key));l.style.cssText='display:grid;grid-template-columns:minmax(0,1fr);gap:.35rem;min-width:0;font-size:.95rem;font-weight:650;overflow-wrap:anywhere';l.append(input);f.append(l);return l;};
const inputStyle=x=>{x.style.cssText='width:100%;min-width:0;max-width:100%;box-sizing:border-box;font:inherit;color:inherit;background:var(--theme-surface,#17191e);border:1px solid rgba(255,255,255,.2);border-radius:8px;min-height:44px;padding:.5rem .65rem';};
const checkbox=(f,key,name)=>{const x=document.createElement('input');x.type='checkbox';x.name=name;x.required=true;x.style.cssText='flex:none;width:1.15rem;height:1.15rem;margin:.18rem 0 0;accent-color:#d91b32';const l=el('label');l.style.cssText='display:flex;align-items:flex-start;gap:.6rem;min-width:0;padding:.65rem;border:1px solid rgba(255,255,255,.12);border-radius:8px;font-size:.94rem;line-height:1.35';const t=el('span',T(key));t.style.cssText='min-width:0;overflow-wrap:anywhere';l.append(x,t);f.append(l);return x;};
const field=(f,key,name,type)=>{const x=document.createElement('input');x.type=type;x.name=name;x.required=true;x.autocomplete='off';inputStyle(x);label(f,key,x);return x;};
const select=(f,key,name,choices)=>{const x=document.createElement('select');x.name=name;x.required=true;inputStyle(x);x.append(new Option('—',''));for(const [v,k] of choices)x.append(new Option(T(k),v));label(f,key,x);return x;};
const form=()=>{const f=document.createElement('form');f.style.cssText='display:grid;grid-template-columns:minmax(0,1fr);gap:.7rem;overflow-wrap:anywhere;min-width:0;max-width:100%;box-sizing:border-box';return f;};
const submit=(f,key)=>{const b=el('button',T(key),'btn btn-primary');b.type='submit';f.append(b);return b;};
const owns=(root,isCurrent)=>{const session=state.session,context=accountContextKey(session);return ()=>Boolean(root?.isConnected&&releaseReady(enrollmentAgeReviewFeature)&&session?.id&&!session.support_mode&&state.session===session&&accountContextKey(state.session)===context&&isCurrent());};
const valid=r=>r&&['none','pending','approved','revoked','rejected'].includes(r.state)&&(r.state==='none'?!r.case:id(r.case)&&rev(r.revision));
const keyFor=r=>r.current===true?'approved':r.state==='pending'?(r.purpose==='holder_choice'&&!r.holder_authorized?'awaitHolder':'pending'):'inactive';
function summary(host,r){
 const status=el('p',T(keyFor(r)));status.style.cssText='margin:0;padding:.55rem .65rem;border-left:3px solid #d91b32;background:rgba(255,255,255,.045);border-radius:5px;font-weight:700;overflow-wrap:anywhere';status.dataset.ageReferenceState=r.state;host.append(status);
 if(r.expires){host.append(el('small',T('expires')+' · '+String(r.expires).slice(0,10)));}
 if(id(r.case)){const ref=el('small',T('case')+' · '+r.case);ref.style.overflowWrap='anywhere';host.append(ref);}
}
function mountControls(root,heading,explain=true){
 root.classList.add('kx-age-reference-panel');root.style.cssText='display:grid;grid-template-columns:minmax(0,1fr);gap:.8rem;min-width:0;max-width:100%;width:100%;box-sizing:border-box;padding:.8rem;border:1px solid rgba(255,255,255,.13);border-radius:12px;background:rgba(255,255,255,.025);overflow-wrap:anywhere';root.replaceChildren(el('h3',T(heading)));if(explain)root.append(el('p',T('explain'),'muted'));
 const status=el('p',T('waiting'));status.setAttribute('role','status');status.dataset.ageReferenceStatus='';const host=el('div');host.style.cssText='display:grid;grid-template-columns:minmax(0,1fr);gap:.7rem;min-width:0;max-width:100%';root.append(status,host);return {status,host};
}
function addRevoke(host,r,valid,refresh,status){
 if(!id(r.case)||!rev(r.revision)||!['pending','approved','rejected'].includes(r.state))return;
 const b=btn('withdraw',async()=>{if(!valid()||b.disabled||!window.confirm(T('withdrawConfirm')))return;b.disabled=true;
 try{const result=await write('kx_enrollment_age_revoke_20253',{p_case:r.case,p_revision:r.revision,p_confirm:true},valid);if(!valid())return;if(result!==true)throw Error();const checked=await refresh();if(!valid()||checked?.case!==r.case||checked?.state!=='revoked'||checked?.current!==false)throw Error();status.textContent=T('saved');}catch{if(valid())status.textContent=T('unavailable');}finally{if(b.isConnected)b.disabled=false;}
 });b.dataset.ageReferenceWithdraw='';host.append(b);
}
export function mountEnrollmentAgeManager(root,{args,isCurrent=()=>true}={}){
 const current=owns(root,isCurrent);if(!current()||!id(args?.p_club)||!id(args?.p_socio))return;
 const {host,status}=mountControls(root,'title');let generation=0,busy=false;
 const readArgs={p_club:args.p_club,p_socio:args.p_socio};
 async function refresh(){
  if(!current())return null;const turn=++generation;status.textContent=T('waiting');host.replaceChildren();
  try{const r=await read('kx_enrollment_age_manager_read_20253',readArgs);if(!current()||turn!==generation)return null;
   if(!r?.enabled){status.textContent=T('inactive');return r;}
   if(r.available!==true&&!valid(r)&&r.member===undefined){status.textContent=T('noSource');return r;}
   if(r.member!==readArgs.p_socio||!valid(r))throw Error();
   status.textContent='';if(r.state!=='none')summary(host,r);
   addRevoke(host,r,current,refresh,status);
   if(r.state==='pending'||r.state==='approved')return r;
   if(r.available!==true||!id(r.record)||!id(r.grant)){host.append(el('p',T('noSource')));return r;}
   if(r.signed_at)host.append(el('p',T('signed')+' · '+String(r.signed_at).slice(0,10)));
   const f=form();f.dataset.ageReferenceManagerForm='';const d=field(f,'date','checked_on','date');d.max=new Date().toISOString().slice(0,10);
   const method=select(f,'method','checked_kind',[['identity_original','original'],['independent_prior_verification','prior']]);
   const choices=[...(r.existing_written_available===true?[['existing_written','written']]:[]),['holder_choice','holder']];
   const purpose=select(f,'purpose','purpose',choices);const manager=checkbox(f,'managerConfirm','manager'),written=checkbox(f,'writtenConfirm','written'),writtenLabel=written.parentElement;
   const update=()=>{writtenLabel.hidden=purpose.value!=='existing_written';writtenLabel.style.display=writtenLabel.hidden?'none':'flex';written.required=purpose.value==='existing_written';if(writtenLabel.hidden)written.checked=false;};purpose.onchange=update;update();
   const b=submit(f,'request');
   f.onsubmit=async ev=>{ev.preventDefault();if(!current()||busy||!f.reportValidity()||!manager.checked||purpose.value==='existing_written'&&!written.checked)return;
    const payload={...readArgs,p_record:r.record,p_grant:r.grant,p_checked_on:d.value,p_checked_kind:method.value,p_purpose:purpose.value,p_prior_purpose_confirm:purpose.value==='existing_written'&&written.checked,p_confirm:true};
    busy=true;b.disabled=true;const guard=()=>current()&&f.isConnected&&busy;
    try{const out=await write('kx_enrollment_age_manager_request_20253',payload,guard);if(!guard())return;if(!valid(out)||out.state!=='pending'||out.current!==false)throw Error();const checked=await refresh();if(!current()||checked?.case!==out.case||checked?.revision!==out.revision||checked?.state!=='pending')throw Error();status.textContent=T('saved');}catch{if(current())status.textContent=T('unavailable');}finally{busy=false;if(b.isConnected)b.disabled=false;}
   };host.append(f);return r;
  }catch{if(current()&&turn===generation)status.textContent=T('unavailable');return null;}
 }
 root.append(btn('refresh',()=>{if(!busy)void refresh();}));return refresh();
}
export function openEnrollmentAgeHolder(grant,{isCurrent=()=>true}={}){
 if(!releaseReady(enrollmentAgeReviewFeature)||!id(grant)||!state.session?.id||state.session.support_mode||!isCurrent())return;
 const {wrap}=openDetail({title:T('title'),body:'<div data-age-reference-holder></div>'});const root=wrap.querySelector('[data-age-reference-holder]');return mountEnrollmentAgeHolder(root,{grant,isCurrent:()=>wrap.isConnected&&isCurrent()});
}
export function mountEnrollmentAgeHolder(root,{grant,isCurrent=()=>true}={}){
 const current=owns(root,isCurrent);if(!current()||!id(grant))return;
 const {host,status}=mountControls(root,'title');let generation=0,busy=false;
 async function refresh(){if(!current())return null;const turn=++generation;host.replaceChildren();status.textContent=T('waiting');
  try{const r=await read('kx_enrollment_age_holder_read_20253',{p_grant:grant});if(!current()||turn!==generation)return null;
   if(r?.grant!==grant||!valid(r))throw Error();status.textContent='';if(r.state==='none'){status.textContent=T('inactive');return r;}summary(host,r);
   addRevoke(host,r,current,refresh,status);
   if(r.enabled===true&&r.source_current===true&&r.state==='pending'&&r.purpose==='holder_choice'&&!r.holder_authorized){
    const f=form();f.dataset.ageReferenceHolderForm='';const confirm=checkbox(f,'holderConfirm','confirm'),b=submit(f,'authorize');
    f.onsubmit=async ev=>{ev.preventDefault();if(!current()||busy||!confirm.checked)return;busy=true;b.disabled=true;const guard=()=>current()&&f.isConnected&&busy;
     try{const out=await write('kx_enrollment_age_holder_authorize_20253',{p_case:r.case,p_revision:r.revision,p_confirm:true},guard);if(!guard())return;if(out?.case!==r.case||out?.revision!==r.revision+1||out?.holder_authorized!==true||out?.state!=='pending')throw Error();const checked=await refresh();if(!current()||checked?.case!==r.case||checked?.revision!==out.revision||checked?.holder_authorized!==true)throw Error();status.textContent=T('saved');}catch{if(current())status.textContent=T('unavailable');}finally{busy=false;if(b.isConnected)b.disabled=false;}
    };host.append(f);
   }return r;
  }catch{if(current()&&turn===generation)status.textContent=T('unavailable');return null;}
 }
 root.append(btn('refresh',()=>{if(!busy)void refresh();}));return refresh();
}
export function mountEnrollmentAgeOwner(root,{isCurrent=()=>true}={}){
 const base=owns(root,isCurrent),current=()=>base()&&state.session?.platform_admin===true&&state.session?.platform_level==='owner';
 if(!current())return;
 const {host,status}=mountControls(root,'ownerTitle');let generation=0,offset=0;const limit=30;
 async function load(){if(!current())return;const turn=++generation;host.replaceChildren();status.textContent=T('waiting');try{const rows=await read('kx_enrollment_age_owner_queue_20253',{p_offset:offset,p_limit:limit});if(!current()||turn!==generation)return;if(!Array.isArray(rows))throw Error();status.textContent=rows.length?'':T('inactive');
  for(const r of rows.filter(valid)){if(!id(r.case))continue;const a=el('article');a.style.cssText='display:grid;grid-template-columns:minmax(0,1fr);gap:.5rem;border:1px solid rgba(255,255,255,.13);padding:.6rem;border-radius:8px;min-width:0';summary(a,r);a.append(btn('review',()=>openReview(r.case)));host.append(a);}
  if(offset>0)host.append(btn('previous',()=>{offset=Math.max(0,offset-limit);void load();}));if(rows.length===limit)host.append(btn('next',()=>{offset+=limit;void load();}));
 }catch{if(current()&&turn===generation)status.textContent=T('unavailable');}}
 function openReview(caseId){if(!current()||!id(caseId))return;const {wrap}=openDetail({title:T('ownerTitle'),body:'<div data-age-reference-owner-review></div>'}),target=wrap.querySelector('[data-age-reference-owner-review]');const guard=()=>current()&&wrap.isConnected&&target.isConnected;const {host:h,status:s}=mountControls(target,'review',false);let busy=false,serial=0;
  async function refresh(){if(!guard())return null;const turn=++serial;h.replaceChildren();s.textContent=T('waiting');try{const r=await read('kx_enrollment_age_owner_read_20253',{p_case:caseId});if(!guard()||turn!==serial)return null;if(!valid(r)||r.case!==caseId)throw Error();s.textContent='';summary(h,r);if(r.checked_on)h.append(el('p',T('date')+' · '+String(r.checked_on).slice(0,10)));if(['identity_original','independent_prior_verification'].includes(r.checked_kind))h.append(el('p',T(r.checked_kind==='identity_original'?'original':'prior')));if(r.purpose)h.append(el('p',T(r.purpose==='existing_written'?'written':'holder')));if(r.review_method)h.append(el('p',T('reviewMethod')+' · '+T(r.review_method==='identity_original'?'original':'prior')));
   addRevoke(h,r,guard,refresh,s);
   if(r.state==='pending'){
    h.append(btn('reject',async()=>{if(!guard()||busy||!window.confirm(T('confirmReject')))return;await decide(r,{p_decision:'reject',p_verified_dob:null,p_verified_name:null,p_review_method:null,p_original_checked:false,p_purpose_checked:false,p_expires_at:null});}));
    if(r.review_ready===true){const f=form();f.dataset.ageReferenceOwnerForm='';const dob=field(f,'dob','dob','date'),name=field(f,'name','name','text');name.maxLength=160;const method=select(f,'reviewMethod','method',[['identity_original','original'],['independent_prior_verification','prior']]);const original=checkbox(f,'ownerOriginal','original'),purpose=checkbox(f,'ownerPurpose','purpose'),b=submit(f,'approve');f.onsubmit=async ev=>{ev.preventDefault();if(!guard()||busy||!dob.value||!name.value.trim()||!method.value||!original.checked||!purpose.checked)return;const verifiedDob=dob.value,verifiedName=name.value.trim();dob.value='';name.value='';b.disabled=true;try{await decide(r,{p_decision:'approve',p_verified_dob:verifiedDob,p_verified_name:verifiedName,p_review_method:method.value,p_original_checked:true,p_purpose_checked:true,p_expires_at:new Date(Date.now()+29*864e5).toISOString()});}finally{if(b.isConnected)b.disabled=false;}};h.append(f);}
   }return r;
  }catch{if(guard()&&turn===serial)s.textContent=T('unavailable');return null;}}
  async function decide(r,payload){if(!guard()||busy)return;busy=true;const live=()=>guard()&&busy;try{const out=await write('kx_enrollment_age_owner_decide_20253',{p_case:r.case,p_revision:r.revision,...payload,p_confirm:true},live);if(!live())return;const expected=payload.p_decision==='approve'?'approved':'rejected';if(!valid(out)||out.case!==r.case||out.revision!==r.revision+1||out.state!==expected||out.current!==(expected==='approved'))throw Error();const checked=await refresh();if(!guard()||checked?.case!==r.case||checked?.revision!==out.revision||checked?.state!==expected||checked?.current!==(expected==='approved'))throw Error();s.textContent=T('saved');void load();}catch{if(guard())s.textContent=T('unavailable');}finally{busy=false;}}
  void refresh();
 }
 root.append(btn('review',()=>void load(),true));
}
