import assert from 'node:assert/strict';
import {showcaseDocumentCopy as c} from '../web/js/i18n/showcase-payment-document-copy.js';
const locales=['es','en','fr','pt','it','de','th','fil'];
const keys=['documents','receipt','invoice','download','previous','next','loading','unavailable','confirmed','original','refund','net','order','date','seller','buyer','concept','quantity','unit','total','method','stripe','notice','draft','demo','processing','safe','previewError','base','vat','draftFilename'];
for(const locale of locales)for(const key of keys){const value=c(key,locale);assert.ok(typeof value==='string'&&value.trim()&&value!==key,`${locale}/${key}`)}
assert.equal(c('base','en'),'Taxable base');assert.equal(c('vat','fr'),'TVA');assert.equal(c('draftFilename','de'),'ENTWURF');assert.equal(c('receipt','es-MX'),c('receipt','es'));
console.log(`PASS ${locales.length*keys.length} localized keys and 4 explicit fallback/tax labels`);
