const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const token='KX-DEMO-CLUB-CARD-NOT-VALID';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 for(const width of (process.env.KX_CLUB_CARD_WIDTHS||'360,390,768,844,1280').split(',').map(Number)){
  const page=await browser.newPage({viewport:{width,height:width===844?390:900},locale:'es-ES',serviceWorkers:'block'});let external=0,tamperFixture=false;
  await page.context().addInitScript(()=>{window.print=()=>{window.__printed=true;};});
  const mime={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
  await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'||r.request().method()!=='GET'){external++;return r.abort();}
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="mount" style="padding:12px"></main></body></html>'});
   if(tamperFixture&&u.pathname==='/assets/club-card-demo-fixture.png')return r.fulfill({contentType:'image/png',body:Buffer.from('not the bundled image')});
   const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
   return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});});
  await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
   const {state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js');
   const {clubCardManagerEntryHtml,bindClubCardDemoEntry}=await import('/js/ui/club-card-entry.js');
   const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
   state.session={id:id(2),club_id:id(1),rol:'direccion',scope:'club'};client.session={access_token:'synthetic-fixture-token',user:{id:id(2)}};
   const root=document.getElementById('mount');root.innerHTML=clubCardManagerEntryHtml(state.session);bindClubCardDemoEntry(root);
  });
  const button=page.locator('#club-private-card-demo');assert.equal(await button.count(),1);await button.click();
  const panel=page.locator('[data-club-card-demo]');await panel.locator('[data-demo-file]').waitFor();
  assert.equal(await panel.locator('[data-demo-action="print"]').isDisabled(),true);
  assert.equal(await panel.locator('.kxcc-portrait-photo img').count(),0);
  assert.equal(await panel.locator('.kxcc-qr svg').count(),0);
  assert.match(await panel.locator('.kxcc-portrait-empty').innerText(),/Sin retrato/);
  assert.match(await panel.locator('.kxcc-qr').innerText(),/sin QR válido/);
  const entryLayout=await page.evaluate(()=>{
   const root=document.querySelector('[data-club-card-demo]'),a=root.querySelector('[data-demo-action="fixture"]'),b=root.querySelector('[data-demo-action="issue"]'),preview=root.querySelector('[data-demo-face]'),style=root.querySelector('[data-demo-style]'),r=x=>x.getBoundingClientRect();
   return {buttons:[a,b].every(x=>r(x).top>=0&&r(x).bottom<=innerHeight&&r(x).height>=44),previewBeforePalette:r(preview).top<r(style).top,previewStartsSoon:r(preview).top<innerHeight,order:Boolean(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING),count:[a,b].map(x=>root.querySelectorAll('[data-demo-action="'+x.dataset.demoAction+'"]').length)};
  });assert.deepEqual(entryLayout,{buttons:true,previewBeforePalette:true,previewStartsSoon:true,order:true,count:[1,1]});

  await panel.locator('[data-demo-file]').setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('not a test image')});
  await panel.locator('[data-demo-status]').filter({hasText:'No se ha podido abrir'}).waitFor();
  assert.equal(await panel.locator('.kxcc-portrait-photo img').count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('kombax:club-card-demo:20241'))?.value.fixture??false),false);
  tamperFixture=true;await panel.locator('[data-demo-action="fixture"]').click();await panel.locator('[data-demo-status]').filter({hasText:'No se ha podido abrir'}).waitFor();
  assert.equal(await panel.locator('.kxcc-portrait-photo img').count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('kombax:club-card-demo:20241'))?.value.fixture??false),false);
  tamperFixture=false;
  await panel.locator('[data-demo-file]').setInputFiles(path.join(root,'assets/club-card-demo-fixture.png'));
  await panel.locator('.kxcc-portrait-photo img').waitFor();
  const manualPhoto=await panel.locator('.kxcc-portrait-photo img').getAttribute('src');
  await panel.locator('[data-demo-action="remove"]').click();assert.equal(await panel.locator('.kxcc-portrait-photo img').count(),0);
  await page.evaluate(()=>document.querySelector('[data-club-card-demo]').dispatchEvent(new Event('kx:modal-before-close')));await panel.waitFor({state:'detached'});
  await button.click();await panel.locator('[data-demo-file]').waitFor();assert.equal(await panel.locator('.kxcc-portrait-photo img').count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('kombax:club-card-demo:20241')).value.fixture),false);
  await panel.locator('[data-demo-action="fixture"]').focus();await page.keyboard.press('Enter');await panel.locator('.kxcc-portrait-photo img').waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.demoAction),'fixture');
  assert.equal(await panel.locator('.kxcc-portrait-photo img').getAttribute('src'),manualPhoto);
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('kombax:club-card-demo:20241')).value.fixture),true);
  await panel.locator('[data-demo-palette]').first().click();await panel.locator('[data-demo-action="issue"]').focus();await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.demoAction),'issue');
  assert.equal(await panel.locator('[data-demo-face] .kxcc-watermark').count(),2);assert.equal(await panel.locator('[data-demo-face] .kxcc-qr svg').count(),1);
  assert.match(await panel.locator('[data-demo-face]').innerText(),/DEMO · SIN VALIDEZ/);
  await page.addScriptTag({url:'/assets/vendor/jsqr-1.4.0/jsQR.js'});
  const decoded=await page.evaluate(async()=>{
   const svg=document.querySelector('[data-demo-face] .kxcc-qr svg'),image=new Image(),url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
   try{image.src=url;await image.decode();const canvas=document.createElement('canvas');canvas.width=320;canvas.height=320;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,320,320);return window.jsQR(ctx.getImageData(0,0,320,320).data,320,320)?.data;}finally{URL.revokeObjectURL(url);}
  });assert.equal(decoded,token);

  const image=await panel.locator('.kxcc-portrait-photo img').getAttribute('src');
  await panel.locator('[data-demo-verify] input').fill(token);await panel.locator('[data-demo-verify] button').click();
  assert.match(await panel.locator('[data-demo-result]').innerText(),/SIN VALIDEZ/);
  await panel.locator('[data-demo-verify] input').fill('ab'.repeat(32));await panel.locator('[data-demo-verify] button').click();assert.match(await panel.locator('[data-demo-result]').innerText(),/No es el QR/);
  const fit=()=>page.evaluate(()=>Array.from(document.querySelectorAll('[data-demo-face] .kxcc-face')).every(face=>{
    const f=face.getBoundingClientRect(),w=face.querySelector('.kxcc-watermark'),r=w.getBoundingClientRect(),foot=face.querySelector('.kxcc-bottom').getBoundingClientRect(),q=face.querySelector('.kxcc-qr')?.getBoundingClientRect();
    return r.left>=f.left&&r.right<=f.right&&r.top>=f.top&&r.bottom<=foot.top&&foot.bottom<=f.bottom&&w.scrollHeight<=w.clientHeight+1&&(!q||q.bottom<=r.top);
  }));
  assert.ok(await fit(),'DEMO band entirely inside the card without overlapping QR/footer');
  const downloadPromise=page.waitForEvent('download');await panel.locator('[data-demo-action="pdf"]').click();const download=await downloadPromise;assert.equal(download.suggestedFilename(),'KOMBAX-DEMO-SIN-VALIDEZ.pdf');
  const downloadPath=await download.path();const bytes=fs.readFileSync(downloadPath);const {PDFDocument}=await import('../web/assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');const doc=await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(),1);assert.equal(doc.getTitle(),'KOMBAX DEMO · SIN VALIDEZ');assert.ok(Math.abs(doc.getPage(0).getWidth()-210*72/25.4)<.02);
  // Read the downloaded PDF itself (not a screenshot of the preview): exact
  // image sizes, physical draw scales and an independently decoded DEMO QR.
  const {PDFName,PDFNumber,PDFDict,PDFArray,PDFRawStream,decodePDFRawStream}=await import('../web/assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
  const pg=doc.getPage(0),streams=pg.node.Contents();
  const objects=pg.node.Resources().lookup(PDFName.of('XObject'),PDFDict),images=objects.values().map(ref=>doc.context.lookup(ref,PDFRawStream));
  assert.equal(images.length,2);
  const contents=streams.asArray().map(ref=>Buffer.from(decodePDFRawStream(doc.context.lookup(ref,PDFRawStream)).decode()).toString()).join(' ');
  assert.ok(contents.includes(String(54*72/25.4))&&contents.includes(String(85.6*72/25.4)),contents);
  const jsqrModule={exports:{}};require('node:vm').runInNewContext(fs.readFileSync(path.join(root,'assets/vendor/jsqr-1.4.0/jsQR.js'),'utf8'),{module:jsqrModule,exports:jsqrModule.exports});
  const found=[];for(const image of images){const w=image.dict.lookup(PDFName.of('Width'),PDFNumber).asNumber(),h=image.dict.lookup(PDFName.of('Height'),PDFNumber).asNumber();assert.deepEqual([w,h],[540,856]);const rgb=decodePDFRawStream(image).decode();assert.equal(rgb.length,w*h*3);const rgba=new Uint8ClampedArray(w*h*4);for(let i=0,j=0;i<rgb.length;i+=3,j+=4){rgba[j]=rgb[i];rgba[j+1]=rgb[i+1];rgba[j+2]=rgb[i+2];rgba[j+3]=255;}found.push(jsqrModule.exports(rgba,w,h)?.data||null);}
  assert.deepEqual(found,[null,token]);

  const popPromise=page.waitForEvent('popup');await panel.locator('[data-demo-action="print"]').click();const popup=await popPromise;
  await popup.locator('.kxcc-face').first().waitFor();assert.equal(await popup.locator('.kxcc-face').count(),2);assert.equal(await popup.locator('.kxcc-watermark').count(),2);
  const rect=await popup.locator('.kxcc-face').first().boundingBox();assert.ok(Math.abs(rect.width-54*96/25.4)<2&&Math.abs(rect.height-85.6*96/25.4)<2,JSON.stringify(rect));
  const pdf=await popup.pdf({printBackground:true,preferCSSPageSize:true});assert.ok(pdf.length>1000);
  await popup.close();
  const storage=await page.evaluate(()=>sessionStorage.getItem('kombax:club-card-demo:20241'));assert.ok(storage.includes('"fixture":true')&&!storage.includes('data:image')&&!storage.includes('synthetic-fixture-token'));
  await page.evaluate(()=>{const e=new Event('kx:modal-before-close');document.querySelector('[data-club-card-demo]').dispatchEvent(e);});
  await button.click();await panel.locator('.kxcc-portrait-photo img').waitFor();assert.equal(await panel.locator('.kxcc-portrait-photo img').getAttribute('src'),image);
  assert.equal(await panel.locator('.kxcc-qr svg').count(),1);
  // Real module navigation previously called dispose(true), deleting the synthetic fixture marker.
  await page.evaluate(()=>{location.hash='demo-other';});
  await panel.waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('kombax:club-card-demo:20241')).value.fixture),true);
  await button.click();await panel.locator('.kxcc-portrait-photo img').waitFor();
  assert.equal(await panel.locator('.kxcc-portrait-photo img').getAttribute('src'),image);
  assert.equal(await panel.locator('.kxcc-qr svg').count(),1);
  await page.evaluate(()=>history.back());await panel.waitFor({state:'detached'});
  await button.click();await panel.locator('.kxcc-portrait-photo img').waitFor();
  assert.equal(await panel.locator('.kxcc-portrait-photo img').getAttribute('src'),image);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  // Switching account/role after closing the modal must also clear the marker.
  await page.evaluate(()=>document.querySelector('[data-club-card-demo]').dispatchEvent(new Event('kx:modal-before-close')));await panel.waitFor({state:'detached'});
  await page.evaluate(async()=>{const {state}=await import('/js/core/state.js');const {accountContextChanged}=await import('/js/core/account-context.js');state.session={...state.session,rol:'alumno'};window.dispatchEvent(new Event(accountContextChanged));});
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('kombax:club-card-demo:20241')),null);
  assert.equal(external,0);await page.close();console.log('PASS',width,'actual entry, validated built-in and upload fixture only, no unselected persistence, issue, QR demo-only, direct PDF and print 54x85.6, full warning, same-club navigation/reopen, role disposal, no API traffic');
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
