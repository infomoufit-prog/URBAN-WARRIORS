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
  // The actual management entrance fits each viewport and disappears outside
  // the management context. Closed flags give an actionable explanation, not a CTA.
  const entryState=await page.evaluate(async()=>{
   const {clubCardManagerEntryHtml}=await import('/js/ui/club-card-entry.js');
   const caps=window.UW_CONFIG.release.backendCapabilities,root=document.getElementById('mount');
   const manager={id:'00000000-0000-4000-8000-000000000003',rol:'direccion',club_id:'00000000-0000-4000-8000-000000000001'};
   caps.privateClubCards=false;caps.privateClubCardWithdrawals=false;
   root.innerHTML=clubCardManagerEntryHtml(manager);
   const disabled=root.querySelectorAll('#club-private-card').length===0&&root.textContent.includes('Activación pendiente')&&root.textContent.includes('Soporte KOMBAX')&&document.documentElement.scrollWidth<=innerWidth;
   caps.privateClubCards=true;caps.privateClubCardWithdrawals=true;
   root.innerHTML=clubCardManagerEntryHtml(manager);
   const active=root.querySelectorAll('#club-private-card').length===1&&!root.textContent.includes('Soporte KOMBAX')&&document.documentElement.scrollWidth<=innerWidth;
   const denied=clubCardManagerEntryHtml({...manager,rol:'alumno'})===''&&clubCardManagerEntryHtml({...manager,support_mode:true})==='';
   root.replaceChildren();
   return {disabled,active,denied};
  });
  assert.deepEqual(entryState,{disabled:true,active:true,denied:true});
  await page.evaluate(async()=>{
   window.UW_CONFIG.release.backendCapabilities.privateClubCards=true;window.UW_CONFIG.release.backendCapabilities.privateClubCardLocalPortrait=true;window.UW_CONFIG.release.backendCapabilities.privateClubCardWithdrawals=true;
   const {state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{mountClubCards,mountClubCardOwner,mountClubCardWithdrawals,clubCardAuthenticatedRpc}=await import('/js/ui/club-card.js');
   const {accountContextChanged}=await import('/js/core/account-context.js');
   const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),socio=id(2),user=id(3),other=id(4),guardianRequest=id(5),enrollment=id(6);
   const branding={id:club,nombre:'DEMO URBAN WARRIORS · NO VÁLIDO',logo_url:'/assets/urban-warriors-logo.png'};
   let template={club_id:club,revision:0,style:'diagonal',primary_color:'#e92d4e',secondary_color:'#d9af66',rules:'Respeta las normas del club. Uso exclusivo interno.'},revision=0,card=null,consentState='missing',consentVersion=0,printConsent=false,portraitConsent=false,guardianState='missing',guardianRevision=0,token=null,mode='manager',controller=null;
   const rpcCalls=[],writes=[];let documentEnabled=false,documentSource='holder_online',documentArgs=null,deniedCheck=false,deniedPortrait=false,cross=false,wait=null,eligibility='ready';
   function consent(){return {club_id:club,socio_id:socio,state:consentState,version:consentVersion,can_consent:mode==='portal'&&(state.session.rol==='alumno'||guardianState==='verified'),can_manage:mode==='manager',authorization_source:documentSource,can_record_document:documentEnabled&&mode==='manager'&&consentVersion===0,documentary_policy:'club-card-documentary-attestation-20220-v1',documentary_policy_text:'fixture specific authorization',print_copy:printConsent,expires_on:'2099-12-31',policy_version:'club-card-v1',policy_text:'Finalidad interna. No se publica. Retirada disponible. Texto exacto del servidor.',portrait_persistent:false,portrait_local_allowed:portraitConsent,portrait_policy_version:'club-card-portrait-local-20209-v1',portrait_policy_text:'Photo only in local printed holder copy; no storage.',enrollments:[{id:enrollment,discipline:'Kickboxing',group:'Competición',grade:'Nivel 3'}]};}
   const issue=()=>{revision++;token=revision.toString(16).padStart(64,'0');card={card_id:id(100+revision),revision,state:'active',name:'DEMO ALEX NORTE',club_name:branding.nombre,discipline:'Kickboxing',group:'Competición',grade:'Nivel 3',expires_on:'2099-12-31',print_copy:printConsent,portrait_persistent:false,portrait_local_allowed:portraitConsent,logo_url:'/assets/urban-warriors-logo.png',branding_version:1,template:{...template}};return {club_id:club,socio_id:socio,card:{...card},token:printConsent?token:null,replayed:false};};
   async function rpc(name,args){
    rpcCalls.push(name);if(Object.values(args).some(v=>typeof v==='string'&&v.startsWith('data:image/')))throw Error('photo leak');if(name==='kx_club_cards_list_v1'&&wait)await wait;
    if(args.p_club&&args.p_club!==club||args.p_socio&&args.p_socio!==socio)throw Error('wrong scope');
    switch(name){
    case 'kx_club_cards_list_v1':return {club_id:cross?other:club,total:1,items:[{socio_id:socio,name:'DEMO ALEX NORTE',state:card?.state||'missing',revision,consent_state:consentState,can_issue:consentState==='approved'&&eligibility==='ready',eligibility}]};
    case 'kx_club_card_template_v1':return {...template};
    case 'kx_club_card_template_save_v1':
     writes.push(name);if(args.p_expected_revision!==template.revision)throw Error('stale template');template={club_id:club,revision:template.revision+1,style:args.p_style,primary_color:args.p_primary_color,secondary_color:args.p_secondary_color,rules:args.p_rules};return {...template};
    case 'kx_club_card_consent_v1':if(eligibility!=='ready'&&mode==='manager')throw Error('blocked eligibility');if(mode==='portal'&&state.session.rol==='familia'&&guardianState!=='verified')throw Error('unverified guardian');return consent();
    case 'kx_club_card_documentary_record_v1':if(!documentEnabled||mode!=='manager'||consentVersion!==0||args.p_confirm!==true||args.p_private!==true||args.p_portrait&&!args.p_print||args.p_policy!=='club-card-documentary-attestation-20220-v1')throw Error('deny');documentArgs=args;writes.push(name);documentSource='club_document';consentState='approved';consentVersion=1;printConsent=args.p_print;portraitConsent=args.p_portrait;return consent();
    case 'kx_club_card_mine_v1':
     if(eligibility!=='ready'&&mode==='manager')throw Error('blocked eligibility');if(mode==='portal'&&state.session.rol==='familia'&&guardianState!=='verified')throw Error('unverified guardian');return {club_id:club,socio_id:socio,revision,state:card?.state||'missing',card:card?.state==='active'?{...card}:null};
    case 'kx_club_card_issue_v1':case 'kx_club_card_issue_v2':case 'kx_club_card_save_simple_v1':
     writes.push(name);if(mode!=='manager'||args.p_expected_revision!==revision||args.p_template_revision!==template.revision||args.p_enrollment!==enrollment||(revision>0&&!args.p_confirm_rotation)||consentState!=='approved')throw Error('deny');{const r=issue();if(name.endsWith('_v2')||name.endsWith('simple_v1')){card.template={...card.template,primary_color:args.p_primary_color,secondary_color:args.p_secondary_color};card.appearance_revision=1;r.card={...card};}if(name.endsWith('simple_v1')){token=null;r.token=null;}return r;}
    case 'kx_club_card_design_save_v1':
     writes.push(name);if(mode!=='manager'||card?.card_id!==args.p_card||card.revision!==args.p_revision||(card.appearance_revision||0)!==args.p_expected_appearance_revision)throw Error('deny');card.template={...card.template,primary_color:args.p_primary_color,secondary_color:args.p_secondary_color};card.appearance_revision=(card.appearance_revision||0)+1;return {club_id:club,socio_id:socio,state:'active',revision,card:{...card}};
    case 'kx_club_card_print_rotate_v1':
     writes.push(name);if(!card||card.state!=='active'||args.p_expected_revision!==revision||args.p_confirm_rotation!==true||!printConsent)throw Error('deny');return issue();
    case 'kx_club_card_print_check_v1':
     return !deniedCheck&&args.p_token===token&&args.p_card===card?.card_id&&args.p_revision===revision&&card.state==='active'&&printConsent?{valid:true,club_id:club,socio_id:socio,revision,portrait_local_allowed:portraitConsent&&!deniedPortrait}:{valid:false,portrait_local_allowed:false};
    case 'kx_club_card_verify_v1':
     return mode==='manager'&&args.p_token===token&&card?.state==='active'?{valid:true,club_id:club,revision,state:'active',expires_on:'2099-12-31'}:{valid:false,state:'unavailable'};
    case 'kx_club_card_revoke_v1':
     writes.push(name);if(args.p_confirm!==true||args.p_expected_revision!==revision)throw Error('deny');card.state='revoked';token=null;return {club_id:club,socio_id:socio,state:'revoked',revision};
    case 'kx_club_card_guardian_status_v1':return {club_id:club,socio_id:socio,state:guardianState,request_id:guardianState==='missing'?null:guardianRequest,revision:guardianRevision};
    case 'kx_club_card_guardian_request_v1':writes.push(name);guardianState='pending';guardianRevision=1;return {request_id:guardianRequest,state:'pending',revision:1};
    case 'kx_club_card_guardian_queue_v1':return {items:[{club_id:club,socio_id:socio,request_id:guardianRequest,state:guardianState,revision:guardianRevision}],total:1};
    case 'kx_club_card_guardian_review_v1':writes.push(name);if(mode!=='owner'||args.p_confirm!==true||args.p_expected_revision!==guardianRevision||args.p_request_id!==guardianRequest||args.p_decision!=='approve'||!args.p_evidence_ref||!args.p_expires_on)throw Error('deny');guardianState='verified';guardianRevision++;return {request_id:guardianRequest,state:'verified',revision:guardianRevision};
    case 'kx_club_card_consent_decide_v1':case 'kx_club_card_consent_decide_v2':writes.push(name);if(mode!=='portal'||args.p_expected_version!==consentVersion||args.p_policy_version!=='club-card-v1')throw Error('deny');consentVersion++;consentState=args.p_approved?'approved':'denied';printConsent=args.p_print_copy;portraitConsent=name.endsWith('_v2')&&args.p_portrait_local===true&&args.p_portrait_policy_version==='club-card-portrait-local-20209-v1'&&printConsent;if(name.endsWith('_v2')&&!portraitConsent)throw Error('wrong portrait scope');return consent();
    case 'kx_club_card_my_withdrawals_v1':return {items:[{club_id:club,socio_id:socio,version:consentVersion,state:consentState,expires_on:'2099-12-31'}],total:1};
    case 'kx_club_card_consent_withdraw_v1':writes.push(name);if(args.p_expected_version!==consentVersion)throw Error('stale');consentState='revoked';if(card)card.state='revoked';token=null;return {club_id:club,socio_id:socio,state:'revoked',version:consentVersion};
    default:throw Error('Unexpected '+name);
    }
   }
   function open(which,roleName='direccion',holderPrivacy=false){
    controller?.dispose();mode=which;state.selectedSocioId=which==='portal'?socio:null;
    const owner=which==='owner',global=owner||which==='withdrawal';
    state.session={id:user,scope:owner?'platform-admin':'kombax',rol:global?'kombax':roleName,active_club_role:global?null:roleName,club_id:global?null:club,club:global?null:branding,platform_admin:owner,platform_level:owner?'owner':null};
    client.session={access_token:'fixture-no-network',user:{id:user}};
    const root=document.getElementById('mount');
    controller=owner?mountClubCardOwner(root,{rpc}):which==='withdrawal'?mountClubCardWithdrawals(root,{rpc}):mountClubCards(root,{mode:which,socio:which==='portal'?socio:null,rpc,holderPrivacy});
    return Boolean(controller);
   }
   window.qa={open,writes,rpcCalls,setDocumentEnabled:x=>{documentEnabled=x;},documentArgs:()=>documentArgs,setEligibility:x=>{eligibility=x;},getToken:()=>token,denyPrint:()=>{deniedCheck=true;},allowPrint:()=>{deniedCheck=false;},denyPortrait:()=>{deniedPortrait=true;},allowPortrait:()=>{deniedPortrait=false;},setCross:x=>{cross=x;},clearConsent:()=>{consentState='missing';consentVersion=0;printConsent=false;portraitConsent=false;},setNoPrint:()=>{printConsent=false;},setCardForPrint:()=>{consentState='approved';printConsent=true;issue();},newDelay:()=>{let resolve;wait=new Promise(r=>resolve=r);return window.qa.finishDelay=()=>{wait=null;resolve();};},switchAccount:()=>{state.session={...state.session,id:other};client.session={...client.session,user:{id:other}};window.dispatchEvent(new CustomEvent(accountContextChanged));}};
   window.qa.testTransport=async()=>{const savedFresh=client.fresh,savedFetch=window.fetch;let sent=0,request=null,rejected=false;try{
    client.fresh=async()=>client.session;window.fetch=async(url,options)=>{sent++;request={url,cache:options.cache,method:options.method,credentials:options.credentials,auth:options.headers.Authorization};return new Response('{"ok":true}',{status:200,headers:{'Content-Type':'application/json'}});};
    await clubCardAuthenticatedRpc('kx_club_card_mine_v1',{p_club:club,p_socio:socio});
    client.fresh=async()=>{state.session={...state.session,id:other};client.session={...client.session,user:{id:other}};};
    try{await clubCardAuthenticatedRpc('kx_club_card_issue_v1',{p_club:club,p_socio:socio});}catch{rejected=true;}
    return {sent,request,rejected};
   }finally{client.fresh=savedFresh;window.fetch=savedFetch;open('manager');}};
   open('manager');
  });
  const click=a=>page.locator('[data-cc-action="'+a+'"]').first().click();
  const confirm=()=>page.locator('[data-cc-confirm]').check().then(()=>click('confirmed'));
  const ready=selector=>page.waitForSelector(selector,{timeout:10000});
  const noOverflow=async()=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page overflow');assert.ok(await page.locator('#mount').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'module overflow');};

  await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-action="refresh"]');assert.equal(await page.locator('[data-cc-documentary]').count(),0);
  await page.evaluate(()=>{window.qa.setDocumentEnabled(true);window.qa.open('portal','alumno');});await ready('[data-cc-student-card]');assert.equal(await page.locator('[data-cc-view] input,[data-cc-documentary],[data-cc-action="allow"]').count(),0);await page.evaluate(()=>window.qa.open('portal','alumno',true));await ready('[data-cc-action="allow"]');assert.equal(await page.locator('[data-cc-documentary]').count(),0);
  await page.evaluate(()=>window.qa.open('manager'));await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-documentary]');await noOverflow();
  const form=page.locator('[data-cc-documentary]'),submit=form.locator('button[type="submit"]');
  assert.equal(await submit.isDisabled(),true);assert.equal(await form.locator('[name=private]').isChecked(),false);assert.equal(await form.locator('[name=print]').isChecked(),false);assert.equal(await form.locator('[name=portrait]').isDisabled(),true);
  assert.equal(await form.locator('[name=documentRef]').getAttribute('type'),'hidden');const generated=await form.locator('[name=documentRef]').inputValue();assert.match(generated,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);assert.equal(await submit.isDisabled(),true);assert.equal(await page.evaluate(()=>window.qa.writes.filter(x=>x==='kx_club_card_documentary_record_v1').length),0);assert.equal(await form.locator('[name=private]').isChecked(),false);await form.locator('[name=signedOn]').fill('2026-01-01');await form.locator('[name=private]').check();await form.locator('[name=print]').check();await form.locator('[name=portrait]').check();
  await form.locator('[name=confirmation]').check();assert.equal(await submit.isDisabled(),false);await form.locator('[name=print]').uncheck();assert.equal(await form.locator('[name=portrait]').isChecked(),false);assert.equal(await submit.isDisabled(),true);
  await form.locator('[name=print]').check();await form.locator('[name=portrait]').check();await form.locator('[name=confirmation]').check();assert.equal(await submit.isDisabled(),false);await submit.click();await ready('[data-cc-enrollment]');assert.equal(await form.count(),0);assert.match(await page.locator('[data-cc-view]').textContent(),/Autorización documental registrada/);await noOverflow();
  const args=await page.evaluate(()=>window.qa.documentArgs());assert.equal(args.p_document_ref,generated);assert.equal(args.p_signed_on,'2026-01-01');assert.equal(args.p_confirm,true);assert.equal(args.p_print,true);assert.equal(args.p_portrait,true);assert.equal(args.p_private,true);assert.equal(args.p_club,id(1));assert.equal(args.p_socio,id(2));
  assert.equal(await page.evaluate(()=>window.qa.writes.filter(x=>x==='kx_club_card_documentary_record_v1').length),1);
  assert.equal(await page.locator('input[type=file]').count(),0);await page.locator('[data-cc-enrollment] details summary').click();await page.locator('[data-cc-enrollment] select').selectOption(id(6));await page.locator('[data-cc-enrollment] button').click();await ready('[data-cc-photo]');await noOverflow();
  await page.evaluate(()=>window.qa.open('portal','alumno',true));await ready('[data-cc-action="withdraw"]');assert.equal(await page.locator('[data-cc-documentary]').count(),0);assert.match(await page.locator('[data-cc-view]').textContent(),/No es una aceptación digital del titular/);
  assert.equal(external,0);await page.close();console.log('PASS '+width+' exact manager documentary form, unchecked optional scope, no duplicate, photo enabled with explicit scope, holder withdrawal');
 }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
