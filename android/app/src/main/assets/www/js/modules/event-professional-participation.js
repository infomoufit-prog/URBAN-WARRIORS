import {backend} from '../core/backend.js';
import {eventProfessionalCopy as L} from '../i18n/event-professional-participation-copy.js';
const states=['none','pendiente','aceptada','rechazada','retirada'];
const stateLabel=s=>L(({pendiente:'pending',aceptada:'accepted',rechazada:'rejected',retirada:'withdrawn'})[s]||'closed');
const make=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n;};
const actionButton=(label,fn)=>{const b=make('button',label);b.type='button';b.className='btn btn-ghost btn-sm';b.onclick=fn;return b;};
export async function mountEventProfessionalParticipation(host,event,{scope,reviewer=false,isCurrent=()=>true,rpc=(action,params,current)=>action==='mine'||action==='organizer_list'?backend.globalReadRpc('app_kx_event_professional_participation_20235',params):backend.globalWriteRpc('app_kx_event_professional_participation_20235',params,current)}={}){
 if(!host||!event?.id||!scope?.id||!scope?.type)return;
 const valid=()=>host.isConnected&&isCurrent();let busy=false;
 const request=async(action,extras={})=>{if(!valid())throw Error('context');const out=await rpc(action,{p_event:event.id,p_profile:scope.id,p_action:action,p_role:scope.type,...extras},valid);if(!valid()||out?.event_id!==event.id)throw Error('context');return out;};
 const title=L(reviewer?'review':scope.type==='competidor'?'athlete':scope.type==='profesional'?'coach':'organization');
 const render=(out)=>{
  if(!valid())return;host.replaceChildren(make('h3',title),make('p',L('notice')),make('p',L(reviewer||scope.type!=='competidor'?'coachPrivacy':'athletePrivacy')));
  const execute=(label,fn,selection=null)=>{const holder=make('div');const start=actionButton(label,()=>{if(!valid()||busy)return;const chosen=selection?.value;if(selection)selection.disabled=true;holder.replaceChildren(make('p',label+(chosen?' · '+L(chosen):'')),actionButton(L('confirm'),async()=>{if(!valid()||busy)return;busy=true;holder.querySelectorAll('button').forEach(b=>b.disabled=true);try{const result=await fn(chosen);if(valid())render(result);}catch{if(valid()){host.append(make('p',L('failed')));holder.replaceChildren(start);if(selection)selection.disabled=false;}}finally{busy=false;}}),actionButton(L('cancel'),()=>{if(selection)selection.disabled=false;holder.replaceChildren(start);}));});holder.append(start);return holder;};
  if(reviewer){
   if(!Array.isArray(out.requests)||out.requests.some(r=>typeof r.id!=='string'||typeof r.name!=='string'||!states.includes(r.state)))throw Error('response');
   if(!out.requests.length)host.append(make('p',L('empty')));
   for(const r of out.requests){const article=make('article');article.className='card';article.append(make('strong',r.name),make('p',L(r.declared_role)||''),make('p',stateLabel(r.state)));if(r.state==='pendiente'){for(const [state,label] of [['aceptada','accept'],['rechazada','reject']])article.append(execute(L(label),()=>request('organizer_review',{p_request:r.id,p_decision:state})));}host.append(article);}
  }else{
   if(out.profile_id!==scope.id||out.role!==scope.type||!states.includes(out.state))throw Error('response');
   if(out.state!=='none')host.append(make('p',stateLabel(out.state)),make('p',L(out.declared_role)||''));
   if((out.state==='none'||out.state==='retirada'&&scope.type==='competidor')&&out.can_request===true){
    const roles=scope.type==='competidor'?['competidor']:out.roles;
    if(!Array.isArray(roles)||!roles.length||roles.some(r=>!['competidor','club','federacion','patrocinador','entrenador','representante_manager','medico_sanitario','arbitro_juez'].includes(r)))throw Error('response');
    const select=make('select');select.setAttribute('aria-label',L('role'));for(const r of roles){const opt=make('option',L(r));opt.value=r;select.append(opt);}if(scope.type!=='competidor')host.append(select);
    host.append(execute(L('send'),chosen=>request('request',{p_decision:chosen}),select));
   }
   else if(out.state==='pendiente')host.append(execute(L('withdraw'),()=>request('withdraw')));
   else if(out.state==='none')host.append(make('p',L('closed')));
  }
 };
 try{const response=await request(reviewer?'organizer_list':'mine');if(valid())render(response);}catch{if(valid())host.replaceChildren(make('h3',title),make('p',L('failed')));}
}
