import {backend,client} from './backend.js';
// Only exact, known PostgreSQL publication guards are safe to expose as a
// definite rejected transaction; never surface arbitrary backend details.
const definitivePublicationErrors=new Set(['EVENT_MONTHLY_PUBLICATION_LIMIT_REACHED','EVENT_PUBLICATION_PLAN_OR_ACTIVATION_REQUIRED']);
export const isDefinitiveEventPublicationRejection=error=>definitivePublicationErrors.has(error?.code);
async function eventModelFailure(response,name,args,assert){
 if(name==='app_kombax_eventos_mutate_v253'&&args?.p_operation==='event.save'&&response.status===400){
  const body=await response.json().catch(()=>null);assert();
  if(body?.code==='P0001'&&definitivePublicationErrors.has(body.message))throw Object.assign(Error(body.message),{code:body.message});
 }
 throw Error('EVENT_MODEL_UNAVAILABLE');
}
export async function eventModelRpc(args,actorId,valid,name='app_kx_event_model_v1'){
 if(!['app_kx_event_model_v1','app_kx_event_federation_coord_v1','app_kx_event_publication_v1','app_kombax_event_visibility_mutate_v236','app_kombax_eventos_mutate_v253'].includes(name))throw Error('EVENT_CONTEXT_CHANGED');
 const assert=()=>{if(!valid()||client.session?.user?.id!==actorId||!client.session?.access_token)throw Error('EVENT_CONTEXT_CHANGED');};
 assert();await client.fresh();assert();
 const response=await fetch(client.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+client.session.access_token},body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assert();if(!response.ok)await eventModelFailure(response,name,args,assert);
 const out=await response.json();assert();return out;
}

// Existing private club write, but freeze the club and token after the runtime
// contract and session refresh. Never retry under a later signed-in actor.
export async function saveInternalEventScoped(payload,scope){return mutateInternalEventScoped('evento.guardar',payload,scope);}
const privateEventOperations=new Set(['evento.guardar','evento.participante.externo','evento.inscripcion.solicitar','evento.inscripcion.estado','evento.inscripcion.baja','evento.combate.guardar','evento.combate.eliminar']);
export async function mutateInternalEventScoped(operation,payload,{clubId,actorId,requestId,valid}){
 if(!privateEventOperations.has(operation))throw Error('EVENT_CONTEXT_CHANGED');
 const assert=()=>{if(!clubId||!requestId||!valid()||client.session?.user?.id!==actorId||!client.session?.access_token)throw Error('EVENT_CONTEXT_CHANGED');};
 assert();await backend.contract();assert();await client.fresh();assert();
 const release=window.UW_CONFIG?.release;if(!/^app_mutate_v[0-9]+$/.test(release?.mutationEndpoint||''))throw Error('EVENT_MODEL_UNAVAILABLE');
 const response=await fetch(client.url+'/rest/v1/rpc/'+release.mutationEndpoint,{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+client.session.access_token},body:JSON.stringify({p_operation:operation,p_payload:{...payload,club_id:clubId},p_request_id:requestId}),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assert();if(!response.ok)throw Error('EVENT_MODEL_UNAVAILABLE');
 const out=await response.json();assert();if(out?.ok!==true||out.backend_version!==release.backendVersion||out.operation!==operation||out.request_id!==requestId||!out.data)throw Error('EVENT_MODEL_UNVERIFIED');
 return out.data;
}

export async function savePublicEventScoped(payload,{clubId,actorId,requestId,valid}){
 const result=await eventModelRpc({p_operation:'event.save',p_payload:{...payload,workspace_club_id:clubId||null},p_request_id:requestId},actorId,valid,'app_kombax_eventos_mutate_v253');
 if(result?.ok!==true||result.operation!=='event.save'||result.request_id!==requestId||!result.data?.id)throw Error('EVENT_MODEL_UNVERIFIED');
 return result.data;
}
