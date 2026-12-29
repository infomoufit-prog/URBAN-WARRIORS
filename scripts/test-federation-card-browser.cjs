const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const {PDFDocument}=require('pdf-lib');
const root=path.resolve('web');const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
const fixture='<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script><link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/kombax-premium.css"></head><body style="margin:0;padding:12px"><main id="mount" class="kxfc-root"></main></body></html>';
const ID=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 for(const width of [360,390,430,768,1280]){
  const context=await browser.newContext({viewport:{width,height:1170},locale:'es-ES',serviceWorkers:'block'});let external=0;
  await context.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.hostname==='poggsobhtutbuagjiydc.supabase.co'&&u.pathname.endsWith('/kx_federation_card_verify_v1'))return r.fulfill({contentType:'application/json',body:JSON.stringify({valid:r.request().postDataJSON().p_token===ID(3)}),headers:{'access-control-allow-origin':'*'}});
   if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fixture});
   const file=path.resolve(root,'.'+u.pathname);if(!file.startsWith(root+path.sep))return r.abort();
   try{return await r.fulfill({body:await fs.readFile(file),contentType:mime[path.extname(file)]||'application/octet-stream'});}catch{return r.fulfill({status:404,body:''});}
  });
  const page=await context.newPage();await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
   const ID=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),f=ID(1),l=ID(2),token=ID(3);
   const {mountFederationCard}=await import('/js/ui/federation-card.js');const root=document.querySelector('#mount');
   const cn=document.createElement('canvas');cn.width=64;cn.height=64;const ctx=cn.getContext('2d');ctx.fillStyle='#146ead';ctx.fillRect(0,0,64,64);const logo=cn.toDataURL('image/png');
   let mode='manager',scope='federation',revision=0,status='missing',color='#1d4ed8',secondary='#ffffff',authorized=false,control=null,calls=[];
   const dto=()=>({license_id:l,federation_id:f,revision,state:status,token:status==='active'?token:null,can_issue:mode==='manager'&&status==='missing',can_renew:false,can_design:mode==='manager'&&status==='active',can_revoke:mode==='manager'&&status==='active',can_guardian_allow:mode==='guardian'&&!authorized,can_guardian_withdraw:mode==='guardian'&&authorized,guardian_required:mode==='guardian'&&!authorized,
       holder_name:'DEMO ALEX NORTE · SIN VALIDEZ REAL',federation_name:'FEDERACIÓN DEMO',discipline:'Kickboxing',category:'Senior',season:'2027',license_number:'DEMO-0001',valid_from:'2026-01-01',expires_at:'2099-12-31',primary_color:color,secondary_color:secondary,logo_path:ID(9)+'/'+f+'/logo.png'});
   const rpc=async(action,args)=>{
    calls.push({action,args});if(action==='mine')return {items:[dto()]};
    if(args.p_license!==l||args.p_federation!==f)throw Error('wrong scope');
    if(action==='get')return dto();
    if(args.p_revision!==revision||args.p_payload?.confirmed!==true)throw Error('unconfirmed write');
    if(action==='issue'&&mode==='manager'){status='active';revision++;color=args.p_payload.primary_color;secondary=args.p_payload.secondary_color;}
    else if(action==='design'&&mode==='manager'){revision++;color=args.p_payload.primary_color;secondary=args.p_payload.secondary_color;}
    else if(action==='revoke'&&mode==='manager'){revision++;status='revoked';}
    else if(action==='guardian_allow'&&mode==='guardian'&&args.p_payload.policy==='federation-private-card-20226-v1'){authorized=true;}
    else if(action==='guardian_withdraw'&&mode==='guardian'&&authorized){authorized=false;status='revoked';revision++;}
    else throw Error('forbidden');
    return dto();
   };
   let sealState='pending',sealRev=1;const sealReq=ID(11),sealCalls=[];
   const sealRpc=async(name,args,guard)=>{guard();if(mode!=='manager'||args.p_federation!==f||args.p_license!==l)throw Error('wrong issuer');sealCalls.push(name);if(name==='kx_federation_club_seal_status_20238')return {federation_id:f,license_id:l,enabled:true,items:[{id:sealReq,revision:sealRev,card_revision:1,state:sealState,club_name:'DEMO Club',can_approve:sealState==='pending',can_close:['pending','approved'].includes(sealState)}]};if(name==='kx_federation_club_seal_decide_20238'&&args.p_request===sealReq&&args.p_revision===sealRev&&args.p_confirm===true){sealState=args.p_decision==='approve'?'approved':'revoked';sealRev++;return {id:sealReq,revision:sealRev,state:sealState};}throw Error('denied');};
   const show=(m)=>{control?.dispose();mode=m;scope=m;control=mountFederationCard(root,{...(m==='manager'?{federation:f,license:l}:{holderFilters:{member_id:ID(8),club_id:ID(9)}}),rpc,sealRpc,scopeKey:()=>scope,authCheck:()=>true,loadLogo:async()=>logo});};
   window.UW_CONFIG.release.backendCapabilities.privateClubCardFederationSeal20238=true;window.qa={show,calls,sealCalls,changeScope:()=>scope='other',setStatus:x=>status=x,dispose:()=>control?.dispose()};show('manager');
  });
  const button=a=>page.locator('[data-kxfc-action="'+a+'"]'),confirm=()=>page.locator('[data-kxfc-confirm]').check();
  await button('issue').waitFor();
  assert.equal(await button('issue').isDisabled(),true);assert.equal(await page.locator('.kxfc-qr svg').count(),0);
  assert.equal(await page.locator('.kxfc-logo img').count(),2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'no overflow '+width);
  const approval=page.locator('[data-fed-seal-action="approve"]');await approval.waitFor();assert.equal(await approval.isDisabled(),true);await page.locator('[data-fed-seal-confirm]').check();await approval.click();await page.locator('[data-fed-seal-action="revoke"]').waitFor();assert.ok(await page.locator('[data-kxfc-club-seal]').textContent().then(x=>x.includes('Convalidado por Federación')));await page.locator('[data-fed-seal-confirm]').check();await page.locator('[data-fed-seal-action="revoke"]').click();await page.waitForFunction(()=>document.querySelector('[data-kxfc-club-seal]')?.textContent.includes('Sello revocado'));assert.equal(await page.evaluate(()=>window.qa.sealCalls.filter(x=>x==='kx_federation_club_seal_decide_20238').length),2);
  await page.locator('[data-kxfc-presets]').selectOption('red-black');
  await confirm();await button('issue').click();await button('print').waitFor();
  assert.equal(await page.locator('.kxfc-qr svg').count(),1);
  assert.equal(await page.locator('.kxfc-face').first().evaluate(x=>getComputedStyle(x).getPropertyValue('--fc-accent').trim()),'#c80d2b');
  await page.addScriptTag({url:'/assets/vendor/jsqr-1.4.0/jsQR.js'});
  const decoded=await page.evaluate(async()=>{const svg=document.querySelector('.kxfc-qr svg');const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));try{const img=new Image();img.src=url;await img.decode();const cn=document.createElement('canvas');cn.width=cn.height=320;const ctx=cn.getContext('2d');ctx.drawImage(img,0,0);const data=ctx.getImageData(0,0,320,320);return window.jsQR(data.data,320,320)?.data;}finally{URL.revokeObjectURL(url);}});
  assert.equal(decoded,'https://kombax.es/federation-card.html#'+ID(3));
  const pending=context.waitForEvent('page');await button('print').click();const popup=await pending;await popup.locator('.kxfc-print button:not([disabled])').waitFor();
  await popup.evaluate(()=>{window.close=()=>{};window.print=()=>window.__printClicked=true;});await popup.locator('.kxfc-print button').click();await popup.waitForFunction(()=>window.__printClicked===true);const pdf=await popup.pdf({format:'A4',printBackground:true});assert.ok(pdf.length>4000);const doc=await PDFDocument.load(pdf);assert.equal(doc.getPageCount(),1);await popup.close();
  await page.locator('[data-kxfc-presets]').selectOption('mono-white');assert.equal(await button('print').isDisabled(),true);assert.equal(await page.locator('.kxfc-qr svg').count(),0);await confirm();await button('design').click();await button('print').waitFor();assert.equal(await page.locator('.kxfc-face').first().evaluate(x=>getComputedStyle(x).getPropertyValue('--fc-accent').trim()),'#ffffff');
  await confirm();await button('revoke').click();await page.waitForFunction(()=>document.querySelector('.kxfc-status:last-of-type')?.textContent.includes('Revocado')||document.getElementById('mount').textContent.includes('Revocado'));assert.equal(await button('print').count(),0);assert.equal(await page.locator('.kxfc-qr svg').count(),0);
  await page.evaluate(()=>{window.qa.setStatus('missing');window.qa.show('guardian');});
  await page.locator('[data-kxfc-license]').click();await button('guardian_allow').waitFor();assert.equal(await page.locator('[data-kxfc-club-seal]').count(),0);assert.equal(await button('issue').count(),0);await confirm();await button('guardian_allow').click();await button('guardian_withdraw').waitFor();await confirm();await button('guardian_withdraw').click();await page.waitForFunction(()=>document.getElementById('mount').textContent.includes('Revocado'));
  await page.evaluate(()=>window.qa.changeScope());await page.waitForFunction(()=>!document.getElementById('mount').innerHTML);
  const verifier=await context.newPage();await verifier.goto('http://127.0.0.1:4189/federation-card.html#'+ID(3));await verifier.locator('[data-valid=true]').waitFor();assert.equal(await verifier.getByText('DEMO ALEX NORTE').count(),0);
  await verifier.goto('http://127.0.0.1:4189/federation-card.html#invalid');await verifier.reload();await verifier.locator('[data-valid=false]').waitFor();assert.equal(external,0);
  await context.close();console.log('PASS '+width+'px issue, palette, actual PDF, QR decode/verify, revoke, guardian, context disposal');
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1);});
