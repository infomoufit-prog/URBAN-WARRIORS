export const normalizeInvitationEmail=value=>String(value||'').trim().toLowerCase();
const personalStudentCode=/^ALU-[A-Z0-9]{10}$/i;
const clubSlug=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function readPersonalStudentEntry(url){
  const u=new URL(url);
  const code=String(u.searchParams.get('access_code')||u.searchParams.get('invite')||'').trim().toUpperCase();
  const slug=String(u.searchParams.get('club')||'').trim().toLowerCase();
  return personalStudentCode.test(code)&&clubSlug.test(slug)?{code,slug}:null;
}

// A resume hint only; never used as proof of identity or authorization.
export function makeStudentInvitationHint(entry){
  const code=String(entry?.code||'').trim().toUpperCase();
  const slug=String(entry?.slug||'').trim().toLowerCase();
  return personalStudentCode.test(code)&&clubSlug.test(slug)?{code,slug}:null;
}
export function readConfirmedStudentInvitation(user){
  if(!user?.id||!user.email_confirmed_at||!normalizeInvitationEmail(user.email))return null;
  return makeStudentInvitationHint(user.user_metadata?.kombax_student_invitation_continuation);
}
export function withoutInvitationParameters(url){
  const u=new URL(url);
  for(const key of ['access_code','access_type','invite','invite_type','team_role'])u.searchParams.delete(key);
  return u.pathname+u.search+u.hash;
}

export function validateStudentEntryDetails(info,slug){
  if(info?.valid!==true||info.tipo!=='alumno'||info.club_slug!==slug||Boolean(info.vincula_ficha)!==Boolean(info.socio_id))throw new Error('Invitación no válida para este correo o club, o caducada.');
  return info.vincula_ficha?'bound':'future';
}

export function requireInvitationAccount(user,email){
  if(!user?.id||!user.email_confirmed_at||normalizeInvitationEmail(user.email)!==normalizeInvitationEmail(email))throw new Error('Inicia sesión con el correo verificado al que el club envió la invitación.');
}

export async function registerFutureStudentInvitation(rpc,endpoint,payload,id){
  const operation='cuenta.registrar';
  const response=await rpc(endpoint,{p_operation:operation,p_payload:payload,p_request_id:id});
  if(response?.ok!==true||response.operation!==operation||response.request_id!==id||response.data?.invitation?.tipo!=='alumno')throw new Error('No se pudo confirmar la solicitud con esta invitación. Contacta con el club antes de volver a intentarlo.');
  return response.data;
}
