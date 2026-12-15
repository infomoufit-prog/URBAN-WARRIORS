import test from 'node:test';
import assert from 'node:assert/strict';
import {readPersonalStudentEntry,withoutInvitationParameters,validateStudentEntryDetails,requireInvitationAccount,registerFutureStudentInvitation} from '../web/js/core/club-invite-entry.js';

const link='https://kombax.example/?club=dojo-a&access_type=alumnos&access_code=alu-abc123def4&locale=es#entry';
const id='sample-request';
test('personal links normalize, recovery can reopen the same URL, and only invitation params are cleared',()=>{
  const entry={slug:'dojo-a',code:'ALU-ABC123DEF4'};
  assert.deepEqual(readPersonalStudentEntry(link),entry);
  assert.deepEqual(readPersonalStudentEntry(new URL(link).href),entry);
  assert.equal(readPersonalStudentEntry('https://kombax.example/?club=dojo-a&access_code=12345'),null);
  assert.equal(withoutInvitationParameters(link),'/?club=dojo-a&locale=es#entry');
});
test('unverified or other authenticated accounts cannot accept a personal invite',()=>{
  const user={id:'synthetic',email:'qa@example.invalid',email_confirmed_at:'confirmed'};
  assert.doesNotThrow(()=>requireInvitationAccount(user,' QA@Example.Invalid '));
  assert.throws(()=>requireInvitationAccount(user,'other@example.invalid'));
  assert.throws(()=>requireInvitationAccount({...user,email_confirmed_at:null},user.email));
});
test('club mismatch, expired or internally inconsistent invites are rejected',()=>{
  const info={valid:true,tipo:'alumno',club_slug:'dojo-a',vincula_ficha:false,socio_id:null};
  assert.equal(validateStudentEntryDetails(info,'dojo-a'),'future');
  assert.equal(validateStudentEntryDetails({...info,socio_id:'fake-id',vincula_ficha:true},'dojo-a'),'bound');
  assert.throws(()=>validateStudentEntryDetails(info,'dojo-b'));
  assert.throws(()=>validateStudentEntryDetails({...info,valid:false},'dojo-a'));
  assert.throws(()=>validateStudentEntryDetails({...info,vincula_ficha:true},'dojo-a'));
});
test('future invites require the server personal-registration acknowledgement, not generic signup',async()=>{
  const payload={club_slug:'dojo-a',invite_code:'ALU-ABC123DEF4'};
  let calls=0;
  const good={ok:true,operation:'cuenta.registrar',request_id:id,data:{invitation:{tipo:'alumno'}}};
  assert.deepEqual(await registerFutureStudentInvitation(async(name,args)=>{
    assert.equal(name,'app_mutate_v160');assert.deepEqual(args,{p_operation:'cuenta.registrar',p_payload:payload,p_request_id:id});calls++;return good;
  },'app_mutate_v160',payload,id),good.data);
  assert.equal(calls,1);
  await assert.rejects(registerFutureStudentInvitation(async()=>({...good,data:{}}),'app_mutate_v160',payload,id));
  await assert.rejects(registerFutureStudentInvitation(async()=>({...good,request_id:'other'}),'app_mutate_v160',payload,id));
  await assert.rejects(registerFutureStudentInvitation(async()=>{throw new Error('RPC unavailable')},'app_mutate_v160',payload,id),/unavailable/);
});
