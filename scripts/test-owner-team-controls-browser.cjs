const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright'),fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const root=path.resolve('web'),styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
(async()=>{const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{for(const width of [360,390,844,1280]){
const page=await browser.newPage({viewport:{width,height:width===844?390:850},serviceWorkers:'block'}),errors=[],outside=[];
page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>d.accept());
await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){outside.push(u.hostname);return r.abort()}if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<main id="app"><div id="main-view"></div></main>'});const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});return r.fulfill({path:f});});
await page.goto('http://127.0.0.1:4189/');
await page.evaluate(async()=>{
 const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js'),{renderPlatformAdmin}=await import('/js/modules/platform-admin.js'),{setLocale}=await import('/js/i18n/index.js');setLocale('es',{persist:false});
 const id=n=>'90000000-0000-4000-8000-'+String(n).padStart(12,'0'),due=new Date(Date.now()+3600000).toISOString();
 const grant={id:id(2),agent:'chus',channels:['general'],scopes:['read'],expires_at:due,revoked_at:null,revision:'a'.repeat(64),active:true};
 window.qa={state,renderPlatformAdmin,denied:true,gate:false,fail:true,tasks:[],grants:[grant],requests:[],receipts:new Map()};
 backend.globalReadRpc=async(name,args={})=>{if(name==='kx_owner_qa_review_read_v1')return {ok:true,case_id:args.p_case,rows:[]};if(name!=='kx_owner_team_read_review')return [];if(qa.denied)throw Error('OWNER_AAL2_REQUIRED');const x=args.p_id;return {ok:true,drafts_enabled:qa.gate,dispatch_verified:false,schedule_verified:false,page:args.p_page,task_total:qa.tasks.length,grant_total:qa.grants.length,tasks:qa.tasks.filter(t=>!x||t.id===x),grants:qa.grants.filter(g=>!x||g.id===x)};};
 backend.globalWriteRpc=async(name,args,valid)=>{if(name!=='kx_owner_team_mutate_review'||!valid()||qa.denied)throw Error('denied');qa.requests.push(structuredClone(args));let r=qa.receipts.get(args.p_request);if(r)return {...r,reused:true};const a=args.p_action,p=args.p_payload;let t;
 if(a==='draft'){if(!qa.gate)throw Error('off');t={...p,id:id(3),state:'draft',revision:1,approved_until:null,audit:[{action:a,at:due}]};qa.tasks.push(t);}
 else if(a==='revoke_grant'){t=qa.grants.find(g=>g.id===p.id);if(!t||t.revision!==p.expected)throw Error('stale');t={...t,revoked_at:due,active:false,revision:'b'.repeat(64)};qa.grants=[t];}
 else {t=qa.tasks.find(t=>t.id===p.id);if(!t||t.revision!==p.expected)throw Error('stale');t={...t,state:a==='approve'?'approved':'revoked',revision:t.revision+1,approved_until:due,audit:[...t.audit,{action:a,at:due}]};qa.tasks=[t];}
 r={ok:true,id:t.id,revision:a==='revoke_grant'?null:t.revision,request_id:args.p_request,action:a,dispatch_verified:false,schedule_verified:false,reused:false};qa.receipts.set(args.p_request,r);if(qa.fail&&a==='draft'){qa.fail=false;throw Error('network error PRIVATE_MARKER');}return r;
 };
 for(const n of Object.keys(repos.platformAdmin))if(typeof repos.platformAdmin[n]==='function')repos.platformAdmin[n]=async()=>null;
 repos.platformAdmin.dashboard=async()=>({counts:{clubs:1,accounts:1,memberships:0,profiles:1,pending_verifications:0,open_reports:0,showcase_items:0,relations:0,pending_relations:0,pending_contacts:0},clubs:[],recent_audit:[],pending_verifications:[],open_reports:[]});
 repos.platformAdmin.clientIncidents=async()=>[];repos.platformAdmin.profiles=async()=>[];repos.platformAdmin.deletionQueue=async()=>[];repos.platformAdmin.entities=async()=>[];repos.platformAdmin.ownerAgentSnapshot=async()=>({ok:true,turns:[],reports:[],documents:[]});
 state.session={id:id(1),scope:'platform-admin',rol:'platform-admin',platform_admin:true,platform_level:'owner'};
 await renderPlatformAdmin();
});
 await page.locator('[data-owner-group="operations"]').click();await page.locator('.kx-owner-control-nav [data-owner-jump="owner-team"]').click();await page.locator('#owner-team [data-kx-open-owner-approvals]').click();
 const modal=page.locator('#modal-layer');await modal.getByText('No disponible. Verifica tu autenticación Owner y la conexión segura del servidor.').waitFor();
 A.equal(await modal.locator('form').isVisible(),false);
 await page.evaluate(()=>qa.denied=false);await modal.getByRole('button',{name:'Actualizar'}).click();await modal.getByText('No está habilitado el registro de encargos.',{exact:false}).waitFor();A.equal(await modal.locator('form').isVisible(),false);
 await modal.locator('[data-team-grants] button[data-team-action="revoke_grant"]').click();await modal.getByText('Cambio confirmado por el servidor.').waitFor();A.equal(await modal.locator('[data-team-grants] button').count(),0);
 await page.evaluate(()=>qa.gate=true);await modal.getByRole('button',{name:'Actualizar'}).click();await modal.locator('form').waitFor();await modal.locator('[name=target]').selectOption('claude');await modal.locator('[name=brief]').fill('Revisar fixtures y adjuntar informe');
 await modal.getByRole('button',{name:'Guardar borrador'}).click();await modal.getByText('No se ha podido confirmar el cambio.',{exact:false}).waitFor();A.equal(await modal.getByText(/PRIVATE_MARKER/).count(),0);
 await modal.getByRole('button',{name:'Reintentar'}).click();await modal.getByText('Cambio confirmado por el servidor.').waitFor();A.equal(await page.evaluate(()=>JSON.stringify(qa.requests[1])===JSON.stringify(qa.requests[2])),true);A.equal(await page.evaluate(()=>qa.tasks.length),1);
 await modal.getByRole('button',{name:'Autorizar hasta 24 h'}).click();await modal.locator('[data-team-tasks] p').getByText('Autorizado · sin enviar',{exact:false}).waitFor();await modal.locator('[data-team-tasks] button[data-team-action="revoke_task"]').click();await modal.locator('[data-team-tasks] p').getByText('Revocado',{exact:false}).waitFor();
 A.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
 await page.locator('#modal-close').click();await page.locator('#owner-team [data-kx-open-owner-approvals]').click();await modal.getByText('Encargos internos').waitFor();
 await page.evaluate(()=>{qa.state.session={id:'ordinary',scope:'kombax',rol:'kombax',platform_admin:false};window.dispatchEvent(new Event('hashchange'));});
 await page.waitForFunction(()=>!document.querySelector('#modal-layer'));
 await page.evaluate(async()=>{const {openOwnerAgentApprovals}=await import('/js/modules/owner-agent-approvals.js');await openOwnerAgentApprovals()});A.equal(await page.locator('#modal-layer').count(),0);A.equal(await page.evaluate(()=>qa.requests.length),5);
 A.deepEqual(errors,[]);A.deepEqual(outside,[]);await page.close();console.log(width+' PASS real Owner navigation/loaded modal, gated draft, exact grant revoke, replay after lost response, approval/revoke, session change, no network');
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
