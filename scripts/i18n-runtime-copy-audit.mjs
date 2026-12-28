import {eventStaffCopy} from '../web/js/i18n/event-staff-copy.js';
import { isSportFixtureName } from './i18n-sport-fixture-names.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localizeSystemText } from '../web/js/i18n/legacy-runtime.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2);
const strict=args.includes('--strict');
const auditAll=args.includes('--all');
const targetNames=new Set(args.filter(x=>!x.startsWith('--')));
const defaultTargets=['web/js/modules/showcase.js','web/js/modules/kombax-events.js','web/js/modules/kombax-social.js','web/js/modules/platform-admin.js','web/js/modules/finance.js','web/js/modules/finance-premium.js','web/js/app.js'];
function walkJs(dir){const out=[];for(const e of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){const rel=path.posix.join(dir,e.name);if(e.isDirectory())out.push(...walkJs(rel));else if(e.isFile()&&e.name.endsWith('.js'))out.push(rel);}return out;}
const allTargets=auditAll?walkJs('web/js').filter(f=>!f.startsWith('web/js/i18n/')&&!f.includes('/vendor/')):[];
const targets=targetNames.size?[...targetNames]:(auditAll?allTargets:defaultTargets);
const fixtureOnlyFiles=new Set(['web/js/core/demo-directory.js','web/js/core/demo-showcase.js']);
const spanish=/[áéíóúüñ¿¡ÁÉÍÓÚÜÑ]|\b(?:Guardar|Cancelar|Cerrar|Buscar|Publicar|Compartir|Comentarios?|Mensajes?|Perfiles?|Eventos?|Entradas?|Comprar|Vendedor|Productos?|Pedidos?|Pendiente|Enviar|Eliminar|Editar|Cargando|Selecciona|Añadir|Agregar|Solicitar|Aceptar|Rechazar|Gestionar|Historial|Ayuda|Soporte|Descargar|Abrir|Volver|Continuar|Privacidad|Álbum|Información|Configuración|Estado|Públic[oa]|Interesad[oa]|Disponible|Activar|Desactivar|Crear|Nuevo|Nueva|Denunciar|Bloquear|Imprimir|Organizador|Ubicación|Compra|Menores?|Tutor|Revisión|Verificación|Cuenta|Clubes?|Federación|Marca|Competidor|Profesional|Cuotas|Ingresos|Gastos|Deuda|Recibo|Alumno|Miembro|Entrenamiento|Competición|Conexión|Solicitud|Nombre|Descripción|Categoría|País|Fecha|Documento|Pago|Combate|Peleador|Cartel|Venta|Acceso)\b/i;
const likelyTechnical=/^(?:club|evento|estado|perfil|pago|venta|marca|profesional|competidor|alumno|organizador|en|de|nombre|mensaje|fecha|descripcion|description|status|state)$/i;
const userFixture=/\b(?:Malik Benítez|Emma León|Leo Martín|Hugo Ríos|Adrián Serrano|Urban Warriors|Salvatierra|Moreno|León vs Rivas)\b/;
const demoFixtureExact=new Set(['Álex Vidal','Samira León',
  'Cartel oficial · Noche de Impacto','Entradas, recinto y horarios','Álbum oficial · momentos del evento','Cartel oficial · Seminario Pro de Muay Thai','Seminario · trabajo técnico de clinch','Seminario · técnica de rodilla y control','Hero oficial · Menores, juveniles y adultos','Combate estelar · Jiu-Jitsu de alto nivel','Talento joven · categorías menores y juveniles','Álbum oficial · comunidad sobre el tatami','Acción · agarres de pie','Acción · trabajo de guardia','Acción · control y transición','Acción · combate en tatami central','Acción · disputa de agarres','Acción · ataque desde guardia','Acción · intensidad competitiva','Acción · control de distancia'
]);
const codeFragment=/(?:\$\{\[|\.includes\(context\.|=>|===|!==|\?\.|&&|\|\||\.dataset\b|filters\.|entity_type|entity_id|stateTarget|\breturn\b|\bthrow Error\b|\bexport\b|\bfunction\b|\bconst\b|\blet\b|\bif\s*\(|\btry\s*\{|\bcatch\s*\(|\$\{badge|openShowcaseCommercialPlans|pageHeader\(|setMainHtml\(|humanError\()/;
const technicalKey=/^[a-z][a-z0-9_-]*(?:\.[a-z0-9_-]+){1,}$/i;
function shouldSkipAudit(value){return /^\[data-[a-z0-9_-]+\]$/i.test(value)||/^,(?:alumno|role)\s*[:=]$/.test(value)||/registerGlobalAccount\(\{email,password,nombre=/.test(value)||/fields:\[\{name:$/.test(value)||/^\{VAR\}\)\}\s/.test(value)||likelyTechnical.test(value)||userFixture.test(value)||demoFixtureExact.has(value)||codeFragment.test(value)||technicalKey.test(value)||/^[^\s]+@kombax\.es$/i.test(value)||/\.(?:nombre|fecha)\b/.test(value)||/^String\(/.test(value)||/^\.[a-z0-9_-]+[,[]/i.test(value)||/\[aria-label=/.test(value);}
function probeValue(value){return String(value).replace(/^(?:\{VAR\}\)\}\s*)+/,'').replace(/\{VAR\}/g,'2');}
function extract(file){
 const txt=fs.readFileSync(path.join(root,file),'utf8');const out=[];
 const quote=/(['"])((?:\\.|(?!\1)[\s\S])*?)\1/g;let m;
 while((m=quote.exec(txt))){const s=m[2].replace(/\\n/g,' ').replace(/\\'/g,"'").replace(/\\"/g,'"').trim();if(s.length>=2&&s.length<=320&&!s.includes('<')&&!s.includes('>')&&!s.includes('${')&&spanish.test(s))out.push(s);}
 const htmlText=/>\s*([^<>`]{2,260}?)\s*</g;while((m=htmlText.exec(txt))){const s=m[1].replace(/\$\{[^}]+\}/g,'{VAR}').replace(/\s+/g,' ').trim();if(s&&spanish.test(s))out.push(s);}
 return [...new Set(out)];
}
// Exact extractor false positives: verify the source context and all corresponding visible copy.
const verifiedFragments=[
 ["web/js/ui/usage-help.js", ",/\\b(?:edita|editar|modifica)\\b/.test(normalized)?", "/\\b(?:edita|editar|modifica)\\b/.test(normalized)?'edit':'list'", []],
 // Verified machine query keys, ID attribute and exact parser fragments; no visible copy.
 ["web/js/core/assist-credential-workflows.js", "].includes(member.estado))E(", "!['activo','prealta'].includes(member.estado))E('permission')", []],
 ["web/js/core/assist-notice-draft.js", "id,club_id,tipo,titulo,cuerpo,audiencia,estado,imagen_url,creada_por,publicada_en,notificada_en", "id,club_id,tipo,titulo,cuerpo,audiencia,estado,imagen_url,creada_por,publicada_en,notificada_en", []],
 ["web/js/core/assist-training-event-workflows.js", "id,club_id,nombre,activo,monitor_principal_id", "id,club_id,nombre,activo,monitor_principal_id", []],
 ["web/js/core/assist-training-event-workflows.js", "id,club_id,grupo_id,fecha,hora_inicio,hora_fin,monitor_nombre,estado,ciclo_estado", "id,club_id,grupo_id,fecha,hora_inicio,hora_fin,monitor_nombre,estado,ciclo_estado", []],
 ["web/js/core/assist-training-event-workflows.js", "id,club_id,nombre,apellidos,estado", "id,club_id,nombre,apellidos,estado", []],
 ["web/js/core/assist-training-event-workflows.js", "id,club_id,sesion_id,socio_id,estado,ciclo_estado,observacion,registrado_en", "id,club_id,sesion_id,socio_id,estado,ciclo_estado,observacion,registrado_en", []],
 ["web/js/core/assist-training-event-workflows.js", "id,club_id,nombre,fecha,hora_inicio,hora_fin,lugar,descripcion,organizador,disciplina_id,fecha_limite_inscripcion,estado,edad_min,edad_max,peso_min,peso_max,categoria_texto,grado_minimo_texto,documentacion_requerida,autorizacion_requerida,cuota_inscripcion,observaciones_requisitos,ciclo_estado,actualizado_en", "id,club_id,nombre,fecha,hora_inicio,hora_fin,lugar,descripcion,organizador,disciplina_id,fecha_limite_inscripcion,estado,edad_min,edad_max,peso_min,peso_max,categoria_texto,grado_minimo_texto,documentacion_requerida,autorizacion_requerida,cuota_inscripcion,observaciones_requisitos,ciclo_estado,actualizado_en", []],
 ["web/js/core/assist-training-event-workflows.js", "nombre.asc,id.asc", "nombre.asc,id.asc", []],
 ["web/js/core/assist-training-event-workflows.js", "fecha.desc,hora_inicio.asc,id.asc", "fecha.desc,hora_inicio.asc,id.asc", []],
 ["web/js/core/assist-training-event-workflows.js", "apellidos.asc,nombre.asc,id.asc", "apellidos.asc,nombre.asc,id.asc", []],
 ["web/js/core/assist-training-event-workflows.js", "fecha.desc,id.asc", "fecha.desc,id.asc", []],
 ["web/js/core/team-admin-verified.js", "select=id,club_id,email,rol,coordinacion,estado,tipo_invitacion,expira_en,email_estado&club_id=eq.", "select=id,club_id,email,rol,coordinacion,estado,tipo_invitacion,expira_en,email_estado&club_id=eq.", []],
 ["web/js/modules/showcase.js", "f-mensaje", "id=\"f-mensaje\" name=\"mensaje\"", []],
 ["web/js/ui/assist-credential-workflows.js", "id,club_id,perfil_id,nombre,apellidos,estado", "id,club_id,perfil_id,nombre,apellidos,estado", []],
 ["web/js/ui/assist-credential-workflows.js", "apellidos,nombre", "apellidos,nombre", []],
 ["web/js/ui/usage-help.js", ",type:/cartel/i.test(request)?", "type:/cartel/i.test(request)?'cartel':'noticia'", []],
 // Exact PostgREST fee-waiver transport, not rendered UI.
 ['web/js/core/assist-fee-void.js','id,club_id,socio_id,origen,estado,importe,stripe_payment_intent_id,pagada_en,concepto_publico,periodo,vencimiento',"const feeFields='id,club_id,socio_id,origen,estado,importe,stripe_payment_intent_id,pagada_en,concepto_publico,periodo,vencimiento'",[]],
 ['web/js/core/assist-fee-void.js','id,club_id,nombre,apellidos,estado',"read('socios','id,club_id,nombre,apellidos,estado'",[]],
 ['web/js/core/assist-fee-void.js','in.(pendiente,vencida)',"estado:'in.(pendiente,vencida)'",[]],
 ['web/js/core/assist-fee-void.js','apellidos.asc,nombre.asc,id.asc',"order:'apellidos.asc,nombre.asc,id.asc'",[]],
 // Exact machine field names/order in scoped PostgREST finance queries, not user-facing copy.
 ['web/js/core/assist-finance-chat.js','id,club_id,nombre,apellidos,estado',"select:'id,club_id,nombre,apellidos,estado'",[]],
 ['web/js/core/assist-finance-chat.js','apellidos.asc,nombre.asc,id.asc',"order:'apellidos.asc,nombre.asc,id.asc'",[]],
 ['web/js/core/assist-finance-chat.js','id,club_id,socio_id,lote_cargo_id,concepto_publico,importe,periodo,vencimiento,estado,categoria_financiera',"select:'id,club_id,socio_id,lote_cargo_id,concepto_publico,importe,periodo,vencimiento,estado,categoria_financiera'",[]],
 // Extractor crosses quotes in these exact object keys/translated expressions; no literal UI copy.
 ["web/js/modules/kombax-events.js", "].includes(fresh.estado)?t(", "].includes(fresh.estado)?t('events.cartelera.notPublic'):t('events.cartelera.publicMissing')", []],
 ["web/js/modules/kombax-events.js", ",cartel:", "const previews={banner:'',cartel:''}", []],
 ["web/js/modules/kombax-events.js", "+assistScope.id,estado:", "sujeto:assistScope.type+':'+assistScope.id,estado:'borrador',visibilidad:'invitacion'", []],
 ["web/js/modules/kombax-events.js", ",nombre:name,logo_url:safeExternal(wrap.querySelector(", "origen:'externa',nombre:name,logo_url:safeExternal(wrap.querySelector('#kx-external-logo').value)", []],
 ['web/js/modules/platform-admin.js',',marca:',"competidor:'Competidor',marca:'Marca'",['Competidor','Marca']],
 ['web/js/modules/platform-admin.js',"}`; }await repos.platformAdmin.reviewApplication(app.id,v.estado,motivo);toast(".replace('; }',';}'),"await repos.platformAdmin.reviewApplication(app.id,v.estado,motivo);toast('Solicitud actualizada')",['Solicitud actualizada']],
 ['web/js/modules/platform-admin.js','} · revisión privada KOMBAX`,width:',"subtitle:`${app.estado} · revisión privada KOMBAX`,width:",['under_review · revisión privada KOMBAX']],
 ['web/js/modules/platform-admin.js',':item.estado,options:[{value:',"?'in_review':item.estado,options:[{value:",['En revisión','Solicitar información','Confirmar eliminación']],
 ['web/js/modules/public-profile.js',"{VAR}):''} Competidor{VAR}","icon('shieldCheck',{size:13}):''} Competidor${f.verified?' verificado':''}",['Competidor','Competidor verificado']],
 ['web/js/modules/groups-members.js',"Acceso KOMBAX: '+esc(label)+(note?' · '+esc(note):'')+'","return '<small class=\"muted\">Acceso KOMBAX: '+esc(label)+(note?' · '+esc(note):'')+'</small>';",['Acceso KOMBAX: Acceso activo','Acceso KOMBAX: Pendiente de correo de acceso · Completa el correo desde la ficha del alumno.','Acceso KOMBAX: Pendiente de alta en KOMBAX · Revisa la invitación desde esta solicitud.','Acceso KOMBAX: Invitación pendiente de aceptación · Revisa la invitación desde esta solicitud.','Acceso KOMBAX: Estado de acceso sin confirmar']]
];
function isVerifiedFragment(file,value){
 if(file==='web/js/modules/event-staff-20235.js'&&value==='roles'){
  const txt=fs.readFileSync(path.join(root,file),'utf8');
  return txt.includes("C('roles')")&&['es','en','fr','pt','it','de','th','fil'].every(l=>{const v=eventStaffCopy('roles',l);return typeof v==='string'&&v.trim()&&v!=='roles';});
 }
 const row=verifiedFragments.find(r=>r[0]===file&&r[1]===value);
 if(!row||!fs.readFileSync(path.join(root,file),'utf8').includes(row[2]))return false;
 return row[3].every(copy=>localizeSystemText(copy,'en')!==copy);
}
let total=0,covered=0,skipped=0;const files={};const unresolved=[];
for(const file of targets){const vals=extract(file);let ft=0,fc=0,fs=0;for(const value of vals){if(fixtureOnlyFiles.has(file)||isSportFixtureName(file,value)||shouldSkipAudit(value)||isVerifiedFragment(file,value)){skipped++;fs++;continue;}total++;ft++;const probe=probeValue(value);const translated=localizeSystemText(probe,'en');if(translated!==probe){covered++;fc++;}else unresolved.push({file,value});}files[file]={total:ft,covered:fc,skipped:fs,coverage:ft?Math.round(fc/ft*10000)/100:100};}
const report={generated_at:new Date().toISOString(),targets,phrases:total,covered,unresolved:total-covered,coverage:total?Math.round(covered/total*10000)/100:100,skipped,files,unresolved_samples:unresolved};
fs.writeFileSync(path.join(root,'docs/i18n/remediation/KOMBAX_I18N_RUNTIME_COPY_AUDIT_RB02.json'),JSON.stringify(report,null,2)+'\n');
console.log(`runtime copy audit: ${covered}/${total} (${report.coverage}%) covered · ${total-covered} unresolved · ${skipped} technical/user fixtures skipped`);
for(const [f,v] of Object.entries(files))console.log(`${f}: ${v.covered}/${v.total} (${v.coverage}%) · skipped ${v.skipped}`);
if(strict&&unresolved.length)process.exit(1);
