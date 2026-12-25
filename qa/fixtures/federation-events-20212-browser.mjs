// Browser-local transport double for an actual UI walkthrough.
// This is NOT a SQL server nor evidence of authorization/publication in Supabase.
import {state} from '/js/core/state.js';
import {repos} from '/js/core/repositories.js';
import {backend,client} from '/js/core/backend.js';
import {setPersonalWorkspaceNavigation,clearPersonalWorkspaceNavigation} from '/js/ui/personal-navigation.js';
import {setAppHtml,closeModal} from '/js/ui/components.js';
import {renderMyEventsCenter,renderPublicKombaxEventLanding,openEvent} from '/js/modules/kombax-events.js';
import {openSportsMigration} from '/js/modules/sports-migration.js';

const F=window.sharedFixture,I=F.ids;
const qa=window.qa={trace:[],created:null,invitations:[],registrations:[],controls:[],messages:[],matches:[],consents:{},seededRegistration:false,qrConsents:{},policy:null,evidence:[],assignments:[],proposals:[],ownerAccess:[],published:false};
const demoId=n=>'00000000-2021-4000-8000-'+String(n).padStart(12,'0'),owner=demoId(81),officialUser=demoId(82),officialProfile=demoId(83);
const flags=window.UW_CONFIG.release.backendCapabilities;
qa.productionDefaults=Object.fromEntries(['eventFederationPublication','eventFederationPublicationWithdrawals','eventClubRegistration','eventClubRegistrationWithdrawals','eventCompetitionReport20212','eventSportCamera20212'].map(k=>[k,flags[k]]));
for(const flag of ['eventModel20211','eventFederationCoordination','eventLicenseConsentWithdrawals','eventSportControl','eventSportControlWithdrawals','eventCommunicationsDemo','sportsMigrationDemo','eventMatchmakingDemo','eventMatchmaking','eventFederationPublication','eventFederationPublicationWithdrawals','eventClubRegistration','eventClubRegistrationWithdrawals','eventCompetitionReport20212','eventSportCamera20212'])flags[flag]=true;
window.UW_CONFIG.features.localExamples=true;
const ORGANIZERS=[{sujeto_tipo:'perfil_directo',sujeto_id:I.federation_profile,perfil_tipo:'federacion',nombre_publico:'DEMO Federación',social_profile_id:I.organization_endorsement,puede_organizar:true},
 ...['north','south'].map(n=>({sujeto_tipo:'club',sujeto_id:I['club_'+n],perfil_tipo:'club',nombre_publico:'DEMO Club '+n,social_profile_id:I['relationship_'+n],puede_organizar:true}))];
const event=()=>({id:I.event_public,nombre:F.scenario,creador_tipo:'perfil_directo',creador_perfil_directo_id:I.federation_profile,can_manage:true,estado:qa.published?'inscripciones_abiertas':'borrador',visibilidad:qa.published?'publico':'invitacion',participants:qa.registrations.map(r=>({id:r.id,nombre_publico:r.name,estado_inscripcion:r.status,disciplina:F.discipline,categoria:F.category,peso:r.declared_weight_kg,visible_publico:false})),fights:[],entities:[]});
repos.kombaxEvents.organizerContexts=async()=>ORGANIZERS;
repos.kombaxEvents.invitations=async()=>[];
repos.kombaxEvents.listPage=async()=>({items:[],has_more:false});
repos.kombaxEvents.myManagedEventsLifecycle=async()=>qa.created?[event()]:[];
repos.kombaxEvents.myManagedEvents=async()=>qa.created?[event()]:[];
for(const method of ['ticketingManageStatus','engagement','ticketDashboard','communityManage','analytics'])repos.kombaxEvents[method]=async()=>null;
repos.events.listState=async()=>[];
repos.catalog.disciplines=async()=>[];
repos.members.list=async()=>[];
repos.kombaxEvents.detail=async()=>event();
repos.kombaxEvents.track=async()=>null;repos.kombaxEvents.community=async()=>null;repos.competitionPreparation.eventRoster=async()=>[];
repos.kombaxEvents.participantsPage=async()=>({items:event().participants,has_more:false,next_cursor:null});
repos.kombaxEvents.setParticipantStatus=async(id,status)=>{if(state.session?.id!==I.federation_user||!qa.published||qa.consents[id]!=='consented'||status!=='aceptada')deny('organizer scope');const r=qa.registrations.find(r=>r.id===id);if(!r||r.status!=='pendiente')deny('not pending');r.status=status;qa.trace.push({name:'legacy.participant.status.fixture',event:I.event_public,id,status});return {ok:true};};

