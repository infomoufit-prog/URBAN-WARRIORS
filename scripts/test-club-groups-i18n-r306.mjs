import assert from 'node:assert/strict';
import {clubGroupsCopy,clubGroupReportReasons,clubGroupCopyKeys} from '../web/js/i18n/club-groups-pilot-copy.js';
const locales=['es','en','ca','fr','pt','it','de','th','fil'];
assert.equal(clubGroupCopyKeys.length,30);
assert.deepEqual(clubGroupReportReasons,['acoso','amenaza','menores','privacidad','spam','otro']);
for(const locale of locales){
 for(const key of clubGroupCopyKeys)assert.ok(clubGroupsCopy(key,locale),locale+': '+key);
 assert.equal(clubGroupsCopy('reasons',locale).split('|').length,clubGroupReportReasons.length);
}
assert.equal(clubGroupsCopy('newGroup','xx'),'Create a club group');
assert.equal(clubGroupsCopy('back','ca-ES'),'Tornar a Comunitat');
assert.ok(locales.every(x=>x==='en'||clubGroupsCopy('subtitle',x)!==clubGroupsCopy('subtitle','en')));
console.log('PASS 30 group UI strings across 9 locales; report reason IDs and order unchanged');
