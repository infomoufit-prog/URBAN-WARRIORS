import os,subprocess,json,sys,tempfile,pathlib,collections,shutil,re,base64,hashlib
# Usage: python scripts/qa-secret-scan-20209.py REPO REF OUTPUT_JSON
# Install pinned local Secretlint 10.1.1 and preset in a separate tool directory.
# Set SECRET_LINT_CLI and SECRET_LINT_CONFIG to that installation.
# No source contents or matched token values are written to OUTPUT_JSON.
if len(sys.argv)!=4: raise SystemExit('Usage: python scripts/qa-secret-scan-20209.py REPO REF OUTPUT_JSON')
repo=sys.argv[1];ref=sys.argv[2];out=sys.argv[3]
cli=os.environ['SECRET_LINT_CLI'];config=os.environ['SECRET_LINT_CONFIG']
root=tempfile.mkdtemp(prefix='kx-secret-tree-')
try:
 p=subprocess.Popen(['git','-C',repo,'archive','--format=tar',ref],stdout=subprocess.PIPE)
 subprocess.run(['tar','-xf','-','-C',root],stdin=p.stdout,check=True);p.stdout.close();assert p.wait()==0
 files=subprocess.check_output(['git','-C',repo,'ls-tree','-r','--name-only','-z',ref]).decode().split('\0');files=[f for f in files if f]
 textfiles=[];binary=[];custom=[]
 for f in files:
  path=pathlib.Path(root,f)
  if not path.is_file():continue
  # Enumerate every tracked regular file; binary files excluded only by actual content.
  raw=path.read_bytes()
  if b'\x00' in raw[:8192]:binary.append(f);continue
  try:raw.decode('utf-8')
  except UnicodeDecodeError:binary.append(f);continue
  textfiles.append(f)
  text=raw.decode('utf-8')
  checks={'stripe_live_secret':r'\b(?:sk|rk)_live_[A-Za-z0-9]{16,}\b','openai_secret':r'\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{30,}\b','github_pat':r'\b(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b','supabase_secret':r'\bsb_secret_[A-Za-z0-9_-]{20,}\b','resend_key':r'\bre_[A-Za-z0-9_-]{25,}\b','private_key':r'-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----'}
  for rule,regex in checks.items():
   for match in re.finditer(regex,text):custom.append({'file':f,'rule':rule,'line':text.count('\n',0,match.start())+1,'fingerprint':hashlib.sha256(match.group().encode()).hexdigest()[:12]})
  for match in re.finditer(r'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}',text):
   try:
    part=match.group().split('.')[1];payload=json.loads(base64.urlsafe_b64decode(part+'='*(-len(part)%4)))
    if payload.get('role')=='service_role':custom.append({'file':f,'rule':'supabase_service_role_jwt','line':text.count('\n',0,match.start())+1,'fingerprint':hashlib.sha256(match.group().encode()).hexdigest()[:12]})
   except Exception:pass
 findings=[];fail=[]
 for i in range(0,len(textfiles),100):
  batch=textfiles[i:i+100]
  rawout=pathlib.Path(root,'.secret-scan-result.tmp.json');result=subprocess.run([cli,'--secretlintrc',config,'--format','json','--no-color','--output',str(rawout),*batch],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=180)
  try:
   rows=json.loads(rawout.read_text());rawout.unlink()
   for row in rows:
    for m in row.get('messages',[]):
     findings.append({'file':os.path.relpath(row['filePath'],root),'rule':m.get('ruleId'),'line':m.get('range',m.get('loc',{})),'severity':m.get('severity')})
  except Exception as exc:fail.append({'batch_start':i,'exit':result.returncode,'error':str(exc)[:120]})
  if result.returncode not in (0,1):fail.append({'batch_start':i,'exit':result.returncode})
  if i%1000==0:print('Reviewed',min(i+100,len(textfiles)),'/',len(textfiles),flush=True)
 report={'ref':subprocess.check_output(['git','-C',repo,'rev-parse',ref],text=True).strip(),'tracked':len(files),'text_files':len(textfiles),'non_utf8_binary':len(binary),'secretlint_candidates':findings,'supplemental_candidates':custom,'scan_errors':fail}
 pathlib.Path(out).write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
 print('tracked',len(files),'text',len(textfiles),'binary',len(binary),'candidates',len(findings),'errors',len(fail));print(collections.Counter(x['rule'] for x in findings));print('supplemental',len(custom),collections.Counter(x['rule'] for x in custom))
finally:shutil.rmtree(root,ignore_errors=True)