repos.kombaxEvents.detailBySlug=async slug=>{
 if(!qa.publicPreview||state.session||slug!=='demo-campeonato-federativo-2027'||!qa.published)deny('not in preview');
 qa.publicRead={slug,event_id:I.event_public};
 // Separate public presentation mock, NOT mutating the real draft or making participants public.
 return {...event(),slug,can_manage:false,estado:'publicado',visibilidad:'publico',publicado_en:F.event_date,fecha_inicio:F.event_date,resumen:'DEMO · vista previa local de cartelera. No constituye un evento publicado.',source_locale:'es'};
};
repos.federationLicenses.directory=async()=>[{id:I.federation_profile,nombre_publico:'DEMO Federación'}];
repos.kombaxSocial.directory=async(query='')=>query==='DEMO Árbitro'?[{id:demoId(95),perfil_directo_id:officialProfile,perfil_tipo:'profesional',verificado:true,nombre_publico:'DEMO Árbitro'}]:['north','south'].map(n=>({club_id:I['club_'+n],perfil_tipo:'club',nombre_publico:'DEMO Club '+n}));
client.fresh=async()=>client.session;
const own=(args)=>args.p_subject_type==='perfil_directo'?args.p_subject_id===I.federation_profile&&state.session.id===I.federation_user:state.session.club_id===args.p_subject_id&&state.session.rol==='direccion';
const rec=(name,args)=>qa.trace.push({name,action:args.p_action,actor:state.session?.id||null,event:args.p_event_id||args.p_event||args.p_subject||null,args});
function deny(msg){throw Error(msg);}
function eventModel(args){
 if(!own(args)||args.p_subject_id!==I.federation_profile)deny('wrong actor');
 if(args.p_action==='create'){
  if(args.p_event_id!==null||args.p_payload.event_class!=='federated'||args.p_payload.audience!=='public'||args.p_payload.details.estado)deny('wrong draft');
  qa.created={event_id:I.event_public,organizer_type:'perfil_directo',organizer_id:I.federation_profile,event_class:'federated',audience:'public',estado:'borrador',visibilidad:'invitacion',revision:1,request_key:args.p_payload.request_key};
 }
 if(!qa.created)deny('event missing');
 return qa.created;
}
function coordination(args){
 if(!qa.created||!own(args)||args.p_event_id!==I.event_public)deny('scope');
 const organizer=args.p_subject_id===I.federation_profile;
 let receipt;
 if(args.p_action==='invite_club'){
  const target=args.p_payload.target_id;
  if(!organizer||![I.club_north,I.club_south].includes(target)||qa.invitations.some(x=>x.target_id===target))deny('invalid invitation');
  const id=target===I.club_north?I.organization_participation_north:I.organization_participation_south;
  qa.invitations.push({id,kind:'club_participation',target_id:target,target_name:'DEMO Club '+(target===I.club_north?'Norte':'Sur'),status:'pending',revision:1,capacity:args.p_payload.capacity});
  receipt={request_id:args.p_payload.request_id,invitation_id:id,operation:'invite_club',revision:1};
 }
 if(args.p_action==='accept'){
  const row=qa.invitations.find(x=>x.id===args.p_payload.invitation_id&&x.target_id===args.p_subject_id);
  if(!row||row.status!=='pending'||row.revision!==args.p_payload.expected_revision)deny('invalid acceptance');
  row.status='accepted';row.revision++;
  receipt={request_id:args.p_payload.request_id,invitation_id:row.id,operation:'accept',revision:row.revision};
 }
 if(!organizer&&!qa.invitations.some(x=>x.target_id===args.p_subject_id))deny('no participation');
 const blockers=[];if(qa.policy?.status!=='approved')blockers.push('license_policy_unverified');if(!qa.assignments.some(x=>x.status==='accepted'))blockers.push('officials_unverified');if(!qa.evidence.some(x=>x.kind==='insurance'&&x.registered))blockers.push('insurance_review_required');
 return {event_id:I.event_public,subject_type:args.p_subject_type,subject_id:args.p_subject_id,role:organizer?'organizer':'recipient',enabled:true,event_class:'federated',audience:qa.created.audience,publication_ready:organizer&&blockers.length===0,publication_blockers:blockers,can_request_aval:organizer,can_invite_club:organizer,invitations:qa.invitations.filter(x=>organizer||x.target_id===args.p_subject_id).map(x=>({...x,responsible_confirmed:x.status==='accepted',can_accept:!organizer&&x.status==='pending',can_reject:!organizer&&x.status==='pending',can_cancel:organizer,can_withdraw:!organizer})),...(receipt?{receipt}:{})};
}
// API recording and state transitions for downstream modules. A seeded roster is
// explicitly distinct from registrations resulting from the actual UI workflow.
qa.seedRoster=()=>{
 if(qa.registrations.length)deny('cannot overwrite accepted registrations');
 qa.seededRegistration=true;
 qa.registrations=F.athletes.map(a=>({id:I[a.ref+'_registration'],name:a.name,profile:I[a.ref+'_profile'],club:a.ref==='athlete_a'?I.club_north:I.club_south,license:I[a.ref+'_license'],declared_weight_kg:a.declared_weight_kg}));
};
const now=()=>F.event_date;
function roster(args){
 if(args.p_event!==I.event_public||args.p_actor_type!=='perfil_directo'||args.p_actor_id!==I.federation_profile||state.session.id!==I.federation_user)deny('sport scope');
 const rows=qa.registrations.filter(a=>a.status==='aceptada').map(a=>qa.controls.find(x=>x.id===a.id)||{id:a.id,name:a.name,category:F.category,revision:0,declared_weight_kg:a.declared_weight_kg,official_weight_kg:null,official_weighed_at:null,weight_outside:false,arrived_at:null,arrival_method:null,license_review:'pending',weight_review:'pending',document_review:'pending',incident_code:'none',decision:'pending',decision_recorded:'pending',federation_policy_ready:qa.published&&qa.policy?.status==='approved',federation_apt_ready:false,federation_license_ready:qa.consents[a.id]==='consented'});
 if(args.p_action){
  const row=rows.find(x=>x.id===args.p_registration);
  if(!row||row.revision!==args.p_expected_revision)deny('stale sport row');
  const p=args.p_payload;
  switch(args.p_action){
   case 'arrive':if(row.arrived_at||!['sport_id','manual'].includes(p.method))deny('arrive invalid');if(p.method==='sport_id'&&(!qa.qrConsents[row.id]||p.token!==(row.id===I.athlete_a_registration?demoId(71):demoId(72))))return {ok:false,error:'credential_unavailable'};Object.assign(row,{arrived_at:now(),arrival_method:p.method});break;
   case 'weigh':if(!row.arrived_at||row.official_weight_kg!==null)deny('arrival required');Object.assign(row,{official_weight_kg:p.weight_kg,official_weighed_at:now(),weight_outside:p.weight_kg<F.requirements.min_weight_kg||p.weight_kg>F.requirements.max_weight_kg});row.federation_apt_ready=row.federation_policy_ready&&row.federation_license_ready&&!row.weight_outside;break;
   case 'review':if(!row.arrived_at||row.official_weight_kg===null||p.weight_review==='pass'&&row.weight_outside)deny('weigh first');Object.assign(row,p);break;
   case 'decision':if(p.decision==='apt'&&(!row.arrived_at||row.official_weight_kg===null||row.weight_outside||row.license_review!=='pass'||row.document_review!=='pass'||row.weight_review!=='pass'||row.incident_code!=='none'))deny('not ready');row.decision=p.decision;row.decision_recorded=p.decision;break;
   default:deny('unknown sport action');
  }
  row.revision++;qa.controls=qa.controls.filter(x=>x.id!==row.id).concat(row);
  return {ok:true,row};
 }
 let projected=rows;
 if(qa.aptReadFixture==='revoked')projected=rows.map(r=>({...r,decision:'pending',decision_recorded:r.decision,federation_policy_ready:false,federation_apt_ready:false,federation_license_ready:false}));
 if(qa.aptReadFixture==='missing')projected=rows.map(({federation_policy_ready,federation_apt_ready,decision_recorded,...r})=>r);
 return {source:'kombax_event',event_id:I.event_public,actor_type:'perfil_directo',actor_id:I.federation_profile,can_write:true,federation_required:true,classification_known:true,docs_required:true,rows:projected,total:projected.length,has_more:false};
}
function communication(args){
 const p=args.p_payload;
 const side=args.p_side,subject=args.p_subject,actor=args.p_actor_id;
 const allowed=(side==='event'&&subject===I.event_public&&actor===I.federation_profile&&state.session.id===I.federation_user)||(side==='federation'&&subject===I.federation_profile&&actor===subject&&state.session.id===I.federation_user)||(side==='club'&&subject===I.club_north&&actor===subject&&state.session.id===I.club_north_manager);
 if(!allowed)deny('comms scope');
 const filtered=qa.messages.filter(x=>x.scope===subject&&x.side===side);
 const messageId=side==='event'&&p.audience==='event_participants'?I.message_draft:'00000000-2021-4000-8000-'+String(40+qa.messages.length).padStart(12,'0');
 let receipt=null;
 if(args.p_action!=='state'){
  if(!p.confirmed)deny('missing confirmation');
  let row=filtered.find(x=>x.id===p.message_id);
  if(args.p_action==='create'){row={id:messageId,scope:subject,side,audience:p.audience,template:p.template,title:p.title,body:p.body,status:'draft',revision:1,created_at:now(),approved_at:null,simulated_at:null,simulated_read_at:null,simulated_recipient_count:3,simulated_delivery_count:0,simulated_read_count:0};qa.messages.push(row);}
  else{if(!row||row.id!==p.message_id||row.revision!==p.expected_revision)deny('stale comm');row.revision++;
   if(args.p_action==='approve'&&row.status==='draft'){row.status='approved';row.approved_at=now();}
   else if(args.p_action==='simulate'&&row.status==='approved'){row.status='simulated';row.simulated_at=now();row.simulated_delivery_count=3;}
   else if(args.p_action==='simulate_read'&&row.status==='simulated'){row.simulated_read_at=now();row.simulated_read_count=1;}
   else deny('wrong comm state');
  }
  receipt={request_key:p.request_key,operation:args.p_action,message_id:row.id,revision:row.revision,demo:true};
 }
 return {side,subject_id:subject,actor_type:args.p_actor_type,actor_id:actor,demo:true,delivery_mode:'simulation_only',messages:qa.messages.filter(x=>x.scope===subject&&x.side===side).map(({scope,side,...r})=>r),receipt};
}


