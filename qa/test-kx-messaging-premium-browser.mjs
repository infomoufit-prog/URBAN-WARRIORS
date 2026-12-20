import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';
const root=path.resolve(import.meta.dirname,'../web');
const {chromium}=await import(pathToFileURL(process.env.KX_PLAYWRIGHT_MODULE));
const context=vm.createContext({});
const mod=new vm.SourceTextModule(await fs.readFile(path.join(root,'js/ui/conversation-ui.js'),'utf8'),{context});
const labels={'navigation.inbox.socialTitle':'Combat Social','navigation.inbox.socialBody':'Contactos y conversaciones privadas','navigation.inbox.showcaseTitle':'Showcase','navigation.inbox.showcaseBody':'Consultas comerciales','navigation.routes.events':'Events','navigation.inbox.private':'Conversaciones privadas','navigation.inbox.groupsTitle':'Grupos y Avisos','navigation.inbox.groupsBody':'Comunicaciones del club'};
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const mocks={'../core/utils.js':{esc},'../core/state.js':{state:{session:{}}},'./icons.js':{icon:i=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="4" y="4" width="16" height="14" rx="4"/><path d="M8 9h8M8 13h5"/></svg>'},'../i18n/index.js':{getLocale:()=>'es',t:k=>labels[k]||k},'../i18n/messaging-overview-copy.js':{MESSAGING_OVERVIEW_COPY:{es:['Mensajería','Tus conversaciones, en un solo espacio.']}}};
await mod.link(k=>new vm.SyntheticModule(Object.keys(mocks[k]),function(){for(const [n,v] of Object.entries(mocks[k]))this.setExport(n,v)},{context}));
await mod.evaluate();
const {messagingCards,messagingHeader,messagingChannelHeader,threadIdentityCard,chatInitialsAvatar}=mod.namespace;
const index=await fs.readFile(path.join(root,'index.html'),'utf8');
const links=[...index.matchAll(/<link\s+rel="stylesheet"\s+href="\.\/(css\/[a-zA-Z0-9._-]+\.css)(?:\?[^"]*)?"/g)].map(([,href])=>'<link rel="stylesheet" href="/'+href+'">').join('');
assert(links.includes('kombax-premium.css'));
const nav='<button type="button" class="btn btn-ghost">Volver</button>';
const identity=key=>threadIdentityCard(key,{name:'Equipo KOMBAX',subtitle:'Conversación de demostración'});
const msg='Mensaje de coordinación para el próximo entrenamiento. '+ 'TextoLargoSinEspacios'.repeat(7);
const bubble=(base,own=false)=>'<article class="'+base+(own?' own':' other')+'"><small>'+chatInitialsAvatar(own?'Mi cuenta':'Alex Rivera')+(own?'Mi cuenta':'Alex Rivera')+' · 16:40</small><p>'+esc(msg)+'</p></article>';
const composer='<div class="kx-contact-composer"><textarea rows="3" placeholder="Escribe un mensaje…"></textarea><div><small>Enter para enviar</small><button class="btn btn-primary" type="button" id="kx-contact-send">Enviar</button></div></div>';
const thread=key=>'<section class="kx-contact-thread '+key+'-channel"><header>'+identity(key)+'<span class="kx-chat-live-state" data-state="ok">Actualización automática</span></header><div class="kx-contact-message-list">'+bubble('kx-contact-message')+bubble('kx-contact-message',true)+'</div>'+composer+'</section>';
const card='<article class="kx-message-card social"><header><div><span class="page-kicker">SOCIAL</span><strong>Alex Rivera</strong></div></header><p>Entrenamiento del sábado</p><div class="kx-contact-meta"><b>2 nuevos</b></div><div class="row-actions"><button class="btn btn-ghost" data-contact-open aria-pressed="true">Abrir conversación</button></div></article>';
const fixtures={
 overview:'<div class="kx-conversations-page kx-messaging-home">'+messagingHeader(nav)+messagingCards({showEvents:true,showGroups:true,eventCopy:{body:'Organización de eventos'}})+'</div>',
 social:'<div class="kx-conversations-page">'+messagingChannelHeader('social',nav)+'<div class="kx-inbox-work kx-inbox-work-social" data-thread-open="true"><div id="kombax-contact-list"><div class="kombax-contact-list">'+card+'</div></div><section class="kx-inbox-detail"><button class="btn btn-ghost kx-inbox-back">Volver</button><div class="kx-inbox-thread">'+thread('social')+'</div></section></div></div>',
 showcase:'<div class="kx-conversations-page kx-showcase-messaging">'+messagingChannelHeader('showcase',nav)+'<div class="kx-showcase-inquiry-list"><article><div><strong>Guantes de competición</strong><small>Proveedor · 2 mensajes</small></div><button class="btn btn-primary">Abrir consulta</button></article></div><div class="kx-showcase-inquiry-identity">'+identity('showcase')+'</div><div class="kx-showcase-inquiry-thread">'+bubble('')+bubble('is-own')+'</div></div>',
 groups:messagingChannelHeader('groups',nav)+'<section class="card kx-live-group"><aside><div class="kx-live-tabs"><button class="btn" aria-pressed="true">Grupos</button><button class="btn">Avisos</button></div><button class="btn btn-ghost kx-live-room" aria-pressed="true">Equipo técnico</button></aside><div class="kx-live-thread"><header>'+identity('groups')+'<button class="btn btn-ghost">Actualizar</button></header><div class="kx-live-messages">'+bubble('')+bubble('',true)+'</div><form data-form="message"><label>Mensaje<textarea required></textarea></label><button class="btn btn-primary">Enviar</button></form></div></section>',
 events:'<div class="kx-conversations-page kx-events-inbox">'+messagingChannelHeader('events',nav)+'<div class="kx-inbox-event-workspace"><section class="kx-inbox-event-list"><button class="card kx-event-inbox-link" aria-pressed="true">Velada KOMBAX</button></section><div class="kx-inbox-event-pane"><section class="card kx-event-participant-chat"><header class="kx-event-chat-head"><div class="kx-event-chat-identity">'+identity('events')+'</div><div class="kx-event-chat-actions"><button class="btn btn-ghost">Actualizar</button></div></header><div class="kx-event-chat-history">'+bubble('kx-event-bubble')+bubble('kx-event-bubble',true)+'</div><form class="kx-event-chat-compose"><label>Mensaje<textarea required></textarea></label><button class="btn btn-primary">Enviar</button></form></section></div></div></div>',
 workspace:'<main id="event-workspace-r323"><div class="ew-grid"><aside><nav><button aria-pressed="true">Organización</button></nav></aside><section class="ew-panel ew-active"><header class="ew-pan-head">'+identity('events')+'</header><div class="ew-history">'+bubble('')+bubble('ew-own')+'</div><form class="ew-inline"><textarea></textarea><button class="ew-primary">Enviar</button></form></section></div></main>'
};
const selectors={social:['.kx-contact-message.own','.kx-contact-message.other','.kx-contact-composer textarea','#kx-contact-send'],showcase:['.kx-showcase-inquiry-thread>article.is-own','.kx-showcase-inquiry-thread>article.other',null,'.kx-showcase-inquiry-list button'],groups:['.kx-live-messages article.own','.kx-live-messages article.other','form[data-form=message] textarea','form[data-form=message] button'],events:['.kx-event-bubble.own','.kx-event-bubble.other','.kx-event-chat-compose textarea','.kx-event-chat-compose button'],workspace:['.ew-history article.ew-own','.ew-history article.other','.ew-inline textarea','.ew-inline button']};
const types={'.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/'){const surface=u.searchParams.get('surface')||'overview';res.setHeader('content-type','text/html');return res.end('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+links+(surface==='groups'?'<link rel="stylesheet" href="/css/kx-live-groups.css">':'')+(surface==='workspace'?'<link rel="stylesheet" href="/css/event-workspace-r323.css">':'')+'<style>body{margin:0}#fixture{max-width:1480px;margin:auto;padding:12px;box-sizing:border-box}</style><body><main id="fixture">'+fixtures[surface]+'</main></body></html>');}
 const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+path.sep))throw Error('outside fixture');
 res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.KX_QA_CHROME||undefined,headless:true,args:['--disable-background-networking']});
