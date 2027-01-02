import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../supabase/functions/stripe-checkout/index.ts',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,[userId,event,tier,requestId,attempt,prod,hold]=Array.from({length:7},(_,i)=>id(i+1));
let serve,calls=[],providerCalls=[],kind='event',ex=1900000000,attachResult=true;
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
const context={Deno:{serve:fn=>serve=fn},Request,Response,crypto,console:{error:()=>{}},cors:{},json,env:()=>({supabaseUrl:'fixture',publishableKey:'fixture',secretKey:'fixture',stripeConnectKey:'fixture',appUrl:'https://test.invalid'}),authenticatedUser:async()=>({id:userId}),configuredStripeMode:()=>false,safeError:e=>e.message,
 serviceRpc:async(name,args)=>{calls.push({name,args});
  if(name==='app_stripe_checkout_prepare_ticket_category_r266')return {attempt_id:attempt,stripe_account_id:'acct_TEST',currency:'eur',amount_minor:4200,ticket_quantity:2,ticket_unit_amount_minor:2000,ticket_category_id:tier,buyer_service_fee_minor:200,seller_amount_minor:4000};
  if(name==='app_kx_event_attach_attempt_v1')return attachResult;
  if(name==='app_kx_event_bind_attempt_mode_v1')return {expires_at:ex,session_id:null};
  if(name==='app_stripe_checkout_prepare_cart_internal_r83')return {attempt_id:attempt,stripe_account_id:'acct_TEST',currency:'eur',amount_minor:3990,items:[{name:'fixture',quantity:1,unit_amount_minor:3990}]};
  if(name==='app_kx_showcase_reserve_stock_v1')return {reservation_id:hold};
  if(name==='app_kx_showcase_begin_stock_checkout_v1')return {reservation_id:hold,expires_at:ex};
  return true;},
 stripe:async(path,method,form,account,options)=>{providerCalls.push({path,method,form,account,options});return kind==='event'?{id:'cs_test_fixture',livemode:false,amount_total:4200,currency:'eur',mode:'payment',expires_at:ex,metadata:{attempt_id:attempt,kind:'event_ticket',ticket_category_id:tier},status:'open',url:'https://checkout.stripe.com/c/pay/fixture'}:{id:'cs_test_fixture',livemode:false,amount_total:3990,currency:'eur',expires_at:ex,metadata:{kx_stock_hold_id:hold},status:'open',url:'https://checkout.stripe.com/c/pay/fixture'};}
};
vm.runInNewContext(stripTypeScriptTypes(source),context);
const call=body=>serve(new Request('https://test.invalid',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}));
const valid={kind:'event_ticket',reference_id:event,ticket_category_id:tier,quantity:2,request_id:requestId};
assert.equal((await call({...valid,ticket_category_id:'0'.repeat(36)})).status,400);assert.equal(calls.length,0);assert.equal(providerCalls.length,0);
assert.equal((await call(valid)).status,200);assert.ok(calls.some(x=>x.name==='app_stripe_checkout_prepare_ticket_category_r266'&&x.args.p_category_id===tier));assert.ok(calls.some(x=>x.name==='app_kx_event_attach_attempt_v1'));assert.equal(providerCalls[0].form['metadata[ticket_category_id]'],tier);assert.equal(providerCalls[0].form.expires_at,String(ex));assert.equal(providerCalls[0].form['line_items[1][price_data][unit_amount]'],'100');
for(const result of [false,null,{}]){attachResult=result;calls=[];providerCalls=[];const denied=await call(valid),body=await denied.json();assert.equal(denied.status,409);assert.equal(body.error,'event_ticket_authorization_changed');assert.equal(body.url,undefined);assert.equal(body.session_id,undefined);assert.equal(providerCalls.length,1);assert.ok(calls.some(x=>x.name==='app_kx_event_attach_attempt_v1'&&x.args.p_session_id==='cs_test_fixture'));}
attachResult=true;
kind='stock';calls=[];providerCalls=[];assert.equal((await call({kind:'showcase_cart',items:[{product_id:prod,quantity:1}],request_id:requestId})).status,200);assert.ok(calls.some(x=>x.name==='app_kx_showcase_begin_stock_checkout_v1'));assert.equal(providerCalls[0].form['metadata[kx_stock_hold_id]'],hold);assert.equal(providerCalls[0].form.expires_at,String(ex));assert.ok(calls.some(x=>x.name==='app_stripe_attempt_attach_internal_v259'));
console.log('PASS isolated real Edge request handler with exact Event category UUID and Showcase stock reservation; zero network/payment');
const webhookSource=fs.readFileSync(new URL('../supabase/functions/stripe-webhook/index.ts',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
const secret='LOCAL_ONLY_WEBHOOK_FIXTURE',webCalls=[];
let target='native',webServe;
const webContext={Deno:{serve:fn=>webServe=fn,env:{get:key=>key==='STRIPE_CONNECT_WEBHOOK_SECRET'?secret:''}},Uint8Array,TextEncoder,crypto,Request,Response,console:{warn:()=>{},error:()=>{}},json,env:()=>({secretKey:'fixture',stripeConnectKey:'fixture'}),configuredStripeMode:()=>false,safeError:e=>e.message,
 serviceRpc:async(name,args)=>{webCalls.push(name);assert.equal(args.p_configured_mode,false);return {handled:(target==='native'&&name.includes('native_event'))||(target==='card'&&name.includes('card_event'))||name==='app_kx_event_ticket_guarded_apply_v2'};},stripe:()=>assert.fail('provider request prohibited')};
vm.runInNewContext(stripTypeScriptTypes(webhookSource),webContext);
const raw=JSON.stringify({id:'evt_fixture',type:'payment_intent.succeeded',account:'acct_fixture',livemode:false,data:{object:{id:'pi_fixture'}}}),timestamp=Math.floor(Date.now()/1000);
const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
const sig=Buffer.from(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(timestamp+'.'+raw))).toString('hex');
const webhook=signature=>webServe(new Request('https://test.invalid',{method:'POST',headers:{'stripe-signature':'t='+timestamp+',v1='+signature},body:raw}));
assert.equal((await webhook('0'.repeat(64))).status,400);assert.equal(webCalls.length,0);
assert.equal((await webhook(sig)).status,200);assert.deepEqual(webCalls,['app_kx_collection_native_event_internal_v1']);
target='card';webCalls.length=0;assert.equal((await webhook(sig)).status,200);assert.deepEqual(webCalls,['app_kx_collection_native_event_internal_v1','app_kx_collection_card_event_internal_v1']);
target='event';webCalls.length=0;assert.equal((await webhook(sig)).status,200);assert.deepEqual(webCalls,['app_kx_collection_native_event_internal_v1','app_kx_collection_card_event_internal_v1','app_kx_event_ticket_guarded_apply_v2']);
console.log('PASS signed webhook first refusal and reconciliation even when creation disabled; invalid signatures denied.');

// Closed card gate refuses creation before authentication, database or provider calls.
const oneoffSource=fs.readFileSync(new URL('../supabase/functions/stripe-oneoff/index.ts',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
let oneoffServe;const oneoffCtx={Deno:{serve:fn=>oneoffServe=fn,env:{get:key=>key==='KX_ENABLE_ONEOFF_COLLECTIONS'?'true':'false'}},Request,Response,cors:{},json,env:()=>assert.fail('provider config read when disabled'),authenticatedUser:()=>assert.fail('auth call when disabled'),serviceRpc:()=>assert.fail('DB call when disabled'),stripe:()=>assert.fail('provider call when disabled')};
vm.runInNewContext(stripTypeScriptTypes(oneoffSource),oneoffCtx);assert.equal((await oneoffServe(new Request('https://test.invalid',{method:'POST',body:'{}'}))).status,503);
console.log('PASS independent card checkout flag denies before auth/database/provider');
