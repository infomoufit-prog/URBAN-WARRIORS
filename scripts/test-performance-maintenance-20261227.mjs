import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
for(const p of ['web/js/app.js','web/js/modules/finance-premium.js','web/js/modules/groups-members.js','web/js/core/backend.js','web/js/ui/club-card.js','web/service-worker.js']){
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
// Isolate the actual identity functions with controlled concurrent read fixtures.
const backendSource=read('web/js/core/backend.js');
const identitySource=backendSource.slice(backendSource.indexOf('async function globalIdentityFromAuth('),backendSource.indexOf('export const backend='));
const actor={id:'fixture-account',email:'fixture@example.invalid'};
let pending=[],selectedClub=null;
const hold=(name,value)=>new Promise(resolve=>pending.push({name,resolve:()=>resolve(value)}));
const club={id:'fixture-club',slug:'fixture-club',activo:true};
const fakeClient={session:{access_token:'fixture',user:actor},select:(table)=>table==='miembros_club'?hold('membership',[{club_id:club.id,rol:'direccion',clubes:club}]):hold('profile',[{nombre:'Fixture'}]),rpc:name=>hold(name,[])};
const identityVm=vm.createContext({client:fakeClient,qs:encodeURIComponent,platformContext:()=>hold('platform',{authorized:false}),platformLegalStatus:()=>hold('legal',{required:true}),accountBirthDateStatusSafe:()=>hold('birth',{required:false,age:30}),AuthExpiredError:class extends Error{},selectClubSlug:slug=>{selectedClub=slug;},clubSessionRole:(rows,chosen)=>({rol:chosen.rol,roles:[chosen.rol],chosen}),resolveClubSpaceRole:s=>s.rol,readClubSpacePreference:()=>null});
vm.runInContext(identitySource,identityVm);
const flush=()=>{const jobs=pending;pending=[];for(const job of jobs)job.resolve();};
const turn=()=>new Promise(resolve=>setImmediate(resolve));
let result=identityVm.globalIdentityFromAuth(actor);
assert.equal(pending.length,6,'all six independent global reads start before any completes');
flush();let session=await result;
assert.equal(session.id,actor.id);assert.equal(session.platform_legal_required,true);assert.equal(session.platform_admin,false);
result=identityVm.identityFromAuth(actor,club.slug);
assert.deepEqual(pending.map(x=>x.name),['membership']);
flush();await turn();assert.equal(pending.length,5,'five independent club reads start together after membership');
flush();session=await result;
assert.equal(selectedClub,club.slug);assert.equal(session.club_id,club.id);assert.equal(session.rol,'direccion');assert.equal(session.platform_legal_required,true);
result=identityVm.globalIdentityFromAuth(actor);
const rejected=assert.rejects(result);
fakeClient.session={access_token:'fixture-other',user:{id:'other-fixture'}};
flush();await rejected;
console.log('PASS maintenance syntax, static contracts, service-worker routing and parallel identity reads; real device performance not certified');
