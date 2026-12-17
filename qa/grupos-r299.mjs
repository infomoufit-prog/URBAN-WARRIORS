import {createGroups} from '../js/modules/kombax-groups-model.mjs';
import {icon} from '../js/ui/icons.js';
(function boot(createGroups, icon) {
const $=s=>document.querySelector(s), root=$('#groups'), dialog=$('#groups-dialog');
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const query=new URLSearchParams(location.search);
const context=query.get('context')||'';
const demo=createGroups({member:query.get('role')==='member',context});
const contextCopy={
 direction:'Coordina a tu equipo, publica avisos y organiza clases y eventos.',
 member:'Habla con tu clase y consulta los avisos oficiales de tu club.',
 family:'Consulta los avisos y horarios de las clases que tienes vinculadas.',
 professional:'Coordina sesiones, comparte novedades y habla con los colaboradores de tu equipo.',
 brand:'Organiza a tu equipo. Las consultas de clientes siguen en Showcase.',
 event:'Coordina a la organización por separado de los avisos a inscritos.',
 federation:'Comunica novedades a los representantes de tus clubes afiliados.'
};
const cards={event:{label:'EVENTO · KOMBAX EVENTS',name:'Seminario Atlas',sub:'Sábado · 11:00 · Club Atlas'}, product:{label:'PRODUCTO · SHOWCASE',name:'Guantes Atlas Pro',sub:'Ficha de catálogo · Ejemplo'}};
const glyph=(n,size=18)=>icon(n,{size});
let scope=demo.spaces[0].id, group=demo.spaces[0].groups.find(g=>g.kind==='group')?.id||demo.spaces[0].groups[0].id, tab=demo.spaces[0].groups.find(g=>g.id===group).kind, reply=null, card=null, draft='', image=null, searching=false, filter='', mobileThread=false,bannerTimer;
const S=()=>demo.spaces.find(x=>x.id===scope);
const G=()=>S().groups.find(g=>g.id===group);
const rows=()=>demo.read(scope,group);
const inbox=[
 {s:'club',g:'general',i:'m1',title:'Mensaje de Coordinación'},
 {s:'club',g:'general',i:'m2',title:'Nuevo mensaje · Seminario Atlas'},
 {s:'club',g:'avisos',i:'m3',title:'Cambio de horario'},
 {s:'event',g:'staff',i:'m4',title:'Nuevo mensaje · Equipo de recepción'},
 {s:'brand',g:'equipo',i:'m5',title:'Nuevo mensaje · Ficha de producto'},
 ...(context==='professional'?[{s:'pro',g:'equipo-pro',i:'m6',title:'Nuevo mensaje · Sesión del viernes'}]:[])
];
const readIds=new Set();
const visibleInbox=()=>inbox.filter(n=>demo.read(n.s,n.g).some(m=>m.id===n.i));
const unreadIn=(s,g)=>visibleInbox().filter(n=>n.s===s&&n.g===g&&!readIds.has(n.i)).length;
const bellEntries=()=>visibleInbox().filter(n=>!demo.muted(n.s,n.g));
const unreadCount=()=>bellEntries().filter(n=>!readIds.has(n.i)).length+(demo.spaces.some(s=>s.id==='club')?1:0);
function markGroup(s,g){for(const n of visibleInbox())if(n.s===s&&n.g===g)readIds.add(n.i);}
function jump(i){const el=root.querySelector('[data-message="'+i+'"]');el?.scrollIntoView({block:'center'});el?.setAttribute('tabindex','-1');el?.focus({preventScroll:true});el?.classList.add('kg-highlight');}
function showInbox(){
 const feed=bellEntries();
 const item=(n)=>{
  const space=demo.spaces.find(x=>x.id===n.s), g=space.groups.find(x=>x.id===n.g), r=readIds.has(n.i);
  const title=g.kind==='notice'?'Aviso oficial':'Chat';
  return '<button class="kg-inbox-entry" data-inbox="'+n.i+'"'+(r?'':' data-unread="true"')+'><span class="kg-inbox-meta">'+title+' · '+E(space.name)+' / '+E(g.name)+'</span><strong>'+E(n.title)+'</strong><span class="kg-inbox-state">'+(r?'Leída':'Sin leer')+'</span></button>';
 };
 open('Notificaciones','<div class="kg-inbox"><p class="kg-inbox-caption">Los avisos de tus espacios aparecen aquí. Los grupos silenciados no aumentan el contador.</p>'+feed.slice().reverse().map(item).join('')+(demo.spaces.some(s=>s.id==='club')?'<section class="kg-notice"><strong>Aviso de cobro · Privado</strong><p>Recordatorio personal de prueba. No se publica en grupos.</p></section>':'')+'</div>');
}
const msg=i=>rows().find(m=>m.id===i);
const safe=fn=>{try{fn();}catch(e){announce(e.message);}};
let toneContext=null;
const alertPrefs=new Map();
const alertKey=()=>scope+':'+group;
const alertStorage=()=> 'kx-qa-grupos-alertas:'+ (demo.member?'miembro:':'equipo:')+alertKey();
function readAlertPrefs(){
 if(!alertPrefs.has(alertKey())){
  let p;try{p=JSON.parse(sessionStorage.getItem(alertStorage()));}catch{}
  alertPrefs.set(alertKey(),{sound:p?.sound===true,vibration:p?.vibration===true});
 }
 return alertPrefs.get(alertKey());
}
function toggleAlert(kind){
 const p=readAlertPrefs();p[kind]=!p[kind];try{sessionStorage.setItem(alertStorage(),JSON.stringify(p));}catch{}
}
const hasSound=()=>typeof (window.AudioContext||window.webkitAudioContext)==='function';
const hasVibration=()=>typeof navigator.vibrate==='function';
async function ensureSound(){
 if(!hasSound())return false;
 try{const Audio=window.AudioContext||window.webkitAudioContext;toneContext??=new Audio();if(toneContext.state!=='running')await toneContext.resume();return toneContext.state==='running';}catch{return false;}
}
function soundPing(){
 try{
  if(toneContext?.state!=='running')return false;
  const start=toneContext.currentTime;
  for(const [offset,hz] of [[0,620],[.12,790]]){
   const oscillator=toneContext.createOscillator(), gain=toneContext.createGain(), at=start+offset;
   oscillator.type='sine'; oscillator.frequency.value=hz;
   gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.07,at+.018);gain.gain.exponentialRampToValueAtTime(.0001,at+.11);
   oscillator.connect(gain);gain.connect(toneContext.destination);oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
   oscillator.start(at);oscillator.stop(at+.115);
  }return true;
 }catch{return false;}
}
async function testGroupAlert(){
 const s=scope,g=group;
 if(demo.muted(s,g)){announce('El grupo está silenciado. Reactiva los avisos para probarlos.');return;}
 const {sound,vibration}=readAlertPrefs();
 if(!sound&&!vibration){announce('Activa sonido o vibración antes de probar.');return;}
 let vibrating=false;
 if(vibration&&hasVibration())try{vibrating=navigator.vibrate([75,60,75])===true;}catch{}
 const playing=sound&&await ensureSound()&&scope===s&&group===g&&!demo.muted(s,g)&&soundPing();
 const activated=[playing?'sonido':'',vibrating?'vibración':''].filter(Boolean).join(' y ');
 announce(activated?'Prueba activada: '+activated+'.':'El dispositivo o navegador no permite este aviso en la vista previa.');
}
function showAlertSettings(){
 const p=readAlertPrefs();
 const muted=demo.muted(scope,group);
 const button=(kind,label,on,supported)=>'<button data-alert-mode="'+kind+'" role="switch" aria-checked="'+on+'"'+(supported?'':' disabled')+'><span>'+label+'</span><b>'+(supported?(on?'Activado':'Desactivado'):'No disponible')+'</b></button>';
 const body='<p>Elige cómo te avisa este grupo. Puedes dejar la campana visible sin sonido ni vibración.</p><div class="kg-alert-switches">'+button('sound','Sonido',p.sound,hasSound())+button('vibration','Vibración',p.vibration,hasVibration())+'</div><p>'+(muted?'Grupo silenciado: no sonará ni vibrará.':'Prueba local con la página abierta. No envía notificaciones reales.')+'</p><div class="kg-dialog-actions"><button data-action="test-group-alert">Probar aviso</button><button data-action="mute">'+(muted?'Reactivar avisos':'Silenciar grupo')+'</button></div>';
 if(dialog.open&&dialog.dataset.screen==='group-alerts')dialog.innerHTML='<div class="kg-dialog-head"><h2>Avisos de este grupo</h2><button aria-label="Cerrar" data-action="dismiss">×</button></div>'+body;
 else open('Avisos de este grupo',body);
 dialog.dataset.screen='group-alerts';
}
function announce(t){clearTimeout(bannerTimer);$('#groups-status').textContent=t;$('#kg-toast')?.remove();const b=document.createElement('div');b.id='kg-toast';b.textContent=t;document.body.append(b);bannerTimer=setTimeout(()=>b.remove(),4100);}
function switchTo(g){draft=''; reply=card=null; if(image)URL.revokeObjectURL(image); image=null; group=g?.id??''; tab=g?.kind??tab; filter='';searching=false;mobileThread=!!g;render();}
function cardMarkup(k){const c=cards[k];return c?`<button class="kg-reference" data-card="${k}"><span class="kg-reference-icon">${glyph(k==='event'?'calendar':'bag',24)}</span><span><small>${c.label}</small><strong>${c.name}</strong><span>${c.sub}</span></span><span aria-hidden="true">↗</span></button>`:'';}
function message(m){const quote=msg(m.reply),own=m.author===demo.me;return `<article class="kg-msg ${own?'kg-own':''}" data-message="${E(m.id)}">
 ${own?'':`<span aria-hidden="true" class="kg-avatar">${E(m.name.charAt(0))}</span>`}<div class="kg-msgmain">
 <div class="kg-bubble"><header><b>${E(m.name)}</b><time>${E(m.time)}${m.edited?' · editado':''}</time></header>
 ${quote?`<button type="button" class="kg-quote" data-jump="${E(quote.id)}"><strong>${E(quote.name)}</strong> ${E(quote.text.slice(0,90)||'Archivo compartido')}</button>`:''}
 ${m.text?`<p>${E(m.text)}</p>`:''}${m.image?`<img class="kg-photo" alt="Imagen adjunta al mensaje" src="${E(m.image)}">`:''}${cardMarkup(m.card)}</div>
 <div class="kg-actions"><button title="Me gusta" aria-label="Me gusta" aria-pressed="${m.liked}" data-like="${E(m.id)}">♡ ${m.likes+(m.liked?1:0)}</button>
 ${demo.mayPost(scope,group)?`<button data-reply="${E(m.id)}">↩ Responder</button>`:''}<button aria-label="Opciones de mensaje" data-options="${E(m.id)}">•••</button></div></div></article>`;}
function render(focus='',preserve=false){
 const old=$('#kg-log')?.scrollTop??0, g=G(), pin=msg(demo.pin(scope,group)), m=msg(reply);
 const list=S().groups.filter(x=>x.kind===tab), all=rows().filter(x=>!filter||[x.text,x.name,cards[x.card]?.name].some(a=>String(a??'').toLocaleLowerCase('es').includes(filter.toLocaleLowerCase('es'))));
 root.innerHTML=`<div class="kg-wrap"><a class="kg-skip" href="#kg-heading">Ir al grupo</a><header class="kg-hero"><div class="kg-hero-copy">
 <p class="kg-kicker">KOMBAX <i></i> ESPACIO PRIVADO</p><h1 tabindex="-1">Grupos y avisos</h1><p class="kg-hero-summary"><strong>Tu gente, al día.</strong> ${E(contextCopy[context]||'Habla con tu equipo, coordina clases y organiza eventos sin salir de Kombax.')}</p>
 <ul class="kg-hero-pills" aria-label="Qué puedes hacer"><li>${glyph('users',15)} Equipos y clubes</li><li>${glyph('calendar',15)} Clases y eventos</li><li>${glyph('bell',15)} Avisos oficiales</li></ul></div>
 <img class="kg-hero-visual" src="/qa/kombax-grupos-cover.svg" width="650" height="340" alt="" aria-hidden="true" fetchpriority="high">
 <button class="kg-bell" data-action="bell" aria-label="Notificaciones, ${unreadCount()} sin leer">${glyph('bell')} <span>Notificaciones</span><b data-bell-count>${unreadCount()}</b></button></header>
 <div class="kg-preview">VISTA PREVIA LOCAL <span>Datos ficticios · No envía mensajes, avisos ni denuncias reales.</span></div>
 <section class="kg-work ${mobileThread?'kg-mobile-thread':''}"><aside class="kg-list" aria-label="Espacios y grupos">
 <label for="kg-scope">PUBLICAS COMO</label><select id="kg-scope">${demo.spaces.map(s=>`<option value="${s.id}" ${s.id===scope?'selected':''}>${E(s.name)} · ${E(s.role)}</option>`).join('')}</select>
 <div class="kg-tabs" aria-label="Tipo de canal"><button aria-pressed="${tab==='group'}" data-tab="group">Grupos</button><button aria-pressed="${tab==='notice'}" data-tab="notice">Avisos oficiales</button></div>
 <div class="kg-channel-list">${list.map(x=>`<button data-group="${E(x.id)}" class="kg-channel" ${group===x.id?'aria-current="true"':''}><span class="kg-channel-symbol">${x.kind==='notice'?'◇':'#'}</span><span><strong>${E(x.name)}</strong><small>${x.archived?'Archivado':x.count+' participantes'}${demo.muted(scope,x.id)?' · Silenciado':''}</small></span><span class="kg-channel-end">${unreadIn(scope,x.id)?'<b class="kg-unread" aria-label="'+unreadIn(scope,x.id)+' sin leer">'+unreadIn(scope,x.id)+'</b>':'<span aria-hidden="true">›</span>'}</span></button>`).join('')||'<p class="kg-empty">Todavía no hay canales de este tipo.</p>'}</div>
 ${demo.member?'':'<button class="kg-create" data-action="create">＋ Crear grupo o canal</button>'}
 <div class="kg-privacy">🔒 Solo personas autorizadas. Los datos de cobro siguen siendo privados.</div>
 </aside><section class="kg-chat" aria-label="Conversación">
 ${!g?'<p class="kg-empty">Selecciona un grupo para empezar.</p>':`<header class="kg-chatbar"><button class="kg-back" data-action="back" aria-label="Volver a grupos">‹</button><div class="kg-channel-symbol">${g.kind==='notice'?'◇':'#'}</div><div><h2 id="kg-heading" tabindex="-1">${E(g.name)}</h2><p>${E(g.description)}</p></div><div class="kg-tools"><button data-action="search" aria-label="Buscar mensajes" title="Buscar mensajes">${glyph('search')}</button><button data-action="details" aria-label="Información del grupo" title="Información del grupo">•••</button></div></header>
 ${searching?`<label class="kg-find">Buscar en este grupo <input id="kg-search" type="search" maxlength="80" value="${E(filter)}" placeholder="Mensaje o persona"></label>`:''}
 ${pin?`<button data-jump="${E(pin.id)}" class="kg-pinned">▸ Fijado · ${E(pin.text.slice(0,90)||'Archivo compartido')}</button>`:''}
 <div class="kg-log" id="kg-log" tabindex="0" role="log" aria-live="polite" aria-label="Mensajes"><div class="kg-date">HOY <span>·</span> CONVERSACIÓN DE PRUEBA</div>${all.length?all.map(message).join(''):`<p class="kg-empty">${filter?'No hay mensajes que coincidan.':'Todavía no hay mensajes.'}</p>`}</div>
 ${demo.mayPost(scope,group)?`<form class="kg-compose">
 ${m?`<div class="kg-pending"><span>Respondiendo a <b>${E(m.name)}</b></span><button type="button" aria-label="Quitar respuesta" data-action="clear-reply">×</button></div>`:''}
 ${card||image?`<div class="kg-pending"><span>${card?E(cards[card].name):'Imagen preparada'}</span><button type="button" aria-label="Quitar adjunto" data-action="clear-attach">×</button></div>`:''}
 <div class="kg-compose-row"><button type="button" data-action="attach" aria-label="Adjuntar contenido" title="Adjuntar contenido">＋</button><input id="kg-file" type="file" accept="image/jpeg,image/png,image/webp" hidden><label class="kg-sr" for="kg-draft">Escribe tu mensaje</label><textarea id="kg-draft" maxlength="1600" rows="2" placeholder="${g.kind==='notice'?'Escribe un aviso oficial…':'Escribe un mensaje…'}">${E(draft)}</textarea><button type="submit" class="kg-send">Enviar <span aria-hidden="true">➤</span></button></div></form>`:`<div class="kg-readonly">${g.archived?'Evento archivado · conversación de solo lectura.':demo.readOnly?'Familia · vista de consulta en la prueba.':'Canal oficial · solo publica el equipo autorizado.'}</div>`}`}</section></section>
 <div class="kg-footer"><span>Mensajería de trabajo · separada de Kombax Social y Showcase</span>${demo.member?'<a href="./grupos-r299.html">Simular dirección</a>':'<a href="?role=member">Probar como miembro</a>'}</div></div>`;
 if($('#kg-log'))$('#kg-log').scrollTop=preserve?old:$('#kg-log').scrollHeight;
 if(focus){const el=$(focus);el?.focus();if(el?.tagName==='INPUT'&&el.type==='search')el.setSelectionRange?.(el.value.length,el.value.length);}
}
function open(title,body){delete dialog.dataset.screen;if(dialog.open)dialog.close();dialog.innerHTML=`<div class="kg-dialog-head"><h2>${E(title)}</h2><button aria-label="Cerrar" data-action="dismiss">×</button></div>${body}`;dialog.showModal();}
function close(){if(dialog.open)dialog.close();}
function options(i){const m=msg(i);if(!m)return;open('Opciones del mensaje',`<div class="kg-dialog-actions">${demo.member?'':`<button data-pin="${E(i)}">Fijar mensaje</button>`}${m.author===demo.me?(demo.mayPost(scope,group)?`${m.text?`<button data-edit="${E(i)}">Editar mensaje</button>`:''}<button data-remove="${E(i)}">Borrar mi mensaje</button>`:''):`<button data-report="${E(i)}">Denunciar mensaje</button><button data-block="${E(i)}">Bloquear a ${E(m.name)}</button>`}</div>`);}
document.addEventListener('click',e=>safe(()=>{
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.alertMode==='sound'||d.alertMode==='vibration'){
  if(b.disabled)return;
  toggleAlert(d.alertMode);
  if(d.alertMode==='sound'&&readAlertPrefs().sound)void ensureSound();
  showAlertSettings();dialog.querySelector('[data-alert-mode="'+d.alertMode+'"]')?.focus();return;
 }
 if(d.tab){tab=d.tab;switchTo(S().groups.find(g=>g.kind===tab));mobileThread=false;render('[data-tab="'+tab+'"]');return;}
 if(d.inbox){
  const n=bellEntries().find(x=>x.i===d.inbox);if(!n)return;
  readIds.add(n.i);close();scope=n.s;const target=S().groups.find(g=>g.id===n.g);switchTo(target);
  jump(n.i);announce('Notificación leída.');return;
 }
 if(d.group){markGroup(scope,d.group);switchTo(S().groups.find(g=>g.id===d.group));$('#kg-heading')?.focus();return;}
 if(d.like){demo.like(scope,group,d.like);render('[data-like="'+d.like+'"]',true);return;}
 if(d.reply){reply=d.reply;render('#kg-draft',true);return;}
 if(d.jump){jump(d.jump);return;}
 if(d.card){const c=cards[d.card];open(c.name,`<p>${c.sub}</p><p>Ficha ficticia. En Kombax solo abriría si tienes permiso para verla.</p>`);return;}
 if(d.options){options(d.options);return;}
 if(d.pin){demo.setPin(scope,group,d.pin);close();render('',true);announce('Mensaje fijado.');return;}
 if(d.edit){open('Editar mensaje',`<form id="kg-edit" data-message="${E(d.edit)}"><label for="kg-edit-text">Mensaje</label><input id="kg-edit-text" value="${E(msg(d.edit).text)}" required maxlength="1600"><button class="kg-send">Guardar</button></form>`);return;}
 if(d.remove){open('Borrar tu mensaje',`<p>Se quitará de la conversación de prueba. Esta acción no se puede deshacer.</p><button class="kg-send" data-confirm-remove="${E(d.remove)}">Borrar mensaje</button>`);return;}
 if(d.confirmRemove){demo.remove(scope,group,d.confirmRemove);if(reply===d.confirmRemove)reply=null;close();render('',true);announce('Mensaje borrado en esta prueba.');return;}
 if(d.report){open('Denunciar mensaje',`<p>En esta prueba no se envía la denuncia a ninguna persona.</p><form id="kg-report" data-message="${E(d.report)}"><label for="kg-reason">Motivo</label><select id="kg-reason" required><option value="acoso">Acoso o amenaza</option><option value="privacidad">Privacidad</option><option value="spam">Spam</option><option value="otro">Otro motivo</option></select><button class="kg-send">Registrar denuncia de prueba</button></form>`);return;}
 if(d.block){open('Bloquear perfil',`<p>Dejarás de ver sus mensajes en este espacio de prueba. No se avisa a la otra persona.</p><button class="kg-send" data-confirm-block="${E(d.block)}">Confirmar bloqueo</button>`);return;}
 if(d.confirmBlock){demo.block(scope,group,d.confirmBlock);if(reply&&!msg(reply))reply=null;close();render('',true);announce('Perfil bloqueado en este espacio.');return;}
 if(d.attachCard){if(image)URL.revokeObjectURL(image);image=null;card=d.attachCard;close();render('#kg-draft',true);return;}
 switch(d.action){
 case 'dismiss':close();break;
 case 'back':mobileThread=false;render('[data-group="'+group+'"]');break;
 case 'search':searching=!searching;filter='';render(searching?'#kg-search':'[data-action=search]',true);break;
 case 'clear-reply':reply=null;render('#kg-draft',true);break;
 case 'clear-attach':if(image)URL.revokeObjectURL(image);image=card=null;render('#kg-draft',true);break;
 case 'attach':open('Compartir en Kombax',`<div class="kg-dialog-actions"><button data-action="file">Subir una imagen</button><button data-attach-card="event">Añadir tarjeta de evento</button><button data-attach-card="product">Añadir tarjeta de Showcase</button></div>`);break;
 case 'file':close();$('#kg-file').click();break;
 case 'create':open('Crear grupo o canal',`<form id="kg-create"><label for="kg-name">Nombre</label><input id="kg-name" required maxlength="60" placeholder="Ej. Equipo del sábado"><label for="kg-kind">Quién puede publicar</label><select id="kg-kind"><option value="group">Grupo · participantes</option><option value="notice">Avisos · equipo autorizado</option></select><p>Privado. Este grupo de prueba solo te incluye a ti.</p><button class="kg-send">Crear</button></form>`);break;
 case 'bell':showInbox();break;
 case 'alert-settings':showAlertSettings();break;
 case 'test-group-alert':void testGroupAlert();break;
 case 'details':open(G().name,`<p>${E(G().description)}</p><p>Acceso privado · ${G().count} participantes de prueba.</p><div class="kg-dialog-actions"><button data-action="alert-settings">Sonido y vibración</button><button data-action="mute">${demo.muted(scope,group)?'Reactivar avisos':'Silenciar grupo'}</button>${demo.blockedCount(scope)?'<button data-action="unblock">Deshacer bloqueos de prueba</button>':''}${scope==='event'&&!demo.member&&!G().archived?'<button data-action="archive">Archivar conversación de evento</button>':''}<button data-action="share">Preparar enlace privado</button></div>`);break;
 case 'mute':demo.toggleMute(scope,group);close();render('',true);announce(demo.muted(scope,group)?'Grupo silenciado.':'Avisos reactivados.');break;
 case 'unblock':demo.unBlock(scope);close();render('',true);announce('Bloqueos de prueba retirados.');break;
 case 'archive':open('Archivar conversación',`<p>El equipo podrá consultar el historial pero nadie publicará mensajes nuevos.</p><button class="kg-send" data-action="confirm-archive">Confirmar archivo</button>`);break;
 case 'confirm-archive':demo.close(scope,group);close();render();announce('Evento archivado en esta prueba.');break;
 case 'share':open('Compartir acceso',`<p>La vista local no genera invitaciones reales. En Kombax se compartiría un enlace que vuelve a verificar el acceso, nunca el contenido privado.</p>`);break;
 }
}));
document.addEventListener('submit',e=>{e.preventDefault();safe(()=>{if(e.target.matches('.kg-compose')){demo.post(scope,group,{text:draft,reply,card,image});draft='';reply=card=image=null;render('#kg-draft');announce('Mensaje publicado en la prueba.');}if(e.target.id==='kg-edit'){demo.edit(scope,group,e.target.dataset.message,$('#kg-edit-text').value);close();render('',true);announce('Mensaje editado.');}if(e.target.id==='kg-report'){const created=demo.report(scope,group,e.target.dataset.message,$('#kg-reason').value);close();announce(created?'Denuncia registrada en la prueba.':'Ese mensaje ya está denunciado en la prueba.');}if(e.target.id==='kg-create'){const g=demo.create(scope,$('#kg-name').value,$('#kg-kind').value);close();switchTo(g);$('#kg-heading')?.focus();}});});
document.addEventListener('input',e=>{if(e.target.id==='kg-draft')draft=e.target.value;if(e.target.id==='kg-search'){filter=e.target.value;const cursor=e.target.selectionStart;render('',true);const el=$('#kg-search');el.focus();try{el.setSelectionRange(cursor,cursor);}catch{}}});
document.addEventListener('change',e=>{if(e.target.id==='kg-scope'){scope=e.target.value;switchTo(S().groups.find(g=>g.kind===tab)||S().groups[0]);mobileThread=false;render('#kg-scope');}if(e.target.id==='kg-file'){const f=e.target.files[0];if(!f)return;if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024){announce('Elige una imagen JPG, PNG o WebP de hasta 5 MB.');return;}if(image)URL.revokeObjectURL(image);image=URL.createObjectURL(f);card=null;render('#kg-draft',true);}});
render();
})(createGroups,icon);
