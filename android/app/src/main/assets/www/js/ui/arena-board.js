import {getLocale} from '../i18n/index.js';
import {arenaLabel} from '../i18n/training-arena-copy.js';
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
const css=`
.kx-arena{background:#090f18;color:#f2f6fc;border:1px solid #34465b;border-radius:18px;padding:clamp(12px,3vw,26px);display:grid;gap:14px;color-scheme:dark;min-width:0}
.kx-arena *{box-sizing:border-box;min-width:0;overflow-wrap:anywhere}
.kx-arena h2,.kx-arena p{margin:0;color:inherit}
.kx-arena header{display:grid;gap:5px;border-top:3px solid #548fff;padding:16px;background:linear-gradient(120deg,#243951,#111b29);border-radius:12px}
.kx-arena header strong{letter-spacing:.13em;color:#a8cdff;font-size:.8rem}
.kx-arena .arena-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.kx-arena .arena-metrics div{background:#152132;border:1px solid #34465b;padding:10px;border-radius:10px;display:grid;gap:4px}
.kx-arena .arena-metrics b{font-size:clamp(1.3rem,4vw,2rem);font-variant-numeric:tabular-nums}
.kx-arena small{color:#bdcbdb}
.kx-arena .arena-tools{display:flex;flex-wrap:wrap;gap:8px}
.kx-arena button,.kx-arena input,.kx-arena select{font:inherit;min-height:44px;background:#1c2b3d;color:#f2f6fc;border:1px solid #52677e;border-radius:9px;padding:8px 12px;max-width:100%}
.kx-arena button{cursor:pointer}
.kx-arena button:focus-visible,.kx-arena input:focus-visible,.kx-arena select:focus-visible{outline:3px solid #f4cf77;outline-offset:2px}
.kx-arena .arena-tools input{flex:1 1 160px}
.kx-arena .arena-bout{display:grid;gap:10px;padding:12px;background:#141e2b;border:1px solid #34465b;border-radius:12px}
.kx-arena .arena-bout[data-state=live]{border-color:#64e8ac;box-shadow:inset 3px 0 #64e8ac}
.kx-arena .arena-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
.kx-arena .arena-corners{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:stretch;gap:6px}
.kx-arena .arena-side{display:grid;gap:6px;text-align:center;padding:10px;border-radius:10px;border:1px solid #754352;background:#39212d}
.kx-arena .arena-side.blue{border-color:#426a96;background:#19344f}
.kx-arena .arena-side img{width:100%;height:clamp(65px,12vw,125px);object-fit:contain;display:block}
.kx-arena .arena-side .arena-initial{height:clamp(65px,12vw,125px);display:grid;place-items:center;font-size:2rem;color:#c4d2e3}
.kx-arena .arena-vs{align-self:center;font-weight:800;color:#bbc8d8}
.kx-arena .arena-winner{color:#84f1b6;font-weight:800}
.kx-arena .arena-result{font-weight:700;color:#e8d18c}
.kx-arena .arena-live{color:#83f0b5;font-weight:750}
.kx-arena .arena-list{display:grid;gap:10px}
.kx-arena .arena-ranking{display:grid;gap:6px;padding:12px;background:#141e2b;border:1px solid #34465b;border-radius:12px}
.kx-arena [hidden]{display:none!important}
.kx-arena .arena-ranking table{width:100%;border-collapse:collapse;text-align:left;color:#f2f6fc}
.kx-arena .arena-ranking th,.kx-arena .arena-ranking td{padding:9px 5px;border-bottom:1px solid #34465b}
.kx-arena:fullscreen{overflow:auto;border-radius:0;padding:clamp(16px,4vw,48px)}
.kx-arena .arena-sponsors{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.kx-arena .arena-sponsors span{padding:10px;border:1px solid #34465b;border-radius:8px;background:#162337;font-weight:650}
.kx-arena .arena-tools button[aria-pressed=true]{border-color:#64e8ac;background:#174a38}

@media(min-width:950px){.kx-arena .arena-list{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;
const node=(tag,value='',cls='')=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n};
export function mountArena(host,{title,initial=[],load,isCurrent=()=>true,onFight,onProfile,photoUrl=()=>'',privateEvent=false,interval=10000,sponsors=[],allowPresentation=false,eventId='',subscribe=null}={}){
 if(!host||!isCurrent())return {dispose(){}};
 const A=source=>arenaLabel(source,getLocale());
 if(!document.getElementById('kx-arena-style')){const style=node('style',css);style.id='kx-arena-style';document.head.append(style)}
 let rows=initial,disposed=false,busy=false,timer=null,lastSignature='',showRanking=false,queued=false,partnerNames=sponsors,live=null,authorizedView=!privateEvent&&initial.length>0;
 host.classList.add('kx-arena');
 const header=node('header');header.append(node('strong','KOMBAX ARENA'),node('h2',!privateEvent&&title?title:A('Cartelera y resultados')),node('small',privateEvent?A('Evento privado · acceso autorizado'):A('Cartelera y resultados oficiales')));
 const metrics=node('div','','arena-metrics'),tools=node('div','','arena-tools'),status=node('small',A('Actualización automática cada 10 s')),list=node('div','','arena-list');
 status.setAttribute('role','status');
 const search=node('input');search.type='search';search.placeholder=A('Buscar peleador o club');search.setAttribute('aria-label',A('Buscar peleador o club'));
 const select=node('select');select.setAttribute('aria-label',A('Estado del combate'));for(const [v,l] of [['all',A('Todos')],['live',A('En curso')],['done',A('Resultados')],['wait',A('Próximos')]]){const o=node('option',l);o.value=v;select.append(o)}
 const ring=node('select');ring.setAttribute('aria-label',A('Ring o tatami'));
 const refresh=node('button',A('Actualizar'));refresh.type='button';tools.append(search,select,ring,refresh);const ranking=node('section','','arena-ranking');ranking.hidden=true;
 const rankToggle=node('button',A('Victorias por club'));rankToggle.type='button';rankToggle.setAttribute('aria-pressed','false');tools.append(rankToggle);
 rankToggle.onclick=()=>{showRanking=!showRanking;rankToggle.setAttribute('aria-pressed',String(showRanking));draw()};
 if(allowPresentation){const full=node('button',A('Pantalla completa'));full.type='button';full.onclick=async()=>{if(!valid())return;try{if(document.fullscreenElement===host)await document.exitFullscreen();else await host.requestFullscreen()}catch{status.textContent=A('Pantalla completa no disponible')}};tools.append(full)}
 const partnerStrip=node('section','','arena-sponsors');
 function drawSponsors(){partnerStrip.replaceChildren();const names=[...new Set(partnerNames.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()))].slice(0,30);if(names.length){partnerStrip.append(node('small',A('Patrocinadores')));for(const name of names)partnerStrip.append(node('span',name))}}
 host.replaceChildren(header,metrics,tools,status,list,ranking,partnerStrip);
 const valid=()=>!disposed&&host.isConnected&&isCurrent();
 function clear(){authorizedView=false;rows=[];partnerNames=[];search.value='';ring.replaceChildren();header.querySelector('h2').textContent=A('Cartelera y resultados');metrics.replaceChildren();list.replaceChildren();ranking.replaceChildren();partnerStrip.replaceChildren();status.textContent=A('Información no disponible');}
 function draw(){
  if(!valid()||!authorizedView)return;header.querySelector('h2').textContent=title||A('Cartelera y resultados');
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
 function dispose(){if(disposed)return;disposed=true;clearTimeout(timer);live?.dispose();observer.disconnect();document.removeEventListener('visibilitychange',wake);contextEvents.forEach(e=>window.removeEventListener(e,changed));clear()}
 async function tick(){if(disposed)return;if(!valid()){dispose();return}if(busy){queued=true;return}clearTimeout(timer);busy=true;try{if(!document.hidden){const next=await load();if(!valid()){dispose();return}const data=Array.isArray(next)?{rows:next,sponsors:[]}:next;if(!Array.isArray(data?.rows)||!Array.isArray(data?.sponsors))throw Error('Arena unavailable');const signature=JSON.stringify(data);if(!authorizedView||signature!==lastSignature){authorizedView=true;rows=data.rows;partnerNames=data.sponsors;lastSignature=signature;draw()}status.textContent=A('Actualizado ·')+' '+new Date().toLocaleTimeString(getLocale());}}catch{if(valid()){lastSignature='';clear();status.textContent=A('No se pudo verificar el acceso o actualizar los resultados.')}}finally{busy=false;if(valid()){const delay=queued?200:interval;queued=false;timer=setTimeout(tick,delay)}}}
 function wake(){if(!valid()){dispose();return}live?.wake();if(!document.hidden)void tick()}
 function changed(e){if(e.type!=='kx:arena-results-changed'||!valid()){dispose();return}if(e.type==='kx:arena-results-changed'&&(String(e.detail?.eventId)!==String(eventId)||e.detail?.privateEvent!==privateEvent))return;void tick()}
 const contextEvents=['kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed','kombax-account-context-changed','hashchange','popstate','kx:arena-results-changed'];
 const observer=new MutationObserver(()=>{if(!valid())dispose()});observer.observe(document.body,{childList:true,subtree:true});
 search.oninput=select.onchange=ring.onchange=draw;refresh.onclick=()=>void tick();document.addEventListener('visibilitychange',wake);contextEvents.forEach(e=>window.addEventListener(e,changed));draw();void tick();try{live=subscribe?.({current:valid,onRefresh:()=>void tick()})||null;}catch{}return {dispose};
}
