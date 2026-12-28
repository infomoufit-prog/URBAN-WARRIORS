"""Reviewed 20235 facts; refresh only changed source anchors, preserving reviewed guide IDs."""
from pathlib import Path
import difflib,hashlib,json,re,subprocess,shutil
root=Path(__file__).resolve().parents[1]
base='b2e1b60fdff46ce4e604d7d745f2986155c8b732'
def read(p):return json.loads((root/p).read_text(encoding='utf-8'))
def save(p,v):(root/p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def fp(p):return hashlib.sha256((root/p).read_bytes().replace(b'\r\n',b'\n')).hexdigest()
def source(path,needle):
 txt=(root/path).read_text();assert needle in txt,(path,needle)
 return dict(path=path,line=txt[:txt.index(needle)].count('\n')+1,sha256=fp(path))
def add_src(a,path,needle):
 if not (root/path).exists():return
 a['sources']=[s for s in a['sources'] if s['path']!=path]+[source(path,needle)]
def refresh(s):
 path=s['path'];h=fp(path)
 if s['sha256']==h:return
 old=subprocess.run(['git','show',base+':'+path],cwd=root,text=True,capture_output=True)
 now=(root/path).read_text().splitlines();i=max(0,s['line']-1);j=min(i,len(now)-1)
 if old.returncode==0:
  lines=old.stdout.splitlines();i=min(i,len(lines)-1);needle=lines[i]
  if needle.strip() and now.count(needle)==1:j=now.index(needle)
  else:
   for tag,a,b,c,d in difflib.SequenceMatcher(None,lines,now,autojunk=False).get_opcodes():
    if a<=i<b:j=c+(i-a) if tag=='equal' else c+min(i-a,max(0,d-c-1));break
 s.update(line=max(1,min(j+1,len(now))),sha256=h)
mp='supabase/functions/_shared/usage-help-master-r278.json';sp='supabase/functions/_shared/usage-help-supplements-r278.json';wp='web/assets/guides/usage-help-master-r278.json';ip='docs/AUDITORIA_MODULOS_R278.json'
master,supp,web,inventory=map(read,[mp,sp,wp,ip])
replacements={
'Gestionar vigencia y QR es una sección separada. Si necesitas un QR verificable, prepara el QR opcional y confirma la operación correspondiente; un QR anterior deja de ser válido al sustituirlo. Revocar nunca forma parte de Guardar carnet.':
'Gestionar vigencia y QR es una sección separada. Si está habilitada la copia persistente, el gestor pulsa Añadir y guardar QR; vuelve a abrir e imprimir el mismo código sin renovar el carnet ni la foto. Solo una sustitución legacy expresamente confirmada invalida el QR anterior. Si falla la lectura, actualiza; no prepares otro. Un carnet de ficha sin cuenta vinculada con autorización documental de solo impresión sigue sin QR hasta revalidar el alcance. Revocar nunca forma parte de Guardar carnet.',
'Distingue Consulta gratuita, que explica el uso de KOMBAX, de Gestión con GPT, que interpreta información autorizada y prepara acciones. Una petición de gestión puede iniciar desde la conversación gratuita; antes de procesar con GPT comprueba permiso, saldo y autorización de consumo.':
'Distingue Consulta gratuita de Gestión con IA. Escribe naturalmente; cuando se necesita IA, autoriza una vez el consumo para tu cuenta, identidad y rol en ese navegador. Si se recuerda la preferencia, las siguientes consultas de gestión usan los créditos disponibles sin interrupción repetida. El indicador discreto muestra saldo real y permite revocar. Antes de cada uso se comprueban permisos, saldo y autorización; confirmar una operación sigue siendo distinto.',
'Si necesitas interpretar una fotografía JPG, un lote de documentos, una consulta de cuentas o una orden ambigua, usa Gestión con GPT o Migrations en el mismo chat; conserva las fuentes y confirma los datos, no inventes una cifra ni la registres hasta revisar. Si no puede leer un dato, pregunta solo por el dato faltante.':
'Si necesitas interpretar un archivo, cuentas u orden ambigua, usa el mismo chat. Comprobaciones de archivo y consentimiento de análisis son independientes del consumo recordado; no prometas lectura si el formato o el acceso no están admitidos. Conserva fuentes y confirma datos, pregunta únicamente lo que falte.',
'Las tareas locales y los formularios existentes no requieren una llamada GPT cuando la persona escribe los datos directamente; las gestiones asistidas por interpretación de GPT se registran en el canal de consumo autorizado. No uses la cuota de guía gratuita para procesar datos privados de una organización.':
'Las tareas locales y los formularios existentes no consumen créditos de IA cuando no requieren interpretación del proveedor. La guía gratuita no procesa datos privados de la organización; los créditos de gestión se consumen solo en el canal autorizado.',
'Abre Finanzas → Conciliar pagos; usa el explorador histórico para la validación de pagos de cuotas. El panel Conciliación manual de transferencias para cobros puntuales y ventas de mostrador solo aparece si está habilitada la capacidad manualReconciliation y tienes permiso.':
'Abre Finanzas → Conciliar pagos; el explorador de cuotas permite validar comunicaciones. Si está habilitada la conciliación manual v2, puedes consultar cobros puntuales en efectivo y transferencia y ventas de mostrador por transferencia. Usa Pendientes, Cobrados o Todos, según el estado. Solo confirma efectivo recibido realmente o transferencia verificada; el efectivo no requiere referencia bancaria.',
'La generación automática exige comprobaciones y autorización del titular. Las automatizaciones de cobro siguen desactivadas.':
'La generación automática de cargos exige seguridad del piloto y habilitación expresa de Dirección tras revisar la simulación. El programador diario, si está instalado, solo pide generación para clubes activos con todos los controles activados. Repetir un ciclo no duplica cuotas. No ejecuta cobros bancarios; la generación se mantiene protegida mientras falte aprobación.',
}
def replace_obj(x):
 if isinstance(x,str):
  for old,new in replacements.items():x=x.replace(old,new)
  return x
 if isinstance(x,list):return [replace_obj(v) for v in x]
 if isinstance(x,dict):return {k:replace_obj(v) for k,v in x.items()}
 return x
master,supp,web=map(replace_obj,(master,supp,web))
waive='Para condonar o anular una cuota impagada, en Finanzas Premium → Cargos abre el detalle exacto, indica motivo y confirma. Dirección o Tesorería pueden hacerlo sin borrar la trazabilidad; deja de contar como deuda, aunque se conserva el importe original. Rechazar un pago comunicado no condona; un rechazo manual documentado puede preceder a una anulación separada si no existe pago pendiente, validado, parcial, recibo ni intento de proveedor.'
assist='En el chat puedes decir «Anula la cuota de…», «Crea un cargo de…» o «Prepara una cuota recurrente». Selecciona ficha y cargo exactos, completa lo que falte y confirma antes de guardar. La anulación conserva el historial; la cuota y el cobro puntual en borrador o pendiente no acreditan que se haya recibido dinero. Nunca confirma un pago, emite una factura fiscal o publica automáticamente por interpretar la petición.'
archive='Attach un PDF, JPG/JPEG, PNG, WEBP, CSV o XLSX compatible en Assist y pide archivarlo. Revisa categoría, identidad y permisos; confirma el guardado privado y comprueba la referencia devuelta. Archivar no convierte un PDF en factura fiscal ni equivale a analizar OCR. Otros formatos o extracción de datos pueden necesitar flujo separado.'.replace('Attach','Adjunta')
qr='Desde Gestionar carnets del club abre Verificar QR · Ficha del alumno, o Lector QR del menú. Activa la cámara o introduce código de un carnet propio del club; tras validar, el servidor muestra ficha y deuda según rol. Guardar o leer un carnet no registra pago, asistencia ni entrada.'
event='Cuando esté habilitado el equipo de Events, el organizador autorizado invita por código de uso único y caducidad; basta una cuenta KOMBAX confirmada, incluso Espectador, sin perfil público. Asigna uno o varios roles del mismo evento y modifica o retira sus funciones. Control de acceso registra entradas únicas de ese evento; taquilla consulta recuentos sin recibir dinero ni ver ingresos. Patrocinio y sorteos permiten preparar borradores privados donde exista habilitación, sin publicar, cobrar, sortear ni aprobar. Las propuestas de combates y multimedia se revisan por el organizador, sin convertirlas en datos oficiales por defecto.'
event_limits='El equipo de coordinación entrega notas privadas; el registro deportivo prepara parejas de inscripciones adultas públicas verificadas del mismo evento para revisión, sin resultados oficiales. Multimedia prepara imágenes JPG/PNG/WEBP y vídeo MP4/WEBM hasta 10 MB en un área privada. Taquilla solo consulta recuentos: no existe todavía un TPV de venta delegada ni permite cobrar en nombre del comprador. No publiques ni asignes resultados sin el flujo autorizado del organizador.'
internal_event='En Mi Club → Eventos, abre un evento interno: Inscritos, Peso y preparación y Combates aparecen como accesos del mismo evento. Los gestores registran participantes y editan sin perder el contexto; el alumno solicita plaza desde su propia ficha visible y consulta el estado sin duplicar la inscripción.'
internal_cover='Cuando el cartel privado esté habilitado, el gestor de Mi Club puede subirlo o sustituirlo sin perder el anterior si falla la operación. Los miembros del mismo club pueden verlo en eventos visibles. Si existe vínculo explícito y aprobado con Events público, el gestor puede seleccionar el cartel público autorizado; no publica el evento interno ni enlaza por nombre.'
external_event='En un evento público, Comprar entradas es distinto de Solicitar participación y Preguntar al organizador. Solo las identidades activas elegibles pueden iniciar consultas organizativas o solicitar plaza: club gestor, federación, competidor, profesional con especialidad habilitada (entrenador, médico, árbitro, representante) o Marca patrocinadora. Un miembro simple solicita por su club; un Espectador puede comprar entradas, y conserva conversaciones de asistentes ya autorizadas. Una solicitud no concede plaza, acreditación ni permiso de gestión; el organizador la revisa.'
assist_event='Assist permite crear un borrador de evento interno o abierto desde una conversación: pregunta los datos, solicita confirmación, comprueba el rol y relee el evento guardado. Para el abierto usa el contrato de producción, privado por invitación y sin consumo de cuota de publicación. El modelo federado avanzado continúa detrás de la capacidad de prueba y usa la ruta guiada cuando no está disponible. Puede preparar productos de Showcase y agregar fotos al borrador compatible. Crear o activar ticketing, publicar productos, subir portada pública o publicar el evento exige la ruta protegida correspondiente; no son escrituras autónomas verificadas.'
additions={'finance':[waive],'payment-validate':[waive],'assist-data':[assist,archive,assist_event],'documents':[archive],'events':[event,event_limits,internal_event,internal_cover,external_event],'events-create':[event,event_limits,internal_event,internal_cover,external_event],'profile-public':[qr]}
for a in master['articles']:
 for step in additions.get(a['guide_id'],[]):
  if step not in a['steps']:a['steps'].append(step)
 if a['guide_id']=='finance':add_src(a,'web/js/core/finance-corrections.js','financeCorrectionRoles')
 if a['guide_id']=='assist-data':
  add_src(a,'web/js/ui/assist-fee-void.js','export ')
  add_src(a,'web/js/core/assist-event-draft.js','export function createAssistEventDraft')
 if a['guide_id']=='profile-public':add_src(a,'web/js/ui/qr-reader-center.js','export ')
 if a['guide_id'] in ('events','events-create'):
  add_src(a,'web/js/modules/event-staff-20235.js','export function openEventStaff20235')
  add_src(a,'web/js/modules/event-ops-20235.js','export ')
  add_src(a,'web/js/modules/events.js','export async function renderEvents')
  add_src(a,'web/js/modules/club-event-cover-20235.js','export async function mountClubEventCover20235')
  add_src(a,'web/js/modules/event-professional-participation.js','export ')
 if a['guide_id']=='documents':add_src(a,'web/js/ui/usage-help.js','archive')
for a in web['guides']:
 for step in additions.get(a['id'],[]):
  if step not in a['steps']:a['steps'].append(step)
supp_steps={'supplement-040':[assist],'supplement-20232-007':[waive],'supplement-20232-008':[waive],'supplement-20232-026':[qr],'operational-20232-011':[event],'supplement-042':[archive],'hq-20233-07':[assist]}
for a in supp['articles']:
 for step in supp_steps.get(a['id'],[]):
  if step not in a['steps']:a['steps'].append(step)
 if a['id']=='supplement-040':add_src(a,'web/js/ui/usage-help.js','routeManagementRequest')
 if a['id']=='supplement-20232-026':add_src(a,'web/js/ui/club-card.js','async function readQrCopy')
 if a['id']=='operational-20232-011':add_src(a,'web/js/modules/event-staff-20235.js','export function openEventStaff20235')
# Keep public explanations aligned by exact reviewed title, not fuzzy matches.
by_title={a['title']:a for a in supp['articles']}
for g in web['guides']:
 for x in g.get('explanations',[]):
  a=by_title.get(x['title'])
  if a:
   for k in ['steps','meaning','checks']:x[k]=a[k]
for a in master['articles']+supp['articles']:
 for s in a['sources']:refresh(s)
modules={m['path']:m for m in inventory['modules']};paths=sorted(p.relative_to(root).as_posix() for p in (root/'web/js/modules').glob('*.js'))
for p in paths:
 m=modules.get(p);digest=fp(p);txt=(root/p).read_text()
 if m and m['sha256']==digest:continue
 exports=[{'name':x[1],'line':txt[:x.start()].count('\n')+1} for x in re.finditer(r'\bexport\s+(?:async\s+)?(?:function|const|class|let)\s+(\w+)',txt)]
 modules[p]={'path':p,'sha256':digest,'lines':len(txt.splitlines()),'exports':exports,'repositories':sorted(set(re.findall(r'\brepos\.([A-Za-z0-9_]+)',txt))),'imports':re.findall(r'\bfrom\s*[\'"]([^\'"]+)[\'"]',txt),'guide_ids':m['guide_ids'] if m else ['events'],'review':'source_indexed_not_live_certification'}
inventory['modules']=[modules[p] for p in paths]
for a in inventory['navigation_sources']:a['sha256']=fp(a['path'])
for p,v in [(mp,master),(sp,supp),(wp,web),(ip,inventory)]:save(p,v)
for d in ['dist','android/app/src/main/assets/www']:shutil.copyfile(root/wp,root/d/'assets/guides/usage-help-master-r278.json')
doc=root/'docs/GUIA_MAESTRA_KOMBAX_R278.md';marker='## Finanzas, Assist y equipo por evento · 20235 (cuando esté habilitado)'
prior=doc.read_text().split(marker)[0].rstrip()
for old,new in replacements.items():prior=prior.replace(old,new)
doc.write_text(prior+'\n\n'+marker+'\n\n'+'\n\n'.join([waive,assist,archive,qr,event,event_limits,internal_event,internal_cover,external_event,assist_event])+'\n',encoding='utf-8')
print(f"{len(master['articles'])+len(supp['articles'])} temas revisados; QR, finanzas, equipo y Assist.")
