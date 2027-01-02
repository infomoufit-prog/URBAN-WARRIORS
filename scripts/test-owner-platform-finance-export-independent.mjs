import assert from 'node:assert/strict';
import {ownerFinanceCSV,validOwnerFinance} from '../web/js/ui/owner-platform-finance-review.js';
import {ownerPlatformFinanceKeys,ownerPlatformFinanceCopy} from '../web/js/i18n/owner-platform-finance-copy.js';
import {readFileSync} from 'node:fs';

const fixture={ok:true,review_only:true,request_window_days:30,subscription_mode_resolved:false,club_private_finance_included:false,as_of:'2027-01-02T10:00:00Z',access_projection:{subjects:3,stripe_rows:2,manual_rows:1,other_rows:0,private:'PRIVATE_MARKER'},provider_snapshot:{total:3,active:1,trialing:1,attention:0,ended:0,unknown_or_expired:1,last_sync:'2027-01-02T09:00:00Z'},requests:{live:2,test:1,mode_unknown:0,live_open:1,live_completed:1,test_open:0,test_completed:1},configured_plans:{live:1,test:2},financial_actuals:{available:false,revenue_minor:null,invoices_total:null,collected_minor:null,reconciled_minor:null},secret:'=PRIVATE_MARKER'};
assert.equal(validOwnerFinance(fixture),true);
const csv=ownerFinanceCSV(fixture);
assert.equal(csv.charCodeAt(0),0xfeff);
assert.ok(csv.includes('"access_projection","subjects","3"'));
assert.ok(!csv.includes('PRIVATE_MARKER'));
for(const key of ['revenue_minor','invoices_total','collected_minor','reconciled_minor'])assert.ok(csv.includes('"financial_actuals","'+key+'",""'));
assert.ok(csv.includes('"financial_actuals","available","false"'));
assert.ok(csv.includes('"requests","test","1"')&&csv.includes('"requests","live","2"'));
assert.ok(csv.includes('"metadata","subscription_mode_resolved","false"'));
assert.ok(csv.includes('2027-01-02T09:00:00.000Z'));
assert.ok(csv.endsWith('\r\n'));
assert.ok(ownerFinanceCSV({...fixture,provider_snapshot:{...fixture.provider_snapshot,last_sync:null}}).includes('"provider_snapshot","last_sync",""'));
for(const bad of [
 {...fixture,financial_actuals:{...fixture.financial_actuals,revenue_minor:0}},
 {...fixture,club_private_finance_included:true},
 {...fixture,access_projection:{...fixture.access_projection,subjects:-1}},
 {...fixture,provider_snapshot:{...fixture.provider_snapshot,total:9}},
 {...fixture,as_of:'=malicious'},
 {...fixture,review_only:false},
])assert.throws(()=>ownerFinanceCSV(bad),/OWNER_FINANCE_EXPORT_UNCONFIRMED/);
assert.ok(ownerPlatformFinanceKeys.includes('exportCsv'));
for(const locale of ['es','en','fr','pt','it','de','th','fil'])assert.ok(ownerPlatformFinanceCopy('exportCsv',locale).includes('CSV'));
for(const relative of ['js/ui/owner-platform-finance-review.js','js/i18n/owner-platform-finance-copy.js']){
 const expected=readFileSync(new URL('../web/'+relative,import.meta.url));
 for(const mirror of ['dist','android/app/src/main/assets/www'])assert.deepEqual(readFileSync(new URL('../'+mirror+'/'+relative,import.meta.url)),expected);
}
console.log('PASS Owner finance CSV aggregate projection, unknown values, invalid payloads, locales and mirrors; browser download/Owner session not certified');
