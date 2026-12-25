import {client} from './backend.js';
const allowed=new Set(['app_kx_event_matchmaking_context_v1','app_kx_event_matchmaking_search_v1','app_kx_event_matchmaking_propose_v1']);
// No transparent retry: refresh only while the original identity/session is current,
// then freeze the bearer and validate that same bearer after the network round trip.
export async function matchmakingScopedRpc(name,args,actorId,assertCurrent){
 if(!allowed.has(name)||!actorId||typeof assertCurrent!=='function')throw Error('MATCHMAKING_CONTEXT');
 assertCurrent();
 if(client.session?.user?.id!==actorId||!client.session?.access_token)throw Error('MATCHMAKING_CONTEXT');
 await client.fresh();assertCurrent();
 if(client.session?.user?.id!==actorId||!client.session?.access_token)throw Error('MATCHMAKING_CONTEXT');
 const token=client.session.access_token;
 const verify=()=>{assertCurrent();if(client.session?.user?.id!==actorId||client.session?.access_token!==token)throw Error('MATCHMAKING_CONTEXT');};
 verify();
 const response=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 verify();if(!response.ok)throw Error('MATCHMAKING_UNAVAILABLE');
 const result=await response.json();verify();return result;
}
