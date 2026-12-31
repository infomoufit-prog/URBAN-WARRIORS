// Actual public Descubrir page using DTOs emitted by isolated SQL. No network, no real data.
const {spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const model=JSON.parse(fs.readFileSync(process.env.KX_MEMBER_DIRECTORY_FIXTURE,'utf8'));
const port=5187,base='http://127.0.0.1:'+port,dir=process.env.KX_MEMBER_DIRECTORY_SCREENSHOTS||'member-directory-demo';
fs.mkdirSync(dir,{recursive:true});
const server=spawn(process.execPath,['scripts/serve-public-directory-r280.mjs'],{env:{...process.env,KX_DIRECTORY_PORT:String(port)},stdio:'pipe'});
(async()=>{let browser;
try{
 await new Promise((ok,no)=>{const timeout=setTimeout(()=>no(Error('server timeout')),10000);server.stdout.on('data',d=>{if(String(d).includes('QA local')){clearTimeout(timeout);ok()}});server.on('exit',()=>no(Error('server failed')));});
 browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 for(const [w,h] of [[360,800],[390,844],[844,390],[768,1024],[1280,800]]){
  const context=await browser.newContext({viewport:{width:w,height:h}}),page=await context.newPage();let requests=[],withdrawn=false,extrasAvailable=true;const expanded=process.env.KX_MEMBER_EXTRAS_TEST==='1';
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==base)return route.abort();
   if(url.pathname==='/js/core/public-directory-config.js')return route.fulfill({contentType:'application/javascript',body:'export const publicDirectoryEnabled=true;export const backendUrl=location.origin;export const publishableKey="fixture";'});
   if(url.pathname==='/config.js')return route.fulfill({contentType:'application/javascript',body:'window.UW_CONFIG={release:{backendCapabilities:{directoryWebPortrait:false,memberSportPublicExtras20241:'+String(expanded)+'}}};'});
   if(url.pathname.startsWith('/rest/v1/rpc/')){
    const name=url.pathname.split('/').pop(),a=route.request().postDataJSON();requests.push(name);
    let response=null;
    if(name==='kx_directory_search_v1')response=model.rows.filter(x=>!withdrawn||x.slug!==model.memberSlug).filter(x=>!a.p_query||x.public_name.toLowerCase().includes(a.p_query.toLowerCase()));
    else if(name==='kx_directory_profile_v2')response=withdrawn&&a.p_slug===model.memberSlug?null:model.details[a.p_slug]||null;
    else if(name==='kx_member_sport_public_extras_20241'&&expanded)response=extrasAvailable&&a.p_slug===model.memberSlug?{photo:require('jpeg-js').encode({width:24,height:24,data:Buffer.alloc(24*24*4,120)},80).data.toString('base64'),totals:{fights:5,wins:2,losses:1,draws:1,no_contests:1,source:'club_declared'}}:null;else throw Error('unexpected RPC '+name);
    return route.fulfill({contentType:'application/json',body:JSON.stringify(response)});
   }
   return route.continue();
  });
  await page.goto(base+'/directorio-deportivo');const link=page.locator('a[data-slug="'+model.memberSlug+'"]');await link.waitFor();assert.equal(await page.locator('#cards .d-card').count(),model.rows.length);
  await page.locator('input[name=q]').fill('DEMO Beta');await page.locator('#filters button[type=submit]').click();await link.waitFor();await page.waitForFunction(()=>document.querySelectorAll('#cards .d-card').length===1);
  await link.click();await page.locator('dialog[open] #c-name').waitFor();assert.equal(await page.locator('#c-name').textContent(),'DEMO Beta');assert.equal(await page.locator('dialog').getAttribute('data-sport-tone'),'amateur');assert.equal(await page.locator('dialog .c-public-qr').count(),1);assert.equal(await page.locator('dialog .c-public-qr a').getAttribute('href'),'https://kombax.es/directorio-deportivo?carnet='+model.memberSlug);if(expanded){assert.equal(await page.locator('dialog .d-portrait img').count(),1);assert.equal(await page.locator('dialog .c-sport-record dd').count(),5);const validation=page.locator('dialog [data-record-validation]');assert.match(await validation.textContent(),/Récord declarado por el club/);assert.match(await validation.textContent(),/Sin validación del club/);assert.match(await validation.textContent(),/Récord completo sin validación federativa/);assert.equal(await validation.locator('[data-club-validated]').count(),0);}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(dir,'descubrir-member-'+w+'x'+h+'.png')});
  await page.locator('dialog [data-capture]').click();await page.locator('.c-capture').waitFor();assert.equal(await page.locator('.c-capture #c-name').textContent(),'DEMO Beta');assert.equal(await page.locator('.c-capture .c-public-qr a').getAttribute('href'),'https://kombax.es/directorio-deportivo?carnet='+model.memberSlug);
  await page.locator('dialog .c-close').click();if(expanded){extrasAvailable=false;await link.click();await page.locator('dialog[open] #c-name').waitFor();assert.equal(await page.locator('dialog .d-portrait img').count(),0);assert.equal(await page.locator('dialog .c-sport-record dd').count(),0);await page.locator('dialog .c-close').click();}withdrawn=true;await link.click();await page.waitForFunction(()=>!document.querySelector('dialog').open);assert.ok(requests.includes('kx_directory_search_v1'));assert.ok(requests.includes('kx_directory_profile_v2'));
  await context.close();console.log('PASS actual anonymous directory '+w+'x'+h+' (synthetic isolated DTO)');
 }
}finally{await browser?.close();server.kill()}})().catch(e=>{console.error(e);process.exitCode=1});
