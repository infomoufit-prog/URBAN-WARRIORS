import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
const {communicationAudiences,communicationActions,communicationContent,communicationState,communicationReceipt}=await import('../web/js/core/event-communications-model.js');
const {eventCommunicationsKeys,eventCommunicationsCopy,communicationTemplates,communicationTemplate}=await import('../web/js/i18n/event-communications-copy.js');
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const scope={side:'club',subjectId:id(1),actorType:'club',actorId:id(1)};
const draft={id:id(2),audience:'club_registrants',template:'schedule',title:'DEMO schedule',body:'DEMO rehearsal',status:'draft',revision:1,created_at:'2027-01-03T10:00:00Z',approved_at:null,simulated_at:null,simulated_read_at:null,simulated_recipient_count:3,simulated_delivery_count:0,simulated_read_count:0};
const data={side:'club',subject_id:id(1),actor_type:'club',actor_id:id(1),demo:true,delivery_mode:'simulation_only',messages:[draft],receipt:null};
assert.deepEqual(communicationAudiences('club'),['club_registrants']);assert.deepEqual(communicationAudiences('federation'),['affiliated_clubs']);assert.deepEqual(communicationAudiences('event'),['event_participants','event_spectators']);assert.deepEqual(communicationAudiences('other'),[]);
assert.equal(communicationContent(draft,'club'),true);assert.equal(communicationContent(draft,'federation'),false);assert.equal(communicationContent({...draft,title:'a'},'club'),false);
assert.deepEqual(communicationActions(draft),['edit','approve','cancel']);assert.deepEqual(communicationActions({...draft,status:'approved'}),['simulate','cancel']);assert.deepEqual(communicationActions({...draft,status:'simulated',simulated_read_at:'2027-01-03T10:00:00Z'}),[]);
assert.equal(communicationState(data,scope),data);
for(const patch of [{demo:false},{delivery_mode:'real'},{subject_id:id(5)},{actor_id:id(5)},{actor_type:'perfil_directo'},{side:'event'},{messages:[draft,draft]},{messages:[{...draft,simulated_delivery_count:1}]},{messages:[{...draft,simulated_read_count:1}]},{messages:[{...draft,template:'unknown'}]}]) assert.throws(()=>communicationState({...data,...patch},scope));
const receipt={request_key:id(3),operation:'create',message_id:id(2),revision:1,demo:true};const pending={key:id(3),action:'create',payload:{},messageId:null};assert.deepEqual(communicationReceipt({...data,receipt},pending),receipt);assert.throws(()=>communicationReceipt({...data,receipt:{...receipt,demo:false}},pending));assert.throws(()=>communicationReceipt({...data,receipt:{...receipt,request_key:id(4)}},pending));
for(const locale of ['es','en','fr','de','it','pt','fil','th']){for(const key of eventCommunicationsKeys)assert.ok(eventCommunicationsCopy(key,locale),locale+':'+key);for(const tpl of communicationTemplates)assert.ok(communicationContent({audience:'club_registrants',template:tpl,...communicationTemplate(tpl,locale)},'club'),`${locale}:${tpl}`);}
console.log(`PASS DEMO communications model, exact response scope, explicit lifecycle, ${eventCommunicationsKeys.length*8} localized strings and 40 localized templates`);
