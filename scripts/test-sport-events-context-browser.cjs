const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const puppeteer=require(process.env.KOMBAX_PUPPETEER_PATH||'puppeteer-core');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view"></main></body></html>');}const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.statusCode=404;return res.end();}if(f.endsWith('.js'))res.setHeader('content-type','text/javascript');if(f.endsWith('.css'))res.setHeader('content-type','text/css');fs.createReadStream(f).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await puppeteer.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [390,540,768,1280]){
 const page=await browser.newPage();await page.setViewport({width,height:1170});await page.setRequestInterception(true);page.on('request',r=>new URL(r.url()).hostname==='127.0.0.1'?r.continue():r.abort());await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{openSportId}=await import('/js/ui/sport-id.js'),{setLocale}=await import('/js/i18n/index.js');setLocale('es');
  const profile={id:'00000000-0000-4000-8000-000000000003',tipo:'competidor',estado:'activo',verificacion_estado:'verificado',nombre_publico:'Competidor QA'};
  state.session={id:'qa',nombre:'Cuenta QA',scope:'kombax',rol:'kombax'};repos.kombaxProfiles.mine=async()=>[profile];repos.kombaxMemberships.active=async()=>[];
  backend.globalReadRpc=async()=>({id:'00000000-0000-4000-8000-000000000001',token:'00000000-0000-4000-8000-000000000002',profile_id:null,name:'Titular antiguo',role:'member',tier:'sport',requested_tier:'sport',state:'active',discipline:'Dato previo',club:'Club anterior',federation:'Federación anterior',share_name:true,show_badge:false,expires_at:'2099-01-01'});
  await openSportId({profileId:profile.id});
 });
 assert.equal(await page.$eval('.kx-sid-holder h2',e=>e.textContent),'Competidor QA');
 assert.equal(await page.$eval('[name=discipline]',e=>e.value),'');assert.equal(await page.$eval('[name=share_name]',e=>e.checked),false);
 assert.equal(await page.$eval('[data-kx-sid-print]',e=>e.disabled),true);
 await page.select('[name=profile]','');
 assert.equal(await page.$eval('[name=discipline]',e=>e.value),'Dato previo');
 await page.select('[name=profile]','00000000-0000-4000-8000-000000000003');
 assert.equal(await page.$eval('[name=discipline]',e=>e.value),'');await page.click('#modal-close');
 await page.evaluate(async()=>{const {repos}=await import('/js/core/repositories.js'),{openSportId}=await import('/js/ui/sport-id.js');repos.kombaxMemberships.active=async()=>[{modo:'alumno'}];await openSportId({studentContext:true});});
 assert.equal(await page.$eval('[name=profile]',e=>e.value),'');assert.equal(await page.$eval('[name=profile]',e=>e.disabled),true);assert.equal(await page.$eval('[name=role]',e=>e.value),'athlete');await page.click('#modal-close');
 await page.evaluate(async()=>{const {backend}=await import('/js/core/backend.js'),{openSportDetail}=await import('/js/modules/sport-directory.js');backend.globalReadRpc=async n=>n==='kx_sport_card_extensions_r280'?{id:'00000000-0000-4000-8000-000000000004',name:'Ficha QA',licenses:[],history:[]}:null;await openSportDetail('00000000-0000-4000-8000-000000000004');});
 assert.equal(await page.$eval('.kx-card-digital-access a',e=>e.href),'https://kombax.es/?sport_id=00000000-0000-4000-8000-000000000004#discover');
 assert.match(await page.$eval('.kx-card-digital-access',e=>e.textContent),/No acredita Sport ID físico/);
 await page.evaluate(async()=>{const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{renderMyEventsCenter}=await import('/js/modules/kombax-events.js');state.session={id:'qa',club_id:'club',rol:'direccion',scope:'club'};let rows=[{id:'draft',nombre:'Borrador QA',estado:'borrador',lifecycle_action:'retire'},{id:'pub',nombre:'Evento QA',estado:'publicado',lifecycle_action:'cancel'}];repos.kombaxEvents.myManagedEventsLifecycle=async()=>rows;repos.kombaxEvents.lifecycle=async(id)=>{if(id==='pub')throw Error('EVENT_PENDING_PAYMENT');rows=rows.filter(r=>r.id!==id);return {ok:true};};await renderMyEventsCenter();});
 await page.click('[data-kx-event-lifecycle="pub"]');await page.type('textarea[name=reason]','Motivo QA');await page.click('#modal-submit');await page.waitForFunction(()=>!document.querySelector('#modal-error').hidden);assert.match(await page.$eval('#modal-error',e=>e.textContent),/pagos en proceso/i);await page.click('#modal-close');await page.click('[data-kx-event-lifecycle="draft"]');await page.click('#modal-submit');await page.waitForFunction(()=>!document.querySelector('[data-kx-event-lifecycle="draft"]'));assert.equal(await page.$$eval('[data-kx-event-lifecycle]',els=>els.length),1);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));console.log('PASS',width,'identity isolation; actionable cancellation failure; draft removal');await page.close();
 }
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