await fs.mkdir('qa-output/messaging-premium',{recursive:true});
try{
 for(const width of [360,768,1440]){
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
   let outside=0;await page.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():(outside++,route.abort()));
   for(const surface of Object.keys(fixtures)){
     await page.goto(origin+'/?surface='+surface);
     // The actual selector hides groups until the permission gate has resolved.
     if(surface==='overview'){assert(await page.locator('[data-kx-conversations-club-groups]').isHidden());await page.locator('[data-kx-conversations-club-groups]').evaluate(el=>el.hidden=false);assert.equal(await page.locator('.kx-messaging-art-tile:visible').count(),4);}
     const metrics=await page.evaluate(()=>({body:document.documentElement.scrollWidth,viewport:innerWidth}));
     assert(metrics.body<=metrics.viewport+2,surface+' horizontal overflow at '+width+': '+JSON.stringify(metrics));
     if(surface!=='overview'){
       const [own,other,field,send]=selectors[surface];
       const values=await page.locator(own).evaluate((el,other)=>{const a=getComputedStyle(el),b=getComputedStyle(document.querySelector(other));const ownRect=el.getBoundingClientRect(),otherRect=document.querySelector(other).getBoundingClientRect();return {own:a.alignSelf,other:b.alignSelf,bg:a.backgroundImage,accent:a.getPropertyValue('--kxc-accent').trim(),ownRight:ownRect.right,otherRight:otherRect.right,ownLeft:ownRect.left,otherLeft:otherRect.left}},other);
       assert.match(values.own,/^(flex|flow)-end$/,surface+' own aligned');
       assert.match(values.other,/^(flex|flow)-start$/,surface+' other aligned');
       assert(values.ownRight>values.otherRight+2&&values.ownLeft>values.otherLeft+2,surface+' measured bubble positions '+JSON.stringify(values));
       assert(values.bg.includes('gradient')&&values.accent,surface+' premium style');
       assert((await page.locator(send).boundingBox()).height>=43,surface+' accessible send button');
       if(field)assert.equal(await page.locator(field).evaluate(el=>getComputedStyle(el).fontSize),'16px');
     }
     await page.screenshot({path:'qa-output/messaging-premium/'+surface+'-'+width+'.png',fullPage:true});
     console.log('PASS premium visual fixture',surface,width);
   }
   if(width===360){await page.goto(origin+'/?surface=social');assert(await page.locator('#kombax-contact-list').isHidden());await page.locator('.kx-inbox-work').evaluate(el=>el.dataset.threadOpen='false');assert(await page.locator('.kx-inbox-detail').isHidden());assert(await page.locator('#kombax-contact-list').isVisible());}
   assert.equal(outside,0,'no production network traffic');await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
console.log('PASS messaging premium 18 viewport/surface combinations; fixture data only; no live account or external calls.');
