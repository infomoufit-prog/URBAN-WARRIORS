const {chromium}=require(process.env.KOMBAX_PLAYWRIGHT_PATH||'playwright');
const {spawn}=require('node:child_process');
const path=require('node:path');
(async()=>{
 const port=Number(process.env.KOMBAX_SOCIAL_QA_PORT||4189),origin='http://127.0.0.1:'+port;
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',path.resolve(__dirname,'../web')],{stdio:'ignore'});
 let browser;
 try {
  for(let i=0;i<30;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}
  browser=await chromium.launch({executablePath:process.env.KOMBAX_CHROMIUM_PATH||process.env.KOMBAX_BROWSER_PATH||chromium.executablePath(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const width of [360,390,430,768,1280]){
   const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.fulfill({status:200,body:'[]',contentType:'application/json'}));
   await page.goto(origin);
   const result=await page.evaluate(async()=>{
    const {repos}=await import('/js/core/repositories.js'),{state}=await import('/js/core/state.js'),{backend}=await import('/js/core/backend.js'),{setAppHtml}=await import('/js/ui/components.js'),{renderKombaxSocial}=await import('/js/modules/kombax-social.js'),{setActiveIdentity}=await import('/js/core/identity-context.js');
    setAppHtml('<main id="main-view"></main>');
    state.session={id:'qa-social',club_id:'clubA',scope:'club',rol:'direccion',roles:['direccion']};
    const actor={id:'actorA',sujeto_tipo:'club',perfil_tipo:'club',nombre_publico:'Club A',club_id:'clubA',club_nombre:'Club A',network_enabled:true,publication_enabled:true,profile_state:'activo'};
    let profiles=[actor],calls=[],deny=false,promotions=0,delay=false;window.UW_CONFIG.release.backendCapabilities.socialClubFeed=true;
    setActiveIdentity(actor.id);sessionStorage.removeItem('kombax_social_view');
    repos.kombaxSocial.status=async()=>({status:'activa',eligible:true});repos.kombaxSocial.myProfiles=async()=>profiles;repos.kombaxSocial.networkProfiles=async()=>profiles;repos.kombaxSocial.minorConsentStatus=async()=>({mine:[],approvals:[]});repos.kombaxSocial.promotions=async()=>{promotions++;return [];};repos.kombaxSocial.audiences=async()=>[{audiencia:'publica',label:'Todo KOMBAX'},{audiencia:'club',target_club_id:'clubA',label:'Solo mi club'}];repos.kombaxSocial.quota=async()=>({active_posts:0,active_limit:30});
    const fixturePost=(id,text,audience,media_path=null)=>({id,texto:text,audiencia:audience,autor_id:'author',autor_nombre:'DEMO AUTHOR',autor_tipo:'club',tipo:'actualizacion',creado_en:'2026-12-25T10:00:00Z',likes_count:0,comentarios_count:0,media_tipo:'image',media_path});
    repos.kombaxSocial.mediaAccessUrl=async path=>{calls.push({name:'media',path});return '';};
    backend.globalReadRpc=async(name,args)=>{calls.push({name,args});if(name==='app_kombax_content_visible_r119')return args.p_ids;if(name==='app_kx_social_club_feed_v1'&&deny)throw Error('CLUB_SOCIAL_SCOPE_FORBIDDEN');if(name==='app_kx_social_club_feed_v1'&&delay){await new Promise(r=>setTimeout(r,200));return [fixturePost('secret','DEMO late private','club')];}if(['app_kx_social_context_feed_v1','app_kx_social_club_feed_v1'].includes(name)&&args.p_club_id==='clubA')return [fixturePost('club-persisted','DEMO persisted restricted post','club')];if(name==='app_kombax_social_feed_v238')return [fixturePost('secret-legacy','DEMO legacy private','club','secret-media'),fixturePost('public-legacy','DEMO legacy public','publica')];return [];};
    const check=(v,name)=>{if(!v)throw Error(name);};
    const waitFor=async(fn,name)=>{for(let i=0;i<80;i++){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error(name);};
    const select=mode=>document.querySelector('[data-kx-feed-scope="'+mode+'"]');
    await renderKombaxSocial();
    check(!!select('club')&&select('club').textContent.includes('Club A'),'club scope label');
    check(calls.some(x=>x.name==='app_kx_social_context_feed_v1'&&x.args.p_club_id==='clubA'),'global exact route');
    check(document.getElementById('main-view').textContent.includes('DEMO persisted restricted post'),'author reads stored private post');
    let initialPromos=promotions;
    select('club').click();await waitFor(()=>select('club')?.getAttribute('aria-pressed')==='true','click club');
    const req=calls.find(x=>x.name==='app_kx_social_club_feed_v1');
    check(req?.args.p_club_id==='clubA'&&req.args.p_social_id==='actorA','exact RPC arguments');
    check(promotions===initialPromos,'no global promos in club mode');check(document.getElementById('main-view').textContent.includes('DEMO persisted restricted post'),'club mode reads stored private post');
    const globalCount=()=>calls.filter(x=>x.name==='app_kx_social_context_feed_v1'||x.name==='app_kombax_social_feed_v238').length;
    let initial=globalCount();
    deny=true;await renderKombaxSocial();
    check(globalCount()===initial,'denied club feed never requests global');
    check(!!select('all'),'explicit manual global recovery available');
    deny=false;await renderKombaxSocial();
    delay=true;const pending=renderKombaxSocial();await new Promise(r=>setTimeout(r,25));setActiveIdentity('revoked');profiles=[];await renderKombaxSocial();await pending;delay=false;check(!document.getElementById('main-view').textContent.includes('DEMO late private'),'stale same-account club content ignored');
    profiles=[];await renderKombaxSocial();
    check(globalCount()===initial&&!select('club')&&!!select('all'),'revoked scope no global fallback or club selector');
    state.session={id:'qa-social',scope:'kombax',rol:'global',roles:['global']};
    profiles=[{id:'viewer',sujeto_tipo:'perfil_directo',perfil_tipo:'espectador',nombre_publico:'Viewer',network_enabled:true,club_id:'clubA'}];setActiveIdentity('viewer');
    await renderKombaxSocial();check(!select('club'),'spectator selector hidden');check(!document.getElementById('main-view').textContent.includes('DEMO persisted restricted post'),'spectator cannot see previous club content');
    const neutral=calls.filter(x=>x.name==='app_kx_social_context_feed_v1').at(-1);check(neutral.args.p_club_id===null&&neutral.args.p_social_id==='viewer','spectator actor exact, no club');
    window.UW_CONFIG.release.backendCapabilities.socialClubFeed=false;await renderKombaxSocial();check(calls.some(x=>x.name==='app_kombax_social_feed_v238'),'legacy rollout route');check(document.getElementById('main-view').textContent.includes('DEMO legacy public'),'public legacy visible: '+document.getElementById('main-view').textContent);check(!document.getElementById('main-view').textContent.includes('DEMO legacy private'),'legacy restricted not rendered');check(!calls.some(x=>x.name==='media'&&x.path==='secret-media'),'legacy restricted media not resolved');

    state.session={id:'qa-social',club_id:'clubA',scope:'club',rol:'direccion',roles:['direccion']};profiles=[actor];setActiveIdentity(actor.id);await renderKombaxSocial();
    let publications=0;repos.kombaxSocial.publish=async()=>{publications++;return {id:'unexpected'};};
    const input=document.getElementById('kx-social-quick-text'),audience=document.getElementById('kx-social-quick-audience');
    check(input&&audience,'author composer available');input.value='DEMO unsent private draft';input.dispatchEvent(new Event('input'));
    audience.value='club||clubA';document.getElementById('kx-social-quick-publish').click();
    const {clubFeedCopy}=await import('/js/i18n/social-club-feed-copy.js');await waitFor(()=>document.body.textContent.includes(clubFeedCopy('privateUnavailable')),'unavailable warning: '+JSON.stringify({audience:audience.value,button:document.getElementById('kx-social-quick-publish')?.disabled,publications}));
    check(publications===0&&input.value==='DEMO unsent private draft','disabled secure feed keeps private text and sends zero writes');
    return {calls:calls.length,overflow:document.documentElement.scrollWidth>innerWidth};
   });
   if(errors.length)throw Error(errors.join('\n'));
   if(result.overflow)throw Error('Horizontal overflow '+width);
   console.log('PASS browser',width,result.calls,'RPC routing controls');await page.close();
  }
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
