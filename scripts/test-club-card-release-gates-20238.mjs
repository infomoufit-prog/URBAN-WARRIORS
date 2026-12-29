import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import vm from 'node:vm';
import {releaseConfig,androidArtifactConfig} from './production-artifact.mjs';
const ctx={window:{}};vm.runInNewContext(await fs.readFile(new URL('../web/config.js',import.meta.url),'utf8'),ctx);const cfg=ctx.window.UW_CONFIG;
const flags=['privateClubCardPhotoFlow20238','privateClubCardFederationSeal20238'];const vars=['PRIVATE_CLUB_CARD_PHOTO_FLOW_20238','PRIVATE_CLUB_CARD_FEDERATION_SEAL_20238'];
const allOff=c=>flags.forEach(f=>assert.equal(c.release.backendCapabilities[f],false,f));
assert.ok(cfg.release.build>=20238);allOff(cfg);allOff(releaseConfig(cfg,{CONTEXT:'production'}));
const prodAll=Object.fromEntries(vars.map(v=>['KX_ENABLE_'+v+'_PRODUCTION','true']));const previewAll=Object.fromEntries(vars.map(v=>['KX_ENABLE_'+v+'_PREVIEW','true']));
const prod={CONTEXT:'production'},prereq={KX_ENABLE_PRIVATE_CLUB_CARDS_PRODUCTION:'true',KX_ENABLE_PRIVATE_CLUB_CARD_WITHDRAWALS_PRODUCTION:'true'};
allOff(releaseConfig(cfg,{...prod,...prereq}));allOff(releaseConfig(cfg,{...prod,...prodAll}));allOff(releaseConfig(cfg,{...prod,...prereq,...previewAll}));
let both=releaseConfig(cfg,{...prod,...prodAll,...prereq});for(let f of flags)assert.equal(both.release.backendCapabilities[f],true);
for(let f of flags){const i=flags.indexOf(f);const one=releaseConfig(cfg,{...prod,...prereq,['KX_ENABLE_'+vars[i]+'_PRODUCTION']:'true'});assert.equal(one.release.backendCapabilities[f],true);assert.equal(one.release.backendCapabilities[flags[1-i]],false);}
const pre={CONTEXT:'deploy-preview',KX_TEST_SUPABASE_URL:'https://isolated-test.supabase.co',KX_TEST_WEB_URL:'https://staging.invalid',KX_TEST_SUPABASE_KEY:'sb_publishable_fake',KX_ENABLE_PRIVATE_CLUB_CARDS_PREVIEW:'true',KX_ENABLE_PRIVATE_CLUB_CARD_WITHDRAWALS_PREVIEW:'true'};
allOff(releaseConfig(cfg,{...pre,...prodAll}));const iso=releaseConfig(cfg,{...pre,...previewAll});for(let f of flags)assert.equal(iso.release.backendCapabilities[f],true);allOff(androidArtifactConfig(iso,pre));
const toml=await fs.readFile(new URL('../netlify.toml',import.meta.url),'utf8');for(let v of vars)assert.doesNotMatch(toml,new RegExp(`KX_ENABLE_${v}_PRODUCTION\\s*=\\s*['"]?true`));
console.log('PASS 20238 club photo/seal source and production OFF, independent flags, club safeguards, preview isolated, native preview off');
