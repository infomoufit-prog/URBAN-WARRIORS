#!/usr/bin/env python3
"""Offline SQL lexical inventory only. Does not connect to a database or execute SQL."""
import hashlib
import re
from pathlib import Path

DOLLAR = re.compile(r'\$(?:[a-zA-Z_][a-zA-Z_0-9]*)?\$')
LEADING = re.compile(r'\s*(?:--[^\n]*(?:\n|$)|/\*[\s\S]*?\*/)', re.M)

def md5(b): return hashlib.md5(b).hexdigest()
def sha256(b): return hashlib.sha256(b).hexdigest()

def strip_leading(s):
    while True:
        t = LEADING.sub('', s, count=1) if LEADING.match(s) else s
        if t == s: return s.strip()
        s = t

def split_sql(source):
    """Split only at semicolons outside strings, comments and dollar-quoted bodies."""
    start = i = 0
    n = len(source)
    mode = None
    depth = 0
    dollar = None
    escape = False
    while i < n:
        c = source[i]
        two = source[i:i+2]
        if mode == 'line':
            if c == '\n': mode = None
            i += 1
        elif mode == 'block':
            if two == '/*': depth += 1; i += 2
            elif two == '*/':
                depth -= 1; i += 2
                if depth == 0: mode = None
            else: i += 1
        elif mode == 'dollar':
            if source.startswith(dollar, i): i += len(dollar); mode = None
            else: i += 1
        elif mode in ("'", '"'):
            if mode == "'" and escape and c == '\\': i += 2
            elif c == mode:
                if i+1 < n and source[i+1] == mode: i += 2
                else: mode = None; i += 1
            else: i += 1
        elif two == '--': mode = 'line'; i += 2
        elif two == '/*': mode = 'block'; depth = 1; i += 2
        elif c in ("'", '"'):
            mode = c
            escape = c == "'" and i > 0 and source[i-1:i].lower() == 'e' and (i < 2 or not (source[i-2].isalnum() or source[i-2] == '_'))
            i += 1
        elif c == '$' and (m := DOLLAR.match(source, i)):
            mode = 'dollar'; dollar = m.group(); i = m.end()
        elif c == ';':
            exact = source[start:i+1]
            if strip_leading(exact): yield exact
            i += 1; start = i
        else: i += 1
    if mode not in (None,'line'): raise ValueError(f'Unterminated SQL lexical mode {mode}')
    tail = source[start:]
    if strip_leading(tail): raise ValueError('Nonempty SQL tail without semicolon')

def classify(statement):
    clean = strip_leading(statement)
    patterns = [
        ('transaction', r'^(?:begin|commit|rollback)\b'),
        ('notify', r'^notify\b'),
        ('create_table',r'^create\s+table\s+(?:if\s+not\s+exists\s+)?([\w."]+)'),
        ('alter_table',r'^alter\s+table\s+(?:if\s+exists\s+)?([\w."]+)'),
        ('create_function',r'^create\s+(?:or\s+replace\s+)?function\s+([\w."]+)'),
        ('create_index',r'^create\s+(?:unique\s+)?index\s+(?:if\s+not\s+exists\s+)?([\w."]+)'),
        ('create_policy',r'^create\s+policy\s+([\w."]+)'),
        ('drop_policy',r'^drop\s+policy\s+(?:if\s+exists\s+)?([\w."]+)'),
        ('create_trigger',r'^create\s+trigger\s+([\w."]+)'),
        ('drop_trigger',r'^drop\s+trigger\s+(?:if\s+exists\s+)?([\w."]+)'),
        ('grant_revoke',r'^(?:grant|revoke)\b'),
        ('insert_reference_candidate',r'^insert\s+into\s+([\w."]+)'),
        ('update_candidate',r'^update\s+([\w."]+)'),
        ('delete_candidate',r'^delete\s+from\s+([\w."]+)'),
        ('do_block',r'^do\s+\$'),
    ]
    for kind,pat in patterns:
        if m := re.match(pat,clean,re.I):
            return kind,m.group(1).lower() if m.lastindex else None
    return 'unknown',clean.split(None,1)[0].lower() if clean else None

def inventory(source):
    rows=[]
    for i,statement in enumerate(split_sql(source),1):
        kind,target=classify(statement)
        rows.append({'ordinal':i,'kind':kind,'target':target,'sha256':sha256(statement.encode('utf-8')),'bytes':len(statement.encode('utf-8'))})
    return rows

if __name__ == '__main__':
    import sys,json
    for name in sys.argv[1:]:
        p=Path(name)
        print(json.dumps({'file':p.name,'md5':md5(p.read_bytes()),'statements':inventory(p.read_bytes().decode('utf-8'))},indent=2,ensure_ascii=False))
