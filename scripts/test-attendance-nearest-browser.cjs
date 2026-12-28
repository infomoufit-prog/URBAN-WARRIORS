// Real attendance renderer and repository query generation. Fixture >180 future sessions
// reproduces the descending list limit hiding current and nearest classes.
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 for(const width of [390,844,1280]){
  const page=await browser.newPage({viewport:{width,height:width===844?390:850},locale:'es-ES',serviceWorkers:'block'}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'||r.request().method()!=='GET')return r.abort();if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="main-view"></main></body>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':undefined});});
  await page.clock.install({time:new Date('2026-12-25T18:00:00Z')});await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
   const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),{renderAttendance}=await import('/js/modules/training.js');
   state.session={id:'fixture-actor',scope:'club',club_id:'fixture-club',rol:'direccion',club:{zona_horaria:'Europe/Madrid'}};state.route='attendance';
   const base={grupo_id:'g',hora_inicio:'12:00',hora_fin:'13:00',estado:'programada',club_id:'fixture-club',ciclo_estado:'activo'};
   const data=[{...base,id:'today',fecha:'2026-12-25'},{...base,id:'near',fecha:'2026-12-26'},{...base,id:'yesterday',fecha:'2026-12-24'},{...base,id:'old-exact',fecha:'2025-01-01'},...Array.from({length:210},(_,i)=>({...base,id:'future-'+i,fecha:new Date(Date.UTC(2027,0,i+1)).toISOString().slice(0,10)}))];
   // More recent history than the bounded historical page, so preferred exact requires a scoped lookup.
   for(let i=0;i<130;i++)data.push({...base,id:'history-'+i,fecha:new Date(Date.UTC(2026,11,23-i)).toISOString().slice(0,10)});
   window.qa={renderAttendance,state,queries:[],writes:[]};backend.select=async(table,query)=>{
    if(table!=='sesiones_entrenamiento')throw Error('unexpected '+table);const q=new URLSearchParams(query);qa.queries.push(Object.fromEntries(q));
    if(q.get('club_id')!=='eq.fixture-club'||q.get('ciclo_estado')!=='eq.activo')throw Error('scope lost');
    let rows=data.filter(x=>q.get('id')?q.get('id')==='eq.'+x.id:true);const d=q.get('fecha');if(d)rows=rows.filter(x=>d.startsWith('gte.')?x.fecha>=d.slice(4):d.startsWith('lte.')?x.fecha<=d.slice(4):d.startsWith('lt.')?x.fecha<d.slice(3):false);
    rows.sort((a,b)=>(q.get('order')?.includes('fecha.desc')?-1:1)*(a.fecha.localeCompare(b.fecha)||a.hora_inicio.localeCompare(b.hora_inicio)||a.id.localeCompare(b.id)));return rows.slice(0,Number(q.get('limit')||500));
   };
   repos.groups.list=async()=>[{id:'g',nombre:'QA'}];repos.members.list=async()=>[{id:'m',nombre:'Alumno QA'}];repos.members.enrollments=async()=>[{grupo_id:'g',socio_id:'m',activa:true}];repos.sessions.attendance=async()=>[];repos.sessions.reservations=async()=>[];repos.sessions.saveAttendance=async p=>{qa.writes.push(p)};
   await renderAttendance();
  });
  const select=page.locator('#attendance-session');await select.waitFor();assert.equal(await select.inputValue(),'near','closest upcoming class, not far-future cutoff');assert.equal(await select.locator('option[value="today"]').count(),1);assert.equal(await select.locator('option[value="yesterday"]').count(),1);
  await page.evaluate(()=>qa.renderAttendance('old-exact'));assert.equal(await select.inputValue(),'old-exact','authorized exact historical session preserved');
  const queries=await page.evaluate(()=>qa.queries);assert.ok(queries.some(q=>q.fecha==='gte.2026-12-25'));assert.ok(queries.some(q=>q.fecha==='lte.2026-12-25'));assert.ok(queries.some(q=>q.id==='eq.old-exact'));assert.ok(queries.every(q=>q.club_id==='eq.fixture-club'&&q.ciclo_estado==='eq.activo'&&Number(q.limit)<=120));
  assert.deepEqual(await page.evaluate(()=>qa.writes),[]);assert.deepEqual(errors,[]);await page.close();console.log('PASS',width,'nearest class, today/history and exact authorized historical selector; bounded scoped reads, no write');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
