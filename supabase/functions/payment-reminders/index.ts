import { allowedPushAccounts } from '../_shared/push-preferences.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.112.3'
import { importPKCS8, SignJWT } from 'npm:jose@6.2.9'
import { authorizeCronRequest, jsonResponse, validIsoDate, validUuid } from '../_shared/cron-security.ts'

type Json = Record<string, unknown>

const SUPPORTED_LOCALES=new Set(['es','en','fr','pt','it','de','th','fil'])
function normalizeLocale(value:unknown){const raw=String(value||'').trim().toLowerCase().replace('_','-');const base=raw.split('-')[0];return SUPPORTED_LOCALES.has(raw)?raw:SUPPORTED_LOCALES.has(base)?base:'es'}
const FINANCE_COPY:Record<string,string>={
  es:'Tienes una actualización financiera en KOMBAX.',
  en:'You have a financial update in KOMBAX.',
  fr:'Vous avez une mise à jour financière dans KOMBAX.',
  pt:'Tem uma atualização financeira no KOMBAX.',
  it:'Hai un aggiornamento finanziario in KOMBAX.',
  de:'Du hast eine Finanzaktualisierung in KOMBAX.',
  th:'คุณมีข้อมูลการเงินอัปเดตใน KOMBAX',
  fil:'May financial update ka sa KOMBAX.'
}

type FirebaseServiceAccount = {
  project_id: string
  client_email: string
  private_key: string
  token_uri?: string
}

function getSecretKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (!raw) throw new Error('KOMBAX_SERVICE_KEY_MISSING')
  const keys = JSON.parse(raw) as Record<string, string>
  const key = keys.default || Object.values(keys)[0]
  if (!key) throw new Error('KOMBAX_SERVICE_KEY_MISSING')
  return key
}

function localParts(timeZone: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    hour: Number(values.hour),
    minute: Number(values.minute)
  }
}

async function firebaseAccessToken(account: FirebaseServiceAccount): Promise<string> {
  const privateKey = await importPKCS8(account.private_key.replace(/\\n/g, '\n'), 'RS256')
  const now = Math.floor(Date.now() / 1000)
  const assertion = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/firebase.messaging'
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience(account.token_uri || 'https://oauth2.googleapis.com/token')
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(privateKey)

  const response = await fetch(account.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  })
  const payload = await response.json()
  if (!response.ok || !payload.access_token) {
    throw new Error(`FCM_TOKEN_ERROR:${JSON.stringify(payload)}`)
  }
  return payload.access_token as string
}

async function sendFcm(
  account: FirebaseServiceAccount,
  accessToken: string,
  token: string,
  notification: { title: string; body: string; route?: string; data?: Json }
) {
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: notification.title, body: notification.body },
          data: {
            route: notification.route || 'notifications',
            payload: JSON.stringify({ type: 'finance' })
          },
          android: {
            priority: 'high',
            notification: { channel_id: 'urban_warriors_alerts', visibility: 'PRIVATE' }
          },
          webpush: {
            fcm_options: { link: notification.route ? `/#/${notification.route}` : '/#/notifications' }
          }
        }
      })
    }
  )
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(JSON.stringify(payload))
  return payload
}

