import { state } from '../core/state.js';
import { backend } from '../core/backend.js';
import { esc } from '../core/utils.js';
import { openDetail } from '../ui/components.js';
import { sportOrgText as c } from '../i18n/sport-organization-copy.js';
const isId=x=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
const list=x=>Array.isArray(x)?x:[];
const read=(n,p)=>backend.globalReadRpc(n,p);
const write=(n,p)=>backend.globalWriteRpc(n,p);
export async function openSportsOrganizationDrafts(orgId,kind){
 const actor=state.session;
 if(!actor?.id||actor.support_mode||!isId(orgId)||!['club','federacion'].includes(kind))return;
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
