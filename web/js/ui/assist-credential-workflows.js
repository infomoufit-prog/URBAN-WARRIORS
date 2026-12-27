import {assistCredentialScope,sameCredentialScope,credentialWorkflows,credentialWorkflowAvailable,exactCredentialMembers,prepareInternalLicense,internalLicenseDuplicate,internalLicenseRequestId,verifyInternalLicense} from '../core/assist-credential-workflows.js';
import {credentialCopy} from '../i18n/assist-credential-copy.js';

const fail=key=>{throw Error(key||'scope')};
async function transportDefault(scope,check){
 const {client}=await import('../core/backend.js');check();if(client.session?.user?.id!==scope.actor)fail();await client.fresh();check();if(client.session?.user?.id!==scope.actor||!client.session.access_token)fail();
 const url=client.url,headers={apikey:client.key,Authorization:'Bearer '+client.session.access_token,'Content-Type':'application/json'};
 const send=async(path,body)=>{check();if(client.session?.user?.id!==scope.actor)fail();const res=await fetch(url+'/rest/v1/'+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});check();if(!res.ok)fail('unavailable');const data=await res.json();check();return data};
 return {role:()=>send('rpc/tiene_rol_club',{p_club_id:scope.club,p_roles:['direccion','secretaria']}),members:()=>send('socios?'+new URLSearchParams({select:'id,club_id,perfil_id,nombre,apellidos,estado',club_id:'eq.'+scope.club,estado:'in.(activo,prealta)',limit:'201',order:'apellidos,nombre'})),licenses:async()=>{const r=await send('rpc/app_kombax_club_federation_context_v200',{p_club_id:scope.club});if(!Array.isArray(r?.licenses))fail('unavailable');return r.licenses;},save:(p,id)=>send('rpc/app_kombax_federation_mutate_v200',{p_operation:'federation.license.save',p_payload:p,p_request_id:id})};
}
// Explicit opening only. A canonical component owns all its subsequent
// eligibility, consent, storage, QR, and permission checks. No transport
// mutation is made by this launcher, and no success is claimed here.
async function nativeDefault(w,s,check,live,repos,backend,getContext){
 const {state}=await import('../core/state.js');check();
 switch(w.kind){
 case 'self-sport-id':{
  const {openSportId}=await import('./sport-id.js'),{sportIdContextOptions,sportIdClubRoleHint}=await import('../core/sport-id-model.js');check();
  await openSportId(s.type==='club'?{studentContext:s.role==='alumno',roleHint:['alumno','familia'].includes(s.role)?'member':sportIdClubRoleHint(s.role)}:sportIdContextOptions({id:s.profile,tipo:s.type}));return;
 }
 case 'club-card-manager':{
  const {clubCardManagerEntryAvailable}=await import('./club-card-entry.js'),{openClubCards}=await import('./club-card.js');check();
  if(!clubCardManagerEntryAvailable(getContext().session)||!openClubCards('manager'))fail('permission');return;
 }
 case 'club-card-holder':case 'holder-fed-card':{
  let memberId=null;
  if(s.type==='club'){
   const selected=state.selectedSocioId;if(!selected)fail('selectMember');const rows=await repos.portal.visibleMembers();check();
   if(!rows.some(r=>r.id===selected&&r.club_id===s.club)||state.selectedSocioId!==selected)fail('selectMember');memberId=selected;
  }
  if(w.kind==='club-card-holder'){const {openClubCards}=await import('./club-card.js');check();if(state.selectedSocioId!==memberId||!openClubCards('portal',memberId))fail('permission');return;}
  const {openFederationCardsForHolder}=await import('./federation-card.js');check();if(!openFederationCardsForHolder({memberId,clubId:memberId?s.club:null,profileId:memberId?null:s.profile||null,isCurrent:live}))fail('permission');return;
 }
 case 'club-sport-directory':case 'federation-sport-directory':{
  const {canPrepareClubFighter,openSportsOrganizationDrafts}=await import('../modules/sport-card-organizations.js');check();
  if(s.type==='club'&&!canPrepareClubFighter(getContext().session))fail('permission');
  if(s.type==='federacion'){for(const k of ['federation.federates.read','federation.licenses.approve']){if(await backend.globalReadRpc('app_kombax_federation_team_has_capability_v200',{p_federation_profile_id:s.profile,p_capability:k})!==true)fail('permission');check();}}
  await openSportsOrganizationDrafts(s.club||s.profile,s.type,{isCurrent:live});return;
 }
 default:fail('unavailable');
 }
}
export async function mountAssistCredentialWorkflow(host,{workflowId,getContext,isCurrent,repos,backend,onSaved,onHandoff,locale='es',transportFactory=transportDefault,nativeOpen=nativeDefault}={}){
 const L=k=>credentialCopy(k,locale),s=assistCredentialScope(getContext?.()),w=credentialWorkflows.find(x=>x.id===workflowId);
 let disposed=false,busy=false,attempted=false,draft=null,members=[],transport;
 const same=()=>sameCredentialScope(s,assistCredentialScope(getContext?.()));
 const current=()=>!disposed&&host?.isConnected&&isCurrent?.()===true&&same();
 const check=()=>{if(!current())fail('scope');};
 const node=(tag,value,attrs={})=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n};
 const btn=(key,fn)=>{const b=node('button',L(key),{type:'button',class:'btn btn-primary'});b.onclick=fn;return b};
 const say=(key)=>{host.replaceChildren(node('p',L(key),{role:'status'}));};
 const events=['kombax-account-context-changed','kx-workspace-identity-changed','kx:account-context-changed','kx:workspace-identity-changed','kombax-identity-changed','uw-kombax-private-context-changed','hashchange','popstate','uw-account-context-changed','kx:session-context-changed'];
 const changed=()=>{if(!current())dispose()};
 const observer=new MutationObserver(changed);
 const dispose=()=>{if(disposed)return;disposed=true;draft=null;members=[];observer.disconnect();events.forEach(e=>window.removeEventListener(e,changed));host.replaceChildren();};
 observer.observe(document.body,{childList:true,subtree:true});events.forEach(e=>window.addEventListener(e,changed));
 if(!current()||!w||!credentialWorkflowAvailable(w.id,s)){say('permission');return dispose;}
 // Federation manager's native list owns filtering/selection and card permissions.
 const route=w.kind==='federation-card'?'licenses':w.route;
 const handoff=(key='handoff')=>{say(key);if(!route||typeof onHandoff!=='function')return;host.append(btn('openNative',()=>{if(current())onHandoff(route,w.entry||null)}));};
 if(w.mode==='handoff'||w.kind==='federation-card'){handoff();return dispose;}
 if(w.mode==='native'){
  host.replaceChildren(node('h3',L(w.label)),node('p',L('nativeNotice')));
  host.append(btn('openNative',async()=>{if(!current()||busy)return;busy=true;try{await nativeOpen(w,s,check,()=>same()&&isCurrent?.()===true,repos,backend,getContext);if(current())say('openedNotSaved');}catch(e){if(current())handoff(e.message==='selectMember'?'selectMember':'unavailable');}finally{busy=false}}));return dispose;
 }
 say('loading');
 try{transport=await transportFactory(s,check);check();if(await transport.role()!==true)fail('permission');check();members=exactCredentialMembers(await transport.members(),s);check();}catch(e){if(current())handoff(e.message==='permission'?'permission':'unavailable');return dispose;}
 function form(){
  if(!current()||attempted)return;draft=null;
  const f=node('form',null,{class:'kx-assist-member-form'}),fields=node('div',null,{class:'form-grid'}),notice=node('p','',{role:'alert'}),inputs={};
  f.append(node('h3',L(w.label)+' · '+s.name),node('p',L('privateNotice')),fields,notice);
  function input(k,tag,type,required,max){const label=node('label',L(k),{class:'field'}),x=node(tag,null,{name:k});if(type)x.type=type;if(required)x.required=true;if(max)x.maxLength=max;label.append(x);fields.append(label);inputs[k]=x;return x;}
  const sel=input('holder','select',null,true);for(const [id,name] of [['',L('selectMember')],...members.map(r=>[r.id,r.name])]){const opt=node('option',name);opt.value=id;sel.append(opt);}
  for(const [k,max,req] of [['discipline',120,true],['category',120,false],['season',40,true],['license_number',120,false]])input(k,'input','text',req,max);
  input('valid_from','input','date',false);input('expires_at','input','date',false);
  const a=node('label',null,{class:'field full'}),cb=node('input',null,{type:'checkbox',required:'',name:'authorized'});a.append(cb,document.createTextNode(L('authority')));fields.append(a);
  f.append(btn('review',async()=>{if(!current()||busy||!f.reportValidity())return;busy=true;try{const m=members.find(x=>x.id===sel.value);draft=prepareInternalLicense({scope:s,member:m,values:Object.fromEntries(Object.entries(inputs).filter(([k])=>k!=='holder').map(([k,x])=>[k,x.value])),authorized:cb.checked});check();preview();}catch{notice.textContent=L('invalid');}finally{busy=false;}}));f.onsubmit=e=>e.preventDefault();host.replaceChildren(f);
 }
 function preview(){
  const p=draft.payload,display=[draft.payload.holder_name,p.discipline,p.category,p.season,p.license_number,p.valid_from,p.expires_at].filter(Boolean).join(' · ');
  host.replaceChildren(node('h3',L('review')),node('p',display),node('p',L('privateNotice')));
  host.append(btn('edit',form),btn('confirm',async()=>{
   if(!current()||busy||attempted||!draft)return;busy=true;let wrote=false;
   try{const d=draft;check();if(await transport.role()!==true)fail('permission');check();
    const rows=exactCredentialMembers(await transport.members(),s);check();if(!rows.some(r=>r.id===d.payload.holder_club_member_id&&r.name===d.payload.holder_name&&r.profile_id===d.payload.holder_profile_id))fail('scope');
    if(internalLicenseDuplicate(await transport.licenses(),d))fail('duplicate');check();
    const requestId=await internalLicenseRequestId(d);check();attempted=wrote=true;const res=await transport.save(d.payload,requestId);check();
    const verified=verifyInternalLicense(d,res,await transport.licenses(),requestId);check();draft=null;say('verified');onSaved?.(verified);
   }catch(e){if(current()){if(wrote){draft=null;handoff('unknown');}else if(e.message==='duplicate'){draft=null;handoff('duplicate');}else handoff('unavailable');}}finally{busy=false;}
  }));
 }
 form();return dispose;
}
