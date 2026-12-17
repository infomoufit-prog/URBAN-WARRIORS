window.UW_CONFIG={supabase:{url:location.origin+'/disabled',anonKey:'qa-only'}};
const {shell}=await import('/js/ui/components.js');
const {state}=await import('/js/core/state.js');
const {icon}=await import('/js/ui/icons.js');
const profiles={direction:'Dirección de club',member:'Miembro de club',family:'Familia',professional:'Profesional',brand:'Marca',event:'Organización de evento',federation:'Federación'};
const asked=new URLSearchParams(location.search).get('context');
const context=Object.hasOwn(profiles,asked)?asked:'direction';
state.session={id:'local-only',club_id:'club-fixture',rol:'direccion',club:{nombre:({professional:'Equipo Nova',brand:'Atlas Gear',event:'Open Kombax',federation:'Federación demo'})[context]||'Club Atlas'}};
const items=[
 {id:'profile',label:'Mi espacio',icon:icon('user')}, 
 {id:'social',label:'Kombax Social',icon:icon('network')},
 {id:'group-messaging',label:'Grupos y avisos',caption:'Mensajería oficial',icon:icon('megaphone')},
 {id:'discover',label:'Descubrir',icon:icon('search')},
 {id:'kombax-events',label:'Events',icon:icon('arena')},
 {id:'showcase',label:'Showcase',icon:icon('spotlight')}
];
const allowed=new Set(items.map(n=>n.id));
const initial=allowed.has(location.hash.slice(1))?location.hash.slice(1):'profile';
document.querySelector('#local-shell').innerHTML=shell(items,initial,[]);
const view=document.querySelector('#main-view');
view.innerHTML='<section id="local-other"><span class="kg-kicker">KOMBAX · VISTA LOCAL</span><h1 id="local-title" tabindex="-1"></h1><p id="local-description"></p><button id="local-profile-shortcut" class="btn btn-ghost" type="button" hidden></button></section><section id="local-chat"><div id="groups"></div><p id="groups-status" class="kg-sr" role="status"></p><dialog id="groups-dialog"></dialog></section>';
const other=document.querySelector('#local-other'),chat=document.querySelector('#local-chat');
const contextSwitch=document.createElement('label');
contextSwitch.className='kg-preview-context';contextSwitch.htmlFor='preview-context';
contextSwitch.innerHTML='Perfil de prueba <select id="preview-context">'+Object.entries(profiles).map(([id,name])=>'<option value="'+id+'"'+(id===context?' selected':'')+'>'+name+'</option>').join('')+'</select>';
view.before(contextSwitch);
contextSwitch.querySelector('select').addEventListener('change',e=>{const next=new URL(location.href);next.searchParams.set('context',e.target.value);next.hash='group-messaging';location.href=next;});
const shortcut=document.querySelector('#local-profile-shortcut');
const accessCopy={direction:'Grupos del club',member:'Chat de mi clase',family:'Avisos para familias',professional:'Chat de mi equipo',brand:'Chat del equipo de marca',event:'Coordinación del evento',federation:'Avisos a clubes afiliados'};
shortcut.textContent=accessCopy[context]+' · Mensajería oficial';
shortcut.addEventListener('click',()=>route('group-messaging',{focus:true,push:true}));
const labels={
 profile:['Mi espacio · '+profiles[context],'Acceso de prueba a la mensajería de trabajo de este perfil.'],
 social:['Kombax Social','Mensajes personales y comunidad. Esta prueba no abre conversaciones de la red social.'],
 discover:['Descubrir','Directorio deportivo. El chat oficial del club se abre desde Grupos y avisos.'],
 'kombax-events':['Events','Acceso independiente de la mensajería oficial.'],
 showcase:['Showcase','Las consultas de productos conservan su propio canal.']
};
const toggle=document.querySelector('#menu-btn'), sidebar=document.querySelector('#sidebar'), mark=document.querySelector('.app-shell');
function menu(on){mark.classList.toggle('sidebar-open',on);sidebar.classList.toggle('open',on);toggle.setAttribute('aria-expanded',String(on));}
function route(id,{focus=false,push=false}={}){
 if(!allowed.has(id))id='profile';
 const groups=id==='group-messaging';
 if(push&&location.hash!=='#'+id)history.pushState(null,'','#'+id);
 for(const b of document.querySelectorAll('.nav-global [data-nav]')){
  const on=b.dataset.nav===id;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 }
 other.hidden=groups;chat.hidden=!groups;shortcut.hidden=id!=='profile';toggle.removeAttribute('disabled');menu(false);view.scrollTop=0;
 if(groups){if(focus)chat.querySelector('h1')?.focus();return;}
 document.querySelector('#local-title').textContent=labels[id][0];
 document.querySelector('#local-description').textContent=labels[id][1];
 if(focus)document.querySelector('#local-title').focus();
}
toggle.addEventListener('click',()=>menu(toggle.getAttribute('aria-expanded')!=='true'));
document.querySelector('.nav-global').addEventListener('click',e=>{const id=e.target.closest('[data-nav]')?.dataset.nav;if(allowed.has(id))route(id,{focus:true,push:true});});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){menu(false);toggle.focus();}});
window.addEventListener('hashchange',()=>route(location.hash.slice(1),{focus:true}));
await import('/qa/grupos-r299.mjs');
route(initial);
