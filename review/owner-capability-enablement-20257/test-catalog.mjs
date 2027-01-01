
import {catalog,describe,proposeOwnerMutation,WRITE_GATE} from './catalog.mjs';
import assert from 'node:assert/strict';
const base={verifiedServerSnapshot:true,subjectType:"club",now:100,startAt:null,endAt:null,revoked:false,origin:"included",releaseReady:true,serverContractReady:true,actorAuthorized:true,exactScope:true,prerequisitesReady:true,commercialApplicable:true};
const x=(id,p,want)=>assert.equal(describe(id,{...base,...p}).state,want);
const cases=[
["included",()=>x("events_publish",{},"included")],
["paid",()=>x("events_publish",{origin:"paid"},"paid")],
["bonus",()=>x("events_publish",{origin:"bonus",endAt:101,bonusProvenance:true},"bonus")],
["expired",()=>x("events_publish",{origin:"bonus",endAt:100,bonusProvenance:true},"not_included")],
["future",()=>x("events_publish",{origin:"bonus",startAt:101,endAt:110,bonusProvenance:true},"not_included")],
["revoked",()=>x("events_publish",{revoked:true},"not_included")],
["no permanent bonus",()=>x("events_publish",{origin:"bonus",bonusProvenance:true},"not_included")],
["no provenance",()=>x("events_publish",{origin:"bonus",endAt:101},"not_included")],
["off dominates",()=>x("fight_desk",{subjectType:"event",releaseReady:false},"not_enableable")],
["contract absent",()=>x("events_publish",{serverContractReady:false},"not_enableable")],
["scope mismatch",()=>x("events_ticketing",{},"not_enableable")],
["exact false",()=>x("events_publish",{exactScope:false},"pending_requirement")],
["role false",()=>x("events_publish",{actorAuthorized:false},"pending_requirement")],
["consent false",()=>x("sport_record_publication",{prerequisitesReady:false},"pending_requirement")],
["seller requirements",()=>x("showcase_marketplace",{subjectType:"showcase_provider",origin:"bonus",endAt:101,bonusProvenance:true,prerequisitesReady:false},"pending_requirement")],
["unknown feature",()=>x("unknown",{},"not_enableable")],
["untrusted fixture",()=>x("events_publish",{verifiedServerSnapshot:false},"not_enableable")],
["noncommercial",()=>x("internal_events",{origin:"none",commercialApplicable:false},"available_existing")],
["write deny",()=>{assert.equal(WRITE_GATE,false);for(const row of catalog)assert.equal(proposeOwnerMutation({feature:row.id,action:"grant"},{aal2:true,live:true,owner:true}).allowed,false)}],
["revoke deny",()=>{for(const row of catalog)assert.equal(proposeOwnerMutation({feature:row.id,action:"revoke"},{aal2:true,live:true,owner:true}).allowed,false)}],
["catalog unique",()=>assert.equal(new Set(catalog.map(x=>x.id)).size,catalog.length)]
];for(const [name,run] of cases){run();console.log("PASS "+name)}
console.log(cases.length+" PASS; "+catalog.length+" catalog rows; no backend runtime, no grant test");
