const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),captures=process.env.KX_CLUB_CARD_CAPTURES?path.resolve(process.env.KX_CLUB_CARD_CAPTURES):fs.mkdtempSync(path.join(require('node:os').tmpdir(),'kx-club-card-'));
const styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
 fs.mkdirSync(captures,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage',...JSON.parse(process.env.KOMBAX_CHROMIUM_ARGS||'[]')]});
 try{
 for(const width of (process.env.KX_CLUB_CARD_WIDTHS?process.env.KX_CLUB_CARD_WIDTHS.split(',').map(Number):[360,390,430,768,1280])){
  const page=await browser.newPage({viewport:{width,height:1170},locale:'es-ES',serviceWorkers:'block'});let external=0;
  await page.context().addInitScript(()=>{window.print=()=>{window.__printed=true;document.documentElement?.setAttribute('data-qa-printed','true');};});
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
   let template={club_id:club,revision:0,style:'diagonal',primary_color:'#e92d4e',secondary_color:'#d9af66',rules:'Respeta las normas del club. Uso exclusivo interno.'},revision=0,card=null,consentState='approved',consentVersion=1,printConsent=true,portraitConsent=false,guardianState='missing',guardianRevision=0,token=null,mode='manager',controller=null;
   const rpcCalls=[],writes=[];let deniedCheck=false,deniedPortrait=false,cross=false,wait=null,eligibility='ready',portraitAuthorization='unavailable',portraitStorageEnabled=true,portraitHealth=true,clearPersistentMock=()=>{};
   function consent(){return {club_id:club,socio_id:socio,state:consentState,version:consentVersion,can_consent:mode==='portal'&&(state.session.rol==='alumno'||guardianState==='verified'),can_manage:mode==='manager',print_copy:printConsent,expires_on:'2099-12-31',policy_version:'club-card-v1',policy_text:'Finalidad interna. No se publica. Retirada disponible. Texto exacto del servidor.',portrait_persistent:false,portrait_local_allowed:portraitConsent,portrait_policy_version:'club-card-portrait-local-20209-v1',portrait_policy_text:'Photo only in local printed holder copy; no storage.',enrollments:[{id:enrollment,discipline:'Kickboxing',group:'Competición',grade:'Nivel 3'}]};}
   const issue=()=>{revision++;token=String(revision).repeat(64);card={card_id:id(100+revision),revision,state:'active',name:'DEMO ALEX NORTE',club_name:branding.nombre,discipline:'Kickboxing',group:'Competición',grade:'Nivel 3',expires_on:'2099-12-31',print_copy:printConsent,portrait_persistent:false,portrait_local_allowed:portraitConsent,logo_url:'/assets/urban-warriors-logo.png',branding_version:1,template:{...template}};return {club_id:club,socio_id:socio,card:{...card},token:printConsent?token:null,replayed:false};};
   async function rpc(name,args){
    rpcCalls.push(name);if(Object.values(args).some(v=>typeof v==='string'&&v.startsWith('data:image/')))throw Error('photo leak');if(name==='kx_club_cards_list_v1'&&wait)await wait;
    if(args.p_club&&args.p_club!==club||args.p_socio&&args.p_socio!==socio)throw Error('wrong scope');
    switch(name){
    case 'kx_club_cards_list_v1':return {club_id:cross?other:club,total:1,items:[{socio_id:socio,name:'DEMO ALEX NORTE',state:card?.state||'missing',revision,consent_state:consentState,can_issue:consentState==='approved'&&eligibility==='ready',eligibility}]};
    case 'kx_club_card_template_v1':return {...template};
    case 'kx_club_card_template_save_v1':
     writes.push(name);if(args.p_expected_revision!==template.revision)throw Error('stale template');template={club_id:club,revision:template.revision+1,style:args.p_style,primary_color:args.p_primary_color,secondary_color:args.p_secondary_color,rules:args.p_rules};return {...template};
    case 'kx_club_card_consent_v1':if(eligibility!=='ready'&&mode==='manager')throw Error('blocked eligibility');if(mode==='portal'&&state.session.rol==='familia'&&guardianState!=='verified')throw Error('unverified guardian');return consent();
    case 'kx_club_card_portrait_availability_v2':return {club_id:club,socio_id:socio,storage_enabled:portraitStorageEnabled,uploads_ready:portraitStorageEnabled&&portraitHealth,can_remove:mode==='portal'||mode==='manager'&&portraitAuthorization==='approved'};
    case 'kx_club_card_portrait_permission_status_v2':if(portraitAuthorization==='unavailable')throw Error('not installed');return {club_id:club,socio_id:socio,consent_version:consentVersion,approved:portraitAuthorization==='approved',can_record:portraitAuthorization==='missing'||portraitAuthorization==='revoked'&&mode==='portal',can_revoke:portraitAuthorization==='approved'&&mode==='portal'};
    case 'kx_club_card_portrait_permission_record_v2':
     if(args.p_expected_version!==consentVersion||args.p_policy!=='club-card-persistent-manager-v2'||args.p_confirm!==true||mode==='manager'&&(!args.p_document_ref||!args.p_signed_on||portraitAuthorization!=='missing'))throw Error('denied');portraitAuthorization='approved';writes.push(name);return {club_id:club,socio_id:socio,consent_version:consentVersion,approved:true,can_record:false,can_revoke:mode==='portal'};
    case 'kx_club_card_portrait_permission_revoke_v2':if(mode!=='portal'||portraitAuthorization!=='approved'||args.p_expected_version!==consentVersion)throw Error('denied');portraitAuthorization='revoked';clearPersistentMock();writes.push(name);return true;
    case 'kx_club_card_mine_v1':
     if(eligibility!=='ready'&&mode==='manager')throw Error('blocked eligibility');if(mode==='portal'&&state.session.rol==='familia'&&guardianState!=='verified')throw Error('unverified guardian');return {club_id:club,socio_id:socio,revision,state:card?.state||'missing',card:card?.state==='active'?{...card}:null};
    case 'kx_club_card_issue_v1':case 'kx_club_card_issue_v2':
     writes.push(name);if(mode!=='manager'||args.p_expected_revision!==revision||args.p_template_revision!==template.revision||args.p_enrollment!==enrollment||(revision>0&&!args.p_confirm_rotation)||consentState!=='approved')throw Error('deny');{const r=issue();if(name.endsWith('_v2')){card.template={...card.template,primary_color:args.p_primary_color,secondary_color:args.p_secondary_color};card.appearance_revision=1;r.card={...card};}return r;}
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
   function open(which,roleName='direccion'){
    controller?.dispose();mode=which;state.selectedSocioId=which==='portal'?socio:null;
    const owner=which==='owner',global=owner||which==='withdrawal';
    state.session={id:user,scope:owner?'platform-admin':'kombax',rol:global?'kombax':roleName,active_club_role:global?null:roleName,club_id:global?null:club,club:global?null:branding,platform_admin:owner,platform_level:owner?'owner':null};
    client.session={access_token:'fixture-no-network',user:{id:user}};
    const root=document.getElementById('mount');
    controller=owner?mountClubCardOwner(root,{rpc}):which==='withdrawal'?mountClubCardWithdrawals(root,{rpc}):mountClubCards(root,{mode:which,socio:which==='portal'?socio:null,rpc});
    return Boolean(controller);
   }
   window.qa={open,writes,rpcCalls,setEligibility:x=>{eligibility=x;},getToken:()=>token,denyPrint:()=>{deniedCheck=true;},allowPrint:()=>{deniedCheck=false;},denyPortrait:()=>{deniedPortrait=true;},allowPortrait:()=>{deniedPortrait=false;},setCross:x=>{cross=x;},clearConsent:()=>{consentState='missing';consentVersion=0;printConsent=false;portraitConsent=false;},setNoPrint:()=>{printConsent=false;},setCardForPrint:()=>{consentState='approved';printConsent=true;issue();},newDelay:()=>{let resolve;wait=new Promise(r=>resolve=r);return window.qa.finishDelay=()=>{wait=null;resolve();};},switchAccount:()=>{state.session={...state.session,id:other};client.session={...client.session,user:{id:other}};window.dispatchEvent(new CustomEvent(accountContextChanged));}};
   window.qa.enablePersistentFixture=()=>{
    const savedFresh=client.fresh,savedFetch=window.fetch;let image=null,photoId=null,photoWrites=0;clearPersistentMock=()=>{image=null;photoId=null;};
    window.UW_CONFIG.release.backendCapabilities.privateClubCardPersistentPortrait=true;
    consentState='approved';printConsent=true;portraitConsent=false;issue();
    client.fresh=async()=>client.session;
    window.fetch=async(url,options)=>{
     if(String(url)!==client.url+'/functions/v1/club-card-portrait-v1')return savedFetch(url,options);
     const args=JSON.parse(options.body),answer=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
     if(args.club!==club||args.socio!==socio||options.cache!=='no-store'||options.credentials!=='omit'||state.session.id!==user)return answer({ok:false},403);
     if(args.action==='read'){
      if(args.card!==card.card_id||args.revision!==revision)return answer({ok:false},409);
      return answer({ok:true,id:photoId,photo:image,can_write:portraitStorageEnabled&&portraitHealth&&(mode==='portal'||mode==='manager'&&portraitAuthorization==='approved')});
     }
     if((mode!=='portal'&&!(mode==='manager'&&portraitAuthorization==='approved'))||args.expected!==photoId)return answer({ok:false},403);
     if(args.action==='save'&&portraitStorageEnabled&&portraitHealth&&args.card===card.card_id&&args.revision===revision&&args.consent===true&&args.consentVersion==='club-card-persistent-portrait-v1'){
      photoWrites++;image=args.jpeg;photoId=id(777+photoWrites);return answer({ok:true,id:photoId});
     }
     if(args.action==='remove'){photoWrites++;image=null;photoId=null;return answer({ok:true,id:null});}
     return answer({ok:false},400);
    };
    window.qa.persistentWrites=()=>photoWrites;
    window.qa.setPersistentAvailability=(active,healthy)=>{portraitStorageEnabled=active;portraitHealth=healthy;};
    window.qa.startManagerPhotoFixture=()=>{portraitAuthorization='missing';consentState='approved';printConsent=true;portraitConsent=true;issue();open('manager');};
    window.qa.finishPersistentFixture=()=>{controller?.dispose();client.fresh=savedFresh;window.fetch=savedFetch;window.UW_CONFIG.release.backendCapabilities.privateClubCardPersistentPortrait=false;};
    open('portal','alumno');
   };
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
  const transport=await page.evaluate(()=>window.qa.testTransport());assert.equal(transport.sent,1);assert.equal(transport.rejected,true);assert.ok(transport.request.url.endsWith('/rest/v1/rpc/kx_club_card_mine_v1'));assert.equal(transport.request.method,'POST');assert.equal(transport.request.cache,'no-store');assert.equal(transport.request.credentials,'omit');assert.equal(transport.request.auth,'Bearer fixture-no-network');
  await ready('[data-cc-action="member"]');await noOverflow();
  assert.equal(await page.locator('.kxcc-nav [data-cc-action="verify"]').count(),0);
  assert.equal(await page.locator('.kxcc-qr-secondary').evaluate(e=>e.open),false);
  await page.locator('.kxcc-qr-secondary summary').click();await click('verify');await ready('[data-cc-verify]');assert.equal(await page.locator('[data-cc-template]').count(),0);await click('list');await ready('[data-cc-action="member"]');
  await page.evaluate(()=>{window.qa.setEligibility('access_required');window.qa.open('manager');});await ready('.kxcc-flow-blocker');
  assert.match(await page.locator('.kxcc-flow-blocker').textContent(),/Activa primero/);await click('member');await ready('[data-cc-action="refresh"]');assert.match(await page.locator('[data-cc-view]').textContent(),/Activa primero/);
  assert.equal(await page.locator('[data-cc-enrollment]').count(),0);assert.equal(await page.locator('[data-cc-verify]').count(),0);assert.equal(await page.locator('[data-cc-msg]').textContent(),'');
  if(width===390)await page.screenshot({path:path.join(captures,'DEMO-requisito-vinculacion-390.png'),fullPage:true});
  await page.evaluate(()=>{window.qa.setEligibility('ready');window.qa.open('manager');});await ready('[data-cc-action="member"]');
  if(width===390)await page.screenshot({path:path.join(captures,'DEMO-crear-carnets-390.png'),fullPage:true});
  await click('template');await ready('[data-cc-template]');assert.equal(await page.locator('.kxcc-watermark').count(),2);assert.equal(await page.locator('[data-cc-template] button[type=submit]').isDisabled(),true);assert.equal(await page.locator('[data-cc-combined-palettes]').evaluate(e=>e.open),true);assert.equal(await page.locator('[data-cc-preset="mono-white"]').isVisible(),true);assert.equal(await page.locator('[data-cc-preset="blue-white"]').isVisible(),true);
  await page.locator('[data-cc-template] select').selectOption('classic');assert.equal(await page.locator('[data-cc-template-preview] [data-style=classic]').count(),2);await page.locator('[data-cc-template] select').selectOption('diagonal');await page.locator('[data-cc-template] textarea').fill('Respeta el club. Uso interno.');
  const paletteOptions=[['petrol','#127a73','#c4d5df'],['night','#193b86','#18c8e5'],['burgundy','#8c2447','#d3ad69'],['obsidian','#161c28','#b87333'],['violet','#6d3fa3','#d8d5e4'],['scarlet','#b01d36','#495364'],['emerald','#11814e','#d8b94a'],['glacier','#a4d9f5','#006c78'],['blue-white','#1d4ed8','#ffffff'],['red-black','#c80d2b','#000000'],['white-tonal','#ffffff','#e1e8f0'],['mono-black','#000000','#000000'],['mono-white','#ffffff','#ffffff']];
  const backgrounds=new Set();
  const paletteActual=async(primary,secondary,target='[data-cc-template-preview] .kxcc-face',scope=page)=>{
   const results=await scope.locator(target).evaluateAll((els,expected)=>els.map(el=>{const s=getComputedStyle(el),hexToRgb=h=>'rgb('+h.slice(1).match(/../g).map(x=>parseInt(x,16)).join(', ')+')';const a=s.getPropertyValue('--cc-bg-primary').trim(),b=s.getPropertyValue('--cc-bg-secondary').trim();return {background:s.backgroundImage,rawA:s.getPropertyValue('--cc-primary').trim(),rawB:s.getPropertyValue('--cc-secondary').trim(),both:s.backgroundImage.includes(hexToRgb(a))&&s.backgroundImage.includes(hexToRgb(b)),a,b};}),[primary,secondary]);
   assert.equal(results.length,2);for(const r of results){assert.equal(r.rawA,primary);assert.equal(r.rawB,secondary);assert.equal(r.both,true);}return results.map(r=>r.a+'|'+r.b).join(';');
  };
  const checkCardContrast=async(scope=page,target='.kxcc-face')=>{
   const out=await scope.locator(target).evaluateAll(els=>{const hex=color=>{const m=color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);return m?'#'+m.slice(1,4).map(n=>Number(n).toString(16).padStart(2,'0')).join(''):color;};const lum=h=>h.slice(1).match(/../g).reduce((sum,v,i)=>{const c=parseInt(v,16)/255;return sum+(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]},0);const ratio=(a,b)=>{const vals=[lum(a),lum(b)].sort((x,y)=>y-x);return (vals[0]+.05)/(vals[1]+.05);};
    return els.map(el=>{const cs=getComputedStyle(el),light=el.dataset.tone==='light',panel=cs.getPropertyValue('--cc-panel').trim(),ink=cs.getPropertyValue('--cc-ink').trim(),muted=cs.getPropertyValue('--cc-muted').trim();const textSelectors=['.kxcc-top','.kxcc-clubmark strong','.kxcc-holder>div:last-child','.kxcc-fields>div','.kxcc-bottom','.kxcc-back>.kxcc-label','.kxcc-back p','.kxcc-rules'];const text=[...el.querySelectorAll(textSelectors.join(','))].filter(x=>x.textContent.trim());const surfaces=light?text.every(x=>{const style=getComputedStyle(x);return hex(style.backgroundColor)===panel&&ratio(hex(style.color),panel)>=4.5;}):['--cc-bg-primary','--cc-bg-secondary','--cc-deep','--cc-panel','--cc-band-primary','--cc-band-secondary'].every(k=>ratio(muted,cs.getPropertyValue(k).trim())>=4.5);const qr=el.querySelector('.kxcc-qr');const qrWhite=!qr||getComputedStyle(qr).backgroundColor==='rgb(255, 255, 255)';const foot=el.querySelector('.kxcc-bottom')?.getBoundingClientRect(),box=el.getBoundingClientRect();const name=el.querySelector('.kxcc-clubmark strong'),next=el.querySelector('.kxcc-holder')||el.querySelector('.kxcc-back>.kxcc-label');const nameBox=name?.getBoundingClientRect(),nextBox=next?.getBoundingClientRect();const nameVisible=!name||name.scrollHeight<=name.clientHeight+2&&(!nextBox||nameBox.bottom<=nextBox.top+1);return {light,surfaces,qrWhite,ink:ratio(ink,panel),muted:ratio(muted,panel),footVisible:!foot||foot.bottom<=box.bottom+1,nameVisible};});
   });assert.equal(out.length,2);for(const r of out){assert.ok(r.surfaces,'actual card text surface contrast '+JSON.stringify(r));assert.ok(r.qrWhite);assert.ok(r.ink>=4.5&&r.muted>=4.5);assert.ok(r.footVisible);assert.ok(r.nameVisible,'club name fully visible above holder/verification');}
  };
  const choosePreset=async preset=>{const group=page.locator('[data-cc-combined-palettes]');if(!preset.startsWith('mono-')&&!await group.evaluate(e=>e.open))await group.locator('summary').click();await page.locator('[data-cc-preset="'+preset+'"]').click();assert.equal(await group.evaluate(e=>e.open),false);};
  const saveTemplate=async()=>{await page.locator('[data-cc-template] [name=confirm]').check();await page.locator('[data-cc-template] button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('[data-cc-msg]').textContent.includes('registrado'));await ready('[data-cc-template]');};
  // Every preset is a real two-color preview and a confirmed persisted template.
  for(const [preset,primary,secondary] of paletteOptions){const before=(await page.evaluate(()=>window.qa.writes)).length;await page.locator('[data-cc-template] [name=confirm]').check();await choosePreset(preset);assert.equal(await page.locator('[data-cc-template] [name=confirm]').isChecked(),false);assert.equal(await page.locator('[data-cc-template] button[type=submit]').isDisabled(),true);assert.equal((await page.evaluate(()=>window.qa.writes)).length,before);assert.equal(await page.locator('[data-cc-preset="'+preset+'"]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('[name=primary]').inputValue(),primary);assert.equal(await page.locator('[name=secondary]').inputValue(),secondary);backgrounds.add(await paletteActual(primary,secondary));await checkCardContrast(page,'[data-cc-template-preview] .kxcc-face');await saveTemplate();assert.equal(await page.locator('[name=primary]').inputValue(),primary);assert.equal(await page.locator('[name=secondary]').inputValue(),secondary);assert.equal(await page.locator('[data-cc-preset="'+preset+'"]').getAttribute('aria-pressed'),'true');await noOverflow();if(width===1280)await page.locator('[data-cc-template]').screenshot({path:path.join(captures,'DEMO-paleta-'+preset+'.png')});if(width===390&&preset==='blue-white')await page.locator('[data-cc-template]').screenshot({path:path.join(captures,'DEMO-selector-compacto-390.png')});}
  assert.equal(backgrounds.size,13);
  // Custom extreme colors are accepted but tone-mapped for readable text, with no preset selected.
  await page.locator('[name=primary]').fill('#ffffff');await page.locator('[name=secondary]').fill('#000000');assert.equal(await page.locator('[data-cc-preset][aria-pressed=true]').count(),0);await paletteActual('#ffffff','#000000');await saveTemplate();assert.equal(await page.locator('[name=primary]').inputValue(),'#ffffff');assert.equal(await page.locator('[name=secondary]').inputValue(),'#000000');
  await checkCardContrast(page,'[data-cc-template-preview] .kxcc-face');
  const issuedPreset=width===390?'mono-white':width===1280?'mono-black':'petrol';const issuedColors=paletteOptions.find(p=>p[0]===issuedPreset).slice(1);
  await choosePreset(issuedPreset);await saveTemplate();await click('list');await ready('[data-cc-action="member"]');await click('template');await ready('[data-cc-template]');assert.equal(await page.locator('[name=primary]').inputValue(),issuedColors[0]);assert.equal(await page.locator('[name=secondary]').inputValue(),issuedColors[1]);await paletteActual(...issuedColors);

  await noOverflow();await click('list');await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-enrollment]');assert.equal(await page.locator('[data-cc-action="allow"]').count(),0);assert.equal(await page.locator('[data-cc-action="template"]').isVisible(),true);await click('template');await ready('[data-cc-template]');await page.getByText('Volver al carnet del alumno',{exact:true}).click();await ready('[data-cc-enrollment]');
  await page.locator('[data-cc-enrollment] select').selectOption(id(6));await page.locator('[data-cc-enrollment] button').click();
  assert.equal(await page.locator('[data-cc-action="confirmed"]').isDisabled(),true);assert.ok(!(await page.evaluate(()=>window.qa.writes)).includes('kx_club_card_issue_v2'));await confirm();
  await ready('[data-cc-action="print"]');assert.equal(await page.locator('[data-cc-individual-preset]').count(),13);const oldToken=await page.evaluate(()=>window.qa.getToken());await page.locator('[data-cc-individual-preset="mono-white"]').click();if(issuedPreset!=='mono-white'){assert.ok(await page.locator('[data-cc-action="print"]').isDisabled());await click('save-individual');await page.waitForFunction(()=>document.querySelector('[data-cc-action="save-individual"]').disabled&&!document.querySelector('[data-cc-action="print"]').disabled);assert.equal(await page.evaluate(()=>window.qa.getToken()),oldToken);await paletteActual('#ffffff','#ffffff','.kxcc-face');await page.locator('[data-cc-individual-reset]').click();await click('save-individual');await page.waitForFunction(()=>document.querySelector('[data-cc-action="save-individual"]').disabled&&!document.querySelector('[data-cc-action="print"]').disabled);}await paletteActual(...issuedColors,'.kxcc-face');await checkCardContrast(page);await noOverflow();assert.equal(await page.locator('.kxcc-qr svg').count(),1);assert.equal(await page.locator('.kxcc-watermark').count(),0);
  assert.ok(!(await page.content()).includes('DEMO ALEX NORTE'+'@'));assert.equal(await page.locator('input[type=file]').count(),0);assert.equal(await page.locator('[data-cc-action="photo-permission"]').isVisible(),true);await click('photo-permission');assert.equal(await page.locator('[data-cc-consent-panel]').evaluate(e=>e===document.activeElement),true);assert.match(await page.locator('[data-cc-view]').textContent(),/Mi perfil → Carnet privado del club/);
  if(width===390||width===1280){await page.screenshot({path:path.join(captures,'DEMO-club-card-'+width+'.png'),fullPage:true});}
  const [popup]=await Promise.all([page.waitForEvent('popup'),click('print')]);await popup.waitForSelector('.kxcc-face');await popup.waitForSelector('html[data-qa-printed=true]');
  const dimensions=await popup.locator('.kxcc-face').first().boundingBox();assert.ok(Math.abs(dimensions.width-54/25.4*96)<1&&Math.abs(dimensions.height-85.6/25.4*96)<1,'physical dimensions');
  await paletteActual(...issuedColors,'.kxcc-face',popup);await checkCardContrast(popup);assert.equal(await popup.locator('.kxcc-qr svg').count(),1);assert.ok((await popup.locator('.kxcc-face').first().textContent()).includes('DEMO ALEX NORTE'));assert.equal(await popup.locator('.kxcc-clubmark img').first().evaluate(img=>img.complete&&img.naturalWidth>0),true);
  if(width===390){
   const image=await popup.locator('.kxcc-qr').screenshot({path:path.join(captures,'DEMO-QR.png')});
   if(process.env.KOMBAX_JSQR_PATH&&process.env.KOMBAX_SHARP_PATH){const jsQR=require(process.env.KOMBAX_JSQR_PATH),sharp=require(process.env.KOMBAX_SHARP_PATH);const {data,info}=await sharp(image).ensureAlpha().raw().toBuffer({resolveWithObject:true});const decoded=jsQR(new Uint8ClampedArray(data),info.width,info.height);assert.equal(decoded?.data,await page.evaluate(()=>window.qa.getToken()));console.log('PASS independent QR decode (fixture token only)');}
   // Chromium PDF export emits afterprint; preserve the fixture window through the protocol
   // call only. Production closes after printing; restore immediately for stale-print test.
   await popup.evaluate(()=>{window.__originalClose=window.close.bind(window);window.close=()=>{window.__qaAfterPrint=true;};});
   await popup.pdf({path:path.join(captures,'DEMO-club-card-A4.pdf'),format:'A4',printBackground:true});
   await popup.evaluate(()=>{window.close=window.__originalClose;});
  }
  await page.evaluate(()=>window.qa.denyPrint());await Promise.all([popup.waitForEvent('close'),popup.locator('button').click().catch(error=>{if(!popup.isClosed())throw error;})]);
  await page.evaluate(()=>window.qa.allowPrint());await click('refresh');await ready('[data-cc-action="print-rotate"]');await click('list');await ready('[data-cc-action="member"]');await page.locator('.kxcc-qr-secondary summary').click();await click('verify');await ready('[data-cc-verify]');await page.context().grantPermissions(['clipboard-read','clipboard-write']);await page.evaluate(()=>navigator.clipboard.writeText(window.qa.getToken()));await page.locator('[data-cc-verify] input').focus();await page.keyboard.press('Control+V');assert.equal(await page.locator('[data-cc-verify] input').inputValue(),await page.evaluate(()=>window.qa.getToken()));await page.locator('[data-cc-verify] button').click();await page.evaluate(()=>navigator.clipboard.writeText(''));await page.waitForFunction(()=>document.querySelector('[data-cc-msg]').textContent.includes('vigente'));
  assert.equal(await page.locator('[data-cc-verify] input').inputValue(),'');
  await click('list');await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-action="revoke"]');assert.equal(await page.locator('[data-cc-action="print"]').count(),0);await click('revoke');await confirm();await page.waitForFunction(()=>document.querySelector('[data-cc-view]').textContent.includes('Revocado'));
  // Family role sees review only until Owner separately verifies; no holder/card leak while blocked.
  await page.evaluate(()=>{window.qa.clearConsent();window.qa.open('portal','familia');});await ready('[data-cc-action="guardian-request"]');assert.equal(await page.locator('[data-cc-action="allow"]').count(),0);assert.equal(await page.locator('.kxcc-face').count(),0);await click('guardian-request');await confirm();await page.waitForFunction(()=>document.querySelector('[data-cc-view]').textContent.includes('Pendiente'));
  await page.evaluate(()=>window.qa.open('owner'));await ready('[data-cc-action="review"][data-decision="approve"]');await page.locator('[data-cc-action="review"][data-decision="approve"]').click();await ready('[data-cc-review]');assert.equal(await page.locator('[data-cc-review] button[type=submit]').isDisabled(),true);await page.locator('[data-cc-review] input[name=evidence]').fill(id(9));await page.locator('[data-cc-review] input[name=expires]').fill('2027-01-15');await page.locator('[data-cc-review] input[name=confirm]').check();await page.locator('[data-cc-review] button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('[data-cc-view]').textContent.includes('Verificado'));
  await page.evaluate(()=>window.qa.open('portal','familia'));await ready('[data-cc-action="allow"]');assert.equal(await page.locator('[data-cc-action="allow"]').isDisabled(),true);assert.equal(await page.locator('[data-cc-print-consent]').isChecked(),false);await page.locator('[data-cc-policy]').check();assert.equal(await page.locator('[data-cc-portrait-consent]').isDisabled(),true);await page.locator('[data-cc-print-consent]').check();assert.equal(await page.locator('[data-cc-portrait-consent]').isChecked(),false);await page.locator('[data-cc-portrait-consent]').check();await page.locator('[data-cc-print-consent]').uncheck();assert.equal(await page.locator('[data-cc-portrait-consent]').isChecked(),false);assert.equal(await page.locator('[data-cc-portrait-consent]').isDisabled(),true);await page.locator('[data-cc-print-consent]').check();await page.locator('[data-cc-portrait-consent]').check();await click('allow');await page.waitForFunction(()=>document.querySelector('[data-cc-view]').textContent.includes('Autorizado'));
  assert.equal(await page.locator('[data-cc-action="revoke"]').count(),0);assert.equal(await page.locator('[data-cc-enrollment]').count(),0);
  // An authorized manager can choose a digital portrait before a printable QR exists.
  await page.evaluate(()=>{window.qa.setCardForPrint();window.qa.open('manager');});await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-photo]');
  const managerPreviewWrites=(await page.evaluate(()=>window.qa.writes)).length;await page.locator('[data-cc-photo]').setInputFiles(path.join(root,'assets/demo-sport/directory-adult-1.png'));await ready('.kxcc-portrait-photo img');assert.equal((await page.evaluate(()=>window.qa.writes)).length,managerPreviewWrites);assert.equal(await page.locator('.kxcc-qr svg').count(),0);const managerPhoto=await page.locator('.kxcc-portrait-photo img').getAttribute('src');
  await page.locator('[data-cc-photo-confirm]').check();await click('print-rotate');await confirm();await ready('[data-cc-action="print"]');assert.equal(await page.locator('.kxcc-portrait-photo img').getAttribute('src'),managerPhoto);assert.equal(await page.locator('[data-cc-action="print"]').isDisabled(),false);
  const managerQr=await page.evaluate(()=>window.qa.getToken());await page.locator('[data-cc-individual-preset="red-black"]').click();await click('save-individual');await page.waitForFunction(()=>document.querySelector('[data-cc-action="save-individual"]').disabled&&!document.querySelector('[data-cc-action="print"]').disabled);assert.equal(await page.evaluate(()=>window.qa.getToken()),managerQr);assert.equal(await page.locator('.kxcc-portrait-photo img').getAttribute('src'),managerPhoto);
  const [managerPopup]=await Promise.all([page.waitForEvent('popup'),click('print')]);await managerPopup.waitForSelector('.kxcc-portrait-photo img');await managerPopup.waitForSelector('html[data-qa-printed=true]');assert.equal(await managerPopup.locator('.kxcc-portrait-photo img').getAttribute('src'),managerPhoto);if(width===390){await managerPopup.evaluate(()=>{window.close=()=>{};});await managerPopup.pdf({path:path.join(captures,'DEMO-gestor-foto-digital-390.pdf'),format:'A4',printBackground:true});}await managerPopup.close();
  // Fixture simulates a separate staff issuance; authorized holder/tutor must explicitly rotate before print.
  await page.evaluate(()=>{window.qa.setCardForPrint();window.qa.open('portal','familia');});await ready('[data-cc-action="print-rotate"]');assert.equal(await page.locator('[data-cc-action="print"]').count(),0);assert.match(await page.locator('[data-cc-view]').textContent(),/Autorización de foto vigente/);await ready('[data-cc-photo]');const beforePreview=(await page.evaluate(()=>window.qa.writes)).length;await page.locator('[data-cc-photo]').setInputFiles(path.join(root,'assets/demo-sport/directory-adult-1.png'));await ready('.kxcc-portrait-photo img');assert.equal(await page.locator('.kxcc-qr svg').count(),0);assert.equal((await page.evaluate(()=>window.qa.writes)).length,beforePreview);const stagedPhoto=await page.locator('.kxcc-portrait-photo img').getAttribute('src');await page.locator('[data-cc-photo-confirm]').check();await click('print-rotate');assert.equal(await page.locator('[data-cc-action="confirmed"]').isDisabled(),true);await confirm();await ready('[data-cc-action="print"]');await ready('[data-cc-photo]');assert.equal(await page.locator('.kxcc-portrait-photo img').getAttribute('src'),stagedPhoto);assert.equal(await page.locator('[data-cc-photo-confirm]').isChecked(),true);assert.equal(await page.locator('[data-cc-action="print"]').isDisabled(),false);await noOverflow();
  assert.ok((await page.evaluate(()=>window.qa.writes)).includes('kx_club_card_consent_decide_v2'));
  // Explicit local portrait: malformed magic bytes denied before decode, valid image sanitized on device.
  await page.locator('[data-cc-photo]').setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.alloc(64)});await page.waitForFunction(()=>document.querySelector('[data-cc-msg]').textContent.includes('Foto no válida'));
  assert.equal(await page.locator('.kxcc-portrait-photo img').count(),0);
  await page.locator('[data-cc-photo]').setInputFiles(path.join(root,'assets/demo-sport/directory-adult-1.png'));await ready('.kxcc-portrait-photo img');
  assert.equal(await page.locator('[data-cc-photo]').inputValue(),'');
  const beforePhotoChange=await page.evaluate(()=>({writes:window.qa.writes.length,token:window.qa.getToken()}));
  await click('remove-photo');assert.equal(await page.locator('.kxcc-portrait-photo img').count(),0);
  await page.locator('[data-cc-photo]').setInputFiles(path.join(root,'assets/demo-sport/directory-adult-1.png'));await ready('.kxcc-portrait-photo img');
  assert.deepEqual(await page.evaluate(()=>({writes:window.qa.writes.length,token:window.qa.getToken()})),beforePhotoChange);

  assert.equal(await page.locator('[data-cc-action="print"]').isDisabled(),true);assert.equal(await page.locator('.kxcc-qr svg').count(),0);await page.locator('[data-cc-photo-confirm]').check();assert.equal(await page.locator('.kxcc-qr svg').count(),1);assert.equal(await page.locator('[data-cc-action="print"]').isDisabled(),false);
  const localJpeg=await page.locator('.kxcc-portrait-photo img').getAttribute('src');assert.ok(localJpeg.startsWith('data:image/jpeg;base64,'));const raw=Buffer.from(localJpeg.split(',')[1],'base64');assert.ok(raw.length<=512*1024&&!raw.includes(Buffer.from('Exif')));
  assert.deepEqual(await page.locator('.kxcc-portrait-photo img').evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight];}),[360,460]);
  if(width===390){await page.screenshot({path:path.join(captures,'DEMO-club-card-local-portrait-390.png'),fullPage:true});}
  const [photoPopup]=await Promise.all([page.waitForEvent('popup'),click('print')]);await photoPopup.waitForSelector('.kxcc-portrait-photo img');await photoPopup.waitForSelector('html[data-qa-printed=true]');await paletteActual(...issuedColors,'.kxcc-face',photoPopup);await checkCardContrast(photoPopup);assert.ok((await photoPopup.locator('.kxcc-portrait-photo img').getAttribute('src')).startsWith('data:image/jpeg;base64,'));
  if(width===390||width===1280){await photoPopup.evaluate(()=>{window.__originalClose=window.close.bind(window);window.close=()=>{window.__qaAfterPrint=true;};});await photoPopup.pdf({path:path.join(captures,'DEMO-'+issuedPreset+'-retrato-A4.pdf'),format:'A4',printBackground:true});await photoPopup.evaluate(()=>{window.close=window.__originalClose;});}
  // Backend revocation of portrait scope without changing the frontend context aborts repeat print.
  await page.evaluate(()=>window.qa.denyPortrait());await Promise.all([photoPopup.waitForEvent('close'),photoPopup.locator('button').click().catch(error=>{if(!photoPopup.isClosed())throw error;})]);await page.waitForFunction(()=>!document.querySelector('.kxcc-portrait-photo img'));assert.equal(await page.locator('[data-cc-action="print"]').count(),0);assert.ok(!(await page.content()).includes(localJpeg));await page.evaluate(()=>window.qa.allowPortrait());await click('refresh');await ready('[data-cc-action="print-rotate"]');
  // Renew again, select portrait, then scope change must clear it immediately without storage.
  await click('print-rotate');await confirm();await ready('[data-cc-photo]');await page.locator('[data-cc-photo]').setInputFiles(path.join(root,'assets/demo-sport/directory-adult-1.png'));await ready('.kxcc-portrait-photo img');
  await page.evaluate(()=>window.qa.switchAccount());await page.waitForFunction(()=>document.getElementById('mount').children.length===0);assert.ok(!(await page.content()).includes(localJpeg));
  // Lost club linkage: separately scoped privacy center, minimal identifiers and no holder name.
  await page.evaluate(()=>window.qa.open('withdrawal'));await ready('[data-cc-action="select"]');assert.ok(!(await page.locator('#mount').textContent()).includes('DEMO ALEX NORTE'));await click('select');await page.locator('[data-cc-consent-confirm]').check();await click('confirmed');await page.waitForFunction(()=>document.querySelector('[data-cc-view]').textContent.includes('Revocado'));
  // Cross-tenant and stale async responses must never surface.
  await page.evaluate(()=>{window.qa.setCross(true);window.qa.open('manager');});await page.waitForFunction(()=>document.querySelector('[data-cc-msg]').textContent.includes('no autorizado'));assert.ok(!(await page.locator('#mount').textContent()).includes('DEMO ALEX NORTE'));
  await page.evaluate(()=>{window.qa.setCross(false);window.qa.newDelay();window.qa.open('manager');window.qa.switchAccount();window.qa.finishDelay();});await page.waitForFunction(()=>document.getElementById('mount').children.length===0);assert.ok(!(await page.locator('#mount').textContent()).includes('DEMO ALEX NORTE'));
  // Independent persistent digital portrait fixture, with NO local print portrait permission.
  await page.evaluate(()=>window.qa.enablePersistentFixture());await ready('[data-cc-persistent-file]');
  assert.equal(await page.locator('[data-cc-persistent-file]').isDisabled(),true);
  assert.equal(await page.locator('[data-cc-photo]').count(),0);
  await page.locator('[data-cc-persistent-consent]').check();
  await page.locator('[data-cc-persistent-file]').setInputFiles(path.join(root,'assets/demo-sport/directory-adult-1.png'));
  await ready('.kxcc-portrait-photo img');const persisted=await page.locator('.kxcc-portrait-photo img').getAttribute('src');assert.ok(persisted.startsWith('data:image/jpeg;base64,'));
  assert.equal(await page.evaluate(()=>window.qa.persistentWrites()),1);
  await click('refresh');await ready('.kxcc-portrait-photo img');assert.equal(await page.locator('.kxcc-portrait-photo img').getAttribute('src'),persisted);
  await page.evaluate(()=>window.qa.open('manager'));await ready('[data-cc-action="member"]');await click('member');await ready('.kxcc-portrait-photo img');
  assert.equal(await page.locator('[data-cc-persistent-file]').count(),0);assert.equal(await page.locator('[data-cc-action="remove-persistent-photo"]').count(),0);
  await page.evaluate(()=>window.qa.open('portal','alumno'));await ready('[data-cc-action="remove-persistent-photo"]');
  page.once('dialog',d=>d.accept());await click('remove-persistent-photo');await page.waitForFunction(()=>!document.querySelector('.kxcc-portrait-photo img')&&!document.querySelector('[data-cc-action="remove-persistent-photo"]'));
  assert.equal(await page.evaluate(()=>window.qa.persistentWrites()),2);
  // Manager: prior signed persistent scope is recorded once. Upload and replace free of any per-photo permission dialog.
  await page.evaluate(()=>window.qa.startManagerPhotoFixture());await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-portrait-permission-form]');
  const f=page.locator('[data-cc-portrait-permission-form]');assert.equal(await page.locator('[data-cc-persistent-file]').count(),0);
  assert.equal(await f.locator('button[type=submit]').isDisabled(),true);
  await f.locator('input[name=documentRef]').fill(id(909));await f.locator('input[name=signedOn]').fill('2026-12-20');
  assert.equal(await f.locator('button[type=submit]').isDisabled(),true);await f.locator('input[name=confirmation]').check();await f.locator('button[type=submit]').click();
  await ready('[data-cc-persistent-file]');assert.equal(await page.locator('[data-cc-persistent-file]').isDisabled(),false);assert.equal(await page.locator('[data-cc-persistent-consent]').count(),0);
  // DB OFF or unhealthy: shipped UI never promises upload, preserves permission and read/removal access.
  await page.evaluate(()=>window.qa.setPersistentAvailability(false,false));await click('refresh');await ready('[data-cc-portrait-permission]');assert.equal(await page.locator('[data-cc-persistent-file]').count(),0);assert.match(await page.locator('[data-cc-view]').textContent(),/aún no está activado/);
  await page.evaluate(()=>window.qa.setPersistentAvailability(true,false));await click('refresh');await ready('[data-cc-portrait-permission]');assert.equal(await page.locator('[data-cc-persistent-file]').count(),0);assert.match(await page.locator('[data-cc-view]').textContent(),/temporalmente bloqueadas/);
  await page.evaluate(()=>window.qa.setPersistentAvailability(true,true));await click('refresh');await ready('[data-cc-persistent-file]');

  await page.locator('[data-cc-persistent-file]').setInputFiles(path.join(root,'assets/demo-sport/directory-adult-1.png'));await ready('.kxcc-portrait-photo img');assert.equal(await page.evaluate(()=>window.qa.persistentWrites()),3);
  assert.ok((await page.locator('.kxcc-portrait-photo img').getAttribute('src')).startsWith('data:image/jpeg;base64,'));assert.equal(await page.locator('.kxcc-qr svg').count(),0);await noOverflow();
  await click('refresh');await ready('.kxcc-portrait-photo img');await ready('[data-cc-persistent-file]');assert.equal(await page.locator('[data-cc-persistent-file]').isDisabled(),false);
  await page.locator('[data-cc-persistent-file]').setInputFiles(path.join(root,'assets/demo-sport/directory-adult-1.png'));await page.waitForFunction(()=>window.qa.persistentWrites()===4&&!!document.querySelector('[data-cc-persistent-file]'));
  await ready('[data-cc-photo-confirm]');await page.locator('[data-cc-photo-confirm]').check();await click('print-rotate');await confirm();await ready('[data-cc-action="print"]');assert.equal(await page.locator('[data-cc-action="print"]').isDisabled(),false);
  const [persistPopup]=await Promise.all([page.waitForEvent('popup'),click('print')]);await persistPopup.waitForSelector('.kxcc-portrait-photo img');await persistPopup.waitForSelector('html[data-qa-printed=true]');
  if(width===390){await persistPopup.evaluate(()=>{window.close=()=>{};});await persistPopup.pdf({path:path.join(captures,'DEMO-gestor-retrato-persistente-390.pdf'),format:'A4',printBackground:true});}
  await persistPopup.close();
  await page.evaluate(()=>window.qa.open('portal','alumno'));await ready('[data-cc-action="withdraw-persistent-permission"]');page.once('dialog',d=>d.accept());await click('withdraw-persistent-permission');await page.waitForFunction(()=>!document.querySelector('.kxcc-portrait-photo img')&&!document.querySelector('[data-cc-action="withdraw-persistent-permission"]'));
  await page.evaluate(()=>window.qa.open('manager'));await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-portrait-permission]');assert.equal(await page.locator('[data-cc-persistent-file]').count(),0);assert.equal(await page.locator('[data-cc-portrait-permission-form]').count(),0);
  console.log('PASS',width,'manager reusable authorization, upload, replacement, reload, PDF and titular withdrawal (mock Edge + RPC)');
  await page.evaluate(()=>window.qa.finishPersistentFixture());
  console.log('PASS',width,'persistent digital photo save, fresh reload, manager read-only and withdrawal (mock Edge, no network)');
  // Wrong-role / feature-off means no new network calls.
  await page.evaluate(()=>window.qa.open('manager','monitor'));assert.equal(await page.locator('.kxcc-root').count(),0);
  await page.evaluate(()=>{window.UW_CONFIG.release.backendCapabilities.privateClubCards=false;window.qa.open('manager');});assert.equal(await page.locator('.kxcc-root').count(),0);
  const storage=await page.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]));assert.ok(!storage.includes(localJpeg)&&!storage.includes('DEMO ALEX NORTE')&&!storage.includes('1111111111111111111111111111111111111111111111111111111111111111'));
  assert.equal(external,0,'unexpected remote request');
  if(width===1280&&process.env.KX_CLUB_CARD_CAPTURES){
   await page.evaluate(async()=>{const {clubCardFaces}=await import('/js/ui/club-card.js'),{clubCardPalettes}=await import('/js/core/club-card-model.js'),{clubCardCopy:C}=await import('/js/i18n/club-card-copy.js'),{makeClubPortrait}=await import('/js/core/club-card-portrait.js');const blob=await fetch('/assets/demo-sport/directory-adult-1.png').then(r=>r.blob());const photo=await makeClubPortrait(new File([blob],'demo.png',{type:'image/png'}));const logos='/assets/urban-warriors-logo.png';const root=document.getElementById('qa');root.innerHTML='';root.style.maxWidth='1240px';const sections=[clubCardPalettes.slice(0,7),clubCardPalettes.slice(7)];
    sections.forEach((items,i)=>{const section=document.createElement('section');section.dataset.ccSheet=String(i);section.style.cssText='padding:20px;background:#111925;border:1px solid #536274;border-radius:12px;margin:12px 0;color:#e3e9f2';const h=document.createElement('h2');h.textContent='KOMBAX · DEMO · NO VÁLIDO — '+(i+1)+'/2';h.style.cssText='font-size:25px;margin:0 0 16px';section.append(h);const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px';section.append(grid);for(const p of items){const panel=document.createElement('article');panel.style.cssText='padding:10px;border:1px solid #36485b;border-radius:12px;min-width:0';const title=document.createElement('h3');title.textContent=C(p.label);title.style.cssText='font-size:19px;margin:0;color:#fff;text-align:center';panel.append(title);const card={revision:1,state:'missing',name:'DEMO ALEX NORTE',club_name:'DEMO URBAN WARRIORS',discipline:'Kickboxing',group:'Competición',grade:'Nivel 3',expires_on:'2099-12-31',print_copy:false,portrait_local_allowed:true,template:{revision:1,style:'diagonal',primary_color:p.primary,secondary_color:p.secondary,rules:'Uso interno · DEMO'}};const block=document.createElement('div');block.innerHTML=clubCardFaces(card,{logo:logos,photo,demo:true});block.querySelector('.kxcc-faces').style.gridTemplateColumns='repeat(2,minmax(0,245px))';panel.append(block);grid.append(panel);}root.append(section);});
   });await page.locator('[data-cc-sheet="0"]').screenshot({path:path.join(captures,'DEMO-comparativa-paletas-1.png')});await page.locator('[data-cc-sheet="1"]').screenshot({path:path.join(captures,'DEMO-comparativa-paletas-2.png')});
  }
  console.log('PASS',width,'manager list/template/consent/issue, private QR & real-size print, stale print/revoke, family/Owner/withdrawal, cross-tenant/feature/role and storage · local photo consent, sanitized print, revoked scope and context cleanup · 13 persisted palettes, custom white/black contrast and actual background/print');await page.close();
 }
 }finally{await browser.close();if(!process.env.KX_CLUB_CARD_CAPTURES)fs.rmSync(captures,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
