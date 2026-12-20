import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const makeStorage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
Object.defineProperty(globalThis,'localStorage',{value:makeStorage(),configurable:true});
Object.defineProperty(globalThis,'sessionStorage',{value:makeStorage(),configurable:true});
globalThis.window={UW_CONFIG:{supabase:{url:'https://auth-test.invalid',anonKey:'qa-only'}}};
let mode='ok',calls=[];
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
globalThis.fetch=async (url, opts)=>{
 const p=new URL(url);assert.equal(p.origin,'https://auth-test.invalid');
 const body=opts.body?JSON.parse(opts.body):null;calls.push({path:p.pathname+p.search,body,authorization:opts.headers.Authorization??null});
 if(p.pathname==='/auth/v1/token'){
   if(mode==='credentials')return json({msg:'Invalid login credentials',code:'invalid_credentials'},401);
   if(mode==='unconfirmed')return json({msg:'Email not confirmed',code:'email_not_confirmed'},400);
   return json({access_token:'fake-auth-session',refresh_token:'fake-auth-refresh',user:{id:'qa',email:'qa@example.invalid'}});
 }
 if(p.pathname==='/auth/v1/recover'){
   if(mode==='notfound')return json({msg:'User not found'},400);
   if(mode==='ratelimit')return json({msg:'Rate limit',code:'over_email_send_rate_limit'},429);
   return json({});
 }
 if(p.pathname==='/auth/v1/verify') return mode==='expired'?json({msg:'Token has expired or is invalid',code:'otp_expired'},403):json({access_token:'fake-recovery-session',refresh_token:'fake-recovery-refresh'});
 if(p.pathname==='/auth/v1/user')return mode==='weak'?json({msg:'Invalid password: does not meet password policy',code:'weak_password'},422):mode==='network'?json({msg:'Unavailable'},503):json({});
 if(p.pathname==='/auth/v1/logout')return json({});
 throw Error('Unexpected mocked route');
};
const {client,backend}=await import('../web/js/core/backend.js');const {humanError}=await import('../web/js/core/utils.js');
// This regression asserts Spanish UI copy; do not inherit the CI runner locale.
const {initializeLocale,getLocale}=await import('../web/js/i18n/index.js');initializeLocale({accountLocale:'es'});assert.equal(getLocale(),'es');
await client.signIn(' QA@EXAMPLE.INVALID ',' synthetic-password ');assert.equal(client.session.user.id,'qa');
assert.deepEqual(calls.at(-1).body,{email:'qa@example.invalid',password:' synthetic-password '});
const stored=localStorage.getItem('uw2_supabase_session');
mode='credentials';await assert.rejects(client.signIn('qa@example.invalid','incorrect'),e=>e.code==='invalid_credentials'&&/correo o la contrase/.test(humanError(e)));assert.equal(localStorage.getItem('uw2_supabase_session'),stored);
mode='unconfirmed';await assert.rejects(client.signIn('qa@example.invalid','synthetic-password'),e=>e.code==='email_not_confirmed'&&/no est.* confirmado/.test(humanError(e)));
mode='ok';await backend.requestPasswordRecovery(' QA@EXAMPLE.INVALID ');assert.equal(calls.at(-1).body.email,'qa@example.invalid');assert.equal(calls.at(-1).authorization,null);
mode='notfound';assert.equal((await backend.requestPasswordRecovery('qa@example.invalid')).accepted,true);
mode='ratelimit';await assert.rejects(backend.requestPasswordRecovery('qa@example.invalid'),/demasiado/);
calls=[];mode='expired';const req={email:'qa@example.invalid',token:'123456',password:'fake-password'};
await assert.rejects(backend.completePasswordRecovery(req),e=>e.code==='KX_RECOVERY_CODE');assert.deepEqual(calls.map(x=>x.path),['/auth/v1/verify']);assert.equal(localStorage.getItem('uw2_supabase_session'),stored);
calls=[];mode='ok';await backend.completePasswordRecovery(req);assert.deepEqual(calls.map(x=>x.path),['/auth/v1/verify','/auth/v1/user','/auth/v1/logout?scope=local']);assert.equal(calls[1].authorization,'Bearer fake-recovery-session');assert.equal(calls[2].authorization,'Bearer fake-recovery-session');assert.equal(client.session.access_token,'fake-auth-session');assert.equal(localStorage.getItem('uw2_supabase_session'),stored);
calls=[];mode='weak';await assert.rejects(backend.completePasswordRecovery(req),e=>e.code==='KX_RECOVERY_PASSWORD'&&!/caducado/.test(humanError(e)));assert.equal(calls.at(-1).path,'/auth/v1/logout?scope=local');
calls=[];mode='network';await assert.rejects(backend.completePasswordRecovery(req),e=>e.code==='KX_RECOVERY_UNCONFIRMED'&&/confirmar/.test(humanError(e)));assert.equal(localStorage.getItem('uw2_supabase_session'),stored);
calls=[];await assert.rejects(backend.completePasswordRecovery({...req,token:'abc'}),/6 d/);assert.equal(calls.length,0);
const ui=await readFile(new URL('../web/js/modules/gateway.js',import.meta.url),'utf8');
const callback=ui.match(/onComplete:email=>openGlobalAuth\(\{([^}]+)\}\)/)?.[1];assert.ok(callback,'Recovery returns to account sign-in');
for(const value of ['onBack','pendingType',"mode:'login'",'onAuthenticated','prefillEmail:email'])assert.ok(callback.includes(value),value);
console.log('PASS acceso y recuperacion: 22 comprobaciones con API simulada; ningun correo ni llamada real.');
