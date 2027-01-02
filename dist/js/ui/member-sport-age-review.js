import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {releaseReady} from '../core/release-readiness.js';
import {openDetail,discardModalLayer} from './components.js';
import {bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {esc} from '../core/utils.js';
import {memberSportAgeCopy as T} from '../i18n/member-sport-age-copy.js';
const feature='memberSportAgeEvidence20237',policy='member-sport-age-review-20237-v1',id=x=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
const read=(n,a)=>backend.globalReadRpc(n,a),write=(n,a,guard)=>backend.globalWriteRpc(n,a,guard);
const valid=r=>r&&Number.isSafeInteger(r.revision)&&r.revision>=0&&id(r.grant);
const sources=r=>Array.isArray(r?.sources)?r.sources.filter(s=>id(s.request)&&id(s.document)&&Number.isFinite(Date.parse(s.verified_at))):[];
const button=(text,action,style='ghost')=>{const b=document.createElement('button');b.type='button';b.className='btn btn-'+style+' btn-sm';b.textContent=T(text);b.onclick=action;return b;};
function proofForm(items,confirmCopy,action){
 const form=document.createElement('form');form.style.display='grid';form.style.gap='.7rem';form.dataset.ageProofForm='';
 const label=document.createElement('label'),select=document.createElement('select');label.textContent=T('choose');select.required=true;select.name='source';select.style.width='100%';
 const empty=document.createElement('option');empty.value='';empty.textContent='—';select.append(empty);
 items.forEach((s,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=T('source')+' '+(i+1)+' · '+String(s.verified_at).slice(0,10);select.append(o);});label.append(select);form.append(label);
 const consent=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.name='confirm';check.required=true;consent.append(check,document.createTextNode(' '+T(confirmCopy)));form.append(consent);const submit=document.createElement('button');submit.type='submit';submit.className='btn btn-primary';submit.textContent=T('confirm');form.append(submit);
 form.onsubmit=async e=>{e.preventDefault();if(submit.disabled||!check.checked||select.value==='')return;const item=items[Number(select.value)];if(!item)return;submit.disabled=true;try{await action(item);}finally{if(form.isConnected)submit.disabled=false;}};return form;
}
export async function openMemberSportAgeChoice(grant){
 const session=state.session,context=accountContextKey(session);if(!releaseReady(feature)||!session?.id||session.support_mode||!id(grant))return;
 const {wrap}=openDetail({title:T('holder'),subtitle:T('explain'),body:'<p data-age-status role="status">'+esc(T('loading'))+'</p><div data-age-host></div>'});
 const live=()=>wrap.isConnected&&state.session===session&&accountContextKey(state.session)===context&&releaseReady(feature),host=wrap.querySelector('[data-age-host]'),status=wrap.querySelector('[data-age-status]');
 const args={p_grant:grant};function render(r){if(!live()||!valid(r)||r.grant!==grant)return;host.replaceChildren();status.textContent=r.authorized?T(r.current?'active':'pending'):'';const items=sources(r);
 async function choice(item,allow){if(!live())return;try{const result=await write('kx_member_sport_age_holder_choice_20237',{...args,p_revision:r.revision,p_request:item?.request??null,p_document:item?.document??null,p_verified_at:item?.verified_at??null,p_policy:policy,p_authorize:allow,p_confirm:true},live);if(!live())return;const checked=await read('kx_member_sport_age_holder_read_20237',args);if(!live())return;if(!valid(result)||!valid(checked)||checked.grant!==grant||checked.revision!==result.revision||checked.revision!==r.revision+1||checked.authorized!==allow)throw Error();render(checked);status.textContent=T('saved')+(allow?' · '+T('pending'):'');}catch{if(live())status.textContent=T('unavailable');}}
 if(r.authorized){const b=button('withdraw',async()=>{if(!live()||b.disabled)return;b.disabled=true;await choice(null,false);if(b.isConnected)b.disabled=false;});host.append(b);}
 else if(items.length)host.append(proofForm(items,'allow',s=>choice(s,true)));
 else{const p=document.createElement('p');p.textContent=T('empty');host.append(p);}
 }
 try{const r=await read('kx_member_sport_age_holder_read_20237',args);if(!live())return;if(!valid(r)||r.grant!==grant)throw Error();render(r);}catch{if(live())status.textContent=T('unavailable');}
}
export function mountMemberSportAgeOwner(root,{selectedCase=null,scopeCurrent=()=>true,onChanged=()=>{},autoOpen=false}={}){
 if(typeof scopeCurrent!=='function'||!scopeCurrent()||selectedCase&&(!id(selectedCase.account)||!id(selectedCase.grant)))return;
 const exactCase=selectedCase?Object.freeze({account:selectedCase.account,grant:selectedCase.grant}):null;let caseChanged=false;
 const session=state.session,context=accountContextKey(session);if(!root?.isConnected||!releaseReady(feature)||session?.platform_admin!==true||session.platform_level!=='owner'||session.support_mode)return;
 const live=()=>scopeCurrent()&&root.isConnected&&state.session===session&&accountContextKey(state.session)===context&&releaseReady(feature)&&state.session.platform_admin===true&&state.session.platform_level==='owner';
 root.innerHTML='<h3>'+esc(T('owner'))+'</h3><p class="muted">'+esc(T('explain'))+'</p><button class="btn btn-ghost" data-age-queue-open>'+esc(T('review'))+'</button><p data-age-queue-status role="status"></p><div data-age-queue></div>';
 const host=root.querySelector('[data-age-queue]'),status=root.querySelector('[data-age-queue-status]');let offset=0,generation=0;const limit=30;
 async function load(){if(!live())return;if(exactCase){caseChanged=true;return;}const turn=++generation;status.textContent=T('loading');host.replaceChildren();
 try{const rows=await read('kx_member_sport_age_owner_queue_20237',{p_offset:offset,p_limit:limit});if(!live()||turn!==generation)return;if(!Array.isArray(rows))throw Error();
 status.textContent=rows.length?T('case')+' '+(offset+1)+'–'+(offset+rows.length):T('empty');
 for(const [i,row] of rows.entries()){if(!id(row.account)||!id(row.grant))continue;const article=document.createElement('article'),label=document.createElement('strong');label.textContent=T('case')+' '+(offset+i+1)+' · '+T(row.current?'active':'inactive');article.append(label,button('review',()=>openReview(row)));host.append(article);}
 if(offset>0)host.append(button('previous',()=>{offset=Math.max(0,offset-limit);void load();}));if(rows.length===limit)host.append(button('next',()=>{offset+=limit;void load();}));
 }catch{if(live()&&turn===generation)status.textContent=T('unavailable');}}
 function openReview(row){if(!live()||exactCase&&(row.account!==exactCase.account||row.grant!==exactCase.grant))return;const {wrap}=openDetail({title:T('owner'),subtitle:T('explain'),body:'<p data-age-review-status role="status">'+esc(T('loading'))+'</p><div data-age-review-host></div>'});const check=()=>live()&&wrap.isConnected,h=wrap.querySelector('[data-age-review-host]'),s=wrap.querySelector('[data-age-review-status]'),args={p_account:row.account,p_grant:row.grant};
 if(exactCase){bindCommerceViewGuard(live,{wrap,discard:()=>discardModalLayer(wrap)});wrap.addEventListener('kx:modal-before-close',()=>{if(caseChanged&&live()){caseChanged=false;onChanged();}},{once:true});}
 function render(r){if(!check()||!valid(r)||r.account!==row.account||r.grant!==row.grant)return;h.replaceChildren();s.textContent=T(r.current?'active':'inactive');const items=sources(r);
 if(r.enabled===true&&r.grant_current===true&&items.length&&!r.current){const note=document.createElement('p');note.textContent=T('expiry');h.append(note,proofForm(items,'ownerConfirm',async item=>{if(!check())return;try{const result=await write('kx_member_sport_age_owner_decide_20237',{...args,p_revision:r.revision,p_request:item.request,p_document:item.document,p_verified_at:item.verified_at,p_expires_at:new Date(Date.now()+29*864e5).toISOString(),p_policy:policy,p_confirm:true},check);if(!check())return;const verified=await read('kx_member_sport_age_owner_read_20237',args);if(!check())return;if(!valid(result)||!valid(verified)||verified.account!==row.account||verified.grant!==row.grant||result.revision!==r.revision+1||verified.revision!==result.revision||verified.current!==true)throw Error();render(verified);s.textContent=T('saved');void load();}catch{if(check())s.textContent=T('unavailable');}}));}
 if(r.has_decision){const b=button('withdraw',async()=>{if(!check()||b.disabled)return;b.disabled=true;try{const ok=await write('kx_member_sport_age_revoke_20237',{p_account:row.account,p_revision:r.revision},check);if(!check())return;const verified=await read('kx_member_sport_age_owner_read_20237',args);if(!check())return;if(ok!==true||!valid(verified)||verified.account!==row.account||verified.current!==false)throw Error();render(verified);s.textContent=T('saved');void load();}catch{if(check()){s.textContent=T('unavailable');b.disabled=false;}}});h.append(b);}
 if(!items.length&&!r.current){const p=document.createElement('p');p.textContent=T('empty');h.append(p);}
 }
 void read('kx_member_sport_age_owner_read_20237',args).then(r=>{if(check()&&valid(r)&&r.account===row.account&&r.grant===row.grant)render(r);else if(check())s.textContent=T('unavailable');}).catch(()=>{if(check())s.textContent=T('unavailable');});
 }
 root.querySelector('[data-age-queue-open]').onclick=()=>{if(exactCase){openReview(exactCase);return;}offset=0;void load();};
 if(exactCase&&autoOpen&&live())openReview(exactCase);
}
