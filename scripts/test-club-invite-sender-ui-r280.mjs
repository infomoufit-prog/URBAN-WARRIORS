import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const makeStorage=()=>({getItem:()=>null,setItem:()=>{},removeItem:()=>{}});
Object.defineProperty(globalThis,'localStorage',{value:makeStorage(),configurable:true});
Object.defineProperty(globalThis,'sessionStorage',{value:makeStorage(),configurable:true});
// A browser Window implements EventTarget. Preserve the real account-context lifecycle in this isolated fixture.
globalThis.window=Object.assign(new EventTarget(),{UW_CONFIG:{supabase:{url:'https://auth-test.invalid',anonKey:'qa-only'}}});
globalThis.fetch=async()=>{throw new Error('No external network allowed in this test')};
window.UW_CONFIG.release={backendCapabilities:{studentInvites:true}};
const {state}=await import('../web/js/core/state.js');state.session={id:'fixture',club_id:'club-fixture',rol:'direccion'};
const {memberInviteEmailFields,validateSenderEmail,studentInvitesPanel,studentMailFeedback}=await import('../web/js/modules/student-invites-admin.js');
const fake={email:'minor@fixture-kombax-mail.com',kombax_acceso_email:'unverified@fixture-kombax-mail.com'};
const tutor=memberInviteEmailFields(fake,true);
assert.equal(tutor[0].value,'');assert.equal(tutor[1].value,false);assert.equal(tutor[1].required,true);
assert.throws(()=>validateSenderEmail({email:'qa@fixture-kombax-mail.com',confirmed_tutor:false},true),/STUDENT_INVITE_TUTOR_REQUIRED/);
assert.equal(validateSenderEmail({email:' QA@FIXTURE-KOMBAX-MAIL.COM ',confirmed_tutor:true},true),'qa@fixture-kombax-mail.com');
assert.equal(memberInviteEmailFields(fake,false)[0].value,fake.kombax_acceso_email);
const statuses=['pending','sent','accepted','expired'];
const model={available:true,rows:statuses.map((status,id)=>({id:String(id),email:'qa@fixture-kombax-mail.com',status,expires_at:id===3?'2000-01-01':'2099-12-01'}))};
const body=studentInvitesPanel(model);
for(const label of ['Pendiente de envío','Enviada · sin aceptar','Aceptada','Caducada'])assert.ok(body.includes(label));
for(const [id,present] of [['0',true],['1',true],['2',false],['3',false]])assert.equal(body.includes('data-student-mail="'+id+'"'),present);
assert.match(body,/data-student-renew="3"/);
const refused=studentInvitesPanel({available:true,rows:[{...model.rows[0],status:'pending',delivery_status:'failed'}]});
assert.match(refused,/Email rejected|Correo rechazado/);assert.doesNotMatch(refused,/Pendiente de envío/);
const teamView=await readFile(new URL('../web/js/modules/admin.js',import.meta.url),'utf8');
assert.ok(teamView.includes("r.email_estado==='error'?inviteCopy('deliveryError')"));
const uncertain=studentInvitesPanel({available:true,rows:[{...model.rows[0],delivery_status:'unconfirmed'}]});
assert.match(uncertain,/Envío sin confirmar/);assert.doesNotMatch(uncertain,/data-student-mail=/);
assert.equal(studentMailFeedback({ok:true,status:'sent',provider_accepted:true,tracking_recorded:false}).uncertain,true);
assert.match(studentMailFeedback({ok:true,status:'already_sent',deduped:true}).text,/no se envi/i);
assert.equal(studentMailFeedback({ok:false}).accepted,false);
const newer={...model,canRevoke:true,rows:[...model.rows,{id:'4',status:'revoked',email:'qa@fixture-kombax-mail.com',expires_at:'2099-12-01'}]};
const actions=studentInvitesPanel(newer);
for(const [id,present] of [['0',true],['1',true],['2',false],['3',false],['4',false]])assert.equal(actions.includes('data-student-revoke="'+id+'"'),present);
assert.match(actions,/Revocada|Revoked/);assert.match(actions,/data-student-renew="4"/);assert.doesNotMatch(actions,/data-student-(?:mail|copy)="4"/);
assert.doesNotMatch(studentInvitesPanel({...newer,canRevoke:false}),/data-student-revoke=/);
assert.match(studentInvitesPanel({...newer,canRevoke:true,rows:[{...newer.rows[0],delivery_status:'unconfirmed'}]}),/data-student-revoke=/);
state.session.support_mode=true;assert.equal(studentInvitesPanel(newer),'');state.session.support_mode=false;
state.session.rol='monitor';assert.equal(studentInvitesPanel(model),'');
const config=await readFile(new URL('../supabase/config.toml',import.meta.url),'utf8');
assert.match(config,/\[auth\.email\]\s*\notp_length = 6/);
assert.match(config,/\[auth\.email\.template\.recovery\][\s\S]*recovery_otp_20073\.html/);
const recovery=await readFile(new URL('../web/js/modules/auth-recovery.js',import.meta.url),'utf8');
assert.match(recovery,/pattern='\[0-9\]\{6\}'/);assert.match(recovery,/autocomplete='one-time-code'/);
assert.doesNotMatch(recovery,/name:'token'.+maxLength:6/);
console.log('PASS seguimiento, tutor, estado de correo y recuperacion local de 6 digitos.');

state.session.rol='direccion';
const {setLocale}=await import('../web/js/i18n/index.js');const {studentInviteCopy}=await import('../web/js/i18n/student-invite-copy.js');
for(const locale of ['es','en','fr','pt','it','de','th','fil']){
 setLocale(locale,{persist:false});const r={id:'legacy',email:'student@example.com',status:'pending',expires_at:'2099-12-01',delivery_status:'not_sent'},html=studentInvitesPanel({available:true,canRevoke:true,rows:[r]});
 assert.ok(html.includes(studentInviteCopy('historyBlockedReserved')),locale);assert.ok(html.includes(studentInviteCopy('historyStudentFix')),locale);assert.ok(!html.includes(studentInviteCopy('deliveryRejected')),locale);assert.ok(!html.includes(r.email),locale);assert.match(html,/data-student-revoke="legacy"/);assert.doesNotMatch(html,/data-student-(?:mail|copy|renew)="legacy"/);
 assert.doesNotMatch(studentInvitesPanel({available:true,canRevoke:false,rows:[r]}),/data-student-revoke=/);
 const revoked=studentInvitesPanel({available:true,canRevoke:true,rows:[{...r,status:'revoked'}]});assert.ok(revoked.includes(studentInviteCopy('historyNewReal')),locale);assert.doesNotMatch(revoked,/data-student-(?:mail|copy|revoke)=/);
 assert.equal(memberInviteEmailFields({email:r.email},false)[0].value,'');
}
const fedView=await readFile(new URL('../web/js/modules/federation-licenses.js',import.meta.url),'utf8');for(const code of [teamView,fedView]){assert.match(code,/invitationHistoryRecipient\(r\)|invitationHistoryRecipient\(i\)/);assert.match(code,/historyTeamFix/);assert.match(code,/historyNewReal/);}
console.log('PASS legacy history in 8 locales, masked recipient, no invented rejection, revocation only through available RPC, corrected renewal');
