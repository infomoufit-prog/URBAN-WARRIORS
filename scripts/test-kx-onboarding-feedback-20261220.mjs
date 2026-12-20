import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const admin=readFileSync('web/js/modules/student-invites-admin.js','utf8');
const start=admin.indexOf('export function studentMailFeedback(');
const end=admin.indexOf('async function send(',start);
assert(start>=0&&end>start,'student feedback function exists');
const sandbox={};
vm.runInNewContext(admin.slice(start,end).replace('export function','function')+'\nthis.feedback=studentMailFeedback;',sandbox);
const feedback=sandbox.feedback;
const cases=[
 ['email_not_configured',false],['tracking_not_configured',false],['tracking_unavailable',true],
 ['web_not_configured',false],['backend_not_configured',false],['delivery_unconfirmed',true],
 ['invite_expired',false],['invite_not_pending',false],['retry_requires_confirmation',false],
 ['resend_too_soon',false],['email_send_failed',false],['invite_not_authorized',false]
];
for(const [code,uncertain] of cases){
 const result=feedback(null,{status:503,message:'EDGE_FUNCTION_ERROR · '+code+' · PRIVATE_DETAIL'});
 assert.equal(result.accepted,false);assert.equal(result.uncertain,uncertain);assert(!result.text.includes('PRIVATE_DETAIL'));
 assert.equal(feedback({ok:false,error:code}).text,result.text);
}
assert.equal(feedback({ok:true,status:'sent',tracking_recorded:false}).uncertain,true);
assert.equal(feedback({ok:true,status:'already_sent'}).accepted,true);
assert.equal(feedback({ok:true,status:'sent'}).uncertain,false);
assert.equal(feedback(null,{message:'unknown PRIVATE_DETAIL'}).uncertain,true);
assert(!feedback(null,{message:'unknown PRIVATE_DETAIL'}).text.includes('PRIVATE_DETAIL'));
assert(admin.includes('catch(error){return studentMailFeedback(null,error)}'));
const group=readFileSync('web/js/modules/groups-members.js','utf8');
const a=group.indexOf('const activationStatus=(p)=>{'),b=group.indexOf('const col=(g)=>',a);
assert(a>=0&&b>a);
const ctx={esc:s=>String(s)};vm.runInNewContext(group.slice(a,b)+'\nthis.label=activationStatus;',ctx);
assert.equal(ctx.label({estado:'enviada',kombax_activacion_estado:'activa'}),'');
for(const [status,label] of Object.entries({activa:'Acceso activo',pendiente_email:'Pendiente de correo de acceso',pendiente_alta:'Pendiente de alta en KOMBAX',invitacion_pendiente:'Invitación pendiente de aceptación'})){
 assert(ctx.label({estado:'aprobada',kombax_activacion_estado:status}).includes(label));
}
assert(ctx.label({estado:'aprobada',kombax_activacion_estado:'<unsafe>'}).includes('Estado de acceso sin confirmar'));
assert(!ctx.label({estado:'aprobada',kombax_activacion_estado:'<unsafe>'}).includes('<unsafe>'));
assert(group.includes('${activationStatus(p)}${actions(p)}'));
console.log('PASS onboarding feedback and activation-status regression checks');