Deno.serve(async (request) => {
  let requestId=crypto.randomUUID()
  try {
    const guard=await authorizeCronRequest(request);requestId=guard.requestId;if(guard.response)return guard.response
    const body=guard.body
    if(body.club_id!=null&&!validUuid(body.club_id))return jsonResponse({error:'invalid_club_id',request_id:requestId},400,requestId)
    if(body.date!=null&&!validIsoDate(body.date))return jsonResponse({error:'invalid_date',request_id:requestId},400,requestId)
    const force = body.force === true
    const requestedClub = typeof body.club_id === 'string' ? body.club_id : null
    const requestedDate = typeof body.date === 'string' ? body.date : null

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabase = createClient(supabaseUrl, getSecretKey(), {
      auth: { persistSession: false, autoRefreshToken: false }
    })

    let configQuery = supabase
      .from('configuracion_avisos_cuota')
      .select('club_id,activo,hora_envio,zona_horaria,canal_push')
      .eq('activo', true)
    if (requestedClub) configQuery = configQuery.eq('club_id', requestedClub)
    const { data: configs, error: configError } = await configQuery
    if (configError) throw configError

    const processed: Json[] = []
    const pushClubIds: string[] = []
    for (const config of configs || []) {
      const local = localParts(config.zona_horaria || 'Europe/Madrid')
      const configuredHour = Number(String(config.hora_envio || '10:00').slice(0, 2))
      if (!force && local.hour !== configuredHour) continue
      const processDate = requestedDate || local.date
      const { data, error } = await supabase.rpc('procesar_avisos_cobro', {
        p_fecha: processDate,
        p_club_id: config.club_id
      })
      if (error) throw error
      processed.push({ club_id: config.club_id, date: processDate, result: data })
      if (config.canal_push) pushClubIds.push(config.club_id)
    }

    const firebaseRaw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON')
    let pushSent = 0
    let pushErrors = 0

    if (firebaseRaw && pushClubIds.length) {
      const account = JSON.parse(firebaseRaw) as FirebaseServiceAccount
      const accessToken = await firebaseAccessToken(account)
      const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
      const { data: clubRows, error: clubsError } = await supabase.from('clubes').select('id,nombre').in('id',pushClubIds)
      if (clubsError) throw clubsError
      const clubNames = new Map((clubRows || []).map((club) => [String(club.id), String(club.nombre || 'KOMBAX')]))
      const { data: notifications, error: notificationsError } = await supabase
        .from('notificaciones')
        .select('id,club_id,perfil_id,tipo,titulo,cuerpo,ruta,datos,push_intentos')
        .not('perfil_id', 'is', null)
        .in('tipo', ['cuota','aviso_cobro','pago','validacion_pago','recibo'])
        .in('club_id', pushClubIds)
        .is('push_enviado_en', null)
        .gte('creado_en', since)
        .limit(500)
      if (notificationsError) throw notificationsError

      const profileIds = [...new Set((notifications || []).map((item) => item.perfil_id))]
      const localeByProfile = new Map<string,string>()
      if(profileIds.length){
        try{
          const {data:profiles,error:profilesError}=await supabase.from('perfiles').select('id,preferred_locale').in('id',profileIds)
          if(profilesError)throw profilesError
          for(const profile of profiles||[])localeByProfile.set(String(profile.id),normalizeLocale(profile.preferred_locale))
        }catch(error){console.warn('preferred_locale lookup unavailable; using es fallback',error)}
      }
      const devicesByProfile = new Map<string, { id: string; token: string }[]>()
      if (profileIds.length) {
        const { data: devices, error: devicesError } = await supabase
          .from('dispositivos_push')
          .select('id,club_id,perfil_id,token')
          .eq('activo', true)
          .in('perfil_id', profileIds)
        if (devicesError) throw devicesError
        for (const device of devices || []) {
          const list = devicesByProfile.get(device.club_id+':'+device.perfil_id) || []
          list.push({ id: device.id, token: device.token })
          devicesByProfile.set(device.club_id+':'+device.perfil_id, list)
        }
      }

      for (const notification of notifications || []) {
        if(!(await allowedPushAccounts(supabase,[notification.perfil_id],String(notification.tipo||'cuota'))).length)continue;
        const tokens = devicesByProfile.get(notification.club_id+':'+notification.perfil_id) || []
        if (!tokens.length) continue
        const {data:membership,error:membershipError}=await supabase.from('miembros_club').select('perfil_id').eq('club_id',notification.club_id).eq('perfil_id',notification.perfil_id).eq('activo',true).limit(1)
        if(membershipError)throw membershipError
        if(!membership?.length)continue
        let delivered = false
        const errors: string[] = []
        for (const device of tokens) {
          try {
            await sendFcm(account, accessToken, device.token, {
              title: clubNames.get(String(notification.club_id)) || 'KOMBAX',
              body: FINANCE_COPY[localeByProfile.get(String(notification.perfil_id))||'es']||FINANCE_COPY.es,
              route: notification.ruta,
              data: { type: notification.tipo }
            })
            delivered = true
            pushSent += 1
          } catch (error) {
            pushErrors += 1
            const message = error instanceof Error ? error.message : String(error)
            errors.push(message)
            if (/UNREGISTERED|registration-token-not-registered|not found/i.test(message)) {
              await supabase.from('dispositivos_push').update({ activo: false }).eq('id', device.id)
            }
          }
        }
        await supabase
          .from('notificaciones')
          .update({
            push_enviado_en: delivered ? new Date().toISOString() : null,
            push_intentos: Number(notification.push_intentos || 0) + 1,
            push_error: errors.length ? errors.join(' | ').slice(0, 2000) : null
          })
          .eq('id', notification.id)
      }
    }

    return jsonResponse({ ok: true, processed, push_sent: pushSent, push_errors: pushErrors },200,requestId)
  } catch (error) {
    console.error(`[${requestId}]`,error)
    return jsonResponse({error:'internal_error',request_id:requestId},500,requestId)
  }
})
