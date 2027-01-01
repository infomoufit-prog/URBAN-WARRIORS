import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {releaseConfig,androidArtifactConfig,releasePermissionsPolicy} from './production-artifact.mjs';
const c={window:{}};vm.runInNewContext(readFileSync('web/config.js','utf8'),c);const raw=c.window.UW_CONFIG;
const gates=['arenaRealtime','arenaAwards20255','arenaPrivatePortraitNext','arenaPrivatePortraitWithdrawalsNext'];
const envKeys=['ARENA_REALTIME','ARENA_AWARDS_20255','ARENA_PRIVATE_PORTRAIT_NEXT','ARENA_PRIVATE_PORTRAIT_WITHDRAWALS_NEXT','ARENA_PRIVATE_PORTRAIT_SOURCE_NEXT'].map(s=>'KX_ENABLE_'+s+'_PRODUCTION');
const toml=readFileSync('netlify.toml','utf8');const production=toml.split('[context.production.environment]\n')[1];
const values=Object.fromEntries([...production.matchAll(/^[ \t]*(KX_ENABLE_\w+) = "([^"]+)"$/gm)].map(x=>[x[1],x[2]]));
const prod={...values,CONTEXT:'production',NETLIFY:'true',BRANCH:'main',URL:'https://kombax.es',DEPLOY_PRIME_URL:'https://kombax.es'};
assert.equal(Object.keys(values).filter(k=>k!=='KX_ENABLE_CLUB_EVENT_MEDIA_NEXT_PRODUCTION').length,80,'75 existing + five reviewed Arena UI/source opt-ins');assert.equal(values.KX_ENABLE_CLUB_EVENT_MEDIA_NEXT_PRODUCTION,'true');for(const k of envKeys)assert.equal(values[k],'true');
const forged=structuredClone(raw);for(const n of gates){assert.equal(raw.release.backendCapabilities[n],false);forged.release.backendCapabilities[n]=true;}
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++};const only=(x,expect)=>eq(gates.map(k=>x.release.backendCapabilities[k]),expect,'exact Arena output');const off=[false,false,false,false],on=[true,true,true,true];
const authorized=releaseConfig(raw,prod);only(authorized,on);only(androidArtifactConfig(authorized,prod),off);
const noEnv={...prod};for(const k of envKeys)delete noEnv[k];const prior=releaseConfig(raw,noEnv);only(prior,off);only(releaseConfig(forged,noEnv),off);
const sansArena=x=>{const y=structuredClone(x);for(const k of [...gates,'clubEventMediaNext'])delete y.release.backendCapabilities[k];return y;};eq(sansArena(authorized),sansArena(prior),'no changes to previous production config or flags');eq(releasePermissionsPolicy(authorized,prod),releasePermissionsPolicy(prior,noEnv),'no camera or media expansion');
for(const bad of [{BRANCH:'review/test'},{NETLIFY:'false'},{URL:'https://staging.invalid'},{URL:'https://www.kombax.es'},{CONTEXT:'local'}])only(releaseConfig(forged,{...prod,...bad}),off);
for(const mutate of [x=>x.supabase.url='https://isolate.supabase.co',x=>x.supabase.enabled=false,x=>x.release.webUrl='https://staging.invalid']){const broken=structuredClone(forged);mutate(broken);only(releaseConfig(broken,prod),off);}
for(const CONTEXT of ['deploy-preview','branch-deploy']){const env={...prod,CONTEXT,KX_TEST_SUPABASE_URL:'https://isolate.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'};for(const k of envKeys)env[k.replace('_PRODUCTION','_PREVIEW')]='true';const x=releaseConfig(forged,env);only(x,off);only(androidArtifactConfig(x,env),off);only(androidArtifactConfig(forged,env),off);}
only(androidArtifactConfig(forged,prod),off);
const missing=(key,expect)=>only(releaseConfig(raw,{...prod,[key]:'false'}),expect);
missing('KX_ENABLE_PUBLIC_EVENTS_PRODUCTION',[false,true,true,true]);
missing('KX_ENABLE_EVENT_WORKSPACE_PRODUCTION',[false,false,false,true]);
missing('KX_ENABLE_EVENT_STAFF_20235_PRODUCTION',[true,false,true,true]);
missing('KX_ENABLE_MEMBER_SPORT_RECORD_20237_PRODUCTION',on);
missing('KX_ENABLE_MEMBER_SPORT_PORTRAIT_20241_PRODUCTION',on);
missing('KX_ENABLE_MEMBER_SPORT_PORTRAIT_WITHDRAWALS_20241_PRODUCTION',on);
missing(envKeys[0],[false,true,true,true]);missing(envKeys[1],[true,false,true,true]);missing(envKeys[2],[true,true,false,true]);missing(envKeys[3],[true,true,false,false]);missing(envKeys[4],[true,true,false,true]);
// Independent event source: even with all former athlete portrait switches off, the new gated event upload and independent withdrawal are unaffected.
only(releaseConfig(raw,{...prod,KX_ENABLE_MEMBER_SPORT_RECORD_20237_PRODUCTION:'false',KX_ENABLE_MEMBER_SPORT_PORTRAIT_20241_PRODUCTION:'false',KX_ENABLE_MEMBER_SPORT_PORTRAIT_WITHDRAWALS_20241_PRODUCTION:'false',KX_ENABLE_MEMBER_SPORT_PUBLIC_EXTRAS_20241_PRODUCTION:'false'}),on);
const jwtConfig=readFileSync('supabase/config.toml','utf8').replace('\n# Private club event media upload; explicit JWT check, server gate OFF on installation.\n[functions.club-event-media-next]\nverify_jwt = true\n',''),jwtBlock='\n# Independent ephemeral event portrait upload; explicit review, no activation.\n[functions.arena-event-portrait-next]\nverify_jwt = true\n';
eq(jwtConfig.split(jwtBlock).length,2,'one exact new Edge JWT config');eq(createHash('sha256').update(jwtConfig.replace(jwtBlock,'')).digest('hex'),'a862e79e1b21642df0208e937a9b106e7244afa152b7ecebf491534c6a06ce0d','all prior Supabase function config unchanged');
for(const k of ['eventFightDeskHistory20250','eventFightDeskRing20250','federationCompetitionScope20250','federationAwards20250','classTimerRoutineNext','federationPortraitManage20250','federationSportPortrait20250'])eq(authorized.release.backendCapabilities[k],false,k+' remains independently OFF');
console.log('PASS '+n+' Arena activation-ready artifact checks: exact host, production context and five explicit UI/source opt-ins, disabled raw config/preview/APK, dependencies, independent withdrawal, prior gates and policy unchanged');
if(process.argv.includes('--artifact')){
 const parse=file=>{const c={window:{}};vm.runInNewContext(readFileSync(file,'utf8'),c);return c.window.UW_CONFIG;};
 const web=parse('publish/config.js'),native=parse('android/app/src/main/assets/www/config.js');
 only(web,on);only(native,off);
 eq(sansArena(web),sansArena(authorized),'exact generated production web config');
 eq(sansArena(native),sansArena(authorized),'Android differs only in the four Arena review gates and new club media gate');
 const headers=readFileSync('publish/_headers','utf8');assert.ok(headers.includes("connect-src 'self' https://poggsobhtutbuagjiydc.supabase.co wss://poggsobhtutbuagjiydc.supabase.co;"));assert.ok(headers.includes('Permissions-Policy: '+releasePermissionsPolicy(authorized,prod)));
 console.log('PASS production output actual config/Android mirrors, exact approved CSP websocket host, existing permissions unchanged');
}
