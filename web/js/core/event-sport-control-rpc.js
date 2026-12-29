import {client} from './backend.js';
const permitted=new Set(['app_kx_event_sport_roster_v1','app_kx_event_sport_control_v1','app_kx_event_sport_qr_consent_v1','app_kx_event_sport_qr_withdraw_all_v1','app_kx_event_federation_credential_check_20239','app_kx_event_federation_credential_manual_20239']);
// No generic retry/refresh after 401. Original actor and view must remain current,
// including A→B→A. No raw error body logged (may contain credential inputs).
export async function eventSportControlScopedRpc(name,args,actorId,assertCurrent){
 if(!permitted.has(name)||!actorId||typeof assertCurrent!=='function')throw Error('SPORT_CONTROL_SCOPE_REQUIRED');
 assertCurrent();
 if(client.session?.user?.id!==actorId||!client.session?.access_token)throw Error('SPORT_CONTROL_CONTEXT_CHANGED');
 await client.fresh();assertCurrent();
 if(client.session?.user?.id!==actorId||!client.session?.access_token)throw Error('SPORT_CONTROL_CONTEXT_CHANGED');
 const authorization='Bearer '+client.session.access_token;
 const response=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assertCurrent();if(!response.ok)throw Error('SPORT_CONTROL_UNCONFIRMED');
 const result=await response.json();assertCurrent();return result;
}
