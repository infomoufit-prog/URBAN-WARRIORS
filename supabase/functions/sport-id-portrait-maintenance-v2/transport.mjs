// Fixed GitHub Actions OIDC trust policy for private, bounded Sport ID portrait purges.
// No long-lived shared secret, service credential, arbitrary object path or user data crosses the endpoint.
export const ISSUER='https://token.actions.githubusercontent.com';
export const JWKS_URL=ISSUER+'/.well-known/jwks';
export const AUDIENCE='urn:kombax:sport-id-portrait-maintenance:production:v2';
const REPOSITORY='infomoufit-prog/URBAN-WARRIORS',REPO_ID='1324270326',OWNER_ID='313490313';
const WORKFLOW=REPOSITORY+'/.github/workflows/kx-club-card-portrait-maintenance.yml@refs/heads/main';
const ENVIRONMENT='club-card-maintenance',REF='refs/heads/main';
const subjects=new Set(['repo:'+REPOSITORY+':environment:'+ENVIRONMENT,'repo:infomoufit-prog@'+OWNER_ID+'/URBAN-WARRIORS@'+REPO_ID+':environment:'+ENVIRONMENT]);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const b64url=s=>{
 if(typeof s!=='string'||!s.length||s.length%4===1||!/^[A-Za-z0-9_-]+$/.test(s))throw Error('invalid_token');
 const p=s.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(p+'='.repeat((4-p.length%4)%4)),c=>c.charCodeAt(0));
};
const parse=s=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b64url(s)));
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');
async function boundedBody(response,limit){
 const reader=response.body?.getReader();if(!reader)throw Error('invalid_body');let total=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();throw Error('invalid_body');}chunks.push(value);}}finally{reader.releaseLock();}
 const out=new Uint8Array(total);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return new TextDecoder('utf-8',{fatal:true}).decode(out);
}
// Supabase documents both modern NoSuchKey and legacy 404 not_found envelopes.
// Only those authenticated Storage responses count as an absent object. A generic
// 400/403, invalid credentials, missing bucket or unparseable response fails closed.
export async function storageObjectAbsent(response){
 if(response.status!==404&&response.status!==400){try{await response.body?.cancel();}catch{}return false;}
 let raw;try{raw=await boundedBody(response,4096);}catch{return false;}
 if(response.status===404&&!raw.trim())return true;
 try{
  const v=JSON.parse(raw);if(!object(v))return false;
  const code=v.code||v.error;
  const status=Number(v.httpStatusCode??v.statusCode??response.status);
  return status===404&&(code==='NoSuchKey'||code==='not_found'||code==='Not Found');
 }catch{return false;}
}
// GitHub documents nbf=iat−600 and exp=iat+300. Earlier nbf is not an extended lifetime:
// issued-at freshness, actual expiry, max duration and future-not-before still fail closed.
const temporal=(p,now)=>[p.iat,p.nbf,p.exp].every(Number.isSafeInteger)&&p.exp>now&&p.iat<=now+30&&p.nbf<=now+30&&p.nbf>=p.iat-600&&
 p.exp>p.iat&&p.exp-p.iat<=600&&p.nbf<p.exp&&now-p.iat<=600;
