const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const count=v=>Number.isSafeInteger(v)&&v>=0;
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const counts=(v,keys)=>exact(v,keys)&&keys.every(k=>count(v[k]));
const sourceNames=['registrations','institution','licences','official_weighings','sport_control','control_current','matchmaking','communications_demo'];
const statusKeys={borrador:'statusDraft',publicado:'statusPublished',inscripciones_abiertas:'statusOpen',inscripciones_cerradas:'statusClosed',proximo:'statusUpcoming',en_curso:'statusInProgress',finalizado:'statusFinished',cancelado:'statusCancelled'};
export const competitionReportEventId=v=>typeof v==='string'&&ID.test(v);
export const competitionReportStatus=v=>statusKeys[v]||'unknownState';
const bad=()=>{throw Error('KX_COMP_REPORT_UNVERIFIED');};
// Strict contract: reject unknown fields rather than ever render arbitrary DTOs.
export function competitionReportState(raw,scope,detail){
 if(!exact(raw,['report_version','event_id','actor_type','actor_id','detail','privacy','event','sources','registrations','institution','licences','official_weighings','sport_control','matchmaking','communications_demo','breakdown','snapshot_key','generated_at'])||raw.report_version!=='federated_competition_20212_v1'||raw.event_id!==scope.eventId||raw.actor_type!==scope.actorType||raw.actor_id!==scope.actorId||raw.detail!==detail||raw.privacy!=='aggregate_only'||!competitionReportEventId(raw.event_id)||!competitionReportEventId(raw.actor_id)||!['club','perfil_directo'].includes(raw.actor_type)||!date(raw.generated_at)||typeof raw.snapshot_key!=='string'||!/^[a-f0-9]{64}$/.test(raw.snapshot_key))bad();
 const e=raw.event,s=raw.sources,r=raw.registrations;
 if(!exact(e,['name','state','type','class','audience','model_revision','starts_at','ends_at','lifecycle'])||typeof e.name!=='string'||!e.name.trim()||e.name.length>500||typeof e.state!=='string'||typeof e.type!=='string'||e.class!=='federated'||!['public','selected_clubs'].includes(e.audience)||!count(e.model_revision)||e.model_revision<1||!(e.starts_at===null||date(e.starts_at))||!(e.ends_at===null||date(e.ends_at))||!(e.lifecycle===null||exact(e.lifecycle,['operation','at'])&&['retire','cancel'].includes(e.lifecycle.operation)&&date(e.lifecycle.at)))bad();
 if(!exact(s,sourceNames)||sourceNames.some(k=>typeof s[k]!=='boolean')||s.registrations!==true||s.official_weighings!==true||s.institution!==s.licences||(['cancelado','finalizado'].includes(e.state)||e.lifecycle!==null)&&s.control_current||(s.control_current&&(!s.sport_control||!s.licences))||!counts(r,['total','accepted'])||r.accepted>r.total)bad();
 for(const source of sourceNames.slice(1).filter(k=>k!=='control_current'))if((raw[source]!==null)!==s[source])bad();
 if(s.institution&&!counts(raw.institution,['aval_accepted','clubs_accepted']))bad();
 if(s.licences&&(!counts(raw.licences,['verified_consent','not_verified'])||raw.licences.verified_consent+raw.licences.not_verified!==r.accepted))bad();
 if(!counts(raw.official_weighings,['recorded','missing'])||raw.official_weighings.recorded+raw.official_weighings.missing!==r.accepted)bad();
 if(s.sport_control){const x=raw.sport_control;if(!exact(x,['arrived','apt','not_apt','pending','recorded_apt','recorded_pending'])||!['arrived','not_apt','recorded_apt','recorded_pending'].every(k=>count(x[k]))||x.arrived>r.accepted||x.recorded_apt+x.not_apt+x.recorded_pending!==r.accepted||(s.control_current?(!count(x.apt)||!count(x.pending)||x.apt+x.not_apt+x.pending!==r.accepted||x.apt>x.recorded_apt||x.apt>raw.licences.verified_consent||x.apt>raw.official_weighings.recorded||x.apt>x.arrived):x.apt!==null||x.pending!==null))bad();}
 if(s.matchmaking){const x=raw.matchmaking,terminal=['cancelado','finalizado'].includes(e.state)||e.lifecycle!==null;if(!exact(x,['recorded','current_private','not_current_private','official_results_included'])||x.official_results_included!==false||!count(x.recorded)||(terminal?x.current_private!==0||x.not_current_private!==x.recorded:s.control_current?!count(x.current_private)||!count(x.not_current_private)||x.current_private+x.not_current_private!==x.recorded:x.current_private!==null||x.not_current_private!==null))bad();}
 if(s.communications_demo){const x=raw.communications_demo;if(!exact(x,['simulated_messages','simulated_deliveries','simulated_reads','delivery_mode'])||x.delivery_mode!=='simulation_only'||!['simulated_messages','simulated_deliveries','simulated_reads'].every(k=>count(x[k]))||x.simulated_deliveries!==x.simulated_messages*3||x.simulated_reads>x.simulated_messages)bad();}
 if(detail){const b=raw.breakdown;if(!exact(b,['registrations','institution','sport_control','communications_demo'])||!counts(b.registrations,['pending','rejected','withdrawn','other'])||Object.values(b.registrations).reduce((a,c)=>a+c,0)!==r.total-r.accepted)bad();for(const k of ['institution','sport_control','communications_demo'])if((b[k]!==null)!==s[k])bad();if(s.institution&&!counts(b.institution,['pending','stale','rejected','ended']))bad();if(s.communications_demo&&!counts(b.communications_demo,['drafts','approved','cancelled']))bad();if(s.sport_control){const x=b.sport_control;if(!exact(x,['document_pass','weight_pass','incidents','audit_operations','last_operation_at'])||!['document_pass','weight_pass','incidents','audit_operations'].every(k=>count(x[k]))||['document_pass','weight_pass','incidents'].some(k=>x[k]>r.accepted)||!(x.last_operation_at===null||date(x.last_operation_at))||(x.audit_operations===0)!==(x.last_operation_at===null))bad();}}
 else if(raw.breakdown!==null)bad();
 return raw;
}
export function competitionReportGroups(data){
 const b=data.breakdown,groups=[
 {key:'registration',available:true,rows:[['total',data.registrations.total],['accepted',data.registrations.accepted],...(b?Object.entries(b.registrations):[])]},
 {key:'institution',available:data.sources.institution,rows:data.institution?[['aval',data.institution.aval_accepted],['clubs',data.institution.clubs_accepted],...(b?.institution?[['pending',b.institution.pending],['stale',b.institution.stale],['rejected',b.institution.rejected],['ended',b.institution.ended]]:[])]:[]},
 {key:'licences',available:data.sources.licences,rows:data.licences?[['verifiedConsent',data.licences.verified_consent],['notVerified',data.licences.not_verified]]:[]},
 {key:'weighings',available:true,rows:[['recorded',data.official_weighings.recorded],['missing',data.official_weighings.missing]]},
 {key:'sport',available:data.sources.sport_control,rows:data.sport_control?[['arrived',data.sport_control.arrived],['apt',data.sport_control.apt],['notApt',data.sport_control.not_apt],['pending',data.sport_control.pending],['recordedApt',data.sport_control.recorded_apt],['recordedPending',data.sport_control.recorded_pending],...(b?.sport_control?[['documents',b.sport_control.document_pass],['weights',b.sport_control.weight_pass],['incidents',b.sport_control.incidents],['operations',b.sport_control.audit_operations],['lastOperation',b.sport_control.last_operation_at]]:[])]:[]},
 {key:'matchmaking',available:data.sources.matchmaking,note:'proposalNote',rows:data.matchmaking?[['recorded',data.matchmaking.recorded],['currentPrivate',data.matchmaking.current_private],['notCurrentPrivate',data.matchmaking.not_current_private]]:[]},
 {key:'communications',available:data.sources.communications_demo,note:'demoNote',rows:data.communications_demo?[['simulatedMessages',data.communications_demo.simulated_messages],['simulatedDeliveries',data.communications_demo.simulated_deliveries],['simulatedReads',data.communications_demo.simulated_reads],...(b?.communications_demo?[['drafts',b.communications_demo.drafts],['approved',b.communications_demo.approved],['cancelled',b.communications_demo.cancelled]]:[])]:[]}
 ];return groups;
}
export function competitionReportMetrics(data){return [
 {key:'accepted',count:data.registrations.accepted,total:data.registrations.total},
 {key:'verifiedConsent',count:data.licences?.verified_consent??null,total:data.registrations.accepted},
 {key:'weighings',count:data.official_weighings.recorded,total:data.registrations.accepted},
 {key:'arrived',count:data.sport_control?.arrived??null,total:data.registrations.accepted},
 {key:'apt',count:data.sport_control?.apt??null,total:data.registrations.accepted}
 ];}
export const competitionReportMetricRatio=m=>m.count!==null&&m.total>0?Math.round(m.count/m.total*100):null;
