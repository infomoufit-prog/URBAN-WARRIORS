import assert from 'node:assert/strict';
import {makeEnrollmentAgeWorkflowFixture} from './fixtures/enrollment-age-workflow-20253.mjs';
import {waitForLock} from './test-embedded-pg-helper.mjs';
if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Explicit local PostgreSQL 17 module required');
const {db,secondConnection:c2,value,C,M,A,R,G,MAN,OWNER,act,seed}=await makeEnrollmentAgeWorkflowFixture();
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
const actor2=async(a,role='authenticated')=>{await c2.query('reset role');await c2.query("select set_config('app.actor',$1,false),set_config('app.live','yes',false),set_config('app.aal','aal2',false)",[a]);await c2.query('set role '+role);};
const query2=async(sql,args)=>(await c2.query(sql,args)).rows[0].v;
const req="select public.kx_enrollment_age_manager_request_20253($1,$2,$3,$4,current_date-1,'identity_original',$5,$6,true) v";
const reqArgs=purpose=>[C,M,R,G,purpose,purpose==='existing_written'];
const approve="select public.kx_enrollment_age_owner_decide_20253($1,$2,'approve','1990-01-01','Persona DEMO','identity_original',true,true,now()+interval '20 days',true) v";
const revoke='select public.kx_enrollment_age_revoke_20253($1,$2,true) v';
const prep='select public.kx_member_sport_transition_prepare_enrollment_20253($1,$2,$3,$4,$5,1,$6,true) v';
const publish='select public.kx_member_sport_public_set_20237($1,$2,$3,$4,$5,true,true) v';
const authorize='select public.kx_enrollment_age_holder_authorize_20253($1,1,true) v';
const barrier=async(p)=>{await db.exec('reset role');eq(await waitForLock(db,c2),true);await db.exec('commit');return p;};
const denied=p=>p.then(()=>false,e=>/AGE_|MEMBER_|permission denied/.test(e.message));
const freshHolder=async()=>{await act(MAN);const pending=await value(req,reqArgs('holder_choice'));await act(A);await value(authorize,[pending.case]);await act(OWNER);return value(approve,[pending.case,2]);};
try{
 await db.exec("update kx_club_fighter_private.enrollment_age_reference_gate_20253 set enabled=true;update kx_club_fighter_private.enrollment_age_publication_gate_20253 set enabled=true;update kx_club_fighter_private.member_sport_transition_config set enabled=true;update kx_club_fighter_private.member_directory_config set enabled=true");
 // Concurrent same manager request returns one case only.
 await act(MAN);await actor2(MAN);await db.exec('begin');const first=await value(req,reqArgs('existing_written'));const pending=query2(req,reqArgs('existing_written'));eq((await barrier(pending)).case,first.case);eq(await value('select count(*)=1 from kx_club_fighter_private.enrollment_age_cases_20253'),true);
 // Withdrawal commits before Owner review: approval cannot pass stale data.
 await act(A);await actor2(OWNER);await db.exec('begin');eq(await value(revoke,[first.case,1]),true);const approveAfterWithdraw=denied(query2(approve,[first.case,1]));eq(await barrier(approveAfterWithdraw),true);
 // A second actual holder choice and independent review, then withdrawal wins before public set.
 let approved=await freshHolder();eq(approved.current,true);await act(MAN);let t=await value(prep,[C,M,G,approved.case,3,0]);eq(t.ready,true);
 await act(A);await actor2(MAN);await db.exec('begin');eq(await value(revoke,[approved.case,3]),true);const pubAfterWithdraw=denied(query2(publish,[C,M,t.candidate,1,0]));eq(await barrier(pubAfterWithdraw),true);
 eq(await value('select count(*)=0 from kx_club_fighter_private.member_directory_publications'),true);
 // Reverse race: publication can commit before withdrawal, but query-time read after both cannot return it.
 approved=await freshHolder();await act(MAN);t=await value(prep,[C,M,G,approved.case,3,1]);await actor2(A);await db.exec('begin');let pub=await value(publish,[C,M,t.candidate,2,0]);eq(pub.published,true);const withdrawAfterPub=query2(revoke,[approved.case,3]);eq(await barrier(withdrawAfterPub),true);
 await act('','anon');eq(await value('select public.kx_directory_profile_v2($1) v',[pub.slug]),null);
 // Disable source gate while approval waits: no verification can slip through, previous evidence remains revoked.
 await act(MAN);let p=await value(req,reqArgs('holder_choice'));await act(A);await value(authorize,[p.case]);await actor2(OWNER);await db.exec('reset role;begin');await db.exec('update kx_club_fighter_private.enrollment_age_reference_gate_20253 set enabled=false');const waiting=denied(query2(approve,[p.case,2]));eq(await barrier(waiting),true);
 await act(A);eq(await value(revoke,[p.case,2]),true);await db.exec("reset role;update kx_club_fighter_private.enrollment_age_reference_gate_20253 set enabled=true");
 // Disable publication gate before explicit preparation: held gate row serializes waiting request.
 approved=await freshHolder();await actor2(MAN);await db.exec('reset role;begin');await db.exec('update kx_club_fighter_private.enrollment_age_publication_gate_20253 set enabled=false');const blocked=denied(query2(prep,[C,M,G,approved.case,3,2]));eq(await barrier(blocked),true);
 await db.exec('update kx_club_fighter_private.enrollment_age_publication_gate_20253 set enabled=true');await act('','anon');eq(await value('select public.kx_directory_profile_v2($1) v',[pub.slug]),null);
 // Actual anonymous reader across an uncommitted/committed signed-source change.
 await act(MAN);t=await value(prep,[C,M,G,approved.case,3,2]);pub=await value(publish,[C,M,t.candidate,3,1]);eq(pub.published,true);
 await actor2('','anon');eq(!!await query2('select public.kx_directory_profile_v2($1) v',[pub.slug]),true);
 await db.exec("reset role;begin;update kx_enrollment_sheet_private.records set pdf_bytes=convert_to('%PDF-'||repeat('tamper',30),'UTF8') where id='"+R+"'");
 // The other read still sees the previous committed state; after commit it must not.
 eq(!!await query2('select public.kx_directory_profile_v2($1) v',[pub.slug]),true);await db.exec('commit');eq(await query2('select public.kx_directory_profile_v2($1) v',[pub.slug]),null);
 await seed();eq(await query2('select public.kx_directory_profile_v2($1) v',[pub.slug]),null);
 // A manager request must also wait for a source update then reject the changed original.
 await act(A);eq(await value(revoke,[approved.case,3]),true);
 await db.exec("reset role;begin;update kx_enrollment_sheet_private.records set pdf_bytes=convert_to('%PDF-'||repeat('tamper',30),'UTF8') where id='"+R+"'");
 await actor2(MAN);const badRequest=denied(query2(req,reqArgs('holder_choice')));eq(await barrier(badRequest),true);

 console.log('PASS',n,'PostgreSQL 17 two-session proposal, owner approval, explicit publication and withdrawal/gate races; synthetic only');
}finally{await db.close();}
