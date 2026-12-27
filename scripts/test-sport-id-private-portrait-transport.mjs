import assert from 'node:assert/strict';
import {createPortraitTransport,sanitizePortrait,sha256,CONSENT} from '../supabase/functions/sport-id-portrait-v1/transport.mjs';
const jpeg=(await import(process.env.KX_SID_JPEG_JS_PATH||'jpeg-js')).default;
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const fixture=()=>{const data=new Uint8Array(360*460*4);for(let i=0;i<data.length;i+=4){data[i]=97;data[i+1]=130;data[i+2]=153;data[i+3]=255;}return jpeg.encode({width:360,height:460,data,comments:['QA ONLY COMMENT NOT TO STORE']},90).data;};
const raw=fixture(),base64=Buffer.from(raw).toString('base64'),clean=sanitizePortrait(jpeg,base64);
assert.ok(!Buffer.from(clean).includes('QA ONLY COMMENT NOT TO STORE'));assert.equal(jpeg.decode(clean).width,360);assert.equal(jpeg.decode(clean).height,460);
assert.throws(()=>sanitizePortrait(jpeg,Buffer.from('<svg></svg>').toString('base64')));
assert.throws(()=>sanitizePortrait(jpeg,Buffer.from(jpeg.encode({width:1,height:1,data:new Uint8Array(4)},90).data).toString('base64')));
assert.throws(()=>sanitizePortrait(jpeg,Buffer.alloc(524289,1).toString('base64')));
assert.throws(()=>sanitizePortrait(jpeg,Buffer.from(raw.slice(0,raw.length-2)).toString('base64')));
const oversized=Buffer.from(raw);const sof=oversized.indexOf(Buffer.from([255,192]));assert.ok(sof>0);oversized.writeUInt16BE(4096,sof+5);let decoded=false;
assert.throws(()=>sanitizePortrait({decode(){decoded=true;}},oversized.toString('base64')));assert.equal(decoded,false);
assert.throws(()=>sanitizePortrait(jpeg,Buffer.concat([Buffer.from(raw.slice(0,sof+6)),Buffer.from([255,217])]).toString('base64')));
let count=1;console.log('PASS 1 bounded decode/re-encode with real pinned JPEG codec; strips comments and rejects invalid input');
const ok=s=>console.log('PASS '+(++count)+' '+s);
let enabled=true,gateFailure=false,gateCalls=0,writeReady=true,auth={id:id(1),session:id(2)},current=null,reserved=null,retire=[],uploaded=new Map(),calls=[],afterStorageRead=null,epoch=null,preReserve=null;
const body={card:id(3),token:id(4),revision:'2026-01-01T00:00:00Z'};
const handler=createPortraitTransport({enabled:async()=>{gateCalls++;if(gateFailure)throw Error('DB_UNAVAILABLE');return enabled;},writeReady:async()=>writeReady,origins:new Set(['https://kombax.test']),authenticate:async r=>r.headers.get('authorization')==='Bearer valid'?auth:null,maintenanceAuthorized:async r=>r.headers.get('x-kx-test')==='yes',codec:jpeg,
 rpc:async(name,p)=>{calls.push([name,p]);if(name.endsWith('cleanup_candidates_v1'))return retire;
  if(name.endsWith('cleanup_confirm_v1'))return retire.some(v=>v.id===p.p_id&&!uploaded.has(v.key));
  if(name.endsWith('withdraw_account_v1')){if(p.p_actor!==id(1)||p.p_session!==id(2))throw Error('UNAVAILABLE');if(current)retire.push(current);if(reserved)retire.push(reserved);current=null;reserved=null;epoch=id(99);return true;}
  if(p.p_actor!==id(1)||p.p_session!==id(2)||p.p_card!==body.card||p.p_token!==body.token||p.p_revision!==body.revision)throw Error('UNAVAILABLE');
  if(name.endsWith('read_v1'))return current;
  if(name.endsWith('save_epoch_v1'))return epoch;
  if(name.endsWith('reserve_epoch_v1')){if(preReserve)preReserve();if(p.p_epoch!==epoch)throw Error('STALE');reserved={id:id(5),key:body.card+'/'+id(5)+'.jpg',state:'reserved',sha256:p.p_sha256,size:p.p_size};return reserved;}
  if(name.endsWith('attach_v1')){if(!reserved||current!==null)throw Error('STALE');current={...reserved,state:'attached'};return {id:current.id};}
  if(name.endsWith('remove_v1')){if(current?.id!==p.p_expected)throw Error('STALE');retire.push(current);current=null;return true;}
  throw Error('unexpected');},storage:{putIfAbsent:async(k,b)=>{if(uploaded.has(k))throw Error('existing');uploaded.set(k,b);},read:async k=>{const b=uploaded.get(k);if(afterStorageRead)afterStorageRead();if(!b)throw Error('missing');return b;},remove:async k=>{uploaded.delete(k);return true;}}});
