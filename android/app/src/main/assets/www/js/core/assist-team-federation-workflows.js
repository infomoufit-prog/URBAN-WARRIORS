import {invitationRecipientStatus,invitationDeliveryCode} from './invitation-recipient.js';
// Native Assist operations. No arbitrary RPC, inferred record ID, auto-approval or hidden email.
// All requests are account+identity bound, prepared locally and require a one-use UI confirmation.
import {clubTeamEditSpecs,isClubTeamEdit,clubTeamEditOptions,prepareClubTeamEdit,refreshClubTeamEdit,performClubTeamEdit} from './assist-team-edits.js';
import {teamFederationCopy} from '../i18n/assist-team-federation-copy.js';
export {teamFederationCopy};
const U=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const staff=['direccion','coordinacion','secretaria'];
const profiles=['marca','profesional','competidor','media'];
const clubRoles=['coordinacion','secretaria','economia','comunicacion','monitor'];
const federationRoles=['presidencia','secretaria','tesoreria','coordinacion','junta_directiva','colaborador'];
const profileRoles=['admin','editor','comunicacion'];
const decisions=['under_review','needs_information','active','rejected','suspended','expired','cancelled'];
const topics=['licenses','documents','events','coordination'];
const sentinel='00000000-0000-4000-8000-000000000263';
const fail=(key='ASSIST_TEAM_SCOPE')=>{throw Error(key)};
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
const uuid=x=>typeof x==='string'&&U.test(x)?x:fail('ASSIST_TEAM_FIELDS');
const txt=(x,max,min=0)=>{if(typeof x!=='string')fail('ASSIST_TEAM_FIELDS');const t=x.trim();if(t.length<min||t.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(t))fail('ASSIST_TEAM_FIELDS');return t};
const mail=x=>{const t=txt(x,254,3).toLowerCase();if(invitationRecipientStatus(t)!=='ok')fail('ASSIST_TEAM_FIELDS');return t};
const choice=(x,options)=>options.includes(x)?x:fail('ASSIST_TEAM_FIELDS');
export function teamFederationScope({session:s,workspace:w,tenantRef}={}){
 if(!U.test(s?.id||'')||s.support_mode||s.platform_legal_required||s.birth_date_required||['platform-admin','owner-support'].includes(s.scope))return null;
 if(s.club_id){if(!U.test(s.club_id)||tenantRef!=='club:'+s.club_id||s.scope==='kombax'||(s.active_club_role&&s.active_club_role!==s.rol))return null;return {actor:s.id,id:s.club_id,type:'club',role:s.rol||'',tenantRef};}
 if(![...profiles,'federacion'].includes(w?.type)||!U.test(w?.profileId||'')||s.scope!=='kombax'||tenantRef!=='profile:'+w.profileId)return null;
 return {actor:s.id,id:w.profileId,type:w.type,role:w.type,tenantRef};
}
const same=(a,b)=>a&&b&&['actor','id','type','role','tenantRef'].every(k=>a[k]===b[k]);
const guard=(ctx,spec)=>{const s=teamFederationScope(ctx);if(!s||!spec.contexts.includes(s.type)||!spec.roles.includes(s.role)||typeof ctx.isCurrent!=='function'||!ctx.isCurrent())fail();return s};
const live=(ctx,s)=>{if(!ctx.isCurrent?.()||!same(s,teamFederationScope(ctx)))fail('ASSIST_TEAM_CONTEXT_CHANGED')};
const field=(key,type,required,labelKey=key,options)=>({key,type,required,labelKey,...(options?{options}:{})});
const invitations=roles=>[field('email','email',true),field('name','text',false),field('role','choice',true,'role',roles),field('delivery','choice',true,'delivery',['in_app','email'])];
const relationFields=[field('relationshipId','entity',true,'relationship'),field('topic','choice',true,'topic',topics),field('subject','text',true),field('body','text',true)];
const rows=[
 ...clubTeamEditSpecs,
 {id:'club.team.invite',labelKey:'teamInvite',contexts:['club'],roles:['direccion'],route:'users',fields:invitations(clubRoles)},
 {id:'federation.team.invite',labelKey:'federationTeamInvite',contexts:['federacion'],roles:['federacion'],route:'federation_team',fields:invitations(federationRoles)},
 {id:'profile.team.invite',labelKey:'profileTeamInvite',contexts:profiles,roles:profiles,route:'profile_team',fields:[field('email','email',true),field('role','choice',true,'role',profileRoles)]},
 {id:'federation.license.review',labelKey:'reviewLicense',contexts:['federacion'],roles:['federacion'],route:'licenses',fields:[field('licenseId','entity',true,'license'),field('status','choice',true,'status',decisions),field('note','text',false)]},
 {id:'club.license.submit',labelKey:'submitLicense',contexts:['club'],roles:staff,route:'federation-admin',fields:[field('licenseId','entity',true,'license')]},
 {id:'federation.coordination.create',labelKey:'coordinationRequest',contexts:['federacion'],roles:['federacion'],route:'affiliated_clubs',fields:relationFields},
 {id:'club.coordination.create',labelKey:'coordinationRequest',contexts:['club'],roles:staff,route:'federation-admin',fields:relationFields}
];
async function defaultTransport(s,assert){
 const {client}=await import('./backend.js');assert();if(client.session?.user?.id!==s.actor)fail();await client.fresh();assert();if(client.session?.user?.id!==s.actor||!client.session.access_token)fail();
 const url=client.url,headers={apikey:client.key,Authorization:'Bearer '+client.session.access_token,'Content-Type':'application/json'};
 const send=async(path,body)=>{assert();if(client.session?.user?.id!==s.actor)fail();const res=await fetch(url+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});assert();if(!res.ok){if(path==='/functions/v1/invite-email'){const err=await res.json().catch(()=>({}));fail(invitationDeliveryCode(err));}fail('ASSIST_TEAM_SERVER');}const v=await res.json();assert();return v};
 const rpc=(name,args)=>send('/rest/v1/rpc/'+name,args);
 return {rpc,clubInvites:async email=>send('/rest/v1/invitaciones_club?'+new URLSearchParams({select:['id','club_id','email','rol','coordinacion','estado','tipo_invitacion','expira_en','email_estado'].join(','),club_id:'eq.'+s.id,email:'eq.'+email,tipo_invitacion:'eq.equipo',limit:'101'}).toString()),
 sendEmail:(id,target,locale)=>send('/functions/v1/invite-email',{[target==='federation'?'federation_invitation_id':'invitation_id']:id,user_locale:locale})};
}
const transport=async(ctx,s)=>{live(ctx,s);const t=await (ctx.transportFactory||defaultTransport)(s,()=>live(ctx,s));live(ctx,s);if(typeof t?.rpc!=='function')fail('ASSIST_TEAM_UNAVAILABLE');return t};
const rpc=async(ctx,s,t,n,a)=>{live(ctx,s);const r=await t.rpc(n,a);live(ctx,s);return r};
const cap=(ctx,s,t,key)=>rpc(ctx,s,t,'app_kombax_federation_team_has_capability_v200',{p_federation_profile_id:s.id,p_capability:key});
const fedContext=async(ctx,s,t)=>{const d=await rpc(ctx,s,t,'app_kombax_federation_context_v200',{p_federation_profile_id:s.id});if(d?.profile?.id!==s.id)fail();return d};
const clubContext=async(ctx,s,t)=>{const d=await rpc(ctx,s,t,'app_kombax_club_federation_context_v200',{p_club_id:s.id});if(d?.club_id!==s.id)fail();return d};
const profileContext=async(ctx,s,t)=>{const d=await rpc(ctx,s,t,'app_kombax_profile_team_workspace_r120',{p_profile_id:s.id});if(d?.profile_id!==s.id||!Array.isArray(d.invites))fail();return d};
const direction=async(ctx,s,t)=>{if(await rpc(ctx,s,t,'tiene_rol_club',{p_club_id:s.id,p_roles:['direccion']})!==true)fail()};
const validArray=a=>Array.isArray(a)&&a.every(x=>x&&typeof x==='object')?a:fail();
async function teamRows(ctx,s,t,email){
 if(s.type==='club'){await direction(ctx,s,t);if(typeof t.clubInvites!=='function')fail('ASSIST_TEAM_UNAVAILABLE');const r=await t.clubInvites(email);live(ctx,s);if(!Array.isArray(r)||r.length>=101||r.some(x=>x.club_id!==s.id||x.email!==email||x.tipo_invitacion!=='equipo'))fail();return r.map(x=>({id:x.id,email:x.email,role:x.coordinacion===true?'coordinacion':x.rol,status:x.estado,expires_at:x.expira_en,emailStatus:x.email_estado}));}
 if(s.type==='federacion'){if(await cap(ctx,s,t,'federation.team.manage')!==true)fail();const d=await fedContext(ctx,s,t);return validArray(d.invitations).filter(x=>x.email===email).map(x=>({...x,emailStatus:x.email_status}));}
 return validArray((await profileContext(ctx,s,t)).invites).filter(x=>x.email===email);
}
const pending=x=>['pending','pendiente','accepted','aceptada'].includes(x.status);
const matchInvite=(rows,id,n)=>rows.find(x=>x.id===id&&x.email===n.email&&x.role===n.role&&['pending','pendiente'].includes(x.status)&&Number.isFinite(Date.parse(x.expires_at))&&Date.parse(x.expires_at)>Date.now());
const fieldsOf=(spec,fields)=>{const f=fields||{};if(!f||typeof f!=='object'||Array.isArray(f)||Object.keys(f).some(k=>!spec.fields.some(x=>x.key===k)))fail('ASSIST_TEAM_FIELDS');return f};
const licenseRows=async(ctx,s,t)=>{if(s.type==='federacion'){if(await cap(ctx,s,t,'federation.licenses.read')!==true)fail();return validArray((await fedContext(ctx,s,t)).licenses);}return validArray((await clubContext(ctx,s,t)).licenses).filter(x=>U.test(x.federation_profile_id||'')&&x.federation_profile_id!==sentinel&&['draft','pending','needs_information','submitted'].includes(x.status));};
const relations=async(ctx,s,t)=>{if(ctx.releaseReady?.('federationCoordination')!==true)fail('ASSIST_TEAM_UNAVAILABLE');const d=s.type==='federacion'?await fedContext(ctx,s,t):await clubContext(ctx,s,t);return validArray(s.type==='federacion'?d.clubs:d.relationships).filter(x=>x.status==='active'&&U.test(s.type==='federacion'?x.relationship_id:x.id)&&x.federation_profile_id!==sentinel).map(x=>({id:s.type==='federacion'?x.relationship_id:x.id,label:String(s.type==='federacion'?x.club_name:x.federation_name),counterpart:s.type==='federacion'?x.club_id:x.federation_profile_id}));};
async function coordState(ctx,s,t,id){const r=await rpc(ctx,s,t,'app_kx_fed_coord_v1',{p_relationship_id:id,p_side:s.type==='club'?'club':'federation',p_action:'state',p_payload:{}});if(r?.relationship_id!==id||r.side!==(s.type==='club'?'club':'federation')||(s.type==='club'?r.club_id:r.federation_profile_id)!==s.id||r.active!==true||r.own_enabled!==true||r.other_enabled!==true||!Array.isArray(r.requests))fail('ASSIST_TEAM_COORDINATION_INACTIVE');return r}
export async function teamFederationOptions(id,ctx,key){const spec=teamFederationConversationWorkflows.find(x=>x.id===id);if(!spec||!spec.fields.some(x=>x.key===key&&x.type==='entity'))return [];const s=guard(ctx,spec),t=await transport(ctx,s);
 if(isClubTeamEdit(id))return clubTeamEditOptions(key,s,(n,a)=>rpc(ctx,s,t,n,a));
 if(key==='licenseId')return (await licenseRows(ctx,s,t)).filter(x=>U.test(x.id||'')).map(x=>({id:x.id,label:[x.holder_name,x.discipline,x.status].filter(Boolean).join(' · ')}));
 if(key==='relationshipId')return (await relations(ctx,s,t)).map(({id,label})=>({id,label}));return [];}
