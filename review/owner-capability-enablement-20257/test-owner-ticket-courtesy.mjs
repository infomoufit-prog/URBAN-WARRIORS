import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {openIsolatedPg} from '../../scripts/test-embedded-pg-helper.mjs';
if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Requires pinned embedded PG; never remote');
const source=await fs.readFile(new URL('../../supabase/deploy/core_2027_owner_ticket_courtesy_REVIEW.sql',import.meta.url),'utf8');
const fixture=await fs.readFile(new URL('./owner-ticket-courtesy-fixture.sql.reference',import.meta.url),'utf8');
const undo=await fs.readFile(new URL('../../supabase/rollbacks/core_2027_owner_ticket_courtesy_DISABLE_REVIEW.sql',import.meta.url),'utf8');
const {db,secondConnection:other}=await openIsolatedPg({label:'kx-owner-ticket-courtesy'});
const U=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const ok=a=>{assert.ok(a);n++};const deny=async(p,re)=>{await assert.rejects(p,re);n++};
const auth=async(c,uid=U(1),aal='aal2',live=true,owner=true,admin=true,manage=true)=>c.query("select set_config('kx.uid',$1,false),set_config('kx.aal',$2,false),set_config('kx.live',$3,false),set_config('kx.owner',$4,false),set_config('kx.admin',$5,false),set_config('kx.manage',$6,false)",[uid,aal,String(live),String(owner),String(admin),String(manage)]);
const read=(c,event=U(20),type='club',subject=U(10))=>c.query('select public.app_kx_owner_ticket_courtesy_read_review($1,$2,$3) r',[type,subject,event]).then(x=>x.rows[0].r);
const decide=(c,a)=>c.query('select public.app_kx_owner_ticket_courtesy_decide_review($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) r',a).then(x=>x.rows[0].r);
const make=(x,action,req,{grant=null,start=null,end=null}={})=>[x.subject_type,x.subject_id,x.event_id,action,grant,start,end,'Cortesía Ticketing documentada QA',x.revision,U(req),true];
const hrs=h=>new Date(Date.now()+h*3600000).toISOString();
const active=(c,event)=>c.query('select kombax_commercial.event_ticketing_active_r628($1) a',[event]).then(x=>x.rows[0].a);
const prepare=(c,event,actor,req,qty=1)=>c.query("select public.app_stripe_checkout_prepare_internal_v259($1,'event_ticket',$2,$3,$4) r",[actor,event,qty,U(req)]).then(x=>x.rows[0].r);
const category=(c,event,actor,cat,req,qty=1)=>c.query('select public.app_stripe_checkout_prepare_ticket_category_r266($1,$2,$3,$4,$5) r',[actor,event,cat,qty,U(req)]).then(x=>x.rows[0].r);
const bind=(c,prep,event,actor,cat=null,qty=1)=>c.query('select public.app_kx_event_bind_attempt_mode_v1($1,$2,$3,$4,$5,$6,false) r',[prep.attempt_id,actor,event,cat,qty,'acct_FIXTURE']).then(x=>x.rows[0].r);
const attach=(c,prep,actor,expiry,session)=>c.query("select public.app_kx_event_attach_attempt_v1($1,$2,'acct_FIXTURE',false,$3,null,$4) r",[prep.attempt_id,actor,session,expiry]).then(x=>x.rows[0].r);
const configure=(c,event,req)=>c.query("select public.app_kombax_event_ticketing_mutate_r6253($1,jsonb_build_object('mode','kombax'),$2) r",[event,U(req)]).then(x=>x.rows[0].r);
const meta=()=>db.query("select p.oid::int oid,p.proacl::text acl,p.provolatile v,p.prosecdef sd from pg_proc p where p.oid in('kombax_commercial.event_ticketing_active_r628(uuid)'::regprocedure,'public.app_stripe_checkout_prepare_internal_v259(uuid,text,uuid,integer,uuid)'::regprocedure,'public.app_stripe_checkout_prepare_ticket_category_r266(uuid,uuid,uuid,integer,uuid)'::regprocedure,'public.app_kx_event_bind_attempt_mode_v1(uuid,uuid,uuid,uuid,integer,text,boolean)'::regprocedure,'public.app_kx_event_attach_attempt_v1(uuid,uuid,text,boolean,text,text,bigint)'::regprocedure,'public.app_kombax_event_commercial_status_r628(uuid)'::regprocedure,'public.app_kombax_event_ticketing_mutate_r6253(uuid,jsonb,uuid)'::regprocedure) order by p.oid").then(x=>x.rows);
try{
 await db.exec(fixture);await auth(db);await auth(other);
 for(const [id,adult] of [[1,true],[2,true],[3,true],[4,false]]){await db.query('insert into public.perfiles values($1,$2)',[U(id),adult]);await db.query('insert into auth.users values($1,$2)',[U(id),'qa'+id+'@example.invalid']);}
 await db.query("insert into public.clubes values($1,'Club QA',true,'premium'),($2,'Otra QA',true,'enterprise'),($3,'Pendiente QA',true,'club')",[U(10),U(11),U(12)]);
 await db.query("insert into public.kombax_solicitudes_alta values($1,'club',$2,'verified'),($3,'club',$4,'verified')",[U(90),U(10),U(91),U(11)]);
 await db.query("insert into kombax_commercial.plan_pricing_r64 values('premium',true,1.5),('enterprise',true,0),('club',true,1.5)");
 await db.query("insert into kombax_commercial.event_contract_documents values('ticket','v1','QA contract','Synthetic policy only','reviewed','active',true)");
 for(const [event,club,state,capacity,configured] of [[20,10,'publicado',100,false],[21,11,'publicado',100,true],[22,10,'publicado',50,false],[23,10,'publicado',100,true],[24,10,'publicado',100,true],[25,10,'publicado',10,true],[26,12,'publicado',100,false],[27,10,'cancelado',100,false],[28,10,'publicado',1001,false],[29,10,'publicado',100,true],[30,10,'publicado',100,true],[31,10,'publicado',100,true],[32,10,'publicado',100,true]]){
  await db.query("insert into public.kombax_eventos_publicos values($1,'club',$2,null,null,$3,$4,'publico',now()-interval '1 day',now()+interval '5 days',now()+interval '7 days',$5,$6,$7,2000,20,'EUR',now()-interval '1 day',now()+interval '6 days',null,$7)",[U(event),U(club),'Evento QA '+event,state,configured,configured?'kombax':'none',capacity]);
  if(event!==20)await db.query("insert into kombax_commercial.event_contract_acceptances values($1,'club',$2,'ticket','v1')",[U(event),U(club)]);
  await db.query("insert into kombax_compliance.event_profiles values($1,'complete','normal','QA cancellation','QA refund',true,true,false,null,false,null)",[U(event)]);
 }
 await db.query("insert into kx_free_event_private.settings values($1,true)",[U(22)]);
 await db.query("insert into kx_free_event_private.admissions values($1,'active')",[U(22)]);
 await db.query("insert into kombax_payments.connected_accounts values($1,'club',$2,'active',false,false,true,'direct','acct_FIXTURE'),($3,'club',$4,'active',true,true,true,'direct','acct_FIXTURE')",[U(80),U(10),U(81),U(11)]);
 await db.query("insert into kombax_commercial.service_access(subject_type,subject_id,service_code,status) values('event',$1,'events_ticketing','active')",[U(23)]);
 await db.query("insert into kombax_commercial.entitlements_r64(subject_type,subject_id,entitlement_code,status,scope_id) values('event',$1,'EVENT_TICKETING','active',$1)",[U(24)]);
 await db.query("insert into public.kombax_event_ticket_categories_r265 values($1,$2,true,true,3500,20,'QA VIP','gold','A','None','Synthetic')",[U(70),U(20)]);
 let m=await meta();eq(await active(db,U(20)),false);for(const id of [21,23,24])eq(await active(db,U(id)),true);
 await db.exec(source);eq(await meta(),m);
 eq((await db.query("select has_function_privilege('authenticated','public.app_kx_owner_ticket_courtesy_read_review(text,uuid,uuid)','execute') a,has_function_privilege('anon','public.app_kx_owner_ticket_courtesy_read_review(text,uuid,uuid)','execute') b,has_schema_privilege('authenticated','kx_owner_ticket_courtesy_review','usage') c,has_function_privilege('authenticated','public.app_stripe_checkout_prepare_internal_v259(uuid,text,uuid,integer,uuid)','execute') d,has_function_privilege('service_role','public.app_stripe_checkout_prepare_internal_v259(uuid,text,uuid,integer,uuid)','execute') e")).rows[0],{a:true,b:false,c:false,d:false,e:true});
 await db.exec('set role authenticated');await other.query('set role authenticated');
 await auth(db,U(2),'aal2',true,false,true);await deny(read(db),/OWNER_AAL2_REQUIRED/);await auth(db,U(1),'aal1');await deny(read(db),/OWNER_AAL2_REQUIRED/);await auth(db,U(1),'aal2',false);await deny(read(db),/OWNER_AAL2_REQUIRED/);await auth(db);await auth(other);
 await deny(read(db,U(20),'club',U(11)),/TICKET_COURTESY_SCOPE/);
 let a=await read(db);eq(a.gate_enabled,false);eq(a.eligible,true);eq(a.courtesy_activation_charge_minor,0);eq(a.checkout_tested,false);eq(a.contracts_ready,false);eq(a.connected_ready,false);
 await deny(decide(db,make(a,'grant',500,{start:hrs(0),end:hrs(48)})),/TICKET_COURTESY_REVIEW_OFF/);
 await db.exec('reset role');await db.exec('update kx_owner_ticket_courtesy_review.gate set enabled=true where singleton');await db.exec('set role authenticated');
 a=await read(db);
 for(const event of [21,23,24,27,28]){const x=await read(db,U(event),'club',event===21?U(11):U(10));eq(x.eligible,false);await deny(decide(db,make(x,'grant',600+event,{start:hrs(0),end:hrs(48)})),/TICKET_COURTESY_INELIGIBLE_OR_PERIOD/);}
 const free=await read(db,U(22));eq(free.free_admission_conflict,true);await deny(decide(db,make(free,'grant',501,{start:hrs(0),end:hrs(48)})),/TICKET_COURTESY_INELIGIBLE_OR_PERIOD/);
 const unverified=await read(db,U(26),'club',U(12));eq(unverified.organizer_verified,false);await deny(decide(db,make(unverified,'grant',502,{start:hrs(0),end:hrs(48)})),/TICKET_COURTESY_INELIGIBLE_OR_PERIOD/);
 await deny(decide(db,make({...a,revision:'stale'},'grant',503,{start:hrs(0),end:hrs(48)})),/TICKET_COURTESY_STALE/);
 await deny(decide(db,make(a,'grant',504,{start:hrs(0),end:hrs(24*10)})),/TICKET_COURTESY_INELIGIBLE_OR_PERIOD/);
 const grantArgs=make(a,'grant',505,{start:hrs(0),end:hrs(48)}),pair=await Promise.all([decide(db,grantArgs),decide(other,grantArgs)]);
 eq(pair.map(x=>x.reused).sort(),[false,true]);eq(pair[0].courtesy_current,true);eq(pair[0].effective_commercial_access,true);eq(pair[0].charge_performed,false);eq(pair[0].checkout_tested,false);eq(pair[0].ticketing_configured,false);
 await deny(decide(db,[...grantArgs.slice(0,7),'Changed reason QA',...grantArgs.slice(8)]),/TICKET_COURTESY_REQUEST_CONFLICT/);
 let fresh=await read(db);await deny(decide(db,make(fresh,'grant',506,{start:hrs(0),end:hrs(24)})),/TICKET_COURTESY_OVERLAP/);
 await deny(configure(db,U(20),507),/EVENT_TICKETING_CONTRACTS_REQUIRED/);
 await db.exec('reset role');await db.query("insert into kombax_commercial.event_contract_acceptances values($1,'club',$2,'ticket','v1')",[U(20),U(10)]);
 await db.query("update kombax_compliance.event_profiles set compliance_status='pending' where event_id=$1",[U(20)]);await db.exec('set role authenticated');
 await deny(configure(db,U(20),508),/EVENT_COMPLIANCE_REQUIRED/);await db.exec('reset role');await db.query("update kombax_compliance.event_profiles set compliance_status='complete' where event_id=$1",[U(20)]);await db.exec('set role authenticated');
 const configured=await configure(db,U(20),509);eq(configured.ok,true);eq(configured.commercial.events_ticketing.courtesy_active,true);eq(configured.commercial.events_ticketing.courtesy_activation_charge_minor,0);
 await db.exec('reset role');await other.query('reset role');await db.exec('set role service_role');
 await deny(prepare(db,U(20),U(3),510),/EVENT_SELLER_STRIPE_NOT_READY/);
 await deny(prepare(db,U(20),U(4),511),/KOMBAX_PURCHASE_ADULT_REQUIRED/);
 await db.exec('reset role');await db.query("update kombax_payments.connected_accounts set charges_enabled=true,payouts_enabled=true where subject_id=$1",[U(10)]);
 await db.query("update kombax_compliance.event_profiles set compliance_status='pending' where event_id=$1",[U(20)]);await db.exec('set role service_role');
 await deny(prepare(db,U(20),U(3),512),/EVENT_COMPLIANCE_REQUIRED/);await db.exec('reset role');await db.query("update kombax_compliance.event_profiles set compliance_status='complete' where event_id=$1",[U(20)]);await db.exec('set role service_role');
 const p1=await prepare(db,U(20),U(3),513,1);eq(p1.amount_minor,2000);eq(p1.platform_fee_minor,40);eq(p1.kind,'event_ticket');
 const b1=await bind(db,p1,U(20),U(3));eq(b1.session_id,null);eq(await attach(db,p1,U(3),b1.expires_at,'cs_test_QA_1'),true);
 const p2=await category(db,U(20),U(3),U(70),514,2);eq(p2.amount_minor,7000);eq(p2.ticket_category_id,U(70));eq(p2.ticket_quantity,2);const b2=await bind(db,p2,U(20),U(3),U(70),2);eq(b2.session_id,null);
 await db.exec('reset role');eq((await db.query("select count(*)::int n from kx_owner_ticket_courtesy_review.attempts where event_id=$1",[U(20)])).rows[0].n,2);
 await db.exec('set role authenticated');let rev=await read(db);eq(rev.pending_courtesy_reservations,2);eq(rev.delivered_courtesy_sessions,1);const grant=rev.courtesies[0].id;
 let removed=await decide(db,make(rev,'revoke',515,{grant}));eq(removed.effective_commercial_access,false);eq(removed.existing_sessions_cancelled,false);eq(removed.ticketing_configured,true);
 await db.exec('reset role');await db.exec('set role service_role');await deny(prepare(db,U(20),U(3),516),/TICKET_COURTESY_EXPIRED_OR_REVOKED/);
 await deny(bind(db,p2,U(20),U(3),U(70),2),/TICKET_COURTESY_EXPIRED_OR_REVOKED/);
 eq(await attach(db,p2,U(3),b2.expires_at,'cs_test_QA_2'),false); // Record externally existing bound session but Edge must suppress URL.
 eq(await attach(db,p1,U(3),b1.expires_at,'cs_test_QA_1'),false);
 await db.exec('reset role');
 eq((await db.query("select delivery_allowed from kx_owner_ticket_courtesy_review.attempts where attempt_id=$1",[p2.attempt_id])).rows[0].delivery_allowed,false);
 eq((await db.query("select status,stripe_checkout_session_id from kombax_payments.payment_attempts where id=$1",[p1.attempt_id])).rows[0],{status:'checkout_created',stripe_checkout_session_id:'cs_test_QA_1'});
 eq((await db.query("select status,stripe_checkout_session_id from kombax_payments.payment_attempts where id=$1",[p2.attempt_id])).rows[0],{status:'checkout_created',stripe_checkout_session_id:'cs_test_QA_2'});
 eq((await db.query("select count(*)::int n from kombax_payments.event_ticket_orders where status='paid'")).rows[0].n,0);
 // Existing paid/plan/independent path still works unchanged, no courtesy authorization rows.
 await db.exec('set role service_role');for(const id of [21,23,24]){const p=await prepare(db,U(id),U(3),700+id);eq(p.amount_minor,2000);const b=await bind(db,p,U(id),U(3));eq(await attach(db,p,U(3),b.expires_at,'cs_test_LEGACY_'+id),true);}
 await db.exec('reset role');eq((await db.query("select count(*)::int n from kx_owner_ticket_courtesy_review.attempts")).rows[0].n,2);
 // Near expiry: commercial activation exists but cannot authorize a 35-minute checkout lease.
 await db.exec('set role authenticated');let near=await read(db,U(29));near=await decide(db,make(near,'grant',520,{start:hrs(0),end:hrs(0.3)}));eq(near.courtesy_current,true);
 await db.exec('reset role');await db.exec('set role service_role');await deny(prepare(db,U(29),U(3),521),/TICKET_COURTESY_RESERVATION_TOO_CLOSE/);
 await db.exec('reset role');await db.exec('set role authenticated');let exp=await read(db,U(30));exp=await decide(db,make(exp,'grant',522,{start:hrs(0),end:hrs(48)}));
 await db.exec('reset role');await db.query("update kx_owner_ticket_courtesy_review.grants set starts_at=now()-interval '2 days',ends_at=now()-interval '1 day' where id=$1",[exp.courtesies[0].id]);eq(await active(db,U(30)),false);
 await db.exec('set role service_role');await deny(prepare(db,U(30),U(3),523),/TICKET_COURTESY_EXPIRED_OR_REVOKED/);
 await db.exec('reset role');await db.exec('set role authenticated');let cap=await read(db,U(31));cap=await decide(db,make(cap,'grant',524,{start:hrs(0),end:hrs(48)}));eq(cap.courtesy_current,true);
 await db.exec('reset role');await db.query("update public.kombax_eventos_publicos set ticket_capacity=101 where id=$1",[U(31)]);eq(await active(db,U(31)),false);
 await db.query("update public.kombax_eventos_publicos set ticket_capacity=100 where id=$1",[U(31)]);eq(await active(db,U(31)),true);
 // Concurrency: same-event preparation and Owner revoke serialize; new reservation makes stale preview deny.
 await db.exec('set role authenticated');let race=await read(db,U(32));race=await decide(db,make(race,'grant',525,{start:hrs(0),end:hrs(48)}));
 await other.query('set role authenticated');const raceGrant=race.courtesies[0].id,oldRevoke=make(race,'revoke',526,{grant:raceGrant});
 await db.exec('reset role');await db.exec('set role service_role');await db.exec('begin');const reserved=await prepare(db,U(32),U(3),527);
 let waited=false;const concurrently=decide(other,oldRevoke).then(v=>({v}),e=>({e})).then(x=>{waited=true;return x;});await new Promise(r=>setTimeout(r,150));eq(waited,false);await db.exec('commit');const outcome=await concurrently;ok(outcome.e?.message.includes('TICKET_COURTESY_STALE'));
 await db.exec('reset role');await db.exec('set role authenticated');let r2=await read(db,U(32));eq(r2.pending_courtesy_reservations,1);r2=await decide(db,make(r2,'revoke',528,{grant:raceGrant}));eq(r2.courtesy_current,false);
 await db.exec('reset role');await db.exec('set role service_role');await deny(bind(db,reserved,U(32),U(3)),/TICKET_COURTESY_EXPIRED_OR_REVOKED/);
 await db.exec('reset role');await other.query('reset role');
 eq((await db.query('select count(*)::int n from kombax_commercial.service_access')).rows[0].n,1);
 eq((await db.query('select count(*)::int n from kombax_commercial.entitlements_r64')).rows[0].n,1);
 eq((await db.query("select count(*)::int n from kx_free_event_private.admissions where status='active'")).rows[0].n,1);
 eq((await db.query("select count(*)::int n from kombax_payments.event_ticket_orders where status='paid'")).rows[0].n,0);
 await db.exec('begin');await db.exec('select enabled from kx_owner_ticket_courtesy_review.gate where singleton for share');
 let waiting=false;const disabling=other.query(undo).then(()=>{waiting=true;});await new Promise(r=>setTimeout(r,150));eq(waiting,false);await db.exec('commit');await disabling;eq(waiting,true);eq(await active(db,U(31)),false);for(const id of [21,23,24])eq(await active(db,U(id)),true);
 console.log('PASS '+n+' native exact temporary Ticketing courtesy, actual configure/prepare/category/bind/attach guards, legal/free/legacy scope, no provider calls, races');
}finally{await db.close()}
