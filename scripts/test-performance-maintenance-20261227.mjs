import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
for(const p of ['web/js/app.js','web/js/modules/finance-premium.js','web/js/modules/groups-members.js','web/js/ui/club-card.js','web/service-worker.js']){
  const check=spawnSync(process.execPath,['--check',fileURLToPath(new URL(p,root))],{encoding:'utf8'});
  assert.equal(check.status,0,check.stderr);
}
const finance=read('web/js/modules/finance-premium.js');
assert.ok(finance.includes("tab==='methods'?repos.payments.paymentMethodsStatus("));
assert.ok(finance.includes("tab==='payments'?integrityLoad():Promise.resolve(null)"));
assert.ok(finance.includes("paymentCenterSummaryHtml(connect,"));
assert.ok(finance.includes("integrityPanel(I)"));
assert.ok(finance.includes('sequence===renderSequence&&state.session===session'));
const app=read('web/js/app.js');
for(const key of ['kx:boot','kx:session-restore','kx:route:'])assert.ok(app.includes(key));
assert.ok(app.includes('performance.clearMeasures(name)'));
const members=read('web/js/modules/groups-members.js');
assert.ok(members.includes('activeLinks.get(m.id)||[]'));
assert.ok(members.includes('activeDocs.get(m.id)||[]'));
assert.ok(members.includes('sequence===memberRenderSequence'));
assert.ok(members.includes('const reload=()=>current()?renderMembers():undefined'));
const card=read('web/js/ui/club-card.js');
assert.ok(card.includes('Promise.all([rasterLogo(logo),Promise.all(expectedCrests.map(rasterLogo))])'));
assert.ok(card.includes('if(crestData.length!==expectedCrests.length)throw Error'));
for(const file of ['guides','consulting','private-training','resource-center','lifecycle','documents','work-scopes','community']){
  assert.ok(app.includes("deferredWorkspaceRenderer('./modules/"+file+".js'"));
  assert.ok(!new RegExp("import [^\\n]+ from ['\"]\\./modules/"+file+"\\.js['\"]").test(app));
}
const handlers={},requests=[],origin='https://example.test';
const worker=read('web/service-worker.js');
const fakeCache={match:async()=>undefined,put:async()=>{}};
vm.runInNewContext(worker,{URL,Request,self:{location:{origin},registration:{scope:origin+'/'},addEventListener:(name,fn)=>handlers[name]=fn},fetch:async(req,opts)=>{requests.push(opts?.cache||'default');return new Response('body',{headers:{'content-type':req.url.includes('.css')?'text/css':'text/javascript'}})},caches:{open:async()=>fakeCache}});
async function checkFetch(path,{destination='',mode='cors',headers={}}={},expected){
  requests.length=0;let response;
  handlers.fetch({request:{url:origin+path,method:'GET',destination,mode,headers:new Headers(headers)},respondWith:p=>response=p});
  if(response)await response;
  assert.equal(requests[0],expected,path);
}
await checkFetch('/js/app.js',{destination:'script'},'no-cache');
await checkFetch('/css/app.css?v=1',{destination:'style'},'no-cache');
await checkFetch('/config.js',{destination:'script'},'no-store');
await checkFetch('/service-worker.js',{destination:'script'},'no-store');
await checkFetch('/index.html',{mode:'navigate'},'no-store');
await checkFetch('/js/app.js',{destination:'script',headers:{authorization:'Bearer synthetic'}},'no-store');
await checkFetch('/.netlify/functions/private',{},'no-store');
await checkFetch('/js/app.js',{destination:'script',headers:{range:'bytes=0-9'}},'no-store');
console.log('PASS maintenance syntax, static contracts and service-worker routing; real device performance not certified');
