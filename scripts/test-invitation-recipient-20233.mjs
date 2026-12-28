import assert from 'node:assert/strict';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import {invitationRecipientStatus,requireInvitationRecipient,invitationDeliveryCode,invitationHistoryRecipient} from '../web/js/core/invitation-recipient.js';
const blocked=['x@example.com','x@EXAMPLE.ORG','x@a.b.example.net','x@foo.invalid','x@foo.test','x@localhost','x@a.localhost','x@test','x@a.example','x@example.com.','x@sub.EXAMPLE.COM.','x@resend.dev','delivered@resend.dev','x@a.resend.dev'];
for(const email of blocked){assert.notEqual(invitationRecipientStatus(email),'ok');assert.throws(()=>requireInvitationRecipient(email),/INVITATION_EMAIL_RESERVED/);}
assert.equal(requireInvitationRecipient(' QA@fixture-kombax-mail.com '),'qa@fixture-kombax-mail.com');
assert.equal(invitationRecipientStatus('x@notexample.com'),'ok');
assert.equal(invitationRecipientStatus('x@example.com.fixture-kombax-mail.com'),'ok');
assert.throws(()=>requireInvitationRecipient('x@bad'),/INVALID_EMAIL/);
assert.equal(invitationDeliveryCode({message:'email_recipient_rejected · private'}),'email_recipient_rejected');
assert.equal(invitationDeliveryCode({message:'arbitrary private error'}),'delivery_unconfirmed');

for(const address of blocked){const row={status:'pending',email:address,expires_at:'2099-12-01'};const state=invitationHistoryRecipient(row);assert.equal(state.blocked,true);assert.equal(state.live,true);assert.equal(state.canDeliver,false);assert.equal(state.labelKey,'historyBlockedReserved');assert.equal(row.status,'pending');}
assert.deepEqual(invitationHistoryRecipient({estado:'pendiente',email:'broken',expira_en:'2099-12-01'}),{kind:'invalid',blocked:true,live:true,expired:false,canDeliver:false,labelKey:'historyBlockedInvalid'});
assert.equal(invitationHistoryRecipient({status:'accepted',email:'qa@example.com',expires_at:'2099-12-01'}).blocked,false);
assert.equal(invitationHistoryRecipient({status:'pending',email:'qa@example.com',expires_at:'2000-01-01'}).expired,true);
assert.equal(invitationHistoryRecipient({status:'pending',email:'qa@fixture-kombax-mail.com',expires_at:'2099-12-01'}).canDeliver,true);
const src=readFileSync('supabase/functions/invite-email/index.ts','utf8').replace(/^import .*edge-runtime.*;\r?\n/,'');
let handler,email,kind,provider=200,failNetwork=false,sends=0,claims=0,finishes=[],updates=[],testEnv=false,base='https://mock.invalid',web='https://mock.invalid';
const env=k=>({SUPABASE_URL:base,KOMBAX_WEB_URL:web,SUPABASE_ANON_KEY:'mock',SUPABASE_SERVICE_ROLE_KEY:'mock-service',RESEND_API_KEY:'mock',KOMBAX_INVITE_RESEND_TEST_ALLOWED:testEnv?'true':undefined}[k]);
const fetch=async(url,opts)=>{
 if(url.includes('email_payload'))return Response.json({tipo:kind,estado:'pendiente',email,club_slug:'fixture',club_nombre:'Fixture',federation_name:'Fixture',codigo:'PERSONAL',rol:'monitor',expira_en:'2099-12-01'});
 if(url.includes('invite_claim_email')){claims++;return Response.json({status:'claimed',attempt_id:'mock-attempt'});}
 if(url.includes('invite_finish_email')){finishes.push(JSON.parse(opts.body));return Response.json(true);}
 if(url.includes('email_estado')||url.includes('email_state')){updates.push(JSON.parse(opts.body));return Response.json(true);}
 if(url==='https://api.resend.com/emails'){sends++;assert.equal(JSON.parse(opts.body).to[0],email);if(failNetwork)throw Error('SECRET private provider detail');return Response.json({id:'mock-id',message:'SECRET private provider detail'}, {status:provider});}
 throw Error('Unexpected mocked route');
};
vm.runInNewContext(stripTypeScriptTypes(src),{Deno:{serve:fn=>handler=fn,env:{get:env}},fetch,Response,Request,URL,URLSearchParams,AbortSignal,console});
const send=async()=>{const r=await handler(new Request('https://mock.invalid',{method:'POST',headers:{authorization:'Bearer caller'},body:JSON.stringify({[kind==='federation_team'?'federation_invitation_id':'invitation_id']:'00000000-0000-4000-8000-000000000001'})}));const out=await r.json();assert.doesNotMatch(JSON.stringify(out),/SECRET/);return {status:r.status,...out};};
for(kind of ['alumno','equipo','federation_team'])for(email of blocked){assert.equal((await send()).error,'invite_recipient_reserved');assert.equal(sends,0);assert.equal(claims,0);assert.equal(updates.length,0);assert.equal(finishes.length,0);}
kind='alumno';email='delivered@resend.dev';testEnv=true;base='https://poggsobhtutbuagjiydc.supabase.co';web='https://kombax.es';assert.equal((await send()).error,'invite_recipient_reserved');assert.equal(sends,0);
base='http://localhost:54321';web='http://localhost:5173';testEnv=false;assert.equal((await send()).error,'invite_recipient_reserved');testEnv=true;assert.equal((await send()).ok,true);assert.equal(sends,1);assert.equal(finishes.at(-1).p_outcome,'accepted');
email='x@resend.dev';assert.equal((await send()).error,'invite_recipient_reserved');assert.equal(sends,1);
testEnv=false;base='https://mock.invalid';web='https://mock.invalid';email='qa@fixture-kombax-mail.com';provider=422;
assert.equal((await send()).error,'email_recipient_rejected');assert.equal(finishes.at(-1).p_outcome,'rejected');provider=500;
assert.equal((await send()).error,'delivery_unconfirmed');assert.equal(finishes.at(-1).p_outcome,'uncertain');
for(kind of ['equipo','federation_team']){
 provider=422;assert.equal((await send()).error,'email_recipient_rejected');assert.equal(updates.at(-1).p_error,'email_recipient_rejected');
 provider=500;assert.equal((await send()).error,'delivery_unconfirmed');assert.equal(updates.at(-1).p_error,'delivery_unconfirmed');assert.ok(['pendiente','pending'].includes(updates.at(-1).p_estado||updates.at(-1).p_status));
 failNetwork=true;assert.equal((await send()).error,'delivery_unconfirmed');assert.equal(updates.at(-1).p_error,'delivery_unconfirmed');failNetwork=false;
}
provider=200;assert.equal((await send()).ok,true);
console.log('PASS recipient syntax, 42 reserved/test routes before claim/attempt/state write, controlled official test address, permanent rejection and ambiguous network; mocked provider only');
