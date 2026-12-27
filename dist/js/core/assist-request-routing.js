// Local routing only. No user text or classification is sent to any provider here.
// A direct form request is not a request for paid reasoning; complex operations
// require explicit management consent, and ambiguous requests need clarification.
const clean=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}\s.@-]/gu,' ').replace(/\s+/g,' ').trim();
const information=/^(?:y )?(?:que (?:es|son|significa|utilidad|hace|precio|limite)|para que|como (?:funciona|se|puedo|hago|crear|registrar|subir|descargar|editar|activar|recuperar|consultar|ver|generar|importar)|donde|en que (?:pantalla|apartado)|quien puede|cuanto cuesta|cuando|what (?:is|are|does)|how (?:does|do i|to)|where|who can|qu est ce|comment|ou |was ist|wie (?:funktioniert|kann)|wo |come (?:funziona|posso)|dove|o que|como (?:funciona|posso)|onde|ano ang|paano|saan|คืออะไร|ทำอย่างไร|ที่ไหน)\b/u;
const infoNoun=/^(?:recuperar contrasena|crear una cuenta|seleccionar identidad|editar foto y banner|descubrir eventos|explorar (?:social|showcase|kombax)|canales de mensajeria|grupos y avisos|mis clases|mis cuotas|comunicaciones del club|activar servicios|acreditaciones|disponibilidad|recover password|create an account)$/;
const file=/\b(?:jpg|jpeg|png|webp|pdf|xlsx|xls|csv|excel|archivo[s]?|fichero[s]?|documentos?|adjunto[s]?|fotografia[s]?|foto[s]?|imagen(?:es)?|escaneo|file[s]?|attachment[s]?|spreadsheet|image[s]?|scan|fichier[s]?|datei(?:en)?|arquivo[s]?|foglio|file[s]?)\b|ไฟล์|รูปภาพ/u;
const fileWork=/\b(?:analiz\w*|lee\w*|leer|extra\w*|interpret\w*|revis\w*|import\w*|migra\w*|identific\w*|transcri\w*|convierte|clasifica|organiza|list(?:a|ado)\w*|analy[sz]\w*|read|extract|review|analyse|lire|lesen|leggi|ler|basahin)\b|วิเคราะห์|อ่าน/u;
const managed=/\b(?:analiz\w*|interpret\w*|resum\w*|calcula\w*|compara\w*|detect\w*|comprueba\w*|consult\w*|revisa\w*|evalua\w*|organiza\w*|prepara\w*|planifica\w*|redacta\w*|automatiza\w*|genera\w*|decide\w*|recomienda\w*|que debo|cuanto (?:debo|hemos|tengo|he cobrado)|cuantos? (?:alumnos|socios|pagos)|(?:mis|nuestros?|del club|de mi club|de la federacion) (?:datos|cuentas|alumnos|cobros|pagos|finanzas|deudas|documentos|informes)|balances?|estadisticas|informe de|listado de|analy[sz]\w*|interpret\w*|summari[sz]\w*|calculate|review|draft|compare|prepare|report on|my (?:payments|accounts|students|data)|analyse|résum\w*|berechne|prufe|analizza|prepara|analise|resuma|suriin)\b|วิเคราะห์|สรุป/u;
const mutation=/\b(?:crea\w*|registra\w*|dar de alta|inscrib\w*|añad\w*|anad\w*|sube|editar?|modifica\w*|borr\w*|elimina\w*|envia\w*|publica\w*|cobrar?|pagar?|transfiere|transferir|create|add|delete|send|publish|pay|charge|edit)\b/u;
const sensitive=/\b(?:password|contrasena|clave privada|api key|token de acceso|pin|cvv|codigo de verificacion)\s*(?:es|:|=)\s*\S+|\b(?:[A-Z]{2}\d{2}[\s-]?(?:\d[\s-]?){12,30})\b|\b(?:\d[ -]?){15,19}\b/i;
// Explicit archive lookup only; analysis, mutations, attachments and ambiguous text never use this path.
const nativeDocumentSearch=/^(?:busca|buscar|localiza|localizar|encuentra|find|search for) (?:una? |la |las |los |mis |my |the )?(?:facturas?|documentos?|justificantes?|gastos?|archivos?|invoices?|documents?|receipts?)(?: (?:de |del |en )?20[0-9]{2})?$/;
const simpleNative=/^(?:(?:crea|crear|anade|registra) (?:un|una)|nuevo|nueva) (?:alumno|socio|clase|sesion|evento|aviso(?: para alumnos)?|campana de marketing|producto)$/;
export function classifyAssistRequest(text,{fileSelected=false}={}){
 const raw=String(text||'').trim().slice(0,4000),q=clean(raw);if(!q)return 'clarify';
 if(sensitive.test(raw.normalize('NFD').replace(/\p{M}/gu,'')))return 'sensitive';
 if(isPlatformBillingQuestion(raw)&&!fileSelected)return 'information';
 // A neutral usage question may mention records, but a request to interpret
 // or summarize actual files is never sanitized and sent to a generic guide.
 if(fileSelected&&(fileWork.test(q)||file.test(q))&&!information.test(q))return 'file';
 if(file.test(q)&&fileWork.test(q)&&!information.test(q))return 'file';
 if(infoNoun.test(q))return 'information';
 // A question framed as 'how can I analyze my data' still requests actual work.
 if(information.test(q)){if(/\b(?:analiz\w*|interpret\w*|resum\w*|calcula\w*|compara\w*|revisa\w*|review|analyse|analyze|summarize|calculate)\b/.test(q)&&/\b(?:mis|mi|nuestro|nuestros|estos|estas|adjunto|my|our|these|this|mes|mon|meine)\b/.test(q))return file.test(q)||fileSelected?'file':'management';return 'information';}
 if(!fileSelected&&nativeDocumentSearch.test(q))return 'native';
 if(simpleNative.test(q)||/^(?:emite|emitir|genera|generar|crea|crear) (?:un |una )?(?:recibo|factura)$/.test(q))return 'native';
 if(managed.test(q)||mutation.test(q))return 'management';
 if(file.test(q))return 'file';
 return 'clarify';
}
export function managementEntitlement({status,dashboard,credits,tenantRef,userId,ticketId=null}={}){
 if(status?.management!=='20231'||status?.ok!==true||status.tenant_ref!==tenantRef||status.user_id!==userId||(status.ticket_id||null)!==(ticketId||null))return 'scope';
 if(status.ai_configured!==true)return 'configuration';
 if(credits?.tenant_ref!==tenantRef)return 'permission';
 if(credits?.trial!==false||!Number.isFinite(Number(credits?.available))||Number(credits.available)<=0)return 'credits';
 if(!ticketId&&(!Number.isFinite(Number(dashboard?.assistance?.remaining))||Number(dashboard.assistance.remaining)<=0))return 'allowance';
 if(status.management_allowed!==true||(!ticketId&&status.management_can_create!==true)||(ticketId&&status.management_can_continue!==true))return 'permission';
 return 'ready';
}
export function isReportPreviewRequest(value){const q=clean(value);return /^(?:genera|generar|crea|crear|prepara|muestra|muestrame|descarga|abrir|abre|ver|show|generate|download|prepare|ouvrir|voir|generer|mostra|gerar|anzeigen)\b.*\b(?:informe(?:s)?|report(?:s)?|relatorio|rapport|bericht)\b/u.test(q)&&!file.test(q.replace(/\bpdf\b/g,''));}

// The club archive is not the subscription billing ledger. Never claim a platform invoice based on club data.
export function isPlatformBillingQuestion(text){const q=clean(text);return /\b(?:facturas?|facturacion|invoices?|billing|factures?|fatture?|faturas?|rechnung(?:en)?)\b/.test(q)&&/\b(?:plan(?:es)?|suscripcion(?:es)?|subscription(?:s)?|abonnement(?:s)?|assist|migrations|creditos?|credits?|tarifa de kombax)\b/.test(q);}
