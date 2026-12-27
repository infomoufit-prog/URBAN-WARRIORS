const puppeteer=require(process.env.KOMBAX_PUPPETEER_PATH||'puppeteer-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web');
(async()=>{const browser=await puppeteer.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [390,768,1280]){
 const page=await browser.newPage();await page.setViewport({width,height:900});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.setRequestInterception(true);page.on('request',r=>{const u=new URL(r.url());if(u.hostname!=='127.0.0.1')return r.respond({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return r.respond({status:200,contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script><main id="app"><div id="main-view"></div></main>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.respond({status:404,body:''});return r.respond({status:200,contentType:u.pathname.endsWith('.js')?'text/javascript':'application/json',body:fs.readFileSync(f)});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {setLocale}=await import('/js/i18n/index.js');setLocale('es',{persist:false});
  const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{installUsageHelp}=await import('/js/ui/usage-help.js');
  const id='11111111-1111-1111-1111-111111111111';
  state.route='home';state.session={id:'qa-owner',club_id:id,rol:'direccion',active_club_role:'direccion',scope:'club',club:{nombre:'Club test'}};
  window.calls=[];window.confirm=q=>{calls.push(['confirm',q]);return true};
  repos.customerOps.usageHelpStatus=async()=>({usage_help:'r272',ai_configured:true,ai_allowed:false});
  repos.customerOps.freeHelpStatus=async()=>({version:'r274',configured:true,remaining:2,audience:{kind:'club',role:state.session.rol,type:'club',userId:state.session.id,paid:false,premium:false,verified:true}});
  repos.customerOps.guideAccess=async()=>({allowed:false});
  repos.customerOps.managementStatus=async ref=>({ok:true,management:'20231',user_id:state.session.id,tenant_ref:ref,ai_configured:true,management_allowed:false,management_can_create:false,management_can_continue:false,ticket_id:null});repos.customerOps.dashboard=async()=>({assistance:{remaining:0}});repos.customerOps.aiCredits=async ref=>({tenant_ref:ref,available:0,trial:false});
  repos.customerOps.freeHelpChat=async(...args)=>{calls.push(['AI',...args]);return {message:'Guía genérica QA'}};
  installUsageHelp();window.qa={state,id};
 });
 await page.click('.kx-usage-help-launcher');await page.waitForSelector('#kx-help-question');
 const ask=async q=>{await page.$eval('#kx-help-question',(e,v)=>{e.value=v;},q);await page.$eval('[data-help-composer]',e=>e.requestSubmit());};
 await ask('Crea un alumno');await page.waitForFunction(()=>document.querySelector('[data-assist-create-open]')||document.querySelector('[data-help-native-inline="student"]'));assert.equal(await page.evaluate(()=>calls.length),0);
 if(await page.$('[data-assist-create-cancel]')){await page.click('[data-assist-create-cancel]');await page.waitForFunction(()=>!document.querySelector('[data-assist-create-open]'));}
 await ask('Crea un evento y cobra 15 euros');await page.waitForFunction(()=>document.querySelector('.kx-help-thread')?.textContent.includes('No hay créditos'));assert.equal(await page.evaluate(()=>calls.length),0);assert(!(await page.$('[data-help-management-consent]:enabled')));
 await ask('Recuperar contraseña');await page.waitForFunction(()=>!document.querySelector('[data-help-composer] button[type=submit]').disabled);assert.equal(await page.evaluate(()=>calls.length),0);
 await page.click('[data-help-response-ai]');await ask('Recuperar contraseña QA-PRIVATE-TEXT');await page.waitForFunction(()=>!document.querySelector('[data-help-composer] button[type=submit]').disabled);assert.equal(await page.evaluate(()=>calls.filter(c=>c[0]==='AI').length),0);await ask('Recuperar contraseña');await page.waitForFunction(()=>calls.some(c=>c[0]==='AI'));
 const sent=await page.evaluate(()=>calls.find(c=>c[0]==='AI'));assert.match(sent[1],/guía/i);assert.ok(!JSON.stringify(sent).includes('QA-PRIVATE-TEXT'));assert.deepEqual(sent[4],[]);
 await page.evaluate(()=>{qa.state.session.rol='alumno';qa.state.session.active_club_role='alumno';document.querySelector('#main-view').append(document.createElement('span'));});
 await page.waitForFunction(()=>document.querySelector('#kx-usage-help-panel').hidden);
 await page.click('.kx-usage-help-launcher');await ask('Crea un alumno');await page.waitForFunction(()=>document.querySelector('.kx-assist-creation')?.textContent.includes('no permite esa gestión'));assert.equal(await page.evaluate(()=>calls.filter(c=>c[0]==='AI').length),1);
 await page.evaluate(async()=>{
  const {mountOwnerLearning}=await import('/js/ui/assist-owner-learning.js'),{state}=await import('/js/core/state.js');
  const id='22222222-2222-2222-2222-222222222222';
  state.session={id:'owner-qa',platform_admin:true};
  const host=document.createElement('section');host.id='learning-fixture';document.body.append(host);
  mountOwnerLearning(host,{api:{globalReadRpc:async(n,a)=>{calls.push(['owner-read',n,a]);return {observations:[{id,reason:'faq_gap',review_state:'pending',guide_ids:['access','<PII>'],created_at:'2026-12-24T00:00:00Z',turn_id:'PRIVATE-TURN'}],lessons:[{status:'published',answer:'PRIVATE-LESSON'}]};},globalWriteRpc:async(n,a)=>{calls.push(['owner-write',n,a]);return {ok:true,id};}},confirm:()=>true});
 });
 await page.click('#learning-fixture button');await page.waitForFunction(()=>document.querySelectorAll('#learning-fixture article button').length===2);
 const reviewText=await page.$eval('#learning-fixture',e=>e.textContent);assert.ok(reviewText.includes('access')&&!reviewText.includes('PRIVATE')&&!reviewText.includes('<PII>'));
 assert.equal(await page.evaluate(()=>calls.filter(c=>c[0]==='owner-write').length),0);
 await page.click('#learning-fixture article button');await page.waitForFunction(()=>calls.some(c=>c[0]==='owner-write'));
 const review=await page.evaluate(()=>calls.find(c=>c[0]==='owner-write'));assert.equal(review[2].p_operation,'reviewed');assert.deepEqual(review[2].p_payload,{});
 await page.evaluate(()=>{qa.state.session.platform_admin=false;window.dispatchEvent(new CustomEvent('kombax-account-context-changed'));});await page.waitForFunction(()=>!document.querySelector('#learning-fixture article button'));
 assert.deepEqual(errors,[]);await page.close();console.log('PASS actual navigation Assist launcher',width,'local action preview, sensitive mixed deny, static AI prompt, no transcript, role denial');
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
