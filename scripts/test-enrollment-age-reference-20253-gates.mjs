import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {releaseConfig,androidArtifactConfig} from './production-artifact.mjs';
import {enrollmentAgeCopy} from '../web/js/i18n/enrollment-age-reference-copy-20253.js';
const key='enrollmentAgeReferenceReview20253',config={window:{}};vm.runInNewContext(fs.readFileSync('web/config.js','utf8'),config);
const src=config.window.UW_CONFIG;assert.equal(src.release.backendCapabilities[key],false);
const forced=structuredClone(src);forced.release.backendCapabilities[key]=true;
for(const env of [{},{CONTEXT:'production',KX_ENABLE_ENROLLMENT_AGE_REFERENCE_REVIEW_20253_PRODUCTION:'true'},{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake',KX_ENABLE_ENROLLMENT_AGE_REFERENCE_REVIEW_20253_PREVIEW:'true'}])assert.equal(releaseConfig(forced,env).release.backendCapabilities[key],false);
assert.equal(androidArtifactConfig(forced,{CONTEXT:'production'}).release.backendCapabilities[key],false);
const files=['js/i18n/enrollment-age-reference-copy-20253.js','js/ui/enrollment-age-reference-20253.js','js/modules/member-sport-publication.js','js/modules/sport-card-organizations.js','js/ui/sport-id-owner.js'];
for(const f of files)for(const prefix of ['dist/','android/app/src/main/assets/www/'])assert.deepEqual(fs.readFileSync(prefix+f),fs.readFileSync('web/'+f),f);
// Verify every translated key has an actual nonempty localized string, not an identifier/fallback.
const text=fs.readFileSync('web/js/i18n/enrollment-age-reference-copy-20253.js','utf8');
const keys=vm.runInNewContext(text.match(/const keys=(\[[^\n]*\]);/)[1]);
for(const locale of ['es','ca','en','fr','it','pt','de','fil','th']){
 const row=vm.runInNewContext(text.match(new RegExp('^ '+locale+':(\\[[^\\n]*\\])','m'))[1]);assert.equal(row.length,keys.length,locale);
 for(const [i,name] of keys.entries()){assert.ok(row[i].length>2);assert.equal(enrollmentAgeCopy(name,locale),row[i]);}
}
console.log('PASS review-only flags hard OFF in configured source, production, preview and APK; 5 byte-identical mirrors; '+keys.length+' labels in 9 locales');
