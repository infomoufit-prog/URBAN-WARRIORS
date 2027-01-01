import assert from 'node:assert/strict';import vm from 'node:vm';import {stripTypeScriptTypes} from 'node:module';import {readFileSync} from 'node:fs';
const src=readFileSync(process.argv.includes('--live')?'scripts/fixtures/invite-email-live-fix16.ts':'supabase/functions/invite-email/index.ts','utf8').replace(/^import .*edge-runtime.*;\r?\n/,'');let handler,key=true,denied=false,pending=true,provider=true,tracking=true,calls=[],mail,updates=[];
const fetch=async(url,opts)=>{calls.push(url);if(url.includes('email_payload')){if(denied)return new Response('{"message":"PRIVATE_DATABASE_DETAIL"}',{status:403});return new Response(JSON.stringify({tipo:'equipo',estado:pending?'pendiente':'aceptada',email:'qa@fixture-kombax-mail.com',nombre:'<QA>',club_slug:'club-alpha',club_nombre:'Alpha',codigo:'PERSONAL',rol:'monitor',expira_en:'2099-12-01T10:00:00Z'}));}if(url.includes('email_estado')){updates.push(JSON.parse(opts.body));return new Response(tracking?'true':'{"message":"TRACKING_FAILED"}',{status:tracking?200:503});}if(url.includes('api.resend.com')){mail=JSON.parse(opts.body);return new Response(JSON.stringify({id:'mock-email'}),{status:provider?200:422});}throw Error('Unexpected mock URL');};
vm.runInNewContext(stripTypeScriptTypes(src),{Deno:{env:{get:n=>({SUPABASE_URL:'https://qa.invalid',SUPABASE_ANON_KEY:'mock',KOMBAX_WEB_URL:'https://mail-qa.invalid',RESEND_API_KEY:key?'mock':undefined}[n])},serve:fn=>handler=fn},fetch,Response,Request,URL,URLSearchParams,AbortSignal,console});
const req=(body={invitation_id:'00000000-0000-4000-8000-000000000001'},auth=true)=>new Request('https://qa.invalid',{method:'POST',headers:{...(auth?{authorization:'Bearer mock'}:{}),'content-type':'application/json'},body:JSON.stringify(body)});
let n=0;const ok=(v,m)=>{assert.ok(v,m);n++;};let r=await handler(req({},false));ok(r.status===401,'requires authentication');ok(calls.length===0,'unauthenticated request does not contact provider');r=await handler(req({invitation_id:'invalid'}));ok(r.status===400,'validates invitation ID');
denied=true;r=await handler(req());ok(r.status===403,'owner RPC denies unauthorized invitation');ok(!JSON.stringify(await r.json()).includes('PRIVATE_DATABASE_DETAIL'),'does not expose internal authorization details');denied=false;pending=false;r=await handler(req());ok(r.status===409,'accepted invitation cannot be resent');pending=true;
key=false;r=await handler(req());ok(r.status===503,'unconfigured provider returns failure');ok(updates.at(-1).p_estado==='pendiente','does not mark email sent without provider');key=true;
r=await handler(req());ok(r.status===200,'provider success');ok(mail.to[0]==='qa@fixture-kombax-mail.com','recipient comes from authorized server RPC');ok(mail.html.includes('&lt;QA&gt;'),'escapes HTML name');ok(mail.text.includes('access_type=equipo')&&mail.text.includes('team_role=monitor'),'club link retains approved team role');ok(updates.at(-1).p_estado==='enviado','provider success recorded');
if(!process.argv.includes('--live')){tracking=false;r=await handler(req());ok(r.status===200,'accepted email remains successful if tracking RPC fails');const accepted=await r.json();ok(accepted.provider_accepted===true&&accepted.tracking_recorded===false,'provider acceptance is not mistaken for database tracking');ok(updates.at(-1).p_estado==='enviado','tracking failure does not mark accepted mail as rejected');tracking=true;}
provider=false;r=await handler(req());ok(r.status===502,'provider rejection reported');ok(updates.at(-1).p_estado==='error','provider failure recorded');ok(!JSON.stringify(await r.json()).includes('PRIVATE_DATABASE_DETAIL'),'failure has no database details');

