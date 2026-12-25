import {client} from './backend.js';
// No refresh retry under another account; caller must explicitly confirm retry.
export async function eventCommunicationsRpc(args,actor,assertCurrent){
 assertCurrent();if(!actor||client.session?.user?.id!==actor||!client.session.access_token)throw Error('KX_COMMS_CONTEXT');
 await client.fresh();assertCurrent();if(client.session?.user?.id!==actor||!client.session.access_token)throw Error('KX_COMMS_CONTEXT');
 const authorization='Bearer '+client.session.access_token;
 const response=await fetch(client.url+'/rest/v1/rpc/app_kx_event_communications_demo_v1',{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assertCurrent();const data=await response.json().catch(()=>null);assertCurrent();
 if(!response.ok){if(data?.message==='KX_COMMS_LIMIT')throw Error('KX_COMMS_LIMIT');if(['KX_COMMS_FORBIDDEN','KX_COMMS_DISABLED','KX_COMMS_INVALID','KX_COMMS_REVISION','KX_COMMS_TRANSITION','KX_COMMS_REQUEST_REUSED'].includes(data?.message))throw Error('KX_COMMS_REJECTED');throw Error('KX_COMMS_UNAVAILABLE');}
 return data;
}
