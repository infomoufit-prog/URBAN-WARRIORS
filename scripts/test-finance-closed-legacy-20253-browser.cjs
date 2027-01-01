const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),{renderFinance}=await import('/js/modules/finance.js');
const {setLocale}=await import('/js/i18n/index.js');setLocale('es');
const club='fixture-club',id='fixture-member',member={id,nombre:'Alumno',apellidos:'DEMO'};
const fees=[['fee-open','pendiente',20],['fee-paid','pagada',30],['fee-annulled','anulada',90],['fee-cancelled','cancelada',70],['fee-exempt','exenta',45]].map(([id,estado,importe])=>({id,socio_id:member.id,club_id:club,estado,importe,concepto:'DEMO '+estado,origen:'cuota',periodo:'2026-12-01',vencimiento:'2026-12-01'}));
const rows=fees.map(f=>({...f,cuota_id:f.id,socio_nombre:member.nombre,socio_apellidos:member.apellidos,mes:12,anio:2026,pagado_validado:f.estado==='pagada'?30:0,saldo:f.estado==='pagada'?0:f.importe}));
window.qa={state,writes:[],reads:[],render:async(role)=>{state.session={id:'fixture-account',club_id:club,scope:'club',rol:role,active_club_role:role,roles:[role],club:{nombre:'Club DEMO'}};state.route='finance';await renderFinance()}};
for(const name of ['account','detail','fees','payments','receipts','years','metricsAnnual'])repos.finance[name]=async()=>{qa.reads.push(name);return name==='fees'?fees:name==='payments'?[{id:'p-rejected',cuota_id:'fee-open',socio_id:member.id,importe:20,estado_validacion:'rechazado',metodo:'efectivo',fecha:'2026-12-01'}]:name==='years'?rows:name==='receipts'||name==='metricsAnnual'?[]:rows};
repos.scopes.context=async()=>({club_id:club,finance_level:'receipts'});repos.scopes.finance=async()=>rows.map(r=>({...r,finance_level:'receipts',can_collect:true}));repos.scopes.collect=async(...args)=>{qa.writes.push(args);throw Error('fixture write forbidden');};repos.portal.visibleMembers=async()=>[member];repos.members.list=async()=>[member];repos.tariffs.list=async()=>[];repos.payments.payerOptions=async()=>({card_available:true,sepa_available:true,mandates:[]});repos.payments.paymentMethodsStatus=async()=>({status:'not_configured',charges_enabled:false,payouts_enabled:false,sepa_enabled:true,sepa_capability_status:'active'});
backend.readRpc=async n=>n.includes('flags')?{finance_v2_enabled:false,finance_dashboard_v2_enabled:false}:[];backend.globalReadRpc=async()=>[];backend.select=async()=>[];backend.writeRpc=backend.globalWriteRpc=backend.mutate=backend.invokeFunction=async(...args)=>{qa.writes.push(args);throw Error('fixture write forbidden');};
await qa.render('alumno');window.qaReady=true;
`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const [width,height] of [[360,800],[390,844],[844,390],[1280,900]]){
 const page=await browser.newPage({viewport:{width,height},locale:'es-ES',serviceWorkers:'block'}),errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.origin);return r.abort();}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view"></main><script type="module">'+fixture+'</script></body>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);
 const open=page.locator('.communicate-pay');console.log('OBSERVED',width,await open.evaluateAll(nodes=>nodes.map(x=>x.dataset.id)));
 assert.deepEqual(await open.evaluateAll(nodes=>nodes.map(x=>x.dataset.id)),['fee-open']);
 assert.deepEqual(await page.locator('.stripe-pay').evaluateAll(nodes=>nodes.map(x=>x.dataset.id)),['fee-open']);
 assert.deepEqual(await page.locator('.sepa-setup').evaluateAll(nodes=>nodes.map(x=>x.dataset.id)),['fee-open']);
 for(const closed of ['fee-annulled','fee-cancelled','fee-exempt'])assert.equal(await page.locator('[data-id="'+closed+'"]').count(),0);
 assert.match(await page.locator('#main-view .metrics').innerText(),/20,00/);assert.doesNotMatch(await page.locator('#main-view .metrics').innerText(),/225,00/);
 assert.equal(await page.getByText('DEMO exenta',{exact:true}).count(),1,'closed history retained');
 await page.evaluate(()=>qa.render('direccion'));await page.getByText('DEMO exenta',{exact:true}).first().waitFor();
 assert.deepEqual(await page.locator('.admin-pay').evaluateAll(nodes=>nodes.map(x=>x.dataset.id)),['fee-open']);
 assert.deepEqual(await page.locator('.sepa-charge').evaluateAll(nodes=>nodes.map(x=>x.dataset.id)),['fee-open']);
 assert.equal(await page.locator('.void-fee').count(),0,'rejected-linked fee requires guarded backend workflow, not broad void');
 assert.deepEqual(await page.locator('.pause-fee').evaluateAll(nodes=>nodes.map(x=>x.dataset.id)),['fee-open']);
 assert.match(await page.locator('#main-view .metrics').innerText(),/50,00/);assert.match(await page.locator('#main-view .metrics').innerText(),/20,00/);
 await page.evaluate(()=>qa.render('monitor'));await page.getByText('DEMO exenta',{exact:true}).first().waitFor();
 assert.deepEqual(await page.locator('.monitor-collect').evaluateAll(nodes=>nodes.map(x=>x.dataset.id)),['fee-open']);
 const exempt=page.locator('tr').filter({hasText:'DEMO exenta'});assert.match(await exempt.innerText(),/0,00/);

 assert.equal(await page.evaluate(()=>qa.writes.length),0);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();console.log('PASS',width,'closed legacy fees retain history, no payment/notice actions, rejected debt retained');
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
