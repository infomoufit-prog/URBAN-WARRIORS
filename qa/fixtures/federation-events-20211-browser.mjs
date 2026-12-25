// Browser-local transport double for an actual UI walkthrough.
// This is NOT a SQL server nor evidence of authorization/publication in Supabase.
import {state} from '/js/core/state.js';
import {repos} from '/js/core/repositories.js';
import {backend,client} from '/js/core/backend.js';
import {setPersonalWorkspaceNavigation,clearPersonalWorkspaceNavigation} from '/js/ui/personal-navigation.js';
import {setAppHtml,closeModal} from '/js/ui/components.js';
import {renderMyEventsCenter,renderPublicKombaxEventLanding} from '/js/modules/kombax-events.js';
import {openSportsMigration} from '/js/modules/sports-migration.js';

const F=window.sharedFixture,I=F.ids;
const qa=window.qa={trace:[],created:null,invitations:[],registrations:[],controls:[],messages:[],matches:[],consents:{},seededRegistration:false};
const flags=window.UW_CONFIG.release.backendCapabilities;
for(const flag of ['eventModel20211','eventFederationCoordination','eventLicenseConsentWithdrawals','eventSportControl','eventSportControlWithdrawals','eventCommunicationsDemo','sportsMigrationDemo','eventMatchmakingDemo','eventMatchmaking'])flags[flag]=true;
window.UW_CONFIG.features.localExamples=true;
const ORGANIZERS=[{sujeto_tipo:'perfil_directo',sujeto_id:I.federation_profile,perfil_tipo:'federacion',nombre_publico:'DEMO Federación',social_profile_id:I.organization_endorsement,puede_organizar:true},
 ...['north','south'].map(n=>({sujeto_tipo:'club',sujeto_id:I['club_'+n],perfil_tipo:'club',nombre_publico:'DEMO Club '+n,social_profile_id:I['relationship_'+n],puede_organizar:true}))];
