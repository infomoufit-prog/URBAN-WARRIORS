import test from 'node:test';import assert from 'node:assert/strict';import {buildEligible,ARCHIVE_URL,ARCHIVE_SHA256,MEMBER,BASE} from '../scripts/provision-ffmpeg-preview.mjs';
test('explicit Netlify x64 preview only, immutable HTTPS archive and single member',()=>{
const env={NETLIFY:'true',CONTEXT:'deploy-preview',KX_EVENT_MEDIA_PROVISION:'1'};
assert.equal(buildEligible(env,'linux','x64'),true);assert.equal(buildEligible({...env,CONTEXT:'branch-deploy'},'linux','x64'),true);
for(const [e,p,a] of [[{},'linux','x64'],[{...env,CONTEXT:'production'},'linux','x64'],[env,'win32','x64'],[env,'linux','arm64']])assert.equal(buildEligible(e,p,a),false);
assert.equal(buildEligible({...env,CONTEXT:'production',KX_EVENT_MEDIA_PROVISION_PRODUCTION:'1',KX_ENABLE_EVENT_WORKSPACE_PRODUCTION:'true',KX_ENABLE_EVENT_MEDIA_RELEASE:'true'},'linux','x64'),true);
assert.match(ARCHIVE_URL,/https:\/\/github\.com\/.+\/autobuild-2026-12-18-12-47\//);
assert.match(ARCHIVE_SHA256,/^[a-f0-9]{64}$/);assert.equal(MEMBER,BASE+'/bin/ffmpeg');
});
