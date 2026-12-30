import {inlineConfirm} from '../core/safe-inline-confirm.js';
import {backend} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {holderSportArguments,holderSportRecordDto,holderSportPublicHref} from '../core/member-sport-record-holder.js';
import {holderCredentialCopy as C} from '../i18n/holder-credential-copy.js';
import {memberSportCopy as T} from '../i18n/member-sport-record-copy.js';
import {memberSportPortraitCopy as MSP} from '../i18n/member-sport-portrait-copy.js';
import {clubFighterPortraitCopy as CFP} from '../i18n/club-fighter-portrait-copy.js';
import {openDetail,quickRow} from '../ui/components.js';
import {icon} from '../ui/icons.js';
import {esc} from '../core/utils.js';
const fields=[['sporting_name','name'],['discipline','discipline'],['category_kg','weight'],['fights','fights'],['wins','wins'],['losses','losses'],['draws','draws'],['no_contests','nc']];
export async function mountMemberSportHolder(host,{club=null,member=null,isCurrent=()=>true,read=(args)=>backend.globalReadRpc('kx_member_sport_record_holder_20238',args),context=()=>captureCommerceContext({anchor:host}),enabled=()=>releaseReady('memberSportRecordHolder20238'),open=openDetail}={}){
 const args=holderSportArguments(club,member),scope=context();
 const current=()=>Boolean(args&&enabled()&&host.isConnected&&isCurrent()&&scope());
 const load=async()=>{if(!current())return null;const result=holderSportRecordDto(await read(args),args);return current()?result:null;};
 if(!current())return;host.replaceChildren();
 let first;try{first=await load();}catch{return;}if(!first||!current())return;
 host.innerHTML=quickRow(icon('idCard'),C(1),C(2),'<button type="button" class="btn btn-ghost btn-sm" data-holder-sport-open>'+esc(C(5))+'</button>');
 const button=host.querySelector('[data-holder-sport-open]');
 button.onclick=async()=>{if(!current()||button.disabled)return;button.disabled=true;try{
 const fresh=await load();if(!current())return;if(!fresh){host.replaceChildren();return;}
 const body='<dl class="kx-fed-record" data-holder-sport-view>'+fields.map(([key,label])=>'<div><dt>'+esc(T(label))+'</dt><dd>'+esc(String(fresh.record[key]??'—'))+'</dd></div>').join('')+'</dl><p>'+esc(C(2))+'</p>'+(fresh.slug?'<button type="button" class="btn btn-ghost" data-holder-sport-public>'+esc(C(3))+'</button>':'');
 const modal=open({title:C(1),subtitle:C(2),body});
 const live=()=>current()&&modal.wrap.isConnected;
 bindCommerceViewGuard(current,modal);
 if(fresh.source==='member'&&club&&member&&releaseReady('memberSportPortraitWithdrawals20241')){try{const st=await backend.globalReadRpc('kx_member_sport_portrait_holder_status_20241',args);if(live()&&st){const add=(label,rpc)=>{const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=label;b.onclick=()=>inlineConfirm(b,MSP('withdrawNote'),async()=>{if(!live()||await backend.globalWriteRpc(rpc,args,live)!==true)throw Error(MSP('unavailable'));if(!live())return;const checked=await backend.globalReadRpc('kx_member_sport_portrait_holder_status_20241',args);if(!live()||!checked||(rpc==='kx_member_sport_portrait_remove_20241'&&checked.stored)||(rpc==='kx_member_sport_public_extras_revoke_20241'&&checked.public_extras))throw Error(MSP('unavailable'));b.remove();const p=document.createElement('p');p.textContent=CFP('removed');modal.wrap.querySelector('[data-holder-sport-view]')?.after(p);});modal.wrap.querySelector('[data-holder-sport-view]')?.after(b);};if(st.stored)add(MSP('privateWithdraw'),'kx_member_sport_portrait_remove_20241');if(st.public_extras)add(MSP('publicWithdraw'),'kx_member_sport_public_extras_revoke_20241');}}catch{/* Member portrait feature may not be installed; legacy holder view stays intact. */}}
 const publicButton=modal.wrap.querySelector('[data-holder-sport-public]');
 if(publicButton)publicButton.onclick=async()=>{if(!live()||publicButton.disabled)return;publicButton.disabled=true;try{const checked=await load();if(!live())return;const href=checked?.slug===fresh.slug?holderSportPublicHref(checked.slug):null;if(href){location.assign(href);}else{publicButton.remove();}}catch{if(live())publicButton.remove();}};
 }catch{if(current())host.replaceChildren();}finally{if(current()&&button.isConnected)button.disabled=false;}};
}
