// STAGED Node service adapter. Do not deploy until the provider/runtime gate is passed.
import {createHash} from 'node:crypto';
import {createImageHandler} from './group-image-handler.mjs';import {sharpCodec} from './sharp-codec.mjs';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const bucket='kx-group-images-r313';const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const deny=()=>new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
export function stagedImageEndpoint({base,anonKey,serviceKey,enabled=false,fetcher=fetch,codec=sharpCodec}){
 if(!enabled)return async()=>deny();
 const url=new URL(base);if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!anonKey||!serviceKey||anonKey===serviceKey)throw Error('IMAGE_BACKEND_CONFIGURATION');
 const origin=url.origin,serviceHeaders={apikey:serviceKey,authorization:`Bearer ${serviceKey}`};
 const bounded=async(response)=>{if(!response.ok)return null;const length=Number(response.headers.get('content-length'));if(length>2097152)return null;const reader=response.body?.getReader();if(!reader)return null;const chunks=[];let total=0;try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>2097152){await reader.cancel();return null;}chunks.push(value);}}finally{reader.releaseLock();}const bytes=Buffer.concat(chunks,total);return {bytes,digest:digest(bytes)};};
 const storageUrl=key=>`${origin}/storage/v1/object/${bucket}/${key}`;
 async function auth(request){const authorization=request.headers.get('authorization');if(!authorization||!/^Bearer [^\s]+$/.test(authorization))return null;const res=await fetcher(`${origin}/auth/v1/user`,{headers:{apikey:anonKey,authorization},signal:AbortSignal.timeout(8000)});if(!res.ok)return null;const user=await res.json();return uuid.test(user.id)&&user.email_confirmed_at?user.id:null;}
 const rpc=async(a,c,k,r,op,p={})=>{const res=await fetcher(`${origin}/rest/v1/rpc/app_kx_group_image_r313`,{method:'POST',headers:{...serviceHeaders,'content-type':'application/json'},body:JSON.stringify({a,c,k,r,op,p}),signal:AbortSignal.timeout(8000)});if(!res.ok)throw Error('IMAGE_UNAVAILABLE');return res.json();};
 const storage={read:async key=>bounded(await fetcher(`${origin}/storage/v1/object/authenticated/${bucket}/${key}`,{headers:serviceHeaders,signal:AbortSignal.timeout(8000)})),async putIfAbsent(key,bytes,expected){const res=await fetcher(storageUrl(key),{method:'POST',headers:{...serviceHeaders,'content-type':'image/webp','x-upsert':'false','cache-control':'0'},body:bytes,signal:AbortSignal.timeout(8000)});if(!res.ok&&![400,409].includes(res.status))return null;const stored=await storage.read(key);return stored?.digest===expected?stored:null;}};
 return async request=>{
  try{const u=new URL(request.url),c=u.searchParams.get('club'),k=u.searchParams.get('kind'),r=u.searchParams.get('room'),op=u.searchParams.get('action');if(!uuid.test(c)||!uuid.test(r)||!['base','private'].includes(k))return deny();
   const handler=createImageHandler({authenticate:auth,codec,storage,ledger:{mayPost:(a,r)=>rpc(a,c,k,r,'mayPost'),reserve:(a,r,q,m)=>rpc(a,c,k,r,'reserve',{...m,requestId:q}),finalize:(a,r,id,m)=>rpc(a,c,k,r,'finalize',{...m,id}),visible:(a,r,id)=>rpc(a,c,k,r,'visible',{id})}});
   if(op==='upload'&&request.method==='POST')return handler.upload(request,{roomId:r,requestId:u.searchParams.get('request')||''});
   if(op==='download'&&request.method==='GET')return handler.download(request,{roomId:r,id:u.searchParams.get('id')||''});
   if(op==='list'&&request.method==='GET'){const a=await auth(request),ids=u.searchParams.getAll('message');if(!a||ids.length>60||ids.some(id=>!uuid.test(id)))return deny();return Response.json(await rpc(a,c,k,r,'list',{messageIds:ids}),{headers:{'Cache-Control':'private, no-store'}});}
   return deny();
  }catch{return deny();}
 };
}

