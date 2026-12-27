"""Append operational cases and refresh reviewed source inventory; preserve curated knowledge."""
from pathlib import Path
import hashlib,json,re,subprocess
root=Path(__file__).resolve().parents[1]
# scope comes from existing guide, not from a new permission.
cases=[
 ('team','Invitación de equipo y seguimiento de entrega','equipo invitar rol correo envío seguimiento pendiente revocar','web/js/modules/admin.js','invitePanel','Una invitación creada sigue pendiente hasta aceptación. El proveedor de correo puede aceptar sin acreditar lectura o entrega al destinatario.','Pide el correo y rol exactos;Revisa invitación pendiente e historial en Equipo;Envía correo solo si se elige expresamente','No reenviar automáticamente ni cambiar roles sin permiso.'),
 ('students','Editar la ficha de un alumno desde Assist','editar alumno nombre apellidos teléfono ficha datos','web/js/core/assist-team-edits.js','club.team.student.edit','El chat puede preparar el cambio de nombre, apellidos o teléfono de una ficha activa del club, no modificar credenciales ni identidad de cuenta.','Identifica al alumno autorizado;Indica campo y valor;Revisa y confirma el cambio;Comprueba el registro actualizado','Correo de acceso, fecha de nacimiento, tutor y cambios de cuenta requieren el flujo protegido.'),
 ('scopes','Asignar alumno a un ámbito de trabajo','asignar ámbito coordinación equipo privacidad','web/js/core/assist-team-edits.js','club.team.scope.assign','Un ámbito organiza el acceso de trabajo del club. No es una autorización global ni convierte automáticamente al alumno en miembro del equipo.','Consulta ámbitos activos;Selecciona alumno y ámbito exactos;Indica si es principal o compartido;Confirma y verifica','No reasignar personas de otro club o ampliar permisos por inferencia.'),
 ('sessions','Programar clases y horarios por conversación','crear clase sesión horario semanal grupo monitor fecha hora','web/js/core/assist-training-event-workflows.js','club.class.create','El asistente prepara una clase puntual o serie según el grupo, fechas y horario; conserva el permiso nativo del responsable.','Indica grupo y fecha;Confirma hora inicial y final;Revisa la programación;Comprueba sesión o serie guardada','No programar fechas pasadas ni duplicar sesiones.'),
 ('attendance','Registrar asistencia con sesión y alumno exactos','asistencia retraso ausencia presente sesión alumno','web/js/core/assist-training-event-workflows.js','club.attendance.record','La asistencia se refiere a una sesión y un alumno válidos; el estado no es una inscripción automática.','Elige la sesión del grupo;Identifica al alumno del grupo;Indica presente, ausente, retraso o ausencia justificada;Confirma estado tras comprobar horario','No pasar lista futura ni para otro grupo.'),
 ('communications','Aviso o cartel como borrador interno','aviso cartel noticia comunicación borrador texto familias monitores','web/js/core/assist-notice-draft.js','createAssistNoticeDraft','El aviso se prepara con título, texto y audiencia. Puede incluir cartel apto para difusión tras consentimiento separado de almacenamiento público.','Introduce título, contenido y destinatarios;Revisa el borrador;Confirma guardado y comprueba su estado','Guardar borrador no publica ni envía; no adjuntar contenido privado a almacenamiento público.'),
 ('social-publish','Borrador privado de Social y edición','social post publicación borrador editar contenido marketing','web/js/core/assist-social-drafts.js','createEditorialDraftController','El texto queda en una colección privada por actor e identidad con revisión de versión. Las fotos en el chat quedan solo en vista local, no se guardan ni publican.','Escribe el borrador;Confirma el guardado;Consulta tus propios borradores;Edita y revisa la versión','No publicar ni enviar automáticamente; no afirmar persistencia de una foto local.'),
 ('archive','Archivar documentos desde la conversación','archiva archivo PDF foto CSV Excel XLSX archivo interno categoría','web/js/core/assist-private-archive.js','createPrivateArchive','Las entidades autorizadas pueden archivar PDF, imágenes, CSV y XLSX en su almacenamiento privado, después de seleccionar categoría y confirmar los archivos.','Adjunta hasta cinco archivos;Indica categoría del archivo;Revisa el listado y confirma;Comprueba guardado en cada ficha','Al fallar una subida no repetir automáticamente; revisar pendientes. XLS antiguo requiere conversión.'),
 ('finance-report','Tesorería y operaciones internas verificables','tesorería saldo presupuesto gasto conciliación pagos recibos informes','web/js/core/assist-finance-audit.js','assistFinanceAuditIntent','El asistente distingue ingresos cobrados, gastos pagados, cargos pendientes y presupuesto. El saldo contable no es saldo bancario confirmado.','Consulta el periodo y fuente;Revisa registros y cifras;Para gasto, presupuesto o conciliación, confirma evidencia y registro exactos;Descarga informe o recibo emitido si corresponde','No transferir dinero ni presentar un borrador de factura como documento fiscal.'),
 ('events-create','Evento interno y propuesta de inscripción desde el chat','crear evento interno inscripción federada competidor evento','web/js/core/assist-training-event-workflows.js','club.event.internal.create','El evento interno queda como borrador privado. La propuesta de inscripción federada queda pendiente de confirmación del competidor.','Indica datos del evento y confirma borrador;Para inscripción, selecciona evento y licencia candidata;Confirma peso y propuesta;Comprueba estado pendiente','No publicar o cobrar y no confundir propuesta con inscripción confirmada.'),
 ('events','Grupos de organización y consultas por evento','grupo equipo participantes asistentes chat evento consultas evento organización','web/js/modules/event-workspace-entry-20233.js','mountEventWorkspaceEntry','Los grupos privados de organización, equipo, competidores y cobros se separan de las consultas públicas del evento, que requieren acceso aceptado y opt-in.','Desde Mis eventos abre Centro del evento o ficha;El organizador elegible activa los grupos si están habilitados;Gestiona cada grupo y sus miembros;El asistente puede usar la consulta pública desde ficha y Mensajería','Las invitaciones no dan acceso sin aceptación; no exponer grupos de trabajo a espectadores.'),
 ('showcase-explore','Consulta de producto y cesta actualizada','showcase producto preguntar información vendedor chat cesta carrito stock variante precio','web/js/core/showcase-cart-readiness.js','export','El chat enlazado desde la ficha abre el hilo verificado; la cesta revisa disponibilidad, vendedor, variante, precio y activación antes de comprar.','Abre la ficha del producto y solicita información;Continúa el hilo desde Showcase o Mensajería;Comprueba disponibilidad y precio de la cesta;Confirma compra solo donde venta está habilitada','Producto de escaparate permite consulta, no compra; demo no contacta a vendedores reales.'),
 ('profile-federation','Registro de licencia interna y trámites oficiales','licencia interna federación carnet validación registro club temporada','web/js/ui/assist-credential-workflows.js','credentialDialogueAdapter','La licencia interna se prepara con nombre exacto de titular autorizado, disciplina, temporada y vigencia. No es una licencia federativa oficial.','Identifica titular y datos;Revisa y confirma registro privado;Comprueba resultado;Para carnet o aprobación oficial sigue la ruta protegida indicada','No omitir la aprobación de Federación u Owner cuando corresponda.')]