const event=()=>({id:I.event_public,nombre:F.scenario,creador_tipo:'perfil_directo',creador_perfil_directo_id:I.federation_profile,can_manage:true,estado:'borrador',visibilidad:'invitacion',participants:[],fights:[],entities:[]});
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
repos.kombaxEvents.detailBySlug=async slug=>{
 if(!qa.publicPreview||state.session||slug!=='demo-campeonato-federativo-2027'||!qa.created)deny('not in preview');
 qa.publicRead={slug,event_id:I.event_public};
 // Separate public presentation mock, NOT mutating the real draft or making participants public.
 return {...event(),slug,can_manage:false,estado:'publicado',visibilidad:'publico',publicado_en:F.event_date,fecha_inicio:F.event_date,resumen:'DEMO · vista previa local de cartelera. No constituye un evento publicado.',source_locale:'es'};
};
repos.federationLicenses.directory=async()=>[{id:I.federation_profile,nombre_publico:'DEMO Federación'}];
repos.kombaxSocial.directory=async()=>['north','south'].map(n=>({club_id:I['club_'+n],perfil_tipo:'club',nombre_publico:'DEMO Club '+n}));
client.fresh=async()=>client.session;
const own=(args)=>args.p_subject_type==='perfil_directo'?args.p_subject_id===I.federation_profile&&state.session.id===I.federation_user:state.session.club_id===args.p_subject_id&&state.session.rol==='direccion';
const rec=(name,args)=>qa.trace.push({name,action:args.p_action,actor:state.session?.id||null,event:args.p_event_id||args.p_event||args.p_subject||null,args});
function deny(msg){throw Error(msg);}
function eventModel(args){
 if(!own(args)||args.p_subject_id!==I.federation_profile)deny('wrong actor');
 if(args.p_action==='create'){
  if(args.p_event_id!==null||args.p_payload.event_class!=='federated'||args.p_payload.audience!=='selected_clubs'||args.p_payload.details.estado)deny('wrong draft');
  qa.created={event_id:I.event_public,organizer_type:'perfil_directo',organizer_id:I.federation_profile,event_class:'federated',audience:'selected_clubs',estado:'borrador',visibilidad:'invitacion',revision:1,request_key:args.p_payload.request_key};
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
 return {event_id:I.event_public,subject_type:args.p_subject_type,subject_id:args.p_subject_id,role:organizer?'organizer':'recipient',enabled:true,event_class:'federated',audience:'selected_clubs',publication_ready:false,publication_blockers:['officials_unverified','insurance_review_required','license_policy_unverified','aval_required'],can_request_aval:organizer,can_invite_club:organizer,invitations:qa.invitations.filter(x=>organizer||x.target_id===args.p_subject_id).map(x=>({...x,responsible_confirmed:x.status==='accepted',can_accept:!organizer&&x.status==='pending',can_reject:!organizer&&x.status==='pending',can_cancel:organizer,can_withdraw:!organizer})),...(receipt?{receipt}:{})};
}
// API recording and state transitions for downstream modules. A seeded roster is
// explicitly distinct from registrations resulting from the actual UI workflow.
qa.seedRoster=()=>{
 if(qa.registrations.length)deny('cannot overwrite accepted registrations');
 qa.seededRegistration=true;
 qa.registrations=F.athletes.map(a=>({id:I[a.ref+'_registration'],name:a.name,profile:I[a.ref+'_profile'],club:a.ref==='athlete_a'?I.club_north:I.club_south,license:I[a.ref+'_license'],declared_weight_kg:a.declared_weight_kg}));
};
const now=()=>F.event_date;
// Simulated fixture category policy only, not a real approved federation policy.
function roster(args){
 if(args.p_event!==I.event_public||args.p_actor_type!=='perfil_directo'||args.p_actor_id!==I.federation_profile||state.session.id!==I.federation_user)deny('sport scope');
 const rows=qa.registrations.map(a=>qa.controls.find(x=>x.id===a.id)||{id:a.id,name:a.name,category:F.category,revision:0,declared_weight_kg:a.declared_weight_kg,official_weight_kg:null,official_weighed_at:null,weight_outside:false,arrived_at:null,arrival_method:null,license_review:'pending',weight_review:'pending',document_review:'pending',incident_code:'none',decision:'pending',federation_license_ready:qa.consents[a.id]==='consented',federation_policy_ready:qa.consents[a.id]==='consented',federation_apt_ready:false});
 if(args.p_action){
  const row=rows.find(x=>x.id===args.p_registration);
  if(!row||row.revision!==args.p_expected_revision)deny('stale sport row');
  const p=args.p_payload;
  switch(args.p_action){
   case 'arrive':if(row.arrived_at||p.method!=='manual')deny('manual only');Object.assign(row,{arrived_at:now(),arrival_method:'manual'});break;
   case 'weigh':if(!row.arrived_at||row.official_weight_kg!==null)deny('arrival required');Object.assign(row,{official_weight_kg:p.weight_kg,official_weighed_at:now(),weight_outside:p.weight_kg<F.requirements.min_weight_kg||p.weight_kg>F.requirements.max_weight_kg,federation_apt_ready:row.federation_policy_ready&&p.weight_kg>=F.requirements.min_weight_kg&&p.weight_kg<=F.requirements.max_weight_kg});break;
   case 'review':if(!row.arrived_at||row.official_weight_kg===null||p.weight_review==='pass'&&row.weight_outside)deny('weigh first');Object.assign(row,p);break;
   case 'decision':if(p.decision==='apt'&&(!row.federation_policy_ready||!row.federation_apt_ready||!row.arrived_at||row.official_weight_kg===null||row.weight_outside||row.license_review!=='pass'||row.document_review!=='pass'||row.weight_review!=='pass'||row.incident_code!=='none'))deny('not ready');row.decision=p.decision;break;
   default:deny('unknown sport action');
  }
  row.revision++;qa.controls=qa.controls.filter(x=>x.id!==row.id).concat(row);
  return {ok:true,row};
 }
 return {source:'kombax_event',event_id:I.event_public,actor_type:'perfil_directo',actor_id:I.federation_profile,can_write:true,federation_required:true,classification_known:true,docs_required:true,rows,total:rows.length,has_more:false};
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
const nativeFetch=window.fetch.bind(window);
window.fetch=async(url,o={})=>{
 const endpoint=String(url).split('/').pop();
 if(!['app_kx_event_model_v1','app_kx_event_federation_coord_v1','app_kx_event_communications_demo_v1','app_kx_event_sport_roster_v1','app_kx_event_sport_control_v1','app_kx_event_matchmaking_context_v1','app_kx_event_matchmaking_search_v1','app_kx_event_matchmaking_propose_v1'].includes(endpoint))return nativeFetch(url,o);
 const args=JSON.parse(o.body);rec(endpoint,args);
 try{
  if(o.headers.Authorization!=='Bearer DEMO-'+state.session.id)deny('wrong token');
  const result=endpoint==='app_kx_event_model_v1'?eventModel(args):endpoint==='app_kx_event_federation_coord_v1'?coordination(args):endpoint.startsWith('app_kx_event_sport_')?roster(args):endpoint.startsWith('app_kx_event_matchmaking_')?match(args,endpoint.includes('context')?'context':endpoint.includes('search')?'search':'propose'):communication(args);
  return new Response(JSON.stringify(result),{status:200,headers:{'content-type':'application/json'}});
 }catch(e){return new Response(JSON.stringify({message:e.message}),{status:403,headers:{'content-type':'application/json'}});}
};
backend.globalWriteRpc=async(name,args)=>{
 rec(name,args);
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
 if(['app_kx_event_license_holder_index_v1','app_kx_event_license_consent_v1'].includes(name)){rec(name,args);return license(name,args);}
 if(name==='app_kx_event_matchmaking_context_v1'||name==='app_kx_event_matchmaking_search_v1'){rec(name,args);return match(args,name.includes('context')?'context':'search');}
 return null;
};
qa.actor=(side='fed',role='direccion')=>{
 closeModal();clearPersonalWorkspaceNavigation();setAppHtml('<main id="main-view"><div>DEMO · '+side+'</div></main>');
 const u=side==='fed'?I.federation_user:side==='north'?I.club_north_manager:side==='south'?I.club_south_manager:I.outsider_user;
 const club=side==='north'?I.club_north:side==='south'?I.club_south:side==='outsider'?I.outsider_club:null;
 state.session={id:u,scope:club?'club':'kombax',rol:club?role:'global',...(club?{club_id:club,club:{nombre:'DEMO Club '+side}}:{})};
 client.session={user:{id:u},access_token:'DEMO-'+u};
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
qa.sports=async()=>{qa.actor('fed');const {openEventSportControl}=await import('/js/modules/event-sport-control.js');return openEventSportControl({source:'kombax_event',event:I.event_public,actorType:'perfil_directo',actorId:I.federation_profile});};
qa.matchmaking=async()=>{qa.actor('fed');const {openEventMatchmaking}=await import('/js/modules/event-matchmaking.js');return openEventMatchmaking({event:event(),actor:{type:'perfil_directo',id:I.federation_profile}});};
qa.comms=async(side='event')=>{qa.actor(side==='club'?'north':'fed');const {openEventCommunications}=await import('/js/modules/event-communications.js');return openEventCommunications({side,subjectId:side==='club'?I.club_north:side==='federation'?I.federation_profile:I.event_public,actorType:side==='club'?'club':'perfil_directo',actorId:side==='club'?I.club_north:I.federation_profile,name:F.scenario});};
qa.migration=()=>{qa.actor('fed');return openSportsMigration({context:{profileType:'federacion',profileId:I.federation_profile},eventId:I.event_public});};
await qa.create();
window.qaReady=true;
