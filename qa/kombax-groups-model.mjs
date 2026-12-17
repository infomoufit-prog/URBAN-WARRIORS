const demo = [
 {id:'club', role:'Dirección', noun:'Club', name:'Club Atlas', initials:'CA', groups:[
  {id:'avisos', name:'Avisos del club', kind:'notice', count:36, description:'Información oficial para miembros.'},
  {id:'general', name:'Equipo Atlas', kind:'group', count:36, description:'El chat de los miembros de Club Atlas.'},
  {id:'muay', name:'Muay Thai · tarde', kind:'group', count:12, description:'Entrenos, horarios y dudas del grupo.'}]},
 {id:'event', role:'Organización', noun:'Evento', name:'Open Kombax', initials:'OK', groups:[
  {id:'staff', name:'Organización del Open', kind:'group', count:8, description:'Coordina al equipo del evento.'},
  {id:'inscritos', name:'Avisos a inscritos', kind:'notice', count:24, description:'Información oficial de la organización.'}]},
 {id:'fed', role:'Representante', noun:'Federación', name:'Federación de demostración', initials:'FD', groups:[
  {id:'federados', name:'Clubes afiliados', kind:'notice', count:9, description:'Información para representantes de clubes.'}]},
 {id:'pro', role:'Profesional', noun:'Profesional', name:'Equipo Nova', initials:'EN', groups:[
  {id:'equipo-pro', name:'Equipo de trabajo', kind:'group', count:3, description:'Conversación privada para coordinar sesiones y colaboradores.'}]},
 {id:'brand', role:'Equipo', noun:'Marca', name:'Atlas Gear', initials:'AG', groups:[
  {id:'equipo', name:'Equipo de marca', kind:'group', count:4, description:'Grupo privado de colaboración.'}]}
];
export function createGroups({member=false,context=''}={}) {
 const spaces=structuredClone(demo), reports=[], blocks=new Map(), muted=new Set(), pins=new Map(), messages=new Map(), reactions=new Set();
 const me='local-viewer';
 const restricted={member:'club',family:'club',professional:'pro',brand:'brand',event:'event',federation:'fed'};
 if(restricted[context]){for(let i=spaces.length-1;i>=0;i--)if(spaces[i].id!==restricted[context])spaces.splice(i,1);}
 const readOnly=context==='family';
 const regular=member||context==='member'||readOnly;
 if(regular){spaces.splice(1);spaces[0].role=readOnly?'Familiar autorizado':'Miembro';if(readOnly)spaces[0].groups=spaces[0].groups.filter(g=>g.id!=='general');}
 const get=(space,group)=>spaces.find(s=>s.id===space)?.groups.find(g=>g.id===group);
 const key=(s,g)=>s+':'+g;
 function seed(s,g,items){if(get(s,g))messages.set(key(s,g),items);}
 seed('club','general',[
  {id:'m1',author:'mara',name:'Mara · Coordinación',text:'¡Bienvenidos al chat de Atlas! Dejamos aquí las novedades de entrenos y actividades.',time:'18:10',likes:3},
  {id:'m2',author:'nico',name:'Nico · Entrenador',text:'Este sábado hacemos un seminario. Podéis consultar los detalles en la ficha del evento.',time:'18:12',card:'event',likes:5}]);
 seed('club','avisos',[{id:'m3',author:'mara',name:'Mara · Coordinación',text:'El entrenamiento del jueves pasa a las 19:30. El grupo y la sala no cambian.',time:'18:20',likes:2}]);
 seed('event','staff',[{id:'m4',author:'nico',name:'Nico · Organización',text:'El equipo de recepción se reúne a las 09:00. Los avisos para asistentes van en su propio canal.',time:'18:24',likes:0}]);
 seed('pro','equipo-pro',[{id:'m6',author:'mara',name:'Mara · Preparación',text:'¿Confirmamos el bloque técnico y la sesión del viernes?',time:'18:27',likes:0}]);
 seed('brand','equipo',[{id:'m5',author:'mara',name:'Mara · Producto',text:'Os dejo la ficha del modelo que vamos a revisar con el equipo.',time:'18:30',card:'product',likes:1}]);
 const mayPost=(s,g)=>!!get(s,g)&&!get(s,g).archived&&!readOnly&&(!regular||get(s,g).kind==='group');
 const rows=(s,g)=>get(s,g)?messages.get(key(s,g))??[]:[];
 const lookup=(s,g,i)=>rows(s,g).find(m=>m.id===i);
 const hidden=(s,m)=>blocks.get(s)?.has(m.author);
 const find=(s,g,i)=>{const m=lookup(s,g,i);if(!m||hidden(s,m))throw Error('Mensaje no disponible.');return m;};
 return {me,spaces,member:regular,readOnly,mayPost, muted:(s,g)=>muted.has(key(s,g)), pin:(s,g)=>pins.get(key(s,g)),
  read:(s,g)=>rows(s,g).filter(m=>!hidden(s,m)).map(m=>({...m,reply: m.reply&&lookup(s,g,m.reply)&&!hidden(s,lookup(s,g,m.reply))?m.reply:null,liked:reactions.has(key(s,g)+':'+m.id)})),
  create(s,name,kind){const space=spaces.find(x=>x.id===s); name=String(name).trim();if(!space||regular||!name||name.length>60||!['notice','group'].includes(kind))throw Error('No se pudo crear el grupo.');const g={id:crypto.randomUUID(),kind,name,count:1,description:'Grupo privado nuevo · tú eres la primera persona.'};space.groups.push(g);return g;},
  post(s,g,{text='',reply=null,card=null,image=null}){text=String(text).trim();if(!mayPost(s,g)||text.length>1600||(!text&&!image&&!card)|| (card&&!['event','product'].includes(card)) || (image&&!image.startsWith('blob:')))throw Error('No se pudo publicar.');if(reply)find(s,g,reply);const m={id:crypto.randomUUID(),author:me,name:'Tú',text,reply,card,image,time:new Date().toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'}),likes:0}; messages.set(key(s,g),[...rows(s,g),m]);return m;},
  edit(s,g,i,text){const m=find(s,g,i);text=String(text).trim();if(!mayPost(s,g)||m.author!==me||!text||text.length>1600)throw Error('No se pudo editar.');m.text=text;m.edited=true;},
  remove(s,g,i){const m=find(s,g,i);if(!mayPost(s,g)||m.author!==me)throw Error('No se pudo borrar.');if(m.image)URL.revokeObjectURL(m.image);messages.set(key(s,g),rows(s,g).filter(x=>x.id!==i));if(pins.get(key(s,g))===i)pins.delete(key(s,g));},
  like(s,g,i){if(!mayPost(s,g) && get(s,g)?.kind!=='notice')throw Error('Conversación no disponible.');find(s,g,i);const k=key(s,g)+':'+i;reactions.has(k)?reactions.delete(k):reactions.add(k);},
  report(s,g,i,reason){const m=find(s,g,i);if(m.author===me||!['acoso','privacidad','spam','otro'].includes(reason))throw Error('Motivo no válido.');const duplicate=reports.some(r=>r.space===s&&r.group===g&&r.message===i);if(!duplicate)reports.push({space:s,group:g,message:i,reason});return !duplicate;},
  block(s,g,i){const {author}=find(s,g,i);if(author===me)throw Error('No se puede bloquear tu perfil.');const set=blocks.get(s)??new Set();set.add(author);blocks.set(s,set);if(lookup(s,g,pins.get(key(s,g)))?.author===author)pins.delete(key(s,g));},
  unBlock(s){blocks.delete(s);}, blockedCount:s=>blocks.get(s)?.size??0,
  toggleMute(s,g){if(!get(s,g))return;const k=key(s,g);muted.has(k)?muted.delete(k):muted.add(k);},
  setPin(s,g,i){if(regular||get(s,g)?.archived)throw Error('Solo el equipo puede fijar mensajes.');find(s,g,i);pins.set(key(s,g),i);},
  close(s,g){if(s!=='event'||regular||!get(s,g))return false;get(s,g).archived=true;return true;}
 };
}
