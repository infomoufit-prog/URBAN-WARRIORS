// @ts-types="npm:@types/web-push@3.6.4"
import webPush from 'npm:web-push@3.6.7'
import { validPushEndpoint, pushResult } from './web-push-policy.mjs'

type Rpc = {rpc:(name:string,args?:Record<string,unknown>)=>PromiseLike<{data:any,error:any}>}
export async function dispatchWebPush(db:Rpc){
  const publicKey=Deno.env.get('KX_WEB_PUSH_PUBLIC_KEY')||''
  const privateKey=Deno.env.get('KX_WEB_PUSH_PRIVATE_KEY')||''
  const subject=Deno.env.get('KX_WEB_PUSH_SUBJECT')||'mailto:info@kombax.es'
  if(Deno.env.get('KX_ENABLE_WEB_PUSH')!=='true'||!publicKey||!privateKey)return {configured:false,claimed:0,accepted:0,errors:0}
  // Check key format before claiming any row; never log secrets or endpoints.
  webPush.setVapidDetails(subject,publicKey,privateKey)
  const {data,error}=await db.rpc('app_kx_web_push_claim_internal_v1',{p_limit:30,p_public_key:publicKey})
  if(error)throw Error('WEB_PUSH_CLAIM_FAILED')
  const rows=Array.isArray(data)?data:[];let accepted=0,errors=0
  for(const row of rows){
    let result='failed';
    try{
      const eligible=await db.rpc('app_kx_web_push_confirm_internal_v1',{p_delivery:row.delivery_id})
      if(eligible.error||eligible.data!==true){result='revoked'}
      else if(validPushEndpoint(row.endpoint)){
        // Library builds RFC 8291 encrypted payload + VAPID signature. We own
        // transport: exact allowlisted endpoints, POST only, redirects forbidden.
        const req=webPush.generateRequestDetails({endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth_key}},JSON.stringify({kind:row.kind==='message'?'message':'notice'}),{TTL:300,urgency:'normal',contentEncoding:'aes128gcm',vapidDetails:{subject,publicKey,privateKey}})
        if(req.endpoint!==row.endpoint||!validPushEndpoint(req.endpoint)||req.method!=='POST')throw Error('WEB_PUSH_INVALID_TRANSPORT')
        const response=await fetch(req.endpoint,{method:'POST',headers:req.headers as Record<string,string>,body:req.body as unknown as BodyInit,redirect:'error',signal:AbortSignal.timeout(6000)})
        result=pushResult(response.status)
        if(result==='accepted')accepted++
      }
    }catch{result='failed'}
    if(result!=='accepted')errors++
    const done=await db.rpc('app_kx_web_push_finalize_internal_v1',{p_delivery:row.delivery_id,p_result:result})
    if(done.error)errors++ // no retry on ambiguous delivery; count is provider acceptance only.
  }
  return {configured:true,claimed:rows.length,accepted,errors}
}
