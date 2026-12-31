const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const [width,height] of [[360,800],[390,844],[844,390],[1280,900]]){
 const page=await browser.newPage({viewport:{width,height},locale:'es-ES',serviceWorkers:'block'}),errors=[],external=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.origin);return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><aside id="sidebar"><button data-club-area="finance" class="nav-club-item active"><b>Mi cartera</b></button></aside><div id="app"><main id="main-view"></main></div></body>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
 return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{renderFinance}=await import('/js/modules/finance.js'),{clubAreaNavigationHtml,bindClubAreaNavigation}=await import('/js/ui/club-area-navigation.js'),{clubAreas}=await import('/js/core/club-navigation.js');
  const ids=['sessions','groups','catalog','attendance','progress','tracking','events','users','settings','documents','archive','federation-admin','plans-services','scopes','assist','migrations','profile'];
  const nav=ids.map(id=>({id,label:id}));let level='none',release;window.qa={read:0,writes:0,opened:[],state,renderFinance,level:v=>{level=v},delay:()=>{repos.scopes.context=()=>new Promise(resolve=>{release=resolve;});},release:v=>release({club_id:'fixture-club',finance_level:v}),areas:clubAreas(nav),draw(route){const host=document.getElementById('main-view');host.innerHTML=clubAreaNavigationHtml(nav,route);bindClubAreaNavigation(host);}};
  window.addEventListener('kx-club-route',e=>qa.opened.push(e.detail.route));
  state.session={id:'fixture-monitor',club_id:'fixture-club',scope:'club',rol:'monitor',active_club_role:'monitor',club:{nombre:'Club demo'}};state.route='finance';
  repos.scopes.context=async()=>({club_id:level==='forged'?'other-club':'fixture-club',finance_level:level==='forged'?'collect':level});repos.scopes.finance=async()=>{qa.read++;return [{socio_id:'fixture',cuota_id:'fixture-charge',socio_nombre:'Alumno demo',estado:'pendiente',finance_level:'receipts',importe:1234,saldo:1234,recibo_numero:'NO-LEAK',can_collect:true}]};repos.scopes.collect=async()=>{qa.writes++;throw Error('fixture no writes');};
 });
 for(const [route,area] of [['sessions','training'],['users','administration']]){
  await page.evaluate(r=>qa.draw(r),route);
  const primary=await page.locator('[data-kx-club-tab]').evaluateAll(nodes=>nodes.map(n=>n.dataset.kxClubTab)),secondary=await page.locator('[data-kx-club-section] option').evaluateAll(nodes=>nodes.map(n=>n.value).filter(Boolean));
  const canonical=await page.evaluate(a=>qa.areas.find(x=>x.id===a).items.map(x=>x.id),area);
  assert.deepEqual([...primary,...secondary].sort(),canonical.sort(),'all authorized routes exactly once');
  assert.equal(primary.length,3);await page.locator('[data-kx-club-tab]').nth(1).click();await page.locator('[data-kx-club-section]').selectOption(secondary[0]);
  assert.deepEqual(await page.evaluate(()=>qa.opened.slice(-2)),[primary[1],secondary[0]]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 }
 await page.evaluate(()=>qa.renderFinance());await page.getByText('Sin acceso financiero',{exact:true}).first().waitFor();
 assert.equal(await page.evaluate(()=>qa.read),0,'never fetch rows until scope confirms');assert.equal(await page.locator('[data-kx-monitor-finance-scope]').textContent(),'Sin acceso financiero');
 await page.evaluate(()=>{qa.level('forged');return qa.renderFinance()});assert.equal(await page.evaluate(()=>qa.read),0,'wrong club context cannot unlock rows');
 await page.evaluate(()=>{qa.level('status');return qa.renderFinance()});await page.getByText('Alumno demo',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>qa.read),1);assert.equal(await page.locator('.monitor-collect').count(),0);assert.doesNotMatch(await page.locator('#main-view').innerText(),/1234|1.234|NO-LEAK/);assert.equal(await page.locator('[data-kx-monitor-finance-scope]').textContent(),'Solo estado de pago');
 await page.evaluate(()=>{qa.delay();void qa.renderFinance()});await page.waitForFunction(()=>document.querySelector('.loading-card'));
 await page.evaluate(()=>{qa.state.session={id:'other',club_id:'other-club',rol:'monitor'};qa.state.route='members';document.getElementById('main-view').textContent='Otro contexto';qa.release('collect');});
 await page.waitForTimeout(100);assert.equal(await page.locator('#main-view').textContent(),'Otro contexto');assert.equal(await page.evaluate(()=>qa.read),1);assert.equal(await page.locator('[data-kx-monitor-finance-scope]').count(),0);assert.equal(await page.evaluate(()=>qa.writes),0);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();console.log('PASS',width,'authorized route hierarchy + scope denial/readback/tenant change; no writes');
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
