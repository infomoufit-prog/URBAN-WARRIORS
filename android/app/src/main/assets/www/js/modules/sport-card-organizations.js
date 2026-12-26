import {accountContextKey} from '../core/account-context.js';
import { state } from '../core/state.js';
import { backend } from '../core/backend.js';
import { esc } from '../core/utils.js';
import { openDetail } from '../ui/components.js';
import { sportOrgText as c } from '../i18n/sport-organization-copy.js';
const isId=x=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
const list=x=>Array.isArray(x)?x:[];
const read=(n,p)=>backend.globalReadRpc(n,p);
const write=(n,p)=>backend.globalWriteRpc(n,p);
import {clubFighterCopy as F} from '../i18n/club-fighter-copy.js';
export const canPrepareClubFighter=session=>!!(session?.id&&!session.support_mode&&isId(session.club_id)&&['direccion','secretaria'].includes(session.rol));
export async function openSportsOrganizationDrafts(orgId,kind){
 const actor=state.session;
 if(!actor?.id||actor.support_mode||!isId(orgId)||!['club','federacion'].includes(kind))return;
 if(kind==='club')return openClubFighterDrafts(orgId);
 const {wrap}=openDetail({title:c(0),subtitle:c(1),body:'<form data-org-find><label>'+esc(c(2))+' <input type="search" name="q" maxlength="80"></label><button class="btn btn-ghost">'+esc(c(2))+'</button></form><p data-org-status role="status"></p><div data-org-roster class="kx-fed-table"></div>'});
 const mode={p_org:orgId,p_kind:kind};const form=wrap.querySelector('[data-org-find]'),msg=wrap.querySelector('[data-org-status]'),roster=wrap.querySelector('[data-org-roster]');let turn=0;
 const live=()=>wrap.isConnected&&state.session===actor;
 async function load(query=''){
  if(!live())return;
  const n=++turn;
  try{
   const rows=list(await read('kx_sport_card_roster_r287',{...mode,p_query:query.slice(0,80)})).filter(row=>isId(row?.id)&&row.can_propose===true&&typeof row.display_name==='string'&&row.display_name.trim());
   if(!live()||n!==turn)return;
   roster.replaceChildren();
   if(!rows.length){msg.textContent=c(3);return;}
   msg.textContent='';
   for(const row of rows){
    const article=document.createElement('article'),label=document.createElement('strong'),b=document.createElement('button');
    label.textContent=row.display_name;b.type='button';b.className='btn btn-primary btn-sm';b.textContent=c(4);
    b.addEventListener('click',async()=>{if(b.disabled||!live())return;b.disabled=true;
     try{const id=await write('kx_sport_card_propose_r287',{...mode,p_competitor:row.id,p_name:row.display_name});if(!isId(id))throw Error();if(live()){msg.textContent=c(5);article.remove();}}
     catch{if(live()){msg.textContent=c(6);b.disabled=false;}}
    });article.append(label,b);roster.append(article);
   }
  }catch{if(n===turn&&live()){roster.replaceChildren();msg.textContent=c(6);}}
 }
 form.addEventListener('submit',e=>{e.preventDefault();void load(String(new FormData(form).get('q')||'').trim());});
 await load();
}
export async function openSportAthleteOrganizationInbox(){
 const {wrap}=openDetail({title:c(7),subtitle:c(1),body:'<p data-org-inbox-status role="status"></p><div class="kx-fed-table" data-org-inbox></div>'});
 const msg=wrap.querySelector('[data-org-inbox-status]'),host=wrap.querySelector('[data-org-inbox]');
 async function refresh(){
  try{
   const rows=list(await read('kx_sport_card_proposals_r287',{})).filter(x=>isId(x?.id));
   if(!wrap.isConnected)return;
   host.replaceChildren();
   if(!rows.length){msg.textContent=c(13);return;}
   for(const row of rows){
    const art=document.createElement('article'),badge=document.createElement('div'),fields=document.createElement('div'),name=document.createElement('strong'),small=document.createElement('small');
    name.textContent=String(row.org_name||'');small.textContent=c({requested:16,accepted:17,declined:18,withdrawn:19}[row.status]||16);
    badge.append(name,small);art.append(badge,fields);host.append(art);
    const add=(i,send)=>{const b=document.createElement('button');b.type='button';b.className='btn btn-ghost btn-sm';b.textContent=c(i);fields.append(b);b.onclick=async()=>{const bs=Array.from(fields.querySelectorAll('button'));bs.forEach(x=>x.disabled=true);try{await send();msg.textContent='';await refresh();}catch{msg.textContent=c(6);bs.forEach(x=>x.disabled=false);}};};
    const decide=p_action=>write('kx_sport_card_decide_r287',{p_proposal:row.id,p_action});
    if(row.status==='requested'){add(8,()=>decide('accepted'));add(9,()=>decide('declined'));}
    if(row.status==='accepted'){const current=row.show_on_card===true;add(current?12:11,()=>write('kx_sport_card_visibility_r287',{p_proposal:row.id,p_show:!current}));add(10,()=>decide('withdrawn'));}
   }
  }catch{if(wrap.isConnected){host.replaceChildren();msg.textContent=c(6);}}
 }
 await refresh();
}
export function insertSportAffiliations(host,metadata){
 if(!host||!metadata||typeof metadata!=='object')return;
 const clubs=list(metadata.collaborating_clubs).filter(x=>typeof x?.name==='string'&&x.name.trim());
 const origin=typeof metadata.creation_origin?.name==='string'?metadata.creation_origin.name.trim():'';
 if(!clubs.length&&!origin)return;
 const html=(i,body)=>'<div class="kx-card-license"><div><strong>'+esc(c(i))+'</strong><small>'+esc(body)+'</small></div></div>';
 host.innerHTML=(origin?html(15,origin):'')+(clubs.length?html(14,clubs.map(x=>x.name).join(' · ')):'');
}

