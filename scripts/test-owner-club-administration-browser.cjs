const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,430,768,1280]){
 const page=await browser.newPage({viewport:{width,height:950},locale:'es-ES',serviceWorkers:'block'}),errors=[],external=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push(u.origin);return r.fulfill({status:403,body:''});}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view"></main></body></html>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});const ext=path.extname(f);return r.fulfill({path:f,contentType:['.js','.mjs'].includes(ext)?'text/javascript':ext==='.css'?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{
  const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),{renderPlatformAdmin}=await import('/js/modules/platform-admin.js');
  const C='10000000-0000-0000-0000-000000000001',D='20000000-0000-0000-0000-000000000001',clubs=[{id:C,nombre:'DEMO · Club Horizonte',activo:true,miembros:27},{id:D,nombre:'DEMO · Club Atlas',activo:false,miembros:13}];
  window.qa={state,renderPlatformAdmin,C,D,writes:0,aal2:true};
  const data={ok:true,club_id:C,revision:'r1',effective_plan:'premium',verification:{status:'verified'},subscriptions:[{status:'activa',plan:'premium',provider:'manual',has_reference:false,starts_at:'2027-01-01',ends_at:'2028-01-01'}],benefits:[]};
  backend.globalReadRpc=async(n,a)=>{if(n==='app_kx_owner_club_admin_read_v1'){if(!qa.aal2)throw Error('denied');return {...data,club_id:a.p_club};}return [];};
  backend.globalWriteRpc=async(n,a,valid)=>{if(!qa.aal2||!valid()||a.p_club!==C||n!=='app_kx_owner_club_benefit_v1'||a.p_revision!==data.revision)throw Error('denied');qa.writes++;data.revision='r'+(qa.writes+1);data.effective_plan=a.p_action==='revoke'?'premium':a.p_plan;data.benefits=a.p_action==='revoke'?[]:[{id:'00000000-0000-0000-0000-000000000007',source:'owner_manual_founder',starts_at:new Date(Date.now()-1000).toISOString(),ends_at:a.p_end,plan_code:a.p_plan}];return {...data,billing_activation_performed:false};};
  for(const n of Object.keys(repos.platformAdmin))if(typeof repos.platformAdmin[n]==='function')repos.platformAdmin[n]=async()=>null;
  repos.platformAdmin.dashboard=async()=>({counts:{clubs:2,pending_verifications:1},clubs,recent_audit:[],pending_verifications:[{id:'fake',tipo:'club',estado:'submitted',nombre_publico:'DEMO · Club Boreal'}],open_reports:[]});
  repos.platformAdmin.club=async id=>({club:clubs.find(x=>x.id===id),team:[]});repos.platformAdmin.clientIncidents=async()=>[];repos.platformAdmin.profiles=async()=>[];repos.platformAdmin.deletionQueue=async()=>[];
  state.session={id:'qa-member',scope:'kombax',rol:'kombax',platform_admin:false};await renderPlatformAdmin();});
 assert.equal(await page.locator('#owner-clubs').count(),0);
 await page.evaluate(async()=>{qa.state.session={id:'qa-owner',scope:'platform-admin',rol:'platform-admin',platform_admin:true,platform_level:'owner'};await qa.renderPlatformAdmin();});
 await page.locator('[data-owner-group="identities"]').click();const list=page.locator('#owner-clubs');await list.locator('[data-owner-club-query]').fill('horizonte');assert.equal(await list.locator('[data-platform-club]:visible').count(),1);await list.locator('[data-owner-club-query]').fill('');
 if(process.env.KX_OWNER_EVIDENCE&&[390,1280].includes(width))await list.screenshot({path:process.env.KX_OWNER_EVIDENCE+'/owner-clubs-DEMO-'+width+'.png'});
 await list.locator('[data-platform-club]').first().click();const slot=page.locator('[data-owner-club-administration]');await slot.getByText('Ficha administrativa').waitFor();
 assert.match(await slot.innerText(),/No acreditados/);
 await slot.getByText('Asignar servicio de cortesía o fundador',{exact:true}).click();await slot.locator('[name=plan]').selectOption('enterprise');await slot.locator('[name=program]').selectOption('founder');await slot.locator('[name=reason]').fill('Concesión de prueba DEMO');
 assert.equal(await slot.locator('[data-benefit-form]').evaluate(el=>el.scrollWidth>el.clientWidth+2),false);if(process.env.KX_OWNER_EVIDENCE&&[390,1280].includes(width)){await slot.screenshot({path:process.env.KX_OWNER_EVIDENCE+'/owner-ficha-DEMO-'+width+'.png'});await slot.locator('form').screenshot({path:process.env.KX_OWNER_EVIDENCE+'/owner-form-DEMO-'+width+'.png'});}
 await slot.getByText('Preparar revisión').click();assert.equal(await page.evaluate(()=>qa.writes),0);
 await slot.getByText('Confirmar',{exact:true}).click();await slot.getByText('Beneficio registrado y verificado.').waitFor();assert.equal(await page.evaluate(()=>qa.writes),1);
 await slot.getByText('Revocar beneficio').click();await slot.locator('[data-revoke-reason]').fill('Revocación sintética DEMO');await slot.getByText('Confirmar',{exact:true}).click();await slot.getByText('Beneficio registrado y verificado.').waitFor();assert.equal(await page.evaluate(()=>qa.writes),2);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 await slot.getByText('Sport ID · niveles 2 y 3').click();assert.equal(await page.locator('#owner-sport-id').isVisible(),true);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS',width,'Owner exact entry, search, preview, grant/revoke readback, Sport ID, no network');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
