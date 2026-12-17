import assert from 'node:assert/strict';
import {PILOT_CLUB_RELEASE_COPY} from '../web/js/i18n/r298-pilot-club-release-copy.js';
import {localizeSystemText} from '../web/js/i18n/legacy-runtime.js';
const locales=['en','fr','pt','it','de','th','fil'];
for(const [source,rows] of Object.entries(PILOT_CLUB_RELEASE_COPY)){
 assert.equal(rows.length,locales.length,source);
 assert.equal(localizeSystemText(source,'es'),source);
 for(const [index,locale] of locales.entries()){
  assert.ok(rows[index]&&rows[index]!==source,source+': '+locale);
  assert.equal(localizeSystemText(source,locale),rows[index],source+': '+locale);
 }
}
assert.match(localizeSystemText('Programa cuotas en Reglas de cargos. Crear un cargo no registra ni confirma un pago; compruébalo en Pagos.','en'),/does not record or confirm a payment/);
console.log('PASS '+Object.keys(PILOT_CLUB_RELEASE_COPY).length+' real release phrases, '+locales.length+' locales each');