function publication(args){
 const p=args.p_payload,u=state.session?.id,role=args.p_subject_type==='owner'&&args.p_subject_id===owner&&u===owner?'owner':args.p_subject_id===I.federation_profile&&u===I.federation_user?'authority':args.p_subject_id===officialProfile&&u===officialUser?'official':null;
 if(!role||!qa.created||args.p_event_id!==I.event_public)deny('publication scope');
 let receipt;
 if(args.p_action==='reserve'&&role==='authority'){
  const id=demoId(p.kind==='policy'?96:97);if(qa.evidence.some(x=>x.id===id))deny('duplicate reserve');const path=I.event_public+'/'+id+'.pdf';qa.evidence.push({id,path,kind:p.kind,registered:false,uploaded:false});receipt={evidence_id:id,path,kind:p.kind};
 }else if(args.p_action==='register'&&role==='authority'){
  const e=qa.evidence.find(x=>x.id===p.evidence_id&&x.uploaded&&!x.registered);if(!e)deny('not uploaded');e.registered=true;receipt={evidence_id:e.id,kind:e.kind};
 }else if(args.p_action==='submit_policy'&&role==='authority'){
  if(!qa.evidence.some(x=>x.id===p.policy_evidence_id&&x.registered)||!qa.evidence.some(x=>x.id===p.insurance_evidence_id&&x.registered)||qa.policy||p.expected_revision!==0)deny('documents');
  qa.policy={revision:1,status:'pending',data:p.policy,policy_evidence_id:p.policy_evidence_id,insurance_evidence_id:p.insurance_evidence_id};receipt={revision:1,status:'pending'};
 }else if(args.p_action==='access'&&['authority','owner'].includes(role)){
  const e=qa.evidence.find(x=>x.id===p.evidence_id&&x.registered);if(!e||!qa.policy)deny('no evidence');if(role==='owner')qa.ownerAccess.push(e.id);receipt={evidence_id:e.id,path:e.path,expires_in:60};
 }else if(args.p_action==='approve_policy'&&role==='owner'){
  if(qa.policy?.status!=='pending'||p.expected_revision!==qa.policy.revision||p.reviewed_documents!==true||qa.ownerAccess.length!==2)deny('review');
  qa.policy.status='approved';qa.policy.revision++;receipt={revision:qa.policy.revision,status:'approved'};
 }else if(args.p_action==='invite_official'&&role==='authority'){
  if(p.profile_id!==officialProfile||qa.assignments.length)deny('official scope');const row={id:demoId(98),profile_id:officialProfile,name:'DEMO Árbitro',status:'pending',revision:1,current:true};qa.assignments.push(row);receipt={assignment_id:row.id,status:'pending',revision:1};
 }else if(args.p_action==='accept_official'&&role==='official'){
  const row=qa.assignments.find(r=>r.id===p.assignment_id&&r.status==='pending'&&r.revision===p.expected_revision);if(!row)deny('official acceptance');row.status='accepted';row.revision++;receipt={assignment_id:row.id,status:row.status,revision:row.revision};
 }else if(args.p_action!=='state')deny('publication operation');
 const officialCount=qa.assignments.filter(r=>r.status==='accepted').length,blockers=[];
 if(qa.policy?.status!=='approved')blockers.push('license_policy_unverified');if(!officialCount)blockers.push('officials_unverified');
 if(!qa.evidence.some(x=>x.kind==='insurance'&&x.registered))blockers.push('insurance_review_required');
 if(receipt&&args.p_action!=='access')receipt={...receipt,request_id:p.request_id,operation:args.p_action};
 return {event_id:I.event_public,subject_type:args.p_subject_type,subject_id:args.p_subject_id,role,enabled:true,withdrawals:true,publication_ready:blockers.length===0,blockers,official_count:officialCount,policy:role==='official'?null:qa.policy,evidence:role==='official'?[]:qa.evidence.map(({id,kind,registered})=>({id,kind,registered})),assignments:qa.assignments,receipt};
}
function registration(args){
 const club=args.p_subject_type==='club',scope=args.p_subject_id,p=args.p_payload,enabled=window.UW_CONFIG.release.backendCapabilities.eventClubRegistration&&!p.withdrawals_only;
 const a=F.athletes.find(a=>club?(a.ref==='athlete_a'?I.club_north:I.club_south)===scope:I[a.ref+'_profile']===scope);
 const user=club?(a?.ref==='athlete_a'?I.club_north_manager:I.club_south_manager):I[a?.ref+'_user'];
 if(!a||state.session?.id!==user||!qa.published)deny('registration scope');
 const clubId=a.ref==='athlete_a'?I.club_north:I.club_south,licenseId=I[a.ref+'_license'],pid=demoId(a.ref==='athlete_a'?91:92),rid=I[a.ref+'_registration'];
 let proposal=qa.proposals.find(v=>v.id===pid),receipt;
 if(args.p_action==='propose'){
  if(!club||!enabled||proposal||p.license_id!==licenseId||p.source_version!=='a'.repeat(64)||p.declared_weight!==a.declared_weight_kg)deny('proposal');
  proposal={id:pid,revision:1,status:'pending',registration_id:null,scope_version:'b'.repeat(64),name:a.name,discipline:F.discipline,category:F.category,declared_weight:p.declared_weight,club_name:'DEMO Club',federation_name:'DEMO Federación',event_name:F.scenario};qa.proposals.push(proposal);
  receipt={request_id:p.request_id,proposal_id:pid,operation:'propose',revision:1};
 }
 if(args.p_action==='confirm'){
  if(club||!enabled||proposal?.status!=='pending'||p.proposal_id!==pid||p.expected_revision!==proposal.revision||p.scope_version!==proposal.scope_version)deny('holder confirm');
  proposal.revision++;proposal.status='registered';proposal.registration_id=rid;
  qa.registrations.push({id:rid,name:a.name,profile:I[a.ref+'_profile'],club:clubId,license:licenseId,declared_weight_kg:a.declared_weight_kg,status:'pendiente'});qa.consents[rid]='consented';
  receipt={request_id:p.request_id,proposal_id:pid,operation:'confirm',revision:proposal.revision};
 }
 if(args.p_action==='index')return {subject_type:args.p_subject_type,subject_id:scope,enabled,items:[{event_id:I.event_public,event_name:F.scenario}]};
 return {event_id:I.event_public,subject_type:args.p_subject_type,subject_id:scope,enabled,event_name:F.scenario,candidates:club&&enabled&&!proposal?[{license_id:licenseId,name:a.name,discipline:F.discipline,category:F.category,weight_min:F.requirements.min_weight_kg,weight_max:F.requirements.max_weight_kg,source_version:'a'.repeat(64)}]:[],items:proposal?[{...proposal,can_confirm:!club&&enabled&&proposal.status==='pending',can_reject:!club&&proposal.status==='pending',can_cancel:club&&proposal.status==='pending',can_withdraw:!club&&['pending','registered'].includes(proposal.status)}]:[],...(receipt?{receipt}:{})};
}
function qrConsent(args){
 const a=F.athletes.find(a=>I[a.ref+'_profile']===args.p_profile&&I[a.ref+'_registration']===args.p_registration&&I[a.ref+'_user']===state.session?.id);
 if(!a||!qa.registrations.some(r=>r.id===args.p_registration&&r.status==='aceptada')||args.p_event!==I.event_public)deny('qr scope');
 if(args.p_action==='grant'){if(args.p_expected_revision!==0||args.p_policy!=='event-sport-id-qr-v1')deny('qr revision');qa.qrConsents[args.p_registration]=true;}
 return {event_id:I.event_public,registration_id:args.p_registration,revision:qa.qrConsents[args.p_registration]?1:0,granted:!!qa.qrConsents[args.p_registration],can_grant:true,can_withdraw:!!qa.qrConsents[args.p_registration]};
}
function reportResponse(args){
 if(args.p_event!==I.event_public||args.p_actor_type!=='perfil_directo'||args.p_actor_id!==I.federation_profile||state.session?.id!==I.federation_user||qa.controls.length!==2||qa.matches.length!==1)deny('report prerequisites');
 const raw=window.sharedSqlAggregate;if(!raw||raw.event_id!==I.event_public)deny('actual local SQL aggregate required');
 return {...raw,detail:args.p_detail,breakdown:args.p_detail?raw.breakdown:null,snapshot_key:args.p_detail?raw.snapshot_key:'c'.repeat(64)};
}

