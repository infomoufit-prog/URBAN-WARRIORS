import {backend} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {holderSportArguments,holderSportRecordDto,holderSportPublicHref} from '../core/member-sport-record-holder.js';
import {holderCredentialCopy as C} from '../i18n/holder-credential-copy.js';
import {memberSportCopy as T} from '../i18n/member-sport-record-copy.js';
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
 const publicButton=modal.wrap.querySelector('[data-holder-sport-public]');
 if(publicButton)publicButton.onclick=async()=>{if(!live()||publicButton.disabled)return;publicButton.disabled=true;try{const checked=await load();if(!live())return;const href=checked?.slug===fresh.slug?holderSportPublicHref(checked.slug):null;if(href){location.assign(href);}else{publicButton.remove();}}catch{if(live())publicButton.remove();}};
 }catch{if(current())host.replaceChildren();}finally{if(current()&&button.isConnected)button.disabled=false;}};
}
