const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),styles=fs.readFileSync(path.join(root,'web/index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),{setPersonalWorkspaceNavigation}=await import('/js/ui/personal-navigation.js'),{openFederationStatistics}=await import('/js/modules/federation-statistics.js');
state.session={id:'qa',scope:'kombax',rol:'kombax',nombre:'QA'};setPersonalWorkspaceNavigation({profileId:'fed'});
window.allowed=['federation.licenses.read','federation.clubs.read','federation.federates.read'];
window.data={profile:{id:'fed',name:'DEMO · Federación Norte'},kpis:{federates_active:73,licenses_pending:4,licenses_expiring:6,clubs_active:12},clubs:[{club_id:'c1',club_name:'DEMO Club Atlas'},{club_id:'c2',club_name:'DEMO Club Horizonte'},{club_id:'c3',club_name:'DEMO Club Impacto'}],licenses:Array.from({length:24},(_,i)=>({id:''+i,status:i<16?'active':i<20?'submitted':i<22?'expired':'cancelled',discipline:['Boxeo','Kickboxing','Muay Thai'][i%3],season:i<22?'2027':'2026',expires_at:new Date(Date.now()+(i%5===0?10:60)*86400000).toISOString(),club_id:'c'+(i%3+1),holder_name:'PERSONAL-HIDDEN',license_number:'PRIVATE-REF'}))};
backend.globalReadRpc=async(fn,args)=>fn==='app_kombax_federation_team_has_capability_v200'&&args.p_federation_profile_id==='fed'&&window.allowed.includes(args.p_capability);
repos.federationLicenses.federationContext=async()=>structuredClone(window.data);
window.openStats=()=>openFederationStatistics({profileId:'fed',name:'DEMO · Federación Norte'});
window.switchScope=()=>setPersonalWorkspaceNavigation({profileId:'foreign'});window.resetScope=()=>setPersonalWorkspaceNavigation({profileId:'fed'});
await window.openStats();window.ready=true;
`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:width===1280?1350:1170},locale:'es-ES',serviceWorkers:'block'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.fulfill({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<link rel="stylesheet" href="/css/kombax-federation-statistics.css"><body><div id="app"></div><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.ready);
  const host=page.locator('[data-fed-statistics]');assert.equal(await host.locator('[data-stat-metric="licenses"]').innerText(),'24');assert.equal(await host.locator('[data-stat-chart]').count(),4);assert.doesNotMatch(await host.innerText(),/PERSONAL-HIDDEN|PRIVATE-REF/);assert.ok(await host.evaluate(n=>n.scrollWidth<=n.clientWidth+2));
  if([390,1280].includes(width))await page.screenshot({path:'/tmp/kx-fed-statistics-'+width+'.png'});
  await host.locator('[data-stat-filter="discipline"]').selectOption('Boxeo');assert.equal(await host.locator('[data-stat-metric="licenses"]').innerText(),'8');
  await host.locator('[data-stat-filter="discipline"]').selectOption('');
  if(width===390){await host.locator('[data-stat-export="summary"]').click();await host.locator('[data-stat-pdf] canvas:visible').waitFor({timeout:30000});assert.equal(await host.locator('a[download]').isVisible(),true);await page.screenshot({path:'/tmp/kx-fed-statistics-summary-390.png'});await host.locator('[data-stat-return]').click();}
  await page.evaluate(()=>window.data.licenses.pop());await host.locator('[data-stat-export="detailed"]').click();await page.waitForFunction(()=>document.querySelector('[data-stat-message]')?.textContent.includes('cambiado'));assert.equal(await host.locator('[data-stat-metric="licenses"]').innerText(),'23');
  if(width===1280){await host.locator('[data-stat-export="detailed"]').click();await host.locator('[data-stat-pdf] canvas:visible').waitFor({timeout:30000});await page.screenshot({path:'/tmp/kx-fed-statistics-detailed-1280.png'});await host.locator('[data-stat-return]').click();}
  await page.evaluate(()=>window.allowed=['federation.clubs.read']);await host.locator('[data-stat-refresh]').click();await page.waitForFunction(()=>document.querySelector('[data-stat-metric="clubsActive"]')?.textContent==='12');assert.equal(await host.locator('[data-stat-chart]').count(),0);
  await page.evaluate(()=>window.allowed=[]);await host.locator('[data-stat-refresh]').click();await host.locator('[role="alert"]').waitFor();assert.equal(await host.locator('[data-stat-metric]').count(),0);
  await page.evaluate(()=>window.switchScope());assert.equal(await host.count(),0);assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,'scope, filters, refreshed export, revocation and no overflow');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
