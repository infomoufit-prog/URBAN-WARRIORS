#!/usr/bin/env python3
"""Emit exact original CREATE TABLE slices for disposable offline test only."""
from pathlib import Path
import json,sys,hashlib
from sql_inventory import inventory, split_sql, classify
p=Path(__file__).resolve().parent
m=json.loads((p/'manifest.json').read_bytes())
entry=next(i for i in m['provider_ledger'] if i['provider_version']=='20260831111254')
source=(p.parent.parent/entry['path']).read_bytes()
assert hashlib.sha256(source).hexdigest()==entry['sha256']
source=source.decode('utf-8')
assert inventory(source)==entry['statements']
tables=[s for s in split_sql(source) if classify(s)[0]=='create_table']
assert len(tables)==9
assert all(classify(s)[1].startswith('public.kombax_federation_') for s in tables)
print(json.dumps([{'target':classify(s)[1],'sql':s} for s in tables],ensure_ascii=False))
