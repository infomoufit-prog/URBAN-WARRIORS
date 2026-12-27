const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),styles=fs.readFileSync(path.join(root,'web/index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=','base64');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:900},locale:'es-ES',serviceWorkers:'block'}),errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.origin);return r.fulfill({status:200,contentType:'application/json',body:'[]'});}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="chat" style="width:min(100%,520px);margin:auto"></main></body></html>'});const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
   const {mountAssistProductForm}=await import('/js/ui/assist-product-form.js');
   const {state}=await import('/js/core/state.js'),{repos:realRepos}=await import('/js/core/repositories.js'),{backend:realBackend}=await import('/js/core/backend.js');
   const id=n=>'d3c4bcdc-abcd-4567-8012-'+String(n).padStart(12,'0'), [actor,brand,provider,cat,created]=[1,2,3,4,5].map(id);
   let rows=[],writes=[],uploads=[],done=null,live=true;const session={id:actor,scope:'kombax'};
   const backend={globalReadRpc:async()=>({id:provider,perfil_directo_id:brand,sujeto_tipo:'marca',estado:'publicada',verificada:true,nombre:'Marca autorizada'})};
   const repos={kombaxShowcase:{categories:async()=>[{id:cat,nombre:'Material',slug:'material'}],myItems:async()=>rows,saveItem:async(p,guard)=>{if(!guard()||p.estado!=='borrador'||p.commerce_enabled!==false)throw Error('forbidden');writes.push(p);const r={...p,id:p.id||created,listing_kind:'product'};rows=[r];return r;},saveListingMeta:async(id,p)=>({ok:true,data:{id,product_type:p.product_type}}),uploadImage:async(p,f,guard)=>{if(!guard())throw Error('forbidden');uploads.push(f.name);const path=actor+'/showcase/'+provider+'/test.png';return {path,url:'https://test.invalid/storage/v1/object/public/kombax-public-media/'+path};},removeUploadedImage:async()=>{throw Error('unexpected cleanup')} }};
   window.qa={counts:()=>({writes:writes.length,uploads:uploads.length,done}),mount:()=>mountAssistProductForm(document.getElementById('chat'),{sessionSource:()=>session,workspaceSource:()=>({profileId:brand,type:'marca'}),tenantRef:'profile:'+brand,repos,backend,assertCurrent:()=>live,locale:'es',onSaved:x=>done=x}),race:async()=>{
     state.session=session;let uploaded=0;const native=window.createImageBitmap,oldUpload=realBackend.upload;let resolve;
     let enter;const gate=new Promise(r=>enter=r);
     window.createImageBitmap=async()=>{enter();await new Promise(r=>resolve=r);return {width:1,height:1,close(){}};};realBackend.upload=async()=>{uploaded++;return {}};
     try{const task=realRepos.kombaxShowcase.uploadImage(provider,new File(['test'],'test.png',{type:'image/png'}),()=>true);await gate;state.session={...session,id:id(8)};resolve();let denied=false;try{await task;}catch{denied=true;}return {denied,uploaded};}finally{state.session=session;window.createImageBitmap=native;realBackend.upload=oldUpload;}
   }};
   await window.qa.mount();
  });
  const form=page.locator('.kx-assist-product-form');await form.getByLabel('Nombre',{exact:true}).fill('Guantes');
  await form.getByLabel('Resumen',{exact:true}).fill('Resumen');await form.getByLabel('Descripción',{exact:true}).fill('Descripción completa');await form.getByLabel('Tipo de producto (opcional)',{exact:true}).fill('Material');
  await form.getByLabel('Modalidad prevista').selectOption('sale');await form.getByLabel('Precio orientativo (€)').fill('19.99');
  await form.locator('input[type=file]').setInputFiles({name:'guante.png',mimeType:'image/png',buffer:png});
  await form.getByRole('button',{name:'Revisar borrador'}).click();await form.getByRole('button',{name:'Confirmar y guardar borrador'}).waitFor();
  assert.equal(await form.locator('.kx-assist-product-previews img').count(),1);assert.deepEqual(await page.evaluate(()=>window.qa.counts()),{writes:0,uploads:0,done:null});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
  await form.getByRole('button',{name:'Confirmar y guardar borrador'}).click();await page.waitForFunction(()=>window.qa.counts().done?.status==='complete');
  const result=await page.evaluate(()=>window.qa.counts());assert.equal(result.writes,2);assert.equal(result.uploads,1);assert.equal(result.done.images,1);
  assert.deepEqual(await page.evaluate(()=>window.qa.race()),{denied:true,uploaded:0});assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS',width,'inline photo, preview, confirm, real contract draft/readback, no network external, optimize-account race denied');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
