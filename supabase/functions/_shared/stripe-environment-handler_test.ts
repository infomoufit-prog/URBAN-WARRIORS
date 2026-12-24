import {stripeEnvironmentHandler,configuredStripeMode} from './stripe-environment-handler.ts';
const eq=(a:unknown,b:unknown)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('assertion failed');};
const subject='10000000-0000-4000-8000-000000000001';
const request=(args:Record<string,unknown>={subject_type:'club',subject_id:subject})=>new Request('http://localhost/stripe-environment',{method:'POST',body:JSON.stringify(args)});
Deno.test('mode only, authorized read and no credential in response',async()=>{
 let count=0;
 const fake={authenticatedUser:async()=>({id:'local-fixture',is_anonymous:false}),userRpc:async(_req:Request,name:string,args:Record<string,unknown>)=>{count++;eq(name,'app_stripe_payment_methods_status_r81');eq(args,{p_subject_type:'club',p_subject_id:subject});return {};},env:()=>({supabaseUrl:'',publishableKey:'',secretKey:'',stripeConnectKey:'sk_test_fixture',stripeConnectApiVersion:'',appUrl:''})};
 const r=await stripeEnvironmentHandler(request(),fake);eq(r.status,200);eq(await r.json(),{ok:true,livemode:false,source:'configured_connect_api_mode'});eq(count,1);
 eq(configuredStripeMode('rk_live_fixture'),true);eq(configuredStripeMode(''),null);
 const anon=await stripeEnvironmentHandler(request(),{...fake,authenticatedUser:async()=>({id:'fixture',is_anonymous:true})});eq(anon.status,401);eq(count,1);
 const denied=await stripeEnvironmentHandler(request(),{...fake,userRpc:async()=>{throw Error('forbidden')}});eq(denied.status,403);
 const invalid=await stripeEnvironmentHandler(request({subject_type:'club',subject_id:'not-a-club'}),fake);eq(invalid.status,400);eq(count,1);
});
