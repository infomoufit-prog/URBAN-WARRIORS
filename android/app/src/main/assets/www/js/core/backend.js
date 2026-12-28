import {releaseWebPush} from './web-push.js';
import {makeStudentInvitationHint} from './club-invite-entry.js';
import {PLATFORM_LEGAL_VERSIONS,platformLegalIntent,matchingPlatformLegalIntent} from './platform-legal-intent.js';
import { SupabaseClient, AuthExpiredError } from './supabase.js';
import { state } from './state.js';
import { clubSessionRole } from './club-session-role.js';
import { resolveClubSpaceRole, chooseClubSpace, readClubSpacePreference, writeClubSpacePreference } from './club-workspaces.js';
import { uuid, humanError, technicalError } from './utils.js';
import { selectedClubSlug, selectClubSlug, clearSelectedClub } from './platform.js';
import { invalidateCache } from './query-cache.js';
import { getLocale, t } from '../i18n/index.js';
import { validateBirthDate } from './account-birth-date.js';
import {accountContextKey,createContextClock,accountContextChanged} from './account-context.js';

const APP_SESSION='uw2_app_session';
const cfg=window.UW_CONFIG;
export const client=new SupabaseClient(cfg.supabase);
const readInflight=new Map();
const READ_CONCURRENCY=6;
const CONTRACT_TTL_MS=5*60*1000;
const PLATFORM_TERMS_VERSION=PLATFORM_LEGAL_VERSIONS.terms_version;
const PLATFORM_PRIVACY_VERSION=PLATFORM_LEGAL_VERSIONS.privacy_version;
let activeReads=0;
const readQueue=[];
const contractCache=new Map();
const readContext=()=>accountContextKey(state.session,client.session?.user?.id);
const readClock=createContextClock(readContext);
const stableArgs=args=>JSON.stringify(Object.keys(args||{}).sort().reduce((out,key)=>(out[key]=args[key],out),{}));
async function withReadSlot(loader){
  if(activeReads>=READ_CONCURRENCY)await new Promise(resolve=>readQueue.push(resolve));
  activeReads++;
  try{return await loader();}
  finally{activeReads=Math.max(0,activeReads-1);readQueue.shift()?.();}
}
function dedupeRead(key,loader){
  const ticket=readClock.snapshot(),scoped=JSON.stringify([ticket.key,ticket.generation,key]),existing=readInflight.get(scoped);if(existing)return existing;
  let promise;promise=Promise.resolve().then(()=>withReadSlot(()=>{readClock.assert(ticket);return loader();})).then(value=>{readClock.assert(ticket);return value;}).finally(()=>{if(readInflight.get(scoped)===promise)readInflight.delete(scoped)});
  readInflight.set(scoped,promise);return promise;
}
function contractKey(session){return JSON.stringify([accountContextKey(session),cfg.release.backendVersion,cfg.release.schemaEpoch,cfg.release.mutationEndpoint])}
function clearContractCache(){contractCache.clear();}
// A successful focus refresh can return an identical identity in a new object.
// Preserve the original session only if its entire JSON snapshot is equivalent.
// Consumers intentionally use object identity to reject stale controls.
function sessionSnapshot(value){
  if(Array.isArray(value))return value.map(sessionSnapshot);
  if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,sessionSnapshot(value[key])]));
  return value;
}
function sameSessionSnapshot(a,b){return JSON.stringify(sessionSnapshot(a))===JSON.stringify(sessionSnapshot(b));}


function persistSession(session){
  const before=accountContextKey(state.session);
  state.session=session||null;
  if(session)localStorage.setItem(APP_SESSION,JSON.stringify(session)); else localStorage.removeItem(APP_SESSION);
  if(before!==accountContextKey(state.session)){readClock.invalidate();readInflight.clear();if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent(accountContextChanged));}
}
function readAppSession(){try{return JSON.parse(localStorage.getItem(APP_SESSION)||'null')}catch{return null}}
const isTransientNetworkError=error=>/failed to fetch|networkerror|network request failed|load failed|internet|tiempo de espera|timeout/i.test(String(error?.message||''));
function qs(value){return encodeURIComponent(String(value??''));}
async function platformContext(){
  try{const value=await client.rpc('app_kombax_platform_context_v055',{});return value&&typeof value==='object'?value:{authorized:false};}
  catch{return {authorized:false};}
}
async function platformLegalStatus(){
  try{const value=await client.rpc('app_kombax_platform_legal_status_v129',{});return value&&typeof value==='object'?value:{required:true};}
  catch{return {required:true,terms_version:PLATFORM_TERMS_VERSION,privacy_version:PLATFORM_PRIVACY_VERSION};}
}
async function recordPlatformLegalAcceptance(intent){
  const viewer=client.session?.user;
  if(!viewer?.id||!viewer.email)throw new AuthExpiredError();
  const active=await platformLegalStatus();
  if(client.session?.user?.id!==viewer.id||client.session?.user?.email!==viewer.email)throw new AuthExpiredError();
  if(active?.required===false)return active; // Previously valid accounts are not re-accepted.
  if(!matchingPlatformLegalIntent(intent,viewer.email,active))throw new Error('KOMBAX_PLATFORM_LEGAL_VERSION_INVALID');
  const legal=await client.rpc('app_kombax_platform_legal_accept_v130',{
    p_terms_version:intent.terms_version,p_privacy_version:intent.privacy_version,p_terms_accepted:intent.terms_accepted,p_privacy_acknowledged:intent.privacy_acknowledged,p_notice_version:intent.notice_version,
    p_user_agent:typeof navigator!=='undefined'?navigator.userAgent:''
  });
  if(client.session?.user?.id!==viewer.id||client.session?.user?.email!==viewer.email)throw new AuthExpiredError();
  return legal;
}
async function recordSignupLegalOrGate(session,intent){
  const live=()=>client.session?.user?.id===session.id;if(!live())throw new AuthExpiredError();
  try{const legal=await recordPlatformLegalAcceptance(intent);return {...session,platform_legal_required:legal?.required!==false,platform_legal:legal};}
  catch(error){if(!live())throw new AuthExpiredError();console.warn('Platform legal acceptance requires review:',humanError(error));const legal=await platformLegalStatus();if(!live())throw new AuthExpiredError();return {...session,platform_legal_required:legal?.required!==false,platform_legal:legal};}
}
async function completePendingPlatformLegal(session){
  if(client.session?.user?.id!==session.id)throw new AuthExpiredError();
  const pendingLegal=localStorage.getItem('uw2_pending_platform_legal');
  if(!pendingLegal)return session;
  try{const pending=JSON.parse(pendingLegal)||{};if(!matchingPlatformLegalIntent(pending,session.email,session.platform_legal))return session;
    const legal=await recordPlatformLegalAcceptance(pending);
    if(client.session?.user?.id!==session.id)throw new AuthExpiredError();
    if(legal?.required===false&&localStorage.getItem('uw2_pending_platform_legal')===pendingLegal)localStorage.removeItem('uw2_pending_platform_legal');
    return {...session,platform_legal_required:legal?.required!==false,platform_legal:legal};
  }catch(error){if(client.session?.user?.id!==session.id)throw new AuthExpiredError();console.warn('Aceptación legal KOMBAX pendiente:',humanError(error));return session;}
}
async function accountBirthDateStatusSafe(){
  try{
    const status=await client.rpc('app_kombax_account_birth_date_status_r117',{});
    return status&&typeof status==='object'?status:{present:true,required:false};
  }catch(error){
    console.warn('Estado de fecha de nacimiento:',humanError(error));
    return {present:true,required:false};
  }
}

