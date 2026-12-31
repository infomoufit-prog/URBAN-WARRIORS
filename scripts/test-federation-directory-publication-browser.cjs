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
  const {state}=await import('/js/core/state.js'),{backend,client}=await import('/js/core/backend.js'),{openSportsOrganizationDrafts}=await import('/js/modules/sport-card-organizations.js'),{openFederationDirectoryPublication,openFederationDirectoryGrants}=await import('/js/modules/federation-directory-publication.js'),{closeModal}=await import('/js/ui/components.js');
  const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'), fed=id(1),actor=id(2),competitor=id(3),holder=id(4),lic=id(5),grant=id(6),slug='kx-'+'a'.repeat(32);
  const capabilities=window.UW_CONFIG.release.backendCapabilities;capabilities.federationDirectoryDelegation20234=true;capabilities.federationDirectoryDelegationWithdrawals20234=true;
  const setActor=a=>{state.session={id:a,scope:'kombax',rol:'kombax'};client.session={user:{id:a},access_token:'fixture-token-'+a};};
  setActor(actor);client.fresh=async()=>client.session;const writes=[],reads=[];let active=false,published=false,revoked=false,rev=1;
  backend.globalReadRpc=async(n,a)=>{reads.push(n);switch(n){
   case 'kx_sport_card_roster_r287':return [{id:competitor,display_name:'DEMO atleta',can_propose:true}];
   case 'kx_federation_directory_roster_v1':return [{competitor_id:competitor,licence_id:lic,display_name:'DEMO atleta',discipline:'Boxeo',valid_until:'2027-12-01'}];
   case 'kx_federation_directory_status_v1':return {eligible:true,active,published,id:active?grant:null,revision:active?rev:null,name:'DEMO atleta',discipline:'Boxeo',level:'professional',reason:active?'ready':revoked?'holder_review_required':'document_required'};
   case 'kx_federation_directory_mine_v1':return [{id:grant,active,revoked,published,federation_name:'DEMO federación',valid_until:'2027-12-01'}];
   default:throw Error(n);
  }};
  backend.publicRpc=async(n,a)=>published&&!revoked&&n==='kx_directory_profile_v2'&&a.p_slug===slug?{slug,public_name:'DEMO atleta',issuer:'DEMO federación',representation_source:'federation_confirmed',training_country:null,training_region:null,public_club:null,google_indexable:false,matching_available:false,full_card:{disciplines:['Boxeo'],age:null,fights:null,wins:null,losses:null,draws:null,history:null,history_visible:false,licenses:[]}}:null;
  const native=window.fetch;window.fetch=async(url,options)=>{if(!String(url).includes('/rest/v1/rpc/kx_federation_directory_'))return native(url,options);
   const name=String(url).split('/').at(-1),a=JSON.parse(options.body),token=state.session.id;
   if(options.headers.Authorization!=='Bearer fixture-token-'+token||options.cache!=='no-store')throw Error('wrong token');writes.push({name,a,token});
   let out;
   if(name==='kx_federation_directory_attest_v1'){if(token!==actor||a.p_fed!==fed||a.p_competitor!==competitor||a.p_license!==lic||a.p_confirm!==true||a.p_version!=='federation-directory-document-v1')throw Error('attest');active=true;out=grant;}
   if(name==='kx_federation_directory_publish_v1'){if(token!==actor||a.p_grant!==grant||a.p_revision!==rev||a.p_weight!==70)throw Error('publish');published=true;rev++;out={published:true,slug,id:id(7)};}
   if(name==='kx_federation_directory_revoke_v1'){if(token!==holder||a.p_grant!==grant)throw Error('revoke');active=false;revoked=true;out=true;}
   return new Response(JSON.stringify(out),{status:200});
  };
  window.qa={writes,reads,async manager(){closeModal();setActor(actor);await openFederationDirectoryPublication(fed);},async holder(){closeModal();setActor(holder);capabilities.federationDirectoryDelegation20234=false;await openFederationDirectoryGrants();}};
  await openSportsOrganizationDrafts(fed,'federacion');
 });
 await page.locator('[data-fed-directory-open]').click();const action=page.locator('[data-fed-directory-publish]');await action.waitFor();assert.equal(await action.count(),1);
 await action.click();const modal=page.locator('#modal-form');await modal.waitFor();assert.equal(await modal.locator('[name=confirm]').isChecked(),false);assert.match(await modal.locator('[name=reference]').inputValue(),/^[0-9a-f-]{36}$/);assert.equal(await modal.locator('[name=signed]').inputValue(),'');
 await modal.getByRole('button',{name:'Generar referencia'}).click();await modal.locator('[name=signed]').fill('2026-12-28');await modal.locator('#modal-submit').click();assert.equal((await page.evaluate(()=>window.qa.writes)).length,0);
 await modal.locator('[name=confirm]').check();await modal.locator('#modal-submit').click();await modal.waitFor({state:'detached'});assert.equal((await page.evaluate(()=>window.qa.writes)).length,1);
 await page.evaluate(()=>window.qa.manager());await action.click();await modal.waitFor();assert.equal(await modal.locator('[name=confirm]').count(),0,'no repeat permission on a valid grant');assert.equal(await modal.locator('[data-fed-directory-preview]').count(),1);assert.match(await modal.locator('[data-fed-directory-preview]').textContent(),/no incluye retrato ni historial/);assert.equal(await modal.locator('input[type=file]').count(),0);
 await modal.locator('[name=weight]').fill('70');await modal.locator('#modal-submit').click();await modal.waitFor({state:'detached'});assert.equal((await page.evaluate(()=>window.qa.writes)).length,2);
 await page.evaluate(()=>window.qa.holder());await page.locator('[data-fed-grants-revoke]').click();await modal.locator('#modal-submit').click();await modal.waitFor({state:'detached'});assert.equal((await page.evaluate(()=>window.qa.writes)).length,3);assert.equal(external,0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await page.close();console.log('PASS',width,'federation document once, exact licensed publication, actor-bound revoke when write disabled');
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
