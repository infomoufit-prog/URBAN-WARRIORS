import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {customClassCopy,customClassCopyKeys} from '../web/js/i18n/custom-class-copy.js';
import {normalizeCustomPlan,readCustomPlan,customClassRole,customClassName,customClassSummary,CUSTOM_CLASS_MAX} from '../web/js/core/custom-class-model.js';
import {releaseConfig,androidArtifactConfig} from './production-artifact.mjs';
for(const lang of ['es','en','de','fr','it','pt','fil','th'])for(const key of customClassCopyKeys)assert.ok(customClassCopy(key,lang),lang+' '+key);
const minimal=normalizeCustomPlan({version:1,title:'',exercises:[{kind:'jump_rope'}]});
assert.deepEqual(minimal,{version:1,title:null,exercises:[{kind:'jump_rope',name:null,duration_min:null,rounds:null,reps:null,intensity:null}]});
const rich=normalizeCustomPlan({version:1,title:'  DEMO ',exercises:[{kind:'burpees',reps:'12',rounds:'3',intensity:'high'},{kind:'running',duration_min:'20'},{kind:'custom',name:'DEMO ejercicio'}]});
assert.equal(rich.title,'DEMO');assert.equal(rich.exercises[0].reps,12);assert.equal(rich.exercises[1].duration_min,20);assert.equal(rich.exercises[2].name,'DEMO ejercicio');
for(const raw of [null,{version:2,exercises:[{kind:'jump_rope'}]},{version:1,exercises:[]},{version:1,exercises:Array(CUSTOM_CLASS_MAX+1).fill({kind:'running'})},{version:1,exercises:[{kind:'custom'}]},{version:1,exercises:[{kind:'burpees',reps:-1}]},{version:1,exercises:[{kind:'running',duration_min:241}]},{version:1,exercises:[{kind:'burpees',rounds:'2.5'}]},{version:1,exercises:[{kind:'burpees',intensity:'extreme'}]}])assert.throws(()=>normalizeCustomPlan(raw));
assert.equal(readCustomPlan({custom_plan:minimal,custom_plan_revision:0}),null);assert.deepEqual(readCustomPlan({custom_plan:minimal,custom_plan_revision:1}),minimal);
assert.equal(customClassName({custom_plan:rich,custom_plan_revision:1},'grupo'),'DEMO');assert.match(customClassSummary({custom_plan:rich,custom_plan_revision:1}),/DEMO ejercicio/);
assert.equal(customClassRole({id:'i',club_id:'c',rol:'direccion'}),'direccion');assert.equal(customClassRole({id:'i',club_id:'c',rol:'direccion',active_club_role:'alumno'}),null);assert.equal(customClassRole({id:'i',club_id:'c',rol:'direccion',support_mode:true}),null);
for(const suffix of ['config.js','css/app.css','js/core/custom-class-model.js','js/core/repositories.js','js/i18n/custom-class-copy.js','js/ui/custom-class.js','js/modules/training.js','js/modules/portal.js']){
 const web=await fs.readFile('web/'+suffix,'utf8');
 for(const prefix of ['dist/','android/app/src/main/assets/www/'])assert.equal(await fs.readFile(prefix+suffix,'utf8'),web,suffix+' mirror');
}
const context={window:{}};vm.runInNewContext(await fs.readFile('web/config.js','utf8'),context);const config=context.window.UW_CONFIG;
assert.equal(config.release.backendCapabilities.customClasses20236,false);
assert.equal(releaseConfig(config,{CONTEXT:'production'}).release.backendCapabilities.customClasses20236,false);
assert.equal(releaseConfig(config,{CONTEXT:'production',KX_ENABLE_CUSTOM_CLASSES_20236_PRODUCTION:'true'}).release.backendCapabilities.customClasses20236,true);
const preview={CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://demo-ref.supabase.co',KX_TEST_WEB_URL:'https://demo.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_demo',KX_ENABLE_CUSTOM_CLASSES_20236_PREVIEW:'true'};
assert.equal(releaseConfig(config,preview).release.backendCapabilities.customClasses20236,true);
assert.equal(androidArtifactConfig(releaseConfig(config,preview),preview).release.backendCapabilities.customClasses20236,false);
console.log('PASS custom class model; all 8 locales; invalid plans; scoped role; mirrored PWA/APK; guarded release flags');
