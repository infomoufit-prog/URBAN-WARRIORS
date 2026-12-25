import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import QRCode from 'npm:qrcode@1.5.4';
import {configuredStripeMode} from '../_shared/stripe-environment-handler.ts';
import {authenticatedUser,cors,env,json,serviceRpc,stripe} from '../_shared/stripe.ts';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
Deno.serve(async(request)=>{
 if(request.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(request.method!=='POST')return json(405,{ok:false,error:'method_not_allowed'});
 if(Deno.env.get('KX_ENABLE_ONEOFF_COLLECTIONS')!=='true'||Deno.env.get('KX_ENABLE_ONEOFF_CARD_CHECKOUT')!=='true')return json(503,{ok:false,error:'collection_disabled'});
 const cfg=env(),livemode=configuredStripeMode(cfg.stripeConnectKey);
 if(!cfg.supabaseUrl||!cfg.secretKey||!cfg.publishableKey||!cfg.appUrl||livemode===null)return json(503,{ok:false,error:'payment_configuration_unavailable'});
 try{
 const actor=await authenticatedUser(request);if(!actor?.id||actor.is_anonymous===true)return json(401,{ok:false,error:'auth_required'});
 const args=await request.json();const club=String(args.club_id||''),id=String(args.operation_id||args.id||'');if(!uuid.test(club)||!uuid.test(id))return json(400,{ok:false,error:'invalid_request'});
 const p=await serviceRpc('app_kx_collection_card_prepare_internal_v1',{p_actor:actor.id,p_club:club,p_id:id,p_livemode:livemode});
 let link=String(p.url||''),expires=p.expires_at;
 if(!link){const session=await stripe('checkout/sessions','POST',{mode:'payment',success_url:cfg.appUrl+'/payment-request.html?return=success',cancel_url:cfg.appUrl+'/payment-request.html?return=cancel','payment_method_types[0]':'card','line_items[0][price_data][currency]':'eur','line_items[0][price_data][unit_amount]':p.amount_minor,'line_items[0][price_data][product_data][name]':p.concept,'line_items[0][quantity]':'1','metadata[kx_collection_attempt]':p.attempt_id,'metadata[kx_collection_operation]':p.operation_id,'payment_intent_data[metadata][kx_collection_attempt]':p.attempt_id,'payment_intent_data[metadata][kx_collection_operation]':p.operation_id},p.stripe_account_id,{idempotencyKey:'kombax-oneoff-'+p.attempt_id});
 if(session.livemode!==livemode||!Number.isFinite(session.expires_at))throw new Error('Stripe mode/expiry mismatch');
 const checkout=await serviceRpc('app_kx_collection_card_attach_internal_v1',{p_attempt:p.attempt_id,p_account:p.stripe_account_id,p_session:session.id,p_url:session.url,p_amount:session.amount_total,p_currency:session.currency,p_livemode:session.livemode,p_expires_at:new Date(session.expires_at*1000).toISOString()});link=checkout.url;expires=checkout.expires_at;}
 const url=new URL(link);if(url.origin!=='https://checkout.stripe.com'||!url.pathname.startsWith('/c/pay/')||url.username||url.password)throw new Error('invalid checkout URL');
 const svg=await QRCode.toString(link,{type:'svg',margin:2});return json(200,{ok:true,livemode,url:link,expires_at:expires,qr_data_url:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)});
 }catch{return json(409,{ok:false,error:'collection_checkout_unavailable'});}
});
