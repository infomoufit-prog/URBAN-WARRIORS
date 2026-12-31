const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join(''),base='http://127.0.0.1:4189';
const owner='10000000-0000-4000-8000-000000000001',admin='10000000-0000-4000-8000-000000000002',sid='10000000-0000-4000-8000-000000000003',club='10000000-0000-4000-8000-000000000004',other='10000000-0000-4000-8000-000000000005',factor='10000000-0000-4000-8000-000000000006',challenge='10000000-0000-4000-8000-000000000007';
const key='AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',correct='123456',incorrect='654321',refreshSecret='synthetic_refresh_for_test_only',jwt=(id,aal)=>['eyJhbGciOiJub25lIn0',Buffer.from(JSON.stringify({sub:id,session_id:sid,aal,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'synthetic'].join('.');
const session=(id,aal)=>({user:{id},access_token:jwt(id,aal),refresh_token:refreshSecret,expires_at:Math.floor(Date.now()/1000)+3600});
const decode=t=>{try{return JSON.parse(Buffer.from(t?.split(' ')[1]?.split('.')[1]||'','base64url'));}catch{return {};}};
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [360,390,768,1280]){
 let factors=[],plan='premium',enrolls=0,deletes=0,verifies=0,grants=0,policyCalls=0,delay=false,badSession=false;const page=await browser.newPage({viewport:{width,height:900},locale:'es-ES',serviceWorkers:'block'}),external=[],errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),p=u.pathname,m=r.request().method(),token=decode(r.request().headers().authorization);
  const json=(body,status=200)=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  if(u.origin!==base){external.push(u.origin);return r.fulfill({status:403,body:''});}
  if(p==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><nav class="kx-admin-console-nav"><button data-admin-console="platform">Plataforma</button></nav><main id="main-view"></main></body></html>'});
  if(p==='/config.js')return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'config.js'),'utf8')+";window.UW_CONFIG.supabase.url='"+base+"';window.UW_CONFIG.supabase.enabled=true;"});
  if(p.startsWith('/rest/v1/rpc/')||p.startsWith('/auth/v1/')){
   const body=r.request().postDataJSON()||{};
   if(p.endsWith('owner_mfa_enforce_v149')){policyCalls++;return json({message:'unexpected'},403);}
   if(p==='/auth/v1/token'&&u.searchParams.get('grant_type')==='refresh_token')return json(session(owner,'aal2'));
   if(token.sub!==owner||token.session_id!==sid)return json({message:'denied'},403);
   if(p.endsWith('platform_context_v055'))return json({authorized:true,nivel:'owner',expires_at:new Date(Date.now()+3600000).toISOString()});
   if(p.endsWith('qa_enterprise_status_20248')){
    if(body.p_club!==club)return json({eligible:false});
    if(token.aal==='aal1')return json({eligible:false,needs_owner_mfa:true,club_id:club});
    if(token.aal==='aal2')return json({eligible:true,club_id:club,plan_code:plan,sandbox_only:true,billing_activation_performed:false,ends_at:new Date(Date.now()+86400000).toISOString()});
   }
   if(p.endsWith('qa_enterprise_20248')){if(token.aal!=='aal2'||body.p_club!==club||body.p_confirm!==true)return json({message:'denied'},403);grants++;plan=body.p_enable?'enterprise':'premium';return json({ok:true,club_id:club,plan_code:plan,billing_activation_performed:false,sandbox_only:true});}
   if(p==='/auth/v1/user')return json({id:owner,factors});
   if(p==='/auth/v1/factors'&&m==='POST'){
    assert.equal(body.factor_type,'totp');assert.equal(body.friendly_name,'KOMBAX Owner personal');
    enrolls++;factors=[{id:factor,factor_type:'totp',status:'unverified',friendly_name:body.friendly_name}];return json({id:factor,totp:{secret:key,qr_code:'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"></svg>'}});
   }
   if(p==='/auth/v1/factors/'+factor&&m==='DELETE'){assert.equal(factors[0].status,'unverified');deletes++;factors=[];return json({id:factor});}
   if(p==='/auth/v1/factors/'+factor+'/challenge')return json({id:challenge});
   if(p==='/auth/v1/factors/'+factor+'/verify'){
    assert.equal(body.challenge_id,challenge);verifies++;if(body.code!==correct)return json({message:'wrong code'},400);
    if(delay)await new Promise(r=>setTimeout(r,500));
    factors[0].status='verified';if(badSession){const wrong=session(owner,'aal2'),parts=wrong.access_token.split('.'),decoded=JSON.parse(Buffer.from(parts[1],'base64url'));decoded.session_id=other;parts[1]=Buffer.from(JSON.stringify(decoded)).toString('base64url');wrong.access_token=parts.join('.');return json(wrong);}return json(session(owner,'aal2'));
   }
   return json({message:'unexpected'},404);
  }
  const f=path.resolve(root,'.'+p);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});const ext=path.extname(f);return r.fulfill({path:f,contentType:['.js','.mjs'].includes(ext)?'text/javascript':ext==='.css'?'text/css':undefined});
 });
 await page.goto(base+'/');
 await page.evaluate(async({owner,admin,club,other,ownerLogin,adminLogin})=>{
  const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend,client}=await import('/js/core/backend.js'),{renderPlatformAdmin}=await import('/js/modules/platform-admin.js'),{setLocale}=await import('/js/i18n/index.js');await setLocale?.('es');
  const clubs=[{id:club,nombre:'Club QA sintético',activo:true},{id:other,nombre:'Otro club',activo:true}];const read=backend.globalReadRpc.bind(backend),write=backend.globalWriteRpc.bind(backend);
  backend.globalReadRpc=async(n,a)=>{if(n.includes('qa_enterprise_status'))return read(n,a);if(n.endsWith('security_status_v149'))return {owner_mfa_required:false,current_aal:'aal1',controls:[]};return [];};
  backend.globalWriteRpc=async(n,a,g)=>write(n,a,g);
  for(const n of Object.keys(repos.platformAdmin))if(typeof repos.platformAdmin[n]==='function')repos.platformAdmin[n]=async()=>null;
  repos.platformAdmin.dashboard=async()=>({counts:{clubs:2},clubs,recent_audit:[],pending_verifications:[],open_reports:[]});
  repos.platformAdmin.club=async id=>({club:clubs.find(x=>x.id===id),team:[]});repos.platformAdmin.clientIncidents=async()=>[];repos.platformAdmin.profiles=async()=>[];repos.platformAdmin.deletionQueue=async()=>[];
  window.qa={state,client,renderPlatformAdmin,owner,ownerLogin};
  qa.openOwner=async()=>{client.session=ownerLogin;state.session={id:owner,scope:'platform-admin',rol:'platform-admin',platform_admin:true,platform_level:'owner'};localStorage.setItem('uw2_supabase_session',JSON.stringify(ownerLogin));await renderPlatformAdmin();};
  client.session=adminLogin;state.session={id:admin,scope:'platform-admin',rol:'platform-admin',platform_admin:true,platform_level:'admin'};await renderPlatformAdmin();
 },{owner,admin,club,other,ownerLogin:session(owner,'aal1'),adminLogin:session(admin,'aal1')});
 const open=async other=>{await page.locator('[data-owner-group="identities"]').click();await page.locator('[data-platform-club]').nth(other?1:0).click();await page.waitForSelector('.kx-platform-club-modal');};
 const close=()=>page.locator('#modal-close').click(),slot=page.locator('[data-qa-enterprise-owner]');
 await open(false);assert.equal(await slot.count(),0);await close();assert.equal(enrolls,0);
 await page.evaluate(()=>qa.openOwner());await open(true);await page.waitForTimeout(100);assert.equal(await slot.locator('section').count(),0);await close();
 await open(false);const start=slot.getByRole('button',{name:'Verificar mi cuenta'});
 await start.click();await slot.getByRole('button',{name:'Añadir mi autenticador'}).click();await slot.locator('input[autocomplete=one-time-code]').waitFor();assert.equal(enrolls,1);
 await slot.getByText('Mostrar clave manual').click();assert.equal(await slot.locator('code').innerText(),key);assert.equal(await slot.locator('img').count(),1);
 assert.equal(await page.locator('.kx-platform-club-modal').evaluate(n=>n.scrollWidth>n.clientWidth+2),false);
 await slot.getByRole('button',{name:'Cancelar'}).click();assert.equal(await slot.locator('code,img').count(),0);
 await start.click();await slot.getByRole('button',{name:'Continuar configuración pendiente'}).click();await slot.locator('input[type=checkbox]').check();await slot.getByRole('button',{name:'Descartar esta configuración pendiente'}).click();await slot.getByRole('button',{name:'Añadir mi autenticador'}).waitFor();assert.equal(deletes,1);
 await slot.getByRole('button',{name:'Añadir mi autenticador'}).click();await slot.locator('input[autocomplete=one-time-code]').fill(incorrect);await slot.getByRole('button',{name:'Confirmar mi autenticación'}).click();await slot.getByText('No se ha podido verificar.',{exact:false}).waitFor();assert.equal(grants,0);assert.equal(await slot.locator('input[autocomplete=one-time-code]').inputValue(),'');
 badSession=true;await slot.locator('input[autocomplete=one-time-code]').fill(correct);await slot.getByRole('button',{name:'Confirmar mi autenticación'}).click();await slot.getByText('No se ha podido verificar.',{exact:false}).waitFor();assert.equal(await page.evaluate(()=>qa.client.session.access_token===qa.ownerLogin.access_token),true);assert.equal(grants,0);badSession=false;
 await slot.locator('input[autocomplete=one-time-code]').fill(correct);await slot.getByRole('button',{name:'Confirmar mi autenticación'}).click();await slot.getByRole('button',{name:'Activar Enterprise de pruebas'}).waitFor();assert.equal(enrolls,2);assert.equal(await slot.locator('code,img,input[autocomplete=one-time-code]').count(),0);
 assert.equal(await page.evaluate(()=>localStorage.getItem('uw2_supabase_session')),null);
 await page.evaluate(()=>qa.client.refresh());assert.equal(await page.evaluate(()=>localStorage.getItem('uw2_supabase_session')),null);
 await slot.getByRole('button',{name:'Activar Enterprise de pruebas'}).click();await slot.locator('input[type=checkbox]').check();await slot.getByRole('button',{name:'Confirmar cambio'}).click();await slot.getByRole('button',{name:'Volver a Premium'}).waitFor();assert.equal(grants,1);
 assert.equal(await page.evaluate(k=>JSON.stringify({...localStorage,...sessionStorage}).includes(k),key),false);
 assert.equal(await page.evaluate(k=>JSON.stringify({...localStorage,...sessionStorage}).includes(k),refreshSecret),false);
 await close();await page.evaluate(()=>qa.openOwner());await open(false);
 await start.click();await slot.getByRole('button',{name:'Usar autenticador existente'}).click();assert.equal(await slot.locator('img,code').count(),0);await slot.locator('input[autocomplete=one-time-code]').fill(correct);
 delay=true;await slot.getByRole('button',{name:'Confirmar mi autenticación'}).click();await page.waitForTimeout(100);await page.evaluate(()=>window.dispatchEvent(new Event('hashchange')));await page.waitForTimeout(650);assert.equal(await slot.count(),0);assert.equal(await page.evaluate(()=>qa.client.session.access_token===qa.ownerLogin.access_token),true);
 delay=false;await page.evaluate(()=>qa.openOwner());await open(false);await start.click();await slot.getByRole('button',{name:'Usar autenticador existente'}).click();await slot.locator('input[autocomplete=one-time-code]').fill(correct);await slot.getByRole('button',{name:'Confirmar mi autenticación'}).click();await slot.getByRole('button',{name:'Volver a Premium'}).waitFor();assert.equal(enrolls,2);await close();
 // Personal security entry also present, and existing global enforcement action remains independent.
 await page.evaluate(async()=>{await qa.openOwner();await import('/js/core/security-go-live-20084.js');});await page.locator('[data-security-console="20084"]').waitFor();await page.locator('[data-security-console="20084"]').click();
 const own=page.locator('[data-owner-personal-mfa]');await own.getByRole('button',{name:'Verificar mi cuenta'}).click();await own.getByRole('button',{name:'Usar autenticador existente'}).click();await own.locator('input[autocomplete=one-time-code]').fill(correct);await own.getByRole('button',{name:'Confirmar mi autenticación'}).click();await own.getByText('Tu sesión personal está verificada.',{exact:false}).waitFor();
 assert.equal(await page.locator('#kx-owner-mfa-setup-20084').isVisible(),true);assert.equal(policyCalls,0);assert.equal(enrolls,2);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(width+' owner personal MFA enroll/resume/step-up/guard PASS');await page.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