function pendingTeamAccessFor(authUser){
  const email=String(authUser?.email||'').trim().toLowerCase();
  let local=null;
  try{local=JSON.parse(localStorage.getItem('uw2_pending_team_access')||'null')}catch{}
  const meta=authUser?.user_metadata?.kombax_pending_team_access;
  const candidate=local&&(!local.email||String(local.email).trim().toLowerCase()===email)?local:(meta&&typeof meta==='object'?meta:null);
  if(!candidate)return null;
  if(candidate.email&&String(candidate.email).trim().toLowerCase()!==email)return null;
  return {
    kind:String(candidate.kind||'generic'),
    club_slug:String(candidate.club_slug||'').trim().toLowerCase(),
    code:String(candidate.code||'').trim(),
    email:email,
    role:String(candidate.role||'').trim().toLowerCase()||null
  };
}

async function completePendingTeamAccess(authUser){
  const pending=pendingTeamAccessFor(authUser);
  if(!pending?.club_slug||!pending?.code)return {completed:false};
  let result;
  if(pending.kind==='one_time'){
    result=await client.rpc('app_kombax_invitacion_aceptar_equipo_v059',{p_codigo:pending.code});
  }else{
    try{
      result=await client.rpc('app_kombax_equipo_solicitar_v109',{p_club_slug:pending.club_slug,p_codigo:pending.code,p_rol_solicitado:pending.role});
    }catch(error){
      if(pending.role||!(
        ['PGRST202','42883'].includes(String(error?.code||''))||
        /could not find the function|function .* does not exist/i.test(String(error?.message||''))
      ))throw error;
      result=await client.rpc('app_kombax_equipo_solicitar_v060',{p_club_slug:pending.club_slug,p_codigo:pending.code});
    }
    if(result?.ok===false)throw new Error(result.message||'Código de equipo no válido.');
  }
  try{localStorage.removeItem('uw2_pending_team_access')}catch{}
  try{await client.updateUserMetadata({kombax_pending_team_access:null})}catch(error){console.warn('Limpieza de solicitud de equipo pendiente:',humanError(error));}
  return {completed:true,kind:pending.kind,club_slug:pending.club_slug,result};
}

async function completePendingClubSignup(authUser){
  const intent=authUser?.user_metadata?.kombax_pending_club_signup;
  if(!intent||!intent.club_slug||!['member','family'].includes(intent.kind))return null;
  const result=await client.rpc('app_kombax_complete_club_signup_r280',{p_slug:String(intent.club_slug),p_kind:intent.kind});
  await client.updateUserMetadata({kombax_pending_club_signup:null}).catch(()=>{});
  return result;
}
async function globalIdentityFromAuth(authUser){
  const userId=authUser.id;
  const [profiles,directProfiles,applications,platform,platformLegal,birthDate]=await Promise.all([
    client.select('perfiles',`select=*&id=eq.${qs(userId)}&limit=1`).catch(()=>[]),
    client.rpc('app_kombax_mis_perfiles_v072',{}).catch(()=>[]),
    client.rpc('app_kombax_mis_solicitudes_v072',{}).catch(()=>[]),
    platformContext(),platformLegalStatus(),accountBirthDateStatusSafe()
  ]);
  if(!client.session?.access_token||client.session?.user?.id!==userId)throw new AuthExpiredError();
  const profile=profiles?.[0]||{};
  return {
    scope:'kombax',id:userId,email:authUser.email||'',nombre:profile.nombre||authUser.user_metadata?.nombre||authUser.email||'',
    apellidos:profile.apellidos||authUser.user_metadata?.apellidos||'',telefono:profile.telefono||authUser.user_metadata?.telefono||'',preferred_locale:profile.preferred_locale||'',
    club_id:null,club:null,rol:'kombax',roles:['kombax'],directProfiles:Array.isArray(directProfiles)?directProfiles:[],applications:Array.isArray(applications)?applications:[],platform_admin:platform.authorized===true,platform_level:platform.nivel||null,
    platform_legal_required:platformLegal?.required!==false,platform_legal:platformLegal,
    birth_date_required:birthDate?.required===true,birth_date_age:birthDate?.age??null,birth_date_source:birthDate?.source||null
  };
}

async function identityFromAuth(authUser,requestedSlug=''){
  const userId=authUser.id;
  let memberships;
  try{
    memberships=await client.select('miembros_club',`select=club_id,rol,coordinacion,clubes(id,nombre,slug,lema,logo_url,portada_url,logo_presentation,portada_presentation,color_primario,color_secundario,theme_id,branding_version,activo)&perfil_id=eq.${qs(userId)}&activo=eq.true`);
  }catch(error){
    // Compatibilidad temporal si RC9 se abre antes de aplicar la migración 021.
    memberships=await client.select('miembros_club',`select=club_id,rol,clubes(id,nombre,slug,lema,logo_url,portada_url,logo_presentation,portada_presentation,color_primario,color_secundario,activo)&perfil_id=eq.${qs(userId)}&activo=eq.true`);
  }
  memberships=(memberships||[]).filter(m=>m.clubes?.activo!==false);
  if(!memberships.length)throw new Error('El usuario no pertenece a ningún club activo.');
  const priority=['direccion','secretaria','economia','comunicacion','monitor','familia','alumno'];
  memberships.sort((a,b)=>priority.indexOf(a.rol)-priority.indexOf(b.rol));
  const requested=String(requestedSlug||'').trim().toLowerCase();
  const candidate=requested?memberships.find(m=>String(m.clubes?.slug||'').toLowerCase()===requested):memberships[0];
  if(requested&&!candidate)throw new Error('Esta cuenta no está vinculada a este club. Vuelve a KOMBAX para localizar tu club o solicita la vinculación.');
  if(candidate?.clubes?.slug)selectClubSlug(candidate.clubes.slug,candidate.clubes);
  // A personal view requires an active role and a verified active own/tutor association.
  const [approved,birthDate,profiles,platform,platformLegal]=await Promise.all([
    client.rpc('app_kombax_mis_membresias_r58',{}).catch(()=>[]),
    accountBirthDateStatusSafe(),
    client.select('perfiles',`select=*&id=eq.${qs(userId)}&limit=1`).catch(()=>[]),
    platformContext(),platformLegalStatus()
  ]);
  if(!client.session?.access_token||client.session?.user?.id!==userId)throw new AuthExpiredError();
  const validPersonal=m=>Array.isArray(approved)&&approved.some(a=>a.club_id===m.club_id&&a.estado==='activo'&&a.modo===(m.rol==='familia'?'tutor':'alumno'))&&(m.rol!=='familia'||Number(birthDate?.age)>=18);
  memberships=memberships.filter(m=>!['familia','alumno'].includes(m.rol)||validPersonal(m));
  const clubMemberships=memberships.filter(m=>m.club_id===candidate.club_id);
  const clubSpaceFacets=clubMemberships.filter(m=>['familia','alumno'].includes(m.rol)).map(m=>m.rol);
  const clubRole=clubSessionRole(clubMemberships,clubMemberships[0]);
  const isCoordination=clubRole.coordinacion;
  const chosen=clubRole.chosen;
  const profile=profiles?.[0]||{};
  // The saved choice is display-only, and is revalidated against current active memberships.
  const effectiveRole=resolveClubSpaceRole({id:userId,club_id:candidate.club_id,rol:clubRole.rol,memberships,club_space_facets:clubSpaceFacets},readClubSpacePreference(userId,candidate.club_id));
  if(!effectiveRole)throw new Error('No hay un espacio de club autorizado.');
  const effectiveRoles=clubRole.roles;

  return {
    id:userId,email:authUser.email||'',nombre:profile.nombre||authUser.user_metadata?.nombre||authUser.email||'',
    apellidos:profile.apellidos||authUser.user_metadata?.apellidos||'',telefono:profile.telefono||authUser.user_metadata?.telefono||'',preferred_locale:profile.preferred_locale||'',avatar_path:profile.avatar_path||'',avatar_presentation:profile.avatar_presentation||{},
    rol:effectiveRole,active_club_role:effectiveRole,roles:effectiveRoles,club_space_facets:clubSpaceFacets,club_id:chosen.club_id,club:chosen.clubes||null,coordinacion:isCoordination,
    memberships:memberships.map(m=>({club_id:m.club_id,rol:m.rol,coordinacion:m.coordinacion===true,club:m.clubes||null})),platform_admin:platform.authorized===true,platform_level:platform.nivel||null,
    platform_legal_required:platformLegal?.required!==false,platform_legal:platformLegal,
    birth_date_required:birthDate?.required===true,birth_date_age:birthDate?.age??null,birth_date_source:birthDate?.source||null
  };
}

