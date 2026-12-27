import assert from 'node:assert/strict';
import {federationEventWorkflows as list,federationEventScope,normalizeFederationCompetitionPlan,executeFederationCompetitionDraft,openFederationEventWorkflowForm,federationEventWorkflowCopy,federationCompetitionOptions} from '../web/js/core/assist-federation-event-workflows.js';
const id=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0'), fed=id(1),actor=id(2),event=id(3),other=id(4),req=id(5);
let active=true,revision=0,writes=0,readCalls=[],permitted=true,events=[{id:event,name:'Federation Cup',status:'borrador',can_edit:true,plan:null},{id:other,name:'Other',status:'finalizado',can_edit:false,plan:null}];
const ctx={session:{id:actor,scope:'kombax'},workspace:{type:'federacion',profileId:fed,modules:['organizer_events']},tenantRef:'profile:'+fed,isCurrent:()=>active,releaseReady:()=>true,
 readRpc:async(n,a)=>{readCalls.push([n,a]);if(n==='app_kx_fed_competitions_v1')return {federation_id:fed,events:structuredClone(events)};if(n==='app_kombax_federation_team_has_capability_v200')return permitted&&a.p_capability==='federation.licenses.read';throw Error('unexpected RPC')},
 writeRpc:async(n,a)=>{writes++;assert.equal(n,'app_kx_fed_competitions_v1');assert.equal(a.p_action,'save');assert.equal(a.p_federation_id,fed);assert.equal(a.p_event_id,event);assert.equal(a.p_expected_revision,0);assert.equal(a.p_request_key,req);revision++;events[0].plan={revision,draft:a.p_payload,archived:false};return {federation_id:fed,events:structuredClone(events),request_id:req}},
 repos:{federationLicenses:{federationContext:async()=>({profile:{id:fed},kpis:{federates_active:99,clubs_active:99,licenses_pending:2,licenses_expiring:3},licenses:[{name:'PRIVATE'}]})}}};
const op=n=>list.find(x=>x.id===n), prep=(n,fields={},c=ctx)=>op(n).prepare({...c,fields});
assert.equal(federationEventScope({...ctx,tenantRef:'profile:'+other}),null);assert.equal(federationEventScope({...ctx,session:{...ctx.session,support_mode:true}}),null);
const club={...ctx,session:{id:actor,club_id:id(6),rol:'direccion'},tenantRef:'club:'+id(6),workspace:null};assert.equal(federationEventScope(club).type,'club');
await assert.rejects(prep('club.affiliations',{},ctx),/ASSIST_SCOPE/);await assert.rejects(prep('federation.licenses',{},club),/ASSIST_SCOPE/);
await assert.rejects(prep('club.registration',{}, {...club,session:{...club.session,rol:'alumno'}}),/ASSIST_SCOPE/);
await assert.rejects(prep('club.registration',{}, {...club,session:{...club.session,active_club_role:'secretaria'}}),/ASSIST_SCOPE/);
const summary=await prep('federation.summary');assert.deepEqual(summary.preview,{licenses_pending:2,licenses_expiring:3});assert.equal(summary.actionId,null);assert.ok(!JSON.stringify(summary).includes('PRIVATE'));permitted=false;await assert.rejects(prep('federation.summary'),/ASSIST_SCOPE/);permitted=true;
const handoff=await prep('federation.affiliations');assert.equal(handoff.formOnly,true);let called=false;
await openFederationEventWorkflowForm({ctx,workflowId:'federation.affiliations',prepared:handoff,load:async path=>({openFederationAffiliations:args=>{called=true;assert.equal(args.subjectId,fed);assert.equal(args.side,'federation')}})});assert.equal(called,true);
const comm=await prep('event.communications',{title:'General',body:'Draft for review'});assert.equal(comm.actionId,null);assert.equal(comm.preview.body,'Draft for review');assert.equal(writes,0);await assert.rejects(prep('event.communications',{title:'General',body:'Draft for review',send:true}),/ASSIST_FIELDS/);
const options=await federationCompetitionOptions(ctx);assert.deepEqual(options,[{id:event,label:'Federation Cup',revision:0}]);
await assert.rejects(prep('federation.competition.draft',{eventId:other,draft:{format:'bracket'}}),/ASSIST_SCOPE/);await assert.rejects(prep('federation.competition.draft',{eventId:id(99),draft:{}}),/ASSIST_SCOPE/);
assert.throws(()=>normalizeFederationCompetitionPlan({categories:[{label:'A',min_kg:80,max_kg:60}]}),/ASSIST_FIELDS/);assert.throws(()=>normalizeFederationCompetitionPlan({publish:true}),/ASSIST_FIELDS/);
const p=await prep('federation.competition.draft',{eventId:event,draft:{format:'bracket',categories:[{label:'60–70 kg',min_kg:60,max_kg:70,capacity:8}],rings:2}});
assert.equal(writes,0);assert.ok(Object.isFrozen(p.normalized.draft));assert.equal(p.preview.event,'Federation Cup');
await assert.rejects(executeFederationCompetitionDraft({ctx,prepared:p,consumeConfirmation:async()=>false,requestId:req}),/CONFIRM_REQUIRED/);assert.equal(writes,0);
active=false;await assert.rejects(executeFederationCompetitionDraft({ctx,prepared:p,consumeConfirmation:async()=>true,requestId:req}),/ASSIST_SCOPE/);active=true;
await assert.rejects(executeFederationCompetitionDraft({ctx,prepared:p,consumeConfirmation:async()=>{active=false;return true},requestId:req}),/CONTEXT_CHANGED/);active=true;assert.equal(writes,0);
const done=await executeFederationCompetitionDraft({ctx,prepared:p,consumeConfirmation:async binding=>{assert.equal(binding.normalized.eventId,event);assert.equal(binding.requestId,req);assert.deepEqual(binding.normalized.draft,p.normalized.draft);return true},requestId:req});assert.equal(done.verified,true);assert.equal(writes,1);
await assert.rejects(executeFederationCompetitionDraft({ctx,prepared:p,consumeConfirmation:async()=>true,requestId:req}),/ASSIST_STALE/);await assert.rejects(prep('federation.competition.draft',{eventId:event,draft:{format:'custom'}}),/ASSIST_FIELDS/);
for(const loc of ['es','en','fr','pt','it','de','th','fil'])for(const item of list){assert.notEqual(federationEventWorkflowCopy(item.labelKey,loc),item.labelKey);for(const field of item.fields)assert.notEqual(federationEventWorkflowCopy(field.labelKey,loc),field.labelKey);}
console.log('PASS federation / club / competitor context, restricted aggregate reading, exact event picker, draft validation, explicit proof and stale revision, canonical handoff, no writes before confirmation, 8 languages');
