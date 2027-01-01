import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {ownerQaCopy} from '../web/js/i18n/owner-qa-review-copy.js';
const source=readFileSync(new URL('../web/js/i18n/owner-qa-review-copy.js',import.meta.url),'utf8'),keys=[...source.match(/const keys=\[(.*?)\];/s)[1].matchAll(/'([^']+)'/g)].map(x=>x[1]);
assert.equal(keys.length,107);
for(const l of ['es','en','fr','pt','it','de','fil','th']){
 for(const k of keys)assert.ok(ownerQaCopy(k,l),l+' '+k);
 if(l!=='en')assert.notEqual(ownerQaCopy('intro',l),ownerQaCopy('intro','en'));
}
for(const prefix of ['dist/','android/app/src/main/assets/www/'])for(const name of ['js/i18n/owner-qa-review-copy.js','js/core/owner-qa-review-model.js','js/ui/owner-qa-review.js'])assert.equal(readFileSync(prefix+name,'utf8'),readFileSync('web/'+name,'utf8'));
console.log('PASS 107 QA labels × 8 actual locales; web/dist/APK mirrors exact.');
