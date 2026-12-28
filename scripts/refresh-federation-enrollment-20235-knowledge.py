"""Refresh exact reviewed guide anchors for the final 20235 additive work."""
from pathlib import Path
import difflib, hashlib, json, re, shutil, subprocess
root=Path(__file__).resolve().parents[1]
base='a34bd4c91293ff5bb9874bec468a0e4c44e6f727'
def read(p):return json.loads((root/p).read_text(encoding='utf-8'))
def save(p,v):(root/p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def fp(p):return hashlib.sha256((root/p).read_bytes().replace(b'\r\n',b'\n')).hexdigest()
def add_source(a,p,needle):
 txt=(root/p).read_text();i=txt.index(needle);a['sources']=[s for s in a['sources'] if s['path']!=p]+[dict(path=p,line=txt[:i].count('\n')+1,sha256=fp(p))]
def refresh(s):
 p=s['path'];h=fp(p)
 if h==s['sha256']:return
 old=subprocess.run(['git','show',base+':'+p],cwd=root,text=True,capture_output=True)
 now=(root/p).read_text().splitlines();i=max(0,s['line']-1);j=min(i,len(now)-1)
 if old.returncode==0:
  lines=old.stdout.splitlines();i=min(i,len(lines)-1);needle=lines[i]
  if needle.strip() and now.count(needle)==1:j=now.index(needle)
  else:
   for tag,a,b,c,d in difflib.SequenceMatcher(None,lines,now,autojunk=False).get_opcodes():
    if a<=i<b:j=c+(i-a) if tag=='equal' else c+min(i-a,max(0,d-c-1));break
 s.update(line=max(1,min(j+1,len(now))),sha256=h)
mp='supabase/functions/_shared/usage-help-master-r278.json';sp='supabase/functions/_shared/usage-help-supplements-r278.json';wp='web/assets/guides/usage-help-master-r278.json';ip='docs/AUDITORIA_MODULOS_R278.json'
master,supp,web,inventory=map(read,[mp,sp,wp,ip])
fed='En Mi Club → Mis federaciones, Dirección o Secretaría dispone de Subir archivos para carnets, licencias y certificados: PDF con texto o JPG/PNG/WEBP, hasta cinco archivos, 10 MB por archivo. Assist propone tipo y ficha sin duplicar alumnos; ante homónimos o dudas selecciona la ficha exacta y confirma Guardar en expediente. Los escaneos o imágenes requieren el análisis autorizado si hay créditos disponibles; si no, vincula manualmente. El documento se archiva de forma privada y se puede consultar desde Personas → Documentos federativos. No valida licencias ni comparte datos con la federación.'
ficha='La ficha deportiva pública es distinta del carnet privado del club y Sport ID. Dirección/Secretaría puede preparar un borrador privado de un adulto aun sin cuenta vinculada, y editar el mismo borrador al vincular correctamente la ficha existente. La publicación en Descubrir exige una identidad Competidor adulta verificada, vínculo activo, datos deportivos y autorización documental vigente; no se repite una autorización válida. Si falta un requisito, verá el siguiente paso; no se publican datos de menores ni se duplica la ficha.'
inscripcion='En Personas → Nuevo alumno, crea la ficha habitual y, si lo deseas, prepara la Hoja de inscripción. También puedes abrirla desde una ficha existente (incluida una alta por Assist). Personal autorizado del club revisa el título editable, datos, logo, cuota, condiciones y protección de datos; facilita el enlace privado de firma al alumno adulto o al representante de un menor. La autorización de imagen interna o pública es opcional, diferenciada y no activa una publicación; se puede firmar en el móvil con el dedo sin cuenta adicional. Es firma electrónica simple, no cualificada, con comprobación presencial de identidad por el club. El registro queda ligado a la misma ficha; abre el PDF firmado para guardarlo/descargarlo desde Personas o Archivo documental.'
adds={'students':[ficha,inscripcion,fed],'enrollments':[inscripcion],'documents':[fed,inscripcion],'assist-data':[fed,inscripcion],'profile-federation':[fed],'profile-public':[ficha]}
anchors={'students':[('web/js/modules/sport-card-organizations.js','export async function openClubFighterDrafts'),('web/js/modules/enrollment-sheet-admin.js','export const enrollmentSheetAllowed'),('web/js/modules/federation-document-intake.js','export function openFederationMemberFiles')], 'enrollments':[('web/js/modules/enrollment-sheet-admin.js','export const enrollmentSheetAllowed')],'documents':[('web/js/modules/federation-document-intake.js','export function federationDocumentPanel'),('web/js/modules/enrollment-sheet-admin.js','export async function mountEnrollmentSheetArchive')],'assist-data':[('web/js/core/federation-document-intake.js','export function suggestFederationDocument'),('web/js/modules/enrollment-sheet-admin.js','export const enrollmentSheetAllowed')],'profile-federation':[('web/js/modules/federation-document-intake.js','export function federationDocumentPanel')],'profile-public':[('web/js/modules/sport-card-organizations.js','export async function openClubFighterPublication')]}
for a in master['articles']:
 for step in adds.get(a['guide_id'],[]):
  if step not in a['steps']:a['steps'].append(step)
 for p,n in anchors.get(a['guide_id'],[]):add_source(a,p,n)
for a in web['guides']:
 for step in adds.get(a['id'],[]):
  if step not in a['steps']:a['steps'].append(step)
case_steps={'supplement-20232-004':[inscripcion],'supplement-20232-015':[fed],'supplement-20232-027':[ficha],'operational-20232-002':[inscripcion],'supplement-036':[fed]}
for a in supp['articles']:
 for step in case_steps.get(a['id'],[]):
  if step not in a['steps']:a['steps'].append(step)
 if a['id'] in case_steps:
  for p,n in anchors.get(a['guide_id'],[]):add_source(a,p,n)
# New specialized articles are retrieved directly by the conversation engine;
# master guidance alone is not part of the selected operational steps.
specials=[
 ('final-20235-enrollment','enrollments','Hoja de inscripción y firma manuscrita en el móvil','hoja inscripción documento pdf matrícula firma digital manuscrita móvil tutor padres protección imagen título logo cuota','Prepara y firma una hoja de inscripción de la misma ficha; no es una firma cualificada.',inscripcion,['El firmante acepta condiciones y decide uso de imagen separado.', 'El vínculo privado caduca; comprobar y entregar presencialmente.'],anchors['enrollments']),
 ('final-20235-federation-files','documents','Subir archivos de carnets federativos con Assist','subir archivos carnets federación federativos licencia documentos certificado Assist vincular alumno miembro OCR escaneo fotos','Asocia los documentos al expediente exacto del miembro, sin emitir ni validar licencias.',fed,['Revisar el alumno y tipo antes de guardar.','No compartir datos con la federación; lectura de escaneo condicionada a créditos y permiso.'],anchors['documents'][:1]),
 ('final-20235-fighter-draft','students','Ficha deportiva de alumno de club sin cuenta vinculada','ficha deportiva carnet deportivo club peleador competidor alumno sin cuenta vincular borrador publicar Descubrir error','Prepara un borrador privado y mantiene el historial al vincular al alumno; publicación solo si cumple requisitos.',ficha,['No confundir con carnet privado ni Sport ID.','No publicar menores ni saltarse requisitos de identidad o autorización.'],anchors['students'][:1]),
]
for id,gid,title,keywords,meaning,step,checks,refs in specials:
 a={'id':id,'guide_id':gid,'title':title,'keywords':keywords,'meaning':meaning,'steps':[step],'checks':checks,'sources':[],'review_status':'source_reviewed'}
 for p,n in refs:add_source(a,p,n)
 supp['articles']=[x for x in supp['articles'] if x['id']!=id]+[a]
 guide=next(x for x in web['guides'] if x['id']==gid)
 explanations=guide.setdefault('explanations',[])
 guide['explanations']=[x for x in explanations if x.get('title')!=title]+[{'title':title,'meaning':meaning,'steps':[step],'checks':checks}]
by_title={a['title']:a for a in supp['articles']}
for g in web['guides']:
 for x in g.get('explanations',[]):
  a=by_title.get(x['title'])
  if a:
   for k in ['steps','meaning','checks']:x[k]=a[k]
for a in master['articles']+supp['articles']:
 for s in a['sources']:refresh(s)
modules={m['path']:m for m in inventory['modules']};paths=sorted(p.relative_to(root).as_posix() for p in (root/'web/js/modules').glob('*.js'))
new_ids={'web/js/modules/enrollment-sheet-admin.js':['students','enrollments','documents'],'web/js/modules/enrollment-sheet-guest.js':['enrollments'],'web/js/modules/federation-document-intake.js':['profile-federation','students','documents','assist-data']}
for p in paths:
 m=modules.get(p);digest=fp(p);txt=(root/p).read_text()
 if m and m['sha256']==digest:continue
 exports=[{'name':x[1],'line':txt[:x.start()].count('\n')+1} for x in re.finditer(r'\bexport\s+(?:async\s+)?(?:function|const|class|let)\s+(\w+)',txt)]
 modules[p]={'path':p,'sha256':digest,'lines':len(txt.splitlines()),'exports':exports,'repositories':sorted(set(re.findall(r'\brepos\.([A-Za-z0-9_]+)',txt))),'imports':re.findall(r'\bfrom\s*[\'\"]([^\'\"]+)[\'\"]',txt),'guide_ids':m['guide_ids'] if m else new_ids.get(p,['students']),'review':'source_indexed_not_live_certification'}
inventory['modules']=[modules[p] for p in paths]
for a in inventory['navigation_sources']:a['sha256']=fp(a['path'])
for p,v in [(mp,master),(sp,supp),(wp,web),(ip,inventory)]:save(p,v)
for d in ['dist','android/app/src/main/assets/www']:shutil.copyfile(root/wp,root/d/'assets/guides/usage-help-master-r278.json')
doc=root/'docs/GUIA_MAESTRA_KOMBAX_R278.md';marker='## Documentos federativos, ficha deportiva y hoja de inscripción · 20235'
prior=doc.read_text().split(marker)[0].rstrip()
doc.write_text(prior+'\n\n'+marker+'\n\n'+'\n\n'.join([fed,ficha,inscripcion])+'\n',encoding='utf-8')
print(f"{len(master['articles'])+len(supp['articles'])} temas revisados; carnets, archivos federativos y hoja de inscripción.")
