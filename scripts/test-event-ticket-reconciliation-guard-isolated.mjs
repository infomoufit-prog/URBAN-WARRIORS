import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const db=new PGlite(),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [buyer,seller,account,ev1,ev2,tier,o1,a1,o2,a2,o3,a3,o4,a4,clubAttempt,showAttempt,refund]=Array.from({length:17},(_,i)=>id(i+1));
let n=0;const expiry=Math.floor(Date.now()/1000)+2100;
const q=s=>db.exec(s);const ok=(v,m)=>{assert.ok(v,m);n++};const fail=async(f,re=/EVENT_|permission denied/)=>{await assert.rejects(f,re);n++};
const asRole=async role=>q('reset role;set role '+role);
const admin=async sql=>{await q('reset role');await q(sql);await q('set role service_role');};
const get=async(sql,args=[])=>{await q('reset role');const r=(await db.query(sql,args)).rows;await q('set role service_role');return r;};
try{
 await q(`create role anon;create role authenticated;create role service_role;create schema kombax_payments;
 create table public.kombax_eventos_publicos(id uuid primary key,estado text,ticket_capacity int,fecha_inicio timestamptz);
 create table public.kombax_event_ticket_categories_r265(id uuid primary key,event_id uuid,capacity int);
 create table kombax_payments.connected_accounts(id uuid primary key,subject_type text,subject_id uuid,charge_model text,stripe_account_id text);
 create table kombax_payments.event_ticket_orders(id uuid primary key,event_id uuid,buyer_user_id uuid,seller_subject_type text,seller_subject_id uuid,quantity int,ticket_category_id uuid,unit_amount_minor int,amount_total_minor int,buyer_service_fee_minor int,checkout_total_minor int,currency text,status text default 'pending_payment',stripe_checkout_session_id text,stripe_payment_intent_id text,expires_at timestamptz,paid_at timestamptz,buyer_email text,refund_state text default 'not_required',refund_reason text,refunded_at timestamptz,updated_at timestamptz);
 create table kombax_payments.payment_attempts(id uuid primary key,kind text,actor_user_id uuid,connected_account_id uuid,event_ticket_order_id uuid,order_id uuid,cuota_id uuid,amount_minor int,seller_amount_minor int,buyer_service_fee_minor int,currency text,status text default 'created',stripe_checkout_session_id text,stripe_payment_intent_id text,failure_code text,failure_message text,updated_at timestamptz,created_at timestamptz default now());
 create table kombax_payments.event_tickets(id uuid primary key default gen_random_uuid(),order_id uuid,event_id uuid,holder_user_id uuid,ticket_index int,ticket_code text, ticket_token uuid default gen_random_uuid(),status text default 'active',updated_at timestamptz,unique(order_id,ticket_index));
 create table kombax_payments.event_ticket_order_history(order_id uuid,from_status text,to_status text,source text,detail jsonb);
 create table kombax_payments.commerce_refunds_r65(id uuid,stripe_refund_id text,showcase_order_id uuid,event_ticket_order_id uuid,actor_user_id uuid,connected_account_id uuid,stripe_account_id text,stripe_payment_intent_id text,amount_requested_minor int,amount_succeeded_minor int default 0,scope text,currency text,status text);
 create table kombax_payments.webhook_events(stripe_event_id text primary key,event_type text,stripe_account_id text,livemode boolean,api_version text,payload jsonb,status text,processed_at timestamptz,error_message text);
 create table public.fixture_legacy_calls(event jsonb);create table public.fixture_delegated(event jsonb);
 insert into public.kombax_eventos_publicos values('${ev1}','publicado',20,now()+interval '10 days'),('${ev2}','publicado',2,now()+interval '10 days');
 insert into public.kombax_event_ticket_categories_r265 values('${tier}','${ev1}',20);
 insert into kombax_payments.connected_accounts values('${account}','club','${seller}','direct','acct_fixture');
 insert into kombax_payments.event_ticket_orders(id,event_id,buyer_user_id,seller_subject_type,seller_subject_id,quantity,ticket_category_id,unit_amount_minor,amount_total_minor,buyer_service_fee_minor,checkout_total_minor,currency,expires_at) values
 ('${o1}','${ev1}','${buyer}','club','${seller}',2,'${tier}',2000,4000,200,4200,'EUR',to_timestamp(${expiry})),
 ('${o2}','${ev1}','${buyer}','club','${seller}',2,null,2000,4000,200,4200,'EUR',to_timestamp(${expiry})),
 ('${o3}','${ev2}','${buyer}','club','${seller}',2,null,2000,4000,200,4200,'EUR',to_timestamp(${expiry})),
 ('${o4}','${ev2}','${buyer}','club','${seller}',2,null,2000,4000,200,4200,'EUR',to_timestamp(${expiry}));
 insert into kombax_payments.payment_attempts(id,kind,actor_user_id,connected_account_id,event_ticket_order_id,amount_minor,seller_amount_minor,buyer_service_fee_minor,currency) values
 ('${a1}','event_ticket','${buyer}','${account}','${o1}',4200,4000,200,'EUR'),('${a2}','event_ticket','${buyer}','${account}','${o2}',4200,4000,200,'EUR'),('${a3}','event_ticket','${buyer}','${account}','${o3}',4200,4000,200,'EUR'),('${a4}','event_ticket','${buyer}','${account}','${o4}',4200,4000,200,'EUR'),
 ('${clubAttempt}','club_fee','${buyer}','${account}',null,4200,4200,0,'EUR'),('${showAttempt}','showcase_order','${buyer}','${account}',null,4200,4200,0,'EUR');
 create function public.app_kx_stripe_event_stock_guarded_apply_v2(p jsonb,m boolean) returns jsonb language plpgsql security definer as $$begin insert into public.fixture_delegated values(p);return jsonb_build_object('ok',true,'delegate',true);end$$;
 `);
 // Reuse the actual R260 legacy settlement implementation from the repository. The
 // active V267 chain wraps this function. Non-settlement refund/dispute branches below
 // stand in for the existing R65 refund reconciler and isolate the new guard contract.
 await q(await readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/20260921192549_kombax_r87_active_cart_stock_reconciliation.sql',import.meta.url),'utf8'));
 await q(`create function public.app_stripe_event_apply_v267(p jsonb) returns jsonb language plpgsql security definer as $$declare v_type text:=p->>'type';v_pi text:=p#>>'{data,object,payment_intent}';r uuid;ord uuid;begin
 insert into public.fixture_legacy_calls values(p);
 if v_type='charge.refunded' then
 update kombax_payments.payment_attempts set status='refunded' where stripe_payment_intent_id=v_pi returning event_ticket_order_id into ord;
 update kombax_payments.event_ticket_orders set status='refunded',refund_state='refunded' where id=ord;
 update kombax_payments.event_tickets set status='refunded' where order_id=ord and status='active';
 elsif v_type='charge.dispute.created' then
 update kombax_payments.payment_attempts set status='disputed' where stripe_payment_intent_id=v_pi returning event_ticket_order_id into ord;
 update kombax_payments.event_ticket_orders set status='disputed' where id=ord;
 elsif v_type like 'refund.%' then
 r:=(p#>>'{data,object,metadata,kombax_refund_id}')::uuid;
 update kombax_payments.commerce_refunds_r65 set stripe_refund_id=p#>>'{data,object,id}',status=case when p#>>'{data,object,status}'='succeeded' then 'succeeded' else 'failed' end,amount_succeeded_minor=case when p#>>'{data,object,status}'='succeeded' then amount_requested_minor else 0 end where id=r;
 else return public.app_stripe_event_apply_v260(p);end if;
 return jsonb_build_object('ok',true,'legacy',true);end$$;`);
 await q(await readFile(new URL('../supabase/deploy/core_2027_event_ticket_reconciliation_guard_REVIEW.sql',import.meta.url),'utf8'));
 const bind=async(a=a1,e=ev1,category=tier,mode=false,qty=2,acct='acct_fixture',actor=buyer)=>(await db.query('select public.app_kx_event_bind_attempt_mode_v1($1,$2,$3,$4,$5,$6,$7) r',[a,actor,e,category,qty,acct,mode])).rows[0].r;
 const attach=async(a=a1,session='cs_fixture1',pi=null,mode=false,ex=expiry,acct='acct_fixture')=>(await db.query('select public.app_kx_event_attach_attempt_v1($1,$2,$3,$4,$5,$6,$7) r',[a,buyer,acct,mode,session,pi,ex])).rows[0].r;
 const apply=async(data,mode=false)=>(await db.query('select public.app_kx_event_ticket_guarded_apply_v2($1::jsonb,$2) r',[JSON.stringify(data),mode])).rows[0].r;
 const validate=(r=refund,ord=o1,mode=false,amount=2100)=>db.query('select public.app_kx_event_validate_refund_mode_v1($1,$2,$3,$4,$5,$6,$7,$8) r',[r,buyer,ord,'acct_fixture','pi_fixture1',amount,'EUR',mode]);
 const mutate=(x,f)=>{const a=structuredClone(x);f(a);return a;};
 const ck=(ev='evt_paid',attempt=a1,session='cs_fixture1',intent='pi_fixture1',cat=tier,type='checkout.session.completed',pay='paid')=>({id:ev,type,account:'acct_fixture',livemode:false,data:{object:{id:session,payment_intent:intent,amount_total:4200,currency:'eur',status:'complete',payment_status:pay,mode:'payment',expires_at:expiry,livemode:false,metadata:{attempt_id:attempt,kind:'event_ticket',...(cat?{ticket_category_id:cat}:{})}}}});
 const pi=(event='evt_pi',attempt=a1,intent='pi_fixture1',cat=tier,type='payment_intent.succeeded')=>({id:event,type,account:'acct_fixture',livemode:false,data:{object:{id:intent,amount:4200,amount_received:4200,currency:'eur',status:'succeeded',livemode:false,metadata:{attempt_id:attempt,kind:'event_ticket',...(cat?{ticket_category_id:cat}:{})}}}});
 const tickets=async(o=o1)=>(await get('select count(*)::int n from kombax_payments.event_tickets where order_id=$1',[o]))[0].n;
 const calls=async()=>(await get('select count(*)::int n from fixture_legacy_calls'))[0].n;
 const attempt=async(a=a1)=>(await get('select * from kombax_payments.payment_attempts where id=$1',[a]))[0];
 const order=async(o=o1)=>(await get('select * from kombax_payments.event_ticket_orders where id=$1',[o]))[0];
 await asRole('authenticated');await fail(()=>bind());await fail(()=>apply(ck()));await asRole('anon');await fail(()=>attach());await fail(()=>apply(ck()));
 await asRole('service_role');await fail(()=>bind(a1,ev1,tier,null));await fail(()=>bind(a1,ev2));await fail(()=>bind(a1,ev1,null));await fail(()=>bind(a1,ev1,tier,false,1));await fail(()=>bind(a1,ev1,tier,false,2,'acct_wrong'));await fail(()=>bind(a1,ev1,tier,false,2,'acct_fixture',seller));
 ok((await bind()).expires_at===expiry);ok((await bind()).ok);await fail(()=>bind(a1,ev1,tier,true));await fail(()=>attach(a1,'cs_fixture1',null,true));await fail(()=>attach(a1,'cs_fixture1',null,false,expiry+1));await fail(()=>attach(a1,'cs_fixture1','bad'));
 ok(await attach());ok((await bind()).session_id==='cs_fixture1');await fail(()=>attach(a1,'cs_wrong'));ok(await attach());await fail(()=>apply(pi()),/INTENT_NOT_ATTACHED/);
 const paid=ck();await fail(()=>apply(paid,null),/MODE_UNBOUND/);await fail(()=>apply(paid,true),/MODE_MISMATCH/);await fail(()=>apply(mutate(paid,p=>{p.livemode=true;p.data.object.livemode=true})),/MODE_MISMATCH/);await fail(()=>apply(mutate(paid,p=>p.data.object.livemode=true)),/MODE_MISMATCH/);await fail(()=>apply(mutate(paid,p=>p.account='acct_wrong')),/ACCOUNT_OR_AMOUNT/);await fail(()=>apply(mutate(paid,p=>p.data.object.amount_total=4199)),/SESSION_MISMATCH/);await fail(()=>apply(mutate(paid,p=>p.data.object.currency='usd')),/CURRENCY_MISMATCH/);await fail(()=>apply(mutate(paid,p=>p.data.object.id='cs_wrong')),/SESSION_MISMATCH/);await fail(()=>apply(mutate(paid,p=>p.data.object.expires_at++)),/SESSION_MISMATCH/);await fail(()=>apply(mutate(paid,p=>delete p.data.object.metadata.ticket_category_id)),/SESSION_MISMATCH/);await fail(()=>apply(mutate(paid,p=>p.data.object.status='open')),/PAYMENT_NOT_FINAL/);await fail(()=>apply(mutate(paid,p=>p.data.object.metadata.terminal_sale_id=id(99))),/METADATA_MISMATCH/);
 const unpaid=ck('evt_unpaid',a1,'cs_fixture1','pi_fixture1',tier,'checkout.session.completed','unpaid');ok((await apply(unpaid)).events==='awaiting_payment');ok(await tickets()===0);ok(await calls()===0);ok((await attempt()).status==='processing');ok((await order()).status==='pending_payment');ok((await apply(unpaid)).duplicate);await fail(()=>apply(mutate(unpaid,p=>p.data.object.payment_status='paid')),/EVENT_CONFLICT/);
 const asyncPaid=ck('evt_async_paid',a1,'cs_fixture1','pi_fixture1',tier,'checkout.session.async_payment_succeeded','paid');ok((await apply(asyncPaid)).ok);ok(await tickets()===2);ok(await calls()===1);ok((await attempt()).status==='succeeded');ok((await order()).status==='paid');const saved=(await get("select event_type,payload from kombax_payments.webhook_events where stripe_event_id='evt_async_paid'"))[0];assert.deepEqual(saved.payload,asyncPaid);ok(saved.event_type==='checkout.session.async_payment_succeeded');ok((await apply(asyncPaid)).duplicate);ok((await apply(pi())).events==='already_confirmed');ok(await tickets()===2);ok(await calls()===1);await fail(()=>apply(mutate(pi('evt_pi_bad'),p=>p.data.object.amount_received=4100)),/PAYMENT_NOT_FINAL/);ok(await attach());ok((await attempt()).status==='succeeded');
 const latefail=pi('evt_latefail',a1,'pi_fixture1',tier,'payment_intent.payment_failed');ok((await apply(latefail)).events==='already_final');ok((await order()).status==='paid');
 ok((await bind(a2,ev1,null)).ok);ok(await attach(a2,'cs_fixture2','pi_fixture2'));await fail(()=>apply(mutate(ck('evt_conflict',a1,'cs_fixture2','pi_fixture2',null),p=>p.data.object.metadata.attempt_id=a1)),/REFERENCE_CONFLICT/);
 const failure=ck('evt_failed',a2,'cs_fixture2','pi_fixture2',null,'checkout.session.async_payment_failed','unpaid');ok((await apply(failure)).events==='payment_not_completed');ok((await order(o2)).status==='payment_failed');ok(await tickets(o2)===0);
 ok((await apply(pi('evt_late_success',a2,'pi_fixture2',null))).ok);ok((await order(o2)).status==='paid');ok(await tickets(o2)===2);
 ok((await bind(a3,ev2,null)).ok);ok(await attach(a3,'cs_fixture3','pi_fixture3'));ok((await bind(a4,ev2,null)).ok);ok(await attach(a4,'cs_fixture4','pi_fixture4'));
 await admin(`update kombax_payments.event_ticket_orders set expires_at=now()-interval '1 minute' where id='${o4}'`);ok((await apply(pi('evt_full',a3,'pi_fixture3',null))).ok);await fail(()=>apply(pi('evt_oversold',a4,'pi_fixture4',null)),/CAPACITY_REVIEW/);ok(await tickets(o4)===0);
 await admin(`insert into kombax_payments.commerce_refunds_r65(id,stripe_refund_id,event_ticket_order_id,actor_user_id,connected_account_id,stripe_account_id,stripe_payment_intent_id,amount_requested_minor,scope,currency,status) values('${refund}','re_fixture','${o1}','${buyer}','${account}','acct_fixture','pi_fixture1',2100,'event','EUR','processing')`);
 ok((await validate()).rows[0].r);await fail(()=>validate(refund,o2));await fail(()=>validate(refund,o1,true));await fail(()=>validate(refund,o1,false,2099));
 const known={id:'evt_refund_known',type:'refund.updated',account:'acct_fixture',livemode:false,data:{object:{id:'re_fixture',payment_intent:'pi_fixture1',amount:2100,currency:'eur',status:'succeeded',metadata:{kombax_refund_id:refund}}}};await fail(()=>apply(mutate(known,p=>p.data.object.amount=2101)),/REFUND_MISMATCH/);ok((await apply(known)).ok);ok((await apply(known)).duplicate);
 const ext={id:'evt_partial_external',type:'charge.refunded',account:'acct_fixture',livemode:false,data:{object:{id:'ch_fixture',payment_intent:'pi_fixture1',amount:4200,amount_refunded:3000,currency:'eur'}}};await fail(()=>apply(mutate(ext,p=>p.data.object.amount_refunded=4201)),/REFUND_AMOUNT_MISMATCH/);ok((await apply(ext)).events==='manual_refund_review');ok((await order()).refund_state==='manual_review');const full=mutate(ext,p=>{p.id='evt_full_external';p.data.object.amount_refunded=4200});ok((await apply(full)).ok);ok((await order()).status==='refunded');ok((await get("select count(*)::int n from kombax_payments.event_tickets where order_id=$1 and status='active'",[o1]))[0].n===0);ok((await apply(pi('evt_late_after_refund'))).events==='already_reversed');
 const dispute={id:'evt_dispute',type:'charge.dispute.created',account:'acct_fixture',livemode:false,data:{object:{id:'dp_fixture',payment_intent:'pi_fixture2',amount:4200,currency:'eur'}}};ok((await apply(dispute)).ok);ok((await order(o2)).status==='disputed');ok((await get("select count(*)::int n from kombax_payments.event_tickets where order_id=$1 and status='active'",[o2]))[0].n===0);
 const club={id:'evt_club',type:'payment_intent.succeeded',livemode:true,data:{object:{metadata:{attempt_id:clubAttempt}}}};ok((await apply(club,null)).delegate);const showcase=mutate(club,x=>{x.id='evt_showcase';x.data.object.metadata.attempt_id=showAttempt});ok((await apply(showcase,null)).delegate);ok((await attempt(clubAttempt)).status==='created');ok((await attempt(showAttempt)).status==='created');await fail(()=>apply(ck('evt_unknown',id(100),'cs_unknown','pi_unknown',null)),/ATTEMPT_NOT_FOUND/);
 console.log(`PASS ${n}/${n}: Events mode, exact checkout/PI settlement, reservation, async, duplicate, refund/dispute, QR issuance, delegation; no Stripe calls.`);
}finally{await db.close();}
