import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {copy as awards} from '../web/js/i18n/arena-awards-copy.js';
import {copy as portrait,notice,staffHints} from '../web/js/i18n/arena-private-portrait-copy.js';
const locales=['es','en','fr','pt','it','de','th','fil','ca'];
for(const locale of locales){
 assert.equal(awards[locale].length,25);assert.equal(portrait[locale].length,8);
 assert.ok([...awards[locale],...portrait[locale],staffHints[locale]].every(x=>typeof x==='string'&&x.trim()));
 if(locale!=='en'){assert.notDeepEqual(awards[locale],awards.en);assert.notDeepEqual(portrait[locale],portrait.en);assert.notEqual(staffHints[locale],staffHints.en);}
}
assert.equal(portrait.es[1],notice);
assert.ok(readFileSync('docs/review/arena-private-portrait-next_REVIEW.sql','utf8').includes("select '"+notice+"'"));
assert.equal(createHash('sha256').update(JSON.stringify({awards,portrait,notice,staffHints})).digest('hex'),'aed8992246db7e5183427c65eb2dc7658af7215187a396607a163dae78e7f50a','exact dictionaries as reviewed, moved without modification');
for(const file of ['arena-awards-copy.js','arena-private-portrait-copy.js'])for(const mirror of ['dist','android/app/src/main/assets/www'])assert.deepEqual(readFileSync(mirror+'/js/i18n/'+file),readFileSync('web/js/i18n/'+file));
console.log('PASS Arena private 25 medal + 8 portrait + 1 staff label per eight enabled locales and Catalan; exact SQL consent and dictionary bytes, mirror parity');
