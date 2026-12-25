import {client} from './backend.js';
// An inquiry message is a private account write. Freeze the authorized token
// only after refreshing and checking the original view; never retry a write
// with whatever account happens to be logged in after a 401 or timeout.
const names=new Set(['app_kombax_showcase_inquiry_request_r58','app_kombax_showcase_inquiry_send_r58']);
export async function showcaseInquiryScopedRpc(name,args,assertCurrent){
 if(!names.has(name)||typeof assertCurrent!=='function')throw Error('KOMBAX_CONTEXT_CHANGED');
 assertCurrent();const actor=client.session?.user?.id;
 if(!actor||!client.session?.access_token)throw Error('KOMBAX_CONTEXT_CHANGED');
 await client.fresh();assertCurrent();
 if(client.session?.user?.id!==actor||!client.session?.access_token)throw Error('KOMBAX_CONTEXT_CHANGED');
 const authorization='Bearer '+client.session.access_token;
 const response=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assertCurrent();if(!response.ok)throw Error('KOMBAX_SHOWCASE_INQUIRY_UNCONFIRMED');
 const result=await response.json();assertCurrent();return result;
}
