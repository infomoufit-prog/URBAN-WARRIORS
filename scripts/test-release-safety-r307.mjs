import assert from 'node:assert/strict';import fs from 'node:fs/promises';import vm from 'node:vm';import path from 'node:path';
import {releaseConfig,androidArtifactConfig} from './production-artifact.mjs';
import {releaseReady,requireRelease,examplesAllowed} from '../web/js/core/release-readiness.js';
import {registerNativePush} from '../web/js/core/native-push-backend.js';
const root=path.resolve(import.meta.dirname,'..');
for (const name of ['directorio-deportivo','privacy','terms','child-safety','event-workspace']){
 const html=await fs.readFile(path.join(root,'web',name+'.html'),'utf8');
 const config=html.search(/<script\s+src="(?:\.\/|\/)?config\.js"><\/script>/);
 const assist=html.search(/<script\s+type="module"\s+src="[^"]*usage-help-public-page\.js"/);
 assert.ok(config>=0&&assist>config,name+': public Assist requires configuration before module evaluation');
}

assert.equal((await fs.readdir(path.join(root,'supabase/migrations'))).filter(f=>f.endsWith('.sql')).length,0,'historical SQL is not executable migration input');
const supabaseConfig=await fs.readFile(path.join(root,'supabase/config.toml'),'utf8');
assert.match(supabaseConfig,/\[db\.migrations\]\s*enabled\s*=\s*false/);
assert.match(supabaseConfig,/\[db\.seed\]\s*enabled\s*=\s*false/);
const context={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'web/config.js'),'utf8'),context);
globalThis.window=context.window;globalThis.location={hostname:'kombax.es'};
const installed=structuredClone(window.UW_CONFIG.release.backendCapabilities);
window.UW_CONFIG.release.backendCapabilities={};
assert.equal(releaseReady('studentInvites'),false);assert.throws(()=>requireRelease('terminalReconciliation'),Error);
window.UW_CONFIG.release.backendCapabilities={terminalReconciliation:true};
assert.doesNotThrow(()=>requireRelease('terminalReconciliation'));
window.UW_CONFIG.release.backendCapabilities=installed;
window.UW_CONFIG.features.localExamples=true;assert.equal(examplesAllowed(),false);location.hostname='127.0.0.1';assert.equal(examplesAllowed(),true);window.UW_CONFIG.features.localExamples=false;
const calls=[],adapter={ready:()=>false,writeRpc:async(...a)=>{calls.push(['new',...a]);return true;},mutate:async(...a)=>{calls.push(['legacy',...a]);return {id:'fixture'};}};
assert.equal(await registerNativePush(adapter,'club','token'),true);assert.equal(calls[0][0],'legacy');
adapter.ready=()=>true;assert.equal(await registerNativePush(adapter,'club','token'),true);assert.equal(calls[1][1],'app_kombax_push_device_register_r306');
adapter.writeRpc=async()=>{throw Error('permission denied')};await assert.rejects(registerNativePush(adapter,'club','token'),/permission/);assert.equal(calls.length,2,'no unauthorized legacy fallback');
for(const CONTEXT of ['deploy-preview','branch-deploy']){
 assert.throws(()=>releaseConfig(window.UW_CONFIG,{CONTEXT}));
 assert.throws(()=>releaseConfig(window.UW_CONFIG,{CONTEXT,KX_TEST_SUPABASE_URL:window.UW_CONFIG.supabase.url,KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'}));
 const next=releaseConfig(window.UW_CONFIG,{CONTEXT,KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'});
 assert.equal(next.supabase.url,'https://isolated-test.supabase.co');assert.equal(next.release.webUrl,'https://staging.invalid');assert.equal(next.features.showcaseDemo,false);
 const native=androidArtifactConfig(next,{CONTEXT});assert.equal(native.supabase.enabled,false);assert.equal(native.supabase.url,'');assert.equal(native.supabase.anonKey,'');assert.equal(next.supabase.anonKey,'sb_publishable_fake');assert.equal(androidArtifactConfig(next,{CONTEXT:'production'}),next);
}
// Each federation write workflow is independently closed until its migration is certified.
for(const [flag,env] of [['federationCoordination','FEDERATION_COORDINATION'],['federationAffiliations','FEDERATION_AFFILIATIONS'],['federationRenewals','FEDERATION_RENEWALS'],['federationCompetitions','FEDERATION_COMPETITIONS'],['federationFinanceOffers','FEDERATION_FINANCE_OFFERS'],['brandFinance','BRAND_FINANCE'],['federationFinanceWorkspace','FEDERATION_FINANCE_WORKSPACE']]){
 assert.equal(window.UW_CONFIG.release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production'}).release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',['KX_ENABLE_'+env+'_PREVIEW']:'true'}).release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',['KX_ENABLE_'+env+'_PRODUCTION']:'true'}).release.backendCapabilities[flag],true);
 const isolated={CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'};
 assert.equal(releaseConfig(window.UW_CONFIG,{...isolated,['KX_ENABLE_'+env+'_PRODUCTION']:'true'}).release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...isolated,['KX_ENABLE_'+env+'_PREVIEW']:'true'}).release.backendCapabilities[flag],true);
}
// A separate explicit rollout flag is mandatory; neither source config nor preview can activate production.
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production'}).release.backendCapabilities.oneoffCollections,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION:'true'}).release.backendCapabilities.oneoffCollections,true);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION:'true',KX_ENABLE_ONEOFF_NATIVE:'true'}).release.backendCapabilities.oneoffNative,false);
const isolatedCollections=releaseConfig(window.UW_CONFIG,{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake',KX_ENABLE_ONEOFF_COLLECTIONS_PREVIEW:'true'});
assert.equal(isolatedCollections.release.backendCapabilities.oneoffCollections,true);
assert.equal(isolatedCollections.release.backendCapabilities.oneoffNative,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake',KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION:'true'}).release.backendCapabilities.oneoffCollections,false);
assert.equal(isolatedCollections.release.backendCapabilities.oneoffCardCheckout,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION:'true'}).release.backendCapabilities.oneoffCardCheckout,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_ONEOFF_CARD_CHECKOUT_PRODUCTION:'true'}).release.backendCapabilities.oneoffCardCheckout,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION:'true',KX_ENABLE_ONEOFF_CARD_CHECKOUT_PRODUCTION:'true'}).release.backendCapabilities.oneoffCardCheckout,true);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake',KX_ENABLE_ONEOFF_COLLECTIONS_PREVIEW:'true',KX_ENABLE_ONEOFF_CARD_CHECKOUT_PRODUCTION:'true'}).release.backendCapabilities.oneoffCardCheckout,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake',KX_ENABLE_ONEOFF_COLLECTIONS_PREVIEW:'true',KX_ENABLE_ONEOFF_CARD_CHECKOUT_PREVIEW:'true'}).release.backendCapabilities.oneoffCardCheckout,true);
const target=path.join(root,'publish');
if(await fs.stat(target).catch(()=>null)){
 assert.equal(await fs.stat(path.join(target,'qa','activation-demo.html')).then(()=>true,()=>false),false,'local demo walkthrough must not be published');
 for(const name of ['demo-sport','demo-showcase','demo-events'])assert.equal(await fs.stat(path.join(target,'assets',name)).then(()=>true,()=>false),false);
 const examples=await import(new URL('../publish/js/modules/sport-examples.js',import.meta.url));assert.equal(examples.SPORT_EXAMPLES.length,0);
 const guide=await import(new URL('../publish/js/modules/sport-card-guide-model.js',import.meta.url));
 assert.equal(guide.SPORT_CARD_GUIDE.length,3,'there are exactly three teaching cards, outside the live catalogue');
 for(const [index,row] of guide.SPORT_CARD_GUIDE.entries()){
  assert.equal(row.example,true);
  for(const key of ['id','social_id','athlete_id','profile_id','opponent_id'])assert.ok(row[key]==null);
  assert.equal(row.portrait,'./assets/brand/sport-card-guide/modelo-'+(index+1)+'.png');
  assert.ok(await fs.stat(path.join(target,row.portrait)));
 }
 const directory=await fs.readFile(path.join(target,'js/modules/sport-directory.js'),'utf8');
 assert.match(directory,/!viewer\?\.id\|\|viewer\.support_mode/);
 const clubs=await import(new URL('../publish/js/core/demo-directory.js',import.meta.url));assert.ok(clubs.DEMO_CLUBS.every(c=>c.demo===false));
 const artifact=JSON.parse(await fs.readFile(path.join(root,'artifacts/RELEASE_R307.json'),'utf8'));const nativeCfg={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'android/app/src/main/assets/www/config.js'),'utf8'),nativeCfg);if(['deploy-preview','branch-deploy'].includes(artifact.context)){assert.equal(nativeCfg.window.UW_CONFIG.supabase.enabled,false);assert.equal(nativeCfg.window.UW_CONFIG.supabase.anonKey,'');assert.equal(nativeCfg.window.UW_CONFIG.supabase.url,'');}
 const csp=await fs.readFile(path.join(target,'_headers'),'utf8');assert.match(csp,/Content-Security-Policy/);assert.match(csp,/frame-src 'self' blob:;/);assert.match(csp,/object-src 'none';/);
}
console.log('PASS R307: legacy/new push and denied fallback; capabilities closed; examples loopback only; previews reject missing/production configuration; public demo assets excluded; three isolated teaching cards');