def load(p): return json.loads((root/p).read_text())
def save(p,d): (root/p).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
def fp(path):return hashlib.sha256((root/path).read_bytes().replace(b'\r\n',b'\n')).hexdigest()
sp='supabase/functions/_shared/usage-help-supplements-r278.json';wp='web/assets/guides/usage-help-master-r278.json';mp='supabase/functions/_shared/usage-help-master-r278.json';ip='docs/AUDITORIA_MODULOS_R278.json'
supp=load(sp);web=load(wp);master=load(mp);inventory=load(ip);valid={g['id'] for g in web['guides']};new=[]
for i,(gid,title,keywords,path,anchor,meaning,steps,check) in enumerate(cases,1):
 assert gid in valid and (root/path).is_file();txt=(root/path).read_text();assert anchor in txt,(title,anchor)
 new.append({'id':f'operational-20232-{i:03}','guide_id':gid,'title':title,'keywords':keywords,'meaning':meaning,'steps':steps.split(';'),'checks':[check],'sources':[{'path':path,'line':txt[:txt.index(anchor)].count('\n')+1,'sha256':fp(path)}],'review_status':'source_reviewed'})
prior=[x for x in supp['articles'] if not x['id'].startswith('operational-20232-')];supp['articles']=prior+new
for g in web['guides']:
 matches=[x for x in new if x['guide_id']==g['id']]
 for a in matches:
  if a['keywords'] not in g['keywords']:g['keywords']+=' '+a['keywords']
 titles={x['title'] for x in matches}
 g['explanations']=[a for a in g.get('explanations',[]) if a['title'] not in titles]+[{k:x[k] for k in ('title','keywords','meaning','steps','checks')} for x in matches]
for d in [master,supp]:
 for a in d['articles']:
  for source in a['sources']:
   p=source['path'];before=source['sha256'];after=fp(p)
   if before!=after:
    old=subprocess.run(['git','show','f8dca6ec:'+p],cwd=root,text=True,capture_output=True).stdout.splitlines();now=(root/p).read_text().splitlines();i=source['line']-1
    if i<len(old) and old[i].strip() and old[i] in now:source['line']=now.index(old[i])+1
    else:source['line']=min(source['line'],len(now))
    source['sha256']=after
modules={m['path']:m for m in inventory['modules']};paths=sorted(str(p.relative_to(root)) for p in (root/'web/js/modules').glob('*.js'))
for p in paths:
 txt=(root/p).read_text();digest=fp(p);m=modules.get(p)
 if m and m['sha256']==digest:continue
 exports=[]
 for match in re.finditer(r'\bexport\s+(?:async\s+)?(?:function|const|class|let)\s+(\w+)',txt):exports.append({'name':match[1],'line':txt[:match.start()].count('\n')+1})
 modules[p]={'path':p,'sha256':digest,'lines':len(txt.splitlines()),'exports':exports,'repositories':sorted(set(re.findall(r'\brepos\.([A-Za-z0-9_]+)',txt))),'imports':re.findall(r'\bfrom\s*[\'\"]([^\'\"]+)[\'\"]',txt),'guide_ids':m['guide_ids'] if m else ['events'],'review':'source_indexed_not_live_certification'}
inventory['modules']=[modules[p] for p in paths]
for a in inventory['navigation_sources']:a['sha256']=fp(a['path'])
for p,d in [(sp,supp),(wp,web),(mp,master),(ip,inventory)]:save(p,d)
doc=root/'docs/GUIA_MAESTRA_KOMBAX_R278.md';marker='## Casos operativos de la revisión acumulativa 20232';base=doc.read_text().split(marker)[0].rstrip();lines=['',marker,'','Rutas y límites del candidato, sujetos a validación y autorización de producción.']
for a in new:lines+=['','### '+a['title'],'',a['meaning'],'']+[f'{i+1}. {v}' for i,v in enumerate(a['steps'])]+['','Comprobación: '+a['checks'][0],'','Fuente: '+a['sources'][0]['path']+'.']
doc.write_text(base+'\n'+'\n'.join(lines)+'\n');print(f'{len(prior)} previos preservados, {len(new)} nuevos, {len(master["articles"])+len(supp["articles"])} temas.')
