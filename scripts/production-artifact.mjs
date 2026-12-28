import {packLocaleResources} from './pack-locale-resources.mjs';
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
 // 20211/20212 scope is DEMO only: explicit isolated previews, never production even if misconfigured.
 const demo20211Flag=name=>Boolean(preview&&env['KX_ENABLE_'+name+'_PREVIEW']==='true');
  next.release.backendCapabilities={...next.release.backendCapabilities,customClasses20236:fedFlag('CUSTOM_CLASSES_20236'),eventPromotions2027:demo20211Flag('EVENT_PROMOTIONS_2027'),eventGiveawayLifecyclePreview:demo20211Flag('EVENT_GIVEAWAY_LIFECYCLE')&&demo20211Flag('EVENT_PROMOTIONS_2027'),eventSponsorWorkspace2027:demo20211Flag('EVENT_PROMOTIONS_2027')&&demo20211Flag('EVENT_SPONSOR_WORKSPACE_2027'),eventPromotionsP0:fedFlag('EVENT_PROMOTIONS_DRAFT_P0'),directoryWebPortrait:publicMode('KX_ENABLE_PUBLIC_FIGHTER_DIRECTORY_PRODUCTION')&&fedFlag('DIRECTORY_WEB_PORTRAIT')&&fedFlag('DIRECTORY_WEB_PORTRAIT_WITHDRAWALS'),directoryWebPortraitWithdrawals:fedFlag('DIRECTORY_WEB_PORTRAIT_WITHDRAWALS'),clubFighterDelegation20220:fedFlag('CLUB_FIGHTER_DELEGATION')&&fedFlag('CLUB_FIGHTER_DELEGATION_WITHDRAWALS')&&fedFlag('CLUB_CARD_ONBOARDING')&&fedFlag('CLUB_CARD_ONBOARDING_WITHDRAWALS')&&fedFlag('PRIVATE_CLUB_CARDS')&&fedFlag('PRIVATE_CLUB_CARD_WITHDRAWALS'),clubFighterDelegationWithdrawals20220:fedFlag('CLUB_FIGHTER_DELEGATION_WITHDRAWALS'),federationDirectoryDelegation20234:(preview||publicMode('KX_ENABLE_PUBLIC_FIGHTER_DIRECTORY_PRODUCTION'))&&fedFlag('FEDERATION_DIRECTORY_DELEGATION_20234')&&fedFlag('FEDERATION_DIRECTORY_DELEGATION_WITHDRAWALS_20234'),federationDirectoryDelegationWithdrawals20234:fedFlag('FEDERATION_DIRECTORY_DELEGATION_WITHDRAWALS_20234'),annualCashBudget:fedFlag('ANNUAL_CASH_BUDGET'),manualReconciliation:fedFlag('MANUAL_RECONCILIATION'),manualFinanceProjection:fedFlag('MANUAL_FINANCE_PROJECTION'),oneoffCollections:collectionEnabled,financeDocumentFlex:fedFlag('FINANCE_DOCUMENT_FLEX'),assistFinanceRecurrence20232:fedFlag('ASSIST_FINANCE_RECURRENCE_20232'),assistChargeRead20232:fedFlag('ASSIST_CHARGE_READ_20232'),assistTeamEdit20232:fedFlag('ASSIST_TEAM_EDIT_20232'),assistPrivateArchive20232:fedFlag('ASSIST_PRIVATE_ARCHIVE_20232'),assistEditorialDrafts20233:fedFlag('ASSIST_EDITORIAL_DRAFTS_20233'),oneoffCardCheckout:cardEnabled,oneoffNative:false,federationCoordination:fedFlag('FEDERATION_COORDINATION'),federationAffiliations:fedFlag('FEDERATION_AFFILIATIONS'),federationRenewals:fedFlag('FEDERATION_RENEWALS'),federationCompetitions:fedFlag('FEDERATION_COMPETITIONS'),federationFinanceOffers:fedFlag('FEDERATION_FINANCE_OFFERS'),federationEventTransfer:fedFlag('FEDERATION_EVENT_TRANSFER')&&fedFlag('FEDERATION_EVENT_TRANSFER_WITHDRAWALS')&&fedFlag('FEDERATION_AFFILIATIONS')&&fedFlag('FEDERATION_COORDINATION')&&fedFlag('FEDERATION_COMPETITIONS')&&Boolean(workEnabled),federationEventTransferWithdrawals:fedFlag('FEDERATION_EVENT_TRANSFER_WITHDRAWALS'),federationEventLegacyScopedRead:fedFlag('FEDERATION_EVENT_LEGACY_SCOPED_READ'),eventModel20211:demo20211Flag('EVENT_MODEL_20211'),eventFederationCoordination:demo20211Flag('EVENT_FEDERATION_COORDINATION'),eventLicenseConsentWithdrawals:demo20211Flag('EVENT_LICENSE_CONSENT_WITHDRAWALS'),eventFederationPublication:demo20211Flag('EVENT_FEDERATION_PUBLICATION')&&demo20211Flag('EVENT_FEDERATION_PUBLICATION_WITHDRAWALS'),eventFederationPublicationWithdrawals:demo20211Flag('EVENT_FEDERATION_PUBLICATION_WITHDRAWALS'),eventClubRegistration:demo20211Flag('EVENT_CLUB_REGISTRATION')&&demo20211Flag('EVENT_CLUB_REGISTRATION_WITHDRAWALS'),eventClubRegistrationWithdrawals:demo20211Flag('EVENT_CLUB_REGISTRATION_WITHDRAWALS'),eventCompetitionReport20212:demo20211Flag('EVENT_COMPETITION_REPORT_20212'),eventTicketCamera20212:fedFlag('EVENT_TICKET_CAMERA_20212'),credentialCamera20233:fedFlag('CREDENTIAL_CAMERA_20233'),eventInformationGroups:fedFlag('EVENT_INFORMATION_GROUPS'),eventStaff20235:fedFlag('EVENT_STAFF_20235')&&Boolean(workEnabled),eventOps20235:fedFlag('EVENT_STAFF_20235')&&fedFlag('EVENT_OPS_20235')&&Boolean(workEnabled),clubEventCover20235:fedFlag('CLUB_EVENT_COVER_20235'),eventProfessionalParticipation20235:fedFlag('EVENT_PROFESSIONAL_PARTICIPATION_20235')&&Boolean(workEnabled),eventSportCamera20212:demo20211Flag('EVENT_SPORT_CAMERA_20212')&&demo20211Flag('EVENT_SPORT_CONTROL')&&demo20211Flag('EVENT_SPORT_CONTROL_WITHDRAWALS'),eventCommunicationsDemo:demo20211Flag('EVENT_COMMUNICATIONS_DEMO'),sportsMigrationDemo:demo20211Flag('SPORTS_MIGRATION_DEMO'),eventMatchmaking:demo20211Flag('EVENT_MATCHMAKING'),eventSportControl:demo20211Flag('EVENT_SPORT_CONTROL')&&demo20211Flag('EVENT_SPORT_CONTROL_WITHDRAWALS'),eventSportControlWithdrawals:demo20211Flag('EVENT_SPORT_CONTROL_WITHDRAWALS'),privateClubCards:fedFlag('PRIVATE_CLUB_CARDS')&&fedFlag('PRIVATE_CLUB_CARD_WITHDRAWALS'),privateClubCardOnboarding:fedFlag('CLUB_CARD_ONBOARDING')&&fedFlag('CLUB_CARD_ONBOARDING_WITHDRAWALS')&&fedFlag('PRIVATE_CLUB_CARDS')&&fedFlag('PRIVATE_CLUB_CARD_WITHDRAWALS'),privateClubCardOnboardingWithdrawals:fedFlag('CLUB_CARD_ONBOARDING_WITHDRAWALS'),privateClubCardPhotoOnboarding20226:fedFlag('CLUB_CARD_PHOTO_ONBOARDING_20226')&&fedFlag('CLUB_CARD_PHOTO_CHOICES_WITHDRAWALS_20226')&&fedFlag('CLUB_CARD_ONBOARDING')&&fedFlag('CLUB_CARD_ONBOARDING_WITHDRAWALS')&&fedFlag('PRIVATE_CLUB_CARDS')&&fedFlag('PRIVATE_CLUB_CARD_WITHDRAWALS'),privateClubCardPhotoChoicesWithdrawals20226:fedFlag('CLUB_CARD_PHOTO_CHOICES_WITHDRAWALS_20226'),privateClubCardWithdrawals:fedFlag('PRIVATE_CLUB_CARD_WITHDRAWALS'),privateClubCardLocalPortrait:fedFlag('PRIVATE_CLUB_CARD_LOCAL_PORTRAIT')&&fedFlag('PRIVATE_CLUB_CARDS')&&fedFlag('PRIVATE_CLUB_CARD_WITHDRAWALS'),privateClubCardPersistentPortrait:fedFlag('PRIVATE_CLUB_CARD_PERSISTENT_PORTRAIT')&&fedFlag('PRIVATE_CLUB_CARDS')&&fedFlag('PRIVATE_CLUB_CARD_WITHDRAWALS'),sportIdPrivatePortrait:fedFlag('SPORT_ID_PRIVATE_PORTRAIT')&&fedFlag('SPORT_ID_PRIVATE_PORTRAIT_WITHDRAWALS'),sportIdPrivatePortraitWithdrawals:fedFlag('SPORT_ID_PRIVATE_PORTRAIT_WITHDRAWALS'),socialClubFeed:fedFlag('SOCIAL_CLUB_FEED'),brandShowcaseProvider:fedFlag('BRAND_SHOWCASE_PROVIDER'),brandFinance:fedFlag('BRAND_FINANCE'),federationFinanceWorkspace:fedFlag('FEDERATION_FINANCE_WORKSPACE'),eventWorkspace:Boolean(workEnabled),eventWorkspaceActivation20233:fedFlag('EVENT_WORKSPACE_ACTIVATION_20233')&&Boolean(workEnabled),eventWorkspaceMedia:Boolean(workEnabled&&env.KX_ENABLE_EVENT_MEDIA_RELEASE==='true'),publicSocialExplorer:publicMode('KX_ENABLE_PUBLIC_SOCIAL_PRODUCTION'),publicEventsExplorer:publicMode('KX_ENABLE_PUBLIC_EVENTS_PRODUCTION'),publicFighterDirectory:publicMode('KX_ENABLE_PUBLIC_FIGHTER_DIRECTORY_PRODUCTION'),showcaseExactDetail:publicMode('KX_ENABLE_PUBLIC_SHOWCASE_EXACT_PRODUCTION')};
 next.features={...next.features,demoDirectory:false,showcaseDemo:false,localExamples:false};
 return next;
}
// A web preview is never an installable Android release. Do not propagate its
// environment-supplied test key to a second artifact (or allow native preview
// assets to connect to the production backend). Production stays byte-identical.
export function androidArtifactConfig(config,env){
 if(!['deploy-preview','branch-deploy'].includes(env.CONTEXT))return config;
 const next=structuredClone(config);next.supabase={enabled:false,url:'',anonKey:''};next.release.backendCapabilities.eventSportCamera20212=false;next.release.backendCapabilities.eventTicketCamera20212=false;next.release.backendCapabilities.credentialCamera20233=false;next.release.backendCapabilities.customClasses20236=false;next.release.backendCapabilities.eventStaff20235=false;next.release.backendCapabilities.eventOps20235=false;next.release.backendCapabilities.clubEventCover20235=false;next.release.backendCapabilities.eventProfessionalParticipation20235=false;return next;
}
export function releasePermissionsPolicy(config,env={}){
 // Only an explicit isolated preview or separately approved production credential/ticket camera flag can ask for camera permission.
 // Native preview, microphone and location remain closed by default.
 const preview=['deploy-preview','branch-deploy'].includes(env.CONTEXT);
 const cap=config?.release?.backendCapabilities||{};
 let isolated=false;
 try{
  const u=new URL(config?.supabase?.url||'');
  isolated=config?.supabase?.enabled===true&&u.protocol==='https:'&&u.hostname.endsWith('.supabase.co')&&u.hostname!==productionRef+'.supabase.co'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash;
 }catch{}
 const production=env.CONTEXT==='production'&&config?.supabase?.enabled===true&&config?.supabase?.url==='https://'+productionRef+'.supabase.co'&&config?.release?.webUrl==='https://kombax.es';
 const camera=(preview&&isolated&&(cap.credentialCamera20233===true||cap.eventTicketCamera20212===true||cap.eventSportCamera20212===true&&cap.eventSportControl===true&&cap.eventSportControlWithdrawals===true))||(production&&(cap.credentialCamera20233===true||cap.eventTicketCamera20212===true));
 return 'camera='+(camera?'(self)':'()')+', geolocation=(), microphone=()';
}
export async function buildProduction(env=process.env){
 const context={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'dist/config.js'),'utf8'),context);
 const config=releaseConfig(context.window.UW_CONFIG,env),target=path.join(root,'publish');
  if(config.release.backendCapabilities.eventWorkspaceMedia)await fs.access(path.join(root,'server/event-media-r324/vendor/linux-x64/ffmpeg'));
 // Fixed child of this checkout. Only this generated output may be replaced.
 await fs.rm(target,{recursive:true,force:true});await fs.mkdir(target);
 await fs.cp(path.join(root,'dist'),target,{recursive:true,filter:p=>!/(?:^|[\\/])(?:qa|demo-sport|demo-showcase|demo-events)(?:[\\/]|$)/.test(p)});
 await packLocaleResources(target);
 await fs.writeFile(path.join(target,'config.js'),'window.UW_CONFIG = '+JSON.stringify(config,null,2)+';\n');
 const directoryEnabled=config.release.backendCapabilities.publicFighterDirectory;
 await fs.writeFile(path.join(target,'js/core/public-directory-config.js'),'export const publicDirectoryEnabled='+JSON.stringify(directoryEnabled)+';\nexport const backendUrl='+JSON.stringify(directoryEnabled?config.supabase.url:'')+';\nexport const publishableKey='+JSON.stringify(directoryEnabled?config.supabase.anonKey:'')+';\n');
 await fs.writeFile(path.join(target,'js/modules/sport-examples.js'),'export const SPORT_EXAMPLES=Object.freeze([]);\n');
 await fs.writeFile(path.join(target,'js/core/demo-showcase.js'),'export const DEMO_SHOWCASE_ITEMS=Object.freeze([]);export const DEMO_SHOWCASE_CATEGORIES=Object.freeze([]);\n');
 const clubs={};vm.runInNewContext((await fs.readFile(path.join(root,'web/js/core/demo-directory.js'),'utf8')).replace('export const DEMO_CLUBS','globalThis.clubs'),clubs);
 await fs.writeFile(path.join(target,'js/core/demo-directory.js'),'export const DEMO_CLUBS=Object.freeze('+JSON.stringify(clubs.clubs.filter(c=>c.demo===false))+');\n');
 const api=new URL(config.supabase.url).origin,ws=api.replace('https:','wss:');
 const csp=`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' ${api} ${ws}; object-src 'none'; frame-src 'self' blob:; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests`;
 await fs.writeFile(path.join(target,'_headers'),`/*\n  Content-Security-Policy: ${csp}\n  Permissions-Policy: ${releasePermissionsPolicy(config,env)}\n${['deploy-preview','branch-deploy'].includes(env.CONTEXT)?'  X-Robots-Tag: noindex, nofollow\n':''}`);
 await fs.writeFile(path.join(target,'_release-r307.json'),JSON.stringify({revision:'R307',build:config.release.build}));
 const android=path.resolve(root,'android/app/src/main/assets/www');
 if(!android.startsWith(root+path.sep))throw Error('Generated Android path outside checkout');
 await fs.rm(android,{recursive:true,force:true});await fs.mkdir(android,{recursive:true});await fs.cp(target,android,{recursive:true});
 const androidConfig=androidArtifactConfig(config,env);if(androidConfig!==config)await fs.writeFile(path.join(android,'config.js'),'window.UW_CONFIG = '+JSON.stringify(androidConfig,null,2)+';\n');
 await fs.writeFile(path.join(root,'artifacts/RELEASE_R307.json'),JSON.stringify({revision:'R307',context:env.CONTEXT||'local-production-build',demoAssets:false,backendCapabilities:config.release.backendCapabilities,supabaseHost:new URL(api).hostname},null,2));
 console.log('PASS production artifact: publish/ without demo assets; explicit TEST config for previews');
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(import.meta.filename))await buildProduction();
