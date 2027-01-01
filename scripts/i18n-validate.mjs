import {eventFedManualCopy,EVENT_FED_MANUAL_LANGS} from '../web/js/i18n/event-federation-credential-copy.js';
import { federationBoutCopy, FEDERATION_BOUT_COPY_KEYS, FEDERATION_BOUT_LANGS } from '../web/js/i18n/federation-bout-validation-copy.js';
import { localizeReview20237 } from '../web/js/i18n/review-20237-copy.js';
import { sportPublicationStepsCopy } from '../web/js/i18n/sport-publication-steps-copy-20249.js';
import { setLocale } from '../web/js/i18n/index.js';
import { DIRECTORY_COPY, DIRECTORY_LANGS } from '../web/js/i18n/r280-pilot-public-directory-copy.js';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const locales=['es','en','fr','pt','it','de','th','fil'];
const enabledLocales=new Set(locales);
const resources={};
for(const locale of locales) resources[locale]=(await import(pathToFileURL(path.join(root,`web/js/i18n/locales/${locale}/index.js`)))).default;
const flatten=(o,p='',out={})=>{for(const [k,v] of Object.entries(o||{})){const q=p?`${p}.${k}`:k;if(v&&typeof v==='object')flatten(v,q,out);else out[q]=v}return out};
const placeholders=v=>[...String(v||'').matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)].map(m=>m[1]).sort();
const master=flatten(resources.es); const masterKeys=Object.keys(master).sort();
const report={generated_at:new Date().toISOString(),master_locale:'es',master_catalog_keys:masterKeys.length,locales:{},errors:[],warnings:[]};
for(const locale of locales){
  const flat=flatten(resources[locale]); const keys=Object.keys(flat).sort();
  const missing=masterKeys.filter(k=>!(k in flat)); const extra=keys.filter(k=>!(k in master));
  const empty=masterKeys.filter(k=>(k in flat)&&(typeof flat[k]!=='string'||!flat[k].trim()));
  const placeholderMismatch=masterKeys.filter(k=>JSON.stringify(placeholders(flat[k]))!==JSON.stringify(placeholders(master[k])));
  const technicalLeaks=masterKeys.filter(k=>/^(?:undefined|null|missing_translation|translation_missing|\{\{key\}\})$/i.test(String(flat[k]||'').trim()));
  report.locales[locale]={translated_catalog_keys:masterKeys.length-missing.length-empty.length,catalog_coverage_percent:Number((((masterKeys.length-missing.length-empty.length)/masterKeys.length)*100).toFixed(2)),missing_keys:missing,extra_keys:extra,empty_keys:empty,placeholder_mismatches:placeholderMismatch,technical_leaks:technicalLeaks};
  const issues={locale,missing,extra,empty,placeholderMismatch,technicalLeaks};
  if(enabledLocales.has(locale)){if(missing.length||extra.length||empty.length||placeholderMismatch.length||technicalLeaks.length) report.errors.push(issues);}
  else if(missing.length||extra.length||empty.length||placeholderMismatch.length||technicalLeaks.length) report.warnings.push({...issues,note:'Supported but disabled locale may fall back to EN/ES until its activation gate.'});
}
// Scan active t('key') references in web JS.
const refs=new Set();
const scan=(dir)=>{for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,ent.name);if(ent.isDirectory())scan(p);else if(ent.isFile()&&p.endsWith('.js')){const src=fs.readFileSync(p,'utf8');for(const m of src.matchAll(/\bt\(\s*['"]([^'"]+)['"]/g))refs.add(m[1]);}}};
scan(path.join(root,'web/js'));
report.active_translation_references=refs.size;
report.missing_active_keys_by_locale={};
for(const locale of locales){const flat=flatten(resources[locale]);report.missing_active_keys_by_locale[locale]=[...refs].filter(k=>!(k in flat)||!String(flat[k]||'').trim()).sort();if(report.missing_active_keys_by_locale[locale].length){const issue={locale,missing_active_keys:report.missing_active_keys_by_locale[locale]};if(enabledLocales.has(locale))report.errors.push(issue);else report.warnings.push({...issue,note:'Disabled locale uses EN/ES fallback for newly migrated UI.'});}}
// The standalone public page deliberately has its own dictionary (no account bootstrap).
// Check its literal and data-driven UI keys against that dictionary, not the in-app catalog.
const standaloneDirSource=fs.readFileSync(path.join(root,'web/js/modules/public-directory.js'),'utf8');
const standaloneDirHtml=fs.readFileSync(path.join(root,'web/directorio-deportivo.html'),'utf8');
const standaloneDirKeys=new Set([
 ...[...standaloneDirSource.matchAll(/\bdirectoryText\(\s*['"]([^'"]+)['"]/g)].map(m=>m[1]),
 ...[...standaloneDirHtml.matchAll(/\bdata-(?:copy|aria-copy|placeholder)="([^"]+)"/g)].map(m=>m[1]),
 'amateur','professional','europe','asia','usa',
]);
report.public_directory_active_translation_references=standaloneDirKeys.size;
for(const locale of DIRECTORY_LANGS){
 const dict=DIRECTORY_COPY[locale]||{};
 const missing=[...standaloneDirKeys].filter(k=>!Object.hasOwn(dict,k)||!String(dict[k]||'').trim()).sort();
 if(missing.length)report.errors.push({surface:'public sports directory',locale,missing_active_keys:missing});
}
// Sports member publication uses a dedicated phrase catalog, not t(key). Validate every actual literal call for all enabled languages without permitting fallback.
const pubSource=fs.readFileSync(path.join(root,'web/js/modules/member-sport-publication.js'),'utf8');
const pubKeys=[...new Set([...pubSource.matchAll(/\bpublicationText\(\s*['"]([^'"]+)['"]/g)].map(m=>m[1]))];
report.member_sport_publication_active_translation_references=pubKeys.length;
// The publish button moved from the legacy phrase catalog to the new strict 20249 steps catalog.
if(pubKeys.length!==15)report.errors.push({surface:'member sports publication legacy',expected_references:15,actual_references:pubKeys.length});
for(const locale of locales){
 if(locale==='es')continue; // Spanish is the exact source phrase, not a fallback.
 const missing=pubKeys.filter(k=>!localizeReview20237(k,locale)?.trim());
 if(missing.length)report.errors.push({surface:'member sports publication',locale,missing_active_keys:missing});
}
// The 20249 inline steps, portrait permissions and federation preview use an independent catalog.
// Validate the real source references, all rows and actual selected-locale return values (never fallback).
const stepCatalog=fs.readFileSync(path.join(root,'web/js/i18n/sport-publication-steps-copy-20249.js'),'utf8');
const stepKeys=JSON.parse(stepCatalog.match(/const keys=(\[[^\n]+\]);/)?.[1]||'[]');
const stepRows=JSON.parse(stepCatalog.match(/const rows=(\{[\s\S]+?\});\nexport/)?.[1]||'{}');
const stepRefs=new Set();
// The holder portal and scoped Assist now reuse the same strict catalog via explicit aliases.
for(const [file,alias] of [['web/js/modules/federation-directory-publication.js','P'],['web/js/modules/member-sport-portrait.js','P'],['web/js/modules/member-sport-publication.js','P'],['web/js/modules/member-sport-record.js','P'],['web/js/modules/portal.js','SPS'],['web/js/i18n/assist-context-route-copy.js','sportAgeCopy']]){
 const src=fs.readFileSync(path.join(root,file),'utf8');
 for(const call of src.matchAll(new RegExp('\\b'+alias+'\\(([^)]*)\\)','g')))for(const key of call[1].matchAll(/['"]([^'"]+)['"]/g))stepRefs.add(key[1]);
}
const expectedStepKeys=['ready','pending','linked','linkedReady','linkedMissing','permission','permissionReady','permissionMissing','age','ageReady','ageAfterPermission','ageMissing','ageAction','ageInstructions','photoIndependent','existing','publishBasic','authority','authorityExplain','signedScopes','preview','previewNotice','fedPhotoLimit','weight','reviewPermission','ageOnly','holderAgeAccess'];
report.member_sport_publication_steps_20249_active_translation_references=stepRefs.size;
if(stepKeys.length!==expectedStepKeys.length||new Set(stepKeys).size!==expectedStepKeys.length||stepRefs.size!==expectedStepKeys.length||expectedStepKeys.some(k=>!stepKeys.includes(k)||!stepRefs.has(k))||[...stepRefs].some(k=>!stepKeys.includes(k))||stepKeys.some(k=>!stepRefs.has(k)))report.errors.push({surface:'member sports publication 20249 steps',expected_references:expectedStepKeys.length,actual_references:stepRefs.size,catalog_keys:stepKeys.length});
const stepMissingLocales=locales.filter(l=>!Object.hasOwn(stepRows,l)),stepInactiveLocales=Object.keys(stepRows).filter(l=>!locales.includes(l));
if(stepMissingLocales.length||stepInactiveLocales.some(l=>l!=='ca'))report.errors.push({surface:'member sports publication 20249 steps',missing_locales:stepMissingLocales,unexpected_locales:stepInactiveLocales.filter(l=>l!=='ca')});
// The existing dormant Catalan row is not an enabled locale. Validate its shape without enabling it.
for(const locale of stepInactiveLocales){const row=stepRows[locale];if(!Array.isArray(row)||row.length!==stepKeys.length||row.some((v,i)=>typeof v!=='string'||!v.trim()||v===stepKeys[i]))report.errors.push({surface:'member sports publication 20249 inactive steps',locale});}
for(const locale of locales){
 const row=stepRows[locale];setLocale(locale,{persist:false});
 const missing=stepKeys.filter((k,i)=>!Array.isArray(row)||typeof row[i]!=='string'||!row[i].trim()||row[i]===k||sportPublicationStepsCopy(k)!==row[i]);
 if(!Array.isArray(row)||row.length!==stepKeys.length||missing.length)report.errors.push({surface:'member sports publication 20249 steps',locale,missing_active_keys:missing});
}
setLocale('es',{persist:false});
// Dedicated federation bout result phrases support both standalone directory and authenticated app.
report.federation_bout_copy_keys=FEDERATION_BOUT_COPY_KEYS.length;
if(JSON.stringify([...FEDERATION_BOUT_LANGS].sort())!==JSON.stringify([...locales].sort()))report.errors.push({surface:'federation bout result',missing_locales:locales.filter(l=>!FEDERATION_BOUT_LANGS.includes(l))});
for(const locale of locales){const missing=FEDERATION_BOUT_COPY_KEYS.filter(k=>!federationBoutCopy(k,locale)?.trim());if(missing.length)report.errors.push({surface:'federation bout result',locale,missing_active_keys:missing});}
for(const name of ['federation-bout-validation','federation-competitions','sport-record-editor','sport-directory']){const text=fs.readFileSync(path.join(root,'web/js/modules/'+name+'.js'),'utf8');const missing=[...text.matchAll(/\bB\(\s*['"]([^'"]+)['"]/g)].map(m=>m[1]).filter(k=>!FEDERATION_BOUT_COPY_KEYS.includes(k));if(missing.length)report.errors.push({surface:'federation bout result',module:name,missing_active_keys:missing});}
report.event_federation_manual_copy_keys=4;
for(const locale of locales){const missing=[0,1,2,3].filter(k=>!EVENT_FED_MANUAL_LANGS.includes(locale)||!eventFedManualCopy(k,locale)?.trim());if(missing.length)report.errors.push({surface:'manual event credential',locale,missing_active_keys:missing});}
// Regional hardcodes are forbidden outside the single canonical localeTag map.
const regional=[];
const scanRegion=(dir)=>{for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,ent.name);if(ent.isDirectory())scanRegion(p);else if(ent.isFile()&&p.endsWith('.js')){const rel=path.relative(root,p).replaceAll('\\','/');if(rel==='web/js/i18n/formatters.js')continue;const src=fs.readFileSync(p,'utf8');if(/["']es-ES["']|["']es_ES["']/.test(src))regional.push(rel);}}};
scanRegion(path.join(root,'web/js')); report.remaining_ui_es_es_hardcodes=regional; if(regional.length)report.errors.push({regional_hardcodes:regional});
// Strong locale-specific sanity checks.
if(!/[\u0E00-\u0E7F]/.test(resources.th.common.actions.save))report.errors.push({locale:'th',unicode:'Thai catalog lacks Thai script in critical UI'});
if(resources.en.auth.login.accessAccount!=='Access your {{club}} account.')report.errors.push({locale:'en',context:'English interpolation sanity check failed'});
for(const [locale,label] of [['fr','Enregistrer'],['pt','Guardar'],['it','Salva'],['de','Speichern'],['fil','I-save']]) if(resources[locale].common.actions.save!==label)report.errors.push({locale,context:'critical action translation sanity check failed'});
const outPath=path.join(root,'docs/i18n/KOMBAX_I18N_VALIDATION.json');fs.mkdirSync(path.dirname(outPath),{recursive:true});fs.writeFileSync(outPath,JSON.stringify(report,null,2)+'\n');
console.log(`i18n validation: ${masterKeys.length} master keys · ${refs.size} active refs · ${locales.length} locales`);
for(const l of locales)console.log(`${l}: ${report.locales[l].catalog_coverage_percent}% (${report.locales[l].translated_catalog_keys}/${masterKeys.length})`);
if(report.errors.length){console.error(JSON.stringify(report.errors,null,2));process.exit(1)}
console.log(`PASS: all 8 enabled locales are strict; ${report.warnings.length} warning group(s). No UI es-ES hardcodes.`);