async function call(params,{origin='https://kombax.test',token='Bearer valid',headers={}}={}){const h={'content-type':'application/json',authorization:token,...headers};if(origin)h.origin=origin;const r=await handler(new Request('https://edge.test/',{method:'POST',headers:h,body:JSON.stringify(params)}));assert.match(r.headers.get('cache-control'),/no-store/);return {status:r.status,...await r.json()};}
assert.equal((await call({...body,action:'read'},{token:'Bearer invalid'})).status,401);assert.equal((await call({...body,action:'read'},{origin:'https://else.test'})).status,403);assert.equal((await call({...body,action:'read',card:id(7)})).status,409);assert.ok(!calls.some(([,p])=>p.p_actor===id(7)));ok('auth + origin + exact server-scoped request rejects other card');
const save={...body,action:'save',requestId:id(6),expected:null,consent:true,consentVersion:CONSENT,jpeg:base64};
assert.equal((await call({...save,consent:false})).status,400);assert.equal((await call({...save,consentVersion:'other'})).status,400);assert.equal((await call({...save,jpeg:'bad'})).status,400);assert.equal(uploaded.size,0);ok('explicit consent and image validation before upload');
enabled=false;assert.equal((await call(save)).status,503);assert.equal((await call({...body,action:'read'})).status,503);enabled=true;ok('backend feature fails closed before storage');
const beforeGate=gateCalls;assert.equal((await call({...body,action:'read'},{token:'Bearer invalid'})).status,401);assert.equal(gateCalls,beforeGate);gateFailure=true;assert.equal((await call(save)).status,503);assert.equal((await call({...body,action:'read'})).status,503);gateFailure=false;assert.equal(uploaded.size,0);ok('async transport operator gate queried only after auth and fails closed on DB error');
writeReady=false;assert.equal((await call(save)).status,503);assert.equal(uploaded.size,0);assert.equal((await call({...body,action:'read'})).write_ready,false);writeReady=true;ok('stale maintenance blocks save before codec/upload; read still enabled');
const result=await call(save);assert.equal(result.ok,true);assert.equal(result.id,id(5));assert.ok(!('key' in result)&&!('photo' in result));const stored=await call({...body,action:'read'});assert.equal(stored.id,id(5));assert.equal(await sha256(Uint8Array.from(Buffer.from(stored.photo,'base64'))),reserved.sha256);assert.ok(!('key' in stored));ok('private storage save and fresh authenticated byte read, no object URL');
const copy=current;afterStorageRead=()=>{current=null;};const revoked=await call({...body,action:'read'});assert.equal(revoked.status,409);assert.ok(!('photo' in revoked));afterStorageRead=null;current=copy;afterStorageRead=()=>{auth=null;};assert.equal((await call({...body,action:'read'})).status,409);afterStorageRead=null;auth={id:id(1),session:id(2)};ok('re-check after Storage read blocks revocation and expired authentication race');
const bytes=uploaded.get(copy.key);uploaded.delete(copy.key);const missing=await call({...body,action:'read'});assert.equal(missing.id,copy.id);assert.equal(missing.unavailable,true);assert.equal(missing.photo,null);uploaded.set(copy.key,bytes);ok('missing bytes gives actionable private state without silently substituting another portrait');
enabled=false;assert.equal((await call({...body,action:'remove',expected:copy.id})).ok,true);assert.equal(current,null);enabled=true;assert.equal((await call({...body,action:'read'})).photo,null);ok('withdrawal remains callable on disabled feature and denies future read');
assert.equal((await call({action:'maintenance'},{origin:null})).status,403);assert.equal((await call({action:'maintenance'},{origin:null,headers:{'x-kx-test':'yes'}})).purged,1);assert.equal(uploaded.size,0);ok('maintenance authorization and confirmed Storage purge');
enabled=false;assert.equal((await call({action:'withdraw_account',actor:id(7)})).status,400);assert.equal((await call({action:'withdraw_account'},{token:'Bearer invalid'})).status,401);const withdrawn=await call({action:'withdraw_account'});assert.deepEqual(withdrawn,{status:200,ok:true});assert.deepEqual(calls.at(-1),['kx_sid_portrait_withdraw_account_v1',{p_actor:id(1),p_session:id(2)}]);ok('account withdrawal independent of flag, no user/card/token input, no photo/PII response');
enabled=true;preReserve=()=>{epoch=id(100);};assert.equal((await call(save)).status,409);assert.equal(uploaded.size,0);preReserve=null;ok('stale pre-decode epoch cannot reserve or upload after account withdrawal');
console.log('RESULT '+count+'/'+count+' PASS · real jpeg-js codec, mocked Edge Auth/RPC/Storage transport');
