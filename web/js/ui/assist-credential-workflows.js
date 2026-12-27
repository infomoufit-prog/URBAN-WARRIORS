import {assistCredentialScope,sameCredentialScope,credentialWorkflows,credentialWorkflowAvailable,exactCredentialMembers,prepareInternalLicense,internalLicenseDuplicate,internalLicenseRequestId,verifyInternalLicense} from '../core/assist-credential-workflows.js';
import {credentialCopy} from '../i18n/assist-credential-copy.js';

const fail=key=>{throw Error(key||'scope')};
async function transportDefault(scope,check){
 const {client}=await import('../core/backend.js');check();if(client.session?.user?.id!==scope.actor)fail();await client.fresh();check();if(client.session?.user?.id!==scope.actor||!client.session.access_token)fail();
 const url=client.url,headers={apikey:client.key,Authorization:'Bearer '+client.session.access_token,'Content-Type':'application/json'};
 const send=async(path,body)=>{check();if(client.session?.user?.id!==scope.actor)fail();const res=await fetch(url+'/rest/v1/'+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});check();if(!res.ok)fail('unavailable');const data=await res.json();check();return data};
 return {role:()=>send('rpc/tiene_rol_club',{p_club_id:scope.club,p_roles:['direccion','secretaria']}),members:()=>send('socios?'+new URLSearchParams({select:'id,club_id,perfil_id,nombre,apellidos,estado',club_id:'eq.'+scope.club,estado:'in.(activo,prealta)',limit:'201',order:'apellidos,nombre'})),licenses:async()=>{const r=await send('rpc/app_kombax_club_federation_context_v200',{p_club_id:scope.club});if(!Array.isArray(r?.licenses))fail('unavailable');return r.licenses;},save:(p,id)=>send('rpc/app_kombax_federation_mutate_v200',{p_operation:'federation.license.save',p_payload:p,p_request_id:id})};
}
export async function mountAssistCredentialWorkflow(host,{workflowId,getContext,isCurrent,onSaved,locale='es',transportFactory=transportDefault}={}){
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
 const handoff=(key='handoff')=>{say(key);host.append(node('p',credentialNavigationHint(w,s,locale)));};
 if(w.mode!=='draft'){handoff();return dispose;}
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

// Conversation adapter: no navigation, no modal, no PII sent to model. The
// collector asks one question at a time; it never receives a roster/UUID list.
export async function credentialDialogueAdapter(workflowId,{getContext,isCurrent,locale='es',transportFactory=transportDefault}={}){
 const L=k=>credentialCopy(k,locale),s=assistCredentialScope(getContext?.()),w=credentialWorkflows.find(x=>x.id===workflowId);
 const live=()=>isCurrent?.()===true&&sameCredentialScope(s,assistCredentialScope(getContext?.()));
 const check=()=>{if(!live())fail('scope')};
 if(!live()||!w||!credentialWorkflowAvailable(workflowId,s))return null;
 const label=L(w.label);
 if(w.kind!=='internal-license')return {id:workflowId,label,fields:[],direct:false,help:credentialNavigationHint(w,s,locale),live,cancel(){}};
 const transport=await transportFactory(s,check);check();if(await transport.role()!==true)fail('permission');check();
 const readMembers=async()=>{const rows=exactCredentialMembers(await transport.members(),s);check();return rows;};
 const members=await readMembers();
 // Only the user's exact name is accepted. Same-name ambiguity is denied;
 // we do not enumerate another member's data or infer an ID from free text.
 const canonical=x=>String(x||'').trim().normalize('NFC').toLocaleLowerCase();
 const exact=name=>members.filter(r=>canonical(r.name)===canonical(name));
 const fields=[
  {key:'holder',type:'text',required:true,max:180,label:L('holder'),aliases:['alumno','socio','member']},
  {key:'discipline',type:'text',required:true,max:120,label:L('discipline')},
  {key:'category',type:'text',required:false,max:120,label:L('category')},
  {key:'season',type:'text',required:true,max:40,label:L('season')},
  {key:'license_number',type:'text',required:false,max:120,label:L('license_number')},
  {key:'valid_from',type:'date',required:false,label:L('valid_from')},
  {key:'expires_at',type:'date',required:false,label:L('expires_at')}
 ];
 // The explicit confirmation button includes the authority attestation in
 // the preview. No consent flag from text/provider input is accepted.
 let prepared=null,used=false,generation=0;
 const canExecute=p=>live()&&!used&&p===prepared;
 return {id:workflowId,label,fields,direct:true,live,
  async prepare(values){
   check();if(used||!values||Object.keys(values).some(k=>!fields.some(f=>f.key===k)))fail('invalid');
   const found=exact(values.holder);if(found.length!==1)fail('selectMember');const {holder,...rest}=values;
   const d=prepareInternalLicense({scope:s,member:found[0],values:rest,authorized:true});
   const seq=++generation,p=Object.freeze({actionId:workflowId,preview:Object.freeze({holder:d.payload.holder_name,discipline:d.payload.discipline,category:d.payload.category,season:d.payload.season,license_number:d.payload.license_number,valid_from:d.payload.valid_from,expires_at:d.payload.expires_at}),draft:d,seq});prepared=p;return p;
  },
  canExecute,
  renderPreview(host,p){if(!canExecute(p))return;for(const [k,v] of Object.entries(p.preview)){if(!v)continue;const line=document.createElement('p');line.textContent=L(k)+': '+v;host.append(line);}for(const key of ['privateNotice','authority']){const line=document.createElement('p');line.textContent=L(key);host.append(line);}},
  formatResult:r=>r?.verified===true?L('verified'):L('unknown'),
  async execute(p,confirmed){if(!canExecute(p)||confirmed!==true)fail('permission');used=true;const d=p.draft;prepared=null;check();
   if(await transport.role()!==true)fail('permission');check();
   const fresh=await readMembers();const matched=fresh.filter(r=>canonical(r.name)===canonical(d.payload.holder_name));
   if(matched.length!==1||matched[0].id!==d.payload.holder_club_member_id||matched[0].profile_id!==d.payload.holder_profile_id)fail('scope');
   if(internalLicenseDuplicate(await transport.licenses(),d))fail('duplicate');check();if(generation!==p.seq)fail('scope');
   const id=await internalLicenseRequestId(d);check();if(generation!==p.seq)fail('scope');
   try{const response=await transport.save(d.payload,id);check();if(generation!==p.seq)fail('scope');const result=verifyInternalLicense(d,response,await transport.licenses(),id);check();if(generation!==p.seq)fail('scope');return result;}catch{fail('unverified');}
  },
  cancel(){generation++;prepared=null;},
 };
}
// Stable textual instructions only; never perform a transition.
export function credentialNavigationHint(w,s,locale='es'){
 const L=k=>credentialCopy(k,locale);const suffix={
  'self-sport-id':s.type==='club'&&['direccion','coordinacion','secretaria','economia','monitor','comunicacion'].includes(s.role)?['pathClub','sportId']:['pathProfile','sportId'],
  'club-card-manager':['pathPeople','clubCard'],
  'club-card-holder':['pathProfile','myClubCard'],
  'sport-directory':['pathProfile','sportDirectory'],
  'club-sport-directory':['pathClubFederation','sportDirectory'],
  'federation-sport-directory':['pathFederation','licenses','sportDirectory'],
  'club-documents':['pathClub','documents'],
  'holder-documents':['pathProfile','documents'],
  'profile-documents':['pathProfile','documents'],
  'internal-license':['pathClubFederation','internalLicense'],
  'federation-license':['pathClubFederation','federationLicense'],
  'club-licenses':['pathClubFederation','licenses'],
  'federation-licenses':['pathFederation','licenses'],
  'federation-license-review':['pathFederation','licenses','reviewLicense'],
  'federation-card':['pathFederation','licenses','federationCard'],
  'holder-fed-card':[s.type==='club'?'pathProfile':'pathProfile','myFederationCard'],
  'holder-licenses':['pathProfile','licenses'],
  'professional-licenses':['pathProfile','authorizedLicenses'],
  'club-affiliations':['pathClubFederation','affiliations'],
  'federation-affiliations':['pathFederation','affiliations']
 }[w.kind]||[];
 return L('handoff')+(suffix.length?' '+suffix.map(L).join(' → '):'');
}
