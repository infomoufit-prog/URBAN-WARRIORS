import {sportPrintPhotoCopy as PP} from '../i18n/sport-print-photo-copy.js';
import {explorerCopy} from '../i18n/explorers-r316-copy.js';
import {backend} from '../core/backend.js';
import {esc} from '../core/utils.js';
import {openDetail,toast} from '../ui/components.js';
import {disciplineName} from '../core/sport-catalog-options.js';
const bucket='kx-sport-carnet';
const uuid=s=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s||''));
const safeKey=s=>/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i.test(String(s||''));
const messages={pending:'Pendiente',withdrawn:'Retirada',declined:'No vinculada',linked:'Vinculada a una licencia verificada'};
const list=v=>Array.isArray(v)?v:[];
export async function resolveCarnetPortrait(path){
 if(!safeKey(path))return '';
 try{const signed=await backend.signedUrl(bucket,path,60);return /^https?:\/\//i.test(String(signed||''))?signed:'';}catch{return '';}
}
async function crop(file,x,y=32){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw new Error('Selecciona una foto JPEG, PNG o WebP de hasta 8 MB.');
 const img=await createImageBitmap(file);
 try{
  if(img.width*img.height>36000000)throw new Error('La imagen es demasiado grande. Prueba con una versión de menor resolución.');
  const c=document.createElement('canvas');c.width=640;c.height=640;const ctx=c.getContext('2d',{alpha:false});
  const edge=Math.min(img.width,img.height),left=(img.width-edge)*x/100,top=(img.height-edge)*y/100;
  ctx.drawImage(img,left,top,edge,edge,0,0,640,640);
  const bytes=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.84));
  if(!bytes||bytes.size>524288)throw new Error('No se pudo preparar la foto. Usa una imagen más pequeña.');
  return new File([bytes],'carnet.jpg',{type:'image/jpeg'});
 }finally{img.close();}
}
function setStatus(el,msg){el.textContent=msg;}
export async function openCarnetMediaAndLinks({athlete,profile}){
 if(!uuid(athlete?.id))return;
 const a=athlete.id;
 const {wrap}=openDetail({title:'Imagen y vínculos del carnet',subtitle:'El carnet es independiente de tu contenido en Combat Social.',width:'860px',body:'<section class="card"><h3>Foto del carnet</h3><p>Elige una imagen y ajusta el encuadre. '+esc(PP(9))+'</p><img data-kx-portrait-preview alt="Foto del carnet" width="100" height="100" hidden><label>Foto nueva<input type="file" accept="image/jpeg,image/png,image/webp" data-kx-portrait-file></label><label>Encuadre horizontal<input type="range" min="0" max="100" value="50" data-kx-portrait-pan></label><label>Encuadre vertical<input type="range" min="0" max="100" value="32" data-kx-portrait-vertical></label><div class="row-actions"><button type="button" class="btn btn-primary" data-kx-portrait-save disabled>Guardar foto</button><button type="button" class="btn btn-ghost" data-kx-portrait-remove>Quitar foto</button></div></section><section class="card"><h3>Club y federación</h3><p>El vínculo con el club es declarado por ti. Una solicitud a una federación no concede una licencia.</p><form data-kx-sport-orgs><label>Buscar entidad<input name="name" minlength="2" maxlength="100" required></label><label>Tipo<select name="type"><option value="club">Club</option><option value="federacion">Federación</option></select></label><button class="btn btn-ghost" type="submit">Buscar entidad</button></form><div class="row-actions"><button type="button" class="btn btn-ghost" data-kx-unlink-club>Desvincular club</button></div><div data-kx-sport-results></div><div data-kx-sport-requests></div></section><p data-kx-card-extra-status aria-live="polite"></p>'});
 const el=k=>wrap.querySelector(k), status=el('[data-kx-card-extra-status]'),file=el('[data-kx-portrait-file]'),pan=el('[data-kx-portrait-pan]'),vertical=el('[data-kx-portrait-vertical]'),preview=el('[data-kx-portrait-preview]'),save=el('[data-kx-portrait-save]');
 let draft=null,objectURL='',renderGen=0,busy=false;
 const show=src=>{if(!wrap.isConnected)return;if(src){preview.src=src;preview.hidden=false;}else{preview.removeAttribute('src');preview.hidden=true;}};
 const clear=()=>{if(objectURL){URL.revokeObjectURL(objectURL);objectURL='';}};
 const track=new MutationObserver(()=>{if(!wrap.isConnected){clear();track.disconnect();}});track.observe(document.body,{childList:true,subtree:true});
 const redraw=async()=>{const n=++renderGen;save.disabled=true;if(!file.files[0])return;try{const next=await crop(file.files[0],Number(pan.value),Number(vertical.value));if(n!==renderGen||!wrap.isConnected)return;draft=next;clear();objectURL=URL.createObjectURL(next);show(objectURL);save.disabled=false;setStatus(status,'Previsualización sin guardar.');}catch(e){if(n===renderGen)setStatus(status,e.message);}};
 void resolveCarnetPortrait(athlete.portrait_storage_key).then(src=>{if(!file.files[0])show(src);});
 file.onchange=redraw;pan.onchange=redraw;vertical.onchange=redraw;
 save.onclick=async()=>{if(!draft||busy)return;busy=true;save.disabled=true;const key=a+'/'+crypto.randomUUID()+'.jpg';let put=false;
 try{file.disabled=pan.disabled=vertical.disabled=true;await backend.upload(bucket,key,draft,false);put=true;await backend.globalWriteRpc('kx_sport_portrait_set_r280',{p_athlete:a,p_path:key});setStatus(status,'Foto guardada en el carnet.');draft=null;file.value='';}
 catch{if(put){draft=null;file.value='';}setStatus(status,put?'No se pudo confirmar el guardado. Reabre el carnet antes de reintentar.':'No se pudo guardar la foto en este entorno.');}
 finally{busy=false;file.disabled=pan.disabled=vertical.disabled=false;save.disabled=!draft;}};
 el('[data-kx-portrait-remove]').onclick=async()=>{if(busy||!window.confirm(explorerCopy().removePhoto))return;busy=true;renderGen++;file.disabled=pan.disabled=vertical.disabled=save.disabled=true;
 try{await backend.globalWriteRpc('kx_sport_portrait_set_r280',{p_athlete:a,p_path:null});clear();draft=null;file.value='';show('');save.disabled=true;setStatus(status,'Foto retirada.');}catch{setStatus(status,'No se pudo retirar la foto.');}finally{busy=false;file.disabled=pan.disabled=vertical.disabled=false;save.disabled=!draft;}};
 const rhost=el('[data-kx-sport-results]'),reqHost=el('[data-kx-sport-requests]'),form=el('[data-kx-sport-orgs]');
 async function requests(){const entries=list(await backend.globalReadRpc('kx_sport_federation_requests_r280',{}));if(!wrap.isConnected)return;reqHost.innerHTML=entries.length?'<h4>Solicitudes de federación</h4>'+entries.map(e=>'<p>'+esc(e.issuer)+' · '+esc(e.discipline)+' · '+esc(messages[e.status]||e.status)+(e.status==='pending'?'<button type="button" class="btn btn-ghost btn-sm" data-kx-withdraw="'+esc(e.id)+'">Retirar</button>':'')+'</p>').join(''):'';}
 async function job(f,msg){if(busy)return;busy=true;try{await f();if(msg)setStatus(status,msg);}catch{setStatus(status,'Operación no disponible. Revisa permisos o intenta de nuevo.');}finally{busy=false;}}
 reqHost.onclick=e=>{const b=e.target.closest('[data-kx-withdraw]');if(!b)return;void job(async()=>{await backend.globalWriteRpc('kx_sport_resolve_federation_r280',{p_request:b.dataset.kxWithdraw,p_action:'withdrawn'});await requests();},'Solicitud retirada.');};
 form.onsubmit=e=>{e.preventDefault();const f=new FormData(form),type=f.get('type');void job(async()=>{const rows=list(await backend.globalReadRpc('kx_sport_find_organizations_r280',{p_query:String(f.get('name')||'').trim(),p_type:type}));if(!wrap.isConnected)return;
 rhost.innerHTML=rows.length?rows.map(r=>'<button type="button" class="btn btn-ghost" data-kx-sport-org="'+esc(r.id)+'">'+esc(r.name)+'</button>').join(' '):'No hay entidades verificadas con ese nombre.';
 if(type==='federacion'&&rows.length)rhost.insertAdjacentHTML('beforeend','<label>Disciplina para solicitar vinculación<input data-kx-link-discipline maxlength="80"></label>');
 rhost.querySelectorAll('[data-kx-sport-org]').forEach(b=>b.onclick=async()=>{const org=b.dataset.kxSportOrg;if(!uuid(org))return;
 if(type==='club'){if(!window.confirm('¿Vincular este club como dato declarado por ti?'))return;void job(()=>backend.globalWriteRpc('kx_sport_link_club_r280',{p_athlete:a,p_club:org}),'Club vinculado como dato declarado.');}
 else {const discipline=disciplineName(el('[data-kx-link-discipline]')?.value);if(!discipline){setStatus(status,'Indica primero la disciplina.');return;}if(!window.confirm('¿Solicitar a esta federación que revise la vinculación? Esto no emite una licencia.'))return;void job(async()=>{await backend.globalWriteRpc('kx_sport_request_federation_r280',{p_athlete:a,p_issuer:org,p_discipline:discipline});await requests();},'Solicitud registrada para la federación.');}
 });
 },'');};
 el('[data-kx-unlink-club]').onclick=()=>job(()=>backend.globalWriteRpc('kx_sport_link_club_r280',{p_athlete:a,p_club:null}),'Club desvinculado.');
 void requests().catch(()=>null);
}

