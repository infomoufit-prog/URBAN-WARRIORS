import assert from 'node:assert/strict';import {productionRef,releaseConfig} from '../scripts/production-artifact.mjs';
const config={supabase:{url:'https://'+productionRef+'.supabase.co'},release:{webUrl:'https://kombax.es',backendCapabilities:{showcaseExactDetail:true}},features:{}};
const flag='KX_ENABLE_PUBLIC_SHOWCASE_EXACT_PRODUCTION';
assert.equal(releaseConfig(config,{}).release.backendCapabilities.showcaseExactDetail,false);
assert.equal(releaseConfig(config,{CONTEXT:'production'}).release.backendCapabilities.showcaseExactDetail,false);
assert.equal(releaseConfig(config,{CONTEXT:'production',[flag]:'true'}).release.backendCapabilities.showcaseExactDetail,true);
assert.equal(releaseConfig({...config,release:{...config.release,webUrl:'https://example.invalid'}},{CONTEXT:'production',[flag]:'true'}).release.backendCapabilities.showcaseExactDetail,false);
assert.equal(releaseConfig(config,{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://syntheticqa.supabase.co',KX_TEST_WEB_URL:'https://example.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fixture_only',[flag]:'true'}).release.backendCapabilities.showcaseExactDetail,false);
console.log('PASS production exact flag defaults false and cannot activate on preview/other domain');