if(!process.argv.includes('--live')){
  let studentHandler, hasProvider=true, hasService=true, hasAnon=true, modernSecret=false, modernPublishable=false, malformedModern=false, claimStatus=200, claimReply={status:'claimed',attempt_id:'mock-attempt'}, finishReply=true, sendStatus=200, expired=false;
  let providerCalls=0, claimCalls=0, finishCalls=[], idempotencyKey;
  const studentFetch=async(url,opts)=>{
    if(url.includes('email_payload')){assert.equal(opts.headers.authorization,'Bearer mock');assert.equal(opts.headers.apikey,hasAnon?'mock':'sb_publishable_mock');return new Response(JSON.stringify({tipo:'alumno',estado:'pendiente',email:'qa@fixture-kombax-mail.com',nombre:'QA',club_slug:'club-alpha',club_nombre:'Alpha',codigo:'PERSONAL',expira_en:new Date(Date.now()+(expired?-1:1)*3600000).toISOString()}));}
    if(url.includes('student_invite_claim_email_r280')){claimCalls++;assert.equal(opts.headers.apikey,modernSecret?'sb_secret_mock':'mock-service');assert.equal(opts.headers.authorization,modernSecret?undefined:'Bearer mock-service');return new Response(JSON.stringify(claimReply),{status:claimStatus});}
    if(url.includes('student_invite_finish_email_r280')){assert.equal(opts.headers.apikey,modernSecret?'sb_secret_mock':'mock-service');assert.equal(opts.headers.authorization,modernSecret?undefined:'Bearer mock-service');finishCalls.push(JSON.parse(opts.body));return new Response(JSON.stringify(finishReply));}
    if(url.includes('api.resend.com')){providerCalls++;idempotencyKey=opts.headers['Idempotency-Key'];return new Response(JSON.stringify({id:'mock-email'}),{status:sendStatus});}
    throw Error('Unexpected student mock URL');
  };
  vm.runInNewContext(stripTypeScriptTypes(src),{Deno:{env:{get:n=>({SUPABASE_URL:'https://qa.invalid',SUPABASE_ANON_KEY:hasAnon?'mock':undefined,SUPABASE_SERVICE_ROLE_KEY:hasService?'mock-service':undefined,SUPABASE_SECRET_KEYS:malformedModern?'invalid':modernSecret?JSON.stringify({default:'sb_secret_mock'}):undefined,SUPABASE_PUBLISHABLE_KEYS:modernPublishable?JSON.stringify({default:'sb_publishable_mock'}):undefined,KOMBAX_WEB_URL:'https://mail-qa.invalid',RESEND_API_KEY:hasProvider?'mock':undefined}[n])},serve:fn=>studentHandler=fn},fetch:studentFetch,Response,Request,URL,URLSearchParams,AbortSignal,console});
  const studentCase=async(status,error)=>{const response=await studentHandler(req());const result=await response.json();ok(response.status===status,'student status '+status);ok(result.error===error,'student error '+error);return result;};
  hasProvider=false;await studentCase(503,'email_not_configured');hasProvider=true;
  hasService=false;await studentCase(503,'tracking_not_configured');hasService=true;
  claimStatus=503;await studentCase(503,'tracking_unavailable');claimStatus=200;
  ok(providerCalls===0,'no email sent on student configuration or claim error');
  expired=true;await studentCase(409,'invite_expired');expired=false;
  claimReply={status:'already_sent'};let result=await studentCase(200,undefined);ok(result.deduped===true&&providerCalls===0,'already-sent invitation does not resend');
  claimReply={status:'delivery_unconfirmed'};await studentCase(409,'delivery_unconfirmed');
  claimReply={status:'resend_too_soon'};await studentCase(429,'resend_too_soon');
  claimReply={status:'claimed',attempt_id:'mock-attempt'};result=await studentCase(200,undefined);
  ok(result.provider_accepted===true&&result.tracking_recorded===true,'student accepted and tracked');
  ok(idempotencyKey==='kombax-student-invite/mock-attempt','provider idempotency key matches claimed attempt');
  ok(finishCalls.at(-1).p_outcome==='accepted','successful provider outcome stored');
  finishReply=false;result=await studentCase(200,undefined);ok(result.provider_accepted===true&&result.tracking_recorded===false,'student delivery acceptance independent of failed persistence');finishReply=true;
  sendStatus=422;await studentCase(502,'email_recipient_rejected');ok(finishCalls.at(-1).p_outcome==='rejected','definite rejection stored');
  sendStatus=500;await studentCase(502,'delivery_unconfirmed');ok(finishCalls.at(-1).p_outcome==='uncertain','uncertain provider response prevents unsafe automatic resend');
  sendStatus=200;hasAnon=false;hasService=false;modernSecret=true;modernPublishable=true;result=await studentCase(200,undefined);ok(result.tracking_recorded===true,'modern server secret and publishable keys work without treating secret as JWT');
  modernSecret=false;modernPublishable=false;hasAnon=true;hasService=true;malformedModern=true;result=await studentCase(200,undefined);ok(result.tracking_recorded===true,'malformed modern key map safely falls back to legacy configuration');
}

console.log(`PASS ${n} invitation email handler cases (mock SMTP provider; no email sent)`);
