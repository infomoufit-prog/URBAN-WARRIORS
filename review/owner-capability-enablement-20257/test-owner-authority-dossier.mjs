// Owner authority dossier source validation, not live authorization.
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url)),repo=path.resolve(here,'../..');
const read=f=>fs.readFileSync(path.resolve(repo,f),'utf8');
const d=JSON.parse(read('review/owner-capability-enablement-20257/owner-authority-dossier.json'));
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const ok=x=>{assert.ok(x);n++};
eq(d.revision,'3ef28c7e5ee1704384b06cc5133dd1f91cbd331c');eq(d.state,'review_only_no_production_change');
eq(d.authorityRelations.length,133);eq(new Set(d.authorityRelations.map(x=>x.schema+'.'+x.relname)).size,133);
for(const row of d.authorityRelations)ok(row.genericOwnerOverride===false&&row.classification&&row.columns);
const methods=read('web/js/core/repositories.js').split('  platformAdmin:{',2)[1].split('  commercial:{',1)[0];
eq(d.repoMethods.length,55);
for(const m of d.repoMethods){ok(m.group&&m.status&&m.genericOverride===false);ok(new RegExp('(?:async\\s+)?'+m.name+'\\s*[:(]').test(methods));for(const rpc of m.rpcs)ok(methods.includes("'"+rpc+"'"));for(const f of m.uiFiles)ok(read(f).includes('repos.platformAdmin.'+m.name))}
eq(d.rpcLiterals.length,87);eq(d.rpcLiterals.filter(x=>x.found).length,83);eq(d.rpcLiterals.filter(x=>x.signatures.some(s=>s.auth)).length,82);ok(d.rpcLiterals.every(x=>x.signatures.every(s=>!s.anon)));
for(const r of d.rpcLiterals){ok(r.sourceFiles.length||r.repoMethods.length);for(const f of r.sourceFiles){const s=read(f);ok(s.includes("'"+r.name+"'")||s.includes('"'+r.name+'"'))}}
for(const a of d.actions)ok(a.family&&a.path&&a.authority&&a.status&&a.blanketOverride===false);
eq(d.actions.filter(x=>x.manualGrant).map(x=>x.id).sort(),['club_event_media','club_public_team','hq_media']);
eq(d.actions.find(x=>x.id==='event_promotions').status,'existing_scoped_gate_check_pending');
eq(d.verifiedDeploymentFlags.eventPromotionsP0,'unverified');
eq(d.productCapabilityLinks.length,0);
console.log('PASS '+n+' authority dossier source/crosswalk assertions, no actual grant/consent or external provider checks');
