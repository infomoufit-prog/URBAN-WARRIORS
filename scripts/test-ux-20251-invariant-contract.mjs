import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {releaseConfig,androidArtifactConfig,releasePermissionsPolicy} from './production-artifact.mjs';
const root=path.resolve(import.meta.dirname,'..');
const base=JSON.parse(await fs.readFile(path.join(root,'review/ux-acceptance-20251/frozen-boundary.json'),'utf8'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const digestConfig=x=>{const y=structuredClone(x);for(const k of ['revision','version','build','backendVersion'])delete y.release[k];return sha(JSON.stringify(y));};
const walk=async(dir)=>{const items=await fs.readdir(path.join(root,dir),{withFileTypes:true});let out=[];for(const item of items){const p=path.posix.join(dir,item.name);if(item.isDirectory())out.push(...await walk(p));else if(item.isFile()&&p.endsWith('.sql'))out.push(p);}return out;};
let count=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);count++;};
for(const file of ['web/config.js','dist/config.js','android/app/src/main/assets/www/config.js']){
 const c={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,file),'utf8'),c);const v=c.window.UW_CONFIG;eq(digestConfig(v),base.configDigest,file+' UX-only configuration (except version)');
 eq(Object.keys(v.release.backendCapabilities).length,base.capabilityCount,file+' capability count');
 for(const [key,value] of Object.entries(base.capabilities))eq(v.release.backendCapabilities[key],value,file+' '+key+' default unchanged');
}
for(const [file,digest] of Object.entries(base.guardFiles))eq(sha(await fs.readFile(path.join(root,file))),digest,file+' no policy change');
// The 20253 correction authorizes exactly three new isolated finance review SQL files,
// plus two documentation-only nutrition eligibility SQL files. Preserve the hash
// of every one of the original 1066 files; only these exact paths/hashes may be added.
const reviewedAdditions={
 'supabase/deploy/core_2027_finance_exempt_projection_20253_PREFLIGHT_READONLY.sql':'2e51123ce223c011741fef32d9c63d5cf811a01cb8094e1819a971bea0015f61',
 'supabase/deploy/core_2027_finance_exempt_projection_20253_REVIEW.sql':'c0eed57a2696d9080139d32fe8687b40499cf179ecb472b5284446a4365f0a3d',
 'supabase/rollbacks/core_2027_finance_exempt_projection_20253_rollback_REVIEW.sql':'934b61705030170a6f9372152fd89f469c00bf8b5fd23d91076374b64cb5aae7',
 'docs/review/nutrition-competitor-eligibility-20253_REVIEW.sql':'c4e8325463ffa430970fcc2562199d252cd7719486255ced1d5f7e1a7509bcf9',
 'docs/review/nutrition-competitor-eligibility-20253_ROLLBACK.sql':'c2e40e4b53dbc4b5e0d41c56b25b2f03105b9268b03dda3631a819942344b958'
};
for(const [n,digest] of Object.entries(reviewedAdditions))eq(sha(await fs.readFile(path.join(root,n))),digest,'exact operator-reviewed addition '+n);
const allNames=(await Promise.all(['supabase','review'].map(walk))).flat().sort();
const scopedAdditions=Object.keys(reviewedAdditions).filter(n=>n.startsWith('supabase/')||n.startsWith('review/')).sort();
eq(allNames.filter(n=>Object.hasOwn(reviewedAdditions,n)),scopedAdditions,'only exact reviewed additions outside original frozen inventory');
eq(allNames.length,base.sqlCount+scopedAdditions.length,'no other new or removed SQL');
const names=allNames.filter(n=>!Object.hasOwn(reviewedAdditions,n));eq(names.length,base.sqlCount,'original frozen SQL count unchanged');const sql=createHash('sha256');for(const n of names)sql.update(n+'\0'+sha(await fs.readFile(path.join(root,n)))+'\0');eq(sql.digest('hex'),base.sqlDigest,'all original SQL files exact frozen baseline');
const c={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'web/config.js'),'utf8'),c);const v=c.window.UW_CONFIG;
const forged=structuredClone(v);for(const n of [...base.neverOpen,...base.independent])forged.release.backendCapabilities[n]=true;
const prod={CONTEXT:'production'},preview={CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'};
const hashJson=x=>sha(JSON.stringify(x));
for(const env of [prod,preview,{CONTEXT:'local'}])for(const mode of ['normal','forged']){
 const e={...env};if(mode==='forged')for(const name of base.forgeEnv)e[name]='true';
 const cfg=releaseConfig(mode==='forged'?forged:v,e),apk=androidArtifactConfig(cfg,e),expected=base.scenarios[env.CONTEXT+':'+mode];
 eq(hashJson(cfg.release.backendCapabilities),expected.web,'exact baseline web policy '+env.CONTEXT+':'+mode);
 eq(hashJson(apk.release.backendCapabilities),expected.apk,'exact baseline APK policy '+env.CONTEXT+':'+mode);
 eq(hashJson(releasePermissionsPolicy(cfg,e)),expected.permissionsPolicy,'exact baseline permissions policy');
 for(const n of base.neverOpen){eq(cfg.release.backendCapabilities[n],false,n+' remains hard OFF in '+env.CONTEXT);eq(apk.release.backendCapabilities[n],false,n+' remains hard OFF in APK');}
 if(mode==='normal')for(const n of base.independent){eq(cfg.release.backendCapabilities[n],false,n+' independent default OFF');eq(apk.release.backendCapabilities[n],false,n+' independent default OFF APK');}
 if(env.CONTEXT==='production')assert.match(releasePermissionsPolicy(cfg,e),/camera=\(\)/);
}
console.log('PASS '+count+' UX-only invariants: 20250 policy/config and all 1066 original SQL unchanged; only five exact 20253 review additions; all 110 default capabilities and protected gates preserved; no production camera');
