import {client} from './backend.js';
// Exact identity, session generation and frozen token; a 401 is never retried.
export async function fetchFederatedCompetitionReport(args,actor,assertCurrent){
 assertCurrent();if(!actor||client.session?.user?.id!==actor||!client.session.access_token)throw Error('KX_COMP_REPORT_CONTEXT');
 await client.fresh();assertCurrent();if(client.session?.user?.id!==actor||!client.session.access_token)throw Error('KX_COMP_REPORT_CONTEXT');
 const token=client.session.access_token,verify=()=>{assertCurrent();if(client.session?.user?.id!==actor||client.session?.access_token!==token)throw Error('KX_COMP_REPORT_CONTEXT');};
 const response=await fetch(client.url+'/rest/v1/rpc/app_kx_event_federated_competition_report_v1',{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 verify();if(!response.ok)throw Error('KX_COMP_REPORT_UNAVAILABLE');const result=await response.json();verify();return result;
}
