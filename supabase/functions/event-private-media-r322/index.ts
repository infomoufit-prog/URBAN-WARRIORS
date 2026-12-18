// Staged test-only Edge candidate. No handler can upload until a maintained codec is integrated.
import { boundedBody, createEventMediaTransport } from './transport.mjs';
const sandbox='https://ltsqqpgsjmkyhxtgnsbx.supabase.co';
const project=Deno.env.get('SUPABASE_URL');
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const anon=Deno.env.get('SUPABASE_ANON_KEY');
const allowed=new Set((Deno.env.get('KX_EVENT_MEDIA_TEST_EVENTS')||'').split(',').map(s=>s.trim()).filter(Boolean));
const ready=Deno.env.get('KX_EVENT_MEDIA_TEST_MODE')==='enabled'&&project===sandbox&&Boolean(key&&anon&&allowed.size);
const scopeHeaders={apikey:key||'',Authorization:'Bearer '+(key||'')};
const call=async (path,options={})=>fetch(sandbox+path,{...options,redirect:'error'});
const bodyFor=(x)=>JSON.stringify({e:x.e,r:x.r,a:x.a,op:x.op,i:x.i??null,q:x.q??null,m:x.m??null,n:x.n??null});
const path=k=>'/storage/v1/object/kx-private-event-media-r322/'+k;
const read=async k=>{
 const res=await call('/storage/v1/object/authenticated/kx-private-event-media-r322/'+k,{headers:scopeHeaders});
 if(!res.ok)return null;
 const mime=(res.headers.get('content-type')||'').split(';')[0];
 return {mime,bytes:await boundedBody(res.body,6291456)};
};
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>b[i]===v);
const cors=Deno.env.get('KX_EVENT_MEDIA_TEST_ORIGIN')||'';
const core=createEventMediaTransport({enabled:ready,eventAllowed:e=>allowed.has(e),corsOrigin:cors,
 auth:async authorization=>{
  const res=await call('/auth/v1/user',{headers:{apikey:anon||'',Authorization:authorization}});
  return res.ok?(await res.json()).id:null;
 },
 scope:async args=>{
  const res=await call('/rest/v1/rpc/app_kx_event_media_r321',{method:'POST',headers:{...scopeHeaders,'Content-Type':'application/json'},body:bodyFor(args)});
  return res.ok&&await res.json()===true;
 },
 storage:{read,putIfAbsent:async(k,bytes,mime)=>{
  const res=await call(path(k),{method:'POST',headers:{...scopeHeaders,'x-upsert':'false','Content-Type':mime,'Cache-Control':'no-store'},body:bytes});
  if(res.ok)return true;
  if(res.status!==400&&res.status!==409)return false;
  const prior=await read(k);
  return Boolean(prior?.mime===mime&&equal(prior.bytes,bytes));
 }}
 // Intentionally no codec injection: upload remains unavailable over hosted Edge.
});
Deno.serve(core);
