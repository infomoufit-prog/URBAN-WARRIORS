const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('web'),captures=process.env.KX_CLUB_CARD_CAPTURES?path.resolve(process.env.KX_CLUB_CARD_CAPTURES):fs.mkdtempSync(path.join(require('node:os').tmpdir(),'kx-club-card-'));
const styles=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link rel="stylesheet"[^>]+>/g).join('');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
 fs.mkdirSync(captures,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage',...JSON.parse(process.env.KOMBAX_CHROMIUM_ARGS||'[]')]});
 try{
 for(const width of (process.env.KX_CLUB_CARD_WIDTHS?process.env.KX_CLUB_CARD_WIDTHS.split(',').map(Number):[360,390,430,844,768,1280])){
  const page=await browser.newPage({viewport:{width,height:width===844?390:1170},locale:'es-ES',serviceWorkers:'block'});let external=0;
  await page.context().addInitScript(()=>{window.print=()=>{window.__printed=true;document.documentElement?.setAttribute('data-qa-printed','true');};});
  const mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
  await page.context().route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname.endsWith('.supabase.co')&&(u.pathname.includes('/public-club-logo/demo-')||u.pathname.includes('/public-club-card-crest/')))return r.fulfill({path:path.join(root,'assets/urban-warriors-logo.png'),contentType:'image/png',headers:{'access-control-allow-origin':'*'}});if(u.hostname!=='127.0.0.1'){external++;return r.abort();}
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
   const {state}=await import('/js/core/state.js'),{client}=await import('/js/core/backend.js'),{mountClubCards,mountClubCardOwner,mountClubCardWithdrawals,clubCardAuthenticatedRpc,uploadCardCrest,deleteCardCrest}=await import('/js/ui/club-card.js');
   const {accountContextChanged}=await import('/js/core/account-context.js');
   const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),socio=id(2),user=id(3),other=id(4),guardianRequest=id(5),enrollment=id(6);
   const branding={id:club,nombre:'DEMO URBAN WARRIORS · NO VÁLIDO',logo_url:'/assets/urban-warriors-logo.png'};
   let template={club_id:club,crest_revision:0,crest_urls:[],logo_url:branding.logo_url,revision:0,style:'diagonal',primary_color:'#e92d4e',secondary_color:'#d9af66',rules:'Respeta las normas del club. Uso exclusivo interno.'},revision=0,card=null,consentState='approved',consentVersion=1,printConsent=true,portraitConsent=false,guardianState='missing',guardianRevision=0,token=null,mode='manager',controller=null;
   let qrSaved=false,qrReadFail=false;let logoNumber=0;const crestAssets=new Set();const uploadCrest=async(file,c,assertCurrent)=>{assertCurrent();if(c!==club)throw Error('scope');const u=window.UW_CONFIG.supabase.url+'/storage/v1/object/public/club-public-media/'+club+'/public-club-card-crest/'+id(++logoNumber)+'.png';crestAssets.add(u);return u;};const deleteCrest=async(u,c,assertCurrent)=>{assertCurrent();if(c!==club||template.crest_urls.includes(u)||!crestAssets.has(u))throw Error('scope');crestAssets.delete(u);};
   const rpcCalls=[],writes=[];let deniedCheck=false,deniedPortrait=false,cross=false,wait=null,eligibility='ready',portraitAuthorization='unavailable',portraitStorageEnabled=true,portraitHealth=true,clearPersistentMock=()=>{};
   function consent(){return {club_id:club,socio_id:socio,state:consentState,version:consentVersion,can_consent:mode==='portal'&&(state.session.rol==='alumno'||guardianState==='verified'),can_manage:mode==='manager',print_copy:printConsent,expires_on:'2099-12-31',policy_version:'club-card-v1',policy_text:'Finalidad interna. No se publica. Retirada disponible. Texto exacto del servidor.',portrait_persistent:false,portrait_local_allowed:portraitConsent,portrait_policy_version:'club-card-portrait-local-20209-v1',portrait_policy_text:'Photo only in local printed holder copy; no storage.',enrollments:[{id:enrollment,discipline:'Kickboxing',group:'Competición',grade:'Nivel 3'}]};}
   const issue=()=>{qrSaved=false;revision++;token=revision.toString(16).padStart(64,'0');card={card_id:id(100+revision),revision,state:'active',name:'DEMO ALEX NORTE',club_name:branding.nombre,discipline:'Kickboxing',group:'Competición',grade:'Nivel 3',expires_on:'2099-12-31',print_copy:printConsent,portrait_persistent:false,portrait_local_allowed:portraitConsent,logo_url:'/assets/urban-warriors-logo.png',crest_urls:[...template.crest_urls],branding_version:1,template:{...template}};return {club_id:club,socio_id:socio,card:{...card},token:printConsent?token:null,replayed:false};};
   async function rpc(name,args){
    rpcCalls.push(name);if(Object.values(args).some(v=>typeof v==='string'&&v.startsWith('data:image/')))throw Error('photo leak');if(name==='kx_club_cards_list_v1'&&wait)await wait;
    if(args.p_club&&args.p_club!==club||args.p_socio&&args.p_socio!==socio)throw Error('wrong scope');
    switch(name){
    case 'kx_club_cards_list_v1':return {club_id:cross?other:club,total:1,items:[{socio_id:socio,name:'DEMO ALEX NORTE',state:card?.state||'missing',revision,consent_state:consentState,can_issue:consentState==='approved'&&eligibility==='ready',eligibility}]};
    case 'kx_club_card_template_v1':return {...template};
    case 'kx_club_card_crest_orphans_v1':if(mode!=='manager')throw Error('scope');return {club_id:club,urls:[...crestAssets].filter(u=>!template.crest_urls.includes(u))};
    case 'kx_club_card_crest_exists_v1':if(mode!=='manager')throw Error('scope');return {club_id:club,url:args.p_url,exists:crestAssets.has(args.p_url)};
    case 'kx_club_card_crests_save_v1':writes.push(name);if(mode!=='manager'||args.p_expected_revision!==template.crest_revision)throw Error('deny');template={...template,crest_revision:template.crest_revision+1,crest_urls:args.p_urls};return {...template};
    case 'kx_club_card_template_save_v1':
     writes.push(name);if(args.p_expected_revision!==template.revision)throw Error('stale template');template={...template,club_id:club,revision:template.revision+1,style:args.p_style,primary_color:args.p_primary_color,secondary_color:args.p_secondary_color,rules:args.p_rules};return {...template};
    case 'kx_club_card_consent_v1':if(eligibility!=='ready'&&mode==='manager')throw Error('blocked eligibility');if(mode==='portal'&&state.session.rol==='familia'&&guardianState!=='verified')throw Error('unverified guardian');return consent();
    case 'kx_club_card_portrait_availability_v2':return {club_id:club,socio_id:socio,storage_enabled:portraitStorageEnabled,uploads_ready:portraitStorageEnabled&&portraitHealth,can_remove:mode==='portal'||mode==='manager'&&portraitAuthorization==='approved'};
    case 'kx_club_card_portrait_permission_status_v2':if(portraitAuthorization==='unavailable')throw Error('not installed');return {club_id:club,socio_id:socio,consent_version:consentVersion,approved:portraitAuthorization==='approved',can_record:portraitAuthorization==='missing'||portraitAuthorization==='revoked'&&mode==='portal',can_revoke:portraitAuthorization==='approved'&&mode==='portal'};
    case 'kx_club_card_portrait_permission_record_v2':
     if(args.p_expected_version!==consentVersion||args.p_policy!=='club-card-persistent-manager-v2'||args.p_confirm!==true||mode==='manager'&&(!args.p_document_ref||!args.p_signed_on||portraitAuthorization!=='missing'))throw Error('denied');portraitAuthorization='approved';writes.push(name);return {club_id:club,socio_id:socio,consent_version:consentVersion,approved:true,can_record:false,can_revoke:mode==='portal'};
    case 'kx_club_card_portrait_permission_revoke_v2':if(mode!=='portal'||portraitAuthorization!=='approved'||args.p_expected_version!==consentVersion)throw Error('denied');portraitAuthorization='revoked';clearPersistentMock();writes.push(name);return true;
    case 'kx_club_card_mine_v1':
     if(eligibility!=='ready'&&mode==='manager')throw Error('blocked eligibility');if(mode==='portal'&&state.session.rol==='familia'&&guardianState!=='verified')throw Error('unverified guardian');return {club_id:club,socio_id:socio,revision,state:card?.state||'missing',card:card?.state==='active'?{...card}:null};
    case 'kx_club_card_issue_v1':case 'kx_club_card_issue_v2':case 'kx_club_card_save_simple_v1':
     writes.push(name);if(mode!=='manager'||args.p_expected_revision!==revision||args.p_template_revision!==template.revision||(args.p_enrollment!==enrollment&&args.p_enrollment!==null)||(revision>0&&!args.p_confirm_rotation)||consentState!=='approved')throw Error('deny');{const r=issue();if(name.endsWith('_v2')||name.endsWith('simple_v1')){card.template={...card.template,primary_color:args.p_primary_color,secondary_color:args.p_secondary_color};card.appearance_revision=1;r.card={...card};}if(name.endsWith('simple_v1')){if(!args.p_enrollment){card.discipline='';card.group='';card.grade='';}token=null;r.token=null;r.card={...card};}return r;}
    case 'kx_club_card_qr_copy_v1':
     if(qrReadFail)throw Error('Network unavailable');
     if(!card||card.state!=='active'||args.p_card!==card.card_id||args.p_revision!==revision||!printConsent)throw Error('deny');
     if(args.p_generate){if(!qrSaved){if(token&&!args.p_replace_legacy)throw Error('legacy guard');qrSaved=true;token='a'.repeat(64);writes.push(name);}}
     return {club_id:club,socio_id:socio,card_id:card.card_id,revision,state:qrSaved?'ready':token?'legacy':'missing',token:qrSaved?token:null};
    case 'kx_club_card_design_save_v1':
     writes.push(name);if(mode!=='manager'||card?.card_id!==args.p_card||card.revision!==args.p_revision||(card.appearance_revision||0)!==args.p_expected_appearance_revision)throw Error('deny');card.template={...card.template,primary_color:args.p_primary_color,secondary_color:args.p_secondary_color};card.appearance_revision=(card.appearance_revision||0)+1;return {club_id:club,socio_id:socio,state:'active',revision,card:{...card}};
    case 'kx_club_card_print_rotate_v1':
     writes.push(name);if(!card||card.state!=='active'||args.p_expected_revision!==revision||args.p_confirm_rotation!==true||!printConsent)throw Error('deny');{const prev=card,result=issue();card={...card,template:prev.template,discipline:prev.discipline,group:prev.group,grade:prev.grade,appearance_revision:1};return {...result,card:{...card}};}
    case 'kx_club_card_print_plain_v1':
     return !deniedCheck&&args.p_card===card?.card_id&&args.p_revision===revision&&args.p_appearance_revision===(card.appearance_revision||0)&&card.state==='active'&&printConsent?{valid:true,club_id:club,socio_id:socio,revision,appearance_revision:args.p_appearance_revision,portrait_local_allowed:portraitConsent&&!deniedPortrait}:{valid:false,portrait_local_allowed:false};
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
    state.session={id:user,scope:owner?'platform-admin':global?'kombax':'club',rol:global?'kombax':roleName,active_club_role:global?null:roleName,club_id:global?null:club,club:global?null:branding,platform_admin:owner,platform_level:owner?'owner':null};
    client.session={access_token:'fixture-no-network',user:{id:user}};
    const root=document.getElementById('mount');
    controller=owner?mountClubCardOwner(root,{rpc}):which==='withdrawal'?mountClubCardWithdrawals(root,{rpc}):mountClubCards(root,{mode:which,socio:which==='portal'?socio:null,rpc,uploadCrest,deleteCrest});
    return Boolean(controller);
   }
   window.qa={open,setQrReadFail:v=>{qrReadFail=v;},writes,rpcCalls,getCard:()=>({...card}),setEligibility:x=>{eligibility=x;},getToken:()=>token,denyPrint:()=>{deniedCheck=true;},allowPrint:()=>{deniedCheck=false;},denyPortrait:()=>{deniedPortrait=true;},allowPortrait:()=>{deniedPortrait=false;},setCross:x=>{cross=x;},clearConsent:()=>{consentState='missing';consentVersion=0;printConsent=false;portraitConsent=false;},setNoPrint:()=>{printConsent=false;},setCardForPrint:()=>{consentState='approved';printConsent=true;issue();},newDelay:()=>{let resolve;wait=new Promise(r=>resolve=r);return window.qa.finishDelay=()=>{wait=null;resolve();};},switchAccount:()=>{state.session={...state.session,id:other};client.session={...client.session,user:{id:other}};window.dispatchEvent(new CustomEvent(accountContextChanged));}};
   window.qa.enablePersistentFixture=()=>{
    const savedFresh=client.fresh,savedFetch=window.fetch;let image=null,photoId=null,photoWrites=0,failReplacement=false;clearPersistentMock=()=>{image=null;photoId=null;};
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
      if(failReplacement)return answer({ok:false},503);photoWrites++;image=args.jpeg;photoId=id(777+photoWrites);return answer({ok:true,id:photoId});
     }
     if(args.action==='remove'){photoWrites++;image=null;photoId=null;return answer({ok:true,id:null});}
     return answer({ok:false},400);
    };
    window.qa.persistentWrites=()=>photoWrites;window.qa.failPersistent=v=>{failReplacement=v};
    window.qa.setPersistentAvailability=(active,healthy)=>{portraitStorageEnabled=active;portraitHealth=healthy;};
    window.qa.startManagerPhotoFixture=()=>{portraitAuthorization='missing';consentState='approved';printConsent=true;portraitConsent=true;issue();open('manager');};
    window.qa.startNewManagerPhotoFixture=()=>{clearPersistentMock();portraitAuthorization='approved';consentState='approved';printConsent=true;portraitConsent=true;card=null;revision=0;token=null;open('manager');};
    window.qa.finishPersistentFixture=()=>{controller?.dispose();client.fresh=savedFresh;window.fetch=savedFetch;window.UW_CONFIG.release.backendCapabilities.privateClubCardPersistentPortrait=false;};
    open('portal','alumno');
   };
   window.qa.testCrestTransport=async()=>{const savedFresh=client.fresh,savedFetch=window.fetch;const raw=await savedFetch('/assets/urban-warriors-logo.png').then(r=>r.blob());let request,denied=false;try{client.fresh=async()=>client.session;window.fetch=async(url,options)=>{request={url,method:options.method,upsert:options.headers['x-upsert'],auth:options.headers.Authorization,mime:options.body?.type,size:options.body?.size};return new Response('{}',{status:200});};const url=await uploadCardCrest(new File([raw],'demo.png',{type:'image/png'}),club,()=>{});try{await uploadCardCrest(new File([raw],'demo.png',{type:'image/png'}),other,()=>{});}catch{denied=true;}const uploadRequest=request;await deleteCardCrest(url,club,()=>{});const deleteRequest=request;let deniedDelete=false;try{await deleteCardCrest(url.replace('/public-club-card-crest/','/public-club-logo/'),club,()=>{});}catch{deniedDelete=true;}return {request:uploadRequest,url,denied,deleteRequest,deniedDelete};}finally{client.fresh=savedFresh;window.fetch=savedFetch;}};
   window.qa.testTransport=async()=>{const savedFresh=client.fresh,savedFetch=window.fetch;let sent=0,request=null,rejected=false;try{
    client.fresh=async()=>client.session;window.fetch=async(url,options)=>{sent++;request={url,cache:options.cache,method:options.method,credentials:options.credentials,auth:options.headers.Authorization};return new Response('{"ok":true}',{status:200,headers:{'Content-Type':'application/json'}});};
    await clubCardAuthenticatedRpc('kx_club_card_mine_v1',{p_club:club,p_socio:socio});
    client.fresh=async()=>{state.session={...state.session,id:other};client.session={...client.session,user:{id:other}};};
    try{await clubCardAuthenticatedRpc('kx_club_card_issue_v1',{p_club:club,p_socio:socio});}catch{rejected=true;}
    return {sent,request,rejected};
   }finally{client.fresh=savedFresh;window.fetch=savedFetch;open('manager');}};
   open('manager');
  });
  const click=async a=>{if(a==='print-rotate'&&!(await page.locator('[data-cc-action="print-rotate"]').count())&&await page.locator('[data-cc-action="open-management"]').count())await page.locator('[data-cc-action="open-management"]').click();return page.locator('[data-cc-action="'+a+'"]').first().click();};
  const confirm=()=>page.locator('[data-cc-confirm]').check().then(()=>click('confirmed'));
  const ready=selector=>page.waitForSelector(selector,{timeout:10000});
  const noOverflow=async()=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page overflow');assert.ok(await page.locator('#mount').evaluate(e=>{if(e.scrollWidth>e.clientWidth+2)console.log(e.scrollWidth,e.clientWidth);return e.scrollWidth<=e.clientWidth+2;}),'module overflow');};

  await ready('[data-cc-action="member"]');await click('record-reader');await ready('[data-kx-qr-check]');assert.equal(await page.locator('[data-kx-qr-mode="club_card"]').getAttribute('aria-pressed'),'true');await page.locator('#modal-close').click();await click('member');await ready('[data-cc-enrollment]');await page.locator('[data-cc-enrollment] button').click();
  await ready('[data-cc-action="persist-qr"]');assert.equal(await page.locator('.kxcc-qr svg').count(),0);
  const c=await page.evaluate(()=>window.qa.getCard());await click('persist-qr');await ready('[data-cc-action="print"]');
  const t=await page.evaluate(()=>window.qa.getToken());assert.match(t,/^[0-9a-f]{64}$/);assert.equal((await page.evaluate(()=>window.qa.getCard())).card_id,c.card_id);
  assert.equal(await page.locator('.kxcc-qr svg').count(),1);
  await page.evaluate(()=>window.qa.open('manager'));await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-action="print"]');
  assert.equal(await page.evaluate(()=>window.qa.getToken()),t);assert.equal(await page.locator('.kxcc-qr svg').count(),1);assert.equal(await page.locator('[data-cc-action="persist-qr"]').count(),0);
  await page.locator('[data-cc-individual-preset="mono-white"]').click();await click('save-individual');await page.waitForFunction(()=>document.querySelector('[data-cc-action="print"]')?.disabled===false);
  assert.equal(await page.evaluate(()=>window.qa.getToken()),t);assert.equal((await page.evaluate(()=>window.qa.getCard())).revision,c.revision);
  const [popup]=await Promise.all([page.waitForEvent('popup'),click('print')]);await popup.waitForSelector('html[data-qa-printed=true]');assert.equal(await popup.locator('.kxcc-qr svg').count(),1);await popup.close();
  assert.equal(await page.evaluate(()=>window.qa.writes.filter(x=>x==='kx_club_card_qr_copy_v1').length),1);
  await page.evaluate(()=>{window.qa.setQrReadFail(true);window.qa.open('manager')});await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-action="print-plain"]');assert.equal(await page.locator('[data-cc-action="persist-qr"]').count(),0);assert.equal(await page.locator('[data-cc-action="print-rotate"]').count(),0);assert.match(await page.locator('[data-cc-view]').textContent(),/No se pudo consultar el QR/);assert.equal(await page.evaluate(()=>window.qa.getToken()),t);
  await page.evaluate(()=>window.qa.setQrReadFail(false));await click('refresh');await ready('[data-cc-action="print"]');assert.equal(await page.evaluate(()=>window.qa.getToken()),t);
  await page.evaluate(()=>window.qa.open('portal','alumno'));await ready('[data-cc-action="print"]');assert.equal(await page.locator('[data-cc-action="persist-qr"]').count(),0);assert.equal(await page.evaluate(()=>window.qa.getToken()),t);
  await page.evaluate(()=>{window.qa.setCardForPrint();window.qa.open('manager')});await ready('[data-cc-action="member"]');await click('member');await ready('[data-cc-action="persist-qr"]');
  let old=await page.evaluate(()=>window.qa.getToken());page.once('dialog',d=>d.dismiss());await click('persist-qr');assert.equal(await page.evaluate(()=>window.qa.getToken()),old);
  page.once('dialog',d=>d.accept());await click('persist-qr');await ready('[data-cc-action="print"]');assert.notEqual(await page.evaluate(()=>window.qa.getToken()),old);
  assert.equal(external,0);await noOverflow();console.log('PASS',width,'private QR added once, re-open persistence, stable design and print, legacy confirmation, no network');await page.close();
 }
 }finally{await browser.close();if(!process.env.KX_CLUB_CARD_CAPTURES)fs.rmSync(captures,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
