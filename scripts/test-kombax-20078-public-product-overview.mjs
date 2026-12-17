import fs from 'node:fs';
import assert from 'node:assert/strict';
import {kombaxAboutCopy} from '../web/js/i18n/kombax-about-copy.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const config=read('web/config.js'),index=read('web/index.html'),worker=read('web/service-worker.js'),gradle=read('android/app/build.gradle');
const source=read('web/js/public-product-overview.js'),gateway=read('web/js/modules/gateway.js'),css=read('web/css/kombax-public-overview.css');
const build=Number(config.match(/build:\s*(\d+)/)?.[1]);
assert.ok(build>=20078);assert.equal(Number(gradle.match(/versionCode\s+(\d+)/)?.[1]),build);
assert.ok(index.includes('kombax-public-overview.css?v='+build));assert.ok(worker.includes(String(build)));
assert.ok(gateway.includes('mountPublicProductOverview('));assert.ok(!index.includes('src="./js/public-product-overview.js'));
for(const key of ['club','federacion','competidor','profesional','marca','espectador','gateway-club','gateway-direct','featureIcon','data-kx-explainer-open','.gateway-assist-feature','showModal'])assert.ok(source.includes(key),key);
for(const selector of ['.kx-discovery','.kx-explainer-dialog','.kx-explainer-profile-grid','.kx-explainer-action-grid','@media(max-width:620px)','prefers-reduced-motion',':focus-visible'])assert.ok(css.includes(selector),selector);
for(const lang of ['es','ca','en']){const copy=kombaxAboutCopy(lang);assert.equal(copy.cards.length,8);assert.equal(copy.cards[0][0],'search');assert.equal(new Set(copy.cards.map(c=>c[0])).size,8);}
console.log('PASS overview structure, original dialog, mobile styles and eight capabilities');
