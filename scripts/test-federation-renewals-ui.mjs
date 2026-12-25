import assert from 'node:assert/strict';
import {suggestedRenewalFrom,validRenewalInput} from '../web/js/core/federation-renewals-model.js';
import {federationRenewalCopy,federationRenewalCopyKeys} from '../web/js/i18n/federation-renewals-copy.js';
const locales=['es','en','fr','pt','it','de','th','fil'];let n=0;
for(const lang of locales){for(const key of federationRenewalCopyKeys){assert.ok(federationRenewalCopy(key,lang),`${lang}/${key}`);n++;}}
assert.equal(suggestedRenewalFrom([{expires_at:'2026-01-01'},{expires_at:'2027-03-01'}],'2026-12-25'),'2027-03-02');assert.equal(suggestedRenewalFrom([{expires_at:'bad'}],'2026-12-25'),'2026-12-25');
const base={season:'2027',source_ids:['A'],valid_from:'2027-01-01',expires_at:'2027-12-31'};
assert.equal(validRenewalInput(base,'2026-12-25'),true);for(const data of [{...base,source_ids:[]},{...base,source_ids:['A','A']},{...base,source_ids:Array.from({length:101},(_,i)=>i)},{...base,season:''},{...base,valid_from:'2026-12-24'},{...base,expires_at:'2027-00-30'},{...base,expires_at:'2027-02-31'},{...base,expires_at:'2028-01-01',valid_from:'2028-01-02'},{...base,expires_at:'2030-01-01'}])assert.equal(validRenewalInput(data,'2026-12-25'),false);
console.log(`PASS ${n+12} renewal UI text/date/selection assertions`);