export function trustedClaims(p,now){
 return object(p)&&p.iss===ISSUER&&p.aud===AUDIENCE&&subjects.has(p.sub)&&
 p.repository===REPOSITORY&&p.repository_id===REPO_ID&&p.repository_owner_id===OWNER_ID&&
 p.ref===REF&&p.ref_type==='branch'&&p.workflow_ref===WORKFLOW&&p.environment===ENVIRONMENT&&
 ['push','schedule','workflow_dispatch'].includes(p.event_name)&&
 (!Object.hasOwn(p,'job_workflow_ref')||p.job_workflow_ref===WORKFLOW)&&p.runner_environment==='github-hosted'&&
 /^\d{1,20}$/.test(p.run_id||'')&&/^\d{1,10}$/.test(p.run_attempt||'')&&typeof p.run_id==='string'&&typeof p.run_attempt==='string'&&uuid(p.jti)&&
 temporal(p,now);
}
/** @param {string} token @param {{getKeys?: () => Promise<unknown>, now?: number}} options */
export async function verifyGitHubOIDC(token,{getKeys,now=Math.floor(Date.now()/1000)}={}){
 if(typeof token!=='string'||token.length>12000)throw Error('invalid_token');
 const parts=token.split('.');if(parts.length!==3)throw Error('invalid_token');
 const [headerPart,payloadPart,signaturePart]=parts,header=parse(headerPart),claims=parse(payloadPart);
 if(!object(header)||header.alg!=='RS256'||typeof header.kid!=='string'||!/^[A-Za-z0-9_=-]{1,256}$/.test(header.kid)||
  header.typ!==undefined&&header.typ!=='JWT'||['jku','jwk','x5u','crit','b64'].some(k=>Object.hasOwn(header,k))||
  !object(claims))throw Error('invalid_token');
 const signature=b64url(signaturePart);if(signature.length<256||signature.length>1024)throw Error('invalid_token');
 if(typeof getKeys!=='function')throw Error('keyset_unavailable');
 const jwks=await getKeys();if(!object(jwks)||!Array.isArray(jwks.keys)||jwks.keys.length>32)throw Error('invalid_keyset');
 const matches=jwks.keys.filter(k=>object(k)&&k.kid===header.kid);
 if(matches.length!==1)throw Error('invalid_key');
 const k=matches[0];
 if(k.kty!=='RSA'||k.alg!==undefined&&k.alg!=='RS256'||k.use!==undefined&&k.use!=='sig'||
  k.key_ops!==undefined&&(!Array.isArray(k.key_ops)||!k.key_ops.includes('verify'))||b64url(k.n).length<256||b64url(k.n).length>1024||b64url(k.e).length>8)throw Error('invalid_key');
 const key=await crypto.subtle.importKey('jwk',{kty:'RSA',n:k.n,e:k.e,alg:'RS256',ext:true},{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,signature,new TextEncoder().encode(headerPart+'.'+payloadPart)))throw Error('invalid_signature');
 // Categorize only signed claims; never log unverified token-derived data or values.
 if(!trustedClaims(claims,now)){
  if(!temporal(claims,now))throw Error('oidc_time');
  if(!uuid(claims.jti)||typeof claims.run_id!=='string'||typeof claims.run_attempt!=='string'||!/^\d{1,20}$/.test(claims.run_id)||!/^\d{1,10}$/.test(claims.run_attempt))throw Error('oidc_run');
  throw Error('oidc_scope');
 }
 // No token or actor identifiers returned to callers. Hash of signed issuer/JTI only for replay prevention.
 return {jtiHash:await sha(ISSUER+':'+claims.jti),expiresAt:new Date(claims.exp*1000).toISOString()};
}
export function githubKeys(fetcher=fetch,{clock=()=>Date.now()}={}){
 // Cache public keys in memory for at most 5 minutes; coalesce concurrent fetches.
 // Invalid caller-controlled kid values cannot cause repeated fetches. No stale-key
 // fallback after expiry, HTTP/JWKS failure or malformed response.
 let cached=null,expires=0,pending=null,retryAfter=0;
 return async()=>{
  if(cached&&clock()<expires)return cached;
  if(pending)return pending;
  if(clock()<retryAfter)throw Error('keyset_unavailable');
  pending=(async()=>{
   try{
    const response=await fetcher(JWKS_URL,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7000),headers:{Accept:'application/json'}});
    if(!response.ok)throw Error('keyset_unavailable');
    const data=JSON.parse(await boundedBody(response,131072));
    if(!object(data)||!Array.isArray(data.keys)||data.keys.length<1||data.keys.length>32)throw Error('keyset_unavailable');
    cached=data;expires=clock()+300000;retryAfter=0;return cached;
   }catch{cached=null;expires=0;retryAfter=clock()+30000;throw Error('keyset_unavailable');}
  })();
  try{return await pending;}finally{pending=null;}
 };
}
const keyValid=(key,id)=>{const parts=typeof key==='string'?key.split('/'):[];return parts.length===2&&uuid(parts[0])&&uuid(id)&&parts[1]===id+'.jpg';};
export function createMaintenanceHandler({verify,rpc,storage,onReject=/** @type {(code:string)=>void} */(()=>{}),clock=()=>Date.now()}){
 return async request=>{
  const headers={'cache-control':'private, no-store','content-type':'application/json; charset=utf-8','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; frame-ancestors 'none'"};
  const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
  // No browser CORS, no caller-supplied object paths or maintenance parameters.
  if(request.method!=='POST'||request.headers.has('origin'))return json({ok:false,error:'unavailable'},403);
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')||Number(request.headers.get('content-length')||0)>64)return json({ok:false,error:'invalid_input'},400);
  const authorization=request.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_.-]{1,12000}$/.test(authorization))return json({ok:false,error:'unavailable'},401);
  let identity;try{identity=await verify(authorization.slice(7));}catch(e){
   // Static, bounded category; not the exception text, claim values, JWT, or request.
   const code=['oidc_time','oidc_run','oidc_scope','invalid_token','invalid_keyset','invalid_key','invalid_signature','keyset_unavailable'].includes(e?.message)?e.message:'oidc_unknown';
   try{onReject(code);}catch{}
   return json({ok:false,error:'unavailable'},403);
  }
  let body;try{body=JSON.parse(await boundedBody(request,64));}catch{return json({ok:false,error:'invalid_input'},400);}
  if(!object(body)||Object.keys(body).length!==1||body.action!=='maintenance')return json({ok:false,error:'invalid_input'},400);
  const lease={p_jti_hash:identity.jtiHash,p_expires_at:identity.expiresAt};
  let started;try{started=await rpc('kx_sid_portrait_maintenance_begin_v2',lease);if(started?.accepted!==true||typeof started.probe_required!=='boolean')return json({ok:false,error:'busy'},409);}catch{return json({ok:false,error:'unavailable'},503);}
  // Reserve time for the final transactional receipt before the 120-second caller timeout.
  const deadline=clock()+95000;
  let purged=0,failed=0,probeOk=null;
  if(started.probe_required){try{probeOk=await storage.probe()===true;}catch{probeOk=false;}if(!probeOk)failed++;}
  try{
   const limit=25-failed;
   const rows=await rpc('kx_sid_portrait_cleanup_candidates_v1',{p_limit:limit});
   if(!Array.isArray(rows)||rows.length>limit)throw Error('invalid_candidates');
   for(let i=0;i<rows.length;i++){
    const row=rows[i];
    if(clock()+20000>deadline){failed+=rows.length-i;break;}
    if(!object(row)||!keyValid(row.key,row.id)){failed++;continue;}
    try{if(await storage.remove(row.key)&&await rpc('kx_sid_portrait_cleanup_confirm_v1',{p_id:row.id})===true)purged++;else failed++;}catch{failed++;}
   }
  }catch{failed=Math.max(1,Math.min(25-purged,failed));}
  try{
   // A successful HTTP response alone is not activation evidence: the DB must atomically record this exact run.
   if(await rpc('kx_sid_portrait_maintenance_finish_v2',{p_jti_hash:identity.jtiHash,p_purged:purged,p_failed:failed,p_probe_ok:probeOk})!==true)return json({ok:false,error:'unavailable'},503);
  }catch{return json({ok:false,error:'unavailable'},503);}
  return json({ok:failed===0,purged,failed},failed?503:200);
 };
}
