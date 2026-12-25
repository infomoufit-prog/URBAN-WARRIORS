import {client} from './backend.js';
const allowed=new Set(['app_kombax_event_ticket_access_status_r6252','app_kombax_event_ticket_dashboard_r6252','app_kombax_event_ticket_checkin_r6252','kx_free_event_checkin_v1']);
// No generic retry after an uncertain mutation; exact actor and active view
// are verified before and after the single request.
export async function ticketCameraScopedRpc(name,args,actor,assertCurrent){
 if(!allowed.has(name)||!actor||typeof assertCurrent!=='function')throw Error('TICKET_ACCESS_FORBIDDEN');
 assertCurrent();if(client.session?.user?.id!==actor||!client.session?.access_token)throw Error('TICKET_CONTEXT_CHANGED');
 await client.fresh();assertCurrent();if(client.session?.user?.id!==actor||!client.session?.access_token)throw Error('TICKET_CONTEXT_CHANGED');
 const authorization='Bearer '+client.session.access_token;
 const r=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assertCurrent();if(!r.ok)throw Error('TICKET_UNCONFIRMED');
 const v=await r.json();assertCurrent();return v;
}
