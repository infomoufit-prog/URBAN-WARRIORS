import { formatCurrency, formatDate, formatDateTime, getLocale, t } from '../i18n/index.js';
import {localAttendanceClock} from './tester-fixes-r337.js';
import { localizeSystemText } from '../i18n/legacy-runtime.js';
export const esc = (value) => String(value ?? '')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#039;');

export const uuid = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const b = new Uint8Array(16); globalThis.crypto?.getRandomValues?.(b);
  b[6]=(b[6]&15)|64; b[8]=(b[8]&63)|128;
  const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
};

export const isoDate = (date=new Date()) => date.toISOString().slice(0,10);
export const monthStart = (date=new Date()) => `${date.toISOString().slice(0,7)}-01`;

export const localIsoDate = (date=new Date()) => {
  const d = new Date(date);
  const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
};
export function weekRange(offset=0, base=new Date()) {
  // Club schedules use Madrid civil dates, not the local browser timezone.
  const day=localAttendanceClock(base).slice(0,10),d=new Date(day+'T12:00:00Z');
  const mondayIndex=(d.getUTCDay()+6)%7;
  d.setUTCDate(d.getUTCDate()-mondayIndex+(Number(offset)||0)*7);
  const start=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);
  return {start,end:d.toISOString().slice(0,10)};
}
export function sortSessionsForWeek(rows, offset=0, now=new Date()) {
  const nowKey=localAttendanceClock(now).slice(0,16);
  return [...(rows||[])].sort((a,b)=>{
    const ak=`${String(a?.fecha||'')} ${String(a?.hora_inicio||'').slice(0,5)}`;
    const bk=`${String(b?.fecha||'')} ${String(b?.hora_inicio||'').slice(0,5)}`;
    if(Number(offset)===0){const af=ak>=nowKey,bf=bk>=nowKey;if(af!==bf)return af?-1:1;return af?ak.localeCompare(bk):bk.localeCompare(ak);}
    return ak.localeCompare(bk);
  });
}
export const money = (value,currency='EUR') => formatCurrency(Number(value||0),{currency});
export const dateFmt = (value) => formatDate(value);
export const dtFmt = (value) => formatDateTime(value);
export const fullName = (name='',surnames='') => [name,surnames].map(value=>String(value||'').trim()).filter(Boolean).join(' ').replace(/\s+/g,' ');
export const byName = (a,b) => String(a?.nombre||a?.titulo||'').localeCompare(String(b?.nombre||b?.titulo||''),getLocale());
export const opt = (rows, selected, label=(r)=>r.nombre) => rows.map(r=>`<option value="${esc(r.id)}" ${String(r.id)===String(selected||'')?'selected':''}>${esc(label(r))}</option>`).join('');
export const sleep = (ms) => new Promise(r=>setTimeout(r,ms));

export function technicalError(error) {
  return [error?.message,error?.details,error?.hint].filter(Boolean).join(' · ') || String(error||'');
}

const TECHNICAL_ERROR_PATTERN=/(?:\brls\b|row[- ]level security|\brpc\b|\bpgrst\w*\b|sqlstate|postgres|supabase|schema cache|\bschema\b|\bconstraint\b|foreign key|duplicate key|violates|permission denied|\bpolicy\b|\brelation\b|\bcolumn\b|\buuid\b|\bjsonb?\b|\bkx_[a-z0-9_]+|\b(?:backend|frontend|webhook|bucket|sql|storage)\b|\bapp_kombax_[a-z0-9_]+|\bapp_[a-z0-9_]+_v\d+|\bKOMBAX_[A-Z0-9_]+|\bpublic\.|\bauth\.|storage\/v1|rest\/v1|functions\/v1|\bHTTP\s*\d{3}\b|\b42P\w+\b|\b23\d{3}\b)/i;
const SAFE_SPANISH_PREFIX=/^(?:No se |No tienes |No puedes |Debes |Indica |Introduce |Selecciona |El código |La contraseña |Tu sesión |Has alcanzado |Esta |Este |Primero |Revisa |Comprueba |La nueva |La foto |El archivo |Formato |Club |Cuenta |Solicitud |Perfil |Mensaje |Comentario |Publicación |Acceso |Inicia sesión)/i;
const APPLICATION_FIELD_LABELS={
  ubicacion:'ubicación',disciplinas:'disciplinas',nombre_legal:'nombre legal',email:'correo electrónico',email_oficial:'correo oficial',email_corporativo:'correo corporativo',
  registro_entidad:'registro o número oficial',responsable:'persona responsable',rol_responsable:'cargo de la persona responsable',evidencia:'referencias de verificación',
  pais:'país',territorio:'territorio',web_publica_https:'web pública con HTTPS'
};

