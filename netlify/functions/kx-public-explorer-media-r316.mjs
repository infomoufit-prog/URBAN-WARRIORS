// Default closed. Only returns bytes for an explicitly reviewed editorial item, never old Social objects.
const idRe=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;const no=()=>new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
export function createPublicMediaHandler({enabled=false,base,serviceKey,fetcher=fetch}){if(!enabled)return async()=>no();const u=new URL(base);if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||typeof serviceKey!=='string'||!serviceKey.trim()||serviceKey.startsWith('sb_publishable_'))throw Error('MEDIA_CONFIG');
 // Modern opaque keys belong only in apikey; legacy service-role JWTs also use Bearer. Never forward a key on a redirect.
 const headers=serviceKey.startsWith('sb_secret_')?{apikey:serviceKey}:{apikey:serviceKey,Authorization:'Bearer '+serviceKey};
 async function lookup(id){const r=await fetcher(u.origin+'/rest/v1/rpc/app_kx_public_media_lookup_r316',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_id:id}),signal:AbortSignal.timeout(8000),redirect:'error',cache:'no-store'});if(!r.ok)return null;const rows=await r.json();if(!Array.isArray(rows)||rows.length!==1)return null;const row=rows[0];return ['photo','video'].includes(row.kind)&&row.media_key===id+(row.kind==='photo'?'.webp':'.mp4')?row:null;}
 return async request=>{try{if(request.method!=='GET')return no();const id=new URL(request.url).searchParams.get('id');if(!idRe.test(id))return no();const row=await lookup(id);if(!row)return no();const r=await fetcher(u.origin+'/storage/v1/object/authenticated/kx-public-explorer-r316/'+row.media_key,{headers,signal:AbortSignal.timeout(10000),cache:'no-store',redirect:'error'});const type=row.kind==='photo'?'image/webp':'video/mp4';if(!r.ok||r.headers.get('Content-Type')?.split(';')[0]!==type||Number(r.headers.get('Content-Length'))>4194304)return no();let size=0;const chunks=[];for await(const chunk of r.body){size+=chunk.length;if(size>4194304)return no();chunks.push(chunk);}const fresh=await lookup(id);if(!fresh||fresh.media_key!==row.media_key||fresh.kind!==row.kind)return no();const bytes=Buffer.concat(chunks,size);return mediaResponse(request,bytes,type);}catch{return no();}};
}
export default async function handler(req){try{return await createPublicMediaHandler({enabled:process.env.KX_PUBLIC_EXPLORER_R316_ENABLED==='true',base:process.env.KX_PUBLIC_EXPLORER_SUPABASE_URL,serviceKey:process.env.KX_PUBLIC_EXPLORER_SERVICE_ROLE_KEY})(req);}catch{return no();}}

function mediaResponse(request,bytes,type){
 const length=bytes.length,h={'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
 const range=request.headers.get('Range');
 if(type!=='video/mp4'||!range)return new Response(bytes,{headers:{...h,'Content-Length':String(length),...(type==='video/mp4'?{'Accept-Ranges':'bytes'}:{})}});
 const reject=()=>new Response(null,{status:416,headers:{'Cache-Control':'private, no-store','Content-Range':'bytes */'+length,'Accept-Ranges':'bytes'}});
 const match=/^bytes=(\d{0,14})-(\d{0,14})$/.exec(range.trim());if(!match||!(match[1]||match[2])||length===0)return reject();
 const suffix=match[1]?null:Number(match[2]);if(suffix!==null&&suffix<1)return reject();
 const start=suffix!==null?Math.max(0,length-suffix):Number(match[1]);
 const end=suffix!==null||!match[2]?length-1:Math.min(length-1,Number(match[2]));
 if(start>end||start>=length)return reject();
 return new Response(bytes.subarray(start,end+1),{status:206,headers:{...h,'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+length,'Content-Length':String(end-start+1)}});
}
