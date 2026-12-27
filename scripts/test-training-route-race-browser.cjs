const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const {readFileSync,existsSync,statSync}=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const root=path.resolve('web'),styles=readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const [width,height] of [[360,800],[390,844],[430,900],[768,1024],[844,390],[1280,900]]){
 const page=await browser.newPage({viewport:{width,height}});let outside=0;const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outside++;return r.abort();}if(u.pathname==='/')return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<main id="app"><div id="main-view"></div></main>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!existsSync(f)||!statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({status:200,path:f});});
 await page.goto('http://127.0.0.1:4189/');
 await page.evaluate(async()=>{const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{renderSessions,renderTracking,renderProgress}=await import('/js/modules/training.js'),{setLocale}=await import('/js/i18n/index.js');setLocale('es',{persist:false});
 const actor='11111111-1111-4111-8111-111111111111',club='22222222-2222-4222-8222-222222222222';state.session={id:actor,club_id:club,scope:'club',rol:'direccion',active_club_role:'direccion',club:{nombre:'Demo QA'}};
 const group={id:'33333333-3333-4333-8333-333333333333',club_id:club,nombre:'Boxeo Demo',activo:true};
 const sessions=[];window.qa={state,renderSessions,renderTracking,renderProgress};repos.groups.list=async()=>[group];repos.sessions.reservations=async()=>[];repos.sessions.series=async()=>[];repos.members.list=async()=>[];repos.sessions.list=async()=>sessions;repos.tracking.list=async()=>[];repos.progress.list=async()=>[];
 qa.slowTracking=()=>{repos.tracking.list=()=>new Promise(r=>qa.resolveTracking=r);state.route='tracking';qa.tracking=renderTracking();state.route='sessions';return renderSessions();};
 qa.slowSessions=()=>{repos.sessions.list=()=>new Promise(r=>qa.resolveSessions=r);state.route='sessions';qa.sessions=renderSessions();state.route='tracking';repos.tracking.list=async()=>[];return renderTracking();};
 });
 await page.evaluate(()=>qa.slowTracking());
 await page.getByRole('heading',{name:'Clases',exact:true}).waitFor();A.equal(await page.locator('#new-class').count(),1);
 await page.evaluate(async()=>{qa.resolveTracking([]);await qa.tracking;});A.equal(await page.getByRole('heading',{name:'Clases',exact:true}).count(),1);A.equal(await page.getByRole('heading',{name:'Seguimiento',exact:true}).count(),0);
 await page.evaluate(()=>qa.slowSessions());await page.getByRole('heading',{name:'Seguimiento',exact:true}).waitFor();await page.evaluate(async()=>{qa.resolveSessions([]);await qa.sessions;});A.equal(await page.getByRole('heading',{name:'Seguimiento',exact:true}).count(),1);
 A.equal(await page.locator('#new-class').count(),0);
 await page.evaluate(async()=>{qa.state.route='sessions';const {repos}=await import('/js/core/repositories.js');repos.sessions.list=async()=>[];await qa.renderSessions();});
 await page.locator('#new-class').click();await page.waitForSelector('select[name="grupo_id"]');A.equal(await page.locator('select[name="grupo_id"] option').filter({hasText:'Boxeo Demo'}).count(),1);A.equal(await page.getByRole('heading',{name:'Seguimiento',exact:true}).count(),0);
 A.deepEqual(errors,[]);A.equal(outside,0);await page.close();console.log('PASS',width+'×'+height,'native Clases route, late Seguimiento and inverse race, Crear clase opens real group form; no network');
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1);});
