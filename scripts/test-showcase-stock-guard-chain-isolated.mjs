import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-stock-pg'});const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;const [buyer,buyer2,seller,account,product,variantProduct,externalProduct,untracked,digital]=[1,2,3,4,5,6,7,8,9].map(uid);let n=0,id=20;
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema kombax_payments;
 create table kombax_payments.payment_attempts(id uuid primary key,order_id uuid,kind text,actor_user_id uuid,connected_account_id uuid,amount_minor int,currency text,status text,stripe_livemode boolean,stripe_payment_intent_id text,stripe_checkout_session_id text,updated_at timestamptz,failure_code text);
 create table kombax_payments.showcase_orders(id uuid primary key,seller_provider_id uuid,buyer_user_id uuid,amount_total_minor int,currency text,status text,stripe_payment_intent_id text,updated_at timestamptz);
 create table kombax_payments.connected_accounts(id uuid,subject_type text,subject_id uuid,charge_model text,status text,charges_enabled boolean,payouts_enabled boolean,configuration_compatible boolean,stripe_account_id text);
 create table kombax_payments.showcase_order_items(id uuid primary key,order_id uuid,product_id uuid,quantity int,unit_amount_minor int,variant jsonb);
 create table kombax_payments.showcase_order_history(order_id uuid,from_status text,to_status text,source text,detail jsonb);
 create table public.kombax_showcase_elementos(id uuid primary key,marca_id uuid,estado text,commerce_enabled boolean,stock int,variantes jsonb,fulfillment text,actualizado_en timestamptz);
 create table kombax_payments.commerce_refunds_r65(id uuid,stripe_refund_id text,showcase_order_id uuid,connected_account_id uuid,stripe_account_id text,stripe_payment_intent_id text,amount_requested_minor int,scope text,currency text);
 create table kombax_payments.webhook_events(stripe_event_id text primary key,event_type text,stripe_account_id text,livemode boolean,api_version text,payload jsonb,status text,processed_at timestamptz);
 create table public.fixture_guard_calls(event jsonb);
 create function public.app_stripe_event_apply_v267(p_event jsonb) returns jsonb language plpgsql as $$declare v_id uuid;v_pi text;v_order uuid;begin
 insert into public.fixture_guard_calls values(p_event);
 v_id:=nullif(p_event#>>'{data,object,metadata,attempt_id}','')::uuid;v_pi:=p_event#>>'{data,object,payment_intent}';
 select order_id into v_order from kombax_payments.payment_attempts where id=v_id;
 if p_event->>'type' in('checkout.session.completed','checkout.session.async_payment_succeeded') and p_event#>>'{data,object,payment_status}'='paid' then
 if exists(select 1 from kombax_payments.showcase_orders where id=v_order and status='received') then
  update kombax_payments.payment_attempts set status='succeeded',stripe_payment_intent_id=v_pi where id=v_id;
  update kombax_payments.showcase_orders set status='payment_confirmed',stripe_payment_intent_id=v_pi where id=v_order;
  if p_event->>'id'<>'evt_skip_debit' then
   with ordered as(select product_id,sum(quantity)::int qty from kombax_payments.showcase_order_items where order_id=v_order group by product_id) update public.kombax_showcase_elementos e set stock=case when e.stock is null then null else greatest(0,e.stock-x.qty) end from ordered x where e.id=x.product_id;
   perform kombax_payments.apply_showcase_variant_stock_r83(v_order);
  end if;
 end if;
 end if;
 return jsonb_build_object('ok',true,'legacy',true);end$$;
 insert into kombax_payments.connected_accounts values('${account}','showcase_provider','${seller}','direct','active',true,true,true,'acct_fixture');
 insert into public.kombax_showcase_elementos values('${product}','${seller}','publicado',true,1,'[]','seller_pickup',now()),('${variantProduct}','${seller}','publicado',true,2,'[{"label":"Blue S","stock":2}]','seller_shipping',now()),('${externalProduct}','${uid(99)}','publicado',true,10,'[]','seller_pickup',now()),('${untracked}','${seller}','publicado',true,null,'[]','seller_pickup',now()),('${digital}','${seller}','publicado',true,null,'[]','digital',now());`);
 await db.exec(await readFile(new URL('../supabase/deploy/core_2027_showcase_reconciliation_guard_REVIEW.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../supabase/deploy/core_2027_showcase_stock_reservations_REVIEW.sql',import.meta.url),'utf8'));
 async function asRole(role){await db.exec('reset role;set role '+role)}
 async function admin(sql){await db.exec('reset role');await db.exec(sql);await db.exec('set role service_role')}
 async function order(prod=product,who=buyer,variant={},qty=1){const attempt=uid(++id),order=uid(++id);await db.exec('reset role');await db.query('insert into kombax_payments.showcase_orders values($1,$2,$3,1000,\'EUR\',\'received\',null,now())',[order,seller,who]);await db.query('insert into kombax_payments.payment_attempts values($1,$2,\'showcase_order\',$3,$4,1000,\'EUR\',\'created\',false,null,null,now(),null)',[attempt,order,who,account]);await db.query('insert into kombax_payments.showcase_order_items values($1,$2,$3,$4,$5,$6::jsonb)',[uid(++id),order,prod,qty,1000/qty,JSON.stringify(variant)]);await db.exec('set role service_role');return {attempt,order,who,prod,variant,qty}}
 async function reserve(o,who=o.who,items=[{product_id:o.prod,quantity:o.qty,variant:o.variant}]){return (await db.query('select public.app_kx_showcase_reserve_stock_v1($1,$2,$3::jsonb) r',[o.attempt,who,JSON.stringify(items)])).rows[0].r}
 async function begin(o,h){return (await db.query('select public.app_kx_showcase_begin_stock_checkout_v1($1,$2,$3) r',[o.attempt,o.who,h.reservation_id])).rows[0].r}
 function ev(o,h,type='checkout.session.completed',ps='paid',eventId='evt_'+o.attempt.replaceAll('-','')){return {id:eventId,type,livemode:false,account:'acct_fixture',data:{object:{id:'cs_'+o.attempt.replaceAll('-',''),payment_intent:'pi_'+o.attempt.replaceAll('-',''),payment_status:ps,status:type==='checkout.session.expired'?'expired':'complete',currency:'eur',livemode:false,amount_total:1000,metadata:{attempt_id:o.attempt,kind:'showcase_order',kx_stock_hold_id:h.reservation_id}}}}}
 async function event(p,mode=false){return (await db.query('select public.app_kx_stripe_event_stock_guarded_apply_v2($1::jsonb,$2) r',[JSON.stringify(p),mode])).rows[0].r}
 async function read(sql,params=[]){await db.exec('reset role');const r=await db.query(sql,params);await db.exec('set role service_role');return r.rows}
 const check=(v,m)=>{assert.ok(v,m);n++};const fail=async (cb,m=/SHOWCASE_STOCK_|permission denied/)=>{await assert.rejects(cb,m);n++};
 async function stock(p=product){return (await read('select stock,variantes from public.kombax_showcase_elementos where id=$1',[p]))[0]}
 async function hold(o){return (await read('select * from kombax_payments.showcase_stock_holds_v1 where attempt_id=$1',[o.attempt]))[0]}
 async function expose(o,h){const r=await begin(o,h);await admin(`update kombax_payments.payment_attempts set stripe_checkout_session_id='cs_${o.attempt.replaceAll('-','')}',status='checkout_created' where id='${o.attempt}'`);return r}
 const a=await order(),b=await order(product,buyer2);
 await asRole('authenticated');await fail(()=>reserve(a));await fail(()=>begin(a,{reservation_id:uid(999)}));await fail(()=>event({type:'account.updated'}));await asRole('anon');await fail(()=>reserve(a));await asRole('service_role');await fail(()=>reserve(a,buyer2));
 let ha;
 if(secondConnection){await secondConnection.query('set role service_role');await db.exec('begin');ha=await reserve(a);const pending=secondConnection.query('select public.app_kx_showcase_reserve_stock_v1($1,$2,$3::jsonb) r',[b.attempt,b.who,JSON.stringify([{product_id:b.prod,quantity:b.qty,variant:b.variant}])]).then(()=>false,e=>/UNAVAILABLE/.test(e.message));await db.exec('reset role');const locked=await waitForLock(db,secondConnection);await db.exec('commit');await db.exec('set role service_role');check(locked,'concurrent second buyer blocked by lock');check(await pending,'last unit not double-reserved');}else ha=await reserve(a);
 check(!!ha.reservation_id&&!ha.reused);check((await reserve(a)).reservation_id===ha.reservation_id);await fail(()=>reserve(a,a.who,[{product_id:a.prod,quantity:2,variant:{}}]),/REQUEST_CHANGED/);await fail(()=>reserve(a,a.who,[{product_id:externalProduct,quantity:1,variant:{}}]),/REQUEST_CHANGED/);await fail(()=>reserve(b),/UNAVAILABLE/);check((await stock()).stock===1,'reservation does not debit');
 await db.exec('reset role');await assert.rejects(db.exec(`update public.kombax_showcase_elementos set stock=0 where id='${product}'`),/STOCK_RESERVED/);n++;await assert.rejects(db.exec(`delete from public.kombax_showcase_elementos where id='${product}'`),/STOCK_RESERVED/);n++;await db.exec('set role service_role');
 const started=await expose(a,ha);check(started.expires_at>(Date.now()/1000)+1800);check((await begin(a,ha)).expires_at===started.expires_at);await admin(`update kombax_payments.showcase_stock_holds_v1 set expires_at=now()-interval '1 minute' where id='${ha.reservation_id}'`);await fail(()=>reserve(b),/UNAVAILABLE/);check((await hold(a)).state==='held');
 const expired=ev(a,ha,'checkout.session.expired','unpaid');await fail(()=>event({...expired,account:'wrong'}),/ACCOUNT_OR_AMOUNT_MISMATCH/);check((await hold(a)).state==='held');check((await event(expired)).showcase==='awaiting_payment');check((await hold(a)).state==='released');check((await stock()).stock===1);
 const hb=await reserve(b);await expose(b,hb);await fail(()=>event(ev(a,ha)),/RELEASED_PAYMENT_REVIEW/);check((await hold(b)).state==='held');await fail(()=>event(ev(b,ha)),/RESERVATION_REQUIRED/);
 const wrongPay=ev(b,hb);wrongPay.data.object.amount_total=999;await fail(()=>event(wrongPay),/SESSION_MISMATCH/);check((await hold(b)).state==='held'&&(await stock()).stock===1);
 await fail(()=>event(ev(b,hb,'checkout.session.completed','paid','evt_skip_debit')),/DEBIT_MISMATCH/);check((await hold(b)).state==='held'&&(await stock()).stock===1);
 if(secondConnection){await db.exec('begin');const paid=await event(ev(b,hb));const duplicate=secondConnection.query('select public.app_kx_stripe_event_stock_guarded_apply_v2($1::jsonb,$2) r',[JSON.stringify(ev(b,hb)),false]).then(r=>r.rows[0].r);await db.exec('reset role');const locked=await waitForLock(db,secondConnection);await db.exec('commit');await db.exec('set role service_role');check(paid.legacy);check(locked,'duplicate webhook waits');check((await duplicate).duplicate);check((await stock()).stock===0,'concurrent duplicate did not debit again');}else check((await event(ev(b,hb))).legacy);check((await hold(b)).state==='consumed');check((await stock()).stock===0);check((await event(ev(b,hb))).duplicate);check((await stock()).stock===0,'duplicate no second debit');
 // Deliberate seller restock on refund is permitted and does not recreate a hold.
 await admin(`update public.kombax_showcase_elementos set stock=1 where id='${product}'`);check((await stock()).stock===1&&(await hold(b)).state==='consumed');
 // A not-yet-exposed hold can expire safely; it cannot start a provider request later.
 const c=await order(),d=await order(product,buyer2),hc=await reserve(c);await admin(`update kombax_payments.showcase_stock_holds_v1 set expires_at=now()-interval '1 minute' where id='${hc.reservation_id}'`);const hd=await reserve(d);check(!!hd.reservation_id);await fail(()=>begin(c,hc),/RESERVATION_REVIEW/);
 // Both orders hold identical variant snapshots (stock=2). Stable key excludes mutable stock.
 const v1=await order(variantProduct,buyer,{label:'Blue S',stock:2}),v2=await order(variantProduct,buyer2,{label:'Blue S',stock:2}),v3=await order(variantProduct,buyer,{label:'Blue S',stock:2});
 const hv1=await reserve(v1),hv2=await reserve(v2);check((await reserve(v1,v1.who,[{product_id:v1.prod,quantity:1,variant:{label:'Blue S',stock:1}}])).reservation_id===hv1.reservation_id,'mutable stock not a different cart');await fail(()=>reserve(v3),/UNAVAILABLE/);await expose(v1,hv1);await expose(v2,hv2);
 await db.exec('reset role');await assert.rejects(db.exec(`update public.kombax_showcase_elementos set variantes='[{"label":"Blue S","stock":1}]' where id='${variantProduct}'`),/VARIANT_RESERVED/);n++;await assert.rejects(db.exec(`update public.kombax_showcase_elementos set variantes='[{"label":"New label","stock":2}]' where id='${variantProduct}'`),/VARIANT_RESERVED/);n++;await db.exec('set role service_role');
 check((await event(ev(v1,hv1))).legacy);check((await stock(variantProduct)).stock===1&&(await stock(variantProduct)).variantes[0].stock===1);
 check((await event(ev(v2,hv2))).legacy);check((await stock(variantProduct)).stock===0&&(await stock(variantProduct)).variantes[0].stock===0);check((await event(ev(v2,hv2))).duplicate);check((await stock(variantProduct)).variantes[0].stock===0);
 const e=await order(externalProduct);await fail(()=>reserve(e),/PRODUCT_SCOPE/);const f=await order(untracked);await fail(()=>reserve(f),/PHYSICAL_UNTRACKED/);const g=await order(digital);const hg=await reserve(g);await expose(g,hg);check((await event(ev(g,hg))).legacy);check((await stock(digital)).stock===null);
 const nohold=await order(digital);await fail(()=>event(ev(nohold,{reservation_id:uid(500)})),/RESERVATION_REQUIRED/);
 const failed=await order(digital),hf=await reserve(failed);await expose(failed,hf);check((await event(ev(failed,hf,'checkout.session.async_payment_failed','unpaid'))).showcase==='payment_failed');check((await hold(failed)).state==='released');
 const unrelated={id:'evt_account',type:'account.updated',livemode:false,account:'acct_fixture',data:{object:{}}};check((await event(unrelated)).legacy);
 await asRole('authenticated');await fail(()=>db.query('select * from kombax_payments.showcase_stock_holds_v1'));
 console.log(`PASS ${n}/${n}: integrated guard v1 + stock v2 isolated contention, expiry/release, variant, exact paid debit, rollback, private roles and delegation. No Stripe requests.`);
}finally{await db.close();}
