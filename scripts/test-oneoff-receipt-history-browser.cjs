const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderFinancePremium}=await import('/js/modules/finance-premium.js'),{renderFinance}=await import('/js/modules/finance.js'),{closeModal}=await import('/js/ui/components.js'),{financeWorkspaceCopy:copy,financeWorkspaceKeys:keys}=await import('/js/i18n/finance-workspace-copy.js');
state.session={id:'fixture-account',club_id:'clubA',scope:'club',rol:'direccion',active_club_role:'direccion',roles:['direccion'],club:{nombre:'Club DEMO'}};state.route='finance';
window.UW_CONFIG.release.backendCapabilities.oneoffCollections=true;window.UW_CONFIG.release.backendCapabilities.oneoffCardCheckout=false;window.UW_CONFIG.release.backendCapabilities.federationFinanceOffers=false;
window.qa={state,renderFinancePremium,closeModal,calls:[],writes:[],delay:false,change:(club,role)=>{state.session={...state.session,club_id:club,rol:role,roles:[role],active_club_role:role};window.dispatchEvent(new Event('kombax-account-context-changed'))},locales:['es','en','fr','pt','it','de','th','fil'].map(locale=>keys.map(key=>copy(key,locale)))};
const documents=[{id:'docA',nombre:'Factura fiscal DEMO',filename:'f.pdf',category:'facturas',estado:'vigente'},{id:'docB',nombre:'Licencia privada NO FISCAL',category:'federativas',estado:'vigente'}];
const members=[{id:'socioA',nombre:'DEMO',apellidos:'Alumno'}];
backend.select=async(name)=>name==='socios'?members:[];
backend.readRpc=async(n,p)=>{window.qa.calls.push([n,p]);if(window.qa.delay&&n.includes('dashboard'))await new Promise(r=>setTimeout(r,150));if(n.includes('flags'))return{finance_v2_enabled:true,finance_dashboard_v2_enabled:true,finance_reports_enabled:true};if(n.includes('dashboard'))return{analytics_version:150,summary:{},pending_validation:1,rows:[],months:[],aging:[],total_rows:0};if(n.includes('integrity'))return{blocking:0,warnings:0};if(n.includes('explorer'))return {rows:[],total:0};if(n==='app_kx_finance_expenses_v1')return{rows:[],summary:{income_received:20,expense_recorded:0,expense_paid:0,cash_balance:20,vat_received:0},from:p.p_from,to:p.p_to};if(n==='app_kx_finance_budget_v1')return[{project:'Proyecto DEMO',budget:200,executed:30,remaining:170}];if(n==='app_kx_entity_docs_list')return documents;if(n==='app_kx_collection_receipts_v1'){const all=Array.from({length:25},(_,i)=>({id:'receipt-'+i,club_name:'DEMO club',club_logo:null,buyer_name:'DEMO buyer',concept:'DEMO receipt '+i,amount_minor:100,method:'cash',state:'paid',reference:'KX-'+i,receipt_no:'CP-'+String(i+1).padStart(8,'0'),receipt_at:'2026-12-27T12:00:00Z',settled_at:'2026-12-27T12:00:00Z',demo:false}));const rs=(p.p_id?all.filter(r=>r.id===p.p_id):p.p_query?all.filter(r=>r.receipt_no.includes(p.p_query)):all);return {total:rs.length,rows:rs.slice(p.p_offset,p.p_offset+p.p_limit)}}if(n.startsWith('app_kx_collection_'))return n.includes('totals')?{paid_minor:0,pending_minor:0}:[];return null;};
backend.globalReadRpc=async(n,p)=>{window.qa.calls.push([n,p]);if(n==='app_kx_entity_docs_list')return documents;if(n==='app_kx_annual_cash_budget_v1')return{scope:p.p_scope,subject_id:p.p_subject,year:p.p_year,currency:p.p_currency,basis:'validated_cash',can_write:true,revision:0,planned_income_minor:null,planned_outflow_minor:null,planned_balance_minor:null,income_deviation_minor:null,outflow_deviation_minor:null,balance_deviation_minor:null,actual_income_minor:'0',actual_expense_minor:'0',actual_refund_minor:'0',actual_outflow_minor:'0',actual_balance_minor:'0'};if(n==='app_kx_manual_finance_projection_v1')return{club_id:p.p_club,from:p.p_from,to:p.p_to,currency:'EUR',basis:'validated_additional_income',count:0,oneoff_minor:'0',counter_minor:'0',total_minor:'0',monthly:[],rows:[]};return null};
const forbidden=async(...x)=>{window.qa.writes.push(x[0]);throw Error('fixture: writes forbidden')};
backend.writeRpc=forbidden;backend.globalWriteRpc=forbidden;backend.mutate=forbidden;backend.invokeFunction=forbidden;repos.members.list=async()=>members;repos.payments.paymentMethodsStatus=async()=>({status:'not_configured',charges_enabled:false,payouts_enabled:false});
repos.customerOps.usageHelpStatus=async()=>({usage_help:'r272',ai_configured:false});repos.customerOps.freeHelpStatus=async()=>({version:'r274',configured:false});repos.customerOps.guideAccess=async()=>({allowed:false});
await renderFinance();(await import('/js/ui/usage-help.js')).installUsageHelp({clubRoutes:()=>[{id:'finance'}]});window.qaReady=true;
`;

(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:1000},locale:'es-ES'}),errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outbound.push(u.hostname);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main class="main-view" id="main-view"></main></div><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);
  await page.locator('#fv2-tab-receipts').click();
  await page.waitForSelector('[data-cph-pdf]');
  assert.equal(await page.locator('[data-cph-pdf]').count(),20);
  assert.match(await page.locator('[data-cph-list]').innerText(),/CP-00000005/);
  assert.ok(await page.locator('[data-cph-list]').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
  await page.locator('[data-cph-next]').click();await page.waitForFunction(()=>document.querySelectorAll('[data-cph-pdf]').length===5);
  await page.locator('[data-cph-prev]').click();await page.waitForFunction(()=>document.querySelectorAll('[data-cph-pdf]').length===20);
  await page.locator('[data-cph-form] input').fill('CP-00000005');await page.locator('[data-cph-form] button').click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-cph-pdf]').length===1);
  assert.match(await page.locator('[data-cph-list]').innerText(),/CP-00000005/);
  await page.locator('[data-cph-pdf]').click();await page.waitForSelector('[data-collection-pdf] a[download]',{timeout:15000});
  assert.ok(await page.locator('[data-collection-pdf] a[download]').getAttribute('href').then(x=>x.startsWith('blob:')));
  assert.ok(await page.evaluate(()=>window.qa.calls.some(([n,p])=>n==='app_kx_collection_receipts_v1'&&p.p_club_id==='clubA'&&p.p_id==='receipt-4')));
  await page.locator('#modal-close').click();
  await page.evaluate(async()=>{window.qa.change('clubB','monitor');await window.qa.renderFinancePremium()});assert.equal(await page.locator('[data-cph-pdf]').count(),0);
  assert.deepEqual(await page.evaluate(()=>window.qa.writes),[]);assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
  console.log('PASS',width,'Premium receipt tab, canonical CP, pagination, search, exact read and PDF, context/role, zero writes/network');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
