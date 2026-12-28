import assert from 'node:assert/strict';import vm from 'node:vm';import {stripTypeScriptTypes} from 'node:module';import {readFileSync} from 'node:fs';
const src=readFileSync('supabase/functions/invite-email/index.ts','utf8').replace(/^import .*edge-runtime.*;\r?\n/,'');
const id='00000000-0000-4000-8000-000000000001';let handler,provider=200,tracking=true,claim='claimed',expiry='2099-12-01T10:00:00Z',mails=[],finishes=[],claims=[],providerFailure=false;
const fakeFetch=async(url,opts)=>{
  if(url.includes('email_payload')) {
    assert.equal(opts.headers.authorization,'Bearer caller');return Response.json({tipo:'alumno',estado:'pendiente',email:'qa@fixture-kombax-mail.com',club_slug:'club-qa',club_nombre:'QA',codigo:'ALU-0123456789',expira_en:expiry});
  }
  if(url.includes('invite_claim_email')) {
    assert.equal(opts.headers.authorization,'Bearer mock-service');claims.push(JSON.parse(opts.body));return Response.json({status:claim,attempt_id:'mock-attempt'});
  }
  if(url.includes('invite_finish_email')) {
    assert.equal(opts.headers.authorization,'Bearer mock-service');finishes.push(JSON.parse(opts.body));return tracking?Response.json(true):Response.json({error:'private'}, {status:500});
  }
  if(url==='https://api.resend.com/emails'){
    mails.push(opts);if(providerFailure)throw new Error('simulated response lost');return Response.json({id:'simulated-provider-id'}, {status:provider});
  }
  throw Error('Unexpected mocked route');
};
vm.runInNewContext(stripTypeScriptTypes(src),{Deno:{serve:fn=>handler=fn,env:{get:k=>({SUPABASE_URL:'https://mock.invalid',SUPABASE_ANON_KEY:'mock-anon',SUPABASE_SERVICE_ROLE_KEY:'mock-service',RESEND_API_KEY:'mock-provider',KOMBAX_WEB_URL:'https://mock.invalid'}[k])}},fetch:fakeFetch,Response,Request,URL,URLSearchParams,AbortSignal,console});
const send=async(resend)=>{const response=await handler(new Request('https://mock.invalid',{method:'POST',headers:{authorization:'Bearer caller'},body:JSON.stringify({invitation_id:id,resend})}));return {status:response.status,...await response.json()};};
expiry='2000-12-01T10:00:00Z';assert.equal((await send()).error,'invite_expired');assert.equal(mails.length,0);assert.equal(claims.length,0);expiry='2099-12-01T10:00:00Z';
let out=await send();assert.equal(out.provider_accepted,true);assert.equal(out.tracking_recorded,true);assert.equal(mails[0].headers['Idempotency-Key'],'kombax-student-invite/mock-attempt');assert.equal(finishes.at(-1).p_outcome,'accepted');
claim='already_sent';out=await send();assert.equal(out.deduped,true);assert.equal(mails.length,1);claim='claimed';
tracking=false;out=await send(true);assert.equal(claims.at(-1).p_resend,true);assert.equal(out.status,'sent');assert.equal(out.tracking_recorded,false);assert.equal(out.provider_accepted,true);assert.equal(JSON.parse(mails[1].body).text,JSON.parse(mails[0].body).text);tracking=true;
claim='delivery_unconfirmed';assert.equal((await send(true)).error,'delivery_unconfirmed');assert.equal(mails.length,2);claim='claimed';
provider=422;assert.equal((await send(true)).error,'email_recipient_rejected');assert.equal(finishes.at(-1).p_outcome,'rejected');
provider=500;assert.equal((await send(true)).error,'delivery_unconfirmed');assert.equal(finishes.at(-1).p_outcome,'uncertain');
providerFailure=true;assert.equal((await send(true)).error,'delivery_unconfirmed');assert.equal(finishes.at(-1).p_outcome,'uncertain');
console.log('PASS student email sender mock (expiry, service-only claim, dedupe, same-link resend, provider/log distinction, unknown failure)');
