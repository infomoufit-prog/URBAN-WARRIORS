import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';import {execFileSync} from 'node:child_process';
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
  if(fs.existsSync(path.join(root,'.git'))){
    const changed=execFileSync('git',['diff','--name-only',scanned,'HEAD'],{cwd:root,encoding:'utf8'}).trim().split(/\r?\n/).filter(Boolean);
    assert.ok(changed.every(f=>f===report),'scanner evidence predates code changes: '+changed.join(','));
    const dirty=execFileSync('git',['diff','--name-only','HEAD'],{cwd:root,encoding:'utf8'}).trim().split(/\r?\n/).filter(Boolean);
    assert.ok(dirty.every(f=>f===report),'scan evidence does not cover tracked dirty changes: '+dirty.join(','));
  }
  console.log(`Current build ${build}: secret-scan evidence validated; historical 20084 report not reconstructed.`);
}
console.log('OK 20084 cumulative release contract');
