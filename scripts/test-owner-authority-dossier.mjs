import assert from 'node:assert/strict';
import {ownerAuthorityInventory as I} from '../web/js/i18n/owner-authority-inventory.js';
import {ownerDossierLabel,ownerDossierStatus,ownerDossierFamily,ownerDossierWord,ownerDossierLocales} from '../web/js/i18n/owner-authority-labels.js';
import {ownerAuthorityKeys,ownerAuthorityCopy} from '../web/js/i18n/owner-authority-copy.js';
assert.equal(I.capabilities.length,72);assert.equal(I.actions.length,33);assert.equal(Object.values(I.gateGroups).reduce((a,b)=>a+b,0),115);
for(const row of [...I.capabilities,...I.actions])for(const locale of ownerDossierLocales){assert.ok(ownerDossierLabel(row,locale));assert.ok(ownerDossierFamily(row.family,locale));if(row.kind==='action')assert.ok(ownerDossierStatus(row,locale));if(locale!=='es')for(const token of row.id.split(/[._]/))assert.ok(ownerDossierWord(token,locale),token);}
for(const key of ownerAuthorityKeys)for(const locale of ownerDossierLocales)assert.ok(ownerAuthorityCopy(key,locale),key+' '+locale);
console.log('PASS Owner dossier 72 capabilities,33 authority actions,115 gates,8 locales and translated labels');