function applicationFieldsMessage(raw){
  const match=raw.match(/KOMBAX_(?:APPLICATION|CLUB)_FIELDS_REQUIRED:([^\s·]+)/i);if(!match)return '';
  const labels=match[1].split(',').map(key=>APPLICATION_FIELD_LABELS[key]||key.replaceAll('_',' '));
  return `Revisa los campos obligatorios antes de enviar: ${labels.join(', ')}.`;
}

const CLASS_FORM_ERRORS=Object.freeze({"KX_CLASS_CONTEXT":"Cambiaste de espacio. Vuelve a abrir el formulario.","KX_CLASS_REQUIRED":"Completa el grupo, la fecha y la hora.","KX_CLASS_HOURS":"La hora de fin debe ser posterior al inicio.","KX_CLASS_DAYS":"Selecciona al menos un día de la semana.","KX_CLASS_END":"La fecha de fin no puede ser anterior a la de inicio.","KX_CLASS_NO_DATES":"No hay clases en las fechas elegidas. Amplía el intervalo o cambia los días.","KX_CLASS_FREQUENCY":"Elige una frecuencia válida."});
function humanErrorSpanish(error) {
  if(Object.hasOwn(CLASS_FORM_ERRORS,error?.code))return CLASS_FORM_ERRORS[error.code];
  if(error?.code==='AUTH_EXPIRED')return 'Tu sesión ha caducado. Vuelve a iniciar sesión.';
  const raw=technicalError(error).trim();
  // Preserve explicit, safe student deletion outcomes across the RPC and modal formatter.
  const studentDeleteMessages=[
    [/El alumno tiene histórico asociado|ENROLLMENT_SHEET_HISTORY/i,'Solo se elimina si no tiene actividad histórica. Si ya entrenó, tuvo cuotas, documentos o movimientos, utiliza Dar de baja y conserva su expediente histórico.'],
    [/Sin permiso para eliminar alumnos/i,'No tienes permiso para realizar esta acción.'],
    [/Alumno no encontrado/i,'El contenido solicitado ya no está disponible.']
  ];
  for(const [pattern,message] of studentDeleteMessages){
    const translated=localizeSystemText(message,getLocale());
    if(pattern.test(raw)||raw===message||raw===translated)return message;
  }
  if(error?.code==='KX_MEDIA_UPLOAD'&&/^(Portada del evento|Cartel del evento|Retrato de participante|Multimedia Social):/.test(raw)&&raw.length<=240)return raw;
  if(/EVENT_PUBLICATION_PLAN_OR_ACTIVATION_REQUIRED/i.test(raw))return 'Para publicar este evento, activa un plan de organización o una publicación puntual. Puedes guardarlo como borrador.';
  if(/EVENT_MONTHLY_PUBLICATION_LIMIT_REACHED/i.test(raw))return 'Has alcanzado el límite mensual de publicaciones de eventos de tu plan. Selecciona Borrador y guarda los cambios. Revisa Plan y servicios o consulta a Owner antes de publicar.';
  if(/EVENT_WORKSPACE_MANAGEMENT_FORBIDDEN|EVENT_ORGANIZER_FORBIDDEN|EVENT_ORGANIZER_NOT_ALLOWED/i.test(raw))return 'No tienes permiso para gestionar eventos con la identidad activa. Selecciona una identidad organizadora autorizada.';
  if(/KOMBAX_OTHER_LINK_REQUEST_PENDING/i.test(raw))return 'Ya existe otra solicitud de vinculación pendiente con este club. Revisa esa solicitud antes de enviar otra.';
  if(/KOMBAX_MEMBER_AGE_REQUIRED/i.test(raw))return 'Confirma tu fecha de nacimiento. La vinculación autónoma como miembro requiere 16 años o más.';
  if(/KOMBAX_TUTOR_ADULT_REQUIRED/i.test(raw))return 'Confirma tu fecha de nacimiento. La vinculación como tutor requiere 18 años o más.';
  if(/KOMBAX_CLUB_NOT_AVAILABLE/i.test(raw))return 'Este club no admite solicitudes de vinculación en este momento.';
  if(/KOMBAX_CLUB_INTEREST_TEXT_INVALID/i.test(raw))return 'El mensaje de vinculación debe tener entre 2 y 1000 caracteres.';
  if(/APPLICATION_ACCESS_REQUIRED|KOMBAX_APPLICATION_DOCUMENT_FORBIDDEN/i.test(raw))return 'No tienes permiso para consultar o adjuntar documentos de esta solicitud.';
  if(/KOMBAX_VERIFICATION_PATH_INVALID/i.test(raw))return 'No se pudo vincular el documento privado con la solicitud. Vuelve a seleccionar el archivo.';
  if(/row.level.security|permission denied/i.test(raw)&&/storage|objects|bucket/i.test(raw))return 'La identidad activa no tiene permiso para subir este archivo. Revisa el perfil seleccionado.';
  if(/AUTH_REQUIRED/i.test(raw))return 'Tu sesión ha caducado. Vuelve a iniciar sesión.';
  if(error?.code==='email_not_confirmed'||/email (?:not confirmed|confirmation required)|email_not_confirmed/i.test(raw))return 'Tu correo aún no está confirmado. Abre el mensaje de confirmación de Kombax y vuelve a entrar.';
  if(error?.code==='invalid_credentials')return 'El correo o la contraseña no son correctos.';
  if(['KX_RECOVERY_CODE','KX_RECOVERY_PASSWORD','KX_RECOVERY_UNCONFIRMED'].includes(error?.code))return error.message;

  if(/MEMBER_GROUP_DISCIPLINE_MISMATCH|El grupo no pertenece a la disciplina/i.test(raw))return 'El grupo elegido no corresponde a esa disciplina. Selecciona un grupo de la disciplina correcta.';
  if(/MEMBER_GRADE_DISCIPLINE_MISMATCH|El grado no pertenece a la disciplina/i.test(raw))return 'El grado corresponde a otra disciplina. Revisa el grado de esta matrícula.';
  if(/MEMBER_GROUP_FULL|No quedan plazas disponibles|El grupo está completo/i.test(raw))return 'El grupo está completo. Escoge otro grupo o consulta al club antes de confirmar la matrícula.';
  if(/MEMBER_OR_AUTHORIZED_TUTOR_REQUIRED/i.test(raw))return 'Solo el alumno o su tutor autorizado pueden solicitar nuevas matrículas de esta ficha.';
  if(/MEMBER_CONTEXT_MISMATCH|MEMBER_ADMIN_REQUIRED/i.test(raw))return 'No tienes autorización para modificar esta ficha en este club.';
  if(/MEMBER_DISCIPLINE_INVALID|Disciplina no válida o inactiva/i.test(raw))return 'La disciplina no está activa en este club. Selecciona una disciplina disponible.';
  if(/VERIFIED_ACTIVE_SERVICE_AND_FINANCE_REQUIRED|VERIFIED_ACTIVE_SERVICE_REQUIRED/i.test(raw))return 'Necesitas verificar esta identidad y activar el servicio correspondiente para realizar esta operación.';
  if(/ADVANCED_SERVICE_REQUIRED/i.test(raw))return 'Esta herramienta requiere un servicio avanzado activo para esta identidad.';
  if(/PRIVATE_OPERATIONS_REQUIRED|PROFILE_ACCESS_REQUIRED|FINANCE_CORRECTION_ONLY/i.test(raw))return 'Tu acceso a esta identidad no permite realizar esa operación privada.';
  if(/CAMPAIGN_CONTEXT_MISMATCH/i.test(raw))return 'La campaña seleccionada no pertenece a esta identidad.';
  if(/KOMBAX_CLUB_PUBLIC_LINK_INVALID/i.test(raw))return t('errors.clubPublicLinkInvalid');
  if(/KOMBAX_CLUB_DESCRIPTION_TOO_LONG/i.test(raw))return t('errors.clubDescriptionTooLong');
  if(/KOMBAX_CLUB_ALREADY_EXISTS/i.test(raw))return t('errors.clubAlreadyExists');
  if(/KOMBAX_BASE_VERIFICATION_REQUIRED/i.test(raw))return 'Primero debe verificarse la identidad del club en KOMBAX. Puedes preparar el catálogo, pero todavía no activar la venta directa.';
  if(/KOMBAX_ACCOUNT_BIRTH_DATE_REQUIRED/i.test(raw))return 'Indica tu fecha de nacimiento para crear la cuenta KOMBAX.';
  if(/KOMBAX_ACCOUNT_BIRTH_DATE_INVALID/i.test(raw))return 'La fecha de nacimiento no es válida. Revísala e inténtalo de nuevo.';
  if(/KOMBAX_MINOR_MUST_USE_TUTOR_FLOW/i.test(raw))return 'Si eres menor de 16 años, utiliza el alta mediante padre, madre o tutor.';
  if(/KOMBAX_TUTOR_MIN_AGE_18/i.test(raw))return 'La cuenta de padre, madre o tutor debe pertenecer a una persona de 18 años o más.';
  if(/KOMBAX_MEMBER_INDEPENDENT_MIN_AGE_16/i.test(raw))return 'El Perfil Social independiente de Miembro/Practicante está disponible a partir de los 16 años. Para menores, utiliza la vinculación familiar o del club.';
  if(/KOMBAX_POSSIBLE_IMPORTED_MEMBER_REVIEW_REQUIRED|KOMBAX_EXISTING_MEMBER_EMAIL_USE_EXISTING_RECORD/i.test(raw))return 'Hemos encontrado una ficha del Club que podría corresponder a esta persona. Revisa la ficha existente y vincúlala en lugar de crear un duplicado.';
  if(/KOMBAX_DUPLICATE_PENDING_PRE_ENROLLMENT_EMAIL|KOMBAX_DUPLICATE_PENDING_PRE_ENROLLMENT/i.test(raw))return 'Ya existe una solicitud de vinculación pendiente para esta persona. Revisa la solicitud existente antes de crear otra.';
  if(/user already registered|already been registered|email.*already.*registered|email.*already.*exists/i.test(raw))return 'Ya existe una cuenta KOMBAX con este correo. Inicia sesión o recupera tu contraseña.';
  if(/database error saving new user/i.test(raw))return 'No se pudo crear la cuenta. Revisa la fecha de nacimiento y los datos obligatorios e inténtalo de nuevo.';
  if(/SELLER_APPLICATION_DATA_INCOMPLETE/i.test(raw))return 'Revisa los datos de vendedor: domicilio, teléfono, identificación fiscal y correo de atención deben estar completos.';
  if(/SELLER_DECLARATIONS_REQUIRED/i.test(raw))return 'Acepta las dos declaraciones de vendedor antes de enviar la solicitud.';
  if(/SELLER_SHIPPING_MODE_REQUIRED/i.test(raw))return 'Selecciona al menos una forma de entrega para tus productos.';
  if(/invalid\s*refresh\s*token|refresh\s*token\s*(?:not\s*found|invalid|expired)|refresh_token_not_found|jwt.*expired|token.*expired/i.test(raw))return 'Tu sesión ha caducado. Vuelve a iniciar sesión.';
  if(/failed to fetch|networkerror|network request failed|load failed|internet|timeout|tiempo de espera|aborterror/i.test(raw))return 'No se pudo conectar. Comprueba tu conexión a Internet e inténtalo de nuevo.';
  if(/rate.?limit|too many|frequent|429/i.test(raw))return 'Has realizado demasiados intentos. Espera un momento y vuelve a intentarlo.';
  if(/invalid login credentials|invalid credentials|email or password|wrong password|bad password/i.test(raw))return 'El correo o la contraseña no son correctos.';
  if(/otp|one.?time|token|code.*expired|expired.*code|invalid.*code/i.test(raw)&&!/codigo|código/i.test(raw))return 'El código no es válido o ha caducado. Solicita uno nuevo e inténtalo otra vez.';
  if(/FINANCE_PAYMENT_ALREADY_COVERED/i.test(raw))return 'Esta cuota ya está completamente pagada. Revisa o rechaza el pago pendiente duplicado; no puede validarse otro cobro.';
  if(/FINANCE_PAYMENT_EXCEEDS_REMAINING/i.test(raw))return 'El importe supera el saldo pendiente de esta cuota. Revisa el importe antes de continuar.';
  if(/FINANCE_PAYMENT_DUPLICATE/i.test(raw))return 'Ya existe un pago prácticamente idéntico registrado hace unos instantes. Revisa la lista antes de repetirlo.';
  if(/FINANCE_PAYMENT_ALREADY_REVIEWED/i.test(raw))return 'Este pago ya fue revisado y no puede volver a validarse.';
  if(/FINANCE_DOCUMENT_REASON_REQUIRED/i.test(raw))return 'Indica el motivo antes de archivar o enviar documentación financiera a la papelera.';
  if(/FINANCE_PAYMENT_AMOUNT_INVALID/i.test(raw))return 'El importe del pago debe ser mayor que cero.';
  if(/FINANCE_CHARGE_DUPLICATE/i.test(raw))return 'Ya existe un cargo prácticamente idéntico creado hace unos instantes. Revisa la lista antes de repetirlo.';
  if(/FINANCE_PAYMENT_CHARGE_CLOSED/i.test(raw))return 'Esta cuota está anulada o exenta y no admite nuevos pagos ni validaciones.';
  if(/KOMBAX_VERIFICATION_DOCUMENT_REQUIRED/i.test(raw))return 'Adjunta un documento acreditativo antes de enviar la solicitud.';
  if(/KOMBAX_SOCIAL_COMPETITOR_VERIFIED_AGE_REQUIRED/i.test(raw))return 'Verifica tu condición de competidor y la edad requerida para activar Social como Competidor.';
  if(/KOMBAX_SOCIAL_PROFESSIONAL_AGE_REQUIRED/i.test(raw))return 'Tu perfil Profesional debe estar verificado y acreditar 18 años o más para activar Social.';
  if(/KOMBAX_DIRECT_PROFILE_VERIFIED_REQUIRED/i.test(raw))return 'Verifica esta identidad antes de activar su publicación en Social.';
  const applicationFields=applicationFieldsMessage(raw);if(applicationFields)return applicationFields;
  if(/KOMBAX_DECLARATION_REQUIRED/i.test(raw))return 'Debes confirmar la declaración de identidad y representación.';
  if(/KOMBAX_APPLICATION_LOCKED_FOR_REVIEW/i.test(raw))return 'La solicitud ya está en revisión y no se puede modificar.';
  if(/KOMBAX_APPLICATION_NOT_SUBMITTABLE/i.test(raw))return 'La solicitud no está en un estado que permita volver a enviarla.';
  if(/KOMBAX_WEIGHT_OUT_OF_RANGE/i.test(raw))return 'Introduce un peso válido entre 15 y 300 kg.';
  if(/KOMBAX_PREPARATION_SUBJECT_REQUIRED/i.test(raw))return 'Selecciona el competidor o miembro al que pertenece esta preparación.';
  if(/KOMBAX_COMPETITOR_PROFILE_REQUIRED/i.test(raw))return 'Esta preparación necesita un perfil Competidor válido.';
  if(/KOMBAX_COMPETITOR_PROFILE_EDIT_REQUIRED|KOMBAX_PREPARATION_SUBJECT_EDIT_REQUIRED/i.test(raw))return 'No tienes permiso para crear o modificar la preparación de este deportista.';
  if(/KOMBAX_PREPARATION_READ_REQUIRED/i.test(raw))return 'No tienes permiso para consultar esta preparación.';
  if(/KOMBAX_PREPARATION_LOG_REQUIRED/i.test(raw))return 'No tienes permiso para añadir registros de peso en esta preparación.';
  if(/KOMBAX_PREPARATION_VERIFY_REQUIRED|KOMBAX_OFFICIAL_VERIFICATION_REQUIRED/i.test(raw))return 'No tienes permiso para verificar este pesaje.';
  if(/KOMBAX_PREPARATION_MANAGE_REQUIRED/i.test(raw))return 'No tienes permiso para gestionar esta preparación ni sus accesos.';
  if(/KOMBAX_ACCESS_PROFILE_REQUIRED/i.test(raw))return 'Selecciona una persona válida para conceder acceso.';
  if(/KOMBAX_ACCESS_ROLE_INVALID|KOMBAX_ACCESS_PERMISSIONS_INVALID|KOMBAX_ACCESS_PERMISSION_NOT_ALLOWED/i.test(raw))return 'Revisa el rol y los permisos del equipo de preparación.';
  if(/KOMBAX_MEASUREMENT_DATE_INVALID/i.test(raw))return 'La fecha del pesaje no puede estar en el futuro.';
  if(/KOMBAX_MEASUREMENT_CONTEXT_INVALID/i.test(raw))return 'Selecciona un contexto válido para el registro.';
  if(/KOMBAX_EVIDENCE_PATH_INVALID/i.test(raw))return 'No se pudo vincular correctamente la foto privada del pesaje.';
  if(/not authorized|unauthorized|forbidden|permission denied|platform_admin_required/i.test(raw))return 'No tienes permiso para realizar esta acción.';
  if(/not found|does not exist|no rows|404/i.test(raw)&&!SAFE_SPANISH_PREFIX.test(raw))return 'El contenido solicitado ya no está disponible.';
  if(TECHNICAL_ERROR_PATTERN.test(raw))return 'No se ha podido completar la operación. Inténtalo de nuevo.';
  if(raw&&raw.length<=240&&SAFE_SPANISH_PREFIX.test(raw))return raw.replace(/^Error:\s*/,'');
  return 'No se ha podido completar la operación. Inténtalo de nuevo.';
}

export function humanError(error) {
  if(technicalError(error).trim()===t('club.attendance.checkinDayHint'))return t('club.attendance.checkinDayHint');
  if(technicalError(error).trim()===t('club.attendance.checkinInvalidCode'))return t('club.attendance.checkinInvalidCode');
  if(/El check-in solo está disponible el día de la sesión/i.test(technicalError(error)))return t('club.attendance.checkinDayHint');
  if(/El código de acceso no es correcto/i.test(technicalError(error)))return t('club.attendance.checkinInvalidCode');
  if(/SOCIAL_FREE_MONTHLY_LIMIT_3/.test(technicalError(error)))return t('marketing.space.quotaNote');
  return localizeSystemText(humanErrorSpanish(error), getLocale());
}

export function todayTime(offsetMinutes=0) {
  const d = new Date(Date.now()+offsetMinutes*60000);
  return d.toTimeString().slice(0,5);
}
