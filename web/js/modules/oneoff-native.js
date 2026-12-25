// Integration helper: only a native app, only enabled in explicit sandbox configuration.
// Result from device is never interpreted as paid; reload the authoritative collection RPC after it returns.
import {backend} from '../core/backend.js';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function oneoffNativePlatform(w=globalThis.window){
 if(w?.UW_CONFIG?.release?.backendCapabilities?.oneoffNative!==true||w?.UW_CONFIG?.release?.backendCapabilities?.oneoffCollections!==true)return null;
 if(typeof w?.UrbanWarriorsNative?.startTapToPay==='function')return 'tap_to_pay_android';
 if(typeof w?.webkit?.messageHandlers?.kombaxTerminal?.postMessage==='function')return 'tap_to_pay_ios';
 return null;
}
export async function beginOneoffNative({clubId,operationId,confirmed,guard=()=>{},w=globalThis.window,invoke=backend.invokeFunction.bind(backend)}){
 const channel=oneoffNativePlatform(w);if(!channel)throw new Error('NATIVE_APP_REQUIRED');if(confirmed!==true||!uuid.test(clubId)||!uuid.test(operationId))throw new Error('NATIVE_CONFIRMATION_REQUIRED');
 guard();
 if(channel==='tap_to_pay_android'){
  let status;try{status=JSON.parse(w.UrbanWarriorsNative.getTapToPayDeviceStatus?.()||'{}')}catch{throw new Error('NATIVE_DEVICE_STATUS_REQUIRED')}
  if(status.permission_granted!==true){w.UrbanWarriorsNative.requestTapToPayPermissions?.();throw new Error('NATIVE_PERMISSION_REQUIRED');}
 }
 const p=await invoke('stripe-oneoff-native',{club_id:clubId,operation_id:operationId,channel,confirm:true},35000);guard();
 if(p?.ok!==true||p.livemode!==false||p.operation_id!==operationId||p.subject_type!=='club'||p.subject_id!==clubId||!uuid.test(p.sale_id)||!String(p.client_secret||'').startsWith(String(p.payment_intent_id)+'_secret_')||!/^pi_/.test(p.payment_intent_id)||!/^pst_/.test(p.connection_token)||!/^tml_/.test(p.location_id)||!/^acct_/.test(p.stripe_account_id))throw new Error('NATIVE_RECONCILIATION_REQUIRED');
 const payload={sale_id:p.sale_id,client_secret:p.client_secret,connection_token:p.connection_token,location_id:p.location_id,stripe_account_id:p.stripe_account_id,subject_type:'club',subject_id:clubId};
 return new Promise((resolve,reject)=>{
  let timer;const clean=()=>{clearTimeout(timer);w.removeEventListener('kombax-tap-to-pay-result',result)};
  const result=e=>{if(e?.detail?.sale_id!==p.sale_id)return;clean();resolve({operationId,requiresReconciliation:true})};
  timer=setTimeout(()=>{clean();reject(new Error('NATIVE_RECONCILIATION_REQUIRED'))},120000);w.addEventListener('kombax-tap-to-pay-result',result);
  try{if(channel==='tap_to_pay_android')w.UrbanWarriorsNative.startTapToPay(JSON.stringify(payload));else w.webkit.messageHandlers.kombaxTerminal.postMessage({action:'startTapToPay',...payload});}
  catch{clean();reject(new Error('NATIVE_RECONCILIATION_REQUIRED'))}
 });
}
