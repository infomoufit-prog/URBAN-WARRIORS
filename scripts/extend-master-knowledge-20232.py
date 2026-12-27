"""Append reviewed cases to the current curated corpus, preserving all prior editorial additions.

Run after integration. Idempotent by stable ID; source fingerprints are refreshed for
all current sources, without rewriting older editorial text or weakening permissions.
"""
from pathlib import Path
from importlib.machinery import SourceFileLoader
import hashlib, json
root = Path(__file__).resolve().parents[1]
cases = SourceFileLoader('supplements20232', str(root/'scripts/master-supplements-20232.py')).load_module().NEW
def load(rel):
    return json.loads((root/rel).read_text(encoding='utf-8'))
def save(rel, payload):
    (root/rel).write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n', encoding='utf-8')
supp_path='supabase/functions/_shared/usage-help-supplements-r278.json'
web_path='web/assets/guides/usage-help-master-r278.json'
docs_path='docs/GUIA_MAESTRA_KOMBAX_R278.md'
supp=load(supp_path); web=load(web_path); base=load('supabase/functions/_shared/usage-help-catalog.json')
valid={g['id'] for g in base['guides']}
new=[]
for i,row in enumerate(cases,1):
    gid,title,keywords,module,meaning,steps,check,term=row
    assert gid in valid, gid
    path=f'web/js/modules/{module}.js'; raw=(root/path).read_bytes().replace(b'\r\n',b'\n'); src=raw.decode()
    assert term.lower() in src.lower(), title
    new.append({'id':f'supplement-20232-{i:03}','guide_id':gid,'title':title,'keywords':keywords,'meaning':meaning,'steps':steps.split(';'),'checks':[check],'sources':[{'path':path,'line':src[:src.lower().index(term.lower())].count('\n')+1,'sha256':hashlib.sha256(raw).hexdigest()}],'review_status':'source_reviewed'})
prior=[a for a in supp['articles'] if not a['id'].startswith('supplement-20232-')]
assert len({a['id'] for a in prior+new})==len(prior+new)
supp['articles']=prior+new
for g in web['guides']:
    matching=[a for a in new if a['guide_id']==g['id']]
    if not matching: continue
    for a in matching:
        if a['keywords'] not in g['keywords']: g['keywords']+=' '+a['keywords']
    titles={a['title'] for a in matching}
    g['explanations']=[a for a in g.get('explanations',[]) if a['title'] not in titles]+[{k:a[k] for k in ('title','keywords','meaning','steps','checks')} for a in matching]
save(supp_path,supp); save(web_path,web)
docs=(root/docs_path).read_text(encoding='utf-8')
marker='## Casos revisados adicionales de Assist · 20232'
docs=docs.split(marker)[0].rstrip()
lines=['',marker,'','Casos de uso referenciados al código; no certifican que todos los comandos estén disponibles directamente en el chatbot. Los controles del servidor, la identidad y los permisos prevalecen.']
for a in new:
    lines += ['',f"### {a['title']}",'',a['meaning'],'',f"Guía y permisos: `{a['guide_id']}`.",'']+[f'{i+1}. {s}' for i,s in enumerate(a['steps'])]+['','Comprobación: '+a['checks'][0],'','Fuente: '+', '.join(f"`{s['path']}:{s['line']}`" for s in a['sources'])+'.']
(root/docs_path).write_text(docs+'\n'+'\n'.join(lines)+'\n',encoding='utf-8')
print(f"{len(prior)} casos previos preservados, {len(new)} nuevos, {len(supp['articles'])} total")
