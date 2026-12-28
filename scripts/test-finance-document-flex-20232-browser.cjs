const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderFinancePremium}=await import('/js/modules/finance-premium.js'),{renderFinance}=await import('/js/modules/finance.js'),{closeModal}=await import('/js/ui/components.js'),{financeWorkspaceCopy:copy,financeWorkspaceKeys:keys}=await import('/js/i18n/finance-workspace-copy.js');
state.session={id:'fixture-account',club_id:'clubA',scope:'club',rol:'direccion',active_club_role:'direccion',roles:['direccion'],club:{nombre:'Club DEMO'}};state.route='finance';
window.UW_CONFIG.release.backendCapabilities.oneoffCollections=true;window.UW_CONFIG.release.backendCapabilities.financeDocumentFlex=true;window.UW_CONFIG.release.backendCapabilities.oneoffCardCheckout=false;window.UW_CONFIG.release.backendCapabilities.federationFinanceOffers=false;
window.qa={state,renderFinancePremium,closeModal,calls:[],writes:[],delay:false,change:(club,role)=>{state.session={...state.session,club_id:club,rol:role,roles:[role],active_club_role:role};window.dispatchEvent(new Event('kombax-account-context-changed'))},locales:['es','en','fr','pt','it','de','th','fil'].map(locale=>keys.map(key=>copy(key,locale)))};
let expenses=[],operations=[];const documents=[{id:'docA',nombre:'Factura fiscal DEMO',filename:'f.pdf',category:'facturas',estado:'vigente'},{id:'docB',nombre:'Licencia privada NO FISCAL',category:'federativas',estado:'vigente'}];
const members=[{id:'socioA',nombre:'DEMO',apellidos:'Alumno'}];
backend.select=async(name)=>name==='socios'?members:[];
backend.readRpc=async(n,p)=>{window.qa.calls.push([n,p]);if(window.qa.delay&&n.includes('dashboard'))await new Promise(r=>setTimeout(r,150));if(n.includes('flags'))return{finance_v2_enabled:true,finance_dashboard_v2_enabled:true,finance_reports_enabled:true};if(n.includes('dashboard'))return{analytics_version:150,summary:{},pending_validation:1,rows:[],months:[],aging:[],total_rows:0};if(n.includes('integrity'))return{blocking:0,warnings:0};if(n.includes('explorer'))return {rows:[],total:0};if(n==='app_kx_finance_expenses_flex_v1')return{rows:expenses,summary:{income_received:20,expense_recorded:expenses.reduce((n,x)=>n+x.total,0),expense_paid:expenses.reduce((n,x)=>n+x.total,0),cash_balance:20-expenses.reduce((n,x)=>n+x.total,0),vat_received:0},from:p.p_from,to:p.p_to};if(n==='app_kx_finance_expenses_v1')return{rows:[],summary:{income_received:20,expense_recorded:0,expense_paid:0,cash_balance:20,vat_received:0},from:p.p_from,to:p.p_to};if(n==='app_kx_finance_budget_v1')return[{project:'Proyecto DEMO',budget:200,executed:30,remaining:170}];if(n==='app_kx_entity_docs_list')return documents;if(n==='app_kx_collection_list_v1')return operations;if(n.startsWith('app_kx_collection_'))return n.includes('totals')?{paid_minor:0,pending_minor:0}:[];return null;};
backend.globalReadRpc=async(n,p)=>{window.qa.calls.push([n,p]);if(n==='app_kx_entity_docs_list')return documents;if(n==='app_kx_annual_cash_budget_v1')return{scope:p.p_scope,subject_id:p.p_subject,year:p.p_year,currency:p.p_currency,basis:'validated_cash',can_write:true,revision:0,planned_income_minor:null,planned_outflow_minor:null,planned_balance_minor:null,income_deviation_minor:null,outflow_deviation_minor:null,balance_deviation_minor:null,actual_income_minor:'0',actual_expense_minor:'0',actual_refund_minor:'0',actual_outflow_minor:'0',actual_balance_minor:'0'};if(n==='app_kx_manual_finance_projection_v1')return{club_id:p.p_club,from:p.p_from,to:p.p_to,currency:'EUR',basis:'validated_additional_income',count:0,oneoff_minor:'0',counter_minor:'0',total_minor:'0',monthly:[],rows:[]};return null};
const forbidden=async(...x)=>{window.qa.writes.push(x[0]);throw Error('fixture: writes forbidden')};
backend.writeRpc=async(n,p)=>{window.qa.writes.push([n,p]);if(n==='app_kx_finance_internal_expense_v1'){const x=p.p_payload;expenses.push({id:'expense-fixture',date:x.date,provider:x.provider,concept:x.concept,project:x.project,total:Number(x.amount),base:Number(x.amount),vat:0,document_kind:'internal',paid_date:x.date,document_id:null,payment_document_id:null,internal_reason:x.reason});return 'expense-fixture';}if(n==='app_kx_collection_create_v1'){const o={id:'fixture-collection',club_name:'DEMO club',buyer_name:p.p_buyer_name,concept:p.p_concept,amount_minor:p.p_amount_minor,method:p.p_method,state:'pending',available_on:p.p_available_on,due_on:p.p_due_on,receipt_mode:p.p_receipt_mode};operations.push(o);return o;}if(n==='app_kx_collection_action_v1'&&p.p_action==='confirm'){operations[0]={...operations[0],state:'paid',receipt_no:null};return operations[0];}throw Error('fixture forbidden write')};backend.globalWriteRpc=forbidden;backend.mutate=forbidden;backend.invokeFunction=forbidden;repos.members.list=async()=>members;repos.payments.paymentMethodsStatus=async()=>({status:'not_configured',charges_enabled:false,payouts_enabled:false});
repos.customerOps.usageHelpStatus=async()=>({usage_help:'r272',ai_configured:false});repos.customerOps.freeHelpStatus=async()=>({version:'r274',configured:false});repos.customerOps.guideAccess=async()=>({allowed:false});
await renderFinance();(await import('/js/ui/usage-help.js')).installUsageHelp({clubRoutes:()=>[{id:'finance'}]});window.qaReady=true;
`;

(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:1000},locale:'es-ES'}),errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outbound.push(u.hostname);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main class="main-view" id="main-view"></main></div><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);
  await page.locator('#finance-register>summary').click();await page.locator('#finance-register-oneoff').click();await page.waitForSelector('.kx-collection-form');
  const f=page.locator('.kx-collection-form');
  await f.locator('[name=receiptMode]').selectOption('none');
  await f.locator('[name=buyer]').fill('Fixture buyer');await f.locator('[name=concept]').fill('Fixture material');await f.locator('[name=amount]').fill('1.00');
  await f.locator('[name=received]').check();await f.locator('button[type=submit]').click();assert.equal(await page.evaluate(()=>window.qa.writes.length),0);
  await f.locator('[name=noReceiptConfirmed]').check();await f.locator('button[type=submit]').click();
  await page.waitForFunction(()=>window.qa.writes.length===2);await page.waitForSelector('.kx-collection-card');
  assert.match(await page.locator('.kx-collection-card').last().innerText(),/Sin recibo informativo por elección/);
  assert.deepEqual((await page.evaluate(()=>window.qa.writes)).map(([n,p])=>[n,p.p_receipt_mode||p.p_action]),[['app_kx_collection_create_v1','none'],['app_kx_collection_action_v1','confirm']]);
  await page.evaluate(async()=>{while(document.getElementById('modal-layer'))window.qa.closeModal();const m=await import('/js/modules/finance-expenses.js');await m.openFinanceExpenseEntry()});
  await page.waitForSelector('[data-expense-kind="internal"]');await page.locator('[data-expense-kind="internal"]').click();await page.waitForSelector('form [name=reason]');
  const exp=page.locator('#modal-layer form').last();
  assert.equal(await exp.locator('[name=vat],[name=provider_tax_id],[name=invoice_number]').count(),0);
  for(const [name,value] of Object.entries({provider:'Fixture paid',concept:'Fixture expense',amount:'7.25',reason:'No mandatory document in test fixture'}))await exp.locator('[name='+name+']').fill(value);
  // Test actual native form validation before and after the explicit confirmation.
  // This is not a requestSubmit bypass: use the same visible CTA and verify its event.
  await exp.evaluate(form=>{window.qa.expenseEvents={submit:0,invalid:[]};form.addEventListener('submit',()=>window.qa.expenseEvents.submit++);form.addEventListener('invalid',e=>window.qa.expenseEvents.invalid.push(e.target.name),true);});
  await exp.locator('button[type=submit]').click();assert.equal(await page.evaluate(()=>window.qa.writes.length),2);
  assert.deepEqual(await page.evaluate(()=>window.qa.expenseEvents),{submit:0,invalid:['confirm']});
  await exp.locator('[name=confirm]').check();
  assert.equal(await exp.locator('[name=confirm]').isChecked(),true);
  const validity=await exp.evaluate(form=>Array.from(form.elements).filter(e=>e.willValidate&&!e.validity.valid).map(e=>({name:e.name,message:e.validationMessage})));
  assert.deepEqual(validity,[],'Confirmed expense form must be natively valid');
  await exp.locator('button[type=submit]').click();
  try{await page.waitForFunction(()=>window.qa.writes.length===3);}
  catch(error){const diagnostic=await page.evaluate(()=>({events:window.qa.expenseEvents,writes:window.qa.writes.map(x=>Array.isArray(x)?x[0]:x),alert:document.querySelector('[data-expense-alert]')?.textContent||'',invalid:Array.from(document.querySelectorAll('#modal-layer :invalid')).map(e=>e.name).filter(Boolean)}));throw new Error('Expense confirmation did not record exactly one RPC: '+JSON.stringify(diagnostic),{cause:error});}
  assert.equal(await page.evaluate(()=>window.qa.expenseEvents.submit),1);
  await page.waitForSelector('#kx-fin-new-expense');
  assert.match(await page.locator('#modal-layer').innerText(),/Gasto interno registrado/);assert.match(await page.locator('#modal-layer').innerText(),/Sin desglose fiscal determinado/);assert.equal(await page.locator('#modal-layer [data-expense-doc]').count(),0);
  const x=(await page.evaluate(()=>window.qa.writes))[2];assert.equal(x[0],'app_kx_finance_internal_expense_v1');assert.equal(x[1].p_payload.amount,'7.25');assert.equal(x[1].p_confirm,true);
  await page.evaluate(()=>{window.qa.change('clubB','monitor')});await page.waitForFunction(()=>!document.getElementById('modal-layer'));
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);console.log('PASS',width,'none opt-in confirmation, canonical cash record, no receipt, internal expense confirmation, no fake tax fields, protected role and no outbound network');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
