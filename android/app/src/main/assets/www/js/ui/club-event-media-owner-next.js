import {client} from '../core/backend.js';
import {state} from '../core/state.js';
import {mountOwnerPersonalMfa} from './owner-personal-mfa.js';
import {clubEventMediaGate} from '../modules/club-event-media-next.js';
import {clubEventMediaOwnerCopy as copy} from '../i18n/club-event-media-owner-copy.js';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const owner=s=>s?.scope==='platform-admin'&&s.platform_admin===true&&s.platform_level==='owner'&&!s.support_mode;
const call=(name,args,current)=>client.request('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(args),assertCurrent:current,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',timeoutMs:8000});
export async function mountClubEventMediaOwnerNext(host,{clubId,valid,read=call}={}){
 if(!host||!uuid(clubId)||!owner(state.session)||!clubEventMediaGate()||!valid())return;const opening=state.session,auth=client.session?.user?.id||null,L=copy();let busy=false,seq=0;
 const live=()=>host.isConnected&&valid()&&owner(state.session)&&state.session===opening&&clubEventMediaGate()&&(client.session?.user?.id||null)===auth&&(!auth||auth===opening.id);
 const node=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n};const button=(txt,fn)=>{const n=node('button',txt);n.type='button';n.className='btn btn-ghost';n.onclick=fn;return n};
 const check=r=>r?.club===clubId&&typeof r.enabled==='boolean'&&(r.epoch===null||uuid(r.epoch))&&(!r.enabled||uuid(r.epoch)&&Number.isFinite(Date.parse(r.expires_at))&&Date.parse(r.expires_at)>Date.now());
 const refresh=async(message='')=>{if(!live()||busy)return;const t=++seq,guard=()=>live()&&t===seq;let r;try{r=await read('kx_club_event_media_policy_status_next',{p_club:clubId},guard)}catch{if(guard())host.replaceChildren(node('p',L[9]),button(L[10],()=>void refresh()));return}if(!guard())return;
 if(r?.club===clubId&&r.needs_owner_mfa===true){host.replaceChildren(node('h4',L[0]));const h=node('div');host.append(h);mountOwnerPersonalMfa(h,{valid:guard,onDone:()=>refresh()});return;}
 if(!check(r)){host.replaceChildren(node('p',L[9]));return;}
 const section=node('section');section.className='kx-platform-section';const status=node('p',message);status.setAttribute('role','status');section.append(node('h4',L[0]),node('p',r.enabled?L[2]+' '+new Date(r.expires_at).toLocaleDateString():L[1]));
 const days=node('input');days.type='number';days.min='1';days.max='90';days.style.maxWidth='100%';const dl=node('label',L[4]);dl.append(days);
 const grantAck=node('input'),grantLabel=node('label');grantAck.type='checkbox';grantLabel.append(grantAck,document.createTextNode(' '+L[5]));
 const run=async(enable,ack)=>{const d=Number(days.value),expiry=Date.now()+d*86400000-1000;if(!guard()||busy||!ack.checked||enable&&(!Number.isInteger(d)||d<1||d>90||r.enabled&&expiry<Date.parse(r.expires_at)))return;busy=true;const ticket=++seq,current=()=>live()&&ticket===seq;let done=false;try{const result=await read('kx_club_event_media_policy_next',{p_club:clubId,p_expected:r.epoch,p_enable:enable,p_expires:enable?new Date(expiry).toISOString():null,p_confirm:true},current);if(!current()||!check(result)||result.enabled!==enable)throw Error();const fresh=await read('kx_club_event_media_policy_status_next',{p_club:clubId},current);if(!current()||!check(fresh)||fresh.epoch!==result.epoch||fresh.enabled!==enable)throw Error();done=true;}catch{if(current())status.textContent=L[9]}finally{busy=false;if(live()&&done)void refresh(L[8]);else if(live())host.replaceChildren(node('p',L[9]),button(L[10],()=>void refresh()))}};
 const grant=button(L[3],()=>void run(true,grantAck));grant.disabled=true;const enableCheck=()=>grant.disabled=!grantAck.checked||!Number.isInteger(Number(days.value))||Number(days.value)<1||Number(days.value)>90||r.enabled&&Date.now()+Number(days.value)*86400000-1000<Date.parse(r.expires_at);grantAck.onchange=enableCheck;days.oninput=enableCheck;section.append(dl,grantLabel,grant);
 if(r.enabled){section.append(node('p',L[11]));const revokeAck=node('input'),revokeLabel=node('label'),revoke=button(L[6],()=>void run(false,revokeAck));revokeAck.type='checkbox';revokeLabel.append(revokeAck,document.createTextNode(' '+L[7]));revoke.disabled=true;revokeAck.onchange=()=>revoke.disabled=!revokeAck.checked;section.append(revokeLabel,revoke)}section.append(status,button(L[10],()=>void refresh()));host.replaceChildren(section);
 };await refresh();
}
