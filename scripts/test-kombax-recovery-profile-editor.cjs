const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=process.cwd(),styles=fs.readFileSync(path.join(root,'web/index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [390,540,768,1280]){
 const page=await browser.newPage({viewport:{width,height:1170},locale:'es-ES',serviceWorkers:'block'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.fulfill({status:200,contentType:'application/json',body:'[]'});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="app"></main></body></html>'});const f=path.resolve(root,'web','.'+u.pathname);if(!f.startsWith(path.resolve(root,'web')+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend,client}=await import('/js/core/backend.js'),{openClubPublicProfile}=await import('/js/modules/club-profile.js');
  const profile={club_id:'selected',slug:'selected',nombre_publico:'Club seleccionado QA',editable:true,visible:false,disciplinas:[],pais:'España'};
  state.session={id:'qa-owner',scope:'kombax',rol:'kombax'};
  window.log=[];window.allowed=true;
  backend.globalReadRpc=async(name,args)=>{window.log.push({name,args});if(name==='app_perfil_club_publico_v132')return [profile];if(name==='app_puede_gestionar_perfil_club_v035')return window.allowed;return [];};
  backend.globalWriteRpc=async(name,args)=>{window.log.push({name,args});Object.assign(profile,args.p_payload);return {ok:true,operation:args.p_operation,request_id:args.p_request_id,data:profile};};
  backend.upload=async(bucket,path)=>{window.log.push({bucket,path});};
  backend.publicUrl=(bucket,path)=>'https://example.invalid/storage/v1/object/public/'+bucket+'/'+path;
  window.openClubPublicProfile=openClubPublicProfile;
  await openClubPublicProfile('selected');
 });
 await page.locator('#club-public-edit').click();await page.locator('#f-descripcion').fill('Presentación QA nueva');assert.equal(await page.locator('#f-visible').isChecked(),false);
 await page.locator('#f-portada').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbuQAAAABJRU5ErkJggg==','base64')});
 await page.locator('#modal-submit').click();
 await page.waitForFunction(()=>window.log.some(x=>x.name==='app_mutate_v160'),null,{timeout:10000});
 const calls=await page.evaluate(()=>window.log);const mutation=calls.find(x=>x.name==='app_mutate_v160');assert.equal(mutation.args.p_payload.club_id,'selected');assert.equal(mutation.args.p_payload.visible,false);assert.equal(mutation.args.p_payload.descripcion,'Presentación QA nueva');assert.ok(calls.some(x=>x.bucket==='club-public-media'&&x.path.startsWith('selected/public-club-cover/')));
 await page.waitForSelector('#club-public-edit',{timeout:10000});await page.evaluate(async()=>{window.allowed=false;await window.openClubPublicProfile('selected')});assert.equal(await page.locator('#modal-layer #club-public-edit').count(),0);
 await page.evaluate(async()=>{
  const {repos}=await import('/js/core/repositories.js'),{closeModal}=await import('/js/ui/components.js'),{editManagedIdentity}=await import('/js/modules/gateway.js');
  closeModal();
  repos.kombaxProfiles.mine=async()=>[{id:'mediaQA',tipo:'media',nombre_publico:'Media QA',verificacion_estado:'verificado',descripcion:'old'}];
  repos.kombaxProfiles.saveVerifiedMediaEditorial=async(id,p)=>{window.log.push({id,p,editorial:true});return {id};};
  await editManagedIdentity('mediaQA');
 });
 assert.equal(await page.locator('#f-nombre_publico').count(),0);
 assert.equal(await page.locator('#f-categoria').count(),0);
 await page.locator('#f-descripcion').fill('Editorial QA');
 await page.locator('#modal-submit').click();
 await page.waitForFunction(()=>window.log.some(x=>x.editorial));
 const editorial=await page.evaluate(()=>window.log.find(x=>x.editorial));
 assert.equal(editorial.id,'mediaQA');assert.equal(editorial.p.descripcion,'Editorial QA');assert.equal(editorial.p.nombre_publico,undefined);
 assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,'club exacto, global, portada, visibilidad conservada, editor denegado sin permiso');
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
