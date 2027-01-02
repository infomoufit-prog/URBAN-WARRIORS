import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ownerSectionSearch} from '../web/js/ui/owner-command-center.js';
import {ownerCommandCenterKeys,ownerCommandCenterCopy} from '../web/js/i18n/owner-command-center-copy.js';
const entries=[{id:'owner-finance',label:'Facturación y conciliación',group:'Finanzas',private:'DO_NOT_SEARCH'},{id:'owner-qa-review',label:'Auditoría de calidad',group:'Operaciones'},{id:'owner-work-center',label:'Centro de trabajo',group:'Operaciones'},{id:'hidden',label:'',group:'Finanzas'},{id:'thai',label:'การเงิน',group:'การดำเนินงาน'}];
const ids=q=>ownerSectionSearch(entries,q).map(x=>x.id);
assert.deepEqual(ids('FACTURACION'),['owner-finance']);
assert.deepEqual(ids('finanzas conciliacion'),['owner-finance']);
assert.deepEqual(ids('operaciones'),['owner-qa-review','owner-work-center']);
assert.deepEqual(ids('centro trabajo'),['owner-work-center']);
for(const q of ['','  ','unknown','DO_NOT_SEARCH','owner-qa-review','<script>',null])assert.deepEqual(ids(q),[]);
assert.deepEqual(ids('การเงิน'),['thai']);
for(const l of ['es','en','fr','pt','it','de','th','fil'])for(const k of ['sectionSearch','sectionSearchPlaceholder','sectionSearchEmpty'])assert.ok(ownerCommandCenterKeys.includes(k)&&ownerCommandCenterCopy(k,l));
for(const relative of ['js/ui/owner-command-center.js','js/i18n/owner-command-center-copy.js']){
 const expected=readFileSync(new URL('../web/'+relative,import.meta.url));
 for(const mirror of ['dist','android/app/src/main/assets/www'])assert.deepEqual(readFileSync(new URL('../'+mirror+'/'+relative,import.meta.url)),expected);
}
console.log('PASS Owner section search: local labels, accents, groups, no private fields or IDs, eight locales and mirrors; real Owner browser integration not certified');
