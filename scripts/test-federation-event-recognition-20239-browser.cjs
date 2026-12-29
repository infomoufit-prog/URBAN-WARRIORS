const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const {PDFDocument}=require('pdf-lib');
const root=path.resolve('web');const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
const fixture='<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script><link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/kombax-premium.css"></head><body style="margin:0;padding:12px"><main id="mount" class="kxfc-root"></main></body></html>';
const ID=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 for(const width of [360,390,430,768,844,1280]){
  const context=await browser.newContext({viewport:{width,height:width===844?390:1170},locale:'es-ES',serviceWorkers:'block'});let external=0;
  await context.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.hostname==='poggsobhtutbuagjiydc.supabase.co'&&u.pathname.endsWith('/kx_federation_card_verify_v1'))return r.fulfill({contentType:'application/json',body:JSON.stringify({valid:r.request().postDataJSON().p_token===ID(3)}),headers:{'access-control-allow-origin':'*'}});
   if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fixture});
   const file=path.resolve(root,'.'+u.pathname);if(!file.startsWith(root+path.sep))return r.abort();
   try{return await r.fulfill({body:await fs.readFile(file),contentType:mime[path.extname(file)]||'application/octet-stream'});}catch{return r.fulfill({status:404,body:''});}
  });
  const page=await context.newPage();await page.goto('http://127.0.0.1:4189/');
  await page.evaluate(async()=>{
   const ID=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),f=ID(1),l=ID(2),token=ID(3);
   const {mountFederationCard}=await import('/js/ui/federation-card.js');const root=document.querySelector('#mount');
   const cn=document.createElement('canvas');cn.width=64;cn.height=64;const ctx=cn.getContext('2d');ctx.fillStyle='#146ead';ctx.fillRect(0,0,64,64);const logo=cn.toDataURL('image/png');
   let mode='manager',scope='federation',revision=0,status='missing',color='#1d4ed8',secondary='#ffffff',authorized=false,control=null,calls=[];
   const dto=()=>({license_id:l,federation_id:f,revision,state:status,token:status==='active'?token:null,can_issue:mode==='manager'&&status==='missing',can_renew:false,can_design:mode==='manager'&&status==='active',can_revoke:mode==='manager'&&status==='active',can_guardian_allow:mode==='guardian'&&!authorized,can_guardian_withdraw:mode==='guardian'&&authorized,guardian_required:mode==='guardian'&&!authorized,
       holder_name:'DEMO ALEX NORTE · SIN VALIDEZ REAL',federation_name:'FEDERACIÓN DEMO',discipline:'Kickboxing',category:'Senior',season:'2027',license_number:'DEMO-0001',valid_from:'2026-01-01',expires_at:'2099-12-31',primary_color:color,secondary_color:secondary,logo_path:ID(9)+'/'+f+'/logo.png'});
   const rpc=async(action,args)=>{
    calls.push({action,args});if(action==='mine')return {items:[dto()]};
    if(args.p_license!==l||args.p_federation!==f)throw Error('wrong scope');
    if(action==='get')return dto();
    if(args.p_revision!==revision||args.p_payload?.confirmed!==true)throw Error('unconfirmed write');
    if(action==='issue'&&mode==='manager'){status='active';revision++;color=args.p_payload.primary_color;secondary=args.p_payload.secondary_color;}
    else if(action==='design'&&mode==='manager'){revision++;color=args.p_payload.primary_color;secondary=args.p_payload.secondary_color;}
    else if(action==='revoke'&&mode==='manager'){revision++;status='revoked';}
    else if(action==='guardian_allow'&&mode==='guardian'&&args.p_payload.policy==='federation-private-card-20226-v1'){authorized=true;}
    else if(action==='guardian_withdraw'&&mode==='guardian'&&authorized){authorized=false;status='revoked';revision++;}
    else throw Error('forbidden');
    return dto();
   };
   let sealState='pending',sealRev=1;const sealReq=ID(11),sealCalls=[];
   const sealRpc=async(name,args,guard)=>{guard();if(mode!=='manager'||args.p_federation!==f||args.p_license!==l)throw Error('wrong issuer');sealCalls.push(name);if(name==='kx_federation_club_seal_status_20238')return {federation_id:f,license_id:l,enabled:true,items:[{id:sealReq,revision:sealRev,card_revision:1,state:sealState,club_name:'DEMO Club',can_approve:sealState==='pending',can_close:['pending','approved'].includes(sealState)}]};if(name==='kx_federation_club_seal_decide_20238'&&args.p_request===sealReq&&args.p_revision===sealRev&&args.p_confirm===true){sealState=args.p_decision==='approve'?'approved':'revoked';sealRev++;return {id:sealReq,revision:sealRev,state:sealState};}throw Error('denied');};
   let rev=0,recognition='missing',eventCalls=[];const ev=ID(21),reg=ID(22),seal=ID(23);
   const eventRecognitionRpc=async(n,a,guard)=>{guard();if(mode!=='manager'||a.p_federation!==f||a.p_license!==l)throw Error('wrong issuer');eventCalls.push(n);if(n==='kx_federation_event_seal_recognitions_20239')return {federation_id:f,license_id:l,enabled:true,items:[{event_id:ev,registration_id:reg,seal_id:seal,revision:rev,event_name:'Velada DEMO',state:recognition,can_approve:recognition!=='approved',can_revoke:recognition==='approved'}]};if(n!=='kx_federation_event_seal_recognize_20239'||a.p_event!==ev||a.p_registration!==reg||a.p_seal!==seal||a.p_revision!==rev||a.p_confirm!==true)throw Error('wrong operation');rev++;recognition=a.p_action==='approve'?'approved':'revoked';return {event_id:ev,registration_id:reg,seal_id:seal,revision:rev,state:recognition};};
   const show=(m)=>{control?.dispose();mode=m;scope=m;control=mountFederationCard(root,{...(m==='manager'?{federation:f,license:l}:{holderFilters:{member_id:ID(8),club_id:ID(9)}}),rpc,sealRpc,eventRecognitionRpc,scopeKey:()=>scope,authCheck:()=>true,loadLogo:async()=>logo});};
   window.UW_CONFIG.release.backendCapabilities.privateClubCardFederationSeal20238=true;window.UW_CONFIG.release.backendCapabilities.eventFederationCredential20239=true;window.qa={show,calls,sealCalls,eventCalls,changeScope:()=>scope='other',setStatus:x=>status=x,dispose:()=>control?.dispose()};show('manager');
  });
  const panel=page.locator('[data-kxfc-event-recognition]');const approve=panel.locator('[data-event-seal-action="approve"]');await approve.waitFor();assert.equal(await approve.isDisabled(),true);await panel.locator('[data-event-seal-confirm]').check();await approve.click();const revoke=panel.locator('[data-event-seal-action="revoke"]');await revoke.waitFor();assert.equal(await revoke.isDisabled(),true);assert.ok((await panel.textContent()).includes('Reconocido'));await panel.locator('[data-event-seal-confirm]').check();await revoke.click();await approve.waitFor();assert.ok((await panel.textContent()).includes('Retirado'));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await page.evaluate(()=>window.qa.show('guardian'));await page.locator('[data-kxfc-license]').click();await page.locator('[data-kxfc-visual]').waitFor();assert.equal(await panel.count(),0);assert.equal(await page.evaluate(()=>window.qa.eventCalls.filter(n=>n.endsWith('recognize_20239')).length),2);assert.equal(external,0);await context.close();console.log('PASS issuer event recognition',width,'px approve/revoke explicit, guardian no issuer panel');
 } }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
