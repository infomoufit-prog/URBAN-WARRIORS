import {matchmakingRules,matchResponseInScope} from '../core/event-matchmaking-model.js';
import {matchmakingCopy} from '../i18n/event-matchmaking-copy.js';
import {releaseReady} from '../core/release-readiness.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {usageWorkspaceContext} from '../ui/personal-navigation.js';
import {client} from '../core/backend.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {matchmakingScopedRpc} from '../core/event-matchmaking-rpc.js';
import {state} from '../core/state.js';
import {esc} from '../core/utils.js';
import {openDetail} from '../ui/components.js';

export function renderMatchCandidates(rows,c){
 return rows.map(row=>`<article class="kx-match-card"><header><div><h3>${esc(row.name)}</h3><span>${esc(row.club_name||'—')} · ${esc(row.level)} · ${esc(row.weight)} kg</span></div><strong>${esc(row.score)}/100</strong></header><dl>${[['level','level_score',30],['record','record_score',30],['weight','weight_score',25],['club','club_score',15]].map(([key,field,max])=>`<div><dt>${esc(c[key])}</dt><dd><meter min="0" max="${max}" value="${Number(row[field])}"></meter> ${esc(row[field])}/${max}</dd></div>`).join('')}</dl><small>${esc(c.record)}: ${esc(row.fights)}</small><button type="button" class="btn btn-primary" data-match-review="${esc(row.registration_id)}">${esc(c.review)}</button></article>`).join('');
}
export function eventMatchScope(event,actor){
 if(!event?.id||!actor?.id||!state.session?.id||state.session.support_mode||event.can_manage!==true)return false;
 return actor.type==='club'?state.session.club_id===actor.id:actor.type==='perfil_directo'&&!state.session.club_id&&usageWorkspaceContext()?.profileId===actor.id;
}
const fields=[['min_age','ageMin',18,99,1],['max_age','ageMax',18,99,1],['max_age_gap','ageGap',0,10,1],['min_weight','weightMin',15,300,.01],['max_weight','weightMax',15,300,.01],['max_weight_gap','weightGap',0,10,.01],['min_fights','fights',0,9999,1],['max_weighin_hours','hours',1,72,1]];
export async function openEventMatchmaking({event,actor,onDone}){
 const c=matchmakingCopy(),scope=accountContextKey(state.session),initial=usageWorkspaceContext()?.profileId||null;
 const {wrap,back}=openDetail({title:c.title,subtitle:event?.nombre||'',body:`<section class="kx-matchmaking"><p>${esc(c.note)}</p><div data-match-status role="status">${esc(c.loading)}</div><div data-match-form></div><div data-match-results></div></section>`,width:'880px',className:'kx-matchmaking-modal',closeMode:'back'});
 const originalActor=client.session?.user?.id,contextGuard=captureCommerceContext({anchor:wrap});
 const host=wrap.querySelector('[data-match-form]'),status=wrap.querySelector('[data-match-status]'),resultHost=wrap.querySelector('[data-match-results]');
 let alive=true,generation=0;const invalidate=()=>{alive=false;window.removeEventListener(accountContextChanged,invalidate);window.removeEventListener('hashchange',invalidate);host.replaceChildren();resultHost.replaceChildren();status.textContent=c.changed;};
 const current=()=>contextGuard()&&alive&&releaseReady('eventMatchmaking')&&client.session?.user?.id===originalActor&&wrap.isConnected&&scope===accountContextKey(state.session)&&initial===(usageWorkspaceContext()?.profileId||null)&&eventMatchScope(event,actor);
 wrap.addEventListener('kx:modal-before-close',invalidate,{once:true});window.addEventListener(accountContextChanged,invalidate,{once:true});window.addEventListener('hashchange',invalidate,{once:true});
 if(!releaseReady('eventMatchmaking')||!current()){status.textContent=c.unavailable;return;}
 const args={p_event:event.id,p_actor_type:actor.type,p_actor_id:actor.id};
 const rpc=(name,payload)=>matchmakingScopedRpc(name,payload,originalActor,()=>{if(!current())throw Error('MATCHMAKING_CONTEXT');});
 bindCommerceViewGuard(current,{wrap,close:back});
 try{
  const ctx=await rpc('app_kx_event_matchmaking_context_v1',args);if(!current()||!matchResponseInScope(ctx,event.id,actor))throw Error();
  const regs=Array.isArray(ctx.registrations)?ctx.registrations:[],feds=Array.isArray(ctx.federations)?ctx.federations:[];
  status.textContent='';if(!regs.length||!feds.length){status.textContent=c.none;return;}
  host.innerHTML=`<form class="kx-match-form"><label>${esc(c.anchor)}<select name="anchor" required><option value="">—</option>${regs.map(r=>`<option value="${esc(r.id)}">${esc(r.name)} · ${esc(r.discipline)} · ${esc(r.category)}</option>`).join('')}</select></label><label>${esc(c.federation)}<select name="federation_id" required><option value="">—</option>${feds.map(f=>`<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select></label><label class="kx-match-wide">${esc(c.reference)}<input name="reference" minlength="3" maxlength="160" required></label>${fields.map(([name,label,min,max,step])=>`<label>${esc(c[label])}<input type="number" name="${name}" min="${min}" max="${max}" step="${step}" required></label>`).join('')}<label class="kx-match-wide kx-match-check"><input name="different_clubs" type="checkbox"> ${esc(c.clubs)}</label><label class="kx-match-wide kx-match-check"><input name="confirmed" type="checkbox" required> ${esc(c.rules)}</label><button class="btn btn-primary kx-match-wide" type="submit">${esc(c.search)}</button></form>`;
  const form=host.querySelector('form');
  const read=()=>{const values=Object.fromEntries(new FormData(form));const anchor=regs.find(r=>r.id===values.anchor);return {anchor,rules:matchmakingRules({...values,discipline:anchor?.discipline,category:anchor?.category,confirmed:form.elements.confirmed.checked,different_clubs:form.elements.different_clubs.checked})}};
  const reset=()=>{generation++;resultHost.replaceChildren();status.textContent='';};form.addEventListener('input',reset);
  form.addEventListener('submit',async e=>{
   e.preventDefault();const {anchor,rules}=read(),ticket=++generation;resultHost.replaceChildren();if(!current()||!anchor||!rules){status.textContent=c.unavailable;return;}
   status.textContent=c.loading;
   try{
    const found=await rpc('app_kx_event_matchmaking_search_v1',{...args,p_anchor:anchor.id,p_rules:rules});
    if(!current()||ticket!==generation)return;if(!matchResponseInScope(found,event.id,actor,anchor.id)||!found.anchor_eligible){status.textContent=c.none;return;}
    const rows=Array.isArray(found.candidates)?found.candidates:[];status.textContent=rows.length?c.eligible:c.none;resultHost.innerHTML=renderMatchCandidates(rows,c);
    resultHost.querySelectorAll('[data-match-review]').forEach(button=>button.addEventListener('click',async()=>{
     const row=rows.find(x=>x.registration_id===button.dataset.matchReview);if(!row||!current()||ticket!==generation)return;
     if(!window.confirm(`${anchor.name} × ${row.name}\n${rules.reference}\n${c.confirm}`))return;
     if(!current()||ticket!==generation)return;
     resultHost.querySelectorAll('button').forEach(b=>b.disabled=true);form.querySelectorAll('input,select,button').forEach(b=>b.disabled=true);
     try{const saved=await rpc('app_kx_event_matchmaking_propose_v1',{...args,p_anchor:anchor.id,p_candidate:row.registration_id,p_rules:rules,p_request_id:crypto.randomUUID(),p_confirm:true});if(!current())return;if(!matchResponseInScope(saved,event.id,actor)||saved.state!=='propuesto'||saved.visible_publico!==false||!saved.fight_id)throw Error();resultHost.replaceChildren();status.textContent=c.success;if(onDone){back();onDone(saved);}}catch{if(current()){status.textContent=c.changed;resultHost.replaceChildren();form.querySelectorAll('input,select,button').forEach(b=>b.disabled=false);}}
    }));
   }catch{if(current()&&ticket===generation)status.textContent=c.unavailable;}
  });
 }catch{if(current())status.textContent=c.unavailable;}
}
