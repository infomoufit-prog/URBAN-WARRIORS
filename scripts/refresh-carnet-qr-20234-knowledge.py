"""Refresh reviewed Assist facts and exact source references for the 20234 candidate."""
from pathlib import Path
import difflib,hashlib,json,re,subprocess
root=Path(__file__).resolve().parents[1]
base='85fbebcc39ed0de1b1724858d05ab7cc21a1becf'
def load(p): return json.loads((root/p).read_text(encoding='utf-8'))
def save(p,v): (root/p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def fp(p): return hashlib.sha256((root/p).read_bytes().replace(b'\r\n',b'\n')).hexdigest()
def source(path,anchor):
 t=(root/path).read_text();assert anchor in t,(path,anchor)
 return {'path':path,'line':t[:t.index(anchor)].count('\n')+1,'sha256':fp(path)}
def add_source(a,path,anchor):
 a['sources']=[s for s in a['sources'] if s['path']!=path]+[source(path,anchor)]
def refresh(s):
 path=s['path']; newhash=fp(path)
 if s['sha256']==newhash:return
 oldref='40c33fbdc0ad9d67df216b72c595a7081b5b803e'
 oldresult=subprocess.run(['git','show',oldref+':'+path],cwd=root,text=True,capture_output=True)
 if oldresult.returncode:oldresult=subprocess.run(['git','show',base+':'+path],cwd=root,text=True,capture_output=True,check=True)
 old=oldresult.stdout.splitlines()
 current=(root/path).read_text().splitlines();i=max(0,min(s['line']-1,len(old)-1));needle=old[i] if old else ''
 if needle.strip() and current.count(needle)==1:j=current.index(needle)
 else:
  j=min(i,len(current)-1)
  for tag,a,b,c,d in difflib.SequenceMatcher(None,old,current,autojunk=False).get_opcodes():
   if a<=i<b:j=c+(i-a) if tag=='equal' else c+min(i-a,max(0,d-c-1));break
  j=max(0,min(j,len(current)-1))
 s['line']=j+1;s['sha256']=newhash
mp='supabase/functions/_shared/usage-help-master-r278.json';sp='supabase/functions/_shared/usage-help-supplements-r278.json';wp='web/assets/guides/usage-help-master-r278.json';ip='docs/AUDITORIA_MODULOS_R278.json'
master,supp,web,inventory=map(load,[mp,sp,wp,ip])
card_steps=[
 'En Personas → Alumnos → Gestionar carnets del club, elige la ficha activa del propio club y comprueba su autorización vigente. La disciplina, grupo, grado y fotografía son opcionales: despliega Datos deportivos solo si quieres incluirlos. Guardar carnet registra la ficha privada y el diseño sin exigir QR ni foto.',
 'Cuando exista permiso de impresión, pulsa Imprimir / Crear PDF al lado de Guardar carnet. La copia de 54 × 85,6 mm puede imprimirse de nuevo incluso tras reabrir el carnet, sin foto ni QR; puedes incluir la foto guardada si existe permiso específico. La copia sin QR es interna y no permite validación QR.',
 'Gestionar vigencia y QR es una sección separada. Si necesitas un QR verificable, prepara el QR opcional y confirma la operación correspondiente; un QR anterior deja de ser válido al sustituirlo. Revocar nunca forma parte de Guardar carnet.',
 'Si falta autorización documental, el club debe comprobar un documento firmado y su fecha. KOMBAX genera automáticamente el identificador interno; no se escribe un UUID manualmente. El respaldo firmado se conserva en el archivo del club. No implica autorizar por otra persona ni publicación pública.'
]
old_qr_step='En el menú lateral, abre Lector QR. Elige Sport ID, Carnet privado del club (solo gestor autorizado del club activo) o Entradas de Events. Activa la cámara voluntariamente o usa el código manual. Para entradas debes seleccionar el evento autorizado y confirmar Validar y registrar acceso; el servidor impide duplicados. Un carnet no es un ticket y un QR sin conexión no confirma acceso.'
qr_step='En el menú lateral, abre Lector QR. Elige Sport ID, Carnet privado del club o Entradas de Events. En carnet privado, la cámara se activa voluntariamente y una lectura válida consulta la ficha existente automáticamente; también puedes introducir el código y confirmar. Dirección, Secretaría y Coordinación acceden a la ficha del propio club y saldo vencido o no vencido; Monitor solo consulta alumnos asignados y el alcance financiero expresamente concedido. No registra asistencia, no cobra ni mezcla clubes. En entradas debes seleccionar el evento autorizado y confirmar Validar y registrar acceso; el servidor impide duplicados. Un carnet no es un ticket y un QR sin conexión no confirma acceso.'
link_steps=['El alta administrativa en Personas permite guardar nombre y apellidos sin correo, fecha de nacimiento, disciplina, grupo ni tarifa. El teléfono es opcional; completa la ficha existente después sin crear otra. Activar acceso personal exige cuenta y requisitos de edad/representación verificados.',
 'Al aprobar una solicitud de vinculación directa, el gestor autorizado selecciona Vincular a ficha existente o Crear ficha nueva. Busca por nombre, teléfono o correo dentro del propio club, revisa las coincidencias y confirma la identidad exacta. La misma ficha conserva su historial de asistencia, matrículas, documentos y cargos; no se fusiona por nombre automáticamente.',
 'Si hay un correo coincidente, otra cuenta vinculada o un posible homónimo sin datos suficientes, revisa la ficha existente manualmente antes de crear una nueva. El sistema rechaza fichas ajenas o inactivas y evita dos fichas vinculadas a la misma cuenta en el club.']
event_chat_step='En Mensajería → Events se consultan las mismas conversaciones del evento, no otro chat. Un organizador habilitado puede abrir/gestionar los grupos y consultas del evento de su club o identidad activa; los participantes y asistentes acceden únicamente a los grupos o consultas autorizados. Si la habilitación de organizador caduca, no se puede administrar ni invitar nuevos miembros, sin borrar el historial legítimo.'
fighter_step='En Mi perfil → Carnet deportivo digital, un competidor adulto elegible puede pulsar Publicar ficha deportiva; Guardar borrador no publica. En Personas → Alumnos → Gestionar fichas deportivas, el club autorizado prepara propuesta privada o usa Guardar y publicar en Descubrir con autorización documental de publicación vigente. El registro documental se realiza una sola vez mientras siga vigente; la fotografía pública tiene su propio alcance y no se toma del bucket privado.'
push_step='En Notificaciones (campana) o Mis espacios → Gestionar cuenta → Seguridad, elige Activar en este dispositivo si Web Push está habilitado y acepta el permiso de Chrome. Instalar la PWA no concede permiso automáticamente. Puedes desactivar avisos externos y elegir cobros, clases, invitaciones, seguridad, mensajería, eventos, comunidad y otros; los avisos internos y su historial se mantienen. La APK utiliza su propio canal Android y conserva las mismas preferencias.'
push_message_step='Las notificaciones de mensajes de Social, Showcase, Events y Grupos y avisos respetan el destinatario, la pertenencia, el bloqueo, el silencio y las lecturas. El aviso externo muestra información genérica, no texto privado; abre Mensajería y consulta allí la conversación. La aceptación del proveedor no demuestra recepción en un teléfono. Comprueba el permiso y la suscripción del dispositivo antes de diagnosticar.'
roster_card_step='Para una ficha activa aún sin cuenta vinculada, Dirección/Coordinación puede registrar una única autorización documental previa del titular adulto o representante legal que incluya el carnet privado. Completa la fecha de nacimiento si falta, selecciona el permiso de impresión si consta y guarda la tarjeta interna sin QR. No requiere que el alumno acepte en KOMBAX. No se publica ni se invalida una negativa o retirada previa; al vincular cuenta se conserva la ficha y su historial de revisiones, y se revalida el alcance de la credencial.'
roster_photo_step='El gestor autorizado puede subir o sustituir una foto privada en una ficha sin cuenta cuando consta autorización documental específica para la fotografía. La impresión con retrato requiere además su propio permiso. La fotografía queda guardada de forma privada; la retirada o pérdida de autorización invalida el acceso y programa limpieza. No habilita una foto pública.'
federation_step='En el espacio Federación, la publicación delegada requiere un competidor adulto, identidad verificada, licencia vigente de esa federación y autorización documental específica para el directorio. Se limita a la información autorizada, sin convertir la foto privada en pública. La federación puede retirar su propia delegación; no sustituye una ficha personal ni concede una acreditación nueva.'
receipt_step='En Finanzas → Recibos y facturas o Mis pagos, abre el recibo de una cuota o un cobro puntual confirmado. La vista previa muestra el PDF premium A5 horizontal (210 × 148 mm) con logo autorizado, número, titular, concepto, fecha, medio de pago e importe. Desde la misma vista puedes descargar o imprimir las mismas páginas. El documento conserva su carácter de justificante informativo; no transforma un recibo en factura fiscal.'
replace_old={
 old_qr_step:qr_step,
 'En Alumnos, Carnet privado del club permite escoger un socio activo del propio club, revisar consentimiento, disciplina, grupo y grado y personalizar el diseño. Solo aparece con permisos y capacidad habilitada. No es el Sport ID físico KOMBAX ni el carnet público de deportista.':'En Alumnos, el Carnet privado del club pertenece al socio activo del propio club, con autorización vigente; los datos deportivos y la foto son opcionales. No es Sport ID ni la ficha deportiva pública.',
 'El QR interno es opaco y no abre una página pública. El club autorizado verifica el token en la herramienta privada; reimprimir implica confirmar y generar un QR nuevo que reemplaza el anterior. El retrato local opcional no se almacena y debe revisarse antes de imprimir. Las copias impresas antiguas no pueden recuperarse físicamente.':'El QR interno es opaco y no abre una página pública. Reimprimir una copia sin QR no genera un código nuevo ni revoca su carnet. Preparar o reemplazar un QR verificable es una acción opcional e independiente. Las copias impresas antiguas no pueden recuperarse físicamente.'
}
for a in master['articles']:
 for s in a['sources']:refresh(s)
 a['steps']=[replace_old.get(x,x).replace('con referencia y fecha,','con identificador interno generado automáticamente y fecha,') if 'foto digital persistente del carnet privado' in x else replace_old.get(x,x) for x in a['steps']]
 g=a['guide_id']
 if g in ('students','member-profile'):
  for step in card_steps:
   if step not in a['steps']:a['steps'].append(step)
  add_source(a,'web/js/ui/club-card.js','function enrollmentEditor')
  add_source(a,'supabase/deploy/core_2027_club_card_simple_print_REVIEW.sql','CREATE FUNCTION public.kx_club_card_save_simple_v1')
  if roster_card_step not in a['steps']:a['steps'].append(roster_card_step)
  add_source(a,'supabase/deploy/core_2027_club_card_roster_document_REVIEW.sql','CREATE')
  if roster_photo_step not in a['steps']:a['steps'].append(roster_photo_step)
  add_source(a,'supabase/deploy/core_2027_club_card_roster_portrait_REVIEW.sql','CREATE FUNCTION kx_club_card_private.roster_portrait_enabled_v1')
 if g in ('students','member-profile','events','profile-events','events-create'):
  if qr_step not in a['steps']:a['steps'].append(qr_step)
  add_source(a,'web/js/ui/qr-reader-center.js','export function openQrReaderCenter()')
  add_source(a,'supabase/deploy/core_2027_club_card_qr_member_20234_REVIEW.sql','CREATE FUNCTION public.kx_club_card_scan_member_20234')
 if g=='privacy':add_source(a,'web/js/ui/club-card.js','function mountClubCards')
 if g in ('students','enrollments'):
  for step in link_steps:
   if step not in a['steps']:a['steps'].append(step)
  add_source(a,'web/js/ui/club-member-link-resolution.js','export function openMemberClubLinkResolution')
  add_source(a,'supabase/deploy/core_2027_club_link_existing_member_REVIEW.sql','CREATE OR REPLACE FUNCTION public.app_kombax_club_link_resolve_r307')
 if g in ('communications','events','profile-events','events-create'):
  if event_chat_step not in a['steps']:a['steps'].append(event_chat_step)
  add_source(a,'web/js/ui/events-inbox-r318.js','export async function renderEventsInbox')
  add_source(a,'supabase/deploy/core_2027_event_inbox_subject_20234_REVIEW.sql','CREATE FUNCTION public.app_kx_event_inbox_subject_20234')
 if g in ('students','member-profile','profile-public'):
  if fighter_step not in a['steps']:a['steps'].append(fighter_step)
  add_source(a,'web/js/modules/sport-card-organizations.js','export async function openClubFighterPublication')
  add_source(a,'web/js/modules/sport-card-creation.js','export async function openSportCreation')
 if g=='profile-federation':
  if federation_step not in a['steps']:a['steps'].append(federation_step)
  add_source(a,'web/js/modules/federation-directory-publication.js','export async function openFederationDirectoryPublication')
 if g in ('receipts','finance','member-finance'):
  if receipt_step not in a['steps']:a['steps'].append(receipt_step)
  add_source(a,'web/js/modules/billing-documents.js','export function billingPdfInput')
  add_source(a,'web/js/core/private-pdf-viewer.js','export async function printPrivateClubReceipt')
 if g in ('notifications','member-notifications','install','member-install','communications','privacy'):
  if push_step not in a['steps']:a['steps'].append(push_step)
  if push_message_step not in a['steps']:a['steps'].append(push_message_step)
  add_source(a,'web/js/core/web-push.js','export async function mountWebPushSettings')
  add_source(a,'supabase/deploy/core_20234_web_push_REVIEW.sql','create table if not exists kx_web_push_private.preferences')
for a in supp['articles']:
 for s in a['sources']:refresh(s)
 if a.get('id')=='supplement-20232-022':
  a['steps']=[qr_step]+[x for x in a['steps'] if x not in (qr_step,old_qr_step)];add_source(a,'web/js/ui/qr-reader-center.js','async function tickets')
for g in web['guides']:
 a=next((x for x in master['articles'] if x['guide_id']==g['id']),None)
 if a and g['id'] in {'students','enrollments','member-profile','profile-public','communications','privacy','events','profile-events','events-create','notifications','member-notifications','install','member-install','profile-federation','receipts','finance','member-finance'}:g['steps']=a['steps']
 for e in g.get('explanations',[]):
  if e['title']=='Entrada con QR único y control de acceso':e['steps']=next(x['steps'] for x in supp['articles'] if x.get('id')=='supplement-20232-022')
modules={m['path']:m for m in inventory['modules']}
paths=sorted(str(p.relative_to(root)) for p in (root/'web/js/modules').glob('*.js'))
for p in paths:
 txt=(root/p).read_text();digest=fp(p);m=modules.get(p)
 if m and m['sha256']==digest:continue
 exports=[{'name':x[1],'line':txt[:x.start()].count('\n')+1} for x in re.finditer(r'\bexport\s+(?:async\s+)?(?:function|const|class|let)\s+(\w+)',txt)]
 modules[p]={'path':p,'sha256':digest,'lines':len(txt.splitlines()),'exports':exports,'repositories':sorted(set(re.findall(r'\brepos\.([A-Za-z0-9_]+)',txt))),'imports':re.findall(r'\bfrom\s*[\'"]([^\'"]+)[\'"]',txt),'guide_ids':m['guide_ids'] if m else ['events'],'review':'source_indexed_not_live_certification'}
inventory['modules']=[modules[p] for p in paths]
for a in inventory['navigation_sources']:a['sha256']=fp(a['path'])
for p,d in [(mp,master),(sp,supp),(wp,web),(ip,inventory)]:save(p,d)
doc=root/'docs/GUIA_MAESTRA_KOMBAX_R278.md';marker='## Carnet privado y lector QR · 20234';prior=doc.read_text().split(marker)[0].rstrip()
for old,new in replace_old.items():prior=prior.replace(old,new)
prior=prior.replace('En Crear carnets, selecciona al alumno y revisa los requisitos: acceso activo, fecha de nacimiento, matrícula vigente y consentimiento.','En Crear carnets, selecciona al alumno y revisa los requisitos: acceso activo, fecha de nacimiento y consentimiento. La disciplina, grupo y grado no son obligatorios.')
doc.write_text(prior+'\n\n'+marker+'\n\n'+'\n\n'.join(card_steps+[roster_card_step,roster_photo_step,qr_step]+link_steps+[event_chat_step,fighter_step,federation_step,push_step,push_message_step,receipt_step])+'\n',encoding='utf-8')
print(f"{len(master['articles'])+len(supp['articles'])} temas revisados; carnet privado y lector QR.")