export async function openCarnetFederationRequests(issuer){
 if(!uuid(issuer))return;
 const {wrap}=openDetail({title:'Solicitudes de vinculación',subtitle:'Solo la federación emisora puede resolver sus solicitudes.',body:'<div data-kx-fed-requests></div><p data-kx-fed-note aria-live="polite"></p>'});
 const host=wrap.querySelector('[data-kx-fed-requests]'),note=wrap.querySelector('[data-kx-fed-note]');
 async function load(){const items=list(await backend.globalReadRpc('kx_sport_federation_requests_r280',{p_issuer:issuer}));host.innerHTML=items.length?items.map(e=>'<article class="card"><strong>'+esc(e.athlete)+'</strong><p>'+esc(e.discipline)+' · '+esc(messages[e.status]||e.status)+'</p>'+(e.status==='pending'?'<div class="row-actions"><button class="btn btn-primary" type="button" data-kx-fed-link="'+esc(e.id)+'">Vincular licencia vigente</button><button class="btn btn-ghost" type="button" data-kx-fed-decline="'+esc(e.id)+'">No vincular</button></div>':'')+'</article>').join(''):'No hay solicitudes.';}
 host.onclick=async e=>{const b=e.target.closest('button');const id=b?.dataset.kxFedLink||b?.dataset.kxFedDecline;if(!uuid(id))return;const op=b.dataset.kxFedLink?'linked':'declined';if(!window.confirm(op==='linked'?'¿Vincular una licencia ya verificada por tu federación?':'¿Cerrar la solicitud sin vincular licencia?'))return;b.disabled=true;try{await backend.globalWriteRpc('kx_sport_resolve_federation_r280',{p_request:id,p_action:op});await load();note.textContent='Solicitud actualizada.';}catch{note.textContent='No se pudo completar. Para vincular, debe existir una licencia vigente verificada por esta federación.';}finally{b.disabled=false;}};
 try{await load();}catch{toast('Las solicitudes requieren acceso de federación y un entorno preparado.','warning');}
}



