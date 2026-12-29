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
   window.UW_CONFIG.release.backendCapabilities.privateClubCards=true;window.UW_CONFIG.release.backendCapabilities.privateClubCardWithdrawals=true;window.UW_CONFIG.release.backendCapabilities.privateClubCardEnrollmentReuse20236=false;window.UW_CONFIG.release.backendCapabilities.privateClubCardLocalPortrait=true;window.UW_CONFIG.release.backendCapabilities.privateClubCardPersistentPortrait=true;
   const {state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{mountClubCards}=await import('/js/ui/club-card.js');
   const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),socio=id(2),user=id(3);
   const branding={id:club,nombre:'DEMO PRIVATE QA',logo_url:'/assets/urban-warriors-logo.png'};
   let template={club_id:club,revision:0,style:'diagonal',primary_color:'#e92d4e',secondary_color:'#d9af66',rules:''};
   let card=null,approved=false,photoGranted=false,controller=null,image=null,photoId=null,photoWrites=0,failPhotoOnce=innerWidth===430;
   const writes=[],calls=[];
   const consent=()=>({club_id:club,socio_id:socio,state:approved?'approved':'missing',version:approved?1:0,can_consent:false,can_manage:true,authorization_source:approved?'club_document_roster':'holder_online',roster_document_only:true,roster_portrait_enabled:true,roster_portrait_registered:photoGranted,roster_document_minor:false,roster_document_available:!approved,roster_document_policy:'club-card-roster-document-20234-v1',print_copy:approved,expires_on:approved?'2099-12-31':null,policy_version:'fixture',policy_text:'Fixture QA',portrait_persistent:false,portrait_local_allowed:photoGranted,portrait_policy_version:'club-card-portrait-local-20209-v1',portrait_policy_text:'Fixture print scope',enrollments:[]});
   async function rpc(name,args){
    calls.push(name);
    if(args.p_club&&args.p_club!==club||args.p_socio&&args.p_socio!==socio)throw Error('wrong scope');
    switch(name){
    case 'kx_club_cards_list_v1':return {club_id:club,total:1,items:[{socio_id:socio,name:'DEMO ALUMNO SIN CUENTA',state:card?'active':'missing',revision:card?1:0,consent_state:approved?'approved':'missing',can_issue:approved,eligibility:'ready'}]};
    case 'kx_club_card_template_v1':return template;
    case 'kx_club_card_template_save_v1':if(args.p_expected_revision!==template.revision)throw Error('wrong template revision');writes.push(name);template={...template,revision:template.revision+1,style:args.p_style,primary_color:args.p_primary_color,secondary_color:args.p_secondary_color,rules:args.p_rules};return template;
    case 'kx_club_card_consent_v1':return consent();
    case 'kx_club_card_mine_v1':return {club_id:club,socio_id:socio,revision:card?1:0,state:card?'active':'missing',card:card?{...card,portrait_local_allowed:photoGranted}:null};
    case 'kx_club_card_portrait_permission_status_v2':return {club_id:club,socio_id:socio,consent_version:1,approved:photoGranted,can_record:!photoGranted,can_revoke:photoGranted};
    case 'kx_club_card_portrait_availability_v2':return {club_id:club,socio_id:socio,storage_enabled:true,uploads_ready:true,can_remove:photoGranted};
    case 'kx_club_card_roster_portrait_record_v1':if(failPhotoOnce){failPhotoOnce=false;throw Error('simulated unavailable photo authority');}if(!approved||photoGranted||args.p_expected_version!==1||!args.p_confirm||!args.p_print_photo||args.p_policy!=='club-card-roster-portrait-20234-v1')throw Error('wrong scope');photoGranted=true;writes.push(name);return {club_id:club,socio_id:socio,consent_version:1,approved:true,can_record:false,can_revoke:true};
    case 'kx_club_card_roster_document_record_v1': if(approved||args.p_guardian_document||!args.p_confirm||!args.p_private||!args.p_print||args.p_policy!=='club-card-roster-document-20234-v1')throw Error('bad documentary request');writes.push(name);approved=true;return consent();
    case 'kx_club_card_save_simple_v1': if(card||!approved||args.p_enrollment!==null||args.p_expected_revision!==0)throw Error('unexpected save');writes.push(name);card={card_id:id(100),revision:1,state:'active',name:'DEMO ALUMNO SIN CUENTA',club_name:branding.nombre,discipline:null,group:null,grade:null,expires_on:'2099-12-31',print_copy:true,portrait_persistent:false,portrait_local_allowed:photoGranted,logo_url:'/assets/urban-warriors-logo.png',branding_version:1,appearance_revision:1,template:{...template}};return {club_id:club,socio_id:socio,card,token:null,replayed:false};
    case 'kx_club_card_design_save_v1':card={...card,appearance_revision:card.appearance_revision+1,template:{...template,primary_color:args.p_primary_color,secondary_color:args.p_secondary_color}};return {club_id:club,socio_id:socio,revision:1,state:'active',card};
    default:throw Error('forbidden call '+name);
    }
   }
   function open(){controller?.dispose();state.session={id:user,scope:'club',rol:'direccion',active_club_role:'direccion',club_id:club,club:branding};client.session={access_token:'fixture-no-network',user:{id:user}};controller=mountClubCards(document.getElementById('mount'),{mode:'manager',rpc});}
   const nativeFetch=window.fetch;client.fresh=async()=>client.session;window.fetch=async(url,opts)=>{
    if(!String(url).endsWith('/functions/v1/club-card-portrait-v1'))return nativeFetch(url,opts);
    const x=JSON.parse(opts.body);if(x.club!==club||x.socio!==socio||x.card!==card?.card_id||x.revision!==1||!photoGranted)throw Error('wrong portrait scope');
    if(x.action==='read')return new Response(JSON.stringify({ok:true,id:photoId,photo:image,can_write:true}),{status:200});
    if(x.action==='save'){if(x.expected!==photoId||x.consent!==true||!x.jpeg)throw Error('stale photo');image=x.jpeg;photoId=id(200+ ++photoWrites);return new Response(JSON.stringify({ok:true,id:photoId}),{status:200});}
    throw Error('unexpected photo request');
   };
   window.qa={open,writes,calls,photoWrites:()=>photoWrites};open();
  });
  const click=a=>page.locator('[data-cc-action="'+a+'"]').first().click();
  const ready=selector=>page.waitForSelector(selector,{timeout:10000});
  const noOverflow=async()=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page overflow');assert.ok(await page.locator('#mount').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'module overflow');};
  await ready('[data-cc-action="member"]');await click('template');await ready('[data-cc-template]');await page.locator('[data-cc-preset="blue-white"]').click();await page.locator('[data-cc-template] [name=confirm]').check();await page.locator('[data-cc-template] button[type=submit]').click();await page.waitForFunction(()=>window.qa.writes.includes('kx_club_card_template_save_v1'));await ready('[data-cc-template-next]');assert.equal(await page.locator('[data-cc-template-next]').getByRole('button').innerText(),'Elegir alumno y emitir carnet');assert.equal(await page.locator('[data-cc-template-preview] .kxcc-watermark').count(),2);if(width===390)await page.locator('#mount').screenshot({path:path.join(captures,'roster-template-next-390.png')});await page.locator('[data-cc-template-next] button').click();await ready('[data-cc-action="member"]');assert.equal(await page.locator('[data-cc-action="member"]').first().innerText(),'Revisar autorización');await click('member');await ready('[data-cc-roster-documentary]');await noOverflow();assert.equal(await page.locator('[data-cc-consent-panel]').count(),0,'no duplicate generic consent prompt when exact physical document route is available');if(width===390)await page.locator('#mount').screenshot({path:path.join(captures,'roster-authority-390.png')});
  const form=page.locator('[data-cc-roster-documentary]'),submit=form.locator('button[type=submit]');
  assert.equal(await submit.isDisabled(),true);assert.equal(await form.locator('[name=private]').isChecked(),false);assert.equal(await form.locator('[name=print]').isChecked(),false);assert.equal(await form.locator('[name=documentRef]').getAttribute('type'),'hidden');
  await form.locator('[name=signedOn]').fill('2026-01-01');await form.locator('[name=private]').check();await form.locator('[name=print]').check();assert.equal(await submit.isDisabled(),false);
  assert.equal(await form.locator('[name=photo]').isChecked(),false);assert.equal(await form.locator('[name=printPhoto]').isDisabled(),true);
  if(width!==360){await form.locator('[name=photo]').check();await form.locator('[name=printPhoto]').check();}
  await submit.click();await ready('[data-cc-enrollment]');await ready('[data-cc-roster-next]');
  if(width===360||width===430){if(width===430)await page.getByText('La autorización del carnet consta registrada. No se pudo confirmar la autorización de fotografía; actualiza y revisa ese permiso antes de subirla.',{exact:true}).waitFor();await page.locator('details:has([data-cc-portrait-permission-form]) > summary').first().click();await ready('[data-cc-portrait-permission-form]');const pf=page.locator('[data-cc-portrait-permission-form]');assert.equal(await pf.locator('[type=submit]').isDisabled(),true);await pf.locator('[name=signedOn]').fill('2026-01-01');await pf.locator('[name=printPhoto]').check();await pf.locator('[name=confirmation]').check();await pf.locator('[type=submit]').click();}
  await ready('[data-cc-manager-photo]');assert.equal((await page.evaluate(()=>window.qa.writes)).filter(x=>x==='kx_club_card_roster_document_record_v1').length,1);assert.equal((await page.evaluate(()=>window.qa.writes)).filter(x=>x==='kx_club_card_roster_portrait_record_v1').length,1);assert.equal((await page.evaluate(()=>window.qa.calls)).filter(x=>x==='kx_club_card_enrollment_evidence_v1').length,0,'new signed enrollment gate remains off');if(width===390)await page.locator('#mount').screenshot({path:path.join(captures,'roster-photo-ready-390.png')});
  await ready('[data-cc-manager-photo]');await page.locator('[data-cc-manager-photo]').setInputFiles(path.join(root,'assets/demo-sport/directory-adult-1.png'));await ready('[data-cc-action="discard-photo"]');await page.locator('[data-cc-enrollment] button').click();await ready('.kxcc-portrait-photo img');await noOverflow();
  const first=await page.locator('.kxcc-portrait-photo img').getAttribute('src');assert.ok(first.startsWith('data:image/jpeg;base64,'));assert.equal(await page.evaluate(()=>window.qa.photoWrites()),1);
  await page.evaluate(()=>window.qa.open());await ready('[data-cc-action="member"]');await click('member');await ready('.kxcc-portrait-photo img');assert.equal(await page.locator('.kxcc-portrait-photo img').getAttribute('src'),first);
  await ready('[data-cc-manager-photo]');await page.locator('[data-cc-manager-photo]').setInputFiles(path.join(root,'assets/demo-sport/directory-adult-2.png'));await ready('[data-cc-action="discard-photo"]');await click('save-individual');await page.waitForFunction(()=>window.qa.photoWrites()===2);await ready('.kxcc-portrait-photo img');await page.waitForFunction(first=>document.querySelector('.kxcc-portrait-photo img')?.src!==first,first);const replacement=await page.locator('.kxcc-portrait-photo img').getAttribute('src');assert.notEqual(first,replacement);
  await click('refresh');await ready('.kxcc-portrait-photo img');assert.equal(await page.locator('.kxcc-portrait-photo img').getAttribute('src'),replacement);
  assert.equal(await page.locator('[data-cc-action="print-rotate"]').count(),0);assert.equal(await page.locator('.kxcc-qr svg').count(),0);assert.equal(await page.locator('[data-cc-plain-photo]').isChecked(),true);await noOverflow();
  assert.equal(external,0);await page.screenshot({path:path.join(captures,'roster-photo-'+width+'.png'),fullPage:true});await page.close();console.log('PASS '+width+' roster photo document + save, reopen, replace (mock Edge transport)');
 }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
