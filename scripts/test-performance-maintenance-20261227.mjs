import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
for(const p of ['web/js/app.js','web/js/modules/finance-premium.js']){
  const check=spawnSync(process.execPath,['--check',fileURLToPath(new URL(p,root))],{encoding:'utf8'});
  assert.equal(check.status,0,check.stderr);
}
const finance=read('web/js/modules/finance-premium.js');
assert.ok(finance.includes("tab==='methods'?repos.payments.paymentMethodsStatus("));
assert.ok(finance.includes("tab==='payments'?integrityLoad():Promise.resolve(null)"));
assert.ok(finance.includes("paymentCenterSummaryHtml(connect,"));
assert.ok(finance.includes("integrityPanel(I)"));
assert.ok(finance.includes('sequence===renderSequence&&state.session===session'));
const app=read('web/js/app.js');
for(const key of ['kx:boot','kx:session-restore','kx:route:'])assert.ok(app.includes(key));
assert.ok(app.includes('performance.clearMeasures(name)'));
console.log('PASS maintenance static contracts and JS syntax; browser and DB performance not certified');