export const backend={
  async contract(session=state.session,{force=false}={}){
    if(!session?.club_id)throw new AuthExpiredError();
    const key=contractKey(session),now=Date.now(),cachedContract=contractCache.get(key);
    if(!force&&cachedContract?.value&&cachedContract.expires>now){
      state.setCapabilities(cachedContract.value.operations||[]);
      return cachedContract.value;
    }
    if(!force&&cachedContract?.promise)return cachedContract.promise;
    const promise=withReadSlot(async()=>{
      const c=await client.rpc(cfg.release.contractEndpoint,{p_club_id:session.club_id});
      const operations=new Set(Array.isArray(c?.operations)?c.operations:[]);
      const missingOperations=(cfg.release.requiredOperations||[]).filter(op=>!operations.has(op));
      if(!c?.ok||!c?.write_ready||c.backend_version!==cfg.release.backendVersion||Number(c.schema_epoch)!==Number(cfg.release.schemaEpoch)||c.mutation_endpoint!==cfg.release.mutationEndpoint||missingOperations.length){
        const missing=missingOperations.length?` Operaciones RC13 ausentes: ${missingOperations.join(', ')}.`:'';
        throw new Error(`Contrato backend incompatible: esperado ${cfg.release.backendVersion}/epoch ${cfg.release.schemaEpoch}/${cfg.release.mutationEndpoint}; recibido ${c?.backend_version||'—'}/epoch ${c?.schema_epoch||'—'}/${c?.mutation_endpoint||'—'}.${missing}`);
      }
      state.setCapabilities(c.operations||[]);
      contractCache.set(key,{value:c,expires:Date.now()+CONTRACT_TTL_MS});
      return c;
    }).catch(error=>{contractCache.delete(key);throw error;});
    contractCache.set(key,{promise,expires:0});
    return promise;
  },
  async probe(){if(!state.session?.club_id)throw new AuthExpiredError();return client.rpc(cfg.release.probeEndpoint,{p_club_id:state.session.club_id})},
  async diagnostic(){return client.rpc(cfg.release.diagnosticEndpoint,{})},
  async bootstrapMutate(operation,payload={}){
    const requestId=uuid();
    const response=await client.rpc(cfg.release.mutationEndpoint,{p_operation:operation,p_payload:payload,p_request_id:requestId});
    if(response?.ok===false&&response?.error_code)throw new Error(response.message||`Operación rechazada: ${response.error_code}`);
    if(!response?.ok||response.operation!==operation||response.request_id!==requestId)throw new Error(`Respuesta bootstrap inválida para ${operation}.`);
    state.pushTrace({kind:'mutation',stage:'response',ok:true,label:operation,requestId,response});
    return response.data;
  },
  async requestPasswordRecovery(email){
    state.clearError();
    const normalized=String(email||'').trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))throw new Error('Indica un correo electrónico válido.');
    try{await new SupabaseClient(cfg.supabase,{persistAuth:false}).requestPasswordRecovery(normalized);}
    catch(error){
      const message=String(error?.message||'');
      if(/rate.?limit|too many|frequent|seconds|429/i.test(message)||Number(error?.status)===429)throw new Error('Has solicitado códigos demasiado rápido. Espera un momento antes de volver a intentarlo.');
      if(/user.*not found|email.*not found|does not exist|not registered/i.test(message))return {accepted:true,email:normalized};
      throw error;
    }
    return {accepted:true,email:normalized};
  },
  async completePasswordRecovery({email,token,password}){
    state.clearError();
    const normalized=String(email||'').trim().toLowerCase();
    const code=String(token||'').replace(/\s+/g,'');
    const next=String(password||'');
    if(!/^\d{6}$/.test(code))throw new Error('El código debe tener 6 dígitos.');
    if(next.length<8)throw new Error('La nueva contraseña debe tener al menos 8 caracteres.');
    const recoveryClient=new SupabaseClient(cfg.supabase,{persistAuth:false});
    try{
      await recoveryClient.verifyPasswordRecovery(normalized,code);
    }catch(error){
      const reason=String(error?.message||'');
      if(['otp_expired','otp_disabled','bad_code_verifier','validation_failed'].includes(error?.code)||/otp|token|verification code|expired|inv[aá]lid[oa]/i.test(reason)){
        throw Object.assign(new Error('El código no es válido o ha caducado. Solicita uno nuevo e inténtalo otra vez.'),{code:'KX_RECOVERY_CODE'});
      }
      throw error;
    }
    try{
      await recoveryClient.updatePassword(next);
    }catch(error){
      const reason=String(error?.message||'');
      if(['weak_password','same_password','validation_failed'].includes(error?.code)||/password.*(?:weak|short|invalid|character|same|required|policy)|invalid password/i.test(reason)){
        throw Object.assign(new Error('La contraseña nueva no cumple los requisitos o coincide con la anterior. Elige otra y solicita un código nuevo.'),{code:'KX_RECOVERY_PASSWORD'});
      }
      throw Object.assign(new Error('No pudimos confirmar el cambio de contraseña. Si no puedes entrar con la nueva, solicita un código nuevo.'),{code:'KX_RECOVERY_UNCONFIRMED'});
    }finally{
      if(recoveryClient.session)await recoveryClient.signOut({localOnly:true});
    }
    return {ok:true,email:normalized};
  },
  async changeOwnPassword({currentPassword,password}){
    state.clearError();
    const email=String(state.session?.email||'').trim().toLowerCase();
    const expectedUserId=String(state.session?.id||'');
    const current=String(currentPassword||'');
    const next=String(password||'');
    if(!client.session?.access_token||!email||!expectedUserId)throw new AuthExpiredError('Inicia sesión de nuevo antes de cambiar la contraseña.');
    if(!current)throw new Error('Introduce tu contraseña actual.');
    if(next.length<8)throw new Error('La nueva contraseña debe tener al menos 8 caracteres.');
    if(current===next)throw new Error('La nueva contraseña debe ser distinta de la actual.');
    try{
      // Reautenticación explícita: no confiamos solo en que exista una sesión abierta.
      // Un login válido con la contraseña actual genera además una sesión reciente,
      // compatible con la protección de cambio seguro de contraseña de Supabase.
      const auth=await client.signIn(email,current);
      if(String(auth?.user?.id||'')!==expectedUserId){
        await client.signOut();persistSession(null);state.setCapabilities([]);
        throw new AuthExpiredError('No se pudo verificar de forma segura la identidad de la cuenta.');
      }
      await client.updatePassword(next);
    }catch(error){
      const message=String(error?.message||'');
      if(/invalid login credentials|invalid credentials|email or password|wrong password|bad password/i.test(message))throw new Error('La contraseña actual no es correcta.');
      if(/weak password|password.*weak|password.*short|password.*characters/i.test(message))throw new Error('La nueva contraseña no cumple los requisitos de seguridad configurados para KOMBAX.');
      throw error;
    }
    await client.signOut();
    persistSession(null);
    state.setCapabilities([]);
    return {ok:true,email};
  },
  async signInGlobal(email,password){
    state.clearError();
    const auth=await client.signIn(email,password);
    const remoteStudent=auth.user?.user_metadata?.kombax_pending_student_invite;
    const pendingStudent=remoteStudent?JSON.stringify(remoteStudent):localStorage.getItem('uw2_pending_student_membership');
    if(pendingStudent){
      try{
        const p=JSON.parse(pendingStudent)||{};
        if(!p.email||String(p.email).toLowerCase()===String(auth.user.email||'').toLowerCase()){
          await client.rpc('app_kombax_alumno_aceptar_r59',{p_codigo:String(p.code||'').trim()});
          localStorage.removeItem('uw2_pending_student_membership');
          await client.updateUserMetadata({kombax_pending_student_invite:null}).catch(()=>{});
        }
      }catch(error){console.warn('Membresía de alumno pendiente:',humanError(error));}
    }
    try{await completePendingTeamAccess(auth.user);}catch(error){console.warn('Solicitud de equipo pendiente:',humanError(error));}
    let signupResult=null,signupError=false;try{signupResult=await completePendingClubSignup(auth.user);}catch(error){signupError=true;console.warn("Vinculación pendiente:",humanError(error));}
    let session=await globalIdentityFromAuth(auth.user);
    if(signupResult||signupError)session={...session,signup_link_pending:!!signupResult,signup_link_error:signupError};
    session=await completePendingPlatformLegal(session);
    persistSession(session);
    state.setCapabilities([]);
    state.pushTrace({kind:'auth',ok:true,label:'Login KOMBAX validado',detail:session.email});
    return session;
  },
  async beginPlatformAdminAccess(email,password){
    state.clearError();
    const normalized=String(email||'').trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))throw new Error('Indica un correo electrónico válido.');
    if(!String(password||''))throw new Error('Introduce tu contraseña.');
    try{
      const auth=await client.signIn(normalized,String(password));
      const result=await client.rpc('app_kombax_platform_admin_password_session_v139',{});
      if(result?.authorized!==true)throw new Error('No se pudo abrir la sesión de administración.');
      const session=await globalIdentityFromAuth(auth.user);
      if(session.platform_admin!==true)throw new Error('No se pudo confirmar la autorización global KOMBAX.');
      const adminSession={...session,scope:'platform-admin',admin_expires_at:result.expires_at||null,platform_auth_mode:'password'};
      state.session=adminSession;state.setCapabilities([]);
      try{sessionStorage.setItem('uw2_platform_admin_session',JSON.stringify({id:adminSession.id,email:adminSession.email,expires_at:adminSession.admin_expires_at||null,auth_mode:'password'}))}catch{}
      state.pushTrace({kind:'auth',ok:true,label:'Acceso maestro: contraseña Owner verificada',detail:normalized});
      return adminSession;
    }catch(error){
      const message=technicalError(error);
      if(/platform_admin_required|not authorized|forbidden/i.test(message)){await client.signOut().catch(()=>{});throw new Error('Esta cuenta no tiene autorización de administración global KOMBAX.');}
      if(/invalid login credentials|invalid credentials|email or password/i.test(message)){await client.signOut().catch(()=>{});throw new Error('El correo o la contraseña no son correctos.');}
      await client.signOut().catch(()=>{});
      throw new Error(humanError(error));
    }
  },
  async beginPlatformCriticalAccess(){
    state.clearError();
    const normalized=String(client.session?.user?.email||state.session?.email||'').trim().toLowerCase();
    if(!normalized)throw new Error('No se pudo identificar el correo Owner.');
    try{
      const challenge=await client.rpc('app_kombax_platform_admin_challenge_start_v108',{});
      const challengeId=challenge?.challenge_id||challenge?.id;
      if(!challengeId)throw new Error('La verificación crítica ha caducado. Vuelve a intentarlo.');
      await client.requestEmailOtp(normalized);
      state.pushTrace({kind:'auth',ok:true,label:'Elevación crítica Owner: OTP solicitado',detail:normalized});
      return {challenge_id:challengeId,email:normalized,email_masked:challenge?.email_masked||normalized,expires_at:challenge?.expires_at||null};
    }catch(error){
      const message=technicalError(error);
      if(/password_required/i.test(message))throw new Error('Por seguridad, vuelve a abrir la Consola Owner con tu contraseña antes de esta operación crítica.');
      if(/challenge_rate_limit|rate limit/i.test(message))throw new Error('Espera unos segundos antes de solicitar otro código de seguridad.');
      throw new Error(humanError(error));
    }
  },
  async completePlatformCriticalAccess(email,token,challengeId){
    state.clearError();
    const normalized=String(email||'').trim().toLowerCase();
    const code=String(token||'').replace(/\s+/g,'');
    if(!/^\d{6}$/.test(code))throw new Error('Introduce el código de 6 dígitos recibido por correo.');
    try{
      const auth=await client.verifyEmailOtp(normalized,code);
      const result=await client.rpc('app_kombax_platform_admin_challenge_complete_v108',{p_challenge_id:challengeId});
      if(result?.authorized!==true)throw new Error('No se pudo completar la autorización crítica.');
      const session=await globalIdentityFromAuth(auth.user);
      const adminSession={...session,scope:'platform-admin',admin_expires_at:result.expires_at||null,platform_auth_mode:'critical-otp'};
      state.session=adminSession;state.setCapabilities([]);
      state.pushTrace({kind:'auth',ok:true,label:'Elevación crítica Owner: OTP verificado',detail:normalized});
      return adminSession;
    }catch(error){
      const message=technicalError(error);
      if(/otp.*expired|token.*expired|invalid.*otp|token.*invalid|invalid.*token/i.test(message))throw new Error('El código no es válido o ha caducado. Solicita uno nuevo.');
      throw new Error(humanError(error));
    }
  },
  async restorePlatformAdminAccess(){
    if(!client.session?.access_token)return null;
    try{
      await client.fresh();
      const context=await platformContext();
      if(context?.authorized!==true)return null;
      const authUser=client.session?.user;
      if(!authUser?.id)return null;
      const session=await globalIdentityFromAuth(authUser);
      if(session.platform_admin!==true)return null;
      const out={...session,scope:'platform-admin',admin_expires_at:context.expires_at||null};state.session=out;state.setCapabilities([]);return out;
    }catch{return null;}
  },
  async signOutPlatformAdmin(){
    try{
      if(client.session?.access_token)await client.rpc('app_kombax_platform_admin_session_end_v108',{}).catch(()=>null);
      await client.signOut();
    }finally{state.session=null;state.setCapabilities([]);try{sessionStorage.removeItem('uw2_platform_admin_session')}catch{}}
  },
  async registerGlobalAccount({email,password,nombre='',apellidos='',fecha_nacimiento='',terms=false,privacy=false,accountType='',pendingTeamAccess=null,pendingStudentInvite=null,studentInvitationContinuation=null}){
    state.clearError();
    if(String(password||'').length<8)throw new Error(t('marketing.gateway.auth.passwordError'));
    if(terms!==true)throw new Error('Debes aceptar las Condiciones de uso de KOMBAX.');
    if(privacy!==true)throw new Error('Debes confirmar que has leído la Política de Privacidad de KOMBAX.');
    const legalIntent=platformLegalIntent(email,PLATFORM_LEGAL_VERSIONS,terms,privacy);if(!legalIntent)throw new Error('KOMBAX_PLATFORM_LEGAL_VERSION_INVALID');
    const birth=validateBirthDate(fecha_nacimiento,{minAge:16,minimumMessage:'La cuenta KOMBAX independiente está disponible a partir de los 16 años. Si eres menor, utiliza el acceso familiar/tutor.'});
    const selectedType=['club','marca','federacion','profesional','media'].includes(accountType)?accountType:''; // Competidor/Miembro/Espectador se fijan al activar su perfil, no en Auth signup.
    const teamIntent=pendingTeamAccess&&typeof pendingTeamAccess==='object'?{
      kind:String(pendingTeamAccess.kind||'generic'),
      club_slug:String(pendingTeamAccess.club_slug||'').trim().toLowerCase(),
      code:String(pendingTeamAccess.code||'').trim(),
      email:String(email||'').trim().toLowerCase(),
      role:String(pendingTeamAccess.role||'').trim().toLowerCase()||null
    }:null;
    const auth=await client.signUp(email,password,{nombre,apellidos,fecha_nacimiento:birth.value,tipo_cuenta:'kombax_global',kombax_account_type:selectedType,preferred_locale:getLocale(),kombax_pending_team_access:teamIntent,kombax_student_invitation_continuation:makeStudentInvitationHint(studentInvitationContinuation),kombax_pending_student_invite:pendingStudentInvite?{code:String(pendingStudentInvite.code||''),email:String(email).trim().toLowerCase()}:null});
    if(!auth?.access_token){
      localStorage.setItem('uw2_pending_kombax_global',JSON.stringify({email}));
      localStorage.setItem('uw2_pending_platform_legal',JSON.stringify(legalIntent));
      if(teamIntent)localStorage.setItem('uw2_pending_team_access',JSON.stringify(teamIntent));
      return {confirmationRequired:true};
    }
    const pendingTeamResult=teamIntent?await completePendingTeamAccess(auth.user):{completed:false};
    let session=await globalIdentityFromAuth(auth.user);
    session=await recordSignupLegalOrGate(session,legalIntent);
    persistSession(session);state.setCapabilities([]);return {confirmationRequired:false,session,pendingTeamResult};
  },
  async acceptPlatformLegal(versions,terms,privacy){
    if(!client.session?.access_token)throw new AuthExpiredError('Inicia sesión para aceptar las condiciones de KOMBAX.');
    if(state.session?.support_mode||(state.session?.id&&state.session.id!==client.session?.user?.id))throw new AuthExpiredError();
    const intent=platformLegalIntent(client.session?.user?.email,versions,terms,privacy);if(!intent)throw new Error('KOMBAX_PLATFORM_LEGAL_VERSION_INVALID');
    const legal=await recordPlatformLegalAcceptance(intent);
    if(legal?.required!==false)throw new Error('No se pudo registrar la aceptación legal de KOMBAX.');
    if(state.session){const updated={...state.session,platform_legal_required:false,platform_legal:legal};persistSession(updated);}
    return legal;
  },
  async signIn(email,password){
    state.clearError();
    const auth=await client.signIn(email,password);
    try{
      const pendingRegistration=localStorage.getItem('uw2_pending_registration');
      if(pendingRegistration){
        const p=JSON.parse(pendingRegistration);
        if(!p.email||String(p.email).toLowerCase()===String(auth.user.email||'').toLowerCase()){await this.bootstrapMutate('cuenta.registrar',p.payload);localStorage.removeItem('uw2_pending_registration');}
      }
      const pendingTeam=await completePendingTeamAccess(auth.user);
      let session;
      try{session=await identityFromAuth(auth.user,selectedClubSlug());}
      catch(error){
        if(pendingTeam.completed&&pendingTeam.kind!=='one_time')throw new Error('Solicitud enviada al club. Tu acceso está pendiente de aprobación.');
        throw error;
      }
      session=await completePendingPlatformLegal(session);
      await this.contract(session);
      persistSession(session);
      const pendingLegal=localStorage.getItem('uw2_pending_legal');
      if(pendingLegal){try{const entries=JSON.parse(pendingLegal)||[];for(const item of entries)await this.mutate('legal.aceptar',{tipo:item.tipo,version:item.version||'2.0.0',aceptado:item.aceptado!==false,socio_id:item.socio_id||null,user_agent:navigator.userAgent});localStorage.removeItem('uw2_pending_legal');}catch(error){console.warn('Aceptaciones legales pendientes:',humanError(error));}}
      state.pushTrace({kind:'auth',ok:true,label:'Login validado',detail:`${session.email} · ${session.rol}`});
      return session;
    }catch(error){
      await client.signOut().catch(()=>{});
      persistSession(null);
      state.setCapabilities([]);
      throw error;
    }
  },
  async registerAccount(input){
    const legalIntent=platformLegalIntent(input.email,PLATFORM_LEGAL_VERSIONS,input.terms,input.privacy);if(!legalIntent)throw new Error('KOMBAX_PLATFORM_LEGAL_VERSION_INVALID');
    if(String(input.password||'').length<8)throw new Error(t('marketing.gateway.auth.passwordError'));
    const clubSlug=input.club_slug||selectedClubSlug()||cfg.clubSlug;
    const minimumAge=input.tipo_cuenta==='tutor'?18:16;
    const birth=validateBirthDate(input.adulto_fecha_nacimiento,{minAge:minimumAge,minimumMessage:input.tipo_cuenta==='tutor'?'La cuenta de padre, madre o tutor requiere una persona adulta de 18 años o más.':'El autorregistro como alumno está disponible a partir de los 16 años.'});
    const intent={club_slug:clubSlug,kind:input.tipo_cuenta==='tutor'?'family':'member'};
    const auth=await client.signUp(input.email,input.password,{nombre:input.adulto_nombre,apellidos:input.adulto_apellidos,fecha_nacimiento:birth.value,tipo_cuenta:'kombax_global',preferred_locale:getLocale(),kombax_pending_club_signup:intent});
    const payload={club_slug:clubSlug,tipo_cuenta:input.tipo_cuenta,adulto_nombre:input.adulto_nombre,adulto_apellidos:input.adulto_apellidos,telefono:input.telefono||'',fecha_nacimiento_adulto:input.adulto_fecha_nacimiento||null,menor_nombre:input.menor_nombre||null,menor_apellidos:input.menor_apellidos||null,fecha_nacimiento_menor:input.menor_fecha_nacimiento||null,disciplina_id:input.disciplina_id||null,grupo_id:input.grupo_id||null,tarifa_id:input.tarifa_id||null,invite_code:input.invite_code||null};
    if(!auth?.access_token){localStorage.setItem('uw2_pending_platform_legal',JSON.stringify(legalIntent));return {confirmationRequired:true};}
    const result=await completePendingClubSignup(auth.user);
    const session=await recordSignupLegalOrGate({...await globalIdentityFromAuth(auth.user),signup_link_pending:true},legalIntent);persistSession(session);state.setCapabilities([]);
    // Club legal acceptances remain a separate authenticated step once a ficha is approved.
    return {confirmationRequired:false,session,pending:true,result};
  },
  async accountBirthDateStatus(){
    if(!client.session?.access_token)throw new AuthExpiredError();
    return client.rpc('app_kombax_account_birth_date_status_r117',{});
  },
  async setAccountBirthDate(fecha_nacimiento){
    if(!client.session?.access_token)throw new AuthExpiredError();
    const birth=validateBirthDate(fecha_nacimiento);
    const result=await client.rpc('app_kombax_account_birth_date_set_r117',{p_fecha_nacimiento:birth.value});
    if(state.session){
      persistSession({...state.session,birth_date_required:false,birth_date_age:result?.age??birth.age,birth_date_source:'self_service_completion'});
    }
    return result;
  },
  async validateInvitation(code,email){
    const normalized=String(email||'').trim().toLowerCase();
    return this.publicRpc('app_kombax_invitacion_validar_v059',{p_codigo:String(code||'').trim(),p_email:normalized});
  },
  async validateTeamInvitation(code,email){return this.validateInvitation(code,email);},
  async acceptStudentMembership(code){
    if(!client.session?.access_token)throw new AuthExpiredError();
    return client.rpc('app_kombax_alumno_aceptar_r59',{p_codigo:String(code||'').trim()});
  },
  async studentCardOnboardingInfo(code,photos=false){
    if(!client.session?.access_token)throw new AuthExpiredError();
    return client.rpc(photos?'kx_club_card_onboarding_info_v2':'kx_club_card_onboarding_info_v1',{p_codigo:String(code||'').trim()});
  },
  async acceptStudentMembershipWithCard(code,args){
    if(!client.session?.access_token)throw new AuthExpiredError();
    return client.rpc(Object.hasOwn(args||{},'p_photo_version')?'kx_club_card_accept_invitation_v2':Object.hasOwn(args||{},'p_directory_authorize')?'kx_club_fighter_accept_invitation_v1':'kx_club_card_accept_invitation_v1',{p_codigo:String(code||'').trim(),...args});
  },
  async acceptTeamInvitation(code){
    if(!client.session?.access_token)throw new AuthExpiredError();
    return client.rpc('app_kombax_invitacion_aceptar_equipo_v059',{p_codigo:String(code||'').trim()});
  },
  async requestTeamAccess(clubSlug,code,email='',role=''){
    const requestedRole=String(role||'').trim().toLowerCase()||null;
    if(!client.session?.access_token){localStorage.setItem('uw2_pending_team_access',JSON.stringify({club_slug:clubSlug,code:String(code||'').trim(),email,role:requestedRole}));return {loginRequired:true};}
    let result;
    try{result=await this.globalWriteRpc('app_kombax_equipo_solicitar_v109',{p_club_slug:clubSlug,p_codigo:String(code||'').trim(),p_rol_solicitado:requestedRole});}
    catch(error){
      const missing=['PGRST202','42883'].includes(String(error?.code||''))||/could not find the function|function .* does not exist/i.test(String(error?.message||''));
      if(!missing)throw error;
      if(requestedRole)throw error;
      result=await this.globalWriteRpc('app_kombax_equipo_solicitar_v060',{p_club_slug:clubSlug,p_codigo:String(code||'').trim()});
    }
    if(result?.ok===false)throw new Error(result.message||'Código de equipo no válido.');
    return {loginRequired:false,result};
  },
  async restore(){
    const saved=readAppSession(); if(!saved||!client.session?.access_token){persistSession(null);return null;}
    try{
      await client.fresh();
      const authUser=client.session?.user||{id:saved.id,email:saved.email,user_metadata:{nombre:saved.nombre,apellidos:saved.apellidos}};
      if(saved.scope==='kombax'){
        const session=await globalIdentityFromAuth(authUser);persistSession(session);state.setCapabilities([]);return session;
      }
      const session=await identityFromAuth(authUser,saved?.club?.slug||selectedClubSlug());
      await this.contract(session); persistSession(session); return session;
    }catch(error){
      // Una pérdida puntual de red no invalida una sesión que sigue almacenada.
      // Conservamos el contexto local y dejamos que las lecturas reintenten al recuperar conexión.
      if(isTransientNetworkError(error)&&client.session?.access_token){state.clearTenantState();state.setCapabilities([]);persistSession(null);return null;}
      const authExpired=error instanceof AuthExpiredError||error?.code==='AUTH_EXPIRED';
      // Una cuenta KOMBAX puede existir sin membresía de club. No debe expulsarse por ello.
      if(!authExpired)try{
        const authUser=client.session?.user||{id:saved.id,email:saved.email,user_metadata:{nombre:saved.nombre,apellidos:saved.apellidos}};
        if(client.session?.access_token){const session=await globalIdentityFromAuth(authUser);persistSession(session);state.setCapabilities([]);return session;}
      }catch(globalError){
        if(isTransientNetworkError(globalError)&&client.session?.access_token){console.warn('Identidad KOMBAX pendiente de red:',humanError(globalError));persistSession(saved);return saved;}
        console.warn('No se restaura la identidad KOMBAX:',humanError(globalError));
      }
      console.warn('No se restaura la sesión:',humanError(error));await client.signOut().catch(()=>{});persistSession(null);
      if(authExpired)throw new AuthExpiredError();
      return null;
    }
  },
  async selectClubSpace(requestedRole){
    // Selection never changes the actual authenticated Supabase identity or grants a role.
    const previous=state.session;
    if(!previous?.club_id||previous.support_mode)throw new Error('No hay un espacio autorizado.');
    let current;try{await client.fresh();current=await identityFromAuth(client.session.user,previous.club?.slug);}catch(error){state.clearTenantState();state.setCapabilities([]);clearContractCache();await this.switchGlobal().catch(()=>this.signOut());throw error;}
    let next;try{next=chooseClubSpace(current,String(requestedRole||''));}catch(error){state.clearTenantState();state.setCapabilities([]);persistSession(current);await this.contract(current);throw error;}
    clearContractCache();state.setCapabilities([]);
    invalidateCache(`${previous.club_id}:${previous.id}:`);
    state.clearTenantState();
    await this.contract(next);persistSession(next);
    writeClubSpacePreference(next.id,next.club_id,next.rol);
    return next;
  },
  async refreshClubAccess(){
    const prior=state.session;if(!prior?.club_id||prior.support_mode)return prior;
    try{
      await client.fresh();
      if(state.session!==prior)return state.session;
      const fresh=await identityFromAuth(client.session.user,prior.club.slug);
      if(state.session!==prior)return state.session;
      if(sameSessionSnapshot(prior,fresh))return prior;
      if(accountContextKey(fresh)!==accountContextKey(prior)||!sameSessionSnapshot(fresh.roles,prior.roles)||fresh.coordinacion!==prior.coordinacion){
        invalidateCache(`${prior.club_id}:${prior.id}:`);state.clearTenantState();state.setCapabilities([]);clearContractCache();await this.contract(fresh);
        if(state.session!==prior)return state.session;
      }
      persistSession(fresh);return fresh;
    }catch(error){
      if(state.session!==prior)return state.session;
      state.clearTenantState();state.setCapabilities([]);clearContractCache();await this.switchGlobal().catch(()=>this.signOut());return state.session;
    }
  },
  async accountClubs(){
    if(!client.session?.access_token||!state.session?.id)throw new AuthExpiredError();
    const ticket=readClock.snapshot();
    const rows=await client.select('miembros_club',`select=club_id,rol,coordinacion,clubes(id,nombre,slug,logo_url,activo)&perfil_id=eq.${qs(state.session.id)}&activo=eq.true`);
    readClock.assert(ticket);
    const approved=await client.rpc('app_kombax_mis_membresias_r58',{}).catch(()=>[]);
    const age=await accountBirthDateStatusSafe();
    readClock.assert(ticket);
    const clubs=new Map();
    for(const row of rows||[]){if(!row.clubes?.slug||row.clubes.activo===false)continue;if(['familia','alumno'].includes(row.rol)&&!(Array.isArray(approved)&&approved.some(m=>m.club_id===row.club_id&&m.estado==='activo'&&m.modo===(row.rol==='familia'?'tutor':'alumno'))&&(row.rol!=='familia'||Number(age?.age)>=18)))continue;const item=clubs.get(row.club_id)||{club_id:row.club_id,club:row.clubes,roles:[]};if(!item.roles.includes(row.rol))item.roles.push(row.rol);if(row.coordinacion&&!item.roles.includes('coordinacion')&&!item.roles.includes('direccion'))item.roles.push('coordinacion');clubs.set(row.club_id,item);}
    return [...clubs.values()];
  },
  async switchGlobal(){
    if(!client.session?.access_token)throw new AuthExpiredError();
    await client.fresh();
    const user=client.session?.user;
    if(!user?.id)throw new AuthExpiredError();
    const session=await completePendingPlatformLegal(await globalIdentityFromAuth(user));
    const previous=state.session;
    if(previous?.club_id)invalidateCache(`${previous.club_id}:${previous.id}:`);
    clearContractCache();state.clearTenantState();state.setCapabilities([]);clearSelectedClub();persistSession(session);
    return session;
  },
  async switchClub(slug,{role=null}={}){
    if(!client.session?.access_token)throw new AuthExpiredError();
    const previous=state.session;
    try{
      if(previous?.club_id)invalidateCache(`${previous.club_id}:${previous.id}:`);clearContractCache();selectClubSlug(slug);state.clearTenantState();
      const authUser=client.session.user||{id:previous?.id,email:previous?.email,user_metadata:{nombre:previous?.nombre,apellidos:previous?.apellidos}};
      const session=await identityFromAuth(authUser,slug);
      if(session.club?.slug!==slug)throw new Error('No perteneces a este club o la membresía no está activa.');
      const next=role?chooseClubSpace(session,String(role)):session;
      await this.contract(next);persistSession(next);
      if(role)writeClubSpacePreference(next.id,next.club_id,next.rol);
      return next;
    }catch(error){
      state.clearTenantState();state.setCapabilities([]);clearContractCache();if(previous?.club?.slug){try{const renewed=await identityFromAuth(client.session.user,previous.club.slug);await this.contract(renewed);persistSession(renewed);}catch{await this.switchGlobal().catch(()=>this.signOut());}}else{await this.switchGlobal().catch(()=>this.signOut());}throw error;
    }
  },
  async setPreferredLocale(locale){
    if(!client.session?.access_token)return {ok:false,local_only:true};
    const normalized=String(locale||'').trim().toLowerCase();
    try{const out=await client.rpc('app_kombax_set_preferred_locale_i18n_b01',{p_locale:normalized});await client.updateUserMetadata({preferred_locale:normalized}).catch(error=>console.warn('Locale Auth metadata:',humanError(error)));if(state.session){persistSession({...state.session,preferred_locale:out?.preferred_locale||normalized});}return out;}
    catch(error){console.warn('Preferencia de idioma no persistida en cuenta:',humanError(error));return {ok:false,local_only:true};}
  },
  async getPreferredLocale(){
    if(!client.session?.access_token)return state.session?.preferred_locale||null;
    try{const out=await client.rpc('app_kombax_get_preferred_locale_i18n_b01',{});return out?.preferred_locale||state.session?.preferred_locale||null;}catch{return state.session?.preferred_locale||null;}
  },
  hasCapability(operation){return state.can(operation)},
  async signOut({preserveTrace=false}={}){
    const prior=state.session;
    if(prior?.id&&client.session?.access_token){
      try{await releaseWebPush({rpc:(name,args)=>client.rpc(name,args)});}catch{console.warn('WEB_PUSH_RELEASE_UNCONFIRMED');}
    }
    if(prior?.id&&!prior.support_mode&&client.session?.access_token){
      try{
        const native=window.UrbanWarriorsNative, token=String(native?.getPushToken?.()||'').trim();
        if(token){
          await client.request('/rest/v1/rpc/app_kombax_push_device_release_r291',{method:'POST',body:JSON.stringify({p_token:token}),timeoutMs:4000},false);
          const prefix=`uw_push_synced_token_20083:${prior.id}:`;
          for(let index=localStorage.length-1;index>=0;index--){const key=localStorage.key(index);if(key?.startsWith(prefix))localStorage.removeItem(key);}
        }
      }catch{console.warn('No se pudo confirmar la desvinculación de los avisos de este dispositivo.');}
    }
    await client.signOut();if(prior?.id)invalidateCache(`${prior.club_id||'public'}:${prior.id}:`);persistSession(null);clearContractCache();state.clearTenantState();state.setCapabilities([]);clearSelectedClub();readInflight.clear();if(!preserveTrace)state.trace=[];},
  async select(table,query='select=*'){
    return dedupeRead(`select:${table}:${query}`,async()=>{
      const t0=performance.now();
      try{const data=await client.select(table,query);state.pushTrace({kind:'read',ok:true,label:`SELECT ${table}`,ms:Math.round(performance.now()-t0),count:Array.isArray(data)?data.length:undefined});return data;}
      catch(error){state.pushTrace({kind:'read',ok:false,label:`SELECT ${table}`,ms:Math.round(performance.now()-t0),error:technicalError(error)});throw error;}
    });
  },
  async globalReadRpc(name,args={}){
    if(!client.session?.access_token)throw new AuthExpiredError();
    return dedupeRead(`globalReadRpc:${name}:${stableArgs(args)}`,async()=>{
      const t0=performance.now();
      try{const data=await client.rpc(name,args);state.pushTrace({kind:'read',ok:true,label:`GLOBAL RPC ${name}`,ms:Math.round(performance.now()-t0),count:Array.isArray(data)?data.length:undefined});return data;}
      catch(error){state.pushTrace({kind:'read',ok:false,label:`GLOBAL RPC ${name}`,ms:Math.round(performance.now()-t0),error:technicalError(error)});throw error;}
    });
  },
  async invokeFunction(name,payload={},timeoutMs=30000,assertCurrent=null){
    if(!client.session?.access_token)throw new AuthExpiredError();
    const t0=performance.now();state.pushTrace({kind:'mutation',stage:'request',ok:null,label:`EDGE ${name}`});
    try{const data=await client.invokeFunction(name,payload,timeoutMs,assertCurrent);state.pushTrace({kind:'mutation',stage:'response',ok:true,label:`EDGE ${name}`,ms:Math.round(performance.now()-t0)});return data;}
    catch(error){state.pushTrace({kind:'mutation',stage:'response',ok:false,label:`EDGE ${name}`,ms:Math.round(performance.now()-t0),error:technicalError(error)});throw error;}
  },
  async downloadFunction(name,payload={},timeoutMs=30000){
    if(!client.session?.access_token)throw new AuthExpiredError();
    const t0=performance.now();state.pushTrace({kind:'read',stage:'request',ok:null,label:`EDGE DOWNLOAD ${name}`});
    try{const blob=await client.downloadFunction(name,payload,timeoutMs);state.pushTrace({kind:'read',stage:'response',ok:true,label:`EDGE DOWNLOAD ${name}`,ms:Math.round(performance.now()-t0),bytes:Number(blob?.size||0)});return blob;}
    catch(error){state.pushTrace({kind:'read',stage:'response',ok:false,label:`EDGE DOWNLOAD ${name}`,ms:Math.round(performance.now()-t0),error:technicalError(error)});throw error;}
  },
  async publicInvokeFunction(name,payload={},timeoutMs=30000){
    const t0=performance.now();
    try{const data=await withReadSlot(()=>client.invokeFunction(name,payload,timeoutMs));state.pushTrace({kind:'read',ok:true,label:`PUBLIC EDGE ${name}`,ms:Math.round(performance.now()-t0)});return data;}
    catch(error){state.pushTrace({kind:'read',ok:false,label:`PUBLIC EDGE ${name}`,ms:Math.round(performance.now()-t0),error:technicalError(error)});throw error;}
  },
  async publicRpc(name,args={}){
    const t0=performance.now();
    try{const data=await withReadSlot(()=>client.rpc(name,args));state.pushTrace({kind:'read',ok:true,label:`PUBLIC RPC ${name}`,ms:Math.round(performance.now()-t0)});return data;}
    catch(error){state.pushTrace({kind:'read',ok:false,label:`PUBLIC RPC ${name}`,ms:Math.round(performance.now()-t0),error:technicalError(error)});throw error;}
  },
  async publicDocumentDownload(credentialId){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),30000);
    try{
      const response=await fetch(`${client.url}/functions/v1/professional-public-document`,{method:'POST',headers:{apikey:client.key,Authorization:`Bearer ${client.session?.access_token||client.key}`,'Content-Type':'application/json'},body:JSON.stringify({credential_id:credentialId}),signal:ctrl.signal});
      if(!response.ok)throw new Error('El documento no está disponible públicamente.');
      const blob=await response.blob();
      if(!['application/pdf','image/jpeg','image/png','image/webp'].includes(blob.type)||blob.size>15728640)throw new Error('Formato documental no admitido.');
      return blob;
    }finally{clearTimeout(timer);}
  },
  async globalWriteRpc(name,args={},assertCurrent=null){
    if(!client.session?.access_token)throw new AuthExpiredError();
    const t0=performance.now();state.pushTrace({kind:'mutation',stage:'request',ok:null,label:`GLOBAL RPC ${name}`});
    try{const data=await client.rpc(name,args,assertCurrent);state.pushTrace({kind:'mutation',stage:'response',ok:true,label:`GLOBAL RPC ${name}`,ms:Math.round(performance.now()-t0)});return data;}
    catch(error){state.pushTrace({kind:'mutation',stage:'response',ok:false,label:`GLOBAL RPC ${name}`,ms:Math.round(performance.now()-t0),error:technicalError(error)});throw error;}
  },
  async readRpc(name,args={}){
    if(!state.session?.club_id)throw new AuthExpiredError();
    return dedupeRead(`readRpc:${name}:${stableArgs(args)}`,async()=>{
      const t0=performance.now();
      try{const data=await client.rpc(name,args);state.pushTrace({kind:'read',ok:true,label:`RPC ${name}`,ms:Math.round(performance.now()-t0),count:Array.isArray(data)?data.length:undefined});return data;}
      catch(error){state.pushTrace({kind:'read',ok:false,label:`RPC ${name}`,ms:Math.round(performance.now()-t0),error:technicalError(error)});throw error;}
    });
  },
  async writeRpc(name,args={}){
    if(!state.session?.club_id)throw new AuthExpiredError();
    const t0=performance.now();
    state.pushTrace({kind:'mutation',stage:'request',ok:null,label:`RPC ${name}`});
    try{const data=await client.rpc(name,args);state.pushTrace({kind:'mutation',stage:'response',ok:true,label:`RPC ${name}`,ms:Math.round(performance.now()-t0)});return data;}
    catch(error){state.pushTrace({kind:'mutation',stage:'response',ok:false,label:`RPC ${name}`,ms:Math.round(performance.now()-t0),error:technicalError(error)});const safe=new Error(humanError(error));if(['app_kx_collection_action_v1','app_kx_counter_transfer_verify_r282'].includes(name)&&/FINANCE_TRANSFER_REFERENCE_ALREADY_USED/.test(technicalError(error)))safe.code='FINANCE_TRANSFER_REFERENCE_ALREADY_USED';throw safe;}
  },
  async mutate(operation,payload={},options={}){
    if(!state.session?.club_id)throw new AuthExpiredError();
    if(options.contract!==false)await this.contract();
    const requestId=options.requestId||uuid();
    const body={...payload}; if(body.club_id==null)body.club_id=state.session.club_id;
    const request={p_operation:operation,p_payload:body,p_request_id:requestId};
    const t0=performance.now();
    state.pushTrace({kind:'mutation',stage:'request',ok:null,label:operation,requestId,payload:body});
    try{
      const response=await client.rpc(cfg.release.mutationEndpoint,request);
      const valid=response?.ok&&response.backend_version===cfg.release.backendVersion&&response.operation===operation&&response.request_id===requestId;
      if(!valid)throw new Error(`Respuesta de guardado no verificable para ${operation}.`);
      state.pushTrace({kind:'mutation',stage:'response',ok:true,label:operation,requestId,ms:Math.round(performance.now()-t0),response});
      return response.data;
    }catch(error){
      state.pushTrace({kind:'mutation',stage:'response',ok:false,label:operation,requestId,ms:Math.round(performance.now()-t0),error:technicalError(error)});
      throw new Error(humanError(error));
    }
  },
  async upload(bucket,path,file,upsert=false,assertCurrent=null){const out=await client.upload(bucket,path,file,upsert,assertCurrent);state.pushTrace({kind:'storage',ok:true,label:`UPLOAD ${bucket}`,detail:path});return out;},
  async uploadResumable(bucket,path,file,{upsert=false,onProgress=null}={}){
    const started=performance.now();
    try{
      const out=await client.uploadResumable(bucket,path,file,{upsert,onProgress});
      state.pushTrace({kind:'storage',ok:true,label:`TUS ${bucket}`,detail:path,ms:Math.round(performance.now()-started)});
      return out;
    }catch(error){
      state.pushTrace({kind:'storage',ok:false,label:`TUS ${bucket}`,detail:path,ms:Math.round(performance.now()-started),error:technicalError(error)});
      throw error;
    }
  },
  async remove(bucket,path,assertCurrent=null){const out=await client.remove(bucket,path,assertCurrent);state.pushTrace({kind:'storage',ok:true,label:`DELETE ${bucket}`,detail:path});return out;},
  async signedUrl(bucket,path,expires=600){return client.signedUrl(bucket,path,expires)},
  async download(bucket,path,expires=600){const blob=await client.downloadSigned(bucket,path,expires);state.pushTrace({kind:'storage',ok:true,label:`DOWNLOAD ${bucket}`,detail:path});return blob;},
  async localAssetFile(path,options={}){return client.localAssetFile(path,options)},
  publicUrl(bucket,path){return client.publicUrl(bucket,path)}
};
