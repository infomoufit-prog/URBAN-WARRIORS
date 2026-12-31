import {client} from './backend.js';
const allowed=new Set(['status','list','options','configure','staff','issue','claim','holder','rotate','revoke','checkin']);
export const interclubQr=v=>typeof v==='string'&&/^KXIC1:[a-f0-9]{64}$/.test(v)?v:null;
export const interclubClaim=v=>typeof v==='string'&&/^KXICLAIM1:[a-f0-9]{64}$/.test(v)?v:null;
export const interclubUuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
export async function interclubRpc(name,args,actor,assertCurrent){
 if(!allowed.has(name)||!interclubUuid(actor)||typeof assertCurrent!=='function')throw Error('INTERCLUB_DENIED');
 assertCurrent();if(client.session?.user?.id!==actor||!client.session?.access_token)throw Error('INTERCLUB_CONTEXT_CHANGED');
 await client.fresh();assertCurrent();if(client.session?.user?.id!==actor||!client.session?.access_token)throw Error('INTERCLUB_CONTEXT_CHANGED');
 const authorization='Bearer '+client.session.access_token;
 const r=await fetch(client.url+'/rest/v1/rpc/app_kx_interclub_'+name+'_20249',{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assertCurrent();if(!r.ok)throw Error('INTERCLUB_UNCONFIRMED');const v=await r.json();assertCurrent();return v;
}
