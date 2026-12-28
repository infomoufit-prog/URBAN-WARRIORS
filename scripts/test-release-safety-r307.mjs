import assert from 'node:assert/strict';import fs from 'node:fs/promises';import vm from 'node:vm';import path from 'node:path';
import {releaseConfig,androidArtifactConfig,releasePermissionsPolicy} from './production-artifact.mjs';
import {releaseReady,requireRelease,examplesAllowed} from '../web/js/core/release-readiness.js';
import {registerNativePush} from '../web/js/core/native-push-backend.js';
const root=path.resolve(import.meta.dirname,'..');
for (const name of ['directorio-deportivo','privacy','terms','child-safety','event-workspace']){
 const html=await fs.readFile(path.join(root,'web',name+'.html'),'utf8');
 const config=html.search(/<script\s+src="(?:\.\/|\/)?config\.js"><\/script>/);
 const assist=html.search(/<script\s+type="module"\s+src="[^"]*usage-help-public-page\.js"/);
 assert.ok(config>=0&&assist>config,name+': public Assist requires configuration before module evaluation');
}

assert.equal((await fs.readdir(path.join(root,'supabase/migrations'))).filter(f=>f.endsWith('.sql')).length,0,'historical SQL is not executable migration input');
const supabaseConfig=await fs.readFile(path.join(root,'supabase/config.toml'),'utf8');
assert.match(supabaseConfig,/\[db\.migrations\]\s*enabled\s*=\s*false/);
assert.match(supabaseConfig,/\[db\.seed\]\s*enabled\s*=\s*false/);
const context={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'web/config.js'),'utf8'),context);
globalThis.window=context.window;globalThis.location={hostname:'kombax.es'};
const installed=structuredClone(window.UW_CONFIG.release.backendCapabilities);
window.UW_CONFIG.release.backendCapabilities={};
assert.equal(releaseReady('studentInvites'),false);assert.throws(()=>requireRelease('terminalReconciliation'),Error);
window.UW_CONFIG.release.backendCapabilities={terminalReconciliation:true};
assert.doesNotThrow(()=>requireRelease('terminalReconciliation'));
window.UW_CONFIG.release.backendCapabilities=installed;
window.UW_CONFIG.features.localExamples=true;assert.equal(examplesAllowed(),false);location.hostname='127.0.0.1';assert.equal(examplesAllowed(),true);window.UW_CONFIG.features.localExamples=false;
const calls=[],adapter={ready:()=>false,writeRpc:async(...a)=>{calls.push(['new',...a]);return true;},mutate:async(...a)=>{calls.push(['legacy',...a]);return {id:'fixture'};}};
assert.equal(await registerNativePush(adapter,'club','token'),true);assert.equal(calls[0][0],'legacy');
adapter.ready=()=>true;assert.equal(await registerNativePush(adapter,'club','token'),true);assert.equal(calls[1][1],'app_kombax_push_device_register_r306');
adapter.writeRpc=async()=>{throw Error('permission denied')};await assert.rejects(registerNativePush(adapter,'club','token'),/permission/);assert.equal(calls.length,2,'no unauthorized legacy fallback');
for(const CONTEXT of ['deploy-preview','branch-deploy']){
 assert.throws(()=>releaseConfig(window.UW_CONFIG,{CONTEXT}));
 assert.throws(()=>releaseConfig(window.UW_CONFIG,{CONTEXT,KX_TEST_SUPABASE_URL:window.UW_CONFIG.supabase.url,KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'}));
 const next=releaseConfig(window.UW_CONFIG,{CONTEXT,KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'});
 assert.equal(next.supabase.url,'https://isolated-test.supabase.co');assert.equal(next.release.webUrl,'https://staging.invalid');assert.equal(next.features.showcaseDemo,false);
 const native=androidArtifactConfig(next,{CONTEXT});assert.equal(native.supabase.enabled,false);assert.equal(native.supabase.url,'');assert.equal(native.supabase.anonKey,'');assert.equal(next.supabase.anonKey,'sb_publishable_fake');assert.equal(androidArtifactConfig(next,{CONTEXT:'production'}),next);
}
// Each federation write workflow is independently closed until its migration is certified.
for(const [flag,env] of [['federationCoordination','FEDERATION_COORDINATION'],['federationAffiliations','FEDERATION_AFFILIATIONS'],['federationRenewals','FEDERATION_RENEWALS'],['federationCompetitions','FEDERATION_COMPETITIONS'],['federationFinanceOffers','FEDERATION_FINANCE_OFFERS'],['federationEventLegacyScopedRead','FEDERATION_EVENT_LEGACY_SCOPED_READ'],['privateClubCardWithdrawals','PRIVATE_CLUB_CARD_WITHDRAWALS'],['sportIdPrivatePortraitWithdrawals','SPORT_ID_PRIVATE_PORTRAIT_WITHDRAWALS'],['socialClubFeed','SOCIAL_CLUB_FEED'],['brandShowcaseProvider','BRAND_SHOWCASE_PROVIDER'],['brandFinance','BRAND_FINANCE'],['federationFinanceWorkspace','FEDERATION_FINANCE_WORKSPACE'],['annualCashBudget','ANNUAL_CASH_BUDGET'],['manualReconciliation','MANUAL_RECONCILIATION'],['manualFinanceProjection','MANUAL_FINANCE_PROJECTION'],['financeDocumentFlex','FINANCE_DOCUMENT_FLEX'],['assistFinanceRecurrence20232','ASSIST_FINANCE_RECURRENCE_20232'],['assistChargeRead20232','ASSIST_CHARGE_READ_20232'],['assistTeamEdit20232','ASSIST_TEAM_EDIT_20232'],['assistPrivateArchive20232','ASSIST_PRIVATE_ARCHIVE_20232'],['assistEditorialDrafts20233','ASSIST_EDITORIAL_DRAFTS_20233']]){
 assert.equal(window.UW_CONFIG.release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production'}).release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',['KX_ENABLE_'+env+'_PREVIEW']:'true'}).release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',['KX_ENABLE_'+env+'_PRODUCTION']:'true'}).release.backendCapabilities[flag],true);
 const isolated={CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'};
 assert.equal(releaseConfig(window.UW_CONFIG,{...isolated,['KX_ENABLE_'+env+'_PRODUCTION']:'true'}).release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...isolated,['KX_ENABLE_'+env+'_PREVIEW']:'true'}).release.backendCapabilities[flag],true);
}
// 20211 work is explicitly demo-only. Do not enable on production, even by setting a production flag.
for(const [flag,name] of [['eventModel20211','EVENT_MODEL_20211'],['eventFederationCoordination','EVENT_FEDERATION_COORDINATION'],['eventLicenseConsentWithdrawals','EVENT_LICENSE_CONSENT_WITHDRAWALS'],['eventCommunicationsDemo','EVENT_COMMUNICATIONS_DEMO'],['sportsMigrationDemo','SPORTS_MIGRATION_DEMO'],['eventMatchmaking','EVENT_MATCHMAKING'],['eventSportControlWithdrawals','EVENT_SPORT_CONTROL_WITHDRAWALS']]){
 assert.equal(window.UW_CONFIG.release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',['KX_ENABLE_'+name+'_PRODUCTION']:'true',['KX_ENABLE_'+name+'_PREVIEW']:'true'}).release.backendCapabilities[flag],false);
 const isolated={CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'};
 assert.equal(releaseConfig(window.UW_CONFIG,isolated).release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...isolated,['KX_ENABLE_'+name+'_PRODUCTION']:'true'}).release.backendCapabilities[flag],false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...isolated,['KX_ENABLE_'+name+'_PREVIEW']:'true'}).release.backendCapabilities[flag],true);
}
// 20212 capabilities are confined to isolated preview; no production enablement, even if configured.
{
 const isolated={CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'};
 const capabilities=env=>releaseConfig(window.UW_CONFIG,env).release.backendCapabilities;
 for(const [main,withdraw,env] of [['eventFederationPublication','eventFederationPublicationWithdrawals','EVENT_FEDERATION_PUBLICATION'],['eventClubRegistration','eventClubRegistrationWithdrawals','EVENT_CLUB_REGISTRATION']]){
   const a='KX_ENABLE_'+env+'_PREVIEW',b='KX_ENABLE_'+env+'_WITHDRAWALS_PREVIEW';
   assert.equal(window.UW_CONFIG.release.backendCapabilities[main],false);
   assert.equal(window.UW_CONFIG.release.backendCapabilities[withdraw],false);
   assert.equal(capabilities({...isolated,[a]:'true'})[main],false);
   assert.equal(capabilities({...isolated,[b]:'true'})[withdraw],true);
   assert.equal(capabilities({...isolated,[b]:'true'})[main],false);
   assert.equal(capabilities({...isolated,[a]:'true',[b]:'true'})[main],true);
   const prod=capabilities({CONTEXT:'production',[a]:'true',[b]:'true',['KX_ENABLE_'+env+'_PRODUCTION']:'true',['KX_ENABLE_'+env+'_WITHDRAWALS_PRODUCTION']:'true'});
   assert.equal(prod[main],false);assert.equal(prod[withdraw],false);
 }
 const report='KX_ENABLE_EVENT_COMPETITION_REPORT_20212_PREVIEW',camera='KX_ENABLE_EVENT_SPORT_CAMERA_20212_PREVIEW';
 assert.equal(capabilities({...isolated,[report]:'true'}).eventCompetitionReport20212,true);
 assert.equal(capabilities({...isolated,[camera]:'true'}).eventSportCamera20212,false);
 assert.equal(capabilities({...isolated,[camera]:'true',KX_ENABLE_EVENT_SPORT_CONTROL_PREVIEW:'true',KX_ENABLE_EVENT_SPORT_CONTROL_WITHDRAWALS_PREVIEW:'true'}).eventSportCamera20212,true);
 const prod=capabilities({CONTEXT:'production',[report]:'true',[camera]:'true',KX_ENABLE_EVENT_COMPETITION_REPORT_20212_PRODUCTION:'true',KX_ENABLE_EVENT_SPORT_CAMERA_20212_PRODUCTION:'true',KX_ENABLE_EVENT_SPORT_CONTROL_PRODUCTION:'true',KX_ENABLE_EVENT_SPORT_CONTROL_WITHDRAWALS_PRODUCTION:'true'});
 assert.equal(prod.eventCompetitionReport20212,false);assert.equal(prod.eventSportCamera20212,false);
 assert.equal(capabilities(isolated).eventInformationGroups,false);
 assert.equal(capabilities({CONTEXT:'production'}).eventInformationGroups,false);
 assert.equal(capabilities({...isolated,KX_ENABLE_EVENT_INFORMATION_GROUPS_PREVIEW:'true'}).eventInformationGroups,true);
 assert.equal(capabilities({CONTEXT:'production',KX_ENABLE_EVENT_INFORMATION_GROUPS_PRODUCTION:'true'}).eventInformationGroups,true);
 for(const flag of ['eventStaff20235','eventOps20235','clubEventCover20235','eventProfessionalParticipation20235'])assert.equal(window.UW_CONFIG.release.backendCapabilities[flag],false);
 const eventTeam=env=>capabilities(env);
 assert.equal(eventTeam({CONTEXT:'production',KX_ENABLE_EVENT_STAFF_20235_PRODUCTION:'true'}).eventStaff20235,false);
 const teamProd={CONTEXT:'production',KX_ENABLE_EVENT_WORKSPACE_PRODUCTION:'true',KX_ENABLE_EVENT_STAFF_20235_PRODUCTION:'true'};
 assert.equal(eventTeam(teamProd).eventStaff20235,true);
 assert.equal(eventTeam(teamProd).eventOps20235,false);
 assert.equal(eventTeam({...teamProd,KX_ENABLE_EVENT_OPS_20235_PRODUCTION:'true'}).eventOps20235,true);
 assert.equal(eventTeam({CONTEXT:'production',KX_ENABLE_EVENT_WORKSPACE_PRODUCTION:'true',KX_ENABLE_EVENT_OPS_20235_PRODUCTION:'true'}).eventOps20235,false);
 const teamPreview={...isolated,KX_ENABLE_EVENT_WORKSPACE_PREVIEW:'true',KX_ENABLE_EVENT_STAFF_20235_PREVIEW:'true',KX_ENABLE_EVENT_OPS_20235_PREVIEW:'true'};
 assert.equal(eventTeam(teamPreview).eventOps20235,true);
 const teamAndroid=androidArtifactConfig(releaseConfig(window.UW_CONFIG,teamPreview),teamPreview);
 assert.equal(teamAndroid.release.backendCapabilities.eventStaff20235,false);
 assert.equal(teamAndroid.release.backendCapabilities.eventOps20235,false);
 assert.equal(eventTeam({CONTEXT:'production'}).clubEventCover20235,false);
 assert.equal(eventTeam({CONTEXT:'production',KX_ENABLE_CLUB_EVENT_COVER_20235_PRODUCTION:'true'}).clubEventCover20235,true);
 assert.equal(eventTeam({CONTEXT:'production',KX_ENABLE_EVENT_PROFESSIONAL_PARTICIPATION_20235_PRODUCTION:'true'}).eventProfessionalParticipation20235,false);
 assert.equal(eventTeam({...teamProd,KX_ENABLE_EVENT_PROFESSIONAL_PARTICIPATION_20235_PRODUCTION:'true'}).eventProfessionalParticipation20235,true);
 const clubCoverAndroid=androidArtifactConfig(releaseConfig(window.UW_CONFIG,{...teamPreview,KX_ENABLE_CLUB_EVENT_COVER_20235_PREVIEW:'true',KX_ENABLE_EVENT_PROFESSIONAL_PARTICIPATION_20235_PREVIEW:'true'}),teamPreview);
 assert.equal(clubCoverAndroid.release.backendCapabilities.clubEventCover20235,false);
 assert.equal(clubCoverAndroid.release.backendCapabilities.eventProfessionalParticipation20235,false);

 const ticket='KX_ENABLE_EVENT_TICKET_CAMERA_20212_PREVIEW';
 assert.equal(capabilities(isolated).eventTicketCamera20212,false);
 const ticketCfg=releaseConfig(window.UW_CONFIG,{...isolated,[ticket]:'true'});
 assert.equal(ticketCfg.release.backendCapabilities.eventTicketCamera20212,true);
 assert.equal(releasePermissionsPolicy(ticketCfg,isolated),'camera=(self), geolocation=(), microphone=()');
 assert.equal(releasePermissionsPolicy(androidArtifactConfig(ticketCfg,isolated),isolated),'camera=(), geolocation=(), microphone=()');
 assert.equal(capabilities({CONTEXT:'production'}).eventTicketCamera20212,false);
 const ticketProd=releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_EVENT_TICKET_CAMERA_20212_PRODUCTION:'true'});
 assert.equal(ticketProd.release.backendCapabilities.eventTicketCamera20212,true);
 assert.equal(releasePermissionsPolicy(ticketProd,{CONTEXT:'production'}),'camera=(self), geolocation=(), microphone=()');
 assert.equal(releasePermissionsPolicy({...ticketProd,release:{...ticketProd.release,webUrl:'https://staging.invalid'}},{CONTEXT:'production'}),'camera=(), geolocation=(), microphone=()');
 const credentialProd=releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_CREDENTIAL_CAMERA_20233_PRODUCTION:'true'});
 assert.equal(credentialProd.release.backendCapabilities.credentialCamera20233,true);
 assert.equal(credentialProd.release.backendCapabilities.eventSportCamera20212,false);
 assert.equal(releasePermissionsPolicy(credentialProd,{CONTEXT:'production'}),'camera=(self), geolocation=(), microphone=()');
 const credentialPreview=releaseConfig(window.UW_CONFIG,{...isolated,KX_ENABLE_CREDENTIAL_CAMERA_20233_PREVIEW:'true'});
 assert.equal(credentialPreview.release.backendCapabilities.credentialCamera20233,true);
 assert.equal(releasePermissionsPolicy(credentialPreview,isolated),'camera=(self), geolocation=(), microphone=()');
 assert.equal(releasePermissionsPolicy(androidArtifactConfig(credentialPreview,isolated),isolated),'camera=(), geolocation=(), microphone=()');

 const cfg=releaseConfig(window.UW_CONFIG,{...isolated,[camera]:'true',KX_ENABLE_EVENT_SPORT_CONTROL_PREVIEW:'true',KX_ENABLE_EVENT_SPORT_CONTROL_WITHDRAWALS_PREVIEW:'true'});
 assert.equal(releasePermissionsPolicy(cfg,isolated),'camera=(self), geolocation=(), microphone=()');
 assert.equal(releasePermissionsPolicy(cfg,{CONTEXT:'production'}),'camera=(), geolocation=(), microphone=()');
 assert.equal(releasePermissionsPolicy(androidArtifactConfig(cfg,isolated),isolated),'camera=(), geolocation=(), microphone=()');
}
// Sport-control consent creation requires the independent withdrawal UI, and both are demo-only.
{
 const isolated={CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'};
 const main='KX_ENABLE_EVENT_SPORT_CONTROL_PREVIEW',withdrawal='KX_ENABLE_EVENT_SPORT_CONTROL_WITHDRAWALS_PREVIEW';
 assert.equal(window.UW_CONFIG.release.backendCapabilities.eventSportControl,false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...isolated,[main]:'true'}).release.backendCapabilities.eventSportControl,false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...isolated,[withdrawal]:'true'}).release.backendCapabilities.eventSportControlWithdrawals,true);
 assert.equal(releaseConfig(window.UW_CONFIG,{...isolated,[main]:'true',[withdrawal]:'true'}).release.backendCapabilities.eventSportControl,true);
 assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',[main]:'true',[withdrawal]:'true',KX_ENABLE_EVENT_SPORT_CONTROL_PRODUCTION:'true',KX_ENABLE_EVENT_SPORT_CONTROL_WITHDRAWALS_PRODUCTION:'true'}).release.backendCapabilities.eventSportControl,false);
}
// Federation event registration sharing is opt-in and may be withdrawn independently.
for(const [context,base] of [['PRODUCTION',{CONTEXT:'production'}],['PREVIEW',{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'}]]){
 const share='KX_ENABLE_FEDERATION_EVENT_TRANSFER_'+context,withdraw='KX_ENABLE_FEDERATION_EVENT_TRANSFER_WITHDRAWALS_'+context;
 const dependencies=Object.fromEntries(['FEDERATION_AFFILIATIONS','FEDERATION_COORDINATION','FEDERATION_COMPETITIONS','EVENT_WORKSPACE'].map(n=>['KX_ENABLE_'+n+'_'+context,'true']));
 assert.equal(window.UW_CONFIG.release.backendCapabilities.federationEventTransfer,false);
 assert.equal(window.UW_CONFIG.release.backendCapabilities.federationEventTransferWithdrawals,false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[share]:'true'}).release.backendCapabilities.federationEventTransfer,false);
 const onlyWithdrawal=releaseConfig(window.UW_CONFIG,{...base,[withdraw]:'true'}).release.backendCapabilities;
 assert.equal(onlyWithdrawal.federationEventTransferWithdrawals,true);assert.equal(onlyWithdrawal.federationEventTransfer,false);
 const all={...base,...dependencies,[share]:'true',[withdraw]:'true'};
 assert.equal(releaseConfig(window.UW_CONFIG,all).release.backendCapabilities.federationEventTransfer,true);
 for(const dependency of Object.keys(dependencies))assert.equal(releaseConfig(window.UW_CONFIG,{...all,[dependency]:'false'}).release.backendCapabilities.federationEventTransfer,false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...all,[withdraw]:'false'}).release.backendCapabilities.federationEventTransfer,false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...all,[share]:'false'}).release.backendCapabilities.federationEventTransferWithdrawals,true);
}
// Persistent portrait creation must not open before the independent withdrawal route.
assert.equal(window.UW_CONFIG.release.backendCapabilities.sportIdPrivatePortrait,false);
for(const [context,base] of [['PRODUCTION',{CONTEXT:'production'}],['PREVIEW',{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'}]]){
 const persist='KX_ENABLE_SPORT_ID_PRIVATE_PORTRAIT_'+context,withdraw='KX_ENABLE_SPORT_ID_PRIVATE_PORTRAIT_WITHDRAWALS_'+context;
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[persist]:'true'}).release.backendCapabilities.sportIdPrivatePortrait,false);
 const onlyWithdraw=releaseConfig(window.UW_CONFIG,{...base,[withdraw]:'true'}).release.backendCapabilities;
 assert.equal(onlyWithdraw.sportIdPrivatePortraitWithdrawals,true);assert.equal(onlyWithdraw.sportIdPrivatePortrait,false);
 const both=releaseConfig(window.UW_CONFIG,{...base,[persist]:'true',[withdraw]:'true'}).release.backendCapabilities;
 assert.equal(both.sportIdPrivatePortrait,true);assert.equal(both.sportIdPrivatePortraitWithdrawals,true);
}
// Local portrait and private club card require an independent withdrawal path.
assert.equal(window.UW_CONFIG.release.backendCapabilities.privateClubCards,false);
assert.equal(window.UW_CONFIG.release.backendCapabilities.privateClubCardLocalPortrait,false);
for(const [context,base] of [['PRODUCTION',{CONTEXT:'production'}],['PREVIEW',{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'}]]){
 const card='KX_ENABLE_PRIVATE_CLUB_CARDS_'+context,withdraw='KX_ENABLE_PRIVATE_CLUB_CARD_WITHDRAWALS_'+context,portrait='KX_ENABLE_PRIVATE_CLUB_CARD_LOCAL_PORTRAIT_'+context;
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[card]:'true',[portrait]:'true'}).release.backendCapabilities.privateClubCards,false);
 const onlyWithdraw=releaseConfig(window.UW_CONFIG,{...base,[withdraw]:'true'}).release.backendCapabilities;
 assert.equal(onlyWithdraw.privateClubCards,false);assert.equal(onlyWithdraw.privateClubCardWithdrawals,true);assert.equal(onlyWithdraw.privateClubCardLocalPortrait,false);
 const baseCard=releaseConfig(window.UW_CONFIG,{...base,[card]:'true',[withdraw]:'true'}).release.backendCapabilities;
 assert.equal(baseCard.privateClubCards,true);assert.equal(baseCard.privateClubCardLocalPortrait,false);
 const all=releaseConfig(window.UW_CONFIG,{...base,[card]:'true',[withdraw]:'true',[portrait]:'true'}).release.backendCapabilities;
 assert.equal(all.privateClubCards,true);assert.equal(all.privateClubCardWithdrawals,true);assert.equal(all.privateClubCardLocalPortrait,true);
}
// 20220: delegated sports publication must never activate without an independent withdrawal path and the exact onboarding chain.
assert.equal(window.UW_CONFIG.release.backendCapabilities.clubFighterDelegation20220,false);
assert.equal(window.UW_CONFIG.release.backendCapabilities.clubFighterDelegationWithdrawals20220,false);
for(const [context,base] of [['PRODUCTION',{CONTEXT:'production'}],['PREVIEW',{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'}]]){
 const gate=(name)=>'KX_ENABLE_'+name+'_'+context;
 const grant=gate('CLUB_FIGHTER_DELEGATION'),withdraw=gate('CLUB_FIGHTER_DELEGATION_WITHDRAWALS');
 const chain=Object.fromEntries(['CLUB_CARD_ONBOARDING','CLUB_CARD_ONBOARDING_WITHDRAWALS','PRIVATE_CLUB_CARDS','PRIVATE_CLUB_CARD_WITHDRAWALS'].map(n=>[gate(n),'true']));
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[grant]:'true',...chain}).release.backendCapabilities.clubFighterDelegation20220,false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[withdraw]:'true'}).release.backendCapabilities.clubFighterDelegationWithdrawals20220,true);
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[grant]:'true',[withdraw]:'true'}).release.backendCapabilities.clubFighterDelegation20220,false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[grant]:'true',[withdraw]:'true',...chain}).release.backendCapabilities.clubFighterDelegation20220,true);
}
// 20220: public web portrait has its own independent withdrawal and adult directory gates.
assert.equal(window.UW_CONFIG.release.backendCapabilities.directoryWebPortrait,false);
assert.equal(window.UW_CONFIG.release.backendCapabilities.directoryWebPortraitWithdrawals,false);
for(const base of [{CONTEXT:'production'},{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'}]){
 const allow=base.CONTEXT==='production';
 const context=allow?'PRODUCTION':'PREVIEW',write='KX_ENABLE_DIRECTORY_WEB_PORTRAIT_'+context,withdraw='KX_ENABLE_DIRECTORY_WEB_PORTRAIT_WITHDRAWALS_'+context,pub='KX_ENABLE_PUBLIC_FIGHTER_DIRECTORY_PRODUCTION';
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[write]:'true',[pub]:'true'}).release.backendCapabilities.directoryWebPortrait,false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[withdraw]:'true'}).release.backendCapabilities.directoryWebPortraitWithdrawals,true);
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[write]:'true',[withdraw]:'true'}).release.backendCapabilities.directoryWebPortrait,false);
 assert.equal(releaseConfig(window.UW_CONFIG,{...base,[write]:'true',[withdraw]:'true',[pub]:'true'}).release.backendCapabilities.directoryWebPortrait,allow);
}
// A separate explicit rollout flag is mandatory; neither source config nor preview can activate production.
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production'}).release.backendCapabilities.oneoffCollections,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION:'true'}).release.backendCapabilities.oneoffCollections,true);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION:'true',KX_ENABLE_ONEOFF_NATIVE:'true'}).release.backendCapabilities.oneoffNative,false);
const isolatedCollections=releaseConfig(window.UW_CONFIG,{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake',KX_ENABLE_ONEOFF_COLLECTIONS_PREVIEW:'true'});
assert.equal(isolatedCollections.release.backendCapabilities.oneoffCollections,true);
assert.equal(isolatedCollections.release.backendCapabilities.oneoffNative,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake',KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION:'true'}).release.backendCapabilities.oneoffCollections,false);
assert.equal(isolatedCollections.release.backendCapabilities.oneoffCardCheckout,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION:'true'}).release.backendCapabilities.oneoffCardCheckout,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_ONEOFF_CARD_CHECKOUT_PRODUCTION:'true'}).release.backendCapabilities.oneoffCardCheckout,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'production',KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION:'true',KX_ENABLE_ONEOFF_CARD_CHECKOUT_PRODUCTION:'true'}).release.backendCapabilities.oneoffCardCheckout,true);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake',KX_ENABLE_ONEOFF_COLLECTIONS_PREVIEW:'true',KX_ENABLE_ONEOFF_CARD_CHECKOUT_PRODUCTION:'true'}).release.backendCapabilities.oneoffCardCheckout,false);
assert.equal(releaseConfig(window.UW_CONFIG,{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake',KX_ENABLE_ONEOFF_COLLECTIONS_PREVIEW:'true',KX_ENABLE_ONEOFF_CARD_CHECKOUT_PREVIEW:'true'}).release.backendCapabilities.oneoffCardCheckout,true);
const target=path.join(root,'publish');
if(await fs.stat(target).catch(()=>null)){
 assert.equal(await fs.stat(path.join(target,'qa','activation-demo.html')).then(()=>true,()=>false),false,'local demo walkthrough must not be published');
 for(const name of ['demo-sport','demo-showcase','demo-events'])assert.equal(await fs.stat(path.join(target,'assets',name)).then(()=>true,()=>false),false);
 const examples=await import(new URL('../publish/js/modules/sport-examples.js',import.meta.url));assert.equal(examples.SPORT_EXAMPLES.length,0);
 const guide=await import(new URL('../publish/js/modules/sport-card-guide-model.js',import.meta.url));
 assert.equal(guide.SPORT_CARD_GUIDE.length,3,'there are exactly three teaching cards, outside the live catalogue');
 for(const [index,row] of guide.SPORT_CARD_GUIDE.entries()){
  assert.equal(row.example,true);
  for(const key of ['id','social_id','athlete_id','profile_id','opponent_id'])assert.ok(row[key]==null);
  assert.equal(row.portrait,'./assets/brand/sport-card-guide/modelo-'+(index+1)+'.png');
  assert.ok(await fs.stat(path.join(target,row.portrait)));
 }
 const directory=await fs.readFile(path.join(target,'js/modules/sport-directory.js'),'utf8');
 assert.match(directory,/!viewer\?\.id\|\|viewer\.support_mode/);
 const clubs=await import(new URL('../publish/js/core/demo-directory.js',import.meta.url));assert.ok(clubs.DEMO_CLUBS.every(c=>c.demo===false));
 const artifact=JSON.parse(await fs.readFile(path.join(root,'artifacts/RELEASE_R307.json'),'utf8'));const nativeCfg={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'android/app/src/main/assets/www/config.js'),'utf8'),nativeCfg);if(['deploy-preview','branch-deploy'].includes(artifact.context)){assert.equal(nativeCfg.window.UW_CONFIG.supabase.enabled,false);assert.equal(nativeCfg.window.UW_CONFIG.supabase.anonKey,'');assert.equal(nativeCfg.window.UW_CONFIG.supabase.url,'');}
 const csp=await fs.readFile(path.join(target,'_headers'),'utf8');assert.match(csp,/Content-Security-Policy/);assert.match(csp,/frame-src 'self' blob:;/);assert.match(csp,/object-src 'none';/);
 assert.match(csp,/Permissions-Policy: camera=\((?:self)?\), geolocation=\(\), microphone=\(\)/);
 if(artifact.context==='production'){assert.ok(csp.includes('Permissions-Policy: '+releasePermissionsPolicy(nativeCfg.window.UW_CONFIG,{CONTEXT:'production'})));assert.equal(nativeCfg.window.UW_CONFIG.release.backendCapabilities.eventSportCamera20212,false);if(artifact.backendCapabilities.eventTicketCamera20212===true||artifact.backendCapabilities.credentialCamera20233===true)assert.match(csp,/Permissions-Policy: camera=\(self\), geolocation=\(\), microphone=\(\)/);else assert.match(csp,/Permissions-Policy: camera=\(\), geolocation=\(\), microphone=\(\)/);}
}
console.log('PASS R307: legacy/new push and denied fallback; capabilities closed; examples loopback only; previews reject missing/production configuration; public demo assets excluded; three isolated teaching cards');

 // Persistent portrait UI may ship under explicit flags; actual upload remains independently gated by the DB proof.
 {
  const name='privateClubCardPersistentPortrait',base={CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'};
  const caps=env=>releaseConfig(window.UW_CONFIG,env).release.backendCapabilities;
  assert.equal(caps({CONTEXT:'production',KX_ENABLE_PRIVATE_CLUB_CARD_PERSISTENT_PORTRAIT_PRODUCTION:'true',KX_ENABLE_PRIVATE_CLUB_CARDS_PRODUCTION:'true',KX_ENABLE_PRIVATE_CLUB_CARD_WITHDRAWALS_PRODUCTION:'true'})[name],true);
  assert.equal(caps({CONTEXT:'production',KX_ENABLE_PRIVATE_CLUB_CARD_PERSISTENT_PORTRAIT_PRODUCTION:'true'})[name],false);
  assert.equal(caps({CONTEXT:'production',KX_ENABLE_PRIVATE_CLUB_CARDS_PRODUCTION:'true',KX_ENABLE_PRIVATE_CLUB_CARD_WITHDRAWALS_PRODUCTION:'true'})[name],false);
  assert.equal(caps({...base,KX_ENABLE_PRIVATE_CLUB_CARD_PERSISTENT_PORTRAIT_PREVIEW:'true'})[name],false);
  assert.equal(caps({...base,KX_ENABLE_PRIVATE_CLUB_CARD_PERSISTENT_PORTRAIT_PREVIEW:'true',KX_ENABLE_PRIVATE_CLUB_CARDS_PREVIEW:'true',KX_ENABLE_PRIVATE_CLUB_CARD_WITHDRAWALS_PREVIEW:'true'})[name],true);
 }

// Separate 20226 photo choices: no write without all onboarding/card withdrawal gates. The revocation path remains available independently.
for(const [context,base] of [['PRODUCTION',{CONTEXT:'production'}],['PREVIEW',{CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'}]]){
 const keys=['CLUB_CARD_PHOTO_ONBOARDING_20226','CLUB_CARD_PHOTO_CHOICES_WITHDRAWALS_20226','CLUB_CARD_ONBOARDING','CLUB_CARD_ONBOARDING_WITHDRAWALS','PRIVATE_CLUB_CARDS','PRIVATE_CLUB_CARD_WITHDRAWALS'].map(n=>'KX_ENABLE_'+n+'_'+context);
 const full=Object.fromEntries(keys.map(k=>[k,'true']));
 const cap=env=>releaseConfig(window.UW_CONFIG,{...base,...env}).release.backendCapabilities;
 assert.equal(cap({}).privateClubCardPhotoOnboarding20226,false);
 assert.equal(cap({[keys[1]]:'true'}).privateClubCardPhotoChoicesWithdrawals20226,true);
 assert.equal(cap(full).privateClubCardPhotoOnboarding20226,true);
 for(const k of keys)assert.equal(cap({...full,[k]:'false'}).privateClubCardPhotoOnboarding20226,false);
}
