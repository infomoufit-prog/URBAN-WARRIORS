import {eventStaffCopy} from '../web/js/i18n/event-staff-copy.js';
import {WEB_PUSH_NOTICE_COPY} from '../web/js/i18n/web-push-copy.js';
import vm from 'node:vm';
import { isSportFixtureName } from './i18n-sport-fixture-names.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { localizeSystemText } from '../web/js/i18n/legacy-runtime.js';
import { R78_SYSTEM_SOURCE } from '../web/js/i18n/r78-system-source.js';
import { R79_SYSTEM_SOURCE } from '../web/js/i18n/r79-system-source.js';
const root=process.cwd();
const locales=['en','fr','pt','it','de','th','fil'];
const r78=new Set(Object.values(R78_SYSTEM_SOURCE).map(v=>String(v).replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim()));
const r79=new Set(Object.values(R79_SYSTEM_SOURCE).map(v=>String(v).replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim()));
const spanish=/[áéíóúüñ¿¡ÁÉÍÓÚÜÑ]|\b(?:Guardar|Cancelar|Cerrar|Buscar|Publicar|Compartir|Comentarios?|Mensajes?|Perfiles?|Eventos?|Entradas?|Comprar|Vendedor|Productos?|Pedidos?|Pendiente|Enviar|Eliminar|Editar|Cargando|Selecciona|Añadir|Agregar|Solicitar|Aceptar|Rechazar|Gestionar|Historial|Ayuda|Soporte|Descargar|Abrir|Volver|Continuar|Privacidad|Álbum|Información|Configuración|Estado|Públic[oa]|Interesad[oa]|Disponible|Activar|Desactivar|Crear|Nuevo|Nueva|Denunciar|Bloquear|Imprimir|Organizador|Ubicación|Compra|Menores?|Tutor|Revisión|Verificación|Cuenta|Clubes?|Federación|Marca|Competidor|Profesional|Cuotas|Ingresos|Gastos|Deuda|Recibo|Alumno|Miembro|Entrenamiento|Competición|Conexión|Solicitud|Nombre|Descripción|Categoría|País|Fecha|Documento|Pago|Combate|Peleador|Cartel|Venta|Acceso|Importar|Migraciones?|Finanzas?|Tesorería|Administrador|Moderación|Permisos?|Roles?|Usuarios?|Factura|Cobro|Reembolso)\b/i;
const likelyTechnical=/^(?:club|evento|estado|perfil|pago|venta|marca|profesional|competidor|alumno|organizador|en|de|nombre|mensaje|fecha|descripcion|description|status|state|tipo|rol|role|error|success|pending)$/i;
const userFixture=/\b(?:Malik Benítez|Emma León|Leo Martín|Hugo Ríos|Adrián Serrano|Urban Warriors|Salvatierra|Moreno|León vs Rivas)\b/;
const codeFragment=/(?:\.includes\(|=>|===|!==|\?\.|&&|\|\||\.dataset\b|filters\.|entity_type|entity_id|stateTarget|\breturn\b|\bthrow Error\b|\bexport\b|\bfunction\b|\bconst\b|\blet\b|\bif\s*\(|\btry\s*\{|\bcatch\s*\(|open[A-Z]|render[A-Z]|setMainHtml\(|humanError\(|\.map\(|\.filter\(|\.reduce\(|await\s|supabase\.|rpc\(|from\(|select\(|insert\(|update\(|delete\(|querySelector|addEventListener|classList|innerHTML|textContent|dataset\.)/;
const technicalKey=/^[a-z][a-z0-9_-]*(?:\.[a-z0-9_-]+){1,}$/i;
const urlish=/^(?:https?:|mailto:|tel:|\/|\.\/|\.\.\/|[.#][a-z0-9_-]+)/i;
const classish=/^[a-z0-9_-]+(?:\s+[a-z0-9_-]+){0,4}$/i;
const demoFixtureExact=new Set(['Álex Vidal','Samira León','Cartel oficial · Noche de Impacto','Entradas, recinto y horarios','Álbum oficial · momentos del evento','Confidentialité']);
function norm(v){return String(v??'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim();}
function probe(v){return String(v).replace(/^(?:\{VAR\}\)\}\s*)+/,'').replace(/\{VAR\}/g,'2');}
function skip(v){const value=v;return /^\[data-[a-z0-9_-]+\]$/i.test(value)||/^,(?:alumno|role)\s*[:=]$/.test(value)||/registerGlobalAccount\(\{email,password,nombre=/.test(value)||/fields:\[\{name:$/.test(value)||/^\{VAR\}\)\}\s/.test(value)||v.startsWith("'+icon(")||!v||v.length<2||v.length>1200||likelyTechnical.test(v)||userFixture.test(v)||demoFixtureExact.has(v)||codeFragment.test(v)||technicalKey.test(v)||urlish.test(v)||/^\'+icon\(/.test(v)||/^kx-[a-z0-9-]+$/i.test(v)||/^id="kx-[^"]+"$/i.test(v)||/^[^\s]+@[^\s]+$/.test(v)||/^String\(/.test(v)||/^\$?\{/.test(v)||(/^\w+(?:\s+\w+){0,2}$/.test(v)&&classish.test(v)&&!spanish.test(v));}
function walk(dir){const out=[];for(const e of fs.readdirSync(dir,{withFileTypes:true})){const abs=path.join(dir,e.name);if(e.isDirectory()){if(['i18n','vendor','node_modules'].includes(e.name))continue;out.push(...walk(abs));}else if(e.isFile()&&['.js','.html'].includes(path.extname(e.name)))out.push(abs);}return out;}
function extract(abs){const txt=fs.readFileSync(abs,'utf8');const out=[];let m;const quote=/(['"])((?:\\.|(?!\1)[\s\S])*?)\1/g;while((m=quote.exec(txt))){let s=m[2].replace(/\\n/g,' ').replace(/\\'/g,"'").replace(/\\"/g,'"');s=norm(s);if(s.includes('${')||s.includes('<')||s.includes('>'))continue;if(spanish.test(s)&&!skip(s))out.push(s);}const htmlText=/>\s*([^<>`]{2,700}?)\s*</g;while((m=htmlText.exec(txt))){const s=norm(m[1].replace(/\$\{[^}]+\}/g,'{VAR}'));if(spanish.test(s)&&!skip(s))out.push(s);}return [...new Set(out)];}
// The legacy quote scanner can cross a template literal boundary and capture source code.
// These exact fragments are verified against their original JS context, not a general exemption.
const verifiedCodeFragments=new Map([
 [',marca:',"competidor:'Competidor',marca:'Marca'"],
 ['} · revisión privada KOMBAX`,width:',"subtitle:`${app.estado} · revisión privada KOMBAX`,width:"] ,
 [':item.estado,options:[{value:',"?'in_review':item.estado,options:[{value:"]
]);
// Exact non-rendered object-field fragments exposed by the legacy quote scanner after the ticket-wallet template changed.
const eventObjectFragments=new Map([
 [',subtitle:publicText(event.nombre,',",subtitle:publicText(event.nombre,'KOMBAX Evento')"],
 [',entity:{...event,name:publicText(event.nombre,',",entity:{...event,name:publicText(event.nombre,'KOMBAX Evento')}"],
 [',subtitle:publicText(fresh.nombre,',",subtitle:publicText(fresh.nombre,'KOMBAX Evento')"],
 [',cartel:',"const previews={banner:'',cartel:''}"],
 ['+assistScope.id,estado:',"sujeto:assistScope.type+':'+assistScope.id,estado:'borrador'"],
 ['),subtitle:publicText(event.nombre,',"t('events.labels.organizationPartners'),subtitle:publicText(event.nombre,'KOMBAX Evento')"]
]);
function isVerifiedCodeFragment(rel,value){
 if(rel==='web/js/modules/event-staff-20235.js'&&value==='roles'){
  const txt=fs.readFileSync(path.join(root,rel),'utf8');
  return txt.includes("C('roles')")&&['es','en','fr','pt','it','de','th','fil'].every(l=>{const v=eventStaffCopy('roles',l);return typeof v==='string'&&v.trim()&&v!=='roles';});
 }
 // A classic service worker has no module imports. Validate the entire localized
 // notification table against the app's independently imported locale catalog.
 if(rel==='web/service-worker.js'&&Object.values(WEB_PUSH_NOTICE_COPY).flat().includes(value)){
  const src=fs.readFileSync(path.join(root,rel),'utf8');
  const match=src.match(/const copy=(\{[^\n]*\});/);
  if(!match)return false;
  const table=vm.runInNewContext('('+match[1]+')',{},{timeout:100});
  return ['es',...locales].every(locale=>Array.isArray(table[locale])&&table[locale].length===2&&JSON.stringify(table[locale])===JSON.stringify(WEB_PUSH_NOTICE_COPY[locale])&&table[locale].every(v=>typeof v==='string'&&v.trim()))&&new Set(Object.values(table).flat()).size===16;
 }

 // Source-reviewed exact machine literals; never skip actual visible copy.
 const more=[
  // PostgREST column projection, exact filter and ordering for native fee waiver; never UI copy.
  ["web/js/core/assist-fee-void.js","id,club_id,socio_id,origen,estado,importe,stripe_payment_intent_id,pagada_en,concepto_publico,periodo,vencimiento","const feeFields='id,club_id,socio_id,origen,estado,importe,stripe_payment_intent_id,pagada_en,concepto_publico,periodo,vencimiento'"],
  ["web/js/core/assist-fee-void.js","id,club_id,nombre,apellidos,estado","read('socios','id,club_id,nombre,apellidos,estado'"],
  ["web/js/core/assist-fee-void.js","in.(pendiente,vencida)","estado:'in.(pendiente,vencida)'"],
  ["web/js/core/assist-fee-void.js","apellidos.asc,nombre.asc,id.asc","order:'apellidos.asc,nombre.asc,id.asc'"],
  ["web/js/core/assist-notice-draft.js", "id,club_id,tipo,titulo,cuerpo,audiencia,estado,imagen_url,creada_por,publicada_en,notificada_en", "id,club_id,tipo,titulo,cuerpo,audiencia,estado,imagen_url,creada_por,publicada_en,notificada_en"],
  ["web/js/core/assist-team-edits.js", "roles", "kind==='roles'"],
  ["web/js/core/assist-training-event-workflows.js", "id,club_id,nombre,activo,monitor_principal_id", "id,club_id,nombre,activo,monitor_principal_id"],
  ["web/js/core/assist-training-event-workflows.js", "id,club_id,grupo_id,fecha,hora_inicio,hora_fin,monitor_nombre,estado,ciclo_estado", "id,club_id,grupo_id,fecha,hora_inicio,hora_fin,monitor_nombre,estado,ciclo_estado"],
  ["web/js/core/assist-training-event-workflows.js", "id,club_id,nombre,apellidos,estado", "id,club_id,nombre,apellidos,estado"],
  ["web/js/core/assist-training-event-workflows.js", "id,club_id,sesion_id,socio_id,estado,ciclo_estado,observacion,registrado_en", "id,club_id,sesion_id,socio_id,estado,ciclo_estado,observacion,registrado_en"],
  ["web/js/core/assist-training-event-workflows.js", "id,club_id,nombre,fecha,hora_inicio,hora_fin,lugar,descripcion,organizador,disciplina_id,fecha_limite_inscripcion,estado,edad_min,edad_max,peso_min,peso_max,categoria_texto,grado_minimo_texto,documentacion_requerida,autorizacion_requerida,cuota_inscripcion,observaciones_requisitos,ciclo_estado,actualizado_en", "id,club_id,nombre,fecha,hora_inicio,hora_fin,lugar,descripcion,organizador,disciplina_id,fecha_limite_inscripcion,estado,edad_min,edad_max,peso_min,peso_max,categoria_texto,grado_minimo_texto,documentacion_requerida,autorizacion_requerida,cuota_inscripcion,observaciones_requisitos,ciclo_estado,actualizado_en"],
  ["web/js/core/assist-training-event-workflows.js", "nombre.asc,id.asc", "nombre.asc,id.asc"],
  ["web/js/core/assist-training-event-workflows.js", "fecha.desc,hora_inicio.asc,id.asc", "fecha.desc,hora_inicio.asc,id.asc"],
  ["web/js/core/assist-training-event-workflows.js", "apellidos.asc,nombre.asc,id.asc", "apellidos.asc,nombre.asc,id.asc"],
  ["web/js/core/assist-training-event-workflows.js", "fecha.desc,id.asc", "fecha.desc,id.asc"],
  ["web/js/core/team-admin-verified.js", "select=id,club_id,email,rol,coordinacion,estado,tipo_invitacion,expira_en,email_estado&club_id=eq.", "select=id,club_id,email,rol,coordinacion,estado,tipo_invitacion,expira_en,email_estado&club_id=eq."],
  ["web/js/modules/showcase.js", "f-mensaje", "id=\"f-mensaje\" name=\"mensaje\""],
  ["web/js/modules/showcase.js", "[role=status]", "[role=status]"],
  ["web/js/modules/showcase.js", "[role=log]", "[role=log]"],
  ["web/js/ui/assist-credential-workflows.js", "id,club_id,perfil_id,nombre,apellidos,estado", "id,club_id,perfil_id,nombre,apellidos,estado"],
  ["web/js/ui/assist-credential-workflows.js", "apellidos,nombre", "apellidos,nombre"],
  ["web/js/ui/usage-help.js", ",type:/cartel/i.test(request)?", "type:/cartel/i.test(request)?'cartel':'noticia'"],
  ["web/js/ui/usage-help.js", ",/\\b(?:edita|editar|modifica)\\b/.test(normalized)?", "/\\b(?:edita|editar|modifica)\\b/.test(normalized)?'edit':'list'"],
 ];const check=more.find(r=>r[0]===rel&&r[1]===value);if(check)return fs.readFileSync(path.join(root,rel),'utf8').includes(check[2]);
 // Exact PostgREST column projection and sort query strings, never rendered copy.
 if(rel==='web/js/core/assist-finance-chat.js'){
  const source=fs.readFileSync(path.join(root,rel),'utf8');
  const technical=new Map([
   ['id,club_id,nombre,apellidos,estado',"select:'id,club_id,nombre,apellidos,estado'"],
   ['apellidos.asc,nombre.asc,id.asc',"order:'apellidos.asc,nombre.asc,id.asc'"],
   ['id,club_id,socio_id,lote_cargo_id,concepto_publico,importe,periodo,vencimiento,estado,categoria_financiera',"select:'id,club_id,socio_id,lote_cargo_id,concepto_publico,importe,periodo,vencimiento,estado,categoria_financiera'"]
  ]);
  if(technical.has(value))return source.includes(technical.get(value));
 }

 // Exact non-rendered fragment: session expiration guard and localized error invocation.
 if(rel==='web/js/modules/hq-media-portal.js'&&value==='= sessionExpiry){clear();say("loginStatus","Sesión caducada. Accede de nuevo.");}}setInterval(checkSessionExpiry,5000);'){
  const source=fs.readFileSync(path.join(root,rel),'utf8');
  return source.includes('function checkSessionExpiry(){if(token && Date.now() >= sessionExpiry){clear();say("loginStatus","Sesión caducada. Accede de nuevo.");}}setInterval(checkSessionExpiry,5000);')&&locales.every(locale=>localizeSystemText('Sesión caducada. Accede de nuevo.',locale)!=='Sesión caducada. Accede de nuevo.');
 }

 // SVG attributes are markup, not visible copy. The accessible label is escaped from the translated metric.
 if(rel==='web/js/core/owner-analytics-visuals.js'&&value==='" preserveAspectRatio="none" role="img" aria-label="')return fs.readFileSync(path.join(root,rel),'utf8').includes(`+h+'" preserveAspectRatio="none" role="img" aria-label="'+esc(label)`);

 if(rel==='web/js/modules/kombax-events.js'&&eventObjectFragments.has(value))return fs.readFileSync(path.join(root,rel),'utf8').includes(eventObjectFragments.get(value));

 if(rel==='web/js/modules/platform-admin.js'&&verifiedCodeFragments.has(value))return fs.readFileSync(path.join(root,rel),'utf8').includes(verifiedCodeFragments.get(value));
 if(rel==='web/js/modules/groups-members.js'&&value==="Acceso KOMBAX: '+esc(label)+(note?' · '+esc(note):'')+'"){
  const source=fs.readFileSync(path.join(root,rel),'utf8');
  if(!source.includes("return '<small class=\"muted\">Acceso KOMBAX: '+esc(label)+(note?' · '+esc(note):'')+'</small>';"))return false;
  // Validate actual rendered text, including the optional note, rather than translating JS syntax.
  const rendered=['Acceso KOMBAX: Acceso activo','Acceso KOMBAX: Pendiente de correo de acceso · Completa el correo desde la ficha del alumno.','Acceso KOMBAX: Pendiente de alta en KOMBAX · Revisa la invitación desde esta solicitud.','Acceso KOMBAX: Invitación pendiente de aceptación · Revisa la invitación desde esta solicitud.','Acceso KOMBAX: Estado de acceso sin confirmar'];
  for(const copy of rendered)for(const locale of locales){const translated=localizeSystemText(copy,locale);if(!translated||translated===copy||translated.includes('Acceso KOMBAX:'))return false;}
  return true;
 }
 return false;
}
const unresolved=[];let candidates=0,coveredR78=0,coveredR79=0,coveredLegacy=0;
for(const abs of walk(path.join(root,'web'))){const rel=path.relative(root,abs).replaceAll('\\','/');for(const value of extract(abs)){const n=norm(value);if(isSportFixtureName(rel,n)||isVerifiedCodeFragment(rel,n))continue;candidates++;if(r79.has(n)){coveredR79++;continue;}if(r78.has(n)){coveredR78++;continue;}const p=probe(n);const missing=[];for(const loc of locales){if(localizeSystemText(p,loc)===p)missing.push(loc);}if(!missing.length){coveredLegacy++;continue;}unresolved.push({file:rel,value:n,missing});}}
const byFile={};for(const row of unresolved){byFile[row.file]=(byFile[row.file]||0)+1;}
const report={generated_at:new Date().toISOString(),candidates,covered_r79:coveredR79,covered_r78:coveredR78,covered_legacy_all7:coveredLegacy,unresolved:unresolved.length,by_file:Object.fromEntries(Object.entries(byFile).sort((a,b)=>b[1]-a[1])),unresolved_rows:unresolved};
fs.mkdirSync(path.join(root,'docs/i18n'),{recursive:true});fs.writeFileSync(path.join(root,'docs/i18n/R79_FULL_PRODUCT_AUDIT.json'),JSON.stringify(report,null,2)+'\n');
console.log(`R79 full product audit: ${candidates} candidates · ${coveredR79} R79 · ${coveredR78} R78 · ${coveredLegacy} legacy 7/7 · ${unresolved.length} unresolved`);for(const [file,count] of Object.entries(report.by_file).slice(0,30))console.log(`${count}\t${file}`);if(process.argv.includes('--strict')&&unresolved.length)process.exit(1);
