// Staged only. No deployment from this branch. Private service transport; no service key in client.
import jpeg from 'npm:jpeg-js@0.4.4';
import {createClubPortraitTransport} from './transport.mjs';
const bucket='kx-club-card-portrait-v1';
function keyFromMap(raw:string|undefined){try{const m=JSON.parse(raw||'{}');return String(m.default||Object.values(m)[0]||'');}catch{return '';}}
const url=(Deno.env.get('SUPABASE_URL')||'').replace(/\/+$/,'');
const anon=keyFromMap(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'))||Deno.env.get('SUPABASE_ANON_KEY')||'';
const service=keyFromMap(Deno.env.get('SUPABASE_SECRET_KEYS'))||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const origins=new Set((Deno.env.get('KX_CC_PHOTO_ALLOWED_ORIGINS')||'https://kombax.es,https://www.kombax.es').split(',').map(s=>s.trim()).filter(Boolean));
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
async function read(key:string){
 const r=await call('/storage/v1/object/authenticated/'+bucket+'/'+key,{headers:h,cache:'no-store'});
 if(!r.ok||(r.headers.get('content-type')||'').split(';')[0]!=='image/jpeg'||Number(r.headers.get('content-length')||0)>524288)throw Error('UNAVAILABLE');
 const reader=r.body?.getReader();if(!reader)throw Error('UNAVAILABLE');const parts:Uint8Array[]=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>524288){await reader.cancel();throw Error('UNAVAILABLE');}parts.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);let at=0;for(const p of parts){bytes.set(p,at);at+=p.length;}return bytes;
}
const storage={read,putIfAbsent:async(key:string,bytes:Uint8Array)=>{
 const r=await call('/storage/v1/object/'+bucket+'/'+key,{method:'POST',headers:{...h,'Content-Type':'image/jpeg','x-upsert':'false','Cache-Control':'no-store'},body:Uint8Array.from(bytes).buffer});if(!r.ok)throw Error('UPLOAD_FAILED');
},remove:async(key:string)=>{
 const r=await call('/storage/v1/object/'+bucket,{method:'DELETE',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[key]})});return r.ok;
}};
async function maintenanceAuthorized(request:Request){
 const secret=Deno.env.get('KX_CC_PHOTO_MAINTENANCE_SECRET')||'',provided=request.headers.get('x-kx-cc-photo-maintenance')||'';
 if(!secret||!provided||provided.length>512||secret.length<32)return false;
 const encode=(s:string)=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)).then(a=>new Uint8Array(a));
 const [a,b]=await Promise.all([encode(secret),encode(provided)]);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
// The DB is the explicit photo kill switch. The separate maintenance gate fails every stale write closed.
Deno.serve(createClubPortraitTransport({enabled:()=>ready(),origins,authenticate:auth,rpc,storage,codec:jpeg,maintenanceAuthorized}));
