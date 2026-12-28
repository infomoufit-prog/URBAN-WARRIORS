"""Preserve all reviewed cases and refresh traceable sources after HQ regression."""
from pathlib import Path
import difflib, hashlib, json, re, subprocess
root=Path(__file__).resolve().parents[1]
base='34b39a055dbf2bd6a17177cbd1855c8c77865ef4'
def load(p): return json.loads((root/p).read_text(encoding='utf-8'))
def save(p,v): (root/p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def fp(p): return hashlib.sha256((root/p).read_bytes().replace(b'\r\n',b'\n')).hexdigest()
def source(path,anchor):
    text=(root/path).read_text(); assert anchor in text,(path,anchor)
    return {'path':path,'line':text[:text.index(anchor)].count('\n')+1,'sha256':fp(path)}
cases=[
 ('events-create','Límite mensual de publicaciones de eventos','cuota publicación evento plan borrador fecha','web/js/core/event-model-rpc.js','definitivePublicationErrors','El rechazo por límite mensual o por falta de plan no elimina el borrador ni se confunde con un error de red.','Abre Mis eventos y Gestionar evento;Si aparece límite revisa Plan y servicios u Owner;Selecciona Borrador y guarda;Comprueba fecha actualizada antes de publicar','No alterar la cuota ni insistir automáticamente tras un resultado incierto.'),
 ('social-publish','Publicación privada visible a su club','social solo mi club audiencia privada feed no aparece','web/js/modules/kombax-social.js','ensureAudienceReadable','Solo mi club muestra el contenido mediante el lector autorizado de contexto exacto. Si ese lector no está disponible, se bloquea una publicación nueva sin ampliar audiencia.','Selecciona el club activo;Elige Solo mi club;Publica únicamente si está habilitado;Comprueba listado del club y ausencia en vista ajena','El modo público no debe utilizarse como alternativa a una audiencia privada.'),
 ('students','Buscar personas de un club','buscar filtrar alumnos nombre estado grupo disciplina','web/js/modules/groups-members.js','row.hidden=!show','El buscador y el contador filtran la misma lista autorizada, también con pantalla horizontal.','Mi Club → Personas → Alumnos;Escribe nombre o disciplina y elige estado;Limpia el filtro para recuperar la lista','Monitor solo consulta las personas de su ámbito; el filtro no aumenta permisos.'),
 ('attendance','Seleccionar sesión próxima o histórica','asistencia selector hoy clase próxima histórica','web/js/modules/training.js','repos.sessions.attendanceList','La selección consulta sesiones próximas y pasadas respecto al día local del club sin depender de un listado de fechas futuras.','Abre Mi Club → Entrenamiento → Asistencia;Elige una sesión autorizada;Comprueba fecha y grupo;Registra solo los estados permitidos','No activar check-in de una sesión futura, cancelada o fuera del ámbito.'),
 ('showcase-publish','Siguiente paso de verificación del vendedor','showcase vendedor activar 1/4 tienda pedidos','web/js/modules/showcase-seller-journey.js','allowCompactAction','El centro del vendedor muestra el paso pendiente y abre su trámite; no sustituye la verificación ni la pasarela.','Mi Showcase → Verificación vendedor;Pulsa siguiente paso;Completa los requisitos reales;Comprueba el estado antes de vender','Un producto DEMO o escaparate no se convierte en pedido o pago real.'),
 ('team','Invitación histórica bloqueada por destinatario','invitación correo reservado ejemplo bloqueado nueva dirección','web/js/core/invitation-recipient.js','invitationHistoryRecipient','Una dirección reservada o inválida no puede recibir una invitación. El estado se diferencia de un rechazo de correo efectivamente registrado.','Abre historial de invitaciones;Revisa estado y dirección enmascarada;Revoca si el contrato lo permite;Crea nueva invitación con el correo correcto','No reenviar a una dirección bloqueada ni declarar entrega o revocación no confirmada.'),
 ('finance','Precargar un cargo mediante conversación','assist cargo concepto destinatario importe cobro cancelar volver','web/js/core/assist-conversation-flow.js','extractFinanceFields','Assist interpreta los campos explícitos de un cargo; la pista de nombre no decide el destinatario. Se requiere selección del registro autorizado y confirmación.','Indica importe concepto y destinatario;Elige el registro exacto y los datos pendientes;Comprueba vista previa;Confirma o vuelve al paso anterior;Verifica resultado','Si una escritura queda incierta, no se duplica: consultar el historial antes de reintentar.'),
 ('finance','Configurar transferencia para cobro puntual','transferencia cuenta bancaria IBAN métodos cobro puntual','web/js/modules/oneoff-collections.js','COLLECTION_BANK_READBACK','El cobro por transferencia exige una cuenta bancaria activa del club. El formulario muestra el método y conserva sus datos durante la configuración autorizada.','Finanzas Premium → Cobro puntual;Abre Cuentas bancarias si la transferencia no está habilitada;Registra la cuenta del club con confirmación;Verifica método y referencia antes de guardar','No registrar un IBAN por inferencia, no mover dinero ni marcar pago sin comprobación.'),
 ('students','Listado privado de nombres de alumnos del club','qué alumnos tengo lista nombres contexto club','web/js/core/assist-team-edits.js','readClubTeamOverview','La lista de nombres se muestra únicamente en el contexto de la cuenta y club que cuentan con permisos, no se guarda en el historial del chat.','Selecciona el espacio autorizado;Pregunta qué alumnos tienes;Consulta el resultado del servidor;Si no hay permiso, usa Personas con el rol apropiado','No adivinar nombres ni acceder a otro club.')
]
sp='supabase/functions/_shared/usage-help-supplements-r278.json'; mp='supabase/functions/_shared/usage-help-master-r278.json'; wp='web/assets/guides/usage-help-master-r278.json'; ip='docs/AUDITORIA_MODULOS_R278.json'
supp=load(sp); master=load(mp); web=load(wp); inventory=load(ip)
valid={g['id'] for g in web['guides']}
new=[]
for i,(gid,title,keywords,path,anchor,meaning,steps,check) in enumerate(cases,1):
    assert gid in valid
    new.append({'id':f'hq-20233-{i:02}','guide_id':gid,'title':title,'keywords':keywords,'meaning':meaning,'steps':steps.split(';'),'checks':[check],'sources':[source(path,anchor)],'review_status':'source_reviewed'})
supp['articles']=[a for a in supp['articles'] if not a.get('id','').startswith('hq-20233-')]+new
for g in web['guides']:
    matching=[a for a in new if a['guide_id']==g['id']]
    titles={a['title'] for a in matching}
    for a in matching:
        if a['keywords'] not in g['keywords']: g['keywords']+=' '+a['keywords']
    g['explanations']=[a for a in g.get('explanations',[]) if a['title'] not in titles]+[{k:a[k] for k in ('title','keywords','meaning','steps','checks')} for a in matching]
def refresh(s):
    path=s['path']; newhash=fp(path)
    if s['sha256']==newhash:return
    old=subprocess.run(['git','show',base+':'+path],cwd=root,text=True,capture_output=True,check=True).stdout.splitlines()
    current=(root/path).read_text().splitlines();i=max(0,min(s['line']-1,len(old)-1))
    needle=old[i] if old else ''
    if needle.strip() and current.count(needle)==1: j=current.index(needle)
    else:
        j=min(i,len(current)-1)
        for tag,a,b,c,d in difflib.SequenceMatcher(None,old,current,autojunk=False).get_opcodes():
            if a<=i<b:
                j=c+(i-a) if tag=='equal' else c+min(i-a,max(0,d-c-1));break
        j=max(0,min(j,len(current)-1))
    s['line']=j+1;s['sha256']=newhash
for d in (master,supp):
    for a in d['articles']:
        for s in a['sources']:refresh(s)
modules={m['path']:m for m in inventory['modules']}
paths=sorted(str(p.relative_to(root)) for p in (root/'web/js/modules').glob('*.js'))
for p in paths:
    txt=(root/p).read_text();digest=fp(p);m=modules.get(p)
    if m and m['sha256']==digest:continue
    exports=[{'name':x[1],'line':txt[:x.start()].count('\n')+1} for x in re.finditer(r'\bexport\s+(?:async\s+)?(?:function|const|class|let)\s+(\w+)',txt)]
    modules[p]={'path':p,'sha256':digest,'lines':len(txt.splitlines()),'exports':exports,'repositories':sorted(set(re.findall(r'\brepos\.([A-Za-z0-9_]+)',txt))),'imports':re.findall(r'\bfrom\s*[\'"]([^\'"]+)[\'"]',txt),'guide_ids':m['guide_ids'] if m else ['events'],'review':'source_indexed_not_live_certification'}
inventory['modules']=[modules[p] for p in paths]
for a in inventory['navigation_sources']:a['sha256']=fp(a['path'])
for p,d in [(sp,supp),(wp,web),(mp,master),(ip,inventory)]:save(p,d)
doc=root/'docs/GUIA_MAESTRA_KOMBAX_R278.md';marker='## Casos nocturnos HQ · 20233';prior=doc.read_text().split(marker)[0].rstrip()
lines=['',marker,'','Casos revisados contra el candidato; la publicación y los permisos de servidor prevalecen.']
for a in new:lines+=['','### '+a['title'],'',a['meaning'],'']+[f'{i+1}. {v}' for i,v in enumerate(a['steps'])]+['','Comprobación: '+a['checks'][0],'','Fuente: '+a['sources'][0]['path']+'.']
doc.write_text(prior+'\n'+'\n'.join(lines)+'\n',encoding='utf-8')
print(f"{len(master['articles'])+len(supp['articles'])} temas, {len(new)} nuevos casos HQ")
