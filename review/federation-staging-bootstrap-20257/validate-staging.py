#!/usr/bin/env python3
"""Read-only local validator. Matching contracts is necessary, never sufficient for approval."""
import argparse, copy, hashlib, json, sys
from pathlib import Path
from sql_inventory import inventory, split_sql, classify
HERE=Path(__file__).resolve().parent
REPO=HERE.parent.parent

def load(p):
    return json.loads(p.read_bytes())

def unique(rows,key):
    result={}
    if not isinstance(rows,list): raise ValueError('Expected list')
    for row in rows:
        k=key(row)
        if k in result: raise ValueError(f'Duplicate object {k}')
        result[k]=row
    return result

def ref_key(r): return (r['schema_name'],r['object_name'])
def fn_key(r): return (*ref_key(r),r['args'])
def validate_snapshot(data):
    if set(data)!= {'relations','functions'}: raise ValueError('Expected exact relation/function snapshots')
    for coll,key,fields in [
        ('relations',ref_key,{'schema_name','object_name','present','kind','rls','force_rls','columns','constraints','policies','anon_privileges','authenticated_privileges','anon_select','authenticated_select'}),
        ('functions',fn_key,{'schema_name','object_name','present','args','result_type','security_definer','volatility','body_md5','anon_execute','authenticated_execute'})]:
        unique(data[coll],key)
        for r in data[coll]:
            if set(r)!=fields or type(r['present']) is not bool: raise ValueError(f'Malformed {coll} row')
            if coll=='relations':
                for sect in ['columns','constraints','policies']:
                    unique(r[sect],lambda x:x['name'])
                if r['present'] and any(set(r[p]) != {'SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'} for p in ['anon_privileges','authenticated_privileges']): raise ValueError('ACL incomplete')

def compare(ref,actual):
    validate_snapshot(ref);validate_snapshot(actual)
    result={'missing_relations':[],'missing_functions':[],'unexpected_objects':[],'relation_drift':[],'function_drift':[]}
    rr,ar=unique(ref['relations'],ref_key),unique(actual['relations'],ref_key)
    rf,af=unique(ref['functions'],fn_key),unique(actual['functions'],fn_key)
    for k,r in rr.items():
        name='.'.join(k);a=ar.get(k)
        if not r['present']: raise ValueError(f'Reference missing {name}')
        if not a or not a['present']:result['missing_relations'].append(name);continue
        for field in ['kind','rls','force_rls','anon_privileges','authenticated_privileges']:
            if r[field]!=a[field]:result['relation_drift'].append(f'{name}:{field}')
        for field in ['columns','constraints','policies']:
            er=unique(r[field],lambda x:x['name']);ea=unique(a[field],lambda x:x['name'])
            for n in sorted(set(er)|set(ea)):
                if er.get(n)!=ea.get(n):result['relation_drift'].append(f'{name}:{field}:{n}')
    for k,r in rf.items():
        name='.'.join(k[:2])+'('+str(k[2])+')';a=af.get(k)
        if not r['present']:raise ValueError(f'Reference missing {name}')
        if not a or not a['present']:result['missing_functions'].append(name);continue
        for fld in ['result_type','security_definer','volatility','body_md5','anon_execute','authenticated_execute']:
            if r[fld]!=a[fld]:result['function_drift'].append(f'{name}:{fld}')
    result['unexpected_objects']+=['.'.join(k) for k in sorted(ar.keys()-rr.keys()) if ar[k]['present']]
    result['unexpected_objects']+=['.'.join(k[:2])+'('+str(k[2])+')' for k in af.keys()-rf.keys() if af[k]['present']]
    return result

def check_files(man):
    groups=['provider_ledger','archived_sources','offline_test_sequence','schema_snapshots']
    count=0
    for g in groups:
        for item in man[g]:
            p=(REPO/item['path']).resolve()
            if REPO not in p.parents:raise ValueError('Path escapes repository')
            b=p.read_bytes()
            if len(b)!=item['bytes'] or hashlib.sha256(b).hexdigest()!=item['sha256'] or hashlib.md5(b).hexdigest()!=item['md5']:raise ValueError(f'Checksum mismatch: {item["path"]}')
            if g=='provider_ledger' and inventory(b.decode('utf-8'))!=item['statements']:raise ValueError(f'Statement inventory mismatch: {item["path"]}')
            count+=1
    print(f'PASS {count} immutable files, {sum(len(x["statements"]) for x in man["provider_ledger"])} provider statements inventoried; no SQL executed')

def selftest(ref,actual):
    check=compare(ref,actual)
    assert len(check['missing_relations'])==28 and len(check['missing_functions'])==40
    base=copy.deepcopy(ref);assert not any(compare(ref,base).values())
    row=next(x for x in base['relations'] if x['present'] and x['columns'])
    row['columns'][0]['type']='test-invalid';assert compare(ref,base)['relation_drift']
    base=copy.deepcopy(ref);base['relations'][0]['rls']=not base['relations'][0]['rls'];assert compare(ref,base)['relation_drift']
    base=copy.deepcopy(ref);base['relations'][0]['anon_privileges']['SELECT']=not base['relations'][0]['anon_privileges']['SELECT'];assert compare(ref,base)['relation_drift']
    base=copy.deepcopy(ref);base['functions'][0]['body_md5']='invalid';assert compare(ref,base)['function_drift']
    base=copy.deepcopy(ref);base['functions'][0]['args']='bad';assert compare(ref,base)['missing_functions'] and compare(ref,base)['unexpected_objects']
    base=copy.deepcopy(ref);base['relations'].append(base['relations'][0])
    try:compare(ref,base)
    except ValueError:pass
    else:raise AssertionError('duplicate accepted')
    base=copy.deepcopy(ref);del base['functions'][0]['security_definer']
    try:compare(ref,base)
    except ValueError:pass
    else:raise AssertionError('malformed accepted')
    assert len(list(split_sql("-- comment ;\ncreate table t(a text default 'x;y');do $x$ begin perform 1; end $x$;")))==2
    assert classify(' /* hi */ CREATE TABLE IF NOT EXISTS public.test(id int);')==('create_table','public.test')
    try:list(split_sql("select 'oops;"))
    except ValueError:pass
    else:raise AssertionError('unclosed quote accepted')
    print('PASS 12 offline comparison/parser regression assertions')

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--check-files',action='store_true')
    parser.add_argument('--selftest',action='store_true')
    parser.add_argument('--snapshot',type=Path,default=HERE/'sandbox-schema.json')
    parser.add_argument('--json',action='store_true')
    args=parser.parse_args()
    man=load(HERE/'manifest.json');ref=load(HERE/'reference-schema.json')
    if args.check_files or args.selftest:check_files(man)
    if args.selftest:selftest(ref,load(HERE/'sandbox-schema.json'))
    if args.check_files or args.selftest:return 0
    result=compare(ref,load(args.snapshot)); counts={k:len(v) for k,v in result.items()}
    if args.json:print(json.dumps(result,indent=2))
    print('Contract comparison:',json.dumps(counts))
    if any(counts.values()):
        print('BLOCKED: structural mismatches. No migrations applied or inferred.');return 2
    print('STRUCTURE MATCHES scoped snapshot only. BLOCKED pending complete schema export, security and persistent authenticated acceptance.');return 2
if __name__=='__main__':sys.exit(main())
