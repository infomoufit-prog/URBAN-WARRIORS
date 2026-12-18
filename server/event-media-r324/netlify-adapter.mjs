import {boundedBody,createEventMediaTransport} from '../../supabase/functions/event-private-media-r322/transport.mjs';

const prod='https://poggsobhtutbuagjiydc.supabase.co',test='https://ltsqqpgsjmkyhxtgnsbx.supabase.co';
const bucket='kx-private-event-media-r322',uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const limit=4*1024*1024,outputLimit=limit-65536;
const blocked=()=>new Response(null,{status:404,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
function originOf(raw){try{const u=new URL(raw);return u.protocol==='https:'&&u.origin===raw&&!u.username&&!u.password?u.origin:'';}catch{return '';}}
export function eventMediaGateway(env,{fetchImpl=fetch,codec}={}){
 const site=originOf(env.KX_EVENTS_MEDIA_WEB_ORIGIN||''),project=originOf(env.KX_EVENTS_MEDIA_SUPABASE_URL||'');
 const production=site==='https://kombax.es';
 const service=env.KX_EVENTS_MEDIA_SERVICE_ROLE_KEY,anon=env.KX_EVENTS_MEDIA_PUBLISHABLE_KEY;
 const allowed=new Set(String(env.KX_EVENTS_MEDIA_EVENT_IDS||'').split(',').map(s=>s.trim().toLowerCase()).filter(x=>uuid.test(x)));
 const validSite=Boolean(site&&(production?project===prod:project===test&&!['https://www.kombax.es','https://urban01.netlify.app'].includes(site)));
 const on=env.KX_EVENTS_MEDIA_ENABLED==='true'&&validSite&&Boolean(service&&anon&&allowed.size&&codec);
 if(!on)return blocked;
 const fetchPath=(path,opts={})=>fetchImpl(project+path,{...opts,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8500)});
 const authHeaders=service.startsWith('sb_secret_')?{apikey:service}:{apikey:service,Authorization:'Bearer '+service};
 const storagePath=k=>'/storage/v1/object/'+bucket+'/'+k;
 const read=async k=>{
  const res=await fetchPath('/storage/v1/object/authenticated/'+bucket+'/'+k,{headers:authHeaders});
  if(!res.ok)return null;
  const mime=(res.headers.get('content-type')||'').split(';')[0];
  return {mime,bytes:await boundedBody(res.body,outputLimit)};
 };
 const scope=async x=>{
  const reservation=['reserve','finalize'].includes(x.op); const res=await fetchPath('/rest/v1/rpc/'+(reservation?'app_kx_event_media_reserve_r330':'app_kx_event_media_r321'),{method:'POST',
   headers:{...authHeaders,'Content-Type':'application/json'},
   body:JSON.stringify({e:x.e,r:x.r,a:x.a,op:x.op,i:x.i??null,q:x.q??null,m:x.m??null,n:x.n??null,...(reservation?{h:x.h}: {})})});
  return res.ok&&await res.json()===true;
 };
 const handler=createEventMediaTransport({enabled:true,multipartLimit:limit,maxVideoBytes:outputLimit,corsOrigin:site,codec,
  eventAllowed:id=>allowed.has(id.toLowerCase()),scope,reservationRequired:true,
  auth:async authorization=>{
   const res=await fetchPath('/auth/v1/user',{headers:{apikey:anon,Authorization:authorization}});
   if(!res.ok)return null;
   const obj=await res.json();
   return obj?.email_confirmed_at&&!obj.is_anonymous?obj.id:null;
  },
  storage:{read,putIfAbsent:async(k,bytes,mime)=>{
   const res=await fetchPath(storagePath(k),{method:'POST',headers:{...authHeaders,'x-upsert':'false','Content-Type':mime,'Cache-Control':'no-store'},body:bytes});
   if(res.ok)return true;
   if(res.status!==400&&res.status!==409)return false;
   const old=await read(k);
   return Boolean(old?.mime===mime&&old.bytes.length===bytes.length&&bytes.every((b,i)=>old.bytes[i]===b));
  }}
 });
 return request=>new URL(request.url).origin===site?handler(request):blocked();
}