export async function openClubFighterDrafts(clubId){
 const session=state.session, context=accountContextKey(session);
 if(!canPrepareClubFighter(session)||clubId!==session.club_id)return;
 const {wrap}=openDetail({title:F('title'),subtitle:F('subtitle'),body:'<p>'+esc(F('nameHint'))+'</p><form data-fighter-find><label>'+esc(F('search'))+' <input type="search" name="q" maxlength="80"></label><button class="btn btn-ghost">'+esc(F('search'))+'</button></form><p data-fighter-status role="status"></p><div data-fighter-roster class="kx-fed-table"></div>'});
 const live=()=>wrap.isConnected&&state.session===session&&accountContextKey(state.session)===context;
 const form=wrap.querySelector('[data-fighter-find]'),msg=wrap.querySelector('[data-fighter-status]'),host=wrap.querySelector('[data-fighter-roster]');
 let generation=0;
 const refresh=async()=>{
  const n=++generation;msg.textContent=F('loading');host.replaceChildren();
  try{
   const rows=list(await read('kx_club_fighter_roster_v1',{p_club:clubId,p_query:String(new FormData(form).get('q')||'').trim()}));
   if(!live()||n!==generation)return;
   msg.textContent=rows.length?'':F('empty');
   for(const row of rows.filter(r=>isId(r.id))){
    const article=document.createElement('article'),label=document.createElement('strong'),meta=document.createElement('small'),actions=document.createElement('div');
    label.textContent=String(row.display_name||'');meta.textContent=[F(row.status),F(row.eligibility)].filter(Boolean).join(' · ');
    const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.className='btn btn-primary btn-sm';b.textContent=label;b.onclick=async()=>{if(!live()||b.disabled)return;b.disabled=true;try{if(!await fn())throw Error();if(live())await refresh();}catch{if(live()){msg.textContent=c(6);b.disabled=false;}}};actions.append(b);};
    if(row.can_propose===true||(row.status==='requested'&&isId(row.draft_id))){
      const field=document.createElement('label'),input=document.createElement('input');field.textContent=F('name');input.type='text';input.maxLength=100;input.value=String(row.proposed_name||'');field.append(input);actions.append(field);
      button(row.status==='requested'?F('edit'):F('prepare'),()=>write('kx_club_fighter_prepare_v1',{p_club:clubId,p_socio:row.id,p_name:input.value.trim()||null}));
    }
    if(row.status==='requested'&&isId(row.draft_id))button(F('cancel'),()=>write('kx_club_fighter_cancel_v1',{p_club:clubId,p_draft:row.draft_id}));
    if(row.eligibility==='link_required'){const hint=document.createElement('small');hint.textContent=F('linkHint');actions.append(hint);}
    article.append(label,meta,actions);host.append(article);
   }
  }catch{if(live()&&n===generation)msg.textContent=F('error');}
 };
 form.addEventListener('submit',e=>{e.preventDefault();void refresh();});await refresh();
}
export async function openClubFighterInbox(){
 const session=state.session,context=accountContextKey(session);if(!session?.id||session.support_mode)return;
 const {wrap}=openDetail({title:F('mine'),subtitle:F('mineSubtitle'),body:'<p data-fighter-mine-status role="status"></p><div data-fighter-mine class="kx-fed-table"></div>'});
 const live=()=>wrap.isConnected&&state.session===session&&accountContextKey(state.session)===context;
 const msg=wrap.querySelector('[data-fighter-mine-status]'),host=wrap.querySelector('[data-fighter-mine]');
 const refresh=async()=>{try{
  const rows=list(await read('kx_club_fighter_mine_v1',{}));if(!live())return;host.replaceChildren();msg.textContent=rows.length?'':F('mineEmpty');
  for(const row of rows.filter(r=>isId(r.id)&&Number.isSafeInteger(r.revision)&&r.revision>=1)){
   const article=document.createElement('article'),name=document.createElement('strong');name.textContent=String(row.club_name||'');article.append(name);
   if(row.proposed_name){const proposed=document.createElement('p');proposed.textContent=F('name')+': '+String(row.proposed_name);article.append(proposed);}
   if(row.duplicate===true){const hint=document.createElement('p');hint.textContent=F('duplicate');article.append(hint);}
   if(row.ready!==true){const hint=document.createElement('p');hint.textContent=F('identityHint');article.append(hint);}
   for(const [label,accept] of [[F('accept'),true],[F('reject'),false]]){
    if(accept&&(row.ready!==true||row.duplicate===true))continue;const b=document.createElement('button');b.type='button';b.className='btn btn-ghost btn-sm';b.textContent=label;
    b.onclick=async()=>{if(!live()||b.disabled)return;Array.from(article.querySelectorAll('button')).forEach(x=>x.disabled=true);try{const result=await write('kx_club_fighter_decide_v1',{p_draft:row.id,p_accept:accept,p_revision:row.revision});if(result!==true)throw Error();if(live())await refresh();if(accept&&live()){try{const {repos}=await import('../core/repositories.js');const profiles=list(await repos.kombaxProfiles.mine()).filter(p=>isId(p.id)&&p.tipo==='competidor'&&p.estado==='activo');if(live()&&profiles.length===1){const {openSportEditor}=await import('./sport-directory.js');if(live())await openSportEditor(profiles[0],{openPublish:true});}}catch{/* Acceptance is saved; the holder can open own editor later. */}}}catch{if(live()){await refresh();if(live())msg.textContent=F('error');}}};article.append(b);
   }host.append(article);
  }
 }catch{if(live())msg.textContent=c(6);}};await refresh();
}
