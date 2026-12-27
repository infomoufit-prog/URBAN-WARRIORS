import assert from 'node:assert/strict';
import {createMaintenanceHandler,verifyGitHubOIDC,githubKeys,ISSUER,AUDIENCE,JWKS_URL,storageObjectAbsent} from '../supabase/functions/sport-id-portrait-maintenance-v2/transport.mjs';
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;};const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),C=id(1);
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);Object.assign(jwk,{kid:'fixture-key',alg:'RS256',use:'sig'});
 const b64=bytes=>Buffer.from(bytes).toString('base64url'),now=Math.floor(Date.now()/1000);
 const claims={iss:ISSUER,aud:AUDIENCE,sub:'repo:infomoufit-prog@313490313/URBAN-WARRIORS@1324270326:environment:club-card-maintenance',repository:'infomoufit-prog/URBAN-WARRIORS',repository_id:'1324270326',repository_owner_id:'313490313',ref:'refs/heads/main',ref_type:'branch',workflow_ref:'infomoufit-prog/URBAN-WARRIORS/.github/workflows/kx-club-card-portrait-maintenance.yml@refs/heads/main',environment:'club-card-maintenance',event_name:'push',runner_environment:'github-hosted',run_id:'101',run_attempt:'1',jti:id(8800),iat:now,nbf:now,exp:now+300};
 const sign=async(p=claims,h={alg:'RS256',kid:'fixture-key',typ:'JWT'})=>{const message=b64(JSON.stringify(h))+'.'+b64(JSON.stringify(p));return message+'.'+b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(message)));};
 const verify=token=>verifyGitHubOIDC(token,{getKeys:async()=>({keys:[jwk]}),now});
 const token=await sign(),identity=await verify(token);eq(identity.jtiHash.length,64);eq(identity.expiresAt,new Date(claims.exp*1000).toISOString());
 const legacy=await sign({...claims,sub:'repo:infomoufit-prog/URBAN-WARRIORS:environment:club-card-maintenance'});eq((await verify(legacy)).jtiHash,identity.jtiHash);
 // GitHub official sample: not-before 600s before issuance; only the 300s actual lifetime is valid.
 const providerTiming=await sign({...claims,nbf:now-600,exp:now+300});eq((await verify(providerTiming)).jtiHash,identity.jtiHash);
 for(const patch of [{nbf:now-601},{nbf:now+31},{iat:now-601,nbf:now-601,exp:now+1},{exp:now+601}]){
  await assert.rejects(verify(await sign({...claims,...patch})),/oidc_time/);checks++;
 }
 const codes=[];const diagnostic=createMaintenanceHandler({verify,rpc:async()=>{throw Error('RPC must not be called on rejected JWT');},storage:{},onReject:c=>codes.push(c)});
 const rejectReq=jwt=>new Request('https://fixture.invalid',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+jwt},body:'{"action":"maintenance"}'});
 for(const [patch,code] of [[{nbf:now-601},'oidc_time'],[{jti:'wrong'},'oidc_run'],[{repository_id:'wrong'},'oidc_scope']]){
  const rejected=await diagnostic(rejectReq(await sign({...claims,...patch})));eq(rejected.status,403);eq(await rejected.json(),{ok:false,error:'unavailable'});eq(codes.at(-1),code);
 }
 for(const [field,value] of Object.entries({iss:'https://evil.invalid',aud:'wrong',sub:'repo:fork/repo:environment:club-card-maintenance',repository_id:'wrong',repository_owner_id:'wrong',ref:'refs/heads/review',ref_type:'tag',workflow_ref:'other.yml@refs/heads/main',environment:'other',event_name:'pull_request',runner_environment:'self-hosted',jti:'wrong',exp:now-1,iat:now+60,nbf:now+60,job_workflow_ref:'other'})){
  await assert.rejects(verify(await sign({...claims,[field]:value})));checks++;
 }
 for(const header of [{alg:'none',kid:'fixture-key'},{alg:'HS256',kid:'fixture-key'},{alg:'RS256',kid:'wrong'},{alg:'RS256',kid:'fixture-key',jku:'https://evil.invalid'},{alg:'RS256',kid:'fixture-key',crit:['b64']}]){await assert.rejects(verify(await sign(claims,header)));checks++;}
 const pieces=token.split('.');await assert.rejects(verify(pieces[0]+'.'+b64(JSON.stringify({...claims,run_id:'123'}))+'.'+pieces[2]));checks++;
 await assert.rejects(verifyGitHubOIDC(token,{getKeys:async()=>{throw Error('network');},now}));checks++;
 await assert.rejects(verifyGitHubOIDC(token,{getKeys:async()=>({keys:[jwk,jwk]}),now}));checks++;
 // Fixed JWKS URL / strict TLS/no redirects; network failure is closed.
 eq((await githubKeys(async(url,opts)=>{eq(url,JWKS_URL);eq(opts.redirect,'error');eq(opts.cache,'no-store');return new Response(JSON.stringify({keys:[jwk]}));})()).keys.length,1);
 for(const [status,body,expected] of [[404,'',true],[404,'{"code":"NoSuchKey"}',true],[400,'{"statusCode":"404","error":"not_found"}',true],[404,'{"code":"NoSuchBucket"}',false],[400,'{"code":"InvalidRequest"}',false],[403,'{"error":"not_found"}',false],[200,'not absent',false]])eq(await storageObjectAbsent(new Response(body,{status})),expected);
 let fetchCount=0,time=1000,networkOK=true;
 const cachedKeys=githubKeys(async()=>{fetchCount++;if(!networkOK)throw Error('network');return new Response(JSON.stringify({keys:[jwk]}));},{clock:()=>time});
 await Promise.all([cachedKeys(),cachedKeys(),cachedKeys()]);eq(fetchCount,1);await cachedKeys();eq(fetchCount,1);
 time+=301000;networkOK=false;await assert.rejects(cachedKeys());checks++;eq(fetchCount,2);await assert.rejects(cachedKeys());checks++;eq(fetchCount,2);
 time+=31000;networkOK=true;await cachedKeys();eq(fetchCount,3);
 // Deadline must finalize a failed aggregate rather than processing unbounded objects.
 let tick=0,receipt=null;
 const boundedHandler=createMaintenanceHandler({verify:async()=>identity,clock:()=>tick===0?(tick++,0):90000,rpc:async(n,args)=>n.includes('begin')?{accepted:true,probe_required:false}:n.includes('candidates')?[{id:id(8900),key:C+'/'+id(8900)+'.jpg'}]:n.includes('finish')?(receipt=args,true):false,storage:{remove:async()=>{throw Error('must not delete after deadline');}}});
 const boundedReq=new Request('https://fixture.invalid',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:'{"action":"maintenance"}'});
 eq((await boundedHandler(boundedReq)).status,503);eq(receipt.p_failed,1);eq(receipt.p_purged,0);

let removed=[],finished=null;
const handler=createMaintenanceHandler({verify,rpc:async(n,args)=>{if(n.endsWith('begin_v2'))return {accepted:true,probe_required:true};if(n.endsWith('candidates_v1'))return [{id:id(2),key:C+'/'+id(2)+'.jpg'},{id:id(3),key:C+'/'+id(4)+'/'+id(3)+'.jpg'}];if(n.endsWith('confirm_v1'))return args.p_id===id(2);if(n.endsWith('finish_v2')){finished=args;return true;}throw Error('wrong RPC');},storage:{probe:async()=>true,remove:async k=>{removed.push(k);return true;}}});
const wrongAudience=await sign({...claims,aud:'urn:kombax:club-card-portrait-maintenance:production:v2'});eq((await handler(rejectReq(wrongAudience))).status,403);
const good=await handler(rejectReq(token));eq(good.status,503);eq(await good.json(),{ok:false,purged:1,failed:1});eq(removed,[C+'/'+id(2)+'.jpg']);eq(finished.p_probe_ok,true);eq(finished.p_failed,1);
console.log('PASS '+checks+' assertions · signed RSA JWT, distinct audience, exact path and bounded purge mock');
