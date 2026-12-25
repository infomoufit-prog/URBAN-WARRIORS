const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderFinancePremium}=await import('/js/modules/finance-premium.js'),{closeModal}=await import('/js/ui/components.js'),{financeWorkspaceCopy:copy,financeWorkspaceKeys:keys}=await import('/js/i18n/finance-workspace-copy.js');
state.session={id:'fixture-account',club_id:'clubA',scope:'club',rol:'direccion',active_club_role:'direccion',roles:['direccion'],club:{nombre:'Club DEMO'}};state.route='finance';
window.UW_CONFIG.release.backendCapabilities.oneoffCollections=true;window.UW_CONFIG.release.backendCapabilities.oneoffCardCheckout=false;window.UW_CONFIG.release.backendCapabilities.federationFinanceOffers=false;
window.qa={state,renderFinancePremium,closeModal,calls:[],writes:[],delay:false,change:(club,role)=>{state.session={...state.session,club_id:club,rol:role,roles:[role],active_club_role:role};window.dispatchEvent(new Event('kombax-account-context-changed'))},locales:['es','en','fr','pt','it','de','th','fil'].map(locale=>keys.map(key=>copy(key,locale)))};
const documents=[{id:'docA',nombre:'Factura fiscal DEMO',filename:'f.pdf',category:'facturas',estado:'vigente'},{id:'docB',nombre:'Licencia privada NO FISCAL',category:'federativas',estado:'vigente'}];
const members=[{id:'socioA',nombre:'DEMO',apellidos:'Alumno'}];
backend.select=async(name)=>name==='socios'?members:[];
backend.readRpc=async(n,p)=>{window.qa.calls.push([n,p]);if(window.qa.delay&&n.includes('dashboard'))await new Promise(r=>setTimeout(r,150));if(n.includes('flags'))return{finance_v2_enabled:true,finance_dashboard_v2_enabled:true,finance_reports_enabled:true};if(n.includes('dashboard'))return{analytics_version:150,summary:{},pending_validation:1,rows:[],months:[],aging:[],total_rows:0};if(n.includes('integrity'))return{blocking:0,warnings:0};if(n.includes('explorer'))return {rows:[],total:0};if(n==='app_kx_finance_expenses_v1')return{rows:[],summary:{income_received:20,expense_recorded:0,expense_paid:0,cash_balance:20,vat_received:0},from:p.p_from,to:p.p_to};if(n==='app_kx_finance_budget_v1')return[{project:'Proyecto DEMO',budget:200,executed:30,remaining:170}];if(n==='app_kx_entity_docs_list')return documents;if(n.startsWith('app_kx_collection_'))return n.includes('totals')?{paid_minor:0,pending_minor:0}:[];return null;};
backend.globalReadRpc=async(n,p)=>{window.qa.calls.push([n,p]);if(n==='app_kx_entity_docs_list')return documents;if(n==='app_kx_annual_cash_budget_v1')return{scope:p.p_scope,subject_id:p.p_subject,year:p.p_year,currency:p.p_currency,basis:'validated_cash',can_write:true,revision:0,planned_income_minor:null,planned_outflow_minor:null,planned_balance_minor:null,income_deviation_minor:null,outflow_deviation_minor:null,balance_deviation_minor:null,actual_income_minor:'0',actual_expense_minor:'0',actual_refund_minor:'0',actual_outflow_minor:'0',actual_balance_minor:'0'};if(n==='app_kx_manual_finance_projection_v1')return{club_id:p.p_club,from:p.p_from,to:p.p_to,currency:'EUR',basis:'validated_additional_income',count:0,oneoff_minor:'0',counter_minor:'0',total_minor:'0',monthly:[],rows:[]};return null};
const forbidden=async(...x)=>{window.qa.writes.push(x[0]);throw Error('fixture: writes forbidden')};
backend.writeRpc=forbidden;backend.globalWriteRpc=forbidden;backend.mutate=forbidden;backend.invokeFunction=forbidden;repos.members.list=async()=>members;repos.payments.paymentMethodsStatus=async()=>({status:'not_configured',charges_enabled:false,payouts_enabled:false});
repos.customerOps.usageHelpStatus=async()=>({usage_help:'r272',ai_configured:false});repos.customerOps.freeHelpStatus=async()=>({version:'r274',configured:false});repos.customerOps.guideAccess=async()=>({allowed:false});
await renderFinancePremium();(await import('/js/ui/usage-help.js')).installUsageHelp({clubRoutes:()=>[{id:'finance'}]});window.qaReady=true;
`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:1000},locale:'es-ES'}),errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outbound.push(u.hostname);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main class="main-view" id="main-view"></main></div><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);
  const primary=page.locator('#finance-register>summary');
  assert.equal(await primary.count(),1);await page.waitForTimeout(100);assert.equal(await page.locator('.page-head .kx-auto-page-back,.page-head .kx-auto-page-close').count(),0);assert.equal(await page.locator('.fv2-nav-grid>button').count(),4);assert.deepEqual(await page.locator('.fv2-nav-grid>button strong').allTextContents(),['Cobros puntuales','Conciliar pagos','Recibos y facturas','Gastos y presupuesto']);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+width);
  assert.ok((await page.evaluate(()=>window.qa.locales)).every(r=>r.every(s=>s.length>0)));
  await primary.click();assert.equal(await page.locator('.fv2-register-choice:visible').count(),3);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  if(process.env.KX_MUSE_FINANCE_CAPTURES){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:path.join(process.env.KX_MUSE_FINANCE_CAPTURES,'finance-register-'+width+'.png')});}
  await page.locator('#finance-register-oneoff').click();await page.waitForSelector('.kx-collection-form');assert.equal(await page.locator('#finance-register[open]').count(),0);
  assert.equal(await page.locator('.kx-collection-form select[name=method] option[value=card]').count(),0);
  assert.ok(await page.locator('#modal-layer .modal').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  await page.waitForSelector('#modal-layer [data-assist-modal-entry] button');assert.equal(await page.locator('#kx-usage-help-root').count(),1);
  await page.locator('#modal-layer [data-assist-modal-entry] button').click();await page.waitForSelector('#modal-layer #kx-usage-help-panel:not([hidden])');
  assert.equal(await page.locator('#modal-layer #kx-usage-help-root[data-finance-modal=true]').count(),1);
  assert.equal(await page.locator('#modal-layer [data-assist-modal-entry]:visible').count(),0);
  const send=page.locator('#modal-layer #kx-usage-help-panel button[type=submit]');await send.scrollIntoViewIfNeeded();
  assert.ok(await send.evaluate(b=>{const r=b.getBoundingClientRect();return b===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)||b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),'Assist composer not reachable');
  await page.locator('#modal-layer [data-help-close]').scrollIntoViewIfNeeded();
  assert.ok(await page.locator('#modal-layer .modal').evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  if(process.env.KX_MUSE_FINANCE_CAPTURES&&[390,1280].includes(width))await page.screenshot({path:path.join(process.env.KX_MUSE_FINANCE_CAPTURES,'finance-assist-'+width+'.png')});
  await page.locator('#modal-layer [data-help-close]').click();await page.waitForSelector('#modal-layer #kx-usage-help-panel[hidden]',{state:'attached'});await page.waitForSelector('#modal-layer [data-assist-modal-entry]:visible');
  await page.locator('#modal-close').click();await page.waitForSelector('[data-kx-oneoff="new"]');await page.locator('#modal-close').click();await page.waitForFunction(()=>!document.getElementById('modal-layer'));
  await primary.click();await page.locator('#new-charge').click();await page.waitForSelector('#wiz');assert.match(await page.locator('#modal-layer h2').innerText(),/Nuevo cargo/);assert.equal(await page.locator('#modal-back:visible').count(),0);await page.locator('#modal-close').click();
  await primary.click();await page.locator('#finance-register-expense').click();await page.waitForSelector('form [name=provider]');assert.match(await page.locator('#modal-layer h2').innerText(),/Registrar factura/);await page.locator('#modal-close').click();
  await page.locator('#fv2-tab-oneoff').click();await page.waitForSelector('.kx-collection-kpis');assert.equal(await page.locator('.kx-collection-form').count(),0);await page.locator('#modal-close').click();
  await page.locator('#fv2-tab-payments').click();await page.waitForSelector('#fv2-tab-payments[aria-current=page]');assert.match(await page.locator('#main-view').innerText(),/Explorador financiero/);
  await page.locator('#fv2-tab-receipts').click();await page.waitForSelector('#fv2-tab-receipts[aria-current=page]');assert.ok(await page.locator('#billing-doc-policy').count());
  await page.locator('#fv2-tab-expenses').click();await page.waitForSelector('#kx-fin-new-expense');await page.locator('#modal-close').click();
  await page.locator('#fv2-tab-budget').click();await page.waitForSelector('#kx-budget-year');assert.match(await page.locator('#modal-layer').innerText(),/Proyecto DEMO/);await page.locator('#modal-close').click();
  await page.locator('#fv2-tab-archive').click();await page.waitForSelector('[data-doc-card]');assert.equal(await page.locator('[data-doc-card]').count(),1);assert.match(await page.locator('[data-doc-card]').innerText(),/Factura fiscal DEMO/);assert.doesNotMatch(await page.locator('#entity-doc-results').innerText(),/NO FISCAL/);
  await page.locator('.fv2-more-tools>summary').click();await page.locator('#fv2-tab-automations').click();await page.waitForSelector('#new-rule');await page.locator('#new-rule').click();await page.waitForSelector('#modal-form');assert.match(await page.locator('#modal-layer').innerText(),/Nueva cuota recurrente/);assert.match(await page.locator('#modal-layer').innerText(),/día 1 y vencer el día 10/);await page.locator('#modal-close').click();
  // Denied role and stale asynchronous page: no writes or cross-tenant controls.
  await page.evaluate(async()=>{window.qa.change('clubB','coordinacion');await window.qa.renderFinancePremium()});assert.equal(await page.locator('#finance-register').count(),0);assert.equal(await page.locator('#fv2-tab-budget,#fv2-tab-archive').count(),0);assert.equal(await page.locator('#fv2-tab-oneoff:disabled').count(),1);assert.equal(await page.locator('#fv2-tab-expenses:disabled').count(),1);
  await page.evaluate(async()=>{window.qa.change('clubA','direccion');window.qa.delay=true;const a=window.qa.renderFinancePremium();window.qa.change('clubB','coordinacion');await window.qa.renderFinancePremium();await a;window.qa.delay=false});assert.equal(await page.locator('#finance-register').count(),0);
  // The new feature flags only expose the exact tested routes after migration readiness.
  await page.evaluate(async()=>{window.UW_CONFIG.release.backendCapabilities.annualCashBudget=true;window.UW_CONFIG.release.backendCapabilities.manualFinanceProjection=true;window.qa.change('00000000-0000-4000-8000-000000000022','direccion');await window.qa.renderFinancePremium()});await page.waitForSelector('.kx-mf-total');
  await page.locator('#fv2-tab-budget').click();await page.waitForSelector('#modal-layer .kx-ab-empty');assert.match(await page.locator('#modal-layer .kx-ab-empty').innerText(),/Sin previsión/);await page.locator('#modal-close').click();
  await page.locator('#fv2-tab-payments').click();await page.waitForSelector('.kx-mf-total');assert.equal(await page.locator('#kx-manual-finance-projection').count(),1);
  await page.evaluate(async()=>{window.qa.change('00000000-0000-4000-8000-000000000033','coordinacion');await window.qa.renderFinancePremium()});assert.equal(await page.locator('#kx-manual-finance-projection').count(),0);
  assert.deepEqual(await page.evaluate(()=>window.qa.writes),[]);assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
  console.log('PASS',width,'direct/primary tabs, real entry modals, fiscal scope, role denial, stale context, eight locales; zero writes/network');
  await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
