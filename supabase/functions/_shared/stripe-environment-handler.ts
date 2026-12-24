import {authenticatedUser,cors,env,json,userRpc} from './stripe.ts';

// Mode is configuration metadata only. The handler never invokes a Stripe API.
export function configuredStripeMode(key:string):boolean|null {
 return /^(?:sk|rk)_test_/.test(key)?false:/^(?:sk|rk)_live_/.test(key)?true:null;
}
const deps={authenticatedUser,userRpc,env};
export async function stripeEnvironmentHandler(request:Request,d=deps):Promise<Response>{
 if(request.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(request.method!=='POST')return json(405,{ok:false,error:'method_not_allowed'});
 try{
  const actor=await d.authenticatedUser(request);
  if(!actor?.id || actor.is_anonymous===true)return json(401,{ok:false,error:'auth_required'});
  const args=await request.json();
  const subjectType=String(args.subject_type||''),subjectId=String(args.subject_id||'');
  if(!['club','showcase_provider','federation','event_organizer'].includes(subjectType)||!/^\p{ASCII_Hex_Digit}{8}-\p{ASCII_Hex_Digit}{4}-\p{ASCII_Hex_Digit}{4}-\p{ASCII_Hex_Digit}{4}-\p{ASCII_Hex_Digit}{12}$/u.test(subjectId))return json(400,{ok:false,error:'invalid_subject'});
  // Existing access-checked status RPC, no service role or updates.
  await d.userRpc(request,'app_stripe_payment_methods_status_r81',{p_subject_type:subjectType,p_subject_id:subjectId});
  return json(200,{ok:true,livemode:configuredStripeMode(d.env().stripeConnectKey),source:'configured_connect_api_mode'});
 }catch{return json(403,{ok:false,error:'environment_unavailable'});}
}
