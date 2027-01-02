import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {releaseConfig,androidArtifactConfig,releasePermissionsPolicy} from './production-artifact.mjs';
const root=path.resolve(import.meta.dirname,'..');
const base=JSON.parse(await fs.readFile(path.join(root,'review/ux-acceptance-20251/frozen-boundary.json'),'utf8'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const arenaGates=['clubEventMediaNext','arenaRealtime','arenaAwards20255','arenaPrivatePortraitNext','arenaPrivatePortraitWithdrawalsNext'];
const beforeArena=x=>{const y=structuredClone(x);for(const n of arenaGates)delete y[n];return y;};
const digestConfig=x=>{const y=structuredClone(x);y.release.backendCapabilities=beforeArena(y.release.backendCapabilities);for(const k of ['revision','version','build','backendVersion'])delete y.release[k];return sha(JSON.stringify(y));};
const walk=async(dir)=>{const items=await fs.readdir(path.join(root,dir),{withFileTypes:true});let out=[];for(const item of items){const p=path.posix.join(dir,item.name);if(item.isDirectory())out.push(...await walk(p));else if(item.isFile()&&p.endsWith('.sql'))out.push(p);}return out;};
let count=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);count++;};
for(const file of ['web/config.js','dist/config.js','android/app/src/main/assets/www/config.js']){
 const c={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,file),'utf8'),c);const v=c.window.UW_CONFIG;eq(digestConfig(v),base.configDigest,file+' UX-only configuration (except version)');
 eq(Object.keys(v.release.backendCapabilities).length,base.capabilityCount+arenaGates.length,file+' exact prior capabilities and four Arena and one private club media review-only additions');
 for(const [key,value] of Object.entries(base.capabilities))eq(v.release.backendCapabilities[key],value,file+' '+key+' default unchanged');
 for(const name of arenaGates)eq(v.release.backendCapabilities[name],false,file+' '+name+' default hard OFF');
}
for(const [file,digest] of Object.entries(base.guardFiles)){
 const raw=await fs.readFile(path.join(root,file));
 if(file==='netlify.toml'){
  const block='# Arena 20255 conditional UI/transport only. Server gates, private source consent and physical acceptance stay independent; no effect until authorized deployment.\n'+['ARENA_REALTIME','ARENA_AWARDS_20255','ARENA_PRIVATE_PORTRAIT_NEXT','ARENA_PRIVATE_PORTRAIT_SOURCE_NEXT','ARENA_PRIVATE_PORTRAIT_WITHDRAWALS_NEXT'].map(n=>'KX_ENABLE_'+n+'_PRODUCTION = "true"\n').join('');
  const full=raw.toString('utf8'),nextBlock='# Private club media replaces the legacy UI only in the exact approved production artifact; server rollout remains closed.\nKX_ENABLE_CLUB_EVENT_MEDIA_NEXT_PRODUCTION = "true"\n';eq(full.split(nextBlock).length,2,'one exact additional private club event media env');const toml=full.replace(nextBlock,'');eq(toml.split('[context.production.environment]\n'+block).length,2,'one exact Arena-only production opt-in block');eq(sha(toml.replace(block,'')),digest,'all previous Netlify settings byte-exact');
  eq(sha(toml),'4122975986b7162e70347d50fef7fd37374687a15f8d206226007c0091afe255','exact reviewed Netlify Arena opt-ins only');
 }else eq(sha(raw),file==='scripts/production-artifact.mjs'?'a3bf6314b6d00ddf2d4d584beb453148c8f58dbcf9cb39bb1b6d4faa719bd6e0':digest,file+' exact original policy or reviewed conditional Arena opt-ins');
}
// The 20253 correction authorizes exactly three new isolated finance review SQL files,
// plus two documentation-only nutrition eligibility SQL files. Preserve the hash
// of every one of the original 1066 files; only these exact paths/hashes may be added.
const reviewedAdditions={
 'supabase/deploy/core_2027_event_publication_courtesy_REVIEW.sql':'f7e708091261c2a2cc3f97601bafa2b67202a94b6b65e5b7a3d0916674dfb7cf',
 'supabase/deploy/core_2027_mesa_federation_partner_REVIEW.sql':'aff0f62a8b791eee118e43df5e78526c4d34ba48e394f16de1fe4d676328980b',
 'supabase/deploy/core_2027_owner_catalog_courtesy_REVIEW.sql':'8622b48096f79801728e5cedcb20aaaf5c7b5ac62d9731ef3e60b0d0383ff8b9',
 'supabase/deploy/core_2027_owner_media_credentials_REVIEW.sql':'c3eddbba4bd83a1b4295006114cbdc67176afbc0f341c57d953436e4c0e9ce97',
 'supabase/deploy/core_2027_owner_privacy_controls_REVIEW.sql':'a9545c16a01798d3b3b9d8546b47a46213788f1a5906962817373f7f3e7d3929',
 'supabase/deploy/core_2027_owner_selected_event_index_REVIEW.sql':'18ad08d9db5867b26ed0e0afe27b128211c17bb3fb25282a0014dbd1a92dd4b5',
 'supabase/deploy/core_2027_owner_team_controls_REVIEW.sql':'cddfcc9b2abc8918f180f1bd5de8922a18972cce3cac62ebdfc62944b95d6eaf',
 'supabase/deploy/core_2027_owner_ticket_courtesy_REVIEW.sql':'61722e18c54da5c0386f5f1936776d17d99534f745a11671e3b10c46b5eb7261',
 'supabase/deploy/core_2027_owner_work_center_REVIEW.sql':'7b26e884ed4a63b1a729dadb00f14f80a4755131edfe43b524348567c751f9b8',
 'supabase/rollback/core_2027_owner_privacy_controls_ROLLBACK.sql':'3b927ea85cd4c836cd54ec21aa02c7038a44bd691218db6aeb436d01b4645103',
 'supabase/rollback/core_2027_owner_team_controls_ROLLBACK.sql':'ebc0d0f1c4d11ad2697db1219e065dadec67fd03afc1cb4783473f4eb26f9d16',
 'supabase/rollbacks/core_2027_mesa_federation_partner_ROLLBACK_REVIEW.sql':'25ee4a227d08fb0cf0d5408e598b21021df50d52a329518346dbf2e52e15aa98',
 'supabase/rollbacks/core_2027_owner_catalog_courtesy_DISABLE_REVIEW.sql':'022294db7c7919ba39304f0fb7ee9be9d76d3355361356ecd75d30330e3aeb87',
 'supabase/rollbacks/core_2027_owner_media_credentials_DISABLE_REVIEW.sql':'2f4bf87e98f2b7ede9072293fd2236b1bb38e9be7a1be4de236271afe98db99d',
 'supabase/rollbacks/core_2027_owner_selected_event_index_DISABLE_REVIEW.sql':'8118ded83192d3b614136dee0c8f1a8ab10126f144b2ea9ca6d355ffa6864fe9',
 'supabase/rollbacks/core_2027_owner_ticket_courtesy_DISABLE_REVIEW.sql':'520ae1ea7ed03da99fdef6af387028e93fc200477dbf35c801084acbd6105056',

 'supabase/deploy/core_2027_owner_account_lookup_minimization_REVIEW.sql':'a43433beb49d270a50354808a08ea3c5b07bd94a06757852cb59139b3704ef94',
 'supabase/deploy/core_2027_owner_qa_review_REVIEW.sql':'8050ec7ecceed91d0b46eaee5fd2d23c1c674f5206e5dba93fdaa6a8cef10eb1',
 'supabase/deploy/core_2027_event_compliance_r630_PREFLIGHT_READONLY.sql':'ca9a4bbee646ea0d4f883131b2a39656b500d09046946ec8e8bb32468e32dfaf',
 'supabase/deploy/core_2027_owner_platform_finance_REVIEW.sql':'a9f5d8549c5845a791a746089ab4a3d88c7e8c73a6cf0058943bee91f87a7ec9',
 'supabase/rollbacks/core_2027_owner_platform_finance_DISABLE_REVIEW.sql':'77e0b40026afacdd270d3905255ecc4b73904c6238de9d48832605dd15832135',
 'supabase/deploy/core_2027_owner_commercial_operations_REVIEW.sql':'ce9472e89ceaa3340f58678c7c5915eb0807c74070f817ea981f1b2c6549afaf',
 'supabase/rollbacks/core_2027_owner_commercial_operations_DISABLE_REVIEW.sql':'a8f6e619f5aefe2e4941220d72c0a5ccefb32e47dff098f031164c19ede97aee',
 'supabase/deploy/core_2027_event_compliance_mutation_hardening_REVIEW.sql':'941174eae6dcd8466d18f5742156450162299f2f90c25a5fd579436a1f2d636f',
 'supabase/deploy/core_2027_event_compliance_diagnostic_REVIEW.sql':'c4556dec5b851eab4163e9bbf5741d601a9a48061cfc5e6ba632fb48603acb23',
 'review/mesa-combate/desk-history-premium-organizers-20270101_INSTALL.sql':'2d88889e8934701fad3aff24fce8cabee6dafb652145d83e2a3eb7c2bc11c94b',
 'review/mesa-combate/desk-premium-organizers-20270101_REVIEW.sql':'7ba0d12d3ae2008c481e4af747bb20d4a3f3e477dc147ccfde138af3d2235179',
 'review/mesa-combate/desk-premium-organizers-20270101_ROLLBACK.sql':'a4a493b45476ed4d7fde7b0d611f8e5076b27fcc67e21cd913bf27c37218ba0c',
 'review/mesa-combate/desk-ring-premium-organizers-20270101_INSTALL.sql':'f75b861039d87264708328c4354b2a6cb60ccd683c31598c3f4e2675f7715f7e',
 'review/mesa-combate/desk-ring-premium-organizers-20270101_REVIEW.sql':'5c8fc3c83c3cfbda036a8c5b113989afd1d72b8e13c531d5241426029bed5c72',
 'supabase/deploy/core_2027_owner_direct_profile_benefit_REVIEW.sql':'bd634b850ec295d03f4f36aa9dcce219ab0d463869ba3067959117ee23205df7',
 'supabase/rollbacks/core_2027_owner_direct_profile_benefit_DISABLE_REVIEW.sql':'961fccdd96ac00e231930b53c4841095579721eabf3ce80741df68d63abd5cf7',
 'supabase/deploy/core_2027_owner_club_administration_REVIEW.sql':'df8e3cd6b6dc4bfeb9bb8808a0e43e1a44e43efa4a3bed74feaef71ad06403aa',
 'supabase/deploy/core_2027_owner_plan_bonus_templates_REVIEW.sql':'befddf0d902835565729045145fed2ad22d619842e26842c3fb9ab9f10eef0db',
 'supabase/deploy/core_2027_finance_exempt_projection_20253_PREFLIGHT_READONLY.sql':'2e51123ce223c011741fef32d9c63d5cf811a01cb8094e1819a971bea0015f61',
 'supabase/deploy/core_2027_finance_exempt_projection_20253_REVIEW.sql':'c0eed57a2696d9080139d32fe8687b40499cf179ecb472b5284446a4365f0a3d',
 'supabase/rollbacks/core_2027_finance_exempt_projection_20253_rollback_REVIEW.sql':'934b61705030170a6f9372152fd89f469c00bf8b5fd23d91076374b64cb5aae7',
 'docs/review/nutrition-competitor-eligibility-20253_REVIEW.sql':'c4e8325463ffa430970fcc2562199d252cd7719486255ced1d5f7e1a7509bcf9',
 'docs/review/nutrition-competitor-eligibility-20253_ROLLBACK.sql':'c2e40e4b53dbc4b5e0d41c56b25b2f03105b9268b03dda3631a819942344b958',
 'supabase/deploy/core_2027_arena_realtime_PREFLIGHT.sql':'53e4a2cfcaf3224dee2e6764de8d9113c8a10e744b11c1563b51532c21407719',
 'supabase/deploy/core_2027_arena_realtime_REVIEW.sql':'79ea8d1c4966fddc58074083b8bb1accbd7ba41996a19fe72e16108554688acf',
 'supabase/rollbacks/core_2027_arena_realtime_ROLLBACK.sql':'96e6081734073d47672e51b419350f5a17529b5875ea053697dcbf56f1e1ac2b',
 'review/arena-awards/arena-awards-review.sql':'59e05445f9e7520857ad044cc5d990d8d838258c9158f0378a5bc199cb156ee2',
 'review/arena-awards/preflight-read-only.sql':'6ee6420b561afe98d92b1ee7927188a95c75c5c9e3c4f45bbdf946ed0b03b5a1',
 'docs/review/arena-private-portrait-next_REVIEW.sql':'a2c06c2bc6c80fd833d0af964a780124a81530631afa40754d18da09692c0c5d',
 'docs/review/arena-private-portrait-next_DISABLE.sql':'77fd576f70c389b92cdd7e06aa3c7263020c03dc70606289e31be39ea78c4384',
 'docs/review/arena-private-portrait-next_SCHEDULE_REVIEW.sql':'c23bc62110c24d355134c7629aa0d17e456fe18fda8374563f058309acb49524',
 'docs/review/event-public-fight-visibility-20256_PREFLIGHT.sql':'692cab5717e4e5aabd399447264c12230c4b09cb55c7a37625d437e1977ef711',
 'docs/review/event-public-fight-visibility-20256_REVIEW.sql':'c17c526d8d052eff78180569a68b6854a95fce3bbedaed624f0cca541edc0fc2',
 'docs/review/event-public-fight-visibility-20256_ROLLBACK.sql':'6216d2e4d8a617b5ab7df57066833cc139661a130f771da36a4cc697eb7ec0f2',
 'docs/review/event-public-linked-media-visibility-20256_PREFLIGHT.sql':'0a011140caf9e5a08411f521a76bd0efea14491b149cf178119168dcc5c35462',
 'docs/review/event-public-linked-media-visibility-20256_REVIEW.sql':'2fa43cb674c6222bd22a23150013fb7a58b758e2c93539afa8ba1b2ebe967711',
 'docs/review/event-public-linked-media-visibility-20256_ROLLBACK.sql':'0b7a9a71e6e0b2548e5337c4ed40273b526b87affc5de156018198cef2803998',
 'docs/review/club-event-media-next_DISABLE.sql':'5966fa47a0cef54ef1cf8bd8e4aa549554b2bab9754da950fc1b061c797e6ea0',
 'docs/review/club-event-media-next_REVIEW.sql':'573572c5f3101a9af6eb88d51866e0977cb25f5f6d3b49c81a9bf0cab329db62',
 'docs/review/club-event-media-next_SCHEDULE_REVIEW.sql':'50375b5588b04f3a4a3fb06f27e94036ea498f0cd6261163870ec31341921acd',
 'supabase/deploy/core_2027_public_arena_routes_20257_PREFLIGHT.sql':'2baa42f79e333d90f005c5bd9a0e0482d0b30cf2c4f47426082bce999c1e5ca3',
 'supabase/deploy/core_2027_public_arena_routes_20257_REVIEW.sql':'d1856fb2c15693253a17fb0537801a729069ba69bbd008da653408243349bbdb',
 'supabase/rollbacks/core_2027_public_arena_routes_20257_ROLLBACK.sql':'eea1e2930e78136d9eaf1deb2d3643907d26e59c5f148277a5974db50b124f45'
};
for(const [n,digest] of Object.entries(reviewedAdditions))eq(sha(await fs.readFile(path.join(root,n))),digest,'exact operator-reviewed addition '+n);
const allNames=(await Promise.all(['supabase','review'].map(walk))).flat().sort();
const scopedAdditions=Object.keys(reviewedAdditions).filter(n=>n.startsWith('supabase/')||n.startsWith('review/')).sort();
eq(allNames.filter(n=>Object.hasOwn(reviewedAdditions,n)),scopedAdditions,'only exact reviewed additions outside original frozen inventory');
eq(allNames.length,base.sqlCount+scopedAdditions.length,'no other new or removed SQL');
const names=allNames.filter(n=>!Object.hasOwn(reviewedAdditions,n));eq(names.length,base.sqlCount,'original frozen SQL count unchanged');const sql=createHash('sha256');for(const n of names)sql.update(n+'\0'+sha(await fs.readFile(path.join(root,n)))+'\0');eq(sql.digest('hex'),base.sqlDigest,'all original SQL files exact frozen baseline');
const c={window:{}};vm.runInNewContext(await fs.readFile(path.join(root,'web/config.js'),'utf8'),c);const v=c.window.UW_CONFIG;
const forged=structuredClone(v);for(const n of [...base.neverOpen,...base.independent,...arenaGates])forged.release.backendCapabilities[n]=true;
const prod={CONTEXT:'production'},preview={CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake'};
const hashJson=x=>sha(JSON.stringify(x));
for(const env of [prod,preview,{CONTEXT:'local'}])for(const mode of ['normal','forged']){
 const e={...env};if(mode==='forged')e.KX_ENABLE_CLUB_EVENT_MEDIA_NEXT_PRODUCTION=e.KX_ENABLE_CLUB_EVENT_MEDIA_NEXT_PREVIEW='true';if(mode==='forged')for(const name of [...base.forgeEnv,...['ARENA_REALTIME','ARENA_AWARDS_20255','ARENA_PRIVATE_PORTRAIT_NEXT','ARENA_PRIVATE_PORTRAIT_SOURCE_NEXT','ARENA_PRIVATE_PORTRAIT_WITHDRAWALS_NEXT'].flatMap(n=>['KX_ENABLE_'+n+'_PRODUCTION','KX_ENABLE_'+n+'_PREVIEW'])])e[name]='true';
 const cfg=releaseConfig(mode==='forged'?forged:v,e),apk=androidArtifactConfig(cfg,e),expected=base.scenarios[env.CONTEXT+':'+mode];
 eq(hashJson(beforeArena(cfg.release.backendCapabilities)),expected.web,'exact baseline web policy '+env.CONTEXT+':'+mode);
 eq(hashJson(beforeArena(apk.release.backendCapabilities)),expected.apk,'exact baseline APK policy '+env.CONTEXT+':'+mode);
 eq(hashJson(releasePermissionsPolicy(cfg,e)),expected.permissionsPolicy,'exact baseline permissions policy');
 for(const n of arenaGates){eq(cfg.release.backendCapabilities[n],false,n+' artifact hard OFF');eq(apk.release.backendCapabilities[n],false,n+' APK hard OFF');eq(androidArtifactConfig(forged,e).release.backendCapabilities[n],false,n+' raw forged APK hard OFF');}
 for(const n of base.neverOpen){eq(cfg.release.backendCapabilities[n],false,n+' remains hard OFF in '+env.CONTEXT);eq(apk.release.backendCapabilities[n],false,n+' remains hard OFF in APK');}
 if(mode==='normal')for(const n of base.independent){eq(cfg.release.backendCapabilities[n],false,n+' independent default OFF');eq(apk.release.backendCapabilities[n],false,n+' independent default OFF APK');}
 if(env.CONTEXT==='production')assert.match(releasePermissionsPolicy(cfg,e),/camera=\(\)/);
}
console.log('PASS '+count+' UX-only invariants: 20250 policy/config and all 1066 original SQL unchanged; only exact 20253, Arena and 20256 private/public media and 20257 public Arena route review SQL additions; all 110 original default capabilities and four new Arena and one private club media default-OFF, spoof denied and explicit production-only opt-ins preserved; no production camera');
