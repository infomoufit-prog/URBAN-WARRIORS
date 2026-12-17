const host=document.querySelector('#pilot-cards'),status=document.querySelector('#pilot-card-status');
const orgs={club:{name:'Club Atlas',type:'Club',athletes:['nora','samira']},federation:{name:'Federación de demostración',type:'Federación',athletes:['nora']},ally:{name:'Club Horizonte',type:'Club colaborador',athletes:['nora']}};
const athletes={nora:{name:'Nora Martín',discipline:'Muay Thai',div:'60 kg · Amateur'},samira:{name:'Samira Vega',discipline:'Kickboxing',div:'65 kg · Amateur'}};
const cards=new Map();
let view='club',selected='nora',revision=0;
const b=(op,label,extra='')=>'<button type="button" data-card-action="'+op+'" '+extra+'>'+label+'</button>';
function draw(){
 const sport=athletes[selected],card=cards.get(selected),isOrg=view!=='athlete',org=orgs[view],eligible=org?.athletes.includes(selected);
 const publicNames=card?.links.filter(x=>x.isClub&&x.state==='accepted'&&x.share).map(x=>x.name)||[];
 const content=isOrg
  ?(!eligible?'<p>Sin vínculo activo. Esta organización no puede crear una ficha para este deportista.</p>':card?'<p>Ya existe una ficha; no se crea otra. Puedes solicitar vincular tu organización.</p>'+b('request','Solicitar vínculo',card.links.some(x=>x.org===view)?'disabled':''):'<p>La ficha se crea como borrador privado. El deportista recibirá una solicitud independiente para el vínculo.</p>'+b('create','Crear borrador deportivo'))
  :(!card?'<p>Aún no existe un borrador de este deportista.</p>':card.links.map(x=>'<article class="pilot-card-link"><strong>'+x.name+'</strong> <span>· '+(x.state==='pending'?'Pendiente':x.state==='accepted'?'Aceptado':'Rechazado')+'</span><div>'+(x.state==='pending'?b('accept','Aceptar vínculo', 'data-org="'+x.org+'"')+b('reject','Rechazar vínculo','data-org="'+x.org+'"'):x.isClub&&x.state==='accepted'?b('share',x.share?'Ocultar club en el directorio':'Mostrar club en el directorio','data-org="'+x.org+'"'):'')+'</div></article>').join(''));
 host.innerHTML='<label for="pilot-card-actor">Actúas como </label><select id="pilot-card-actor"><option value="club">Club Atlas</option><option value="federation">Federación de demostración</option><option value="ally">Club Horizonte</option><option value="athlete">Deportista</option></select> <label for="pilot-card-athlete">Deportista ficticio </label><select id="pilot-card-athlete"><option value="nora">Nora Martín</option><option value="samira">Samira Vega</option></select><h2>'+sport.name+'</h2><p>'+sport.discipline+' · '+sport.div+'</p>'+content+(card?'<section class="pilot-card-preview"><p><strong>Creó el borrador:</strong> '+card.creator+'</p><p><strong>Estado:</strong> Borrador privado. No publicado.</p><p><strong>Clubes colaboradores elegidos:</strong> <span id="pilot-public-clubs">'+(publicNames.join(', ')||'Ninguno visible')+'</span></p><p>Mostrar un club aquí no publica el carnet; solo establece la preferencia del deportista para una publicación posterior.</p></section>':'');
 host.querySelector('#pilot-card-actor').value=view;host.querySelector('#pilot-card-athlete').value=selected;
}
host.addEventListener('change',e=>{if(e.target.id==='pilot-card-actor'&&Object.hasOwn({...orgs,athlete:0},e.target.value))view=e.target.value;if(e.target.id==='pilot-card-athlete'&&Object.hasOwn(athletes,e.target.value))selected=e.target.value;status.textContent='';draw();});
host.addEventListener('click',e=>{
 const button=e.target.closest('button[data-card-action]');if(!button||button.disabled)return;
 const op=button.dataset.cardAction,org=orgs[view],card=cards.get(selected),eligible=org?.athletes.includes(selected);
 const link=()=>({org:view,name:org.name,isClub:view!=='federation',state:'pending',share:false});
 if(op==='create'&&eligible&&!card){cards.set(selected,{id:++revision,creator:org.name,links:[link()]});status.textContent='Borrador privado creado.';}
 else if(op==='request'&&eligible&&card&&!card.links.some(x=>x.org===view)){card.links.push(link());status.textContent='Solicitud de vínculo pendiente.';}
 else if(view==='athlete'&&card){
  const x=card.links.find(row=>row.org===button.dataset.org);
  if(!x)return;if(op==='accept'&&x.state==='pending'){x.state='accepted';status.textContent='Vínculo confirmado por el deportista.';}
  if(op==='reject'&&x.state==='pending'){x.state='rejected';x.share=false;status.textContent='Vínculo rechazado.';}
  if(op==='share'&&x.isClub&&x.state==='accepted'){x.share=!x.share;status.textContent='Preferencia de visibilidad guardada en el ensayo.';}
 }draw();
});
draw();