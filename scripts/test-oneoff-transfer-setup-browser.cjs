const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{openCollectionCenter}=await import('/js/modules/oneoff-collections.js'),{closeModal}=await import('/js/ui/components.js');
window.UW_CONFIG.release.backendCapabilities.oneoffCollections=true;window.UW_CONFIG.release.backendCapabilities.oneoffCardCheckout=false;window.UW_CONFIG.release.backendCapabilities.financeDocumentFlex=true;
state.session={id:'fixture-account',club_id:'clubA',scope:'club',rol:'direccion',active_club_role:'direccion',roles:['direccion'],club:{nombre:'Club DEMO'}};state.route='finance';
const masked={id:'bank-fixture',label:'Fixture account',beneficiary:'Fixture club',last4:'5432',active:true};
const banks=[],writes=[],reads=[],operations=[];let providerCalls=0;
window.qa={writes,reads,providerCalls:()=>providerCalls,open:createImmediately=>openCollectionCenter({createImmediately}),close:closeModal,revoke:()=>{banks.length=0;},restore:()=>{banks.push({...masked});},switchRole:role=>{state.session={...state.session,rol:role,active_club_role:role,roles:[role]};window.dispatchEvent(new Event('kombax-account-context-changed'))}};
repos.members.list=async()=>[{id:'member-fixture',nombre:'DEMO',apellidos:'Alumno',estado:'activo'}];
repos.payments.paymentMethodsStatus=async()=>({status:'active',charges_enabled:true,payouts_enabled:true,card_enabled:true});
backend.invokeFunction=async()=>{providerCalls++;throw Error('forbidden provider');};
backend.readRpc=async(n,p)=>{reads.push(n);if(p.p_club_id!=='clubA')throw Error('wrong scope');if(n.includes('transfer_accounts'))return banks.map(b=>({...b}));if(n.includes('list'))return operations;if(n.includes('totals'))return {};throw Error('wrong read')};
backend.writeRpc=async(n,p)=>{if(p.p_club_id!=='clubA')throw Error('wrong scope');writes.push([n,{...p,p_iban:p.p_iban?'SYNTHETIC_IBAN':undefined}]);if(n.includes('transfer_account_save')){if(!p.p_confirm||p.p_iban!=='GB82WEST12345698765432')throw Error('invalid fixture confirmation');banks.push({...masked});return {...masked};}if(n.includes('collection_create')){if(p.p_method==='bank_transfer'&&(!banks.length||p.p_transfer_account_id!==masked.id))throw Error('invalid transfer');const r={id:'operation-fixture',club_id:'clubA',club_name:'Club DEMO',buyer_name:'Fixture buyer',concept:p.p_concept,amount_minor:p.p_amount_minor,method:p.p_method,state:'pending',available_on:p.p_available_on,due_on:p.p_due_on,receipt_mode:p.p_receipt_mode};operations.push(r);return r;}throw Error('unexpected write')};
window.qaReady=true;
`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,430,768,1280]){
const page=await browser.newPage({viewport:{width,height:900},locale:'es-ES'}),errors=[],outbound=[];page.on('pageerror',e=>errors.push(String(e)));
await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outbound.push(u.hostname);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view"></main><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);
await page.evaluate(()=>window.qa.open(true));const f=page.locator('#modal-layer .kx-collection-form');await f.waitFor();
assert.equal(await f.locator('[name=method] option[value=bank_transfer]').evaluate(o=>o.disabled),true);assert.equal(await f.locator('[name=method] option[value=card]').count(),0);
assert.ok(await f.locator('[data-bank-setup]').isVisible());assert.match(await f.locator('[data-bank-setup]').innerText(),/configura primero una cuenta bancaria/);
await f.locator('[name=buyer]').fill('Fixture buyer');await f.locator('[name=concept]').fill('Fixture materials');await f.locator('[name=amount]').fill('12.34');
await f.locator('[data-kx-oneoff=configure-bank]').click();await f.locator('[name=iban]').waitFor();await f.locator('[name=label]').fill('Fixture account');await f.locator('[name=beneficiary]').fill('Fixture club');await f.locator('[name=iban]').fill('GB82WEST12345698765432');
await f.locator('button[type=submit]').click();await f.locator('.kx-collection-error').waitFor();assert.equal(await page.evaluate(()=>qa.writes.length),0);
await f.locator('[name=confirmed]').check();assert.equal(await f.locator('[name=confirmed]').isChecked(),true);assert.equal(await f.evaluate(x=>x.checkValidity()),true);await f.locator('button[type=submit]').click();try{await f.locator('[name=method]').waitFor();}catch(e){throw Error('Bank setup failed: '+JSON.stringify(await page.evaluate(()=>({writes:qa.writes.map(x=>x[0]),invalid:[...document.querySelectorAll('#modal-layer :invalid')].map(e=>e.name),alert:document.querySelector('#modal-layer .kx-collection-error')?.textContent}))),{cause:e})}
assert.equal(await f.locator('[name=method]').inputValue(),'bank_transfer');assert.equal(await f.locator('[name=bank]').inputValue(),'bank-fixture');assert.equal(await f.locator('[name=concept]').inputValue(),'Fixture materials');assert.equal(await f.locator('[name=amount]').inputValue(),'12.34');assert.equal(await f.locator('[name=method] option[value=card]').count(),0);
assert.match(await f.locator('[name=bank]').innerText(),/5432/);assert.doesNotMatch(await f.innerText(),/GB82WEST/);
// Simulate withdrawal after setup: no new charge is written with the revoked bank.
await page.evaluate(()=>qa.revoke());await f.locator('button[type=submit]').click();await f.locator('.kx-collection-error').waitFor();assert.equal(await page.evaluate(()=>qa.writes.length),1);
await page.evaluate(()=>qa.restore());await f.locator('button[type=submit]').click();await page.waitForSelector('.kx-collection-card');
const writes=await page.evaluate(()=>qa.writes);assert.equal(writes.length,2);assert.equal(writes[1][0],'app_kx_collection_create_v1');assert.equal(writes[1][1].p_method,'bank_transfer');assert.equal(writes[1][1].p_transfer_account_id,'bank-fixture');assert.equal(writes[1][1].p_amount_minor,1234);
// Returning through the centre must read the updated bank catalog instead of the original snapshot.
await page.evaluate(()=>{qa.close();qa.revoke();return qa.open(false)});await page.locator('[data-kx-oneoff=banks]').click();await page.locator('[data-kx-oneoff=add]').click();
await f.locator('[name=label]').fill('Fixture account');await f.locator('[name=beneficiary]').fill('Fixture club');await f.locator('[name=iban]').fill('GB82WEST12345698765432');await f.locator('[name=confirmed]').check();await f.locator('button[type=submit]').click();await page.locator('[data-disable-bank=bank-fixture]').waitFor();
await page.locator('#modal-back').click();await page.locator('[data-kx-oneoff=new]').click();await f.locator('[name=method]').waitFor();assert.equal(await f.locator('[name=method] option[value=bank_transfer]').evaluate(o=>o.disabled),false);
await f.locator('[name=method]').selectOption('bank_transfer');assert.equal(await f.locator('[name=bank]').inputValue(),'bank-fixture');
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.evaluate(()=>qa.switchRole('alumno'));await page.waitForFunction(()=>!document.getElementById('modal-layer'));
assert.equal(await page.evaluate(()=>qa.providerCalls()),0);assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);console.log('PASS',width,'transfer setup + explicit opt-in, preserved draft, fresh masked catalog, revoked bank denies, Stripe closed, no network');await page.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
