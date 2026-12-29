import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {makeNutritionFixture} from './fixtures/nutrition-20236-pglite.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const {isolateAppBootstrap}=require('./isolated-app-bootstrap.cjs');
const isolatedAppSource=isolateAppBootstrap(fs.readFileSync('web/js/app.js','utf8')).replace('void loadUsageHelp();\nexport {navFor','export {navFor');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const launch=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const rpcArgs={context:['p_kind','p_id'],consent:['p_kind','p_id','p_version','p_confirm'],report:['p_kind','p_id','p_from','p_to'],mutate:['p_kind','p_id','p_operation','p_data','p_request'],coach_grants:['p_club','p_kind','p_id'],coach_report:['p_grant','p_club','p_kind','p_id'],erase:['p_kind','p_id','p_confirm'],withdraw:['p_confirm']};
let checks=0;const ok=(x,m)=>{assert.ok(x,m);checks++;};
try{
for(const [width,height] of (process.env.KX_NUT_TEST_ONE?[[390,844]]:[[360,800],[390,844],[430,932],[844,390],[768,1024],[1280,900]])){
 const f=await makeNutritionFixture({forceCivilMismatch:true}),{db,act,q,id,A,B,MIN,COACH,C,D,M,OM,YM,COMP,CP,PREP,PREP2}=f;
 const page=await launch.newPage({viewport:{width,height},locale:'es-ES',acceptDownloads:true,serviceWorkers:'block'});let actor=A,external=[],nutritionCalls=0;
 await page.context().addInitScript(()=>{window.print=()=>{document.documentElement.dataset.qaPrint='yes';};});
 try{
 await page.exposeFunction('nutritionSql',async(name,args)=>{
  nutritionCalls++;const match=/^app_kx_nutrition_([a-z_]+)_20236$/.exec(name);assert.ok(match&&rpcArgs[match[1]]);
  const keys=rpcArgs[match[1]],values=keys.map(k=>k==='p_data'?JSON.stringify(args[k]):args[k]??null),params=keys.map((k,i)=>'$'+(i+1)+(k==='p_data'?'::jsonb':'')).join(',');
  await act(actor);return q('public.'+name+'('+params+')',values);
 });
 await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external.push({method:r.request().method(),host:u.hostname,path:u.pathname});return r.abort();}
 // Spanish fixture needs no remote translation catalogs: prevent app bootstrap's idle warmup from ever targeting the configured production service.
 if(u.pathname==='/config.js')return r.fulfill({body:fs.readFileSync(path.join(root,'config.js'),'utf8')+'\nwindow.UW_CONFIG.supabase.url="";window.UW_CONFIG.supabase.anonKey="";',contentType:'text/javascript'});
 if(u.pathname==='/js/app.js')return r.fulfill({body:isolatedAppSource,contentType:'text/javascript'});
 if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><div id="app"><main id="main-view"></main></div></body></html>'});const file=path.resolve(root,'.'+u.pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:file,contentType:/\.m?js$/.test(u.pathname)?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
 await page.goto('http://127.0.0.1:4197/');
 await page.evaluate(async({A,B,C,D,M,OM,MIN,YM,COACH,COMP,CP,PREP,PREP2})=>{
  const {renderManagedProfileHub}=await import('/js/modules/managed-profile-hub.js'),{state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{repos}=await import('/js/core/repositories.js'),{renderPortalProfile}=await import('/js/modules/portal.js'),{renderCompetitionPreparation}=await import('/js/modules/competition-preparation.js'),{renderMembers}=await import('/js/modules/groups-members.js'),{openNutritionDiary,openNutritionCoachReports}=await import('/js/modules/nutrition-20236.js'),{closeModal,shell,setAppHtml}=await import('/js/ui/components.js'),{navFor,mobileNavFor,bindShellNavigation}=await import('/js/app.js');
  const empty=async()=>[],member={id:M,perfil_id:A,club_id:C,nombre:'DEMO',apellidos:'Alumno',estado:'activo',kombax_acceso_estado:'activo',kombax_acceso_modo:'alumno'};
  repos.portal.visibleMembers=async()=>[member];for(const k of ['tracking','documents','graduations'])repos.portal[k]=empty;repos.catalog.grades=empty;repos.progress.list=empty;repos.socialGeneral.status=async()=>null;repos.socialGeneral.rules=async()=>null;
  let profileType='competidor', suppliedModules=[];repos.kombaxProfiles.workspace=async()=>({profile:{id:CP,perfil_id:COMP,tipo:profileType,estado:'activo',nombre_publico:'Competidor DEMO',verificacion_estado:'verificado'},modules:suppliedModules,capabilities:[],managers:[],boundaries:{}});repos.kombaxProfiles.workspaceSettings=empty;repos.scopes.students=async()=>[{id:M,socio_id:M,nombre:'DEMO',apellidos:'Alumno',estado:'activo'}];
  repos.competitionPreparation.list=async()=>[{id:PREP,title:'Evento A DEMO',event_name:'Evento A DEMO',subject_name:'Alumno DEMO',status:'active',event_source:'club_event',can_log:true,can_manage:false,measurement_count:1}];repos.competitionPreparation.measurements=async()=>[];
  function session(a,role='alumno',club=C){
   state.session={id:a,club_id:club,scope:club?'club':'kombax',rol:role,roles:[role],nombre:'DEMO',club:club?{id:club,nombre:'Club DEMO'}:null};client.session={user:{id:a},access_token:'DEMO-only'};state.selectedSocioId=M;document.getElementById('app').innerHTML='<main id="main-view"></main>';window.dispatchEvent(new Event('kombax-identity-changed'));
  }
  // Explicit synthetic boundary: unrelated REST/storage/auth transport must never leave the browser. Nutrition RPCs below reach real isolated SQL; all other transports fail closed.
  client.request=async()=>{throw Error('Isolated nutrition browser: unrelated backend transport blocked');};
  client.rpc=async(name,args)=>{if(/^app_kx_nutrition_[a-z_]+_20236$/.test(name))return window.nutritionSql(name,args);throw Error('Isolated nutrition browser: unrelated RPC blocked '+name);};
  const drawClub=()=>{state.route='profile';setAppHtml(shell(navFor(state.session),'profile',mobileNavFor(state.session)));bindShellNavigation();};
  window.qa={session,drawClub,profileType:(type,modules=[])=>{profileType=type;suppliedModules=modules;},nav:()=>navFor(state.session).map(x=>x.id),gate:value=>{window.UW_CONFIG.release.backendCapabilities.nutrition20236=value;},managed:()=>renderManagedProfileHub(CP),portal:renderPortalProfile,prep:()=>renderCompetitionPreparation({socioId:M,clubId:C}),monitor:renderMembers,diary:(kind,i)=>openNutritionDiary({kind,id:i}),coach:()=>openNutritionCoachReports({clubId:C,kind:'member',id:M}),close:closeModal};
  session(A);
 },{A,B,C,D,M,OM,MIN,YM,COACH,COMP,CP,PREP,PREP2});
 // Default OFF: no dead UI or hidden direct nutrition calls; previous shortcuts intact.
 ok(!(await page.evaluate(()=>window.qa.nav())).includes('nutrition'),'member sidebar unavailable gate off');
 await page.evaluate(()=>window.qa.portal());ok(await page.locator('#portal-nutrition').count()===0,'nutrition default off in member profile');
 await page.evaluate(({M})=>window.qa.diary('member',M),{M});ok(nutritionCalls===0,'direct diary gate blocks RPC');
 await page.evaluate(()=>window.qa.prep());await page.locator('[data-kx-prep-open]').first().click();ok(await page.locator('#kx-prep-nutrition').count()===0,'nutrition off in preparation');
 await page.evaluate(COACH=>window.qa.session(COACH,'monitor'),COACH);await page.evaluate(()=>window.qa.monitor());ok(await page.locator('[data-nut-coach-member]').count()===0,'nutrition off in monitor members');
 await page.evaluate(()=>window.qa.coach());ok(nutritionCalls===0,'direct coach gate blocks RPC');
 await page.evaluate(COMP=>window.qa.session(COMP,'kombax',null),COMP);await page.evaluate(()=>window.qa.managed());ok(await page.locator('[data-module=nutrition]').count()===0&&await page.locator('.kx-managed-quick [data-module=discovery_availability]').count()===1,'nutrition off restores prior quick access');
 await page.evaluate(A=>{window.qa.session(A,'familia');window.qa.gate(true);},A);await page.evaluate(()=>window.qa.drawClub());ok(await page.locator('#sidebar [data-nav=nutrition]').count()===0,'guardian no private diary shortcut');
 await page.evaluate(COACH=>window.qa.session(COACH,'monitor'),COACH);await page.evaluate(()=>window.qa.drawClub());ok(await page.locator('#sidebar [data-nav=nutrition]').count()===0,'monitor no own student shortcut');
 await page.evaluate(A=>{window.qa.session(A);window.qa.gate(true);},A);
 // All existing entries remain, plus a single visible sidebar route for an own student.
 await page.evaluate(()=>window.qa.drawClub());
 const entry=page.locator('#sidebar .nav-global [data-nav=nutrition]');ok(await entry.count()===1,'member direct sidebar entry');
 ok(await entry.innerText().then(x=>x.includes('Mi alimentación y nutrición')),'localized sidebar label');
 if(await page.locator('#menu-btn').isVisible()&&!await page.locator('.app-shell.sidebar-open').count())await page.locator('#menu-btn').click();
 await entry.click();await page.locator('[data-nut-consent]').waitFor();ok(await page.evaluate(()=>location.hash==='#nutrition'),'sidebar canonical member route');
 await page.evaluate(()=>window.qa.close());await page.locator('#portal-nutrition-reopen').click();await page.locator('[data-nut-consent]').waitFor();
 await page.evaluate(()=>window.qa.close());await page.evaluate(()=>window.qa.portal());await page.locator('#portal-nutrition').click();
 await page.locator('[data-nut-consent]').check();await page.locator('[data-nut-action=consent]').click();await page.locator('[data-nut-action=add-meal]').waitFor();
 await page.locator('[data-nut-action=add-meal]').click();await page.locator('[name=food]').fill('Arroz DEMO');await page.locator('[name=quantity]').fill('120');await page.locator('[data-nut-editor] button[type=submit]').click();await page.getByText('Registro guardado y comprobado').waitFor();await page.getByText(/Arroz DEMO/).waitFor();
 await act(A);const persisted=await q("public.app_kx_nutrition_report_20236($1,$2,(statement_timestamp() at time zone 'Europe/Madrid')::date,(statement_timestamp() at time zone 'Europe/Madrid')::date)",['member',M]);ok(persisted.entries.some(e=>e.food==='Arroz DEMO'&&e.quantity===120),'SQL persisted actual browser entry');
 // Wrong club/minor never enters diary. Direct Competitor owns separate scope.
 await page.evaluate(()=>window.qa.close());await page.evaluate(()=>window.qa.close());actor=MIN;await page.evaluate(({MIN,C})=>window.qa.session(MIN,'alumno',C),{MIN,C});await page.evaluate(YM=>window.qa.diary('member',YM),YM);await page.getByText('Disponible inicialmente para mayores de 18 años con cuenta vinculada.').waitFor();ok(await page.locator('[data-nut-consent]').count()===0,'minor denied');
 await page.evaluate(()=>window.qa.close());actor=COMP;await page.evaluate(COMP=>window.qa.session(COMP,'kombax',null),COMP);await page.evaluate(()=>window.qa.managed());const competitorEntry=page.locator('#kx-personal-sidebar [data-module=nutrition]');ok(await competitorEntry.count()===1,'competitor single sidebar route');ok(await competitorEntry.locator('xpath=ancestor::details').count()===0,'competitor direct entry not buried');if(await page.locator('#kx-personal-menu').isVisible()&&!await page.locator('.kx-personal-shell.menu-open').count())await page.locator('#kx-personal-menu').click();await competitorEntry.click();await page.locator('[data-nut-consent]').check();await page.locator('[data-nut-action=consent]').click();await page.locator('[data-nut-action=add-meal]').waitFor();ok(await page.getByText(/Arroz DEMO/).count()===0,'competitor own standalone scope');
 await page.evaluate(()=>window.qa.close());await page.evaluate(()=>window.qa.managed());if(await page.locator('#kx-personal-menu').isVisible()&&!await page.locator('.kx-personal-shell.menu-open').count())await page.locator('#kx-personal-menu').click();await competitorEntry.click();await page.locator('[data-nut-action=add-meal]').waitFor();ok(await page.locator('[data-nut-consent]').count()===0,'competitor reopen uses same consent and diary');
 await page.evaluate(()=>window.qa.close());await page.evaluate(()=>{window.qa.profileType('espectador',['nutrition']);return window.qa.managed();});ok(await page.locator('[data-module=nutrition]').count()===0,'spectator excludes stale nutrition metadata');
 ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2&&Array.from(document.querySelectorAll('.nut-card')).every(c=>c.scrollWidth<=c.clientWidth+2)),'responsive no overflow');
 ok(external.length===0,'no external network: '+JSON.stringify(external));
 console.log('PASS',width,'real member and competitor sidebar navigation, SQL persistence, gate, roles, age, isolated scopes');
 }finally{await page.close();await db.close();}
}
}finally{await launch.close();}
console.log('PASS',checks,'focused browser-to-SQL nutrition sidebar checks');
