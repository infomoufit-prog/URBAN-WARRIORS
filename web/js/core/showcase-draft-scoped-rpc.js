// Fixed Showcase draft writes with the original authenticated actor, no retry.
import {client} from './backend.js';
const names=new Set(['app_kombax_showcase_mutate_v067','app_showcase_listing_meta_mutate_r628']);
export async function showcaseDraftScopedRpc(name,args,assertCurrent){
 const check=()=>{if(typeof assertCurrent!=='function'||assertCurrent()!==true)throw Error('KX_ASSIST_CONTEXT_CHANGED');};
 if(!names.has(name))throw Error('KX_ASSIST_CONTEXT_CHANGED');
 if(name==='app_kombax_showcase_mutate_v067'&&args?.p_operation!=='kombax.showcase.elemento.guardar')throw Error('KX_ASSIST_CONTEXT_CHANGED');
 check();const actor=client.session?.user?.id;if(!actor||!client.session?.access_token)throw Error('KX_ASSIST_CONTEXT_CHANGED');
 await client.fresh();check();if(client.session?.user?.id!==actor||!client.session?.access_token)throw Error('KX_ASSIST_CONTEXT_CHANGED');
 const authorization='Bearer '+client.session.access_token;
 const response=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 check();if(!response.ok)throw Error('KX_ASSIST_DRAFT_UNCONFIRMED');
 const result=await response.json();check();return result;
}
