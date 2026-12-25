const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const fixture=`
const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{setAppHtml}=await import('/js/ui/components.js'),{setActiveIdentity,selectPersonalExploration}=await import('/js/core/identity-context.js'),{setPersonalWorkspaceNavigation,clearPersonalWorkspaceNavigation}=await import('/js/ui/personal-navigation.js'),{renderKombaxConversations}=await import('/js/modules/kombax-social.js');
const a={id:'a-social',perfil_directo_id:'a',sujeto_tipo:'perfil_directo',perfil_tipo:'marca',nombre_publico:'DEMO A',network_enabled:true},b={id:'b-social',perfil_directo_id:'b',sujeto_tipo:'perfil_directo',perfil_tipo:'federacion',nombre_publico:'DEMO B',network_enabled:true},club={id:'club-social',club_id:'clubA',sujeto_tipo:'club',perfil_tipo:'club',network_enabled:true,nombre_publico:'DEMO CLUB'},member={id:'member-social',club_id:'clubA',sujeto_tipo:'miembro',perfil_tipo:'miembro',network_enabled:true,nombre_publico:'DEMO ALUMNO'};
const record=(p,canal='social')=>({id:p.id+'-'+canal,remitente_id:p.id,destinatario_id:'guest',remitente_nombre:p.nombre_publico,destinatario_nombre:'DEMO Guest',canal,estado:'aceptada',motivo:'informacion',puede_chat:true,ultimo_mensaje:p.nombre_publico+' private'});
window.qa={calls:[],delay:false,delayedThread:false,profiles:[a,b,club,member]};
repos.kombaxSocial.status=async()=>({allowed:true});repos.kombaxSocial.myProfiles=async()=>window.qa.profiles;
repos.kombaxSocial.profileContacts=async id=>{window.qa.calls.push(['contacts',id]);if(window.qa.delay)await new Promise(r=>setTimeout(r,200));return window.qa.profiles.flatMap(p=>['social','showcase'].map(c=>record(p,c)));};
repos.kombaxSocial.contacts=async()=>{throw Error('account-wide contacts must not run');};
repos.kombaxSocial.headerActivity=async()=>{throw Error('account-wide unread must not run');};
repos.kombaxSocial.contactMessages=async(id)=>{window.qa.calls.push(['messages',id]);if(window.qa.delayedThread)await new Promise(r=>setTimeout(r,250));return [{id:'m1',ordinal:1,autor_nombre:'DEMO author',texto:id+' confidential thread',propio:false}]};
repos.kombaxSocial.markContactRead=async id=>{window.qa.calls.push(['read',id]);};repos.kombaxSocial.sendContactMessage=async()=>{throw Error('No message delivery in fixture');};
state.session={id:'qa-local',scope:'kombax',rol:'global'};
window.qa.enter=async p=>{setAppHtml('<main id="main-view"></main>');state.session={id:'qa-local',scope:'kombax',rol:'global'};setPersonalWorkspaceNavigation({profileId:p.id,profileType:p.type,profileName:'DEMO',socialId:p.actor});setActiveIdentity(p.actor);return renderKombaxConversations({context:{profileId:p.id,socialId:p.actor,profileType:p.type},channel:'social'});};
window.qa.a=()=>window.qa.enter({id:'a',actor:a.id,type:'marca'});window.qa.b=()=>window.qa.enter({id:'b',actor:b.id,type:'federacion'});
window.qa.club=async role=>{clearPersonalWorkspaceNavigation();setAppHtml('<main id="main-view"></main>');state.session={id:'qa-local',scope:'club',club_id:'clubA',rol:role};setActiveIdentity(role==='direccion'?club.id:member.id);return renderKombaxConversations({channel:'social'});};
window.qa.neutral=async()=>{clearPersonalWorkspaceNavigation();setAppHtml('<main id="main-view"></main>');state.session={id:'qa-local',scope:'kombax',rol:'global'};selectPersonalExploration();return renderKombaxConversations({channel:'social'});};
await window.qa.a();window.qaReady=true;
`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_BROWSER_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:1100},locale:'es-ES'}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort('blockedbyclient');if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"></div><script type="module">'+fixture+'</script></body></html>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.mjs')||u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);
  const list=page.locator('#kombax-contact-list');assert.match(await list.innerText(),/DEMO A private/);assert.doesNotMatch(await list.innerText(),/DEMO B private|DEMO CLUB private|DEMO ALUMNO private/);
  assert.equal(await list.locator('[data-contact-open]').count(),1);
  await list.locator('[data-contact-open]').click();await page.locator('.kx-contact-message-list').waitFor();assert.match(await page.locator('.kx-contact-message-list').innerText(),/a-social-social confidential/);
  await page.evaluate(()=>window.qa.b());assert.match(await list.innerText(),/DEMO B private/);assert.doesNotMatch(await list.innerText(),/DEMO A private/);
  await page.evaluate(()=>window.qa.club('direccion'));assert.match(await list.innerText(),/DEMO CLUB private/);assert.doesNotMatch(await list.innerText(),/DEMO ALUMNO private|DEMO B private/);
  await page.evaluate(()=>window.qa.club('alumno'));assert.match(await list.innerText(),/DEMO ALUMNO private/);assert.doesNotMatch(await list.innerText(),/DEMO CLUB private|DEMO B private/);
  const before=await page.evaluate(()=>window.qa.calls.filter(x=>x[0]==='contacts').length);await page.evaluate(()=>window.qa.neutral());assert.equal(await list.locator('[data-contact-open]').count(),0);assert.equal(await page.evaluate(()=>window.qa.calls.filter(x=>x[0]==='contacts').length),before);
  await page.evaluate(async()=>{window.qa.delay=true;void window.qa.a();await new Promise(r=>setTimeout(r,30));window.qa.delay=false;await window.qa.b();});await page.waitForTimeout(300);assert.match(await list.innerText(),/DEMO B private/);assert.doesNotMatch(await list.innerText(),/DEMO A private/);
  await page.evaluate(async()=>{await window.qa.a();window.qa.delayedThread=true;});await list.locator('[data-contact-open]').click();await page.waitForFunction(()=>window.qa.calls.filter(x=>x[0]==='messages'&&x[1]==='a-social-social').length>=2);await page.evaluate(()=>window.qa.b());await page.waitForTimeout(350);assert.match(await list.innerText(),/DEMO B private/);assert.equal(await page.locator('.kx-contact-message-list').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
  if(process.env.KX_MESSAGING_CAPTURES)await page.screenshot({path:path.join(process.env.KX_MESSAGING_CAPTURES,'DEMO-Mensajeria-'+width+'.png'),fullPage:true});
  await page.close();console.log('PASS',width,'exact identity inbox, manager/member, neutral, stale list/thread, no real transport');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
