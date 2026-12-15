// Interim English fallback for all non-Spanish locales, following the R270 pilot precedent. Native translations are pending.
export const R280_SPORT_COPY=Object.freeze({
  "Solicitar acceso familiar": "Request family access",
  "Solicitar acceso de alumno": "Request student access",
  "Una cuenta personal y una solicitud al club. Los datos de la ficha y normas del club se completan tras la aprobación.": "One personal account and one club request. The student record and club rules are completed after approval.",
  "Confirma tu correo y vuelve a Acceder a mi cuenta. La solicitud se enviará al club correcto.": "Confirm your email and return to Sign in to my account. The request will be sent to the correct club.",
  "Vinculación pendiente:": "Link pending:",
  "Directorio de la federación": "Federation directory",
  "No se pudo confirmar la solicitud. Revisa la vinculación desde Mis espacios.": "The request could not be confirmed. Review the link in My spaces.",
  "Solicitud de vinculación registrada. El club debe aprobar el acceso.": "Link request registered. The club must approve access.",
  "Mi ficha de alumno": "My student record",
  "Gestión · Coordinación": "Management · Coordination",
  "Gestión · Dirección": "Management · Administration",
  "Fichas deportivas, licencias e historial de combates declarado.": "Sports records, licences and self-reported fight history.",
  "Ficha no disponible.": "Record unavailable.",
  "Acceso requerido": "Access required",
  "Inicia sesión para consultar el directorio.": "Sign in to consult the directory.",
  "Ficha deportiva y licencias por emisor. Sin datos de contacto ni documentación privada.": "Sports record and licences by issuer. No contact details or private documents.",
  "Mi federación": "My federation",
  "Directorio no disponible": "Directory unavailable",
  "El historial es declarado. Una licencia de entrenador no acredita competición.": "The record is self-reported. A coaching licence does not prove competition.",
  "Nombre deportivo": "Sporting name",
  "Permitir vínculo opcional con Social": "Allow optional link to Social",
  "Guardar ficha": "Save record",
  "Emisor propio. Importación controlada por referencia y ficha explícita; no se fusiona por nombre.": "Your own issuer. Controlled import by reference and explicit record; names are never merged.",
  "Indica UUID de ficha confirmado; si falta o es dudoso pasa a revisión, nunca se vincula automáticamente.": "Enter the confirmed record UUID; if missing or uncertain, it goes to review and is never linked automatically.",
  "ID de ficha (si está confirmado)": "Record ID (if confirmed)",
  "Registrar pendiente": "Register as pending",
  "ID de ficha no válido.": "Invalid record ID.",
  "Pendiente de revisión manual.": "Awaiting manual review.",
  "Expediente pendiente de verificación.": "Record awaiting verification.",
  "Confirmar verificación": "Confirm verification",
  "Confirmar revocación": "Confirm revocation",
  "Confirmo que soy el emisor y esta decisión está autorizada": "I confirm I am the issuer and this decision is authorised",
  "Confirmación requerida.": "Confirmation required.",
  "Empates: {VAR} · Historial declarado por el competidor, no acreditado por una licencia.": "Draws: {VAR} · Competitor-reported history, not certified by a licence.",
  "Directorio deportivo": "Sports directory",
  "Combates totales": "Total fights",
  "Ganados": "Wins",
  "Perdidos": "Losses",
  "Empates": "Draws",
  "Historial declarado por el competidor, no acreditado por una licencia.": "Competitor-reported history, not certified by a licence.",
  "Combates: {VAR} · Ganados: {VAR} · Perdidos: {VAR}": "Fights: {VAR} · Wins: {VAR} · Losses: {VAR}",
  "Verificada por emisor": "Verified by issuer",
  "Caducada": "Expired",
  "Revocada": "Revoked",
  "Declarada": "Declared",
  "Entrenador/a": "Coach",
  "Competición": "Competition",
  "Otra modalidad": "Other type",
  "Sin licencias registradas": "No licences registered"
});
const escapeRegex=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const patterns=Object.entries(R280_SPORT_COPY).filter(([source])=>source.includes('{VAR}')).map(([source,target])=>({regex:new RegExp('^'+source.split('{VAR}').map(escapeRegex).join('(.+?)')+'$'),target}));
export function localizeR280SportText(source,locale='es'){
 if(String(locale||'es').toLowerCase()==='es')return '';
 if(R280_SPORT_COPY[source])return R280_SPORT_COPY[source];
 for(const {regex,target} of patterns){const m=source.match(regex);if(m){let i=0;return target.replace(/\{VAR\}/g,()=>m[++i]);}}
 return '';
}
