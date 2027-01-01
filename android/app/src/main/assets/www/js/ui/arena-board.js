import {getLocale} from '../i18n/index.js';
import {arenaLabel} from '../i18n/training-arena-copy.js';
import {ensureArenaStyles,openArenaPresentation} from './arena-presentation.js';
// Arena: read-only projection of already authorized event data. No direct table access.
export function arenaRows(fights,participants=[],privateEvent=false){
 const people=new Map(participants.map(p=>[String(p.id),p]));
 return (Array.isArray(fights)?fights:[]).filter(f=>f&&f.id&&f.estado!=='cancelado').map(f=>{
 const side=k=>{const p=people.get(String(f['participante_'+k+'_id']));return {name:privateEvent?([p?.nombre,p?.apellidos].filter(Boolean).join(' ')||arenaLabel('Participante',getLocale())):(f[k+'_nombre']||arenaLabel('Competidor',getLocale())),club:privateEvent?(p?.club_origen||''):(f[k+'_club']||''),photo:privateEvent?'':(f[k+'_foto_url']||''),profile:privateEvent?'':(p?.estado_inscripcion==='aceptada'?p.competidor_social_profile_id||'':'')};};
 const official=privateEvent?f.estado==='finalizado':f.resultado_estado==='oficial';
 return {id:String(f.id),order:Number(f.orden)||0,ring:String(f.tatami_ring||''),category:[privateEvent?f.disciplina_texto:f.disciplina,privateEvent?f.categoria_texto:f.categoria,privateEvent?'':f.peso_texto].filter(Boolean).join(' · '),state:official?'done':f.estado==='en_curso'?'live':'wait',a:side('a'),b:side('b'),winner:official&&f.ganador_participante_id?(f.ganador_participante_id===f.participante_a_id?'a':f.ganador_participante_id===f.participante_b_id?'b':''):'',result:official?String(f.resultado||f.metodo_resultado||arenaLabel('Resultado registrado',getLocale())):''};
 }).sort((a,b)=>a.order-b.order);
}
// A wins table is not a medal table: only an explicit awarded title may imply medals.
export function arenaClubResults(rows){
 const map=new Map();
 for(const r of rows){if(r.state!=='done'||!['a','b'].includes(r.winner))continue;
 for(const k of ['a','b']){const club=r[k].club.trim();if(!club)continue;const x=map.get(club)||{club,wins:0,losses:0};x[k===r.winner?'wins':'losses']++;map.set(club,x)}}
 return [...map.values()].sort((a,b)=>b.wins-a.wins||a.losses-b.losses||a.club.localeCompare(b.club));
}
const node=(tag,value='',cls='')=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n};
export function mountArena(host,{title,initial=[],load,isCurrent=()=>true,onFight,onProfile,photoUrl=()=>'',privateEvent=false,interval=10000,sponsors=[],allowPresentation=false,eventId='',subscribe=null}={}){
 if(!host||!isCurrent())return {dispose(){}};
 const A=source=>arenaLabel(source,getLocale());
 ensureArenaStyles();
 let presentation=null,rows=initial,disposed=false,busy=false,timer=null,lastSignature='',showRanking=false,queued=false,partnerNames=sponsors,live=null,authorizedView=!privateEvent&&initial.length>0;
 host.classList.add('kx-arena');
 const header=node('header');header.append(node('strong',A('KOMBAX Arena · Resultados')),node('h2',!privateEvent&&title?title:A('Cartelera y resultados')),node('small',privateEvent?A('Evento privado · acceso autorizado'):A('Cartelera y resultados oficiales')));
 const metrics=node('div','','arena-metrics'),tools=node('div','','arena-tools'),status=node('small',A('Actualización automática cada 10 s')),list=node('div','','arena-list');
 status.setAttribute('role','status');
 const search=node('input');search.type='search';search.placeholder=A('Buscar peleador o club');search.setAttribute('aria-label',A('Buscar peleador o club'));
 const select=node('select');select.setAttribute('aria-label',A('Estado del combate'));for(const [v,l] of [['all',A('Todos')],['live',A('En curso')],['done',A('Resultados')],['wait',A('Próximos')]]){const o=node('option',l);o.value=v;select.append(o)}
 const ring=node('select');ring.setAttribute('aria-label',A('Ring o tatami'));
 const refresh=node('button',A('Actualizar'));refresh.type='button';tools.append(search,select,ring,refresh);const ranking=node('section','','arena-ranking');ranking.hidden=true;
 const rankToggle=node('button',A('Victorias por club'));rankToggle.type='button';rankToggle.setAttribute('aria-pressed','false');tools.append(rankToggle);
 rankToggle.onclick=()=>{showRanking=!showRanking;rankToggle.setAttribute('aria-pressed',String(showRanking));draw()};
 if(allowPresentation){const full=node('button',A(privateEvent?'Pantalla pública sin datos personales':'Pantalla completa'));full.type='button';full.disabled=!authorizedView;full.onclick=()=>{if(!valid()||!authorizedView||presentation)return;presentation=openArenaPresentation({title,privateEvent,photoUrl,isCurrent:()=>valid()&&authorizedView,onClose:()=>{presentation=null},origin:full});if(presentation){presentation.update(rows,status.textContent);void tick()}};tools.append(full);full.dataset.arenaPresentation='true'}
 const partnerStrip=node('section','','arena-sponsors');
 function drawSponsors(){partnerStrip.replaceChildren();const names=[...new Set(partnerNames.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()))].slice(0,30);if(names.length){partnerStrip.append(node('small',A('Patrocinadores')));for(const name of names)partnerStrip.append(node('span',name))}}
 host.replaceChildren(header,metrics,tools,status,list,ranking,partnerStrip);
 const valid=()=>!disposed&&host.isConnected&&isCurrent();
 function clear(){authorizedView=false;presentation?.clear();tools.querySelector('[data-arena-presentation]')?.setAttribute('disabled','');rows=[];partnerNames=[];search.value='';ring.replaceChildren();header.querySelector('h2').textContent=A('Cartelera y resultados');metrics.replaceChildren();list.replaceChildren();ranking.replaceChildren();partnerStrip.replaceChildren();status.textContent=A('Información no disponible');}
 function draw(){
  if(!valid()||!authorizedView)return;tools.querySelector('[data-arena-presentation]')?.removeAttribute('disabled');header.querySelector('h2').textContent=title||A('Cartelera y resultados');
  drawSponsors();metrics.replaceChildren();for(const [v,l] of [[rows.length,A('Combates')],[rows.filter(r=>r.state==='live').length,A('En curso')],[rows.filter(r=>r.state==='done').length,A('Resultados')]]){const d=node('div');d.append(node('b',String(v)),node('small',l));metrics.append(d)}
  const old=ring.value;ring.replaceChildren();for(const k of ['',...new Set(rows.map(r=>r.ring).filter(Boolean))]){const o=node('option',k||A('Todos los rings'));o.value=k;ring.append(o)}if([...ring.options].some(o=>o.value===old))ring.value=old;
  const q=search.value.trim().toLocaleLowerCase();list.replaceChildren();
  for(const r of rows.filter(r=>(select.value==='all'||r.state===select.value)&&(!ring.value||r.ring===ring.value)&&(!q||[r.a.name,r.b.name,r.a.club,r.b.club].join(' ').toLocaleLowerCase().includes(q)))){
   const box=node('article','','arena-bout');box.dataset.state=r.state;const top=node('div','','arena-row');top.append(node('small',[r.order?'#'+r.order:'',r.ring].filter(Boolean).join(' · ')),node('small',({live:A('● EN CURSO'),done:A('FINALIZADO'),wait:A('PRÓXIMO')})[r.state],r.state==='live'?'arena-live':''));box.append(top,node('small',r.category));
   const corners=node('div','','arena-corners');
   for(const k of ['a','b']){if(k==='b')corners.append(node('span','VS','arena-vs'));const p=r[k],side=node('div','','arena-side '+(k==='b'?'blue':'red'));const url=photoUrl(p.photo,p.name);if(url){const img=node('img');img.alt='';img.loading='lazy';img.src=url;img.onerror=()=>img.replaceWith(node('div',p.name.slice(0,2).toUpperCase(),'arena-initial'));side.append(img)}else side.append(node('div',p.name.slice(0,2).toUpperCase(),'arena-initial'));side.append(node('small',k==='a'?A('ESQUINA ROJA'):A('ESQUINA AZUL')));if(p.profile&&onProfile){const b=node('button',p.name);b.type='button';b.onclick=()=>{if(valid())onProfile(p.profile)};side.append(b)}else side.append(node('b',p.name));side.append(node('small',p.club));if(r.winner===k)side.append(node('span',A('GANADOR'),'arena-winner'));corners.append(side)}
   box.append(corners);if(r.result)box.append(node('p',r.result,'arena-result'));if(onFight){const b=node('button',A('Ver combate'));b.type='button';b.onclick=()=>{if(valid())onFight(r.id)};box.append(b)}list.append(box)
  }
  if(!list.children.length)list.append(node('p',A('No hay combates para estos filtros.')));
  ranking.hidden=!showRanking;ranking.replaceChildren();if(showRanking){ranking.append(node('h3',A('Victorias por club')),node('small',A('Balance de combates confirmados; no equivale a medallas ni clasificación federativa.')));const table=node('table'),head=node('tr');for(const h of [A('Club'),A('Victorias'),A('Derrotas')]){const th=node('th',h);th.scope='col';head.append(th)}const thead=node('thead');thead.append(head);table.append(thead);const tbody=node('tbody');for(const x of arenaClubResults(rows)){const tr=node('tr');tr.append(node('td',x.club),node('td',String(x.wins)),node('td',String(x.losses)));tbody.append(tr)}table.append(tbody);ranking.append(table)}
 }
 function dispose(){if(disposed)return;disposed=true;clearTimeout(timer);clear();presentation?.dispose();presentation=null;live?.dispose();observer.disconnect();document.removeEventListener('visibilitychange',wake);contextEvents.forEach(e=>window.removeEventListener(e,changed));clear()}
 async function tick(){if(disposed)return;if(!valid()){dispose();return}if(busy){queued=true;return}clearTimeout(timer);busy=true;try{if(!document.hidden){const next=await load();if(!valid()){dispose();return}const data=Array.isArray(next)?{rows:next,sponsors:[]}:next;if(!Array.isArray(data?.rows)||!Array.isArray(data?.sponsors))throw Error('Arena unavailable');const signature=JSON.stringify(data);if(!authorizedView||signature!==lastSignature){authorizedView=true;rows=data.rows;partnerNames=data.sponsors;lastSignature=signature;draw()}status.textContent=A('Actualizado ·')+' '+new Date().toLocaleTimeString(getLocale());presentation?.update(rows,status.textContent);}}catch{if(valid()){lastSignature='';clear();status.textContent=A('No se pudo verificar el acceso o actualizar los resultados.')}}finally{busy=false;if(valid()){const delay=queued?200:interval;queued=false;timer=setTimeout(tick,delay)}}}
 function wake(){if(!valid()){dispose();return}live?.wake();if(!document.hidden)void tick()}
 function changed(e){if(e.type!=='kx:arena-results-changed'||!valid()){dispose();return}if(e.type==='kx:arena-results-changed'&&(String(e.detail?.eventId)!==String(eventId)||e.detail?.privateEvent!==privateEvent))return;void tick()}
 const contextEvents=['kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed','kombax-account-context-changed','hashchange','popstate','kx:arena-results-changed'];
 const observer=new MutationObserver(()=>{if(!valid())dispose()});observer.observe(document.body,{childList:true,subtree:true});
 search.oninput=select.onchange=ring.onchange=draw;refresh.onclick=()=>void tick();document.addEventListener('visibilitychange',wake);contextEvents.forEach(e=>window.addEventListener(e,changed));draw();void tick();try{live=subscribe?.({current:valid,onRefresh:()=>void tick()})||null;}catch{}return {dispose};
}
