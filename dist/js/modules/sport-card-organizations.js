import {enrollmentAgeCopy as ENROLLMENT_AGE} from '../i18n/enrollment-age-reference-copy-20253.js';
import {clubFighterPortraitCopy as CFP} from '../i18n/club-fighter-portrait-copy.js';
import {memberSportDocAgeCopy as DOCAGE} from '../i18n/member-sport-doc-age-copy.js';
import {memberSportAgeCopy as AGE} from '../i18n/member-sport-age-copy.js';
import {memberSportCopy as MS} from '../i18n/member-sport-record-copy.js';
import {sportRecordCopy as recordCopy} from '../i18n/sport-record-copy.js';
import {accountContextKey} from '../core/account-context.js';
import { state } from '../core/state.js';
import { backend } from '../core/backend.js';
import { esc } from '../core/utils.js';
import { openDetail,openForm,confirmDialog,toast,closeModal } from '../ui/components.js';
import { sportOrgText as c } from '../i18n/sport-organization-copy.js';
const isId=x=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
const list=x=>Array.isArray(x)?x:[];
const read=(n,p)=>backend.globalReadRpc(n,p);
const write=(n,p,current=null)=>backend.globalWriteRpc(n,p,current);
import {releaseReady} from '../core/release-readiness.js';
import {clubFighterDelegationCopy as D,CLUB_FIGHTER_DELEGATION_VERSION as VERSION} from '../i18n/club-fighter-delegation-copy.js';
import {clubFighterCopy as F} from '../i18n/club-fighter-copy.js';
// Map only known server error codes. Never expose raw PostgREST errors or private data.
const draftError=error=>{
 const message=String(error?.message||'');
 if(message.includes('INVALID_NAME'))return F('draftInvalidName');
 if(message.includes('DUPLICATE_ACCOUNT_DRAFT'))return F('draftDuplicate');
 if(message.includes('PROPOSAL_ALREADY_EXISTS'))return F('draftResolved');
 if(message.includes('DRAFT_LINK_CHANGED'))return F('draftLinkChanged');
 return F('error');
};
const publicationError=error=>{
 const message=String(error?.message||'');
 if(message.includes('DIRECTORY_ELIGIBILITY_REQUIRED'))return F('verifyIdentity');
 if(message.includes('NOT_AUTHORIZED'))return F('publicationIneligible');
 return D('review');
};
export const canPrepareClubFighter=session=>!!(session?.id&&!session.support_mode&&isId(session.club_id)&&['direccion','secretaria'].includes(session.rol));
export async function openSportsOrganizationDrafts(orgId,kind,{isCurrent=()=>true}={}){
 const actor=state.session,context=accountContextKey(actor);
 if(!actor?.id||actor.support_mode||!isId(orgId)||!['club','federacion'].includes(kind)||!isCurrent())return;
 if(kind==='club')return openClubFighterDrafts(orgId);
 const {wrap}=openDetail({title:c(0),subtitle:c(1),body:'<form data-org-find><label>'+esc(c(2))+' <input type="search" name="q" maxlength="80"></label><button class="btn btn-ghost">'+esc(c(2))+'</button></form><p data-org-status role="status"></p><div data-org-roster class="kx-fed-table"></div>'});
 const mode={p_org:orgId,p_kind:kind};const form=wrap.querySelector('[data-org-find]'),msg=wrap.querySelector('[data-org-status]'),roster=wrap.querySelector('[data-org-roster]');let turn=0;
 const live=()=>wrap.isConnected&&state.session===actor&&accountContextKey(state.session)===context&&!state.session?.support_mode&&isCurrent();
 if(kind==='federacion'&&releaseReady('federationDirectoryDelegation20234')&&releaseReady('federationDirectoryDelegationWithdrawals20234')){
  const {federationDirectoryCopy}=await import('../i18n/federation-directory-publication-copy.js');
  if(live()){const publish=document.createElement('button');publish.type='button';publish.className='btn btn-primary';publish.dataset.fedDirectoryOpen='';publish.textContent=federationDirectoryCopy('entry');form.before(publish);
  publish.onclick=async()=>{if(!live())return;const m=await import('./federation-directory-publication.js');if(live())await m.openFederationDirectoryPublication(orgId,{isCurrent});};}
 }

 async function load(query=''){
  if(!live())return;
  const n=++turn;roster.replaceChildren();msg.textContent='';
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
 const actor=state.session,context=accountContextKey(actor);if(!actor?.id||actor.support_mode)return;
 const {wrap}=openDetail({title:c(7),subtitle:c(1),body:'<p data-org-inbox-status role="status"></p><div class="kx-fed-table" data-org-inbox></div>'});
 const msg=wrap.querySelector('[data-org-inbox-status]'),host=wrap.querySelector('[data-org-inbox]');
 const live=()=>wrap.isConnected&&state.session===actor&&accountContextKey(state.session)===context&&!state.session?.support_mode;let generation=0;
 async function refresh(){
  if(!live())return;const n=++generation;host.replaceChildren();msg.textContent='';
  try{
   const rows=list(await read('kx_sport_card_proposals_r287',{})).filter(x=>isId(x?.id));
   if(!live()||n!==generation)return;
   host.replaceChildren();
   if(!rows.length){msg.textContent=c(13);return;}
   for(const row of rows){
    const art=document.createElement('article'),badge=document.createElement('div'),fields=document.createElement('div'),name=document.createElement('strong'),small=document.createElement('small');
    name.textContent=String(row.org_name||'');small.textContent=c({requested:16,accepted:17,declined:18,withdrawn:19}[row.status]||16);
    badge.append(name,small);art.append(badge,fields);host.append(art);
    const add=(i,send)=>{const b=document.createElement('button');b.type='button';b.className='btn btn-ghost btn-sm';b.textContent=c(i);fields.append(b);b.onclick=async()=>{if(!live()||n!==generation||b.disabled)return;const bs=Array.from(fields.querySelectorAll('button'));bs.forEach(x=>x.disabled=true);try{await send();if(live()&&n===generation)await refresh();}catch{if(live()&&n===generation){msg.textContent=c(6);bs.forEach(x=>x.disabled=false);}}};};
    const decide=p_action=>write('kx_sport_card_decide_r287',{p_proposal:row.id,p_action});
    if(row.status==='requested'){add(8,()=>decide('accepted'));add(9,()=>decide('declined'));}
    if(row.status==='accepted'){const current=row.show_on_card===true;add(current?12:11,()=>write('kx_sport_card_visibility_r287',{p_proposal:row.id,p_show:!current}));add(10,()=>decide('withdrawn'));}
   }
  }catch{if(live()&&n===generation){host.replaceChildren();msg.textContent=c(6);}}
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
 const {wrap}=openDetail({title:F('title'),subtitle:releaseReady('clubFighterDelegation20220')?D('managerFlow'):F('subtitle'),body:'<p>'+esc(F('nameHint'))+'</p><form data-fighter-find><label>'+esc(F('search'))+' <input type="search" name="q" maxlength="80"></label><button class="btn btn-ghost">'+esc(F('search'))+'</button></form><p data-fighter-status role="status"></p><div data-fighter-roster class="kx-fed-table"></div>'});
 const live=()=>wrap.isConnected&&state.session===session&&accountContextKey(state.session)===context&&canPrepareClubFighter(state.session);
 const form=wrap.querySelector('[data-fighter-find]'),msg=wrap.querySelector('[data-fighter-status]'),host=wrap.querySelector('[data-fighter-roster]');
 let generation=0;
 const refresh=async()=>{
  const n=++generation;msg.textContent=F('loading');host.replaceChildren();
  try{
   const response=await read('kx_club_fighter_roster_v1',{p_club:clubId,p_query:String(new FormData(form).get('q')||'').trim()});
   if(!Array.isArray(response))throw Error();
   const rows=response.filter(r=>isId(r?.id));
   if(!live()||n!==generation)return null;
   msg.textContent=rows.length?'':F('empty');
   for(const row of rows){
    const article=document.createElement('article'),label=document.createElement('strong'),meta=document.createElement('small'),actions=document.createElement('div');
    label.textContent=String(row.display_name||'');meta.textContent=[F(row.status),releaseReady('memberSportRecord20237')&&releaseReady('memberSportPublication20237')&&row.eligibility==='competitor_required'?MS('entry'):F(row.eligibility)].filter(Boolean).join(' · ');
    const hint=key=>{const el=document.createElement('small');el.textContent=F(key);actions.append(el);};
    const button=(label,fn,verify=null)=>{const b=document.createElement('button');b.type='button';b.className='btn '+(releaseReady('clubFighterDelegation20220')?'btn-ghost':'btn-primary')+' btn-sm';b.textContent=label;b.onclick=async()=>{if(!live()||b.disabled)return;b.disabled=true;const turn=n;try{
      const result=await fn();
      if(!result)throw Error();
      if(!live())return;
      // Do not claim a save until the server returns the canonical row with the same draft ID.
      if(turn!==generation){msg.textContent=F('draftUnconfirmed');return;}
      const updated=await refresh();if(!live())return;
      if(verify)msg.textContent=verify(result,updated)?F('draftSaved'):F('draftUnconfirmed');
    }catch(error){if(live()&&turn===generation){msg.textContent=draftError(error);b.disabled=false;}}};actions.append(b);};
    if(releaseReady('memberSportRecord20237')){
      const internal=document.createElement('button');internal.type='button';internal.className='btn btn-primary btn-sm';internal.dataset.memberSportRecord='';internal.textContent=MS('entry');internal.onclick=()=>{if(live())void import('./member-sport-record.js').then(m=>live()&&m.openMemberSportRecord(clubId,row.id));};actions.append(internal);
      if(row.eligibility==='minor')meta.textContent=MS('minorPrivate');
    }
    const hasDraft=row.status==='requested'&&isId(row.draft_id);
    const editable=row.eligibility!=='minor'&&(row.can_propose===true||hasDraft&&row.can_edit!==false);
    if(editable){
      const field=document.createElement('label'),input=document.createElement('input');field.textContent=F('name');input.type='text';input.maxLength=100;input.value=String(row.proposed_name||'');field.append(input);actions.append(field);
      let expectedName=null;
      button(hasDraft?F('edit'):F('prepare'),async()=>{expectedName=input.value.trim()||null;const result=await write('kx_club_fighter_prepare_v1',{p_club:clubId,p_socio:row.id,p_name:expectedName},live);if(!isId(result))throw Error();return result;},(result,updated)=>Array.isArray(updated)&&updated.some(value=>value.id===row.id&&value.draft_id===result&&value.status==='requested'&&(value.proposed_name||null)===expectedName));
    }
    if(hasDraft)button(F('cancel'),async()=>await write('kx_club_fighter_cancel_v1',{p_club:clubId,p_draft:row.draft_id},live)===true);
    if(hasDraft&&row.can_edit===false&&row.eligibility!=='minor')hint('draftLinkChanged');
    if(releaseReady('clubFighterDelegation20220')&&['eligible','competitor_required','age_required'].includes(row.eligibility)&&!(releaseReady('memberSportRecord20237')&&releaseReady('memberSportPublication20237')&&row.eligibility==='competitor_required')){
      const readyToPublish=row.eligibility==='eligible'&&row.publication_ready!==false;
      const b=document.createElement('button');b.type='button';b.className='btn '+(readyToPublish?'btn-primary':'btn-ghost')+' btn-sm';b.dataset.fighterPublication='';b.textContent=D(readyToPublish?'publishInDiscover':'reviewPublication');b.onclick=()=>{if(live())void openClubFighterPublication(clubId,row.id,row.eligibility);};actions.append(b);
      if(releaseReady('clubFighterPortrait20241')&&releaseReady('directoryWebPortrait')&&readyToPublish){const photo=document.createElement('button');photo.type='button';photo.className='btn btn-ghost btn-sm';photo.dataset.fighterPortrait='';photo.textContent=CFP('entry');photo.onclick=()=>{if(live())void import('./club-fighter-portrait.js').then(m=>live()&&m.openClubFighterPortrait(clubId,row.id));};actions.append(photo);}
      if(releaseReady('sportRecordScope20236')&&readyToPublish){const record=document.createElement('button');record.type='button';record.className='btn btn-ghost btn-sm';record.dataset.fighterRecord='';record.textContent=recordCopy('title');record.onclick=()=>{if(live())void import('./sport-record-editor.js').then(m=>live()&&m.openClubSportRecord(clubId,row.id));};actions.append(record);}
    }
    if(row.eligibility==='link_required'){
      hint('privateUnlinked');hint('linkHint');
      const b=document.createElement('button');b.type='button';b.className='btn btn-ghost btn-sm';b.textContent=F('linkGo');b.onclick=()=>{if(!live())return;closeModal();location.hash='#members';};actions.append(b);
    }
    if(row.eligibility==='minor')hint('minorHint');
    article.append(label,meta,actions);host.append(article);
   }
   return rows;
  }catch{if(live()&&n===generation)msg.textContent=F('error');return null;}
 };
 form.addEventListener('submit',e=>{e.preventDefault();void refresh();});await refresh();
}
export async function openClubFighterInbox(){
 const session=state.session,context=accountContextKey(session);if(!session?.id||session.support_mode)return;
 const {wrap}=openDetail({title:F('mine'),subtitle:F('mineSubtitle'),body:'<p data-fighter-mine-status role="status"></p><div data-fighter-mine class="kx-fed-table"></div>'});
 const live=()=>wrap.isConnected&&state.session===session&&accountContextKey(state.session)===context;
 const msg=wrap.querySelector('[data-fighter-mine-status]'),host=wrap.querySelector('[data-fighter-mine]');
 if(releaseReady('clubFighterDelegationWithdrawals20220')){const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=D('title');b.onclick=()=>{if(live())void openClubFighterDelegation();};host.before(b);}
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

export async function openClubFighterPublication(clubId,socioId,eligibility=null,memberOnly=null){
 const session=state.session,context=accountContextKey(session),live=()=>state.session===session&&accountContextKey(state.session)===context&&releaseReady('clubFighterDelegation20220')&&(!memberOnly||(releaseReady('memberSportRecord20237')&&releaseReady('memberSportPublication20237')&&memberOnly.live()));
 if(!live()||!canPrepareClubFighter(session)||clubId!==session.club_id||!isId(socioId))return;
 try{
  const grant=await read('kx_club_fighter_manager_grant_v1',{p_club:clubId,p_socio:socioId});if(!live())return;
  if(memberOnly){
   const transition=await read('kx_member_sport_transition_read_20237',{p_club:clubId,p_socio:socioId});if(!live())return;
   if(transition?.member!==socioId||transition.linked!==true||transition.canonical_exists!==false||transition.enabled!==true||!Number.isSafeInteger(transition.source_revision)||transition.source_revision<1)throw Error(D('review'));
   if(grant?.active===true){memberOnly.refresh();return;}
  }
  if(grant?.active===true){
   if(grant.ready!==true){openDetail({title:D('title'),subtitle:F('verifyIdentity'),body:'<p>'+esc(D('statusGranted'))+'</p>'});return;}
   if(!isId(grant.id)||!Number.isSafeInteger(grant.revision))throw Error(D('review'));
   openForm({closeOnlyOwned:true,formatError:publicationError,title:grant.published?D('edit'):D('publish'),subtitle:D('notice'),fields:[
    {name:'name',label:D('name'),required:true,maxLength:90,value:String(grant.name||'')},
    {name:'disciplines',label:D('disciplines'),required:true,maxLength:970,value:list(grant.disciplines).join(', ')},
    {name:'level',label:D('level'),type:'select',required:true,value:grant.level||'amateur',options:[{value:'amateur',label:D('amateur')},{value:'professional',label:D('professional')}]},
    {name:'weight',label:D('weight'),type:'number',min:0.01,max:400,step:'0.01',value:grant.weight??''}
   ],submitText:D('publishInDiscover'),onSubmit:async v=>{if(!live())throw Error(D('review'));const out=await write('kx_club_fighter_publish_v1',{p_club:clubId,p_socio:socioId,p_grant:grant.id,p_revision:grant.revision,p_name:String(v.name||'').trim(),p_disciplines:String(v.disciplines||'').split(',').map(x=>x.trim()).filter(Boolean),p_level:v.level,p_weight:v.weight==null||v.weight===''?null:Number(v.weight)},live);if(out?.published!==true)throw Error(D('review'));if(releaseReady('sportRecordScope20236')){if(!isId(out.id))throw Error(D('review'));const saved=await read('kx_club_fighter_manager_grant_v1',{p_club:clubId,p_socio:socioId});if(!live()||saved?.id!==grant.id||saved.published!==true||saved.name!==String(v.name||'').trim())throw Error(D('review'));}if(live())toast(D('published'),'ok');}});return;
  }
  if(grant?.eligible!==true){openDetail({title:D('title'),subtitle:D('private'),body:'<p>'+esc(eligibility==='age_required'?F('age_required'):F('publicationIneligible'))+'</p>'});return;}
  // Explicit false is provided by the verified backend preflight; old compatible
  // responses may omit ready when no grant exists. No extra authorization if ready.
  if(!memberOnly&&grant.ready===false){openDetail({title:D('title'),subtitle:D('private'),body:'<p>'+esc(F('verifyIdentity'))+'</p>'});return;}
  const docs=list(await read('kx_club_fighter_documents_v1',{p_club:clubId,p_socio:socioId})).filter(x=>isId(x.id));if(!live())return;
  const external=()=>{
   if(!live())return;
   const f=openForm({closeOnlyOwned:true,formatError:publicationError,title:D('external'),subtitle:D('externalExplain')+' '+D('notice'),fields:[
    {name:'reference',label:D('reference').replace(/\s*\(UUID\)/gi,''),required:true,maxLength:36,value:globalThis.crypto?.randomUUID?.()||''},
    {name:'signed',label:D('signed'),type:'date',required:true,value:''},
    {name:'until',label:D('until'),type:'date',value:''},
    {name:'confirm',type:'checkbox',required:true,value:false,label:D('attestConfirm'),full:true}
   ],submitText:D('grant'),onSubmit:async v=>{if(!live()||v.confirm!==true||!isId(String(v.reference||'').trim())||!/^\d{4}-\d{2}-\d{2}$/.test(String(v.signed||''))||(v.until&&!/^\d{4}-\d{2}-\d{2}$/.test(String(v.until))))throw Error(D('review'));const out=await write('kx_club_fighter_external_attest_v1',{p_club:clubId,p_socio:socioId,p_reference:String(v.reference).trim(),p_signed:v.signed,p_until:v.until||null,p_version:VERSION,p_confirm:true},live);if(!isId(out))throw Error(D('review'));if(live()){toast(D('grantSaved'),'ok');setTimeout(()=>{if(live()){if(memberOnly)memberOnly.refresh();else void openClubFighterPublication(clubId,socioId,eligibility);}},0);}}});
   const input=f.form.elements.reference,button=document.createElement('button');input.readOnly=true;button.type='button';button.className='btn btn-ghost btn-sm';button.textContent=D('generate');button.onclick=()=>{if(live()&&f.wrap.isConnected&&globalThis.crypto?.randomUUID)input.value=crypto.randomUUID();};input.after(button);
  };
  if(!docs.length){external();return;}
  const existing=openForm({closeOnlyOwned:true,formatError:publicationError,title:D('attest'),subtitle:D('attestExplain')+' '+D('notice'),fields:[
   {name:'document',label:D('document'),type:'select',required:true,value:'',options:[{value:'',label:'—'},...docs.map(d=>({value:d.id,label:String(d.kind)+' · '+String(d.date)}))]},
   {name:'confirm',type:'checkbox',required:true,value:false,label:D('attestConfirm'),full:true}
  ],submitText:D('grant'),onSubmit:async v=>{if(!live()||v.confirm!==true||!docs.some(d=>d.id===v.document))throw Error(D('review'));const out=await write('kx_club_fighter_attest_v1',{p_club:clubId,p_socio:socioId,p_document:v.document,p_version:VERSION,p_confirm:true},live);if(!isId(out))throw Error(D('review'));if(live()){toast(D('grantSaved'),'ok');setTimeout(()=>{if(live()){if(memberOnly)memberOnly.refresh();else void openClubFighterPublication(clubId,socioId,eligibility);}},0);}}});
  const alternative=document.createElement('button');alternative.type='button';alternative.className='btn btn-ghost';alternative.textContent=D('external');alternative.onclick=()=>{if(live()&&existing.wrap.isConnected)external();};existing.form.querySelector('.modal-actions')?.prepend(alternative);
 }catch(error){if(live())toast(publicationError(error),'error');}
}
export async function openClubFighterDelegation({isCurrent=()=>true}={}){
 const session=state.session,context=accountContextKey(session),current=()=>isCurrent()&&state.session===session&&accountContextKey(state.session)===context&&releaseReady('clubFighterDelegationWithdrawals20220');
 if(!session?.id||session.support_mode||!current())return;
 try{
  const data=await read('kx_club_fighter_grants_mine_v1',{});if(!current()||data?.version!==VERSION)throw Error(D('review'));
  const {wrap}=openDetail({title:D('title'),subtitle:D('notice'),body:'<div data-delegation-list class="kx-fed-table"></div>'});
  const host=wrap.querySelector('[data-delegation-list]'),grants=list(data.grants),active=grants.find(g=>g.active===true);
  const add= (title,action,callback)=>{const a=document.createElement('article'),label=document.createElement('strong'),b=document.createElement('button');label.textContent=title;b.textContent=action;b.type='button';b.className='btn btn-ghost btn-sm';b.onclick=()=>{if(current()&&wrap.isConnected)callback();};a.append(label,b);host.append(a);};
  if(active&&isId(active.id))add(String(active.club_name)+' · '+D('statusGranted')+(active.valid_until?' · '+D('until')+': '+String(active.valid_until):''),D('withdraw'),()=>confirmDialog(D('withdraw'),D('withdrawConfirm'),async()=>{if(!current())throw Error(D('review'));if(await write('kx_club_fighter_revoke_v1',{p_grant:active.id})!==true)throw Error(D('review'));if(current())toast(D('statusInactive'),'ok');},{confirmText:D('withdraw'),danger:true}));
  if(active&&isId(active.id)&&releaseReady('memberSportAgeEvidence20237'))add(String(active.club_name),AGE('title'),()=>{void import('../ui/member-sport-age-review.js').then(m=>current()&&wrap.isConnected&&m.openMemberSportAgeChoice(active.id)).catch(()=>{});});
  if(active&&isId(active.id)&&releaseReady('memberSportDocumentAge20237'))add(String(active.club_name),DOCAGE('title'),()=>{void import('../ui/member-sport-doc-age-review.js').then(m=>current()&&wrap.isConnected&&m.openMemberSportDocAgeHolder(active.id)).catch(()=>{});});
  if(releaseReady('enrollmentAgeReferenceReview20253'))for(const g of grants.filter(g=>isId(g.id)))add(String(g.club_name),ENROLLMENT_AGE('title'),()=>{void import('../ui/enrollment-age-reference-20253.js').then(m=>current()&&wrap.isConnected&&m.openEnrollmentAgeHolder(g.id,{isCurrent:current})).catch(()=>{});});
  // A stale grant can remain revoked/invalid; withdrawal independent of member linkage.
  for(const g of grants.filter(g=>g.active!==true&&g.revoked!==true&&isId(g.id)))add(String(g.club_name)+' · '+D('statusInactive'),D('withdraw'),()=>confirmDialog(D('withdraw'),D('withdrawConfirm'),async()=>{if(!current())throw Error(D('review'));await write('kx_club_fighter_revoke_v1',{p_grant:g.id});}));
  if(!active&&releaseReady('clubFighterDelegation20220'))for(const club of list(data.clubs).filter(c=>isId(c.club_id)&&isId(c.socio_id))){
   add(String(club.club_name),D('grant'),()=>openForm({closeOnlyOwned:true,title:D('grant')+' · '+String(club.club_name),subtitle:D('notice'),fields:[{name:'confirm',label:D('allow'),type:'checkbox',required:true,full:true,value:false}],submitText:D('grant'),onSubmit:async v=>{if(!current()||v.confirm!==true)throw Error(D('review'));const out=await write('kx_club_fighter_grant_v1',{p_club:club.club_id,p_socio:club.socio_id,p_version:VERSION,p_confirm:true});if(!isId(out))throw Error(D('review'));if(current())toast(D('statusGranted'),'ok');}}));
  }
  if(!host.children.length){const p=document.createElement('p');p.textContent=D('private');host.append(p);}
 }catch{if(current())toast(D('review'),'error');}
}
