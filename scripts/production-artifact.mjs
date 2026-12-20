import fs from 'node:fs/promises';import path from 'node:path';import vm from 'node:vm';
const root=path.resolve(import.meta.dirname,'..');
export const productionRef='poggsobhtutbuagjiydc';
export function releaseConfig(config,env){
 const next=structuredClone(config),preview=['deploy-preview','branch-deploy'].includes(env.CONTEXT);
 if(preview){
  const u=new URL(env.KX_TEST_SUPABASE_URL||'invalid');
  const web=new URL(env.KX_TEST_WEB_URL||'invalid');
  if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||u.hostname===productionRef+'.supabase.co'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Explicit isolated Supabase URL required');
  if(web.protocol!=='https:'||['kombax.es','www.kombax.es'].includes(web.hostname)||web.username||web.password||web.pathname!=='/'||web.search||web.hash)throw Error('Explicit isolated web URL required');
  if(!/^(?:sb_publishable_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_.-]+)$/.test(env.KX_TEST_SUPABASE_KEY||''))throw Error('Test publishable key required');
  if(env.KX_TEST_SUPABASE_KEY.startsWith('eyJ')){const payload=JSON.parse(Buffer.from(env.KX_TEST_SUPABASE_KEY.split('.')[1],'base64url'));if(payload.role!=='anon'||payload.ref===productionRef)throw Error('Test anon key required');}
  next.supabase={enabled:true,url:u.origin,anonKey:env.KX_TEST_SUPABASE_KEY};next.release.webUrl=web.origin;
 }
 const productionSite=env.CONTEXT==='production'&&next.supabase?.url==='https://'+productionRef+'.supabase.co'&&next.release?.webUrl==='https://kombax.es';
 const workEnabled=(preview&&env.KX_ENABLE_EVENT_WORKSPACE_PREVIEW==='true')||(productionSite&&env.KX_ENABLE_EVENT_WORKSPACE_PRODUCTION==='true');
 const publicMode=name=>Boolean(productionSite&&env[name]==='true');
 next.release.backendCapabilities={...next.release.backendCapabilities,eventWorkspace:Boolean(workEnabled),eventWorkspaceMedia:Boolean(workEnabled&&env.KX_ENABLE_EVENT_MEDIA_RELEASE==='true'),publicSocialExplorer:publicMode('KX_ENABLE_PUBLIC_SOCIAL_PRODUCTION'),publicEventsExplorer:publicMode('KX_ENABLE_PUBLIC_EVENTS_PRODUCTION'),publicFighterDirectory:publicMode('KX_ENABLE_PUBLIC_FIGHTER_DIRECTORY_PRODUCTION'),showcaseExactDetail:publicMode('KX_ENABLE_PUBLIC_SHOWCASE_EXACT_PRODUCTION')};
 next.features={...next.features,demoDirectory:false,showcaseDemo:false,localExamples:false};
 return next;
}
export async function buildProduction(env=process.env){
 const context={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'dist/config.js'),'utf8'),context);
 const config=releaseConfig(context.window.UW_CONFIG,env),target=path.join(root,'publish');
  if(config.release.backendCapabilities.eventWorkspaceMedia)await fs.access(path.join(root,'server/event-media-r324/vendor/linux-x64/ffmpeg'));
 // Fixed child of this checkout. Only this generated output may be replaced.
 await fs.rm(target,{recursive:true,force:true});await fs.mkdir(target);
 await fs.cp(path.join(root,'dist'),target,{recursive:true,filter:p=>!/(?:^|[\\/])(?:qa|demo-sport|demo-showcase|demo-events)(?:[\\/]|$)/.test(p)});
 // Curated public event presentation files only; exclude all unassigned participant portraits and private albums.
 if(config.release.backendCapabilities.publicEventsExplorer){
  const publicEventArt={"noche-impacto-barcelona":["poster.webp","banner.webp","fight-card-full.webp","main-event.webp","co-main.webp","undercard.webp","album-promo.webp","press-day.webp","highlights.webp","results.webp","tickets-venue.webp"],"urban-warriors-jiujitsu-interclub":["poster.webp","banner.webp","main-event.webp","registrations.webp","album-official.webp","results-highlights.webp"],"urban-warriors-muay-thai-seminar":["poster.webp","banner.webp","album-01-clinch.webp","album-02-knee-technique.webp"]};
  for(const [name,files] of Object.entries(publicEventArt)){
   const dir=path.join(target,'assets','public-event-art',name);await fs.mkdir(dir,{recursive:true});
   for(const file of files)await fs.copyFile(path.join(root,'dist','assets','demo-events',name,file),path.join(dir,file));
  }
 }
 await fs.writeFile(path.join(target,'config.js'),'window.UW_CONFIG = '+JSON.stringify(config,null,2)+';\n');
 const directoryEnabled=config.release.backendCapabilities.publicFighterDirectory;
 await fs.writeFile(path.join(target,'js/core/public-directory-config.js'),'export const publicDirectoryEnabled='+JSON.stringify(directoryEnabled)+';\nexport const backendUrl='+JSON.stringify(directoryEnabled?config.supabase.url:'')+';\nexport const publishableKey='+JSON.stringify(directoryEnabled?config.supabase.anonKey:'')+';\n');
 await fs.writeFile(path.join(target,'js/modules/sport-examples.js'),'export const SPORT_EXAMPLES=Object.freeze([]);\n');
 await fs.writeFile(path.join(target,'js/core/demo-showcase.js'),'export const DEMO_SHOWCASE_ITEMS=Object.freeze([]);export const DEMO_SHOWCASE_CATEGORIES=Object.freeze([]);\n');
 const clubs={};vm.runInNewContext((await fs.readFile(path.join(root,'web/js/core/demo-directory.js'),'utf8')).replace('export const DEMO_CLUBS','globalThis.clubs'),clubs);
 await fs.writeFile(path.join(target,'js/core/demo-directory.js'),'export const DEMO_CLUBS=Object.freeze('+JSON.stringify(clubs.clubs.filter(c=>c.demo===false))+');\n');
 const api=new URL(config.supabase.url).origin,ws=api.replace('https:','wss:');
 const csp=`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' ${api} ${ws}; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests`;
 await fs.writeFile(path.join(target,'_headers'),`/*\n  Content-Security-Policy: ${csp}\n${['deploy-preview','branch-deploy'].includes(env.CONTEXT)?'  X-Robots-Tag: noindex, nofollow\n':''}`);
 await fs.writeFile(path.join(target,'_release-r307.json'),JSON.stringify({revision:'R307',build:config.release.build}));
 const android=path.resolve(root,'android/app/src/main/assets/www');
 if(!android.startsWith(root+path.sep))throw Error('Generated Android path outside checkout');
 await fs.rm(android,{recursive:true,force:true});await fs.mkdir(android,{recursive:true});await fs.cp(target,android,{recursive:true});
 await fs.writeFile(path.join(root,'artifacts/RELEASE_R307.json'),JSON.stringify({revision:'R307',context:env.CONTEXT||'local-production-build',demoAssets:false,backendCapabilities:config.release.backendCapabilities,supabaseHost:new URL(api).hostname},null,2));
 console.log('PASS production artifact: publish/ without demo assets; explicit TEST config for previews');
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(import.meta.filename))await buildProduction();
