// REVIEW ONLY. Independent event-specific holder upload; never reads any old portrait.
import jpeg from 'npm:jpeg-js@0.4.4';
import {createArenaEventPortraitTransport} from './transport.mjs';
function keyFromMap(raw:string|undefined){try{const m=JSON.parse(raw||'{}');return String(m.default||Object.values(m)[0]||'');}catch{return '';}}
const url=(Deno.env.get('SUPABASE_URL')||'').replace(/\/+$/,'');
const anon=keyFromMap(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'))||Deno.env.get('SUPABASE_ANON_KEY')||'';
const service=keyFromMap(Deno.env.get('SUPABASE_SECRET_KEYS'))||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const origins=new Set((Deno.env.get('KX_ARENA_EVENT_PORTRAIT_ALLOWED_ORIGINS')||'https://kombax.es,https://www.kombax.es').split(',').map(s=>s.trim()).filter(Boolean));
const ready=()=>Boolean(url&&anon&&service&&Deno.env.get('KX_ARENA_EVENT_PORTRAIT_UPLOAD_ENABLED')==='true');
const call=(path:string,opts:RequestInit={})=>{if(!ready())throw Error('UNAVAILABLE');return fetch(url+path,{...opts,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});};
const authenticate=async(request:Request)=>{
 const authorization=request.headers.get('authorization')||'';if(!/^Bearer [^\s]+$/i.test(authorization))return null;
 const r=await call('/auth/v1/user',{headers:{apikey:anon,Authorization:authorization}});if(!r.ok)return null;
 const user=await r.json();
 // /auth/v1/user verified this exact token. SQL also locks/checks its live auth.sessions row.
 try{const part=authorization.split(' ')[1].split('.')[1];const decoded=atob(part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'='));const claims=JSON.parse(new TextDecoder().decode(Uint8Array.from(decoded,c=>c.charCodeAt(0))));return claims.sub===user.id?{id:user.id,session:claims.session_id}:null;}catch{return null;}
};
const preflight=async(request:Request,p:{club:string,event:string,registration:string})=>{
 const r=await call('/rest/v1/rpc/kx_arena_portrait_choice_status_next',{method:'POST',headers:{apikey:anon,Authorization:request.headers.get('authorization')||'','Content-Type':'application/json'},body:JSON.stringify({p_club:p.club,p_event:p.event,p_registration:p.registration})});if(!r.ok)throw Error('UNAVAILABLE');return r.json();
};
const rpc=async(name:string,args:Record<string,unknown>)=>{if(name!=='kx_arena_portrait_upload_next')throw Error('UNAVAILABLE');const r=await call('/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json'},body:JSON.stringify(args)});if(!r.ok)throw Error('UNAVAILABLE');return r.json();};
Deno.serve(createArenaEventPortraitTransport({enabled:ready,origins,authenticate,preflight,rpc,codec:jpeg}));
