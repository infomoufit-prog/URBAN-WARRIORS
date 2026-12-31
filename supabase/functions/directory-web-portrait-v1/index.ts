// Staged only. No deployment from this branch. Private service transport; no service key in client.
import jpeg from 'npm:jpeg-js@0.4.4';
import {createWebPortraitTransport} from './transport.mjs';
function keyFromMap(raw:string|undefined){try{const m=JSON.parse(raw||'{}');return String(m.default||Object.values(m)[0]||'');}catch{return '';}}
const url=(Deno.env.get('SUPABASE_URL')||'').replace(/\/+$/,'');
const anon=keyFromMap(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'))||Deno.env.get('SUPABASE_ANON_KEY')||'';
const service=keyFromMap(Deno.env.get('SUPABASE_SECRET_KEYS'))||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const origins=new Set((Deno.env.get('KX_DIRECTORY_PHOTO_ALLOWED_ORIGINS')||'https://kombax.es,https://www.kombax.es').split(',').map(s=>s.trim()).filter(Boolean));
const ready=()=>Boolean(url&&anon&&service);
const h={apikey:service,Authorization:`Bearer ${service}`};
const call=(path:string,opts:RequestInit={})=>{if(!ready())throw Error('UNAVAILABLE');return fetch(url+path,{...opts,redirect:'error',signal:AbortSignal.timeout(15000)});};
const auth=async(request:Request)=>{
 const authorization=request.headers.get('authorization')||'';if(!/^Bearer [^\s]+$/i.test(authorization))return null;
 const r=await call('/auth/v1/user',{headers:{apikey:anon,Authorization:authorization},cache:'no-store'});if(!r.ok)return null;
 const user=await r.json();
 // /auth/v1/user has authenticated this exact token. Bind authorization also to
 // its signed session_id; SQL checks the live auth.sessions row on each RPC.
 try{const part=authorization.split(' ')[1].split('.')[1];const decoded=atob(part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'='));const claims=JSON.parse(new TextDecoder().decode(Uint8Array.from(decoded,c=>c.charCodeAt(0))));return claims.sub===user.id?{id:user.id,session:claims.session_id}:null;}catch{return null;}
};
const rpc=async(name:string,args:Record<string,unknown>)=>{const r=await call('/rest/v1/rpc/'+name,{method:'POST',headers:{...h,'content-type':'application/json'},body:JSON.stringify(args)});if(!r.ok)throw Error('RPC_FAILED');return r.json();};
const preflight=async(request:Request,competitor:string|{club:string,member:string,consentVersion:string}|{federation:string,directory:string,consentVersion:string})=>{
 const authorization=request.headers.get('authorization')||'';
 const fed=typeof competitor!=='string'&&'federation' in competitor;const club=typeof competitor!=='string'&&'club' in competitor;const member=club&&competitor.consentVersion==='member-private-photo-20241';
 const r=await call('/rest/v1/rpc/'+(fed?'kx_federation_portrait_status_20250':member?'kx_member_sport_portrait_status_20241':club?'kx_club_fighter_portrait_status_20241':'kx_directory_web_portrait_status_v1'),{method:'POST',headers:{apikey:anon,Authorization:authorization,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(fed?{p_fed:competitor.federation,p_directory:competitor.directory}:club?{p_club:competitor.club,p_socio:competitor.member}:{p_competitor:competitor})});
 if(!r.ok)throw Error('UNAVAILABLE');return r.json();
};
Deno.serve(createWebPortraitTransport({enabled:ready,origins,authenticate:auth,preflight,rpc,codec:jpeg}));
