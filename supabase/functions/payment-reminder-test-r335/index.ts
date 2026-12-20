import { createClient } from 'npm:@supabase/supabase-js@2.112.3'
import { importPKCS8, SignJWT } from 'npm:jose@6.2.9'

const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'authorization, apikey, x-client-info, content-type','access-control-allow-methods':'POST, OPTIONS','cache-control':'no-store','content-type':'application/json'}
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:CORS})
const uuid=(x:unknown)=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x)
const TITLE='[PRUEBA] Aviso KOMBAX'
const TEXT='Simulación de una cuota ficticia. No existe deuda ni cargo real.'
function serviceKey(){
  const legacy=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(legacy)return legacy
  try{const keys=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');return keys.default||Object.values(keys)[0]||''}catch{return ''}
}
async function firebaseToken(account:any){
  const key=await importPKCS8(String(account.private_key||'').replace(/\\n/g,'\n'),'RS256')
  const now=Math.floor(Date.now()/1000),uri='https://oauth2.googleapis.com/token'
  const assertion=await new SignJWT({scope:'https://www.googleapis.com/auth/firebase.messaging'}).setProtectedHeader({alg:'RS256',typ:'JWT'}).setIssuer(account.client_email).setSubject(account.client_email).setAudience(uri).setIssuedAt(now).setExpirationTime(now+300).sign(key)
  const response=await fetch(uri,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(10000)})
  const data=await response.json().catch(()=>({}));if(!response.ok||!data.access_token)throw new Error('FCM_AUTH_FAILED');return String(data.access_token)
}
Deno.serve(async(request)=>{
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:CORS})
  if(request.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405)
  const url=Deno.env.get('SUPABASE_URL'),key=serviceKey()
  if(!url||!key)return json({error:'BACKEND_NOT_CONFIGURED'},503)
  const bearer=request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if(!bearer)return json({error:'AUTH_REQUIRED'},401)
  const body=await request.json().catch(()=>null)
  if(!body||typeof body!=='object'||!uuid(body.club_id)||!uuid(body.request_id)||Object.keys(body).some(k=>!['club_id','request_id'].includes(k)))return json({error:'INVALID_TEST_REQUEST'},400)
  const service=createClient(url,String(key),{auth:{persistSession:false,autoRefreshToken:false}})
  const {data:auth,error:authError}=await service.auth.getUser(bearer)
  const admin=auth?.user;if(authError||!admin)return json({error:'AUTH_REQUIRED'},401)
  const club=String(body.club_id),run=String(body.request_id),actor=admin.id
  const {data:member,error:memberError}=await service.from('miembros_club').select('id').eq('club_id',club).eq('perfil_id',actor).eq('rol','direccion').eq('activo',true).limit(1)
  if(memberError)return json({error:'AUTHORIZATION_UNAVAILABLE'},503)
  if(!member?.length)return json({error:'TEST_ADMIN_REQUIRED'},403)
  const {data:claimed,error:claimError}=await service.rpc('app_kx_reminder_test_begin_internal_r335',{p_run_id:run,p_club_id:club,p_admin_id:actor})
  if(claimError)return json({error:String(claimError.message).includes('TEST_RATE_LIMIT')?'TEST_RATE_LIMIT':String(claimError.message).includes('TEST_REQUEST_CONFLICT')?'TEST_REQUEST_CONFLICT':'TEST_AUDIT_UNAVAILABLE'},String(claimError.message).includes('TEST_RATE_LIMIT')?429:409)
  const history=async()=>{
    const {data,error}=await service.from('kx_reminder_test_delivery_r335').select('channel,status,provider_reference,error_code,attempted_at,completed_at').eq('run_id',run).order('channel')
    if(error)throw new Error('AUDIT_READ_FAILED');return data
  }
  if(claimed!==true){try{return json({ok:true,test:true,replayed:true,run_id:run,delivery:await history()})}catch{return json({error:'AUDIT_READ_FAILED'},503)}}
  const mark=async(channel:string,values:Record<string,unknown>)=>{
    const {data,error}=await service.from('kx_reminder_test_delivery_r335').update(values).eq('run_id',run).eq('channel',channel).select('channel')
    if(error||data?.length!==1)throw new Error('AUDIT_WRITE_FAILED')
  }
  const finish=(channel:string,status:string,error_code:string|null=null,provider_reference:string|null=null)=>mark(channel,{status,error_code,provider_reference,completed_at:new Date().toISOString()})
  try{
    const app=await service.rpc('app_kx_reminder_test_app_internal_r335',{p_run_id:run,p_admin_id:actor})
    if(app.error){await mark('app',{status:'failed',error_code:'APP_INSERT_FAILED',attempted_at:new Date().toISOString(),completed_at:new Date().toISOString()})}
    await mark('push',{attempted_at:new Date().toISOString()})
    const firebaseRaw=Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON')
    if(!firebaseRaw)await finish('push','unavailable','FCM_NOT_CONFIGURED')
    else{
      let accepted=0,failed=0
      try{
        const {data:devices,error}=await service.from('dispositivos_push').select('token').eq('club_id',club).eq('perfil_id',actor).eq('activo',true)
        if(error)throw new Error('DEVICE_LOOKUP_FAILED')
        const tokens=[...new Set((devices||[]).map(d=>String(d.token||'')).filter(Boolean))]
        if(!tokens.length)await finish('push','unavailable','NO_ACTIVE_ADMIN_DEVICE')
        else{
          const account=JSON.parse(firebaseRaw)
          if(!/^[a-z0-9-]+$/i.test(String(account.project_id||'')))throw new Error('FCM_CONFIG_INVALID')
          const access=await firebaseToken(account)
          for(const token of tokens){
            try{
              const response=await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,{method:'POST',headers:{authorization:`Bearer ${access}`,'content-type':'application/json'},body:JSON.stringify({message:{token,notification:{title:TITLE,body:TEXT},data:{test:'true',run_id:run,route:'notifications'},android:{notification:{channel_id:'urban_warriors_alerts',visibility:'PRIVATE'}}}}),signal:AbortSignal.timeout(10000)})
              if(response.ok)accepted++;else failed++
            }catch{failed++}
          }
          await finish('push',accepted?'accepted':'failed',failed?'FCM_DELIVERY_PARTIAL_OR_FAILED':null,`accepted:${accepted}/${tokens.length}`)
        }
      }catch{await finish('push','failed','FCM_TEST_FAILED')}
    }
    await mark('email',{attempted_at:new Date().toISOString()})
    const resend=Deno.env.get('RESEND_API_KEY')
    if(!resend)await finish('email','unavailable','EMAIL_NOT_CONFIGURED')
    else if(!admin.email||!admin.email_confirmed_at)await finish('email','unavailable','ADMIN_EMAIL_NOT_VERIFIED')
    else{
      try{
        const from=Deno.env.get('KOMBAX_EMAIL_FROM')||Deno.env.get('KOMBAX_COMMERCE_FROM')||'KOMBAX <no-reply@kombax.es>'
        const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:`Bearer ${resend}`,'content-type':'application/json','Idempotency-Key':`kx-reminder-test-${run}`},body:JSON.stringify({from,to:[admin.email],subject:TITLE,text:TEXT}),signal:AbortSignal.timeout(10000)})
        const payload=await response.json().catch(()=>({}))
        await finish('email',response.ok&&payload.id?'accepted':'failed',response.ok&&payload.id?null:`EMAIL_HTTP_${response.status}`,response.ok&&payload.id?String(payload.id):null)
      }catch{await finish('email','failed','EMAIL_TEST_FAILED')}
    }
    return json({ok:true,test:true,run_id:run,delivery:await history()})
  }catch{return json({error:'TEST_INCOMPLETE_CHECK_AUDIT',run_id:run},503)}
})
