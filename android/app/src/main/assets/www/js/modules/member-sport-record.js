import {memberSportPortraitCopy as MSP} from '../i18n/member-sport-portrait-copy.js';
import {clubFighterDelegationCopy as D} from '../i18n/club-fighter-delegation-copy.js';
import {clubFighterPortraitCopy as CFP} from '../i18n/club-fighter-portrait-copy.js';
import {state} from '../core/state.js';
import {backend} from '../core/backend.js';
import {accountContextKey} from '../core/account-context.js';
import {releaseReady} from '../core/release-readiness.js';
import {openDetail,discardModalLayer} from '../ui/components.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {esc} from '../core/utils.js';
import {memberSportCopy as T} from '../i18n/member-sport-record-copy.js';
const id=x=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
const fields=[['sporting_name','name','text',100],['discipline','discipline','text',80],['category_kg','weight','number'],['fights','fights','number'],['wins','wins','number'],['losses','losses','number'],['draws','draws','number'],['no_contests','nc','number']];
export async function openMemberSportRecord(club,socio){
 const session=state.session,context=accountContextKey(session);
 if(!releaseReady('memberSportRecord20237')||!id(club)||!id(socio)||session?.club_id!==club||session.support_mode||!['direccion','secretaria'].includes(session.rol))return;
 const scope=captureCommerceContext({anchor:null});
 const modal=openDetail({title:T('title'),subtitle:T('subtitle'),body:'<p data-msr-status role="status">'+esc(T('loading'))+'</p><div data-msr-host></div>'});
 const {wrap}=modal;modal.discard=()=>discardModalLayer(wrap);
 const live=()=>wrap.isConnected&&scope()&&state.session===session&&accountContextKey(state.session)===context&&releaseReady('memberSportRecord20237');
 bindCommerceViewGuard(()=>scope()&&state.session===session&&accountContextKey(state.session)===context&&releaseReady('memberSportRecord20237'),modal);
 const host=wrap.querySelector('[data-msr-host]'),status=wrap.querySelector('[data-msr-status]'),args={p_club:club,p_socio:socio};
 const valid=r=>r?.member===socio&&r.private===true&&Number.isSafeInteger(r.revision)&&r.revision>=0;
 function render(r){if(!live()||!valid(r))return;host.replaceChildren();status.textContent='';
  const heading=document.createElement('h3');const sportingName=r.record?.sporting_name||r.name;heading.textContent=sportingName+' · '+T('amateur');host.append(heading);if(sportingName!==r.name){const memberName=document.createElement('small');memberName.textContent=r.name;host.append(memberName);}
  if(!r.editable){status.textContent=T(r.canonical?'canonical':'unavailable');}
  const form=document.createElement('form');form.dataset.msrForm='';form.style.display='grid';form.style.gap='.7rem';
  for(const [key,copy,type,max] of fields){const label=document.createElement('label'),input=document.createElement('input');label.textContent=T(copy);input.name=key;input.type=type;input.style.width='100%';input.style.boxSizing='border-box';input.value=r.record?.[key]??(key==='sporting_name'&&!r.record?r.name:'');input.disabled=!r.editable;if(type==='text'){input.required=true;input.maxLength=max;}else{input.min=key==='category_kg'?'0.01':'0';input.max=key==='category_kg'?'400':'99999';input.step=key==='category_kg'?'.01':'1';}label.append(input);form.append(label);}
  if(r.editable){const button=document.createElement('button');button.type='submit';button.className='btn btn-primary';button.textContent=T('save');form.append(button);form.onsubmit=async e=>{e.preventDefault();if(!live()||button.disabled)return;const f=new FormData(form),num=k=>f.get(k)===''?null:Number(f.get(k)),val=k=>String(f.get(k)||'').trim();const payload={...args,p_revision:r.revision,p_name:val('sporting_name'),p_discipline:val('discipline'),p_weight:num('category_kg'),p_fights:num('fights'),p_wins:num('wins'),p_losses:num('losses'),p_draws:num('draws'),p_nc:num('no_contests')};const results=[payload.p_wins,payload.p_losses,payload.p_draws,payload.p_nc];if(!payload.p_name||!payload.p_discipline||results.some(x=>x!==null)&&(payload.p_fights===null||results.reduce((a,x)=>a+(x||0),0)>payload.p_fights)){status.textContent=T('invalid');return;}button.disabled=true;const inputs=Array.from(form.querySelectorAll('input'));inputs.forEach(input=>input.disabled=true);try{const saved=await backend.globalWriteRpc('kx_club_member_sport_record_save_20237',payload,live);if(!live())return;if(!valid(saved)||saved.revision!==r.revision+1)throw Error('UNCONFIRMED');const checked=await backend.globalReadRpc('kx_club_member_sport_record_read_20237',args);if(!live())return;const expected={sporting_name:payload.p_name,discipline:payload.p_discipline,category_kg:payload.p_weight,fights:payload.p_fights,wins:payload.p_wins,losses:payload.p_losses,draws:payload.p_draws,no_contests:payload.p_nc};if(!valid(checked)||checked.revision!==saved.revision||!Object.entries(expected).every(([k,v])=>checked.record?.[k]===v))throw Error('UNCONFIRMED');render(checked);status.textContent=T('saved');}catch(error){if(live()){status.textContent=T(String(error?.message||'').includes('STALE')?'stale':'unavailable');button.disabled=false;inputs.forEach(input=>input.disabled=false);}}};}
  host.append(form);if(r.editable&&r.revision>0&&(releaseReady('memberSportPortrait20241')||releaseReady('memberSportPortraitWithdrawals20241'))){const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.dataset.memberPortrait='';b.textContent=MSP('entry');b.onclick=()=>{if(live())void import('./member-sport-portrait.js').then(m=>live()&&m.openMemberSportPortrait(club,socio));};host.append(b);}const note=document.createElement('p');note.textContent=CFP('private')+' '+CFP('prepare')+' '+CFP('linked');host.append(note);if(r.canonical&&releaseReady('clubFighterDelegation20220')){const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=D('reviewPublication');b.onclick=()=>{if(live())void import('./sport-card-organizations.js').then(m=>live()&&m.openClubFighterPublication(club,socio));};host.append(b);}if(!releaseReady('memberSportPublication20237')){const blocked=document.createElement('p');blocked.textContent=CFP('disabled');host.append(blocked);}
  if(r.editable&&r.revision>0&&releaseReady('memberSportPublication20237'))void import('./member-sport-publication.js').then(m=>{if(live()&&form.isConnected)m.mountMemberSportPublication(host,{args,record:r,live,form});}).catch(()=>{});
 }
 try{const result=await backend.globalReadRpc('kx_club_member_sport_record_read_20237',args);if(!live())return;if(!valid(result))throw Error();render(result);}catch{if(live())status.textContent=T('unavailable');}
}
