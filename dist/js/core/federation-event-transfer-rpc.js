import {client} from './backend.js';
const allowed=new Set(['app_kx_fed_event_transfer_v1','app_kx_event_connection_participants_scoped_v1']);
// Sensitive institutional requests must never use a later account's token
// because SupabaseClient.request refreshes/retries transparently by default.
export async function federationTransferScopedRpc(name,args,actorId,assertCurrent){
 if(!allowed.has(name)||typeof assertCurrent!=='function'||!actorId)throw Error('KX_TRANSFER_SCOPE_REQUIRED');
 assertCurrent();
 if(client.session?.user?.id!==actorId||!client.session?.access_token)throw Error('KX_TRANSFER_SCOPE_CHANGED');
 await client.fresh();assertCurrent();
 if(client.session?.user?.id!==actorId||!client.session?.access_token)throw Error('KX_TRANSFER_SCOPE_CHANGED');
 const authorization='Bearer '+client.session.access_token;
 const response=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assertCurrent();if(!response.ok){
  const detail=await response.json().catch(()=>null);assertCurrent();
  if(response.status===403&&detail?.code==='42501'&&['KX_FED_TRANSFER_NOT_ELIGIBLE','KX_FED_TRANSFER_SOURCE_CHANGED'].includes(detail.message))throw Error(detail.message);
  throw Error('KX_TRANSFER_UNAVAILABLE');
 }
 const result=await response.json();assertCurrent();return result;
}
