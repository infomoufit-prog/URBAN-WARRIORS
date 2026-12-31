const uxDemo=process.env.KX_PERSONAL_UX_CAPTURES;
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{for(const width of [360,390,430,768,844,1280]){
 const page=await browser.newPage({viewport:{width,height:width===844?390:width===360?800:width===390?844:900},locale:'es-ES',serviceWorkers:'block'});let external=0,errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view" class="main-view"></main></div></body></html>'});
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async(extraTest)=>{
 const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend,client}=await import('/js/core/backend.js'),{closeModal}=await import('/js/ui/components.js'),portal=await import('/js/modules/portal.js'),fed=await import('/js/modules/federation-licenses.js');
 const id=n=>'83000000-0000-4000-8000-'+String(n).padStart(12,'0'),C=id(1),A=id(2),G=id(3),M=id(4),N=id(5),OTHER=id(6);let mode='adult',allowed=true,publicLive=true;const calls=[];
 const member={id:M,club_id:C,nombre:'DEMO Alumno',apellidos:'Cuenta',perfil_id:A,estado:'activo',kombax_acceso_estado:'activo'},child={id:N,club_id:C,nombre:'DEMO Menor',apellidos:'Tutor',perfil_id:null,estado:'activo',kombax_acceso_estado:'activo'},other={id:OTHER,club_id:C,nombre:'DEMO Sin ficha',apellidos:'Tutor',perfil_id:null,estado:'activo',kombax_acceso_estado:'activo'};
 repos.portal.visibleMembers=async()=>mode==='adult'?[member]:[child,other];
 for(const key of ['tracking','documents','graduations'])repos.portal[key]=async()=>[];repos.progress.list=async()=>[];repos.catalog.grades=async()=>[];repos.socialGeneral.status=async()=>null;repos.socialGeneral.rules=async()=>null;repos.federationLicenses.self=async()=>({licenses:[]});
 const caps=window.UW_CONFIG.release.backendCapabilities;caps.memberSportRecordHolder20238=true;caps.privateClubCards=true;caps.memberSportPortraitWithdrawals20241=extraTest;let stored=true,extras=true,nativeRecord=true,nativeBasic=false,nativePrivate=true;caps.nativeSportEnrollment20247=extraTest;
 backend.globalReadRpc=async(n,a)=>{calls.push({n,a});if(n==='kx_sport_id_eligibility_v1')return {can_request:mode!=='spectator'};
 if(n==='kx_member_sport_enrollment_holder_status_20247')return mode==='adult'&&nativeRecord?{record:id(98),can_sign:true,basic_public:nativeBasic,private_portrait:nativePrivate,public_portrait:false}:null;
 if(n==='kx_member_sport_portrait_holder_status_20241')return {stored:mode==='adult'&&stored,public_extras:mode==='adult'&&extras};
 if(n==='kx_member_sport_record_holder_20238'){
  if(!allowed)return null;const p=a.p_club,s=a.p_socio;
  if(mode==='direct'&&p===null&&s===null)return {club_id:null,member_id:null,source:'canonical',record:{sporting_name:'DEMO Federal',discipline:'Judo',fights:2},slug:null};
  if(mode==='adult'&&p===C&&s===M)return {club_id:C,member_id:M,source:'member',record:{sporting_name:'DEMO Deportista',discipline:'Boxeo',fights:4,wins:2},slug:publicLive?'km-0123456789abcdef0123456789abcdef':null};
  if(mode==='guardian'&&p===C&&s===N)return {club_id:C,member_id:N,source:'member',record:{sporting_name:'DEMO Menor privado',discipline:'Judo',fights:1},slug:null};
  return null;
 }return null;};
 backend.globalWriteRpc=async(n,a)=>{if(extraTest&&mode==='adult'&&n==='kx_member_sport_enrollment_withdraw_20247'&&a.p_record===id(98)&&a.p_scope==='private_portrait'){nativePrivate=false;calls.push({n,a});return true;}if(extraTest&&mode==='adult'&&a.p_club===C&&a.p_socio===M){if(n==='kx_member_sport_public_extras_revoke_20241'){extras=false;return true;}if(n==='kx_member_sport_portrait_remove_20241'){stored=false;extras=false;return true;}}throw Error('READ ONLY');};
 let issued=false,cardRequests=[];const normalFetch=window.fetch;client.fresh=async()=>client.session;
 window.fetch=async(url,options)=>{const u=String(url);if(!u.includes('/rest/v1/rpc/kx_club_card_'))return normalFetch(url,options);const n=u.split('/').pop(),a=JSON.parse(options.body);cardRequests.push({n,a});if(a.p_club!==C||a.p_socio!==M||mode!=='adult')throw Error('wrong account scope');let answer;
 if(n==='kx_club_card_consent_v1')answer={club_id:C,socio_id:M,state:'approved',version:1,can_consent:true,can_manage:false,print_copy:false,portrait_persistent:false,policy_version:'fixture-v1',policy_text:'Private and revocable.',enrollments:[]};
 else if(n==='kx_club_card_mine_v1')answer={club_id:C,socio_id:M,state:issued?'active':'missing',revision:issued?1:0,card:issued?{card_id:id(87),revision:1,state:'active',name:'DEMO Titular',club_name:'DEMO Club',expires_on:'2099-12-31',print_copy:false,portrait_persistent:false,branding_version:0,logo_url:'/assets/urban-warriors-logo.png',template:{club_id:C,revision:0,style:'diagonal',primary_color:'#e92d4e',secondary_color:'#d9af66',rules:''}}:null};
 else if(n==='kx_club_card_portrait_permission_status_v2'||n==='kx_club_card_portrait_availability_v2'||n==='kx_club_card_federation_seal_status_20238')answer=null;
 else throw Error('unexpected RPC '+n);
 return new Response(JSON.stringify(answer),{status:200,headers:{'Content-Type':'application/json'}});
 };

 const set=async(m)=>{closeModal();closeModal();mode=m;allowed=true;state.session=m==='direct'||m==='spectator'?{id:A,scope:'kombax',rol:'kombax',nombre:'Cuenta DEMO'}:{id:m==='adult'?A:G,scope:'club',club_id:C,active_club_role:m==='adult'?'alumno':'familia',rol:m==='adult'?'alumno':'familia',nombre:'Cuenta DEMO'};client.session={user:{id:state.session.id},access_token:'DEMO-only'};state.selectSocio(m==='adult'?M:N);return m==='direct'||m==='spectator'?fed.renderSelfLicenses(null,{embedded:true}):portal.renderPortalProfile();};
 window.qa={set,calls,cardRequests,issue:()=>issued=true,gate:x=>caps.memberSportRecordHolder20238=x,allow:x=>allowed=x,publication:x=>publicLive=x,close:closeModal,OTHER,N};await set('adult');
 },process.env.KX_MEMBER_PORTRAIT_WITHDRAWAL_TEST==='1');
 const open=page.locator('[data-holder-sport-open]');await open.waitFor();
 assert.equal(await page.locator('.kx-portal-social-note').count(),1);
 assert.match(await page.locator('.kx-portal-social-note').innerText(),/independiente/);
 const geometry=await page.locator('#portal-private-club-card').evaluate(e=>({top:e.getBoundingClientRect().top,height:innerHeight}));assert.ok(geometry.top<geometry.height,'frequent primary card visible initially '+JSON.stringify(geometry));
 assert.ok(await page.locator('#portal-club-card-privacy').evaluate(e=>!!(document.querySelector('.kx-portal-social-note').compareDocumentPosition(e)&Node.DOCUMENT_POSITION_PRECEDING)));
 if(process.env.KX_MEMBER_PORTRAIT_WITHDRAWAL_TEST==='1'){await page.locator('#portal-sport-enrollment .es-panel').waitFor();assert.match(await page.locator('#portal-sport-enrollment').innerText(),/No autorizado o retirado/);assert.equal(await page.locator('#portal-sport-enrollment button').count(),2);}
 if(uxDemo){await page.screenshot({path:path.join(uxDemo,'after-member-'+width+'.png'),fullPage:true});console.log('UX',width,geometry);}
 if(process.env.KX_MEMBER_PORTRAIT_WITHDRAWAL_TEST==='1'){
   await page.evaluate(()=>window.confirm=()=>true);await page.locator('#portal-sport-enrollment').getByRole('button',{name:'Retirar foto deportiva privada',exact:true}).click();
   await page.locator('#portal-sport-enrollment').getByRole('button',{name:'Retirar foto deportiva privada',exact:true}).waitFor({state:'detached'});
   assert.match(await page.locator('#portal-sport-enrollment').innerText(),/Foto deportiva privada · No autorizado o retirado/);
   assert.equal((await page.evaluate(()=>window.qa.calls)).filter(x=>x.n==='kx_member_sport_enrollment_withdraw_20247').length,1);
 }


 const group=page.locator('.card').filter({has:page.getByRole('heading',{name:'Mis carnets y acreditaciones',exact:true})});assert.equal(await group.count(),1);
 for(const selector of ['#portal-private-club-card','#portal-federation-card','#portal-sport-id','[data-holder-sport-open]'])assert.equal(await group.locator(selector).count(),1);
 assert.equal(await group.locator('#portal-club-card-privacy').count(),0);assert.equal(await page.locator('#portal-club-card-privacy').count(),1);
 await page.locator('#portal-private-club-card').click();await page.locator('[data-cc-student-card]').waitFor();assert.match(await page.locator('[data-cc-student-card]').innerText(),/Pendiente de emisión por tu club/);assert.equal(await page.locator('[data-cc-view] input,[data-cc-view] form,.kxcc-face').count(),0);
 await page.evaluate(()=>{window.qa.close();window.qa.issue();});await page.locator('#portal-private-club-card').click();await page.locator('.kxcc-face').first().waitFor();assert.match(await page.locator('[data-cc-student-card]').innerText(),/DEMO Titular/);assert.equal(await page.locator('[data-cc-action="print"],[data-cc-view] input,[data-cc-view] form').count(),0);await page.evaluate(()=>window.qa.close());
 await page.locator('#portal-club-card-privacy').click();await page.locator('[data-cc-consent-panel]').waitFor();assert.equal(await page.locator('.kxcc-face,[data-cc-student-card]').count(),0);assert.equal(await page.locator('[data-cc-action="withdraw"]').count(),1);await page.evaluate(()=>window.qa.close());
 assert.ok((await page.evaluate(()=>window.qa.cardRequests)).every(x=>['kx_club_card_consent_v1','kx_club_card_mine_v1','kx_club_card_portrait_permission_status_v2','kx_club_card_portrait_availability_v2','kx_club_card_federation_seal_status_20238'].includes(x.n)));
 await open.click();await page.locator('[data-holder-sport-view]').waitFor();assert.match(await page.locator('[data-holder-sport-view]').innerText(),/DEMO Deportista/);assert.equal(await page.locator('[data-holder-sport-public]').count(),1);
 if(process.env.KX_MEMBER_PORTRAIT_WITHDRAWAL_TEST==='1'){const removeExtras=page.getByRole('button',{name:'Retirar foto y totales públicos',exact:true});await removeExtras.waitFor();await removeExtras.click();await page.locator('[data-inline-confirm-submit]').click();await removeExtras.waitFor({state:'detached'});const removePhoto=page.getByRole('button',{name:'Retirar foto privada y datos públicos ampliados',exact:true});await removePhoto.click();await page.locator('[data-inline-confirm-submit]').click();await removePhoto.waitFor({state:'detached'});}
 await page.evaluate(()=>window.qa.publication(false));await page.locator('[data-holder-sport-public]').click();await page.locator('[data-holder-sport-public]').waitFor({state:'detached'});
 assert.equal(await page.locator('[data-holder-sport-view] input').count(),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 if(process.env.KX_MEMBER_PORTRAIT_WITHDRAWAL_TEST==='1')await page.evaluate(()=>{window.qa.staleSign=document.querySelector('#portal-sport-enrollment button');});
 await page.evaluate(()=>window.qa.set('guardian'));await open.waitFor();if(process.env.KX_MEMBER_PORTRAIT_WITHDRAWAL_TEST==='1'){await page.evaluate(()=>window.qa.staleSign?.click());assert.equal(await page.locator('[data-sport-enrollment-sign]').count(),0);}assert.equal(await page.locator('#portal-sport-enrollment').count(),0);assert.match(await page.locator('.kx-portal-family-picker').innerText(),/Familiar seleccionado/);assert.match(await page.locator('.kx-portal-credential-section').first().innerText(),/Carnets y ficha de DEMO Menor/);assert.equal(await page.locator('[data-portal-club-card]').count(),1);assert.match(await page.locator('.kx-portal-credential-section').last().innerText(),/titular de la cuenta/);if(uxDemo)await page.screenshot({path:path.join(uxDemo,'after-family-'+width+'.png'),fullPage:true});await open.click();await page.locator('[data-holder-sport-view]').waitFor();assert.match(await page.locator('[data-holder-sport-view]').innerText(),/DEMO Menor privado/);assert.equal(await page.locator('[data-holder-sport-public]').count(),0);
 await page.evaluate(()=>window.qa.close());const other=await page.evaluate(()=>window.qa.OTHER);await page.locator('[data-profile-id="'+other+'"]').click();await page.waitForFunction(()=>document.querySelector('.kx-private-club-context')?.textContent.includes('DEMO Sin ficha'));assert.equal(await open.count(),0);
 await page.evaluate(()=>window.qa.set('adult'));await open.waitFor();await page.evaluate(()=>window.qa.allow(false));await open.click();await open.waitFor({state:'detached'});assert.equal(await page.locator('[data-holder-sport-view]').count(),0);
 await page.evaluate(()=>window.qa.set('direct'));await open.waitFor();assert.equal(await page.locator('#kx-holder-fed-cards').count(),1);assert.equal(await page.locator('#kx-holder-sport-id').count(),1);await open.click();await page.locator('[data-holder-sport-view]').waitFor();assert.match(await page.locator('[data-holder-sport-view]').innerText(),/DEMO Federal/);assert.equal(await page.locator('[data-holder-sport-public]').count(),0);
 await page.evaluate(()=>window.qa.set('spectator'));assert.equal(await page.locator('#kx-holder-sport-id').count(),0);assert.equal(await open.count(),0);
 await page.evaluate(async()=>{window.qa.gate(false);await window.qa.set('adult');});assert.equal(await page.getByRole('heading',{name:'Mis carnets y acreditaciones',exact:true}).count(),0);assert.equal(await page.locator('#portal-private-club-card').count(),1);assert.equal(await open.count(),0);assert.equal(external,0);assert.deepEqual(errors,[]);
 await page.close();console.log('PASS grouped personal credentials '+width+'px adult, guardian, absent, revoked, federation direct, spectator and OFF');
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
