const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 let checks=0;
 try{
  for(const viewport of [{width:360,height:800},{width:390,height:844},{width:430,height:932},{width:844,height:390},{width:768,height:1024},{width:1280,height:800}]){
   const p=await browser.newPage({viewport});const errors=[],requests=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
   await p.goto(pathToFileURL(path.resolve('docs/qa/muse-20237/juvenile-account-preview.html')).href);
   const fit=async()=>{assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);checks++};
   await fit();assert.equal(await p.locator('#request').isDisabled(),true);checks++;
   await p.locator('#consent').check();await p.locator('#request').click();assert.match(await p.locator('#status').innerText(),/pendiente de revisión/);checks++;
   await p.locator('[data-role=club]').click();await fit();assert.equal(await p.locator('#approve').isDisabled(),true);checks++;
   await p.locator('#document-review').check();await p.locator('#approve').click();assert.match(await p.locator('#status').innerText(),/activación no disponible/);checks++;
   await p.locator('[data-role=youth]').click();await fit();assert.match(await p.locator('#youth-message').innerText(),/no es una invitación/);checks++;
   assert.equal(await p.locator('[data-view=youth] button').count(),0);checks++;
   await p.locator('[data-role=guardian]').click();await p.locator('#revoke').click();assert.match(await p.locator('#status').innerText(),/retirada/);checks++;
   assert.equal(await p.locator('#request').isDisabled(),true);checks++;
   await p.locator('[data-role=youth]').click();assert.match(await p.locator('#youth-message').innerText(),/no está habilitada/);checks++;
   assert.deepEqual(requests,[]);checks++;assert.deepEqual(errors,[]);checks++;
   await p.close();
  }
 }finally{await browser.close()}
 console.log('PASS juvenile visual prototype',checks,'checks in six Chromium viewports; offline simulated state only');
})().catch(e=>{console.error(e);process.exit(1)});
