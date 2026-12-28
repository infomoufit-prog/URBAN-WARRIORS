import {releaseReady} from '../core/release-readiness.js';
import {clubFighterDelegationCopy as D} from '../i18n/club-fighter-delegation-copy.js';
import {clubFighterCopy as F} from '../i18n/club-fighter-copy.js';
import {state} from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {sportOrgText as O} from '../i18n/sport-organization-copy.js';
import {repos} from '../core/repositories.js';
import {esc} from '../core/utils.js';
import {openDetail} from '../ui/components.js';

const isUUID=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export const sportCreationChoices=(session,profiles=[])=>({
  clubId:session?.id&&!session.support_mode&&['direccion','secretaria'].includes(session.rol)&&isUUID(session.club_id)?session.club_id:null,
  athletes:session?.id&&!session.support_mode&&Array.isArray(profiles)?profiles.filter(p=>isUUID(p?.id)&&p.tipo==='competidor'&&p.estado==='activo'):[]
});
import {sportCreationCopy as C} from '../i18n/sport-creation-copy.js';
export async function openSportCreation(){
 const session=state.session, context=accountContextKey(state.session);
 if(!session?.id||session.support_mode)return;
 const {wrap}=openDetail({title:C('title'),subtitle:C('subtitle'),body:`<section class="card"><h3>${esc(C('needs'))}</h3><ul>${['age','photo','links','history'].map(k=>'<li>'+esc(C(k))+'</li>').join('')}</ul><p>${esc(C('private'))}</p></section><section class="card"><h3>${esc(C('athlete'))}</h3><div data-kx-create-self><p role="status">${esc(C('loading'))}</p></div></section><section class="card"><h3>${esc(C('club'))}</h3><p>${esc(releaseReady('clubFighterDelegation20220')?D('managerFlow'):C('clubBody'))}</p><div data-kx-create-club></div></section>`});
 const inbox=document.createElement('button');inbox.type='button';inbox.className='btn btn-ghost';inbox.textContent=F('inbox');wrap.querySelector('[data-kx-create-self]').parentElement.append(inbox);
 inbox.onclick=async()=>{const {openClubFighterInbox}=await import('./sport-card-organizations.js');if(current())await openClubFighterInbox();};
 const self=wrap.querySelector('[data-kx-create-self]'),club=wrap.querySelector('[data-kx-create-club]');
 const current=()=>wrap.isConnected&&state.session===session&&accountContextKey(state.session)===context&&!state.session?.support_mode;
 const proposals=document.createElement('button');proposals.type='button';proposals.className='btn btn-ghost';proposals.dataset.kxOrganizationProposals='';proposals.textContent=O(7);proposals.hidden=true;self.parentElement.append(proposals);
 proposals.onclick=async()=>{const {openSportAthleteOrganizationInbox}=await import('./sport-card-organizations.js');if(current())await openSportAthleteOrganizationInbox();};
 const {clubId}=sportCreationChoices(session);
 if(clubId){
  club.innerHTML=`<button type="button" class="btn btn-ghost">${esc(releaseReady('clubFighterDelegation20220')?F('entry'):C('clubAction'))}</button>`;
  club.querySelector('button').onclick=async()=>{const {openSportsOrganizationDrafts}=await import('./sport-card-organizations.js');if(current())await openSportsOrganizationDrafts(clubId,'club');};
 }else club.textContent=C('clubDenied');
 try{
  const {athletes}=sportCreationChoices(session,await repos.kombaxProfiles.mine());
  if(!current())return;
  proposals.hidden=!athletes.length;
  self.innerHTML=athletes.length?athletes.map((p,i)=>'<button type="button" class="btn btn-primary" data-kx-create-athlete="'+i+'">'+esc(C('selfAction')+' · '+(p.nombre_publico||C('competitor')))+'</button>').join(' '):esc(C('noAthlete'));
  self.querySelectorAll('button').forEach(button=>button.onclick=async()=>{const {openSportEditor}=await import('./sport-directory.js');if(current())await openSportEditor(athletes[Number(button.dataset.kxCreateAthlete)]);});
 }catch{if(current())self.textContent=C('error');}
}
