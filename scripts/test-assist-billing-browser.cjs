const puppeteer=require(process.env.KOMBAX_PUPPETEER_PATH||'puppeteer-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web');
(async()=>{const browser=await puppeteer.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [390,540,768,1280]){
 const page=await browser.newPage();await page.setViewport({width,height:900});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.setRequestInterception(true);page.on('request',r=>{let u=new URL(r.url());if(u.hostname!=='127.0.0.1')return r.respond({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return r.respond({status:200,contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script><main id="app"><div id="main-view"></div></main>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.respond({status:404,body:''});return r.respond({status:200,contentType:u.pathname.endsWith('.js')?'text/javascript':'application/json',body:fs.readFileSync(f)});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {setLocale}=await import('/js/i18n/index.js');setLocale('es',{persist:false});
  const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{openKombaxAssist}=await import('/js/modules/customer-operations.js'),{mountBillingAssist}=await import('/js/ui/assist-billing-docs.js');
  const id='11111111-1111-1111-1111-111111111111',ticket='test-ticket';state.session={id:'qa-owner',club_id:id,rol:'direccion',active_club_role:'direccion',roles:['direccion'],scope:'club',club:{id,slug:'qa-club',nombre:'Club QA',activo:true},memberships:[{club_id:id,rol:'direccion'}],birth_date_age:35};
  window.calls=[];window.confirm=()=>{throw Error('AI_PAID_CONFIRM_NOT_EXPECTED');};
  repos.customerOps.aiCredits=async()=>({trial:false});repos.customerOps.tickets=async()=>[{ticket_id:ticket,category:'MANAGEMENT',subject_redacted:'Assist QA'}];repos.customerOps.messages=async()=>[];repos.customerOps.dashboard=async()=>({});repos.customerOps.chat=async()=>{window.calls.push('provider');throw Error('AI_CALL_NOT_EXPECTED');};
  backend.globalWriteRpc=async()=>{window.calls.push('write');throw Error('WRITE_NOT_EXPECTED');};
  backend.globalReadRpc=async(n,a)=>{if(n!=='app_kx_billing_doc_policy_v1')return [];window.calls.push([n,a]);return {club_id:id,category:a.p_category,receipt_mode:a.p_category==='*'?'off':'manual',invoice_enabled:a.p_category!=='*',invoice_formal_available:false,delivery_mode:'manual',template:{show_cif:false,cif:'SENSITIVE-FISCAL-QA'}};};
  window.addEventListener('kx-club-route',e=>window.calls.push(['route',e.detail.route]));
  window.qa={state,id,mountBillingAssist};await openKombaxAssist(ticket,{tenantRef:'club:'+id});
 });
 const ask=async q=>{await page.$eval('#kx-assist-input',(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},q);await page.click('#kx-assist-send');await page.waitForSelector('.kx-assist-billing');};
 await ask('Emite un recibo');await page.waitForFunction(()=>document.querySelector('[data-kx-billing-status]')?.textContent.includes('desactivado'));
 assert(await page.$eval('[data-kx-billing-open]',e=>e.disabled));
 await page.select('[data-kx-billing-category]','cuota');await page.waitForFunction(()=>document.querySelector('[data-kx-billing-status]')?.textContent.includes('CIF oculto'));
 assert(!(await page.$eval('.kx-assist-billing',e=>e.textContent)).includes('SENSITIVE-FISCAL-QA'));
 await page.click('[data-kx-billing-open]');assert(await page.evaluate(()=>calls.some(c=>Array.isArray(c)&&c[0]==='route'&&c[1]==='finance')));
 await ask('Genera factura');await page.waitForFunction(()=>Array.from(document.querySelectorAll('[data-kx-billing-category]')).length>0);
 await page.select('[data-kx-billing-category]','cuota');await page.waitForFunction(()=>document.querySelector('[data-kx-billing-status]')?.textContent.includes('formal no disponible'));
 await page.evaluate(()=>{qa.state.session.rol='alumno';qa.state.session.active_club_role='alumno';window.dispatchEvent(new CustomEvent('kombax-account-context-changed'));});
 await page.waitForFunction(()=>!document.querySelector('[data-kx-billing-category]'));
 const reads=await page.evaluate(()=>calls.filter(c=>Array.isArray(c)&&c[0]==='app_kx_billing_doc_policy_v1').length);
 await page.evaluate(()=>qa.mountBillingAssist(document.querySelector('#main-view'),'club:'+qa.id,{intent:{kind:'receipt',mutation:false}}));
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.kx-assist-billing')).some(e=>e.textContent.includes('únicamente documentos ya emitidos')));
 assert.equal(await page.evaluate(()=>calls.filter(c=>Array.isArray(c)&&c[0]==='app_kx_billing_doc_policy_v1').length),reads);
 await page.evaluate(async()=>{const {backend}=await import('/js/core/backend.js');qa.state.session={id:'qa-owner',scope:'kombax'};window.profileWorkspace={profileId:qa.id,type:'marca',verified:true,modules:['organization_finance']};backend.globalReadRpc=async(n,a)=>{calls.push([n,a]);if(n!=='app_kx_profile_receipts_v1'||a.p_profile_id!==qa.id||a.p_action!=='policy')throw Error('wrong profile');return {profile_id:qa.id,category:a.p_category,enabled:true,show_cif:false,can_write:true,formal_available:false,cif:'PROFILE-PRIVATE-CIF'};};const host=document.createElement('div');host.id='profile-billing-fixture';document.body.append(host);qa.mountBillingAssist(host,'profile:'+qa.id,{intent:{kind:'receipt',mutation:true},workspaceSource:()=>profileWorkspace,openProfileFinance:()=>calls.push(['profile-route',qa.id])});});
 await page.waitForFunction(()=>document.querySelector('#profile-billing-fixture [data-kx-billing-status]')?.textContent.includes('CIF oculto'));
 assert(!(await page.$eval('#profile-billing-fixture',e=>e.textContent)).includes('PROFILE-PRIVATE-CIF'));await page.click('#profile-billing-fixture [data-kx-billing-open]');assert(await page.evaluate(()=>calls.some(c=>Array.isArray(c)&&c[0]==='profile-route')));
 assert(!(await page.evaluate(()=>calls.includes('write')||calls.includes('provider'))));
 assert.deepEqual(errors,[]);await page.close();console.log('PASS actual Assist chat billing',width);
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
