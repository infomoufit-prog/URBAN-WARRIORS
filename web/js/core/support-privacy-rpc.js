import {client} from './backend.js';
// Consent operations contain sensitive scope/credentials. Refresh first,
// revalidate the caller's context after the await, then freeze the exact token.
// A 401/timeout must never automatically retry a consent mutation using a different session.
const names=new Set(['app_kombax_support_authorizations_v194','app_kombax_support_authorization_mutate_v194']);
async function scopedRequest(path,args,assertCurrent){
 if(typeof assertCurrent!=='function')throw Error('SUPPORT_CONTEXT_REQUIRED');
 assertCurrent();const actor=client.session?.user?.id;if(!actor||!client.session?.access_token)throw Error('SUPPORT_CONTEXT_REQUIRED');
 await client.fresh();assertCurrent();if(client.session?.user?.id!==actor||!client.session?.access_token)throw Error('SUPPORT_CONTEXT_CHANGED');
 const authorization='Bearer '+client.session.access_token;
 const response=await fetch(client.url+path,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assertCurrent();if(!response.ok)throw Error('SUPPORT_AUTHORIZATION_UNAVAILABLE');
 const result=await response.json();assertCurrent();return result;
}
export function supportPrivacyScopedRpc(name,args,assertCurrent){
 if(!names.has(name))throw Error('SUPPORT_RPC_INVALID');
 return scopedRequest('/rest/v1/rpc/'+name,args,assertCurrent);
}
// Deliberately no caller-supplied actor, card, token or payload selector.
export function withdrawSportIdAccountScoped(assertCurrent){
 return scopedRequest('/functions/v1/sport-id-portrait-v1',{action:'withdraw_account'},assertCurrent);
}

// Fixed Sport ID endpoint; no transparent refresh/retry after transmission.
export function sportIdPortraitScoped(args,assertCurrent){
 if(!['read','save','remove'].includes(args?.action))throw Error('SID_PHOTO_INPUT');
 return scopedRequest('/functions/v1/sport-id-portrait-v1',args,assertCurrent);
}
