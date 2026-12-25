import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {configuredStripeMode} from '../_shared/stripe-environment-handler.ts';
import {authenticatedUser,cors,env,json,serviceRpc,stripe} from '../_shared/stripe.ts';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
Deno.serve(async(request)=>{
 if(request.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(request.method!=='POST')return json(405,{ok:false,error:'method_not_allowed'});
 if(Deno.env.get('KX_ENABLE_ONEOFF_COLLECTIONS')!=='true'||Deno.env.get('KX_ENABLE_ONEOFF_NATIVE')!=='true')return json(503,{ok:false,error:'native_disabled'});
 const cfg=env(),livemode=configuredStripeMode(cfg.stripeConnectKey);
 // Sandbox-only until signed native app/device fallback and operational reconciliation are qualified.
 if(!cfg.supabaseUrl||!cfg.secretKey||!cfg.publishableKey||livemode!==false)return json(503,{ok:false,error:'native_sandbox_required'});
 try{
 const actor=await authenticatedUser(request);if(!actor?.id||actor.is_anonymous===true)return json(401,{ok:false,error:'auth_required'});
 const args=await request.json();const club=String(args.club_id||''),id=String(args.operation_id||''),channel=String(args.channel||'');if(!uuid.test(club)||!uuid.test(id)||args.confirm!==true||!['tap_to_pay_android','tap_to_pay_ios'].includes(channel))return json(400,{ok:false,error:'invalid_request'});
 const p=await serviceRpc('app_kx_collection_native_prepare_internal_v1',{p_actor:actor.id,p_club:club,p_id:id,p_livemode:livemode,p_channel:channel,p_confirm:true});
 // No real charge: no confirm parameter, card is required at the native reader; signed webhook alone can settle.
 const pi=await stripe('payment_intents','POST',{amount:p.amount_minor,currency:'eur','payment_method_types[0]':'card_present',capture_method:'automatic',description:p.concept,'metadata[kx_oneoff_native_attempt]':p.attempt_id,'metadata[kx_collection_operation]':p.operation_id},p.stripe_account_id,{idempotencyKey:'kombax-oneoff-native-'+p.attempt_id});
 if(pi.livemode!==livemode||pi.status!=='requires_payment_method'||!/^pi_[A-Za-z0-9_]+$/.test(String(pi.id))||pi.amount!==p.amount_minor||pi.currency!=='eur'||!String(pi.client_secret||'').startsWith(pi.id+'_secret_'))throw new Error('NATIVE_INTENT_MISMATCH');
 await serviceRpc('app_kx_collection_native_attach_internal_v1',{p_attempt:p.attempt_id,p_account:p.stripe_account_id,p_pi:pi.id,p_amount:pi.amount,p_currency:pi.currency,p_livemode:pi.livemode});
 const token=await stripe('terminal/connection_tokens','POST',{location:p.stripe_location_id},p.stripe_account_id);
 if(!String(token.secret||'').startsWith('pst_'))throw new Error('TERMINAL_TOKEN_INVALID');
 return json(200,{ok:true,livemode,sale_id:p.attempt_id,operation_id:p.operation_id,payment_intent_id:pi.id,client_secret:pi.client_secret,connection_token:token.secret,location_id:p.stripe_location_id,stripe_account_id:p.stripe_account_id,subject_type:'club',subject_id:club,amount_minor:p.amount_minor,currency:'eur'});
 }catch{return json(409,{ok:false,error:'native_payment_unavailable_reconciliation'});}
});
