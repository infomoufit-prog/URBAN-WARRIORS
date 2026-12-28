const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),captures=process.env.KX_CLUB_CARD_CAPTURES?path.resolve(process.env.KX_CLUB_CARD_CAPTURES):fs.mkdtempSync(path.join(require('node:os').tmpdir(),'kx-club-card-'));
const styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
 fs.mkdirSync(captures,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage',...JSON.parse(process.env.KOMBAX_CHROMIUM_ARGS||'[]')]});
 try{
 for(const width of [360,390,430,768,1280]){
  const page=await browser.newPage({viewport:{width,height:1170},locale:'es-ES',serviceWorkers:'block'});let external=0;
  await page.context().addInitScript(()=>{window.print=()=>{window.__printed=true;};});
  const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
  await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
   if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="/config.js"></script>'+styles+'<body><main id="qa" style="max-width:950px;margin:auto;padding:12px"><p style="color:#fff;font-weight:bold">DEMO · FIXTURE QA · NO VÁLIDO</p><div id="mount"></div></main></body></html>'});
   const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
   return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});});
  await page.goto('http://127.0.0.1:4189/');

  await page.evaluate(async()=>{
   window.UW_CONFIG.release.backendCapabilities.privateClubCards=true;window.UW_CONFIG.release.backendCapabilities.privateClubCardLocalPortrait=true;window.UW_CONFIG.release.backendCapabilities.privateClubCardPersistentPortrait=true;
   const {state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{mountClubCards}=await import('/js/ui/club-card.js');
   const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),socio=id(2),user=id(3);
   const branding={id:club,nombre:'DEMO PRIVATE QA',logo_url:'/assets/urban-warriors-logo.png'};
   const template={club_id:club,revision:0,style:'diagonal',primary_color:'#e92d4e',secondary_color:'#d9af66',rules:''};
   let card=null,approved=false,controller=null;
   const writes=[],calls=[];
   const consent=()=>({club_id:club,socio_id:socio,state:approved?'approved':'missing',version:approved?1:0,can_consent:false,can_manage:true,authorization_source:approved?'club_document_roster':'holder_online',roster_document_only:true,roster_document_minor:false,roster_document_available:!approved,roster_document_policy:'club-card-roster-document-20234-v1',print_copy:approved,expires_on:approved?'2099-12-31':null,policy_version:'fixture',policy_text:'Fixture QA',portrait_persistent:false,portrait_local_allowed:false,enrollments:[]});
   async function rpc(name,args){
    calls.push(name);
    if(args.p_club&&args.p_club!==club||args.p_socio&&args.p_socio!==socio)throw Error('wrong scope');
    switch(name){
    case 'kx_club_cards_list_v1':return {club_id:club,total:1,items:[{socio_id:socio,name:'DEMO ALUMNO SIN CUENTA',state:card?'active':'missing',revision:card?1:0,consent_state:approved?'approved':'missing',can_issue:approved,eligibility:'ready'}]};
    case 'kx_club_card_template_v1':return template;
    case 'kx_club_card_consent_v1':return consent();
    case 'kx_club_card_mine_v1':return {club_id:club,socio_id:socio,revision:card?1:0,state:card?'active':'missing',card};
    case 'kx_club_card_roster_document_record_v1': if(approved||args.p_guardian_document||!args.p_confirm||!args.p_private||!args.p_print||args.p_policy!=='club-card-roster-document-20234-v1')throw Error('bad documentary request');writes.push(name);approved=true;return consent();
    case 'kx_club_card_save_simple_v1': if(card||!approved||args.p_enrollment!==null||args.p_expected_revision!==0)throw Error('unexpected save');writes.push(name);card={card_id:id(100),revision:1,state:'active',name:'DEMO ALUMNO SIN CUENTA',club_name:branding.nombre,discipline:null,group:null,grade:null,expires_on:'2099-12-31',print_copy:true,portrait_persistent:false,portrait_local_allowed:false,logo_url:'/assets/urban-warriors-logo.png',branding_version:1,appearance_revision:1,template:{...template}};return {club_id:club,socio_id:socio,card,token:null,replayed:false};
    default:throw Error('forbidden call '+name);
    }
   }
   function open(){controller?.dispose();state.session={id:user,scope:'kombax',rol:'direccion',active_club_role:'direccion',club_id:club,club:branding};client.session={access_token:'fixture-no-network',user:{id:user}};controller=mountClubCards(document.getElementById('mount'),{mode:'manager',rpc});}
   window.qa={open,writes,calls};open();
  });
  const click=a=>page.locator('[data-cc-action="'+a+'"]').first().click();
  const ready=selector=>page.waitForSelector(selector,{timeout:10000});
  const noOverflow=async()=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page overflow');assert.ok(await page.locator('#mount').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'module overflow');};
  await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-roster-documentary]');await noOverflow();
  const form=page.locator('[data-cc-roster-documentary]'),submit=form.locator('button[type=submit]');
  assert.equal(await submit.isDisabled(),true);assert.equal(await form.locator('[name=private]').isChecked(),false);assert.equal(await form.locator('[name=print]').isChecked(),false);assert.equal(await form.locator('[name=documentRef]').getAttribute('type'),'hidden');
  await form.locator('[name=signedOn]').fill('2026-01-01');await form.locator('[name=private]').check();await form.locator('[name=print]').check();assert.equal(await submit.isDisabled(),false);await submit.click();
  await ready('[data-cc-enrollment]');await page.locator('[data-cc-enrollment] button').click();await ready('[data-cc-action="print-plain"]');await noOverflow();
  assert.equal(await page.locator('input[type=file]').count(),0);assert.equal(await page.locator('[data-cc-action="print-rotate"]').count(),0);
  await click('open-management');await ready('[data-cc-management]');assert.equal(await page.locator('[data-cc-action="print-rotate"]').count(),0);await click('close-management');await ready('[data-cc-action="print-plain"]');
  await page.evaluate(()=>window.qa.open());await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-action="print-plain"]');await noOverflow();
  assert.deepEqual(await page.evaluate(()=>window.qa.writes),['kx_club_card_roster_document_record_v1','kx_club_card_save_simple_v1']);
  assert.ok(!(await page.evaluate(()=>window.qa.calls)).some(x=>x.includes('portrait')||x.includes('rotate')));
  assert.equal(external,0);await page.screenshot({path:path.join(captures,'roster-'+width+'.png'),fullPage:true});await page.close();console.log('PASS '+width+' private roster document to plain card, save/reopen, no QR or portrait');
 }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
