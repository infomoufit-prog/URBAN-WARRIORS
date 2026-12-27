import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { synchronizeWorker } from './release-metadata.mjs';

const root=resolve(import.meta.dirname,'..');
const webDir=resolve(root,'web');
const configPath=resolve(webDir,'config.js');
const workerPath=resolve(webDir,'service-worker.js');
const healthPath=resolve(root,'supabase/functions/health/index.ts');

const config=await readFile(configPath,'utf8');
const buildMatch=config.match(/build:\s*(\d+)/);
const versionMatch=config.match(/version:\s*'([^']+)'/);
if(!buildMatch) throw new Error('KOMBAX_RELEASE_BUILD_NOT_FOUND');
if(!versionMatch) throw new Error('KOMBAX_RELEASE_VERSION_NOT_FOUND');
const build=buildMatch[1];
const releaseVersion=versionMatch[1];

for(const name of await readdir(webDir)){
  if(!name.endsWith('.html')) continue;
  const file=resolve(webDir,name);
  const before=await readFile(file,'utf8');
  const after=before.replace(/((?:href|src)="[^"]*?[?&]v=)\d+/g,(_,prefix)=>prefix+build);
  if(after!==before) await writeFile(file,after,'utf8');
}

const workerBefore=await readFile(workerPath,'utf8');
const workerAfter=synchronizeWorker(workerBefore,build,releaseVersion);
if(workerAfter!==workerBefore) await writeFile(workerPath,workerAfter,'utf8');

const healthBefore=await readFile(healthPath,'utf8');
let healthAfter=healthBefore.replace(/build:\d+/g,'build:'+build);
healthAfter=healthAfter.replace(/'x-kombax-build':'\d+'/g,"'x-kombax-build':'"+build+"'");
if(!healthAfter.includes('build:'+build)||!healthAfter.includes("'x-kombax-build':'"+build+"'")){
  throw new Error('KOMBAX_RELEASE_HEALTH_BUILD_NOT_APPLIED:'+build);
}
if(healthAfter!==healthBefore) await writeFile(healthPath,healthAfter,'utf8');

const nativePath=resolve(root,'android/app/src/main/java/com/urbanwarriors/app/MainActivity.java');
const nativeBefore=await readFile(nativePath,'utf8');
const activeUA=/(settings\.setUserAgentString\([^\r\n]*?KOMBAXApp\/2\.0\.0-rc\.13\/)\d+(?=")/g;
if([...nativeBefore.matchAll(activeUA)].length!==1)throw new Error('KOMBAX_ANDROID_USER_AGENT_NOT_UNIQUE');
const nativeAfter=nativeBefore.replace(activeUA,(_m,prefix)=>prefix+build);
if(nativeAfter!==nativeBefore)await writeFile(nativePath,nativeAfter,'utf8');
// Android versionCode/versionName must follow the exact web release; do not
// replace the historical regression markers or unrelated Gradle fields.
const gradlePath=resolve(root,'android/app/build.gradle');
const gradleBefore=await readFile(gradlePath,'utf8');
const activeCode=/^(\s*versionCode\s+)\d+(?=\s*$)/gm;
const activeName=/^(\s*versionName\s+)'[^']+'(?=\s*$)/gm;
if([...gradleBefore.matchAll(activeCode)].length!==1||[...gradleBefore.matchAll(activeName)].length!==1)throw new Error('KOMBAX_ANDROID_GRADLE_VERSION_NOT_UNIQUE');
const gradleAfter=gradleBefore.replace(activeCode,(_,prefix)=>prefix+build).replace(activeName,(_,prefix)=>prefix+"'"+releaseVersion+"'");
if(gradleAfter!==gradleBefore)await writeFile(gradlePath,gradleAfter,'utf8');
console.log('KOMBAX HTML, PWA, health, Gradle and active Android user agent synced to build '+build);
