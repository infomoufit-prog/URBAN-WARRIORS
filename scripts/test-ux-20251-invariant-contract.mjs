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
const names=(await Promise.all(['supabase','review'].map(walk))).flat().sort();eq(names.length,base.sqlCount,'no new or removed SQL');const sql=createHash('sha256');for(const n of names)sql.update(n+'\0'+sha(await fs.readFile(path.join(root,n)))+'\0');eq(sql.digest('hex'),base.sqlDigest,'all SQL files exact frozen baseline');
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
console.log('PASS '+count+' UX-only invariants: 20250 policy/config/SQL unchanged, all 110 default capabilities and protected gates preserved; no production camera');