const preparedSet=new WeakSet(),consumed=new WeakSet();
// Confirmed fields are original UI input. No guessed recipient, ID, policy or hidden side effects.
async function prepare(spec,ctx){const s=guard(ctx,spec),t=await transport(ctx,s),f=fieldsOf(spec,ctx.fields);let normalized,preview;
 if(isClubTeamEdit(spec.id)){if(ctx.releaseReady?.('assistTeamEdit20232')!==true)fail('ASSIST_TEAM_UNAVAILABLE');({normalized,preview}=await prepareClubTeamEdit(spec,s,f,(n,a)=>rpc(ctx,s,t,n,a)));}
 else if(spec.id.endsWith('.team.invite')){
   const email=mail(f.email),role=choice(f.role,s.type==='club'?clubRoles:s.type==='federacion'?federationRoles:profileRoles),delivery=profiles.includes(s.type)?'in_app':choice(f.delivery,['in_app','email']),name=profiles.includes(s.type)?'':txt(f.name||'',160);
   if((await teamRows(ctx,s,t,email)).some(pending))fail('ASSIST_TEAM_DUPLICATE');
   normalized={email,role,delivery,name};preview={email,role,delivery,recipientName:name,sendEmail:delivery==='email',pendingAcceptance:true,expiresDays:7};
 }else if(spec.id.endsWith('.license.review')||spec.id.endsWith('.license.submit')){
   const licenseId=uuid(f.licenseId),l=(await licenseRows(ctx,s,t)).find(x=>x.id===licenseId);
   if(!l||!l.status||!l.updated_at)fail();
   const status=s.type==='club'?'submitted':choice(f.status,decisions);
   if(s.type==='federacion'&&await cap(ctx,s,t,['active','rejected','suspended','expired','cancelled'].includes(status)?'federation.licenses.approve':'federation.licenses.review')!==true)fail();
   if(l.status===status)fail('ASSIST_TEAM_DUPLICATE');
   normalized={licenseId,status,previousStatus:l.status,updatedAt:l.updated_at,note:txt(f.note||'',3000)};
   preview={licenseId,person:String(l.holder_name||''),discipline:String(l.discipline||''),previousStatus:l.status,status,note:normalized.note,internalNotice:true};
 }else{
   const relationshipId=uuid(f.relationshipId),rel=(await relations(ctx,s,t)).find(x=>x.id===relationshipId);if(!rel||!U.test(rel.counterpart||''))fail();
   await coordState(ctx,s,t,relationshipId);
   normalized={relationshipId,topic:choice(f.topic,topics),subject:txt(f.subject,160,1),body:txt(f.body,3000,1),counterpart:rel.counterpart};
   // Existing coordination is bilateral and internal. Do not copy student/contact lists into the message.
   if(/[^\s@]+@[^\s@]+\.[^\s@]+|(?:\+\d[\d\s-]{8,}\d)/.test(normalized.subject+' '+normalized.body))fail('ASSIST_TEAM_PERSONAL_DATA');
   preview={relationshipId,counterpart:rel.label,topic:normalized.topic,subject:normalized.subject,body:normalized.body,internalNotice:true};
 }
 const result=freeze({summary:spec.labelKey,preview,normalized,actionId:spec.id,scope:s});preparedSet.add(result);return result;
}
export const teamFederationConversationWorkflows=freeze(rows.map(x=>({...x,mode:'draft',prepare:ctx=>prepare(x,ctx)})));
const verifyEnvelope=(r,operation,key)=>r?.ok===true&&r.operation===operation&&r.request_id===key&&r.data&&typeof r.data==='object'?r.data:fail('ASSIST_TEAM_UNVERIFIED');
export async function executeTeamFederationWorkflow({ctx,prepared,consumeConfirmation,requestId}={}){
 if(!preparedSet.has(prepared)||consumed.has(prepared)||typeof consumeConfirmation!=='function')fail('ASSIST_TEAM_CONFIRM_REQUIRED');
 const spec=teamFederationConversationWorkflows.find(x=>x.id===prepared.actionId);if(!spec)fail();const s=guard(ctx,spec);if(!same(s,prepared.scope))fail();const key=uuid(requestId),n=prepared.normalized,t=await transport(ctx,s);
 // Re-run exact permission and record preflight BEFORE accepting confirmation.
 if(isClubTeamEdit(spec.id)){if(ctx.releaseReady?.('assistTeamEdit20232')!==true)fail('ASSIST_TEAM_UNAVAILABLE');await refreshClubTeamEdit(spec,s,n,(name,a)=>rpc(ctx,s,t,name,a));}
 else if(spec.id.endsWith('.team.invite')){if((await teamRows(ctx,s,t,n.email)).some(pending))fail('ASSIST_TEAM_DUPLICATE');}
 else if(spec.id.endsWith('.license.review')||spec.id.endsWith('.license.submit')){const row=(await licenseRows(ctx,s,t)).find(x=>x.id===n.licenseId);if(!row||row.status!==n.previousStatus||row.updated_at!==n.updatedAt)fail('ASSIST_TEAM_STALE');if(s.type==='federacion'&&await cap(ctx,s,t,['active','rejected','suspended','expired','cancelled'].includes(n.status)?'federation.licenses.approve':'federation.licenses.review')!==true)fail();}
 else {const rel=(await relations(ctx,s,t)).find(x=>x.id===n.relationshipId&&x.counterpart===n.counterpart);if(!rel)fail('ASSIST_TEAM_STALE');await coordState(ctx,s,t,n.relationshipId);}
 const binding=freeze({actionId:spec.id,scope:s,normalized:n,requestId:key});if(await consumeConfirmation(binding)!==true)fail('ASSIST_TEAM_CONFIRM_REQUIRED');live(ctx,s);if(consumed.has(prepared))fail('ASSIST_TEAM_CONFIRM_REQUIRED');consumed.add(prepared);
 if(isClubTeamEdit(spec.id))return performClubTeamEdit(s,n,key,(name,a)=>rpc(ctx,s,t,name,a));
 if(spec.id.endsWith('.team.invite')){
   const kind=s.type==='club'?'club':s.type==='federacion'?'federation':'profile';let data,id;
   // Club native create is not idempotent and can replace a pending invite. Never auto-retry.
   if(kind==='club'){data=ctx.releaseReady?.('assistTeamEdit20232')===true?await rpc(ctx,s,t,'app_kx_assist_team_invite_v1',{p_club_id:s.id,p_email:n.email,p_role:n.role,p_name:n.name||null,p_confirm:true}):await rpc(ctx,s,t,'app_kombax_invitacion_crear_v059',{p_club_id:s.id,p_tipo:'equipo',p_email:n.email,p_rol:n.role,p_nombre:n.name||null,p_expira_horas:168});if(data?.club_id!==s.id||data.tipo!=='equipo'||data.email!==n.email||data.rol!==n.role||data.estado!=='pendiente')fail('ASSIST_TEAM_UNVERIFIED');id=uuid(data.id);}
   else if(kind==='federation'){data=verifyEnvelope(await rpc(ctx,s,t,'app_kombax_federation_mutate_v200',{p_operation:'federation.team.invite',p_payload:{federation_profile_id:s.id,email:n.email,name:n.name,role:n.role},p_request_id:key}),'federation.team.invite',key);if(data.email!==n.email||data.role!==n.role||data.status!=='pending')fail('ASSIST_TEAM_UNVERIFIED');id=uuid(data.id);}
   else{data=verifyEnvelope(await rpc(ctx,s,t,'app_kombax_profile_team_mutate_r120',{p_operation:'team.invite',p_payload:{profile_id:s.id,email:n.email,role:n.role},p_request_id:key}),'team.invite',key);if(data.profile_id!==s.id||data.role!==n.role||data.status!=='pending')fail('ASSIST_TEAM_UNVERIFIED');id=uuid(data.invite_id);}
   if(!matchInvite(await teamRows(ctx,s,t,n.email),id,n))fail('ASSIST_TEAM_UNVERIFIED');
   let delivery='in_app';if(n.delivery==='email'&&kind!=='profile'){
     // No automated retries: native team mail lacks provider idempotency. Provider acceptance is not delivery.
     delivery='unconfirmed';try{live(ctx,s);if(typeof t.sendEmail!=='function')fail('ASSIST_TEAM_UNAVAILABLE');const r=await t.sendEmail(id,kind,ctx.locale||'es');live(ctx,s);const verified=matchInvite(await teamRows(ctx,s,t,n.email),id,n);
       if(r?.ok===true&&r.invitation_id===id&&r.type===(kind==='club'?'equipo':'federation_team')&&r.provider_accepted===true&&r.tracking_recorded===true&&verified?.emailStatus===(kind==='club'?'enviado':'sent'))delivery='provider_accepted';
       else if(r?.ok===true&&r.invitation_id===id&&r.type===(kind==='club'?'equipo':'federation_team')&&r.provider_accepted===true)delivery='provider_accepted_tracking_unconfirmed';
     }catch(error){live(ctx,s);const code=invitationDeliveryCode(error);if(['email_recipient_rejected','email_send_failed','invite_recipient_reserved'].includes(code))delivery='rejected';}
   }
   return {verified:true,actionId:spec.id,invitationId:id,status:'pending_acceptance',delivery};
 }
 if(spec.id.endsWith('.license.review')||spec.id.endsWith('.license.submit')){
   const operation=spec.id.endsWith('.review')?'federation.license.review':'federation.license.submit',payload={license_id:n.licenseId,...(operation.endsWith('.review')?{status:n.status,administrative_note:n.note}:{})};
   const d=verifyEnvelope(await rpc(ctx,s,t,'app_kombax_federation_mutate_v200',{p_operation:operation,p_payload:payload,p_request_id:key}),operation,key);if(d.id!==n.licenseId||d.status!==n.status)fail('ASSIST_TEAM_UNVERIFIED');const row=(await licenseRows(ctx,s,t)).find(x=>x.id===n.licenseId);if(!row||row.status!==n.status)fail('ASSIST_TEAM_UNVERIFIED');return {verified:true,actionId:spec.id,licenseId:n.licenseId,status:n.status};
 }
 const side=s.type==='club'?'club':'federation',r=await rpc(ctx,s,t,'app_kx_fed_coord_v1',{p_relationship_id:n.relationshipId,p_side:side,p_action:'create',p_payload:{request_key:key,topic:n.topic,subject:n.subject,body:n.body}});
 const id=uuid(r?.request_id);if(r.relationship_id!==n.relationshipId||r.side!==side||(side==='club'?r.club_id:r.federation_profile_id)!==s.id)fail('ASSIST_TEAM_UNVERIFIED');const fresh=await coordState(ctx,s,t,n.relationshipId);if(!fresh.requests.some(x=>x.id===id&&x.origin_side===side&&x.topic===n.topic&&x.subject===n.subject&&x.body===n.body&&x.status==='open'))fail('ASSIST_TEAM_UNVERIFIED');return {verified:true,actionId:spec.id,requestId:id,status:'open'};
}

export function availableTeamFederationWorkflows(ctx){return teamFederationConversationWorkflows.filter(spec=>{try{guard(ctx,spec);return true;}catch{return false}});}
export const teamFederationWorkflowAvailable=(id,ctx)=>availableTeamFederationWorkflows(ctx).some(x=>x.id===id);
