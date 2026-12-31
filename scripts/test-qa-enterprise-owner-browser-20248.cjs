const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,768,1280]){
 const page=await browser.newPage({viewport:{width,height:900},locale:'es-ES',serviceWorkers:'block'}),errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.origin);return r.fulfill({status:403,body:''});}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view"></main></body></html>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});const ext=path.extname(f);return r.fulfill({path:f,contentType:['.js','.mjs'].includes(ext)?'text/javascript':ext==='.css'?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),{renderPlatformAdmin}=await import('/js/modules/platform-admin.js'),{setLocale}=await import('/js/i18n/index.js');await setLocale?.('es');
  const C='10000000-0000-0000-0000-000000000001',D='20000000-0000-0000-0000-000000000001',clubs=[{id:C,nombre:'Club QA sintético',activo:true},{id:D,nombre:'Otro club',activo:true}];window.qa={state,renderPlatformAdmin,plan:'premium',aal2:false,reads:0,writes:0,ends_at:new Date(Date.now()+86400000).toISOString(),C,D};
  const result=()=>({eligible:true,ok:true,club_id:C,plan_code:qa.plan,billing_activation_performed:false,sandbox_only:true,ends_at:qa.ends_at});
  backend.globalReadRpc=async(n,a)=>{if(n==='app_kx_chus_qa_enterprise_status_20248'){qa.reads++;if(!qa.aal2)throw Error('denied');if(qa.delay)await new Promise(r=>setTimeout(r,300));return a.p_club===C?result():{eligible:false};}return [];};
  backend.globalWriteRpc=async(n,a,guard)=>{if(guard()!==true)throw Error('invalid guard');if(n!=='app_kx_chus_qa_enterprise_20248'||a.p_club!==C||!a.p_confirm||!qa.aal2)throw Error('invalid');qa.writes++;qa.args=a;if(qa.fail)throw Error('unconfirmed');qa.plan=a.p_enable?'enterprise':'premium';return result();};
  for(const n of Object.keys(repos.platformAdmin))if(typeof repos.platformAdmin[n]==='function')repos.platformAdmin[n]=async()=>null;
  repos.platformAdmin.dashboard=async()=>({counts:{clubs:2},clubs,recent_audit:[],pending_verifications:[],open_reports:[]});
  repos.platformAdmin.club=async id=>({club:clubs.find(x=>x.id===id),team:[]});repos.platformAdmin.clientIncidents=async()=>[];repos.platformAdmin.profiles=async()=>[];repos.platformAdmin.deletionQueue=async()=>[];
  state.session={id:'qa-member',scope:'kombax',rol:'kombax',platform_admin:false};await renderPlatformAdmin();
 });
 assert.equal(await page.locator('#owner-clubs').count(),0);
 await page.evaluate(async()=>{qa.state.session={id:'qa-global-admin',scope:'platform-admin',rol:'platform-admin',platform_admin:true,platform_level:'admin'};qa.aal2=true;await qa.renderPlatformAdmin();});
 await page.locator('[data-owner-group="identities"]').click();await page.locator('[data-platform-club]').nth(0).click();await page.waitForSelector('.kx-platform-club-modal');assert.equal(await page.locator('[data-qa-enterprise-owner]').count(),0);assert.equal(await page.evaluate(()=>qa.reads),0);await page.locator('#modal-close').click();
 await page.evaluate(()=>qa.aal2=false);
 await page.evaluate(async()=>{qa.state.session={id:'qa-owner',scope:'platform-admin',rol:'platform-admin',platform_admin:true,platform_level:'owner'};await qa.renderPlatformAdmin();});
 await page.locator('[data-owner-group="identities"]').click();
 const open=async other=>{await page.locator('[data-platform-club]').nth(other?1:0).click();await page.waitForSelector('.kx-platform-club-modal');};
 const close=()=>page.locator('#modal-close').click(),slot=page.locator('[data-qa-enterprise-owner]');
 await open(false);await page.waitForFunction(()=>qa.reads===1);assert.equal(await slot.locator('section').count(),0);await close();
 await page.evaluate(()=>qa.aal2=true);await open(true);await page.waitForFunction(()=>qa.reads===2);assert.equal(await slot.locator('section').count(),0);await close();
 await open(false);const activate=slot.getByRole('button',{name:'Activar Enterprise de pruebas'});await activate.waitFor();
 assert.match(await slot.innerText(),/Plan actual: Premium/);assert.match(await slot.innerText(),/Sin coste/);
 await activate.click();assert.equal(await slot.getByRole('button',{name:'Confirmar cambio'}).isDisabled(),true);
 await slot.getByRole('button',{name:'Cancelar'}).click();assert.equal(await slot.locator('form').isVisible(),false);assert.equal(await page.evaluate(()=>qa.writes),0);
 await activate.click();await slot.locator('input[type=checkbox]').check();await slot.getByRole('button',{name:'Confirmar cambio'}).click();await slot.getByRole('button',{name:'Volver a Premium'}).waitFor();
 assert.match(await slot.innerText(),/Plan actual: Enterprise/);assert.match(await slot.innerText(),/Cambio confirmado/);assert.equal(await page.evaluate(()=>qa.writes),1);
 assert.equal(await page.locator('.kx-platform-club-modal').evaluate(n=>n.scrollWidth>n.clientWidth+2),false);
 await slot.getByRole('button',{name:'Volver a Premium'}).click();await slot.locator('input[type=checkbox]').check();await slot.getByRole('button',{name:'Confirmar cambio'}).click();await activate.waitFor();assert.equal(await page.evaluate(()=>qa.writes),2);
 await activate.click();await slot.locator('input[type=checkbox]').check();await page.evaluate(()=>qa.fail=true);await slot.getByRole('button',{name:'Confirmar cambio'}).click();await slot.getByText('No se ha confirmado el cambio.',{exact:false}).waitFor();assert.equal(await activate.isVisible(),false);await close();
 await page.evaluate(()=>{qa.fail=false;qa.delay=true;});await open(false);await page.evaluate(()=>window.dispatchEvent(new Event('hashchange')));await page.waitForTimeout(450);assert.equal(await slot.locator('section').count(),0);assert.equal(await page.evaluate(()=>qa.writes),3);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(width+' owner QA route PASS');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
