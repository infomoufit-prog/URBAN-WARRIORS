const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderFinancePremium}=await import('/js/modules/finance-premium.js'),{renderFinance}=await import('/js/modules/finance.js'),{closeModal}=await import('/js/ui/components.js'),{financeWorkspaceCopy:copy,financeWorkspaceKeys:keys}=await import('/js/i18n/finance-workspace-copy.js');
state.session={id:'fixture-account',club_id:'clubA',scope:'club',rol:'direccion',active_club_role:'direccion',roles:['direccion'],club:{nombre:'Club DEMO',slug:'club-demo'}};state.route='finance';
window.UW_CONFIG.release.backendCapabilities.oneoffCollections=true;window.UW_CONFIG.release.backendCapabilities.financeDocumentFlex=true;window.UW_CONFIG.release.backendCapabilities.oneoffCardCheckout=false;window.UW_CONFIG.release.backendCapabilities.federationFinanceOffers=false;
window.qa={state,renderFinancePremium,closeModal,calls:[],writes:[],delay:false,change:(club,role)=>{state.session={...state.session,club_id:club,rol:role,roles:[role],active_club_role:role};window.dispatchEvent(new Event('kombax-account-context-changed'))},locales:['es','en','fr','pt','it','de','th','fil'].map(locale=>keys.map(key=>copy(key,locale)))};
let expenses=[],operations=[];const documents=[{id:'docA',nombre:'Factura fiscal DEMO',filename:'f.pdf',category:'facturas',estado:'vigente'},{id:'docB',nombre:'Licencia privada NO FISCAL',category:'federativas',estado:'vigente'}];
const members=[{id:'socioA',nombre:'DEMO',apellidos:'Alumno'}];
backend.select=async(name)=>name==='socios'?members:[];
backend.readRpc=async(n,p)=>{window.qa.calls.push([n,p]);if(window.qa.delay&&n.includes('dashboard'))await new Promise(r=>setTimeout(r,150));if(n.includes('flags'))return{finance_v2_enabled:true,finance_dashboard_v2_enabled:true,finance_reports_enabled:true};if(n.includes('dashboard'))return{analytics_version:150,summary:{},pending_validation:1,rows:[],months:[],aging:[],total_rows:0};if(n.includes('integrity'))return{blocking:0,warnings:0};if(n.includes('explorer'))return {rows:[],total:0};if(n==='app_kx_finance_expenses_flex_v1')return{rows:expenses,summary:{income_received:20,expense_recorded:expenses.reduce((n,x)=>n+x.total,0),expense_paid:expenses.reduce((n,x)=>n+x.total,0),cash_balance:20-expenses.reduce((n,x)=>n+x.total,0),vat_received:0},from:p.p_from,to:p.p_to};if(n==='app_kx_finance_expenses_v1')return{rows:[],summary:{income_received:20,expense_recorded:0,expense_paid:0,cash_balance:20,vat_received:0},from:p.p_from,to:p.p_to};if(n==='app_kx_finance_budget_v1')return[{project:'Proyecto DEMO',budget:200,executed:30,remaining:170}];if(n==='app_kx_entity_docs_list')return documents;if(n==='app_kx_collection_list_v1')return operations;if(n==='app_kx_collection_receipts_v1')return {rows:operations.filter(r=>r.receipt_no),total:operations.filter(r=>r.receipt_no).length};if(n.startsWith('app_kx_collection_'))return n.includes('totals')?{paid_minor:0,pending_minor:0}:[];return null;};
backend.globalReadRpc=async(n,p)=>{window.qa.calls.push([n,p]);if(n==='app_kx_entity_docs_list')return documents;if(n==='app_kx_annual_cash_budget_v1')return{scope:p.p_scope,subject_id:p.p_subject,year:p.p_year,currency:p.p_currency,basis:'validated_cash',can_write:true,revision:0,planned_income_minor:null,planned_outflow_minor:null,planned_balance_minor:null,income_deviation_minor:null,outflow_deviation_minor:null,balance_deviation_minor:null,actual_income_minor:'0',actual_expense_minor:'0',actual_refund_minor:'0',actual_outflow_minor:'0',actual_balance_minor:'0'};if(n==='app_kx_manual_finance_projection_v1')return{club_id:p.p_club,from:p.p_from,to:p.p_to,currency:'EUR',basis:'validated_additional_income',count:0,oneoff_minor:'0',counter_minor:'0',total_minor:'0',monthly:[],rows:[]};return null};
const forbidden=async(...x)=>{window.qa.writes.push(x[0]);throw Error('fixture: writes forbidden')};
backend.writeRpc=async(n,p)=>{window.qa.writes.push([n,p]);if(n==='app_kx_finance_internal_expense_v1'){const x=p.p_payload;expenses.push({id:'expense-fixture',date:x.date,provider:x.provider,concept:x.concept,project:x.project,total:Number(x.amount),base:Number(x.amount),vat:0,document_kind:'internal',paid_date:x.date,document_id:null,payment_document_id:null,internal_reason:x.reason});return 'expense-fixture';}if(n==='app_kx_collection_create_v1'){const o={id:'fixture-collection',club_name:'DEMO club',buyer_name:p.p_buyer_name,concept:p.p_concept,amount_minor:p.p_amount_minor,method:p.p_method,state:'pending',available_on:p.p_available_on,due_on:p.p_due_on,receipt_mode:p.p_receipt_mode};operations.push(o);return o;}if(n==='app_kx_collection_action_v1'&&p.p_action==='confirm'){operations[0]={...operations[0],state:'paid',receipt_no:'CP-00000001',receipt_at:'2026-12-28T15:00:00Z',settled_at:'2026-12-28T15:00:00Z'};return operations[0];}throw Error('fixture forbidden write')};backend.globalWriteRpc=forbidden;backend.mutate=forbidden;backend.invokeFunction=forbidden;repos.members.list=async()=>members;repos.payments.paymentMethodsStatus=async()=>({status:'not_configured',charges_enabled:false,payouts_enabled:false});
repos.customerOps.usageHelpStatus=async()=>({usage_help:'r272',ai_configured:false});repos.customerOps.freeHelpStatus=async()=>({version:'r274',configured:false});repos.customerOps.guideAccess=async()=>({allowed:false});
const club={id:'clubA',nombre:'Club DEMO',slug:'club-demo',activo:true};
client.session={access_token:'fixture-access',user:{id:'fixture-account',email:'fixture@example.test'}};
client.fresh=async()=>client.session;
client.select=async n=>n==='miembros_club'?[{club_id:'clubA',rol:window.qa.role||'direccion',coordinacion:false,clubes:club}]:n==='perfiles'?[{nombre:'Fixture',apellidos:'Operator'}]:[];
client.rpc=async n=>n==='app_kombax_platform_legal_status_v129'?{required:false}:n==='app_kombax_account_birth_date_status_r117'?{required:false,age:30,source:'fixture'}:n==='app_kombax_platform_context_v055'?{authorized:false}:n==='app_kombax_mis_membresias_r58'?[]:{};
backend.contract=async()=>({operations:[]});
await backend.refreshClubAccess();window.qa.signedSession=state.session;window.qa.refresh=()=>backend.refreshClubAccess();
await renderFinance();(await import('/js/ui/usage-help.js')).installUsageHelp({clubRoutes:()=>[{id:'finance'}]});window.qaReady=true;
`;

(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:1000},locale:'es-ES'}),errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outbound.push(u.hostname);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main class="main-view" id="main-view"></main></div><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);

  await page.locator('#finance-register>summary').click();await page.locator('#finance-register-oneoff').click();await page.waitForSelector('.kx-collection-form');
  const f=page.locator('.kx-collection-form');await f.locator('[name=receiptMode]').selectOption('auto');
  await f.locator('[name=buyer]').fill('Fixture buyer');await f.locator('[name=concept]').fill('Fixture material');await f.locator('[name=amount]').fill('1.00');
  await f.locator('[name=received]').check();await f.locator('button[type=submit]').click();
  await page.waitForFunction(()=>window.qa.writes.length===2);await page.waitForSelector('.kx-collection-card');
  while(await page.locator('#modal-layer').count())await page.locator('#modal-close').click();
  // Returning from native PDF/print, payment or a backgrounded PWA triggers app focus refresh.
  // Refresh uses the actual backend session reconstruction, not a fabricated changed identity.
  const same=await page.evaluate(async()=>{await window.qa.refresh();return window.qa.signedSession===window.qa.state.session;});
  await page.locator('#fv2-tab-receipts').click();
  await page.waitForSelector('#fv2-tab-receipts[aria-current=page]',{timeout:2500});
  assert.equal(same,true,'identical session refresh must not orphan existing controls');
  await page.waitForSelector('[data-cph-pdf]');
  await page.locator('[data-cph-pdf]').first().click();await page.waitForSelector('[data-collection-pdf] a[download]',{timeout:15000});
  await page.locator('#modal-close').click();
  await page.evaluate(async()=>window.qa.refresh());
  await page.locator('#fv2-tab-payments').click();await page.waitForSelector('#fv2-tab-payments[aria-current=page]');
  await page.locator('#fv2-tab-oneoff').click();await page.waitForSelector('.kx-collection-kpis');await page.locator('#modal-close').click();
  assert.equal(await page.evaluate(()=>window.qa.writes.length),2,'no duplicate actual mutation');
  // Permission change must invalidate old object, not preserve stale authority.
  const changed=await page.evaluate(async()=>{window.qa.role='monitor';await window.qa.refresh();return window.qa.signedSession!==window.qa.state.session;});
  assert.equal(changed,true);await page.evaluate(async()=>window.qa.renderFinancePremium());
  assert.equal(await page.locator('#finance-register').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);console.log('PASS',width,'cash demo + receipt PDF + exact focus refresh, repeated navigation; permission downgrade blocks writes');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
