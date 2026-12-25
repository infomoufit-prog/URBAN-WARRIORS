import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {eventOrganizerScope} from '../web/js/core/event-creation-model.js';
const code=readFileSync('web/js/modules/kombax-events.js','utf8');
const selector=code.slice(code.indexOf('function eligibleOrganizerContexts'),code.indexOf('const DEMO_EVENT_SLUG'));
const sandbox={eventOrganizerScope,state:{session:{id:'qa',rol:'direccion',club_id:null}},direct:null,sameId:(a,b)=>a&&b&&String(a)===String(b),organizerContexts:[
 {sujeto_tipo:'club',sujeto_id:'a',social_profile_id:'sa',puede_organizar:true},
 {sujeto_tipo:'club',sujeto_id:'b',social_profile_id:'sb',puede_organizar:true},
 {sujeto_tipo:'perfil_directo',sujeto_id:'p',social_profile_id:'sp',puede_organizar:true},
 {sujeto_tipo:'perfil_directo',sujeto_id:'q',social_profile_id:'sq',puede_organizar:true}
]};
sandbox.usageWorkspaceContext=()=>({profileId:sandbox.direct});
vm.createContext(sandbox);vm.runInContext(selector,sandbox);
const event={creador_tipo:'club',entities:[{social_profile_id:'sb',estado:'aceptada',puede_gestionar:true},{social_profile_id:'sp',estado:'pendiente',puede_gestionar:true}]};
sandbox.state.session.club_id='a';assert.equal(sandbox.organizerContextForEvent(event),null);assert.equal(sandbox.organizerContextForEvent()?.sujeto_id,'a');
sandbox.state.session.club_id='b';assert.equal(sandbox.organizerContextForEvent(event)?.sujeto_id,'b');
sandbox.state.session.club_id=null;sandbox.direct='p';assert.equal(sandbox.organizerContextForEvent(event),null);event.entities[1].estado='aceptada';assert.equal(sandbox.organizerContextForEvent(event)?.sujeto_id,'p');
sandbox.direct='q';assert.equal(sandbox.organizerContextForEvent(event),null);sandbox.direct=null;assert.equal(sandbox.organizerContextForEvent(),null);sandbox.state.session.club_id='a';sandbox.state.session.rol='alumno';assert.equal(sandbox.organizerContextForEvent(),null);
assert.match(code,/stillLifecycleContext\(editorContext\)/);
assert.match(code,/data-kx-event-visual/);assert.match(code,/year:'numeric'/);
assert.match(readFileSync('web/css/kombax-events.css','utf8'),/data-kx-event-visual="poster"[\s\S]*object-fit:contain!important/);
console.log('PASS real frontend organizer selector extracted: exact club/direct identity, pending invitation, no arbitrary fallback, context lock, poster and year checks');
