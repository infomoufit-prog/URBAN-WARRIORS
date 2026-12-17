import { authorizeCronRequest,jsonResponse,validUuid } from '../_shared/cron-security.ts';
import {env,serviceRpc,stripe} from '../_shared/stripe.ts';
import {runSepaAutoSandbox} from './run.mjs';

Deno.serve(async(request)=>{
 const guard=await authorizeCronRequest(request);if(guard.response)return guard.response;
 const id=guard.requestId, club=guard.body.club_id;
 if(!validUuid(club))return jsonResponse({error:'club_required',request_id:id},400,id);
 const cfg=env(), sandboxUrl=String(Deno.env.get('KOMBAX_SEPA_SANDBOX_URL')||'').replace(/\/$/,'');
 if(Deno.env.get('KOMBAX_SEPA_SANDBOX_ENABLED')!=='true'||!sandboxUrl||sandboxUrl!==String(cfg.supabaseUrl||'').replace(/\/$/,'')
   ||!cfg.secretKey||!/^\s*(?:sk|rk)_test_[A-Za-z0-9]+$/.test(cfg.stripeConnectKey||'')
   ||club!==Deno.env.get('KOMBAX_SEPA_SANDBOX_CLUB_ID'))return jsonResponse({error:'sandbox_only',request_id:id},403,id);
 try{
   const totals=await runSepaAutoSandbox({clubId:club as string,execute:guard.body.execute_test===true,limit:3,rpc:serviceRpc,stripe});
   return jsonResponse({ok:totals.needs_review===0,mode:guard.body.execute_test===true?'sandbox':'preview',...totals,request_id:id},totals.needs_review?207:200,id);
 }catch{return jsonResponse({error:'sandbox_run_failed',request_id:id},500,id);}
});
