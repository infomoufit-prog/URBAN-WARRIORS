// Service-only DB lease. Missing migration, disabled gate, unavailable RPC or
// stale lease must NEVER fall back to an old unguarded send path.
export class FcmRejected extends Error {
  constructor(status,unregistered=false){super(unregistered?'FCM_UNREGISTERED':`FCM_REJECTED_${status}`);this.unregistered=unregistered;}
}
export async function requireFcmAcceptance(response){
  const payload=await response.json().catch(()=>({}));
  if(response.ok&&typeof payload.name==='string'&&payload.name)return payload;
  if(response.status>=400&&response.status<500){
    const unregistered=Array.isArray(payload?.error?.details)&&payload.error.details.some(x=>x?.errorCode==='UNREGISTERED');
    throw new FcmRejected(response.status,unregistered);
  }
  // HTTP 5xx, invalid success response, abort, network exception: ambiguous.
  throw Error('FCM_OUTCOME_UNKNOWN');
}
export async function claimLegacyNative(db,notificationId){
  try{const {data,error}=await db.rpc('app_kx_legacy_native_claim_internal_v1',{p_notification:notificationId});return !error&&typeof data==='string'&&data?data:null;}catch{return null;}
}
export async function runLegacyNative({db,notificationId,lease,targets,send,deactivate,emptyResult='no_active_push_devices'}){
  if(!lease)return {accepted:0,errors:0,finalized:false,result:'unclaimed'};
  let accepted=0,errors=0,started=false,unknown=false,preflightFailed=false,explicitFailures=0;const attempted=new Set();
  try{
    for(const device of targets){
      // SQL returns the freshly verified token; no transport call until lease,
      // row lifecycle, membership, prefs and read state were revalidated.
      const {data:token,error}=await db.rpc('app_kx_legacy_native_begin_internal_v1',{p_notification:notificationId,p_lease:lease,p_device:device.id});
      if(error){if(started)unknown=true;else preflightFailed=true;errors++;break;}
      if(typeof token!=='string'||!token)continue;
      started=true;
      if(attempted.has(token))continue;
      attempted.add(token);
      try{await send(token,device);accepted++}
      catch(e){
        errors++;
        if(e instanceof FcmRejected){explicitFailures++;if(e.unregistered)try{await deactivate(device.id)}catch{};}
        else{unknown=true;break;}
      }
    }
  }catch{errors++;if(started)unknown=true;else preflightFailed=true;}
  const result=accepted?'accepted':unknown?'delivery_outcome_unknown':started&&explicitFailures?'failed':started?'delivery_outcome_unknown':preflightFailed?'failed':targets.length?'revoked':emptyResult;
  let finalized=false;
  try{const {data,error}=await db.rpc('app_kx_legacy_native_finish_internal_v1',{p_notification:notificationId,p_lease:lease,p_result:result});finalized=!error&&data===true;}catch{}
  return {accepted,errors,finalized,result};
}
