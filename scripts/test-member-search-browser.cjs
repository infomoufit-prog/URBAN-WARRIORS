// Real Personas renderer and all app styles, synthetic scoped data only.
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../web');
const styles=(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g)||[]).join('');
const fixture=`
window.UW_CONFIG={supabase:{url:location.origin+'/auth-fixture',anonKey:'qa-only'},release:{backendCapabilities:{}}};
const {state}=await import('/js/core/state.js');
const {backend}=await import('/js/core/backend.js');
const {repos}=await import('/js/core/repositories.js');
const {renderMembers}=await import('/js/modules/groups-members.js');
const members=[{id:'one',nombre:'Ana',apellidos:'Luna',email:'ana@example.invalid',estado:'activo',fecha_nacimiento:'1995-03-05',disciplinas:'Boxeo',grupos:'Noche'},{id:'two',nombre:'Luis',apellidos:'Sol',email:'luis@example.invalid',estado:'suspendido',disciplinas:'Boxeo',grupos:'Mañana'},{id:'three',nombre:'Eva',apellidos:'Mar',estado:'activo',disciplinas:'Judo',grupos:'Noche'}];
for(const obj of [repos.members,repos.documents,repos.catalog,repos.groups,repos.tariffs])for(const k of Object.keys(obj))if(typeof obj[k]==='function')obj[k]=async()=>[];
repos.members.list=async()=>members;
repos.members.enrollments=async()=>members.map(m=>({socio_id:m.id,disciplina_id:m.disciplinas,grupo_id:m.grupos,activa:true}));
repos.catalog.disciplines=async()=>[{id:'Boxeo',nombre:'Boxeo'},{id:'Judo',nombre:'Judo'}];
repos.groups.list=async()=>[{id:'Noche',nombre:'Noche'},{id:'Mañana',nombre:'Mañana'}];
repos.scopes.students=async()=>members.slice(0,2);
repos.accessCodes.get=async()=>({});backend.readRpc=async()=>[];
window.qa={switchRole:async rol=>{state.session={id:'fixture-account',club_id:'club-fixture',scope:'club',rol};state.route='members';await renderMembers()}};
await window.qa.switchRole('direccion');window.qaReady=true;
`;
const html='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'<body><div id="app"><div class="app-shell"><main id="main-view"></main></div></div><script type="module" src="/fixture.js"></script></body></html>';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html'};
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const [width,height] of [[360,800],[390,844],[430,932],[844,390],[768,1024],[1280,900]]){
  const page=await browser.newPage({viewport:{width,height},locale:'es-ES',serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'||r.request().method()!=='GET')return r.abort();if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});if(u.pathname==='/fixture.js')return r.fulfill({contentType:'text/javascript',body:fixture});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:mime[path.extname(f)]});});
  await page.goto('http://127.0.0.1:4189/');await page.waitForFunction(()=>window.qaReady);
  const search=page.locator('#member-search'),status=page.locator('#member-status');
  const check=async expected=>{assert.equal(await page.locator('#member-count').innerText(),expected.length+' alumnos');const visible=await page.locator('[data-member-row]:visible strong').allTextContents();assert.deepEqual(visible,expected,'Visible rows match counter at '+width+'x'+height);};
  for(const role of ['direccion','monitor']){
   await page.evaluate(r=>window.qa.switchRole(r),role);const manager=role==='direccion';const all=manager?['Luna, Ana','Sol, Luis','Mar, Eva']:['Luna, Ana','Sol, Luis'];await check(all);
   await search.fill('luna');await check(['Luna, Ana']);
   await search.fill('BOXEO');await check(['Luna, Ana','Sol, Luis']);
   await status.selectOption('activo');await check(['Luna, Ana']);
   await search.fill('sin coincidencia');await check([]);
   await search.fill('');await check(manager?['Luna, Ana','Mar, Eva']:['Luna, Ana']);
   await status.selectOption('suspendido');await check(['Sol, Luis']);
   await status.selectOption('');await check(all);
   if(!manager){assert.equal(await page.locator('.edit-member').count(),0);assert.equal(await page.locator('[data-member-row]').count(),2);}
  }
  assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,height,'manager and monitor search, group/discipline/status, no-match and reset, exact rendered rows');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
