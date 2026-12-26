const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{for(const width of [360,390,430,768,1280]){
 const page=await browser.newPage({viewport:{width,height:1000},locale:'es-ES',serviceWorkers:'block'});let external=0;
 const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="mount"></main><p>DEMO · FIXTURE QA</p></body></html>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
 const {state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{openClubFighterDrafts,openClubFighterInbox,canPrepareClubFighter}=await import('/js/modules/sport-card-organizations.js');
 const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');state.session={id:id(4),scope:'club',rol:'direccion',club_id:id(1)};
 const base=[{id:id(2),display_name:'DEMO sin cuenta',eligibility:'link_required',status:'none',can_propose:true},{id:id(3),display_name:'DEMO pendiente',eligibility:'eligible',status:'requested',can_propose:false}];let pending=false,ready=false,writes=[];
 repos.kombaxProfiles.mine=async()=>[{id:id(70),estado:'activo',tipo:'competidor',nombre_publico:'DEMO nombre deportivo'}];
 backend.globalReadRpc=async n=>n==='kx_sport_mine_r280'?{athlete:{id:id(71),display_name:'DEMO nombre deportivo',visible:false,competition_level:'professional'}}:n==='kx_directory_self_status_v3'?{can_publish:true,published:false,full_card:false,notice_version:'directory-public-v3-20261226'}:n==='kx_club_fighter_mine_v1'?(pending?[{id:id(9),club_name:'DEMO club',proposed_name:'DEMO nombre deportivo',revision:3,ready,status:'requested'}]:[]):base.map((r,i)=>i===0&&pending?{...r,status:'requested',draft_id:id(9),can_propose:false}:r);
 backend.globalWriteRpc=async(n,a)=>{writes.push({n,a});if(n==='kx_club_fighter_prepare_v1'){pending=true;return id(9);}if(n==='kx_club_fighter_decide_v1'){pending=false;return true;}return false;};
 window.qa={id,writes,canPrepareClubFighter,async athlete(){state.session={id:id(7),scope:'kombax',rol:'kombax'};await openClubFighterInbox();},async enable(){ready=true;await openClubFighterInbox();}};await openClubFighterDrafts(id(1));
 });
 const first=page.locator('[data-fighter-roster] article').first();
 await first.getByText('DEMO sin cuenta').waitFor();
 assert.equal(await page.getByText('DEMO pendiente').count(),1);await first.locator('input').fill('DEMO nombre deportivo');await first.getByRole('button',{name:'Preparar propuesta privada'}).click();await first.getByRole('button',{name:'Retirar propuesta'}).waitFor();
 const vals=await page.evaluate(()=>window.qa.writes);assert.equal(vals.length,1);assert.equal(vals[0].a.p_name,'DEMO nombre deportivo');assert.equal(vals[0].a.p_club,'10000000-0000-4000-8000-000000000001');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.evaluate(()=>window.qa.athlete());await page.locator('[data-fighter-mine] article').waitFor();assert.equal(await page.getByText('Nombre deportivo (opcional): DEMO nombre deportivo').count(),1);assert.equal(await page.getByRole('button',{name:'Aceptar y preparar mi ficha'}).count(),0);
 await page.evaluate(()=>window.qa.enable());await page.getByRole('button',{name:'Aceptar y preparar mi ficha'}).click();await page.locator('#modal-submit').waitFor();assert.match(await page.locator('#modal-submit').textContent(),/Publicar ficha deportiva/);const accepted=await page.evaluate(()=>window.qa.writes);assert.equal(accepted.length,2,'no automatic publication');assert.equal(accepted.at(-1).a.p_revision,3);assert.equal(external,0);
 console.log('PASS',width,'club roster + stored pending visible + no-account proposal + exact club mutation + member inbox + required competitor + titular accepts and opens public editor without publishing');await page.close();
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
