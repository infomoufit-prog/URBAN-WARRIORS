import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
for(const n of [143,144,145,146,147,148,149]){const files=fs.readdirSync(path.join(root,'supabase/migration_archive/R306_no_ejecutar')).filter(f=>f.startsWith(`${n}_`));assert.equal(files.length,1,`migration ${n}`);}
const idx=fs.readFileSync(path.join(root,'web/index.html'),'utf8');
const sw=fs.readFileSync(path.join(root,'web/service-worker.js'),'utf8');
const cfg=fs.readFileSync(path.join(root,'web/config.js'),'utf8');
const build=Number(cfg.match(/build:\s*(\d+)/)?.[1]||0);assert.ok(build>=20084);assert.ok(idx.includes(`./js/app.js?v=${build}`));assert.ok(idx.includes(`finance-premium-bootstrap.js?v=${build}`));
assert.ok(sw.includes(String(build)));
for(const f of ['docs/SECURITY_GO_LIVE_20084.md','docs/PILOT_QA_2_CLUBS_20_USERS_20084.md','docs/INCIDENT_RESPONSE_MINIMUM_20084.md','docs/SECURITY_ADVISOR_TRIAGE_20084.md','docs/AUTH_SECURITY_20084.md','docs/APPLY_20084_FULL_REPO.md','docs/THREAT_MODEL_20084.md','docs/PILOT_ACTIVATION_RUNBOOK_20084.md','docs/02_TECHNICAL_CORE/SECURITY.md','docs/06_HISTORY/EVIDENCE/android-security-20084/ANDROID_PATCH_20084.diff','docs/06_HISTORY/EVIDENCE/android-security-20084/app/src/main/res/xml/network_security_config.xml','docs/03_OPERATIONS/netlify.security-headers.20084.toml'])assert.ok(fs.existsSync(path.join(root,f)),f);
if(build<20209){
  assert.ok(fs.existsSync(path.join(root,'docs/SECRET_SCAN_20084.md')),'missing historical SECRET_SCAN_20084.md (not reconstructed)');
}else{
  const report=`docs/qa/muse-${build}/SECRET_SCAN_${build}.md`;
  assert.ok(fs.existsSync(path.join(root,report)),`missing current secret-scan evidence: ${report}`);
  const evidence=fs.readFileSync(path.join(root,report),'utf8');
  assert.match(evidence,new RegExp(`^Build: ${build}$`,'m'));
  const scanned=evidence.match(/^Commit analizado: ([a-f0-9]{40})$/m)?.[1];assert.ok(scanned,'exact scanned commit required');
  assert.match(evidence,/^Resultado: PASS$/m);
  assert.match(evidence,/^Hallazgos confirmados sin resolver: 0$/m);
  assert.match(evidence,/^Ámbito: .+$/m);assert.match(evidence,/^Comando: .+$/m);
  // Verify content, not the presence of a locally created historical commit.
  // Hosted/shallow clones and restored ZIPs can have different commit identities.
  const manifest=`docs/qa/muse-${build}/SECRET_SCAN_PATHS_${build}.json`;
  const expected=evidence.match(/^Huella SHA256 de cobertura: ([a-f0-9]{64})$/m)?.[1];
  assert.ok(expected,'portable secret-scan coverage digest required');
  const names=JSON.parse(fs.readFileSync(path.join(root,manifest),'utf8'));
  assert.ok(Array.isArray(names)&&names.length>0&&names.includes(manifest)&&!names.includes(report));
  assert.deepEqual(names,[...new Set(names)].sort(),'coverage paths must be unique and sorted');
  if(fs.existsSync(path.join(root,'.git'))){
    const tracked=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(f=>f&&f!==report).sort();
    assert.deepEqual(tracked,names,'secret-scan coverage does not match tracked files');
  }
  const digest=createHash('sha256');
  for(const name of names){
    assert.ok(typeof name==='string'&&name&&!name.includes('\0')&&!name.includes('\\')&&!path.isAbsolute(name)&&!name.split('/').some(part=>part==='..'||part==='.'||!part),'unsafe coverage path');
    const file=path.join(root,name);assert.ok(fs.lstatSync(file).isFile(),'coverage must be a regular file: '+name);
    digest.update(name+'\0'+createHash('sha256').update(fs.readFileSync(file)).digest('hex')+'\0');
  }
  assert.equal(digest.digest('hex'),expected,'secret-scan evidence predates code changes');
  console.log(`Current build ${build}: secret-scan evidence validated; historical 20084 report not reconstructed.`);
}
console.log('OK 20084 cumulative release contract');
