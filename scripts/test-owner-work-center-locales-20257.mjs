import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {ownerWorkCopy} from '../web/js/i18n/owner-work-center-copy.js';
const source=readFileSync(new URL('../web/js/i18n/owner-work-center-copy.js',import.meta.url),'utf8'),keys=[...source.match(/const keys=\[(.*?)\];/s)[1].matchAll(/'([^']+)'/g)].map(x=>x[1]);
assert.equal(keys.length,57);
for(const l of ['es','en','fr','pt','it','de','fil','th']){for(const k of keys)assert.ok(ownerWorkCopy(k,l),l+' '+k);if(l!=='en')assert.notEqual(ownerWorkCopy('intro',l),ownerWorkCopy('intro','en'));}
for(const prefix of ['dist/','android/app/src/main/assets/www/'])for(const name of ['js/i18n/owner-work-center-copy.js','js/ui/owner-work-center.js'])assert.equal(readFileSync(prefix+name,'utf8'),readFileSync('web/'+name,'utf8'));
for(const prefix of ['dist/','android/app/src/main/assets/www/'])assert.deepEqual(readFileSync(prefix+'assets/brand/kombax-symbol-white.png'),readFileSync('web/assets/brand/kombax-symbol-white.png'));
console.log('PASS 57 Work Center labels × 8 actual locales; web/dist/APK mirrors exact.');
