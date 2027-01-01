// REVIEW ONLY inventory verifier, no external database or mutations.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url)), repo=path.resolve(here,'../..');
const read=f=>fs.readFileSync(path.resolve(repo,f),'utf8');
const inventory=JSON.parse(read('review/owner-capability-enablement-20257/full-inventory.json'));
const A=inventory;
let checks=0; const ok=(x,m)=>{assert.ok(x,m);checks++},eq=(x,y,m)=>{assert.deepEqual(x,y,m);checks++};
const ids=(x,k)=>new Set(x.map(r=>r[k]));
eq(A.sourceBase,'3ef28c7e5ee1704384b06cc5133dd1f91cbd331c');eq(A.state,'review_only_no_writes');
eq(A.capabilities.length,72);eq(ids(A.capabilities,'id').size,72);
for(const c of A.capabilities){
 ok(c.group&&c.externalOverride===false);
 ok(c.planCodes.every(p=>A.planCatalog.some(x=>x.code===p)));
 ok(['literal_rpc_reference_only','generic_or_dynamic_consumer_trace_required'].includes(c.consumerEvidence));
 for(const f of c.frontend)ok(read(f).includes("'"+c.id+"'")||read(f).includes('"'+c.id+'"'));
}
eq(A.planCatalog.length,13);eq(A.planLimits.length,32);eq(A.planEdges.length,140);eq(A.baseEdges.length,43);eq(A.professionalSpecialtyEdges.length,28);eq(A.federationRoleEdges.length,29);
for(const key of ['planEdges','baseEdges','professionalSpecialtyEdges','federationRoleEdges'])for(const x of A[key])ok(A.capabilities.some(c=>c.id===x.capability));
for(const x of [...A.planEdges,...A.planLimits])ok(A.planCatalog.some(p=>p.code===x.plan));
const contract=JSON.parse(read('docs/ASSIST_CAPABILITY_CONTRACT.json')),sourceGates={...contract.legacyGateDefaults};
for(const feature of contract.features)for(const id of feature.gates){ok(!(id in sourceGates));sourceGates[id]=feature.defaults[id]}
eq(A.features,contract.features);eq(A.releaseGates.length,115);eq(ids(A.releaseGates,'id').size,115);
const ctx={window:{}};vm.runInNewContext(read('web/config.js'),ctx);
eq(JSON.stringify(Object.fromEntries(Object.entries(sourceGates).sort())),JSON.stringify(Object.fromEntries(Object.entries(ctx.window.UW_CONFIG.release.backendCapabilities).sort())),'source release defaults vs contract');
for(const row of A.releaseGates){ok(row.group);eq(row.defaultValue,sourceGates[row.id]);}
const catalog=JSON.parse(read('supabase/functions/_shared/usage-help-catalog.json')).guides;
const master=JSON.parse(read('supabase/functions/_shared/usage-help-master-r278.json')).articles;
const web=JSON.parse(read('web/assets/guides/usage-help-master-r278.json')).guides;
eq(A.guides.length,70);eq(ids(A.guides,'id').size,70);
for(const g of A.guides){ok(g.group&&g.guideOnly&&g.webPresent&&g.masterPresent);const live=catalog.find(x=>x.id===g.id);ok(live);eq(g.route,live.route??null); /* identity-create omits route; normalized as no route, not a navigation path. */ok(web.some(x=>x.id===g.id));ok(master.some(x=>x.guide_id===g.id))}
const ro=read('web/js/app.js').split('const routes={',2)[1].split('};',1)[0].trim();
let start=0,depth=0,quote=null,esc=false,parts=[];
for(let i=0;i<ro.length;i++){const c=ro[i];if(quote){if(esc)esc=false;else if(c==='\\')esc=true;else if(c===quote)quote=null;}else if(c==="'"||c==='"'||c===String.fromCharCode(96))quote=c;else if('([{'.includes(c))depth++;else if(')]}'.includes(c))depth--;else if(c===','&&depth===0){parts.push(ro.slice(start,i).trim());start=i+1}}
parts.push(ro.slice(start).trim());const actualRoutes=parts.filter(Boolean).map(p=>{const m=p.match(/^(?:'([^']+)'|(\w+))\s*:/);ok(m);return m[1]||m[2]});
eq(A.routes.map(x=>x.id),actualRoutes);eq(A.routes.length,48);for(const r of A.routes)ok(r.group&&r.navigationOnly);
const perms=read('web/js/core/permissions.js').split('PERMISSIONS = Object.freeze({',2)[1].split('});',1)[0];
const roles={};for(const m of perms.matchAll(/(\w+):\[([^\]]+)\]/g))roles[m[1]]=[...m[2].matchAll(/'([^']+)'/g)].map(x=>x[1]);
eq(roles,A.clubPermissions);eq(Object.keys(roles).length,22);
eq(fs.readdirSync(path.join(repo,'web/js/modules')).filter(x=>x.endsWith('.js')).sort().map(x=>'web/js/modules/'+x),A.moduleFiles);
eq(A.moduleFiles.length,155);eq(A.rpcLiteralCalls.length,497);eq(ids(A.rpcLiteralCalls,'name').size,497);
eq(A.rpcLiteralCalls.filter(x=>x.signatures.length).length,486);
eq(A.rpcLiteralCalls.filter(x=>x.state==='exact_name_missing').length,9);eq(A.rpcLiteralCalls.filter(x=>x.state==='dynamic_prefix_trace_required').length,2);
for(const rpc of A.rpcLiteralCalls){ok(rpc.grantable===false&&rpc.sourceFiles.length>0);for(const f of rpc.sourceFiles){const s=read(f);ok(s.includes("'"+rpc.name+"'")||s.includes('"'+rpc.name+'"'),rpc.name+' '+f)}}
eq(A.nativeOperations.length,82);for(const op of A.nativeOperations){ok(op.grantable===false&&Array.isArray(op.references)&&op.references.length>0&&op.group!=='unclassified');for(const f of op.sourceFiles){const s=read(f);ok(s.includes("'"+op.op+"'")||s.includes('"'+op.op+'"'))}}
console.log('PASS '+checks+' exact source crosswalk, captured metadata joins and no-override guards; no live grants or writes tested.');
