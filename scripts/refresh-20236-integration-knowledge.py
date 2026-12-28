"""Review real 20236 module guide routes and refresh only verified source anchors."""
from pathlib import Path
import difflib,hashlib,json,re,shutil,subprocess
root=Path(__file__).resolve().parents[1]
mp='supabase/functions/_shared/usage-help-master-r278.json';sp='supabase/functions/_shared/usage-help-supplements-r278.json';wp='web/assets/guides/usage-help-master-r278.json';ip='docs/AUDITORIA_MODULOS_R278.json'
def read(p):return json.loads((root/p).read_text(encoding='utf-8'))
def save(p,v):(root/p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(data):return hashlib.sha256(data.replace(b'\r\n',b'\n')).hexdigest()
def fp(p):return sha((root/p).read_bytes())
def add_source(a,p,needle):
 txt=(root/p).read_text();i=txt.index(needle);a['sources']=[s for s in a['sources'] if s['path']!=p]+[dict(path=p,line=txt[:i].count('\n')+1,sha256=fp(p))]
source_cache={}
def previous(p,h):
 key=(p,h)
 if key not in source_cache:
  commits=subprocess.check_output(['git','log','--format=%H','--',p],cwd=root,text=True).splitlines()
  for commit in commits:
   old=subprocess.run(['git','show',commit+':'+p],cwd=root,capture_output=True)
   if old.returncode==0 and sha(old.stdout)==h:
    source_cache[key]=old.stdout.decode('utf-8').splitlines();break
  else:raise RuntimeError('No matching exact reviewed source '+p+' '+h)
 return source_cache[key]
def refresh(s):
 p=s['path'];h=fp(p)
 if h==s['sha256']:return
 old=previous(p,s['sha256']);now=(root/p).read_text().splitlines();i=max(0,min(s['line']-1,len(old)-1));j=min(i,len(now)-1);needle=old[i]
 if needle.strip() and now.count(needle)==1:j=now.index(needle)
 else:
  for tag,a,b,c,d in difflib.SequenceMatcher(None,old,now,autojunk=False).get_opcodes():
   if a<=i<b:j=c+(i-a) if tag=='equal' else c+min(i-a,max(0,d-c-1));break
 s.update(line=max(1,min(j+1,len(now))),sha256=h)
master,supp,web,inventory=map(read,[mp,sp,wp,ip])
classes='Si está habilitada Clase personalizada, en Mi Club → Entrenamiento → Clases → Crear clase, elige Personalizada. No requiere grupo: programa fecha/hora y de uno a doce ejercicios (comba, burpees, correr o uno propio) con duración, rondas, repeticiones e intensidad opcionales. Gestor, secretaría o coordinación pueden guardar sin monitor y asignarlo más tarde. Un monitor activo puede crear sus clases independientes propias, con su identidad fija; las asignadas por otro gestor se consultan según permiso. Puedes asociar un grupo real voluntariamente, preservando la sesión canónica. Sin grupo, es una agenda independiente, no crea matrículas, alumnos, reservas ni asistencias. Las clases normales y semanales siguen intactas. Si no aparece Personalizada, no está habilitada.'
plan='Cuando Clase personalizada esté habilitada, abre Ver plan en una sesión existente; si pertenece a un grupo, el mismo detalle aparece en Asistencia o Mis clases / Horarios para el miembro de ese grupo. La clase independiente se consulta, edita o cancela desde la agenda del personal autorizado; no crea grupo ni asistencia. El plan de ejercicios no modifica por sí mismo la asistencia, la reserva o el horario.'
nutMember='Cuando esté habilitado Mi alimentación y nutrición, un alumno adulto en su propia ficha puede abrirlo desde Mi perfil, y un Competidor adulto desde sus accesos de actividad. Es un diario privado y voluntario con consentimiento específico: alimentos y cantidades, actividad, duración, intensidad, peso personal autodeclarado y objetivos personales de registro. No prescribe dietas, métodos de pérdida de peso ni indicaciones médicas. La preparación deportiva exacta tiene su propio acceso si está vinculada; distingue peso personal de pesajes de competición y asistencia. Si no aparece la opción, no está habilitada.'
nutReport='Con el diario privado habilitado, selecciona un periodo de hasta 62 días y genera el informe A4 resumido o detallado, con calendario, gráficos descriptivos y tabla de datos registrados. Las cifras dependen únicamente de registros autorizados, no son recomendaciones médicas. El entrenador no recibe acceso automáticamente: el deportista adulto decide el permiso específico, periodo y revocación; la concesión tiene caducidad de 14 días. Los objetivos privados y las evidencias originales no se incluyen en el informe compartido. El monitor solo consulta el informe de un alumno autorizado desde Mis alumnos; una copia ya descargada no se puede retirar a distancia.'
interactive='En Informe de nutrición, el calendario permite seleccionar un día para filtrar los registros de la tabla y resaltar ese mismo día en el gráfico. Puedes volver a mostrar el periodo completo, seleccionar una fuente de datos autorizada y revisar los registros paginados. El PDF se genera del periodo autorizado completo, no del filtro temporal de la vista. Si el permiso se revoca al consultar el informe de un deportista, se invalida la vista. No confundir los datos indicados por el usuario con recomendaciones de tratamiento.'
reuse='Cuando la nueva emisión desde inscripción firmada esté habilitada, abre Mi Club → Personas → ficha privada del alumno → Carnet privado del club. Si la matrícula contiene el alcance vigente de carnet, impresión y QR, verás «Crear carnet desde inscripción firmada». No hace falta pedir otra autorización para ese mismo alcance. Se guardará con un identificador automático; el QR privado se genera para un miembro vinculado elegible. No es obligatorio elegir grupo ni foto. Solo usa o sustituye una foto si existe autorización de imagen separada vigente; si falta, guarda sin foto y consulta únicamente el alcance faltante. Una matrícula anterior no amplía automáticamente los permisos y conserva su validez anterior. La revocación sigue disponible y nunca se publica este carnet.'
adds={'sessions':[classes],'attendance':[plan],'member-schedule':[plan],'member-profile':[nutMember,nutReport,interactive],'profile-public':[nutMember,nutReport,interactive],'tracking':[nutReport,interactive],'assist-data':['Cuando Clases personalizadas esté habilitado y tengas permiso, Assist puede preparar por chat el nombre, fecha, inicio, fin y ejercicios, elegir grupo o monitor opcionales del club y guardar tras tu confirmación y lectura de vuelta. No puede consultar ni modificar un diario de nutrición privado; no adjuntes información sanitaria o peso personal a la consulta de ayuda.']}
anchors={'sessions':[('web/js/ui/custom-class.js','export function openCustomClass({')],'attendance':[('web/js/ui/custom-class.js','export function openCustomClassDetail')],'member-schedule':[('web/js/ui/custom-class.js','export const customClassViewButton')],'member-profile':[('web/js/modules/nutrition-20236.js','export async function openNutritionDiary')],'profile-public':[('web/js/modules/nutrition-20236.js','export async function openNutritionDiary')],'tracking':[('web/js/modules/nutrition-20236.js','export async function openNutritionCoachReports')],'assist-data':[('web/js/ui/custom-class.js','export function openCustomClass({'),('web/js/modules/nutrition-20236.js','export async function openNutritionDiary')]}
for gid in ['member-profile','profile-public','tracking']: anchors[gid].append(('web/js/modules/nutrition-report-explorer.js','export function mountNutritionReportExplorer'))
for a in master['articles']:
 gid=a['guide_id']
 for step in adds.get(gid,[]):
  if step not in a['steps']:a['steps'].append(step)
 for p,n in anchors.get(gid,[]):add_source(a,p,n)
for a in web['guides']:
 for step in adds.get(a['id'],[]):
  if step not in a['steps']:a['steps'].append(step)
specials=[
 ('review-20236-custom-class','sessions','Clase personalizada: ejercicios, duración y rondas','clase personalizada circuito ejercicio comba burpees correr duración rondas repeticiones intensidad', 'Agenda independiente o por grupo con plan de ejercicios, solo con capacidad habilitada.',[classes,plan],['Grupo y monitor son opcionales; si se eligen deben corresponder al propio club y al permiso activo.','No se duplican matrícula, asistencia ni series semanales.'],anchors['sessions']),
 ('review-20236-nutrition-member','member-profile','Mi alimentación y nutrición privada de alumno adulto','nutrición alimentación dieta diario peso personal alimentos cantidad actividad objetivo informe calendario', 'Diario voluntario personal privado, no consejo médico; solo con capacidad habilitada.',[nutMember,nutReport,interactive],['No se publican registros personales ni de menores.','La consulta de ayuda no puede leer ni modificar tus registros.'],anchors['member-profile']),
 ('review-20236-nutrition-competitor','profile-public','Mi alimentación y nutrición del Competidor adulto','competidor nutrición alimentación peso personal diario calendario ejercicio informe privado preparación', 'Diario privado distinto de la ficha deportiva pública, solo para el titular adulto elegible y con capacidad habilitada.',[nutMember,nutReport,interactive],['Verifica identidad Competidor propia; otros perfiles no adquieren acceso.','Los pesajes de competición son una fuente separada, no objetivo de pérdida de peso.'],anchors['profile-public']),
 ('review-20236-nutrition-coach','tracking','Informe privado de nutrición del alumno autorizado al entrenador','monitor entrenador informe privado nutrición alimentación alumno permiso concesión revocar informe pdf periodo', 'Acceso de lectura expresamente concedido, no potestad general del club ni del entrenador.',[nutReport,interactive],['Si no hay concesión vigente específica, no puedes consultar su diario ni el informe.','No se comparte el objetivo personal, ni se prescriben dietas.'],anchors['tracking'])]
for aid,gid,title,keywords,meaning,steps,checks,refs in specials:
 a={'id':aid,'guide_id':gid,'title':title,'keywords':keywords,'meaning':meaning,'steps':steps,'checks':checks,'sources':[],'review_status':'source_reviewed'}
 for p,n in refs:add_source(a,p,n)
 supp['articles']=[x for x in supp['articles'] if x['id']!=aid]+[a]
 guide=next(x for x in web['guides'] if x['id']==gid)
 explanations=guide.setdefault('explanations',[])
 guide['explanations']=[x for x in explanations if x.get('title')!=title]+[{'title':title,'meaning':meaning,'steps':steps,'checks':checks}]
for a in supp['articles']:
 if a['id'] in ['final-20235-enrollment','supplement-20232-026']:
  if reuse not in a['steps']:a['steps'].append(reuse)
  add_source(a,'web/js/ui/club-card.js','issue-signed-enrollment')
# Existing sports-card guide: new history is conditional until both release gates open.
for a in supp['articles']:
 if a['id']=='final-20235-fighter-draft':
  a['steps']=[('Cuando la edición de historial esté habilitada, '+x[0].lower()+x[1:]) if x.startswith('Desde la ficha deportiva ya creada, Récord') else x for x in a['steps']]
  add_source(a,'web/js/modules/sport-record-editor.js','export async function openSportRecordEditor')
enrollmentAssist='En Assist, pide preparar una hoja de inscripción de un alumno existente. El chat precarga la ficha, título, cuota y condiciones y muestra el editor privado. Si está habilitado Guardar pendiente de firma, puedes guardar y previsualizar el PDF borrador sin firmar. Para abrir después la firma se confirma presencialmente la identidad/representación; el propio alumno adulto o tutor debe firmar y elegir las autorizaciones. Assist no firma ni selecciona consentimientos.'
federationAssist='En Subir archivos de Mis federaciones, Assist abre dentro del mismo chat: puedes revisar y adjuntar PDF o imágenes, proponer la ficha exacta y confirmar archivo privado. Las tablas CSV/XLSX se previsualizan localmente hasta 100 filas visibles por hoja; no se archiva ni importa automáticamente la tabla ni el archivo de origen. Se conserva la revisión manual de homónimos y el permiso/crédito de análisis de escaneos. No se comparten documentos automáticamente por archivarlos.'
for a in supp['articles']:
 if a['id']=='final-20235-enrollment':
  if enrollmentAssist not in a['steps']:a['steps'].append(enrollmentAssist)
  add_source(a,'web/js/modules/enrollment-sheet-admin.js','export async function openEnrollmentSheet')
 if a['id']=='final-20235-federation-files':
  if federationAssist not in a['steps']:a['steps'].append(federationAssist)
  add_source(a,'web/js/ui/usage-help.js','async function openFederationFilesInAssist')
 if a['id']=='review-20236-custom-class':
  if adds['assist-data'][0] not in a['steps']:a['steps'].append(adds['assist-data'][0])
  add_source(a,'web/js/core/assist-custom-class.js','export function createAssistCustomClass')
share='Si el intercambio federativo privado está habilitado, Dirección o Secretaría puede solicitar acceso a un documento exacto del expediente de un socio adulto vinculado, para revisión de licencia con una federación de afiliación bilateral vigente. El titular revisa ese documento y acepta ese destinatario y finalidad concretos; después el club confirma el acceso. La federación autorizada ve solo ese documento, no el expediente ni el censo del club. El acceso habilitado dura hasta 30 días y puede revocarse antes; no es prueba de envío ni de descarga. No hay enlace público permanente. Las copias ya descargadas no se pueden retirar a distancia. No aplica a menores ni a fichas sin cuenta vinculada.'
for a in supp['articles']:
 if a['id']=='final-20235-federation-files':
  a['steps']=[x.replace('No valida licencias ni comparte datos con la federación.','No valida licencias ni comparte datos automáticamente con la federación.').replace('No se envían documentos a federación desde este flujo.','No se comparten documentos automáticamente por archivarlos.') for x in a['steps']]
  a['checks']=[x.replace('No compartir datos con la federación; lectura de escaneo condicionada a créditos y permiso.','No compartir datos sin concesión específica vigente; lectura de escaneo condicionada a créditos y permiso.') for x in a['checks']]
  if share not in a['steps']:a['steps'].append(share)
  a['steps']=list(dict.fromkeys(a['steps']))
  add_source(a,'web/js/modules/federation-document-share.js','export function mountFederationShare')
creditCounter='En el chat de una cuenta autenticada, el contador de créditos consulta el saldo real del espacio activo. Si no se puede recuperar, indica que no está disponible; no simula saldo. Puedes abrir el detalle para revisar permiso y revocarlo. Escribe la petición en lenguaje natural; Assist pregunta lo que falta y prepara la acción sin repetir carteles de modo o de consumo en cada turno. El uso de créditos de gestión exige autorización válida del espacio; la revisión y confirmación de las acciones, y los permisos específicos de análisis o transferencia de archivos, se mantienen. La consulta gratuita sin IA no cobra créditos.'
for a in supp['articles']:
 if a['id']=='supplement-040':
  a['steps']=[x.replace('Selecciona una tarea según la identidad y el rol activo; una instrucción inequívoca puede abrir la propuesta. Revisa los datos antes de confirmar.','Escribe tu petición según la identidad y el rol activo; una instrucción inequívoca puede abrir la propuesta. Revisa los datos antes de confirmar.') for x in a['steps']]
  if creditCounter not in a['steps']:a['steps'].append(creditCounter)
  add_source(a,'web/js/ui/usage-help.js','function quotaLine()')
 if a['id']=='final-20235-federation-files':
  preview='Revisa el contenido privado original en la vista verificable de PDF completo e imagen válida antes de aceptar la concesión. Si no se puede renderizar el documento o está dañado, no autorices su acceso desde esa vista.'
  if preview not in a['steps']:a['steps'].append(preview)
pending='Cuando esté habilitado Guardar pendiente de firma, el documento queda en la ficha original sin firma, consentimiento ni enlace emitido. Retómalo desde Personas → Más acciones → Hoja de inscripción, Archivo → Inscripciones y documentos pendientes, o el mismo formulario de Assist, sin reintroducir datos. Puedes previsualizar/imprimir el PDF claramente marcado como borrador; para Abrir para firmar, el gestor verifica presencialmente identidad/representación y crea un nuevo enlace de uso único de 20 minutos. Se conserva ID, snapshot y preparación original; el enlace anterior queda inválido. El adulto/tutor revisa el documento y elige autorizaciones y firma por sí mismo. Un pendiente no habilita foto/carnet ni publicación. Un nuevo documento es una acción explícita que reemplaza el pendiente previo.'
for a in supp['articles']:
 if a['id']=='final-20235-enrollment':
  a['steps']=[x.replace('En Assist, pide preparar una hoja de inscripción de un alumno existente. El chat precarga la ficha, título, cuota y condiciones, muestra el editor privado y permite ver el PDF de la hoja pendiente tras confirmar presencialmente la identidad. El propio alumno adulto o tutor debe firmar y elegir las autorizaciones; Assist no firma ni selecciona consentimientos.','En Assist, pide preparar una hoja de inscripción de un alumno existente. El chat precarga la ficha, título, cuota y condiciones y muestra el editor privado. Si está habilitado Guardar pendiente de firma, puedes guardar y previsualizar el PDF borrador sin firmar. Para abrir después la firma se confirma presencialmente la identidad/representación; el propio alumno adulto o tutor debe firmar y elegir las autorizaciones. Assist no firma ni selecciona consentimientos.') for x in a['steps']]
  if pending not in a['steps']:a['steps'].append(pending)
  a['steps']=list(dict.fromkeys(a['steps']))
  add_source(a,'web/js/modules/enrollment-sheet-admin.js','export async function openEnrollmentSheet')
  add_source(a,'web/js/core/enrollment-sheet.js','export const newSigningToken')
by_title={a['title']:a for a in supp['articles']}
for g in web['guides']:
 for x in g.get('explanations',[]):
  a=by_title.get(x['title'])
  if a:
   for k in ['steps','meaning','checks']:x[k]=a[k]
for a in master['articles']+supp['articles']:
 for s in a['sources']:refresh(s)
modules={m['path']:m for m in inventory['modules']};paths=sorted(p.relative_to(root).as_posix() for p in (root/'web/js/modules').glob('*.js'))
new_ids={'web/js/modules/nutrition-20236.js':['member-profile','profile-public','tracking'],'web/js/modules/nutrition-report-explorer.js':['member-profile','profile-public','tracking'],'web/js/modules/federation-document-share.js':['documents','profile-federation','member-profile']}
for p in paths:
 m=modules.get(p);digest=fp(p);txt=(root/p).read_text()
 if m and m['sha256']==digest:continue
 exports=[{'name':x[1],'line':txt[:x.start()].count('\n')+1} for x in re.finditer(r'\bexport\s+(?:async\s+)?(?:function|const|class|let)\s+(\w+)',txt)]
 modules[p]={'path':p,'sha256':digest,'lines':len(txt.splitlines()),'exports':exports,'repositories':sorted(set(re.findall(r'\brepos\.([A-Za-z0-9_]+)',txt))),'imports':re.findall(r'\bfrom\s*[\'\"]([^\'\"]+)[\'\"]',txt),'guide_ids':m['guide_ids'] if m else new_ids.get(p,['students']),'review':'source_indexed_not_live_certification'}
inventory['modules']=[modules[p] for p in paths]
for a in inventory['navigation_sources']:a['sha256']=fp(a['path'])
for p,v in [(mp,master),(sp,supp),(wp,web),(ip,inventory)]:save(p,v)
for d in ['dist','android/app/src/main/assets/www']:shutil.copyfile(root/wp,root/d/'assets/guides/usage-help-master-r278.json')
print(f"{len(master['articles'])+len(supp['articles'])} temas revisados; clases personalizadas, nutrición privada y fuentes exactas.")
