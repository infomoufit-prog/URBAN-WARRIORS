import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {sportIdUuid} from '../core/sport-id-model.js';
import {esc} from '../core/utils.js';
import {openDetail,openForm,toast} from './components.js';
import {compliancePayload,complianceMissing,declarationsFromProfile} from '../core/event-compliance-model.js';
import {eventComplianceCopy as C} from '../i18n/event-compliance-copy.js';
const checked=(id,r)=>r?.ok===true&&r.event_id===id&&typeof r.ticketing_compliance_ready==='boolean';
const status=(r)=>r?.profile_state==='complete'?'complete':r?.profile_state==='missing'?'missing':'outstanding';
const notes=rs=>'<ul>'+[...new Set(rs)].filter(x=>C(x)).map(x=>'<li>'+esc(C(x))+'</li>').join('')+'</ul>';
export const eventComplianceLabel=()=>C('title');
async function load(id,valid){
 if(!valid()||!sportIdUuid(id))throw Error('CONTEXT');
 const allowed=await backend.globalReadRpc('app_kombax_evento_puede_gestionar_v160',{p_evento_id:id});
 if(!valid()||allowed!==true)throw Error('CONTEXT');
 const r=await backend.globalReadRpc('app_kombax_event_compliance_r630',{p_event_id:id});
 if(!valid()||!checked(id,r))throw Error('UNVERIFIED');
 return r;
}
export async function eventComplianceDiagnostic(event,valid=captureCommerceContext()){
 if(!valid()||!sportIdUuid(event?.id))return null;
 try{const r=await backend.globalReadRpc('kx_event_compliance_diagnostic_v1',{p_event:event.id});return valid()&&r?.event_id===event.id&&Array.isArray(r.reasons)?r:null;}catch{return null;}
}
export function eventComplianceStatusMarkup(r){return r?'<p role="status">'+esc(C(r.free_ready===true?'ready':'blocked'))+' · '+esc(C(status(r)))+'</p>'+notes(r.reasons):'<p role="status">'+esc(C('unavailable'))+'</p>';}
export async function openEventCompliance(event,{isCurrent=captureCommerceContext(),onDone=()=>{}}={}){
 const id=event?.id;try{const r=await load(id,isCurrent);if(!isCurrent())return;
 const p=r.profile||{},opts=[{value:'',label:C('choose')},{value:'no',label:C('notRequired')},{value:'pending',label:C('pending')},{value:'provided',label:C('provided')}];
 const fields=['cancellation_policy','refund_policy','age_restrictions','access_rules'].map((name,i)=>({name,label:C(['cancellation','refund','age','access'][i]),type:'textarea',full:true,maxLength:name==='age_restrictions'?2000:5000}));
 fields.push({name:'venue_confirmed',label:C('venue'),type:'checkbox'},{name:'capacity_confirmed',label:C('confirm_capacity'),type:'checkbox'},{name:'permits',label:C('permits'),type:'select',required:true,options:opts,help:C('notVerified')},{name:'insurance',label:C('insurance'),type:'select',required:true,options:opts,help:C('notVerified')},{name:'attest',label:C('attest'),type:'checkbox',required:true,full:true});
 const initial={...p,venue_confirmed:p.venue_confirmed===true,capacity_confirmed:p.capacity_confirmed===true,permits:declarationsFromProfile(r.profile,'permits'),insurance:declarationsFromProfile(r.profile,'insurance'),attest:false};
 let busy=false;
 const form=openForm({title:C('title'),subtitle:[C('intro'),C(!r.profile?'missing':r.ticketing_compliance_ready?'complete':'outstanding'),...complianceMissing(r.profile).map(k=>C(k))].join(' · '),fields,initial,submitText:C('save'),closeOnlyOwned:true,formatError:()=>C('unavailable'),onSubmit:async v=>{
   if(busy||!isCurrent()||!form.wrap?.isConnected)throw Error('CONTEXT');busy=true;
   try{const fresh=await load(id,isCurrent);if(JSON.stringify(fresh.profile)!==JSON.stringify(r.profile))throw Error('STALE');const payload=compliancePayload(v);
    // Keep an existing verified record only if the organizer has not changed the declaration.
    for(const k of ['permits','insurance'])if(fresh.profile?.[k+'_status']==='verified'&&payload[k+'_status']==='provided')payload[k+'_status']='verified';
    const request=crypto.randomUUID(),guard=()=>isCurrent()&&form.wrap.isConnected;
    const out=await backend.globalWriteRpc('app_kombax_event_compliance_mutate_r630',{p_event_id:id,p_payload:{...payload,attestation:true},p_request_id:request},guard);
    if(!guard()||out?.ok!==true||out.request_id!==request||out.data?.event_id!==id)throw Error('UNVERIFIED');
    const readback=await load(id,guard);
    if(!guard()||!readback.profile||Object.entries(payload).some(([k,val])=>(readback.profile[k]??'')!==val))throw Error('UNVERIFIED');
    toast(C('saved'));setTimeout(()=>{if(isCurrent())onDone();},350);
   }finally{busy=false;}
 }});
 bindCommerceViewGuard(isCurrent,{...form,close:()=>form.wrap.remove()});
 }catch{if(isCurrent())toast(C('unavailable'),'error');}
}
export function mountOwnerEventCompliance(root,{valid=captureCommerceContext()}={}){
 if(!root?.isConnected||state.session?.platform_level!=='owner'||state.session?.support_mode||!valid())return;
 root.innerHTML='<p>'+esc(C('ownerNote'))+'</p><form data-kx-event-compliance-search><label>'+esc(C('search'))+'<input type="search" maxlength="100" name="query"></label><button class="btn btn-primary" type="submit">'+esc(C('review'))+'</button></form><div role="status" data-kx-event-compliance-results></div>';
 const form=root.querySelector('form'),host=root.querySelector('[data-kx-event-compliance-results]');let gen=0;
 const read=async()=>{const seq=++gen,live=()=>valid()&&root.isConnected&&state.session?.platform_level==='owner'&&!state.session?.support_mode&&seq===gen;if(!live())return;host.textContent='';try{const rows=await backend.globalReadRpc('kx_owner_event_compliance_list_v1',{p_query:form.elements.query.value.trim(),p_limit:40});if(!live()||!Array.isArray(rows)||rows.some(r=>!sportIdUuid(r.event_id)))throw Error('UNVERIFIED');host.innerHTML=rows.map(r=>'<article class="card"><strong>'+esc(r.event_name)+'</strong>'+eventComplianceStatusMarkup(r)+'</article>').join('')||'—';}catch{if(live())host.textContent=C('unavailable');}};
 form.onsubmit=e=>{e.preventDefault();void read();};void read();
}
