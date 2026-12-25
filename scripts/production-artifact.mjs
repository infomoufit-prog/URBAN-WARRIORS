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
 const collectionEnabled=Boolean((preview&&env.KX_ENABLE_ONEOFF_COLLECTIONS_PREVIEW==='true')||(productionSite&&env.KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION==='true'));
 const cardEnabled=collectionEnabled&&Boolean((preview&&env.KX_ENABLE_ONEOFF_CARD_CHECKOUT_PREVIEW==='true')||(productionSite&&env.KX_ENABLE_ONEOFF_CARD_CHECKOUT_PRODUCTION==='true'));
 // Native one-off remains sandbox-only and is never enabled in a production artifact.
 const fedFlag=name=>Boolean((preview&&env['KX_ENABLE_'+name+'_PREVIEW']==='true')||(productionSite&&env['KX_ENABLE_'+name+'_PRODUCTION']==='true'));
  next.release.backendCapabilities={...next.release.backendCapabilities,oneoffCollections:collectionEnabled,oneoffCardCheckout:cardEnabled,oneoffNative:false,federationCoordination:fedFlag('FEDERATION_COORDINATION'),federationAffiliations:fedFlag('FEDERATION_AFFILIATIONS'),federationRenewals:fedFlag('FEDERATION_RENEWALS'),federationCompetitions:fedFlag('FEDERATION_COMPETITIONS'),federationFinanceOffers:fedFlag('FEDERATION_FINANCE_OFFERS'),brandFinance:fedFlag('BRAND_FINANCE'),federationFinanceWorkspace:fedFlag('FEDERATION_FINANCE_WORKSPACE'),eventWorkspace:Boolean(workEnabled),eventWorkspaceMedia:Boolean(workEnabled&&env.KX_ENABLE_EVENT_MEDIA_RELEASE==='true'),publicSocialExplorer:publicMode('KX_ENABLE_PUBLIC_SOCIAL_PRODUCTION'),publicEventsExplorer:publicMode('KX_ENABLE_PUBLIC_EVENTS_PRODUCTION'),publicFighterDirectory:publicMode('KX_ENABLE_PUBLIC_FIGHTER_DIRECTORY_PRODUCTION'),showcaseExactDetail:publicMode('KX_ENABLE_PUBLIC_SHOWCASE_EXACT_PRODUCTION')};
 next.features={...next.features,demoDirectory:false,showcaseDemo:false,localExamples:false};
 return next;
}
// A web preview is never an installable Android release. Do not propagate its
// environment-supplied test key to a second artifact (or allow native preview
// assets to connect to the production backend). Production stays byte-identical.
export function androidArtifactConfig(config,env){
 if(!['deploy-preview','branch-deploy'].includes(env.CONTEXT))return config;
 const next=structuredClone(config);next.supabase={enabled:false,url:'',anonKey:''};return next;
}
export async function buildProduction(env=process.env){
 const context={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'dist/config.js'),'utf8'),context);
 const config=releaseConfig(context.window.UW_CONFIG,env),target=path.join(root,'publish');
  if(config.release.backendCapabilities.eventWorkspaceMedia)await fs.access(path.join(root,'server/event-media-r324/vendor/linux-x64/ffmpeg'));
 // Fixed child of this checkout. Only this generated output may be replaced.
 await fs.rm(target,{recursive:true,force:true});await fs.mkdir(target);
 await fs.cp(path.join(root,'dist'),target,{recursive:true,filter:p=>!/(?:^|[\\/])(?:qa|demo-sport|demo-showcase|demo-events)(?:[\\/]|$)/.test(p)});
 await fs.writeFile(path.join(target,'config.js'),'window.UW_CONFIG = '+JSON.stringify(config,null,2)+';\n');
 const directoryEnabled=config.release.backendCapabilities.publicFighterDirectory;
 await fs.writeFile(path.join(target,'js/core/public-directory-config.js'),'export const publicDirectoryEnabled='+JSON.stringify(directoryEnabled)+';\nexport const backendUrl='+JSON.stringify(directoryEnabled?config.supabase.url:'')+';\nexport const publishableKey='+JSON.stringify(directoryEnabled?config.supabase.anonKey:'')+';\n');
 await fs.writeFile(path.join(target,'js/modules/sport-examples.js'),'export const SPORT_EXAMPLES=Object.freeze([]);\n');
 await fs.writeFile(path.join(target,'js/core/demo-showcase.js'),'export const DEMO_SHOWCASE_ITEMS=Object.freeze([]);export const DEMO_SHOWCASE_CATEGORIES=Object.freeze([]);\n');
 const clubs={};vm.runInNewContext((await fs.readFile(path.join(root,'web/js/core/demo-directory.js'),'utf8')).replace('export const DEMO_CLUBS','globalThis.clubs'),clubs);
 await fs.writeFile(path.join(target,'js/core/demo-directory.js'),'export const DEMO_CLUBS=Object.freeze('+JSON.stringify(clubs.clubs.filter(c=>c.demo===false))+');\n');
 const api=new URL(config.supabase.url).origin,ws=api.replace('https:','wss:');
 const csp=`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' ${api} ${ws}; object-src 'none'; frame-src 'self' blob:; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests`;
 await fs.writeFile(path.join(target,'_headers'),`/*\n  Content-Security-Policy: ${csp}\n${['deploy-preview','branch-deploy'].includes(env.CONTEXT)?'  X-Robots-Tag: noindex, nofollow\n':''}`);
 await fs.writeFile(path.join(target,'_release-r307.json'),JSON.stringify({revision:'R307',build:config.release.build}));
 const android=path.resolve(root,'android/app/src/main/assets/www');
 if(!android.startsWith(root+path.sep))throw Error('Generated Android path outside checkout');
 await fs.rm(android,{recursive:true,force:true});await fs.mkdir(android,{recursive:true});await fs.cp(target,android,{recursive:true});
 const androidConfig=androidArtifactConfig(config,env);if(androidConfig!==config)await fs.writeFile(path.join(android,'config.js'),'window.UW_CONFIG = '+JSON.stringify(androidConfig,null,2)+';\n');
 await fs.writeFile(path.join(root,'artifacts/RELEASE_R307.json'),JSON.stringify({revision:'R307',context:env.CONTEXT||'local-production-build',demoAssets:false,backendCapabilities:config.release.backendCapabilities,supabaseHost:new URL(api).hostname},null,2));
 console.log('PASS production artifact: publish/ without demo assets; explicit TEST config for previews');
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(import.meta.filename))await buildProduction();
