import {client} from './backend.js';
const bucket='kx-event-publication-evidence',limit=10*1024*1024;
const pathOk=path=>typeof path==='string'&&/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.pdf$/i.test(path);
export async function uploadPublicationPdf(file,path,actorId,valid){
 const assert=()=>{if(!valid()||client.session?.user?.id!==actorId||!client.session?.access_token||!pathOk(path))throw Error('EVENT_CONTEXT_CHANGED');};
 assert();
 if(!file||file.type!=='application/pdf'||file.size<5||file.size>limit||new TextDecoder().decode(await file.slice(0,5).arrayBuffer())!=='%PDF-')throw Error('EVENT_PUB_EVIDENCE_INVALID');
 await client.fresh();assert();
 const response=await fetch(client.url+'/storage/v1/object/'+bucket+'/'+path,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/pdf',Authorization:'Bearer '+client.session.access_token,'x-upsert':'false'},body:file,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(60000)});assert();if(!response.ok)throw Error('EVENT_PUB_UPLOAD_FAILED');
}
export async function signPublicationPdf(path,actorId,valid){
 const assert=()=>{if(!valid()||client.session?.user?.id!==actorId||!client.session?.access_token||!pathOk(path))throw Error('EVENT_CONTEXT_CHANGED');};
 assert();await client.fresh();assert();
 const response=await fetch(client.url+'/storage/v1/object/sign/'+bucket+'/'+path,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+client.session.access_token},body:JSON.stringify({expiresIn:60}),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});assert();if(!response.ok)throw Error('EVENT_PUB_ACCESS_FAILED');
 const out=await response.json();assert();const raw=out?.signedURL;if(typeof raw!=='string')throw Error('EVENT_PUB_ACCESS_FAILED');
 const origin=new URL(client.url).origin,u=new URL(raw.startsWith('/object/sign/')?'/storage/v1'+raw:raw,origin);
 if(u.origin!==origin||u.pathname!=='/storage/v1/object/sign/'+bucket+'/'+path||!u.searchParams.get('token'))throw Error('EVENT_PUB_ACCESS_FAILED');
 return u.href;
}