const nativeFetch=window.fetch.bind(window);
window.fetch=async(url,o={})=>{
 const endpoint=String(url).split('/').pop();
 if(String(url).includes('/storage/v1/object/')){const sign=String(url).includes('/object/sign/'),entry=qa.evidence.find(e=>String(url).endsWith(e.path));if(!entry||o.headers.Authorization!=='Bearer DEMO-'+state.session?.id)deny('storage scope');if(sign){if(!entry.registered||!qa.ownerAccess.includes(entry.id))deny('storage review');return new Response(JSON.stringify({signedURL:'/storage/v1/object/sign/kx-event-publication-evidence/'+entry.path+'?token=DEMO-not-real'}),{status:200});}if(state.session.id!==I.federation_user||entry.uploaded)deny('storage upload scope');entry.uploaded=true;return new Response('{}',{status:200});}
 if(!['app_kx_event_publication_v1','app_kx_event_model_v1','app_kx_event_federation_coord_v1','app_kx_event_communications_demo_v1','app_kx_event_sport_roster_v1','app_kx_event_sport_control_v1','app_kx_event_matchmaking_context_v1','app_kx_event_matchmaking_search_v1','app_kx_event_matchmaking_propose_v1','app_kx_event_sport_qr_consent_v1','app_kx_event_federated_competition_report_v1'].includes(endpoint))return nativeFetch(url,o);
 const args=JSON.parse(o.body);rec(endpoint,args);
 try{
  if(o.headers.Authorization!=='Bearer DEMO-'+state.session.id)deny('wrong token');
  const result=endpoint==='app_kx_event_publication_v1'?publication(args):endpoint==='app_kx_event_model_v1'?eventModel(args):endpoint==='app_kx_event_federation_coord_v1'?coordination(args):endpoint==='app_kx_event_federated_competition_report_v1'?reportResponse(args):endpoint==='app_kx_event_sport_qr_consent_v1'?qrConsent(args):endpoint.startsWith('app_kx_event_sport_')?roster(args):endpoint.startsWith('app_kx_event_matchmaking_')?match(args,endpoint.includes('context')?'context':endpoint.includes('search')?'search':'propose'):communication(args);
  return new Response(JSON.stringify(result),{status:200,headers:{'content-type':'application/json'}});
 }catch(e){return new Response(JSON.stringify({message:e.message}),{status:403,headers:{'content-type':'application/json'}});}
};
backend.globalWriteRpc=async(name,args)=>{
 rec(name,args);
 if(name==='app_kx_event_club_registration_v1')return registration(args);
 if(name==='app_kx_event_license_consent_v1')return license(name,args);
 if(['app_kx_event_sport_roster_v1','app_kx_event_sport_control_v1'].includes(name))return roster(args);
 if(name==='app_kx_event_matchmaking_propose_v1')return match(args,'propose');
 deny('unimplemented write '+name);
};
function license(name,args){
 const a=qa.registrations.find(r=>I[r.id===I.athlete_a_registration?'athlete_a_user':'athlete_b_user']===state.session?.id&&r.license===args.p_license_id);
 if(!a)deny('holder scope');
 const status=qa.consents[a.id]||'review';
 if(name==='app_kx_event_license_holder_index_v1'){
  if(args.p_direct_profile_id!==a.profile)deny('profile scope');
  const restricted=args.p_withdrawals_only===true;return {profile_id:a.profile,license_id:a.license,withdrawals_only:restricted,items:[{event_id:I.event_public,registration_id:a.id,event_name:restricted?null:F.scenario,federation_name:restricted?'': 'DEMO Federación',status,can_consent:!restricted&&status!=='consented',can_withdraw:status==='consented'}]};
 }
 if(args.p_event_id!==I.event_public||args.p_registration_id!==a.id)deny('registration scope');
 const base={event_id:I.event_public,registration_id:a.id};
 if(args.p_action==='preview')return {...base,status:'review',scope_version:'b'.repeat(64)};
 if(args.p_action==='consent'&&args.p_scope_version==='b'.repeat(64))qa.consents[a.id]='consented';
 else if(args.p_action==='withdraw'&&status==='consented')qa.consents[a.id]='withdrawn';
 else deny('bad version or action');
 return {...base,status:qa.consents[a.id]};
}
function match(args,mode){
 if(args.p_event!==I.event_public||args.p_actor_type!=='perfil_directo'||args.p_actor_id!==I.federation_profile||state.session.id!==I.federation_user)deny('match scope');
 const base={event_id:I.event_public,actor_type:'perfil_directo',actor_id:I.federation_profile};
 const eligible=qa.controls.filter(r=>r.decision==='apt');
 if(mode==='context')return {...base,registrations:eligible.map(r=>({id:r.id,name:r.name,discipline:F.discipline,category:F.category})),federations:[{id:I.federation_profile,name:'DEMO Federación'}]};
 const a=eligible.find(r=>r.id===args.p_anchor),b=eligible.find(r=>r.id!==args.p_anchor),rules=args.p_rules;
 if(!a||!b||!rules.confirmed||rules.federation_id!==I.federation_profile||rules.discipline!==F.discipline||rules.min_fights!==F.requirements.min_fights||rules.min_weight!==F.requirements.min_weight_kg||rules.max_weight!==F.requirements.max_weight_kg||!rules.different_clubs)deny('match prerequisites');
 if(mode==='search')return {...base,anchor_id:a.id,anchor_eligible:true,candidates:[{registration_id:b.id,name:b.name,club_name:'DEMO Club Sur',level:'intermediate',weight:b.official_weight_kg,score:95,level_score:30,record_score:25,weight_score:25,club_score:15,fights:F.athletes[1].fights}]};
 if(args.p_candidate!==b.id||args.p_confirm!==true||qa.matches.length)deny('match confirm');
 qa.matches.push({id:I.match_proposal,anchor:a.id,candidate:b.id,visible_publico:false});
 return {...base,state:'propuesto',visible_publico:false,fight_id:I.match_proposal};
}
backend.publicRpc=async(name,args)=>{if(name==='kx_free_event_info_v1'&&args.p_event===I.event_public){rec(name,args);return {enabled:false};}deny('unimplemented public read '+name);};
backend.globalReadRpc=async(name,args)=>{
 if(name==='app_kx_event_club_registration_v1'){rec(name,args);return registration(args);}
 if(['app_kx_event_license_holder_index_v1','app_kx_event_license_consent_v1'].includes(name)){rec(name,args);return license(name,args);}
 if(name==='app_kx_event_matchmaking_context_v1'||name==='app_kx_event_matchmaking_search_v1'){rec(name,args);return match(args,name.includes('context')?'context':'search');}
 return null;
};
qa.actor=(side='fed',role='direccion')=>{
 closeModal();clearPersonalWorkspaceNavigation();setAppHtml('<main id="main-view"><div>DEMO · '+side+'</div></main>');
 const u=side==='fed'?I.federation_user:side==='north'?I.club_north_manager:side==='south'?I.club_south_manager:side==='owner'?owner:side==='official'?officialUser:side==='athlete_a'?I.athlete_a_user:side==='athlete_b'?I.athlete_b_user:I.outsider_user;
 const club=side==='north'?I.club_north:side==='south'?I.club_south:side==='outsider'?I.outsider_club:null;
 state.session={id:u,scope:club?'club':'kombax',rol:club?role:'global',...(side==='owner'?{platform_level:'owner'}:{}),...(club?{club_id:club,club:{nombre:'DEMO Club '+side}}:{})};
 client.session={user:{id:u},access_token:'DEMO-'+u};
 if(side==='official')setPersonalWorkspaceNavigation({profileId:officialProfile,profileType:'profesional',name:'DEMO Árbitro',verified:true});
 if(side.startsWith('athlete_'))setPersonalWorkspaceNavigation({profileId:I[side+'_profile'],profileType:'competidor',name:'DEMO Competidor',verified:true});
 if(side==='fed')setPersonalWorkspaceNavigation({profileId:I.federation_profile,profileType:'federacion',name:'DEMO Federación',verified:true});
};
qa.create=async()=>{qa.actor('fed');await renderMyEventsCenter();};
qa.preview=async()=>{qa.actor('outsider');state.session=null;client.session=null;qa.publicPreview=true;try{return await renderPublicKombaxEventLanding('demo-campeonato-federativo-2027');}finally{qa.publicPreview=false;}};
qa.report=async()=>{qa.actor('fed');return renderMyEventsCenter();};
qa.coord=async side=>{qa.actor(side);const {openEventFederationCoordination}=await import('/js/modules/event-federation-coordination.js');return openEventFederationCoordination({eventId:I.event_public,subjectType:side==='fed'?'perfil_directo':'club',subjectId:side==='fed'?I.federation_profile:side==='north'?I.club_north:side==='south'?I.club_south:I.outsider_club,name:F.scenario});};
qa.holder=async ref=>{
 closeModal();clearPersonalWorkspaceNavigation();setAppHtml('<main id="main-view"><div>DEMO Competidor</div></main>');
 const u=I[ref+'_user'],profile=I[ref+'_profile'],lic=I[ref+'_license'];
 state.session={id:u,scope:'kombax',rol:'global'};client.session={user:{id:u},access_token:'DEMO-'+u};
 setPersonalWorkspaceNavigation({profileId:profile,profileType:'competidor',name:'DEMO Competidor',verified:true});
 repos.federationLicenses.self=async()=>({licenses:[{id:lic,federation_profile_id:I.federation_profile,discipline:F.discipline,category:F.category,license_number:'DEMO',season:'2027',expires_at:'2027-12-31',status:'active',verification_status:'verified'}]});
 const {renderSelfLicenses}=await import('/js/modules/federation-licenses.js');return renderSelfLicenses(profile,{onBack:()=>{}});
};
qa.publication=async side=>{qa.actor(side);const {openEventPublication}=await import('/js/modules/event-publication.js');return openEventPublication({eventId:I.event_public,subjectType:side==='owner'?'owner':'perfil_directo',subjectId:side==='owner'?owner:side==='official'?officialProfile:I.federation_profile,name:F.scenario});};
qa.seedReviewedPublication=()=>{if(qa.created?.audience!=='public'||window.sharedSqlAggregate?.event?.audience!=='public'||qa.policy?.status!=='approved'||qa.assignments.filter(x=>x.status==='accepted').length!==1||!window.sharedSqlAggregate||window.sharedSqlAggregate.event_id!==I.event_public||qa.invitations.length!==2||qa.invitations.some(i=>i.status!=='accepted'))deny('local SQL publication proof missing');qa.published=true;qa.created.estado='inscripciones_abiertas';};
qa.organizer=async()=>{qa.actor('fed');return openEvent(I.event_public,{forceRefresh:true});};
qa.registration=async side=>{qa.actor(side);const {openEventClubRegistration}=await import('/js/modules/event-club-registration.js');const club=side==='north'||side==='south',sub=club?(side==='north'?I.club_north:I.club_south):I[side+'_profile'];const u=state.session;return openEventClubRegistration({eventId:I.event_public,subjectType:club?'club':'competidor',subjectId:sub,isCurrent:()=>state.session===u});};
qa.qr=async ref=>{qa.actor(ref);const {openSportControlConsent}=await import('/js/modules/event-sport-control.js');return openSportControlConsent({event:I.event_public,registration:I[ref+'_registration'],profile:I[ref+'_profile']});};
qa.compReport=async()=>{qa.actor('fed');const {openFederatedCompetitionReport}=await import('/js/modules/federated-competition-report.js');return openFederatedCompetitionReport({eventId:I.event_public,actorType:'perfil_directo',actorId:I.federation_profile,name:F.scenario});};
qa.sports=async()=>{qa.actor('fed');const {openEventSportControl}=await import('/js/modules/event-sport-control.js');return openEventSportControl({source:'kombax_event',event:I.event_public,actorType:'perfil_directo',actorId:I.federation_profile});};
qa.matchmaking=async()=>{qa.actor('fed');const {openEventMatchmaking}=await import('/js/modules/event-matchmaking.js');return openEventMatchmaking({event:event(),actor:{type:'perfil_directo',id:I.federation_profile}});};
qa.comms=async(side='event')=>{qa.actor(side==='club'?'north':'fed');const {openEventCommunications}=await import('/js/modules/event-communications.js');return openEventCommunications({side,subjectId:side==='club'?I.club_north:side==='federation'?I.federation_profile:I.event_public,actorType:side==='club'?'club':'perfil_directo',actorId:side==='club'?I.club_north:I.federation_profile,name:F.scenario});};
qa.migration=()=>{qa.actor('fed');return openSportsMigration({context:{profileType:'federacion',profileId:I.federation_profile},eventId:I.event_public});};
await qa.create();
window.qaReady=true;
