// Production-only consolidation of pure translation data. Source dictionaries
// remain independently editable; every locale and every key is preserved.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export async function packLocaleResources(webRoot){
  const file=resolve(webRoot,'js/i18n/resources.js');
  const source=await readFile(file,'utf8');
  if(source.startsWith('// KOMBAX packed locale resources'))return;
  const {resources}=await import(pathToFileURL(file).href);
  const serialized=JSON.stringify(resources);
  assert.deepStrictEqual(JSON.parse(serialized),resources,'Locale packing must preserve all data exactly');
  assert.deepStrictEqual(Object.keys(resources),['es','en','fr','pt','it','de','th','fil']);
  const packed='// KOMBAX packed locale resources; generated from source, do not edit.\nexport const resources=Object.freeze('+serialized+');\n';
  await writeFile(file,packed,'utf8');
  const check=await import(pathToFileURL(file).href+'?packed=1');
  assert.deepStrictEqual(check.resources,resources);
  assert.ok(Object.isFrozen(check.resources));
  console.log('PASS packed locale resources: 8 locales, identical translations, one entry request');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  if(!process.argv[2])throw Error('Explicit generated web directory required');
  await packLocaleResources(process.argv[2]);
}
