import {client} from './backend.js';
import {state} from './state.js';
const paths=Object.freeze({
 save:'/rest/v1/rpc/kx_sport_save_publish_v3',
 saveMetadata:'/rest/v1/rpc/kx_sport_save_metadata_20236',
 withdraw:'/rest/v1/rpc/kx_directory_self_withdraw_v1',
 portrait:'/functions/v1/directory-web-portrait-v1',
 removePortrait:'/rest/v1/rpc/kx_directory_web_portrait_remove_v1',
 federationAttest:'/rest/v1/rpc/kx_federation_directory_attest_v1',
 federationPublish:'/rest/v1/rpc/kx_federation_directory_publish_v1',
 federationRevoke:'/rest/v1/rpc/kx_federation_directory_revoke_v1'
});
// Freeze the actor after an explicit refresh; never transparently retry a write.
export async function directoryCardScopedWrite(action,payload,assertCurrent){
 if(!Object.hasOwn(paths,action)||typeof assertCurrent!=='function')throw Error('DIRECTORY_UNAVAILABLE');
 assertCurrent();const actor=state.session?.id;
 if(!actor||state.session.support_mode||client.session?.user?.id!==actor||!client.session.access_token)throw Error('DIRECTORY_UNAVAILABLE');
 await client.fresh();assertCurrent();if(state.session?.id!==actor||client.session?.user?.id!==actor||!client.session.access_token)throw Error('DIRECTORY_UNAVAILABLE');
 const response=await fetch(client.url+paths[action],{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+client.session.access_token},body:JSON.stringify(payload),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assertCurrent();if(!response.ok)throw Error('DIRECTORY_UNAVAILABLE');const result=await response.json();assertCurrent();return result;
}
