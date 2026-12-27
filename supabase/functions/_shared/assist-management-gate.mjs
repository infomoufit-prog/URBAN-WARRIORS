// Security boundary for recognition, not a permission grant.
// Free guidance should only interpret general help topics, never user records/actions.
const normalized=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}\s@€$]/gu,' ').replace(/\s+/gu,' ').trim();
const pii=/(?:\b[A-Fa-f0-9]{8}(?:-[A-Fa-f0-9]{4}){3}-[A-Fa-f0-9]{12}\b|\b[^\s@]+@[^\s@]+\.[^\s@]+|\b\d{7,}\b|\b(?:\d{1,2}[\/.\-]){2}\d{2,4}\b)/;
const info=/^(?:y )?(?:como (?:se|puedo|puede|funciona|creo|hago|registro|configuro|doy|anado|solicito|emitir|crear|pagar|publicar)|que (?:es|son|significa|pasa si|hace|puedo)|para que|donde|cuando|quien|por que|cual es la diferencia|cuanto cuesta|how (?:do i|can i|does|to)|what (?:is|are|does)|where|when|who can|why|comment|qu est ce|ou|pourquoi|wie|was ist|wo|quando|como funciona|o que e|come|cos e|saan|paano)\b/u;
const operational=/\b(?:mis |mi |nuestros? |nuestras? |my |our )(?:alumn\w*|soci\w*|cuota\w*|cargo\w*|cobro\w*|pago\w*|saldo\w*|deuda\w*|cuent\w*|club\w*|federado\w*|licencia\w*|pedid\w*|producto\w*|vent\w*|clase\w*|asistenc\w*|event\w*|student\w*|member\w*|payment\w*|balance\w*|account\w*|order\w*)\b/u;
const liveData=/\b(?:cuantos|cuantas|cuanto tengo|cuanto debemos|que alumnos|que pagos|quienes|listame|dame la lista|muestrame|consultame|revisa|analiza|interpreta|extrae|reconoce|lee|importa|migra|check my|show me|analyse|analyze|extract|import|read my|list my)\b/u;
const command=/\b(?:crea|creame|prepara|preparame|registra|registrame|programa|genera|generame|inscribe|anade|anademe|da de alta|dar de alta|redacta|redactame|disena|sube|edita|modifica|cambia|corrige|borra|elimina|anula|cancela|revoca|envia|publica|paga|cobra|valida|aprueba|confirma|transfiere|create|prepare|register|schedule|generate|add|upload|edit|delete|send|publish|approve|pay|charge|draft|cree|creez|preparez|supprime|envoyez|erstelle|losche|erstellen|crie|prepare|registe|criar|envie|crea|invia|elimina)\b/u;
const explicitIntent=/\b(?:quiero|necesito|quisiera|me gustaria|puedes|podrias|haz|hazme|ayudame a|i want|i need|can you|could you|please|je veux|j ai besoin|peux tu|pourrais tu|ich mochte|ich brauche|kannst du|quero|preciso|podes|vorrei|voglio|potresti|gusto kong|pakigawa)\b/u;
const infinitive=/\b(?:crear|preparar|registrar|programar|generar|inscribir|anadir|redactar|disenar|subir|editar|modificar|cambiar|borrar|eliminar|anular|cancelar|enviar|publicar|pagar|cobrar|validar|aprobar|confirmar|transferir|revisar|analizar|interpretar|extraer|reconocer|leer|importar|migrar|creer|preparer|modifier|analyser|supprimer|envoyer|publier|erstellen|bearbeiten|loschen|analysieren|senden|criar|preparar|analisar|registar|cadastrar|enviar|publicar|creare|preparare|registrare|generare|inviare|pubblicare)\b/u;
const explicitSubject=/\b(?:alumn\w*|soci\w*|pago\w*|cargo\w*|cobro\w*|cuota\w*|recibo\w*|factura\w*|informe\w*|aviso\w*|anuncio\w*|cartel\w*|clase\w*|sesion\w*|horario\w*|licencia\w*|event\w*|producto\w*|perfil\w*|campana\w*|document\w*|archivo\w*|foto\w*|student\w*|member\w*|payment\w*|invoice\w*|receipt\w*|report\w*|schedule\w*|product\w*|profile\w*|event\w*|document\w*)\b/u;
export function containsPrivateHelpData(text){return pii.test(String(text??''));}
export function requiresManagement(text,body={}){
 const q=normalized(text);
 if(body?.management_requested===true||body?.management_consent===true||body?.attachment||body?.attachments?.length||body?.files?.length||body?.file_ids?.length||containsPrivateHelpData(text))return true;
 if(!q)return false;
 if(/\b(?:\d+(?: euro\w*| euros| eur| €| usd| dollars)|[€$]\s*\d+)\b/u.test(q))return true;
 // Pure navigation/definition questions remain free, unless they request account
 // data/recognition, are mixed tasks, or include operational specifics.
 if(/\b(?:y luego|despues|tambien|and then|as well)\b/u.test(q)&&command.test(q))return true;
 if(liveData.test(q))return true;
 if(operational.test(q)&&!info.test(q))return true;
 if(info.test(q))return false;
 // Natural requests often use the infinitive rather than the imperative.
 if(explicitIntent.test(q)&&(infinitive.test(q)||explicitSubject.test(q))&&!/\b(?:saber|entender|conocer|learn|understand|savoir|comprendre|wissen|verstehen|saber|capire)\b/u.test(q))return true;
 if(/(?:ช่วย(?:สร้าง|เพิ่ม|ส่ง|แก้ไข|วิเคราะห์|อ่าน|บันทึก)|(?:สร้าง|เพิ่ม|ลบ|ส่ง|วิเคราะห์)(?:นักเรียน|ข้อมูล|การชำระ|กิจกรรม)|gusto kong gumawa|pakigawa)/u.test(String(text).toLowerCase()))return true;
 if(/^(?:crear una cuenta|create an account|crear cuenta|dar de alta una cuenta)$/u.test(q))return false;
 return command.test(q)||explicitSubject.test(q)&&/\b(?:quiero que|necesito que|puedes|podrias|can you|please|quiero un|necesito un)\b/u.test(q);
}
export function managementConsentState(body={}){
 const wants=body?.management_requested===true;
 const approved=wants&&body?.management_consent===true;
 return {wants,approved};
}
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function identityTenant(identity={}){
 const id=String(identity?.entity_id||''),type=String(identity?.entity_type||'');
 return uuid.test(id)&&['club','marca','federacion','competidor','profesional'].includes(type)?(type==='club'?'club:':'profile:')+id:null;
}
// Only five confirmed native draft operations. Never supply IDs, charges, names of
// students, a route, or a method. Missing/fabricated fields are rejected, not filled.
const notice={title:'title',body:'body',audience:'audience'};
const cls={group:'group',date:'date',start:'time',end:'time?'};
const specs={
 'club.notice.draft':{roles:['direccion','secretaria','comunicacion'],fields:notice},
 'club.announcement.draft':{roles:['direccion','secretaria','comunicacion'],fields:notice},
 'club.poster.draft':{roles:['direccion','secretaria','comunicacion'],fields:notice},
 'club.class.create':{roles:['direccion','secretaria'],fields:cls},
 'club.schedule.weekly':{roles:['direccion','secretaria'],fields:{...cls,weekdays:'weekdays',until:'date?'}}
};
export function proposalSpecs(identity,role){
 if(identity?.entity_type!=='club'||!identityTenant(identity))return {};
 return Object.fromEntries(Object.entries(specs).filter(([,s])=>s.roles.includes(role)).map(([id,s])=>[id,s.fields]));
}
const realDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const time=v=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
function fieldValid(type,v,identity){
 if(type==='weekdays')return Array.isArray(v)&&v.length>=1&&v.length<=7&&new Set(v).size===v.length&&v.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=7);
 if(typeof v!=='string'||!v.trim()||v!==v.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)||uuid.test(v)||pii.test(v)&&!/^date\??$/.test(type))return false;
 if(type==='date'||type==='date?')return realDate(v);
 if(type==='time'||type==='time?')return time(v);
 if(type==='audience')return ['todos','familias','monitores'].includes(v);
 if(type==='title')return v.length<=160&&!/[\n\r]/.test(v);
 if(type==='body')return v.length<=4000;
 if(type==='group')return v.length<=100&&!/[\n\r]/.test(v)&&(Array.isArray(identity?.groups)?identity.groups:[]).filter(g=>g?.nombre===v).length===1;
 return false;
}
// Handoffs only preselect an existing visible workflow to be reviewed by the
// native UI. They contain no route, provider fields, IDs or payment details.
const handoffs={
 club:{
   direccion:['club.charge.oneoff','club.charge.member','club.charge.recurring','club.payment.review','club.student.create','club.receipt.review','club.report.generate','club.attendance.review','club.affiliations','club.licenses','club.coordination','club.transfer','club.registration','club.import','event.organizer','event.communications','event.reports','event.tickets','event.sportControl','event.matchmaking'],
   secretaria:['club.charge.oneoff','club.charge.member','club.charge.recurring','club.payment.review','club.student.create','club.receipt.review','club.report.generate','club.attendance.review','club.affiliations','club.licenses','club.coordination','club.transfer','club.registration','club.import','event.organizer','event.communications','event.reports','event.tickets','event.sportControl','event.matchmaking'],
   economia:['club.charge.oneoff','club.charge.member','club.charge.recurring','club.payment.review','club.receipt.review','club.report.generate'],
   coordinacion:['club.charge.recurring','club.payment.review','club.student.create','club.receipt.review','club.report.generate','club.class.coordinator','club.notice.coordinator','club.attendance.review','club.affiliations','club.licenses','club.coordination','club.transfer','club.registration','club.import','event.organizer','event.communications','event.reports','event.tickets','event.sportControl','event.matchmaking'],
   monitor:['club.class.coach','club.attendance.review']
 },
 marca:['brand.campaign.draft','brand.catalog.product','brand.catalog.import','brand.catalog.media','brand.catalog.stock','brand.orders.manage','brand.showcase.inquiries','brand.showcase.report','brand.seller.activation','brand.finance.open','brand.report.open','brand.collaboration.prepare','brand.sponsorship.prepare','brand.events.open','event.organizer','event.communications','event.reports','event.tickets'],
 federacion:['federation.affiliations','federation.licenses','federation.renewals','federation.coordination','federation.transfer','federation.competitions','federation.competition.draft','federation.reports','federation.import','event.organizer','event.communications','event.reports','event.tickets','event.sportControl','event.matchmaking'],
 competidor:['competitor.licenses','competitor.registration','personal.profile','personal.sportId','personal.sportDirectory','personal.history','personal.licenses','event.organizer'],
 profesional:['competitor.licenses','personal.profile','personal.sportId','personal.licenses','personal.authorizedLicenses','event.organizer']
};
export function managementHandoffs(identity,role){
 const type=identity?.entity_type;
 if(!identityTenant(identity)||!Object.hasOwn(handoffs,type))return [];
 if(type==='club')return Object.hasOwn(handoffs.club,role)?handoffs.club[role]:[];
 // Server-resolved profile type only, not client-supplied. Actual capability
 // check remains in the dispatcher/native route, even for forms.
 return type===role?handoffs[type]:[];
}
export function validateManagementProposal(candidate,identity,role){
 if(!candidate||typeof candidate!=='object'||Array.isArray(candidate)||Object.keys(candidate).sort().join(',')!=='fields,workflow_id')return null;
 const allowed=proposalSpecs(identity,role);
 if(typeof candidate.workflow_id!=='string')return null;
 if(!Object.hasOwn(allowed,candidate.workflow_id)){
  if(managementHandoffs(identity,role).includes(candidate.workflow_id)&&candidate.fields&&typeof candidate.fields==='object'&&!Array.isArray(candidate.fields)&&Object.keys(candidate.fields).length===0)return {type:'workflow_handoff',workflow_id:candidate.workflow_id,fields:{},requires_confirmation:true,needs_review:true};
  return null;
 }
 const fields=allowed[candidate.workflow_id];
 if(!fields||!candidate.fields||typeof candidate.fields!=='object'||Array.isArray(candidate.fields))return null;
 if(Object.keys(candidate.fields).some(k=>!Object.hasOwn(fields,k)))return null;
 const cleaned={};
 for(const [k,type] of Object.entries(fields)){
  const value=candidate.fields[k];
  if(value===undefined&&type.endsWith('?'))continue;
  if(!fieldValid(type,value,identity))return null;
  cleaned[k]=value;
 }
 if(cleaned.end&&cleaned.end<=cleaned.start||cleaned.until&&cleaned.until<cleaned.date)return null;
 return {type:'club_workflow_proposal',workflow_id:candidate.workflow_id,fields:cleaned,requires_confirmation:true};
}
export function managementRecognitionInstructions(identity,role){
 return 'GESTIÓN AUTORIZADA: interpreta la intención real y responde con hechos disponibles, fuente/fecha de corte cuando conste, estado y errores. Si la evidencia no permite aclarar algo, haz solo una pregunta imprescindible. Para archivos o imágenes usa exclusivamente el canal Migrations y no inventes datos. No afirmes que has preparado, publicado, cobrado, enviado ni guardado algo si el backend no lo confirma. Esta llamada solo analiza; nunca ejecuta funciones. Devuelve exclusivamente JSON con las únicas propiedades assistant_message (texto para mostrar) y proposal (null o {workflow_id,fields}). No proporciones rutas, RPC, IDs, tarjetas, datos personales ni secretos. La propuesta debe ser completamente inequívoca, incluir solo hechos expresos de la solicitud, y nunca inferir fechas, grupos, audiencia, importes ni destinatarios. Si falta un campo obligatorio usa null y explica qué falta. Propuesta es borrador pendiente de revisión/confirmación humana, no una operación guardada. Acciones permitidas para esta identidad/rol: '+JSON.stringify(proposalSpecs(identity,role))+'. Para un formulario, selector de entidad, gestión financiera, licencia, perfil, producto, evento o informe que necesite revisión, puedes proponer workflow_id solamente con fields={} entre estos handoffs: '+JSON.stringify(managementHandoffs(identity,role))+'. No digas que el formulario se ha abierto ni que se guardó; los datos se revisan de manera nativa. Si el usuario pide documentos, remite al flujo consentido de Migrations.';
}
