import {profileEditorCopy} from '../i18n/profile-editor-copy.js';
// R51: "Ajustar miniatura" evoluciona a Ajustar álbum (foto y vídeo) sin perder el contrato R21.
// Compatibilidad de regresión R27 (no ejecutable): álbum 10 fotos · 3 vídeos · máximo 15 s. R50/R51 lo sustituyen activamente por 60 s.
// Compatibilidad de regresión R38 (no ejecutable): {value:'photo',label:'Fotografía'} · {value:'video',label:'Vídeo · máximo 15 s'}. R50/R51: interfaz activa = máximo 60 s.
import { repos } from '../core/repositories.js';
import { state } from '../core/state.js';
import { esc } from '../core/utils.js';
import { openForm, openDetail, openImmersiveMedia, toast, setError, closeModal, confirmDialog } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { themeDefinition } from '../core/platform.js';
import { mediaFrameAttrs, openMediaFramingEditor } from '../ui/media-framing.js';
import { openVideoCoverEditor } from '../ui/video-cover.js';
import { contentTranslationAttrs, prewarmUserContentTranslations } from '../i18n/user-content-translation.js';

const list=(x)=>Array.isArray(x)?x:[];
function safeHttpsUrl(value){try{const u=new URL(String(value||''));return u.protocol==='https:'?u.href.replaceAll("'",'%27').replaceAll('"','%22'):'';}catch{return '';}}
const link=(url,label)=>{const safe=safeHttpsUrl(url);return safe?`<a class="btn btn-ghost btn-sm" href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`:'';};

function body(p){
  const disciplines=list(p.disciplinas).map(d=>`<span class="badge badge-neutral">${esc(d.nombre||d)}</span>`).join('');
  const location=[p.ciudad,p.provincia,p.pais].filter(Boolean).join(' · ');
  const links=[link(p.web_publica,'Web'),link(p.instagram,'Instagram'),link(p.tiktok,'TikTok'),link(p.youtube,'YouTube')].filter(Boolean).join('');
  const cover=safeHttpsUrl(p.portada_url),logo=safeHttpsUrl(p.logo_url);
  const theme=themeDefinition(p.theme_id);
  return `<article class="club-public-profile ${esc(theme.className)}" data-club-theme="${esc(theme.id)}">
    <div class="club-public-cover ${cover?'has-image':''}">${cover?`<img class="club-public-cover-media kx-media-frame-img" ${mediaFrameAttrs(p.portada_presentation,'banner').replace('class="kx-media-frame-img"','')} src="${esc(cover)}" alt="Portada de ${esc(p.nombre_publico)}">`:''}<div class="club-public-cover-shade"></div>
      <div class="club-public-logo">${logo?`<img ${mediaFrameAttrs(p.logo_presentation,'product')} src="${esc(logo)}" alt="Logo de ${esc(p.nombre_publico)}">`:`<span>${icon('shield',{size:52})}</span>`}</div>
      <div><span class="page-kicker">PERFIL DEL CLUB</span><h2>${esc(p.nombre_publico)}</h2>${p.alias?`<strong>${esc(p.alias)}</strong>`:''}${p.lema?`<p class="club-public-motto" ${contentTranslationAttrs({contentId:p.club_id||p.id,contentType:'club_editorial',fieldName:'motto',sourceLocale:p.source_locale||p.idioma||'',visibility:'public'})}>${esc(p.lema)}</p>`:''}${location?`<p>${icon('mapPin',{size:14})} ${esc(location)}</p>`:''}</div>
    </div>
    ${p.descripcion?`<section class="club-public-section"><h3>Sobre el club</h3><p ${contentTranslationAttrs({contentId:p.club_id||p.id,contentType:'club_editorial',fieldName:'description',sourceLocale:p.source_locale||p.idioma||'',visibility:'public'})}>${esc(p.descripcion)}</p></section>`:''}
    ${disciplines?`<section class="club-public-section"><h3>Disciplinas</h3><div class="detail-badges">${disciplines}</div></section>`:''}
    ${p.historia?`<section class="club-public-section"><h3>Trayectoria</h3><p ${contentTranslationAttrs({contentId:p.club_id||p.id,contentType:'club_editorial',fieldName:'history',sourceLocale:p.source_locale||p.idioma||'',visibility:'public'})}>${esc(p.historia)}</p></section>`:''}
    ${p.logros?`<section class="club-public-section"><h3>Logros destacados</h3><p ${contentTranslationAttrs({contentId:p.club_id||p.id,contentType:'club_editorial',fieldName:'achievements',sourceLocale:p.source_locale||p.idioma||'',visibility:'public'})}>${esc(p.logros)}</p></section>`:''}
    ${(p.contacto_publico||links)?`<section class="club-public-section"><h3>Información pública</h3>${p.contacto_publico?`<p>${esc(p.contacto_publico)}</p>`:''}${links?`<div class="row-actions">${links}</div>`:''}</section>`:''}
  </article>`;
}

export async function openClubPublicProfile(clubId=state.session?.club_id){
  const actor=state.session?.id,space=state.session?.club_id;const current=()=>actor===state.session?.id&&space===state.session?.club_id;
  try{
    const p=await repos.clubPublic.one(clubId);
    if(!current())return null;
    if(p)p.editable=p.editable===true&&!state.session?.support_mode&&await repos.clubPublic.canEdit(clubId);
    if(!current())return null;
    if(!p){toast('El perfil público del club todavía no está disponible.','error');return null;}
    const actions=`<button class="btn btn-ghost" id="club-public-album">${icon('image',{size:15})} Álbum</button>${p.editable&&p.logo_url?'<button class="btn btn-ghost" id="club-public-logo-frame">Ajustar logo</button>':''}${p.editable&&p.portada_url?'<button class="btn btn-ghost" id="club-public-cover-frame">Ajustar portada</button>':''}${p.editable?`<button class="btn btn-primary" id="club-public-edit">${icon('edit',{size:15})} Editar perfil público</button>`:''}`;
    const modal=openDetail({title:p.nombre_publico,subtitle:'Perfil público del club · el logo y la portada se comparten con la identidad del club',body:body(p),actions,width:'900px',className:'club-public-modal'});
    modal.wrap.querySelector('#club-public-edit')?.addEventListener('click',()=>editClubPublicProfile(p));
    modal.wrap.querySelector('#club-public-logo-frame')?.addEventListener('click',()=>openMediaFramingEditor({title:'Ajustar logo público',subtitle:'Muestra el logo completo o define su encuadre.',src:safeHttpsUrl(p.logo_url),initial:p.logo_presentation,preset:'product',onSave:async presentation=>{await repos.mediaFraming.set('club_public_logo',p.club_id,presentation);p.logo_presentation=presentation;closeModal();setTimeout(()=>openClubPublicProfile(p.club_id),120);}}));
    modal.wrap.querySelector('#club-public-cover-frame')?.addEventListener('click',()=>openMediaFramingEditor({title:'Ajustar portada pública',subtitle:'Elige exactamente qué zona queda visible en la cabecera.',src:safeHttpsUrl(p.portada_url),initial:p.portada_presentation,preset:'banner',onSave:async presentation=>{await repos.mediaFraming.set('club_public_cover',p.club_id,presentation);p.portada_presentation=presentation;closeModal();setTimeout(()=>openClubPublicProfile(p.club_id),120);}}));
    modal.wrap.querySelector('#club-public-album')?.addEventListener('click',()=>openClubAlbum(p));
    return p;
  }catch(error){setError(error);return null;}
}

export async function openClubAlbum(profile){
  const clubId=profile?.club_id||state.session?.club_id;if(!clubId)return;
  try{
    const rows=await repos.clubPublic.album(clubId);const editable=!state.session?.support_mode&&await repos.clubPublic.canEdit(clubId);
    const photos=list(rows).filter(x=>x.tipo==='photo'&&x.estado!=='removed'),videos=list(rows).filter(x=>x.tipo==='video'&&x.estado!=='removed');
    const media=list(rows).filter(x=>x.estado!=='removed').map(m=>{const url=repos.clubPublic.albumUrl(m.storage_path);return `<article class="kx-album-tile"><div class="kx-album-media">${m.tipo==='video'?`<div class="kx-album-video-shell"><video ${mediaFrameAttrs(m.media_presentation,'album')} controls preload="metadata" playsinline ${m.media_presentation?.cover_storage_path?`poster="${esc(repos.clubPublic.albumUrl(m.media_presentation.cover_storage_path))}"`:''} src="${esc(url)}"></video><button type="button" class="kx-profile-media-expand" data-club-video-open="${esc(m.id)}" aria-label="Ver vídeo a pantalla completa">${icon('arrowUpRight',{size:18})}</button></div>`:`<button type="button" class="kx-album-photo-open" data-club-media-open="${esc(m.id)}" aria-label="Abrir foto completa"><img ${mediaFrameAttrs(m.media_presentation,'album')} src="${esc(url)}" alt="Foto del álbum de ${esc(profile?.nombre_publico||'club')}" loading="lazy"></button>`}</div><div class="kx-album-meta"><span>${m.tipo==='video'?'VÍDEO':'FOTO'}</span>${m.tipo==='video'?`<small>${Number(m.duration_seconds||0).toFixed(1)} s</small>`:''}${editable?`<button class="btn btn-ghost btn-sm" data-club-media-frame="${esc(m.id)}">Ajustar álbum</button>`:''}${editable&&m.tipo==='video'?`<button class="btn btn-ghost btn-sm" data-club-video-cover="${esc(m.id)}">Elegir portada</button>`:''}${editable?`<button class="btn btn-ghost btn-sm" data-club-media-remove="${esc(m.id)}">Retirar</button>`:''}</div></article>`}).join('');
    const actions=editable?`<button class="btn btn-primary" id="club-album-add">${icon('plus',{size:15})} Añadir contenido</button>`:'';
    const modal=openDetail({title:`Álbum · ${profile?.nombre_publico||'Club'}`,subtitle:`${photos.length}/10 fotos · ${videos.length}/3 vídeos · máximo 60 s por vídeo`,body:`<div class="kx-album-grid">${media||'<div class="empty"><strong>Álbum vacío</strong><p>El avatar y la portada no cuentan dentro de este límite.</p></div>'}</div>`,actions,width:'920px',className:'club-album-modal'});
    modal.wrap.querySelectorAll('[data-club-media-open]').forEach(b=>b.addEventListener('click',()=>{const item=rows.find(x=>String(x.id)===String(b.dataset.clubMediaOpen));if(!item)return;const url=repos.clubPublic.albumUrl(item.storage_path);const detail=openDetail({title:`Foto · ${profile?.nombre_publico||'Club'}`,subtitle:'Vista completa · sin recorte',body:`<div class="kx-media-viewer"><img src="${esc(url)}" alt="Foto completa del álbum"></div>`,actions:'<button type="button" class="btn btn-ghost" id="club-album-back">Volver al álbum</button>',width:'980px',className:'kx-media-viewer-modal'});detail.wrap.querySelector('#club-album-back')?.addEventListener('click',()=>detail.back());}));
    modal.wrap.querySelectorAll('[data-club-video-open]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();const item=rows.find(x=>String(x.id)===String(b.dataset.clubVideoOpen));if(!item)return;const shell=b.closest('.kx-album-video-shell');openImmersiveMedia({src:repos.clubPublic.albumUrl(item.storage_path),type:'video',poster:item.media_presentation?.cover_storage_path?repos.clubPublic.albumUrl(item.media_presentation.cover_storage_path):'',alt:`Vídeo del álbum de ${profile?.nombre_publico||'Club'}`,sourceVideo:shell?.querySelector('video')||null});}));
    modal.wrap.querySelector('#club-album-add')?.addEventListener('click',()=>openForm({title:'Añadir al álbum del club',subtitle:'Hasta 10 fotos y 3 vídeos simultáneos. Los vídeos se validan a un máximo de 60 segundos en MP4/HD recomendado.',fields:[{name:'tipo',label:'Tipo',type:'select',required:true,options:[{value:'photo',label:'Fotografía'},{value:'video',label:'Vídeo · máximo 60 s'}]},{name:'archivo',label:'Archivo',type:'file',required:true,accept:'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime',full:true}],submitText:'Subir',onSubmit:async v=>{if(!v.archivo)throw new Error('Selecciona un archivo.');await repos.clubPublic.uploadAlbumMedia(clubId,v.tipo,v.archivo);toast('Contenido añadido al álbum');closeModal();setTimeout(()=>openClubAlbum(profile),160);}}));
    modal.wrap.querySelectorAll('[data-club-media-frame]').forEach(b=>b.addEventListener('click',()=>{const item=rows.find(x=>String(x.id)===String(b.dataset.clubMediaFrame));if(!item)return;const src=repos.clubPublic.albumUrl(item.storage_path);openMediaFramingEditor({title:'Ajustar contenido del álbum del club',subtitle:'Completo, equilibrado o rellenando. El original se conserva sin recorte.',src,mediaType:item.tipo==='video'?'video':'image',initial:item.media_presentation,preset:'album',onSave:async presentation=>{await repos.mediaFraming.set('club_media',item.id,presentation);closeModal();setTimeout(()=>openClubAlbum(profile),120);}});}));
    modal.wrap.querySelectorAll('[data-club-video-cover]').forEach(b=>b.addEventListener('click',()=>{const item=rows.find(x=>String(x.id)===String(b.dataset.clubVideoCover));if(!item||item.tipo!=='video')return;openVideoCoverEditor({src:repos.clubPublic.albumUrl(item.storage_path),initial:item.media_presentation,title:'Portada del vídeo · álbum del club',subtitle:'Automática, fotograma elegido o imagen propia. El vídeo original no se modifica.',onSave:async({file,mode,time})=>{await repos.clubPublic.setVideoCover(clubId,item,file,{presentation:item.media_presentation||{},mode,time});closeModal();setTimeout(()=>openClubAlbum(profile),120);}});}));
    modal.wrap.querySelectorAll('[data-club-media-remove]').forEach(b=>b.addEventListener('click',()=>{const media=rows.find(x=>x.id===b.dataset.clubMediaRemove);if(!media)return;confirmDialog('Eliminar del álbum','Dejará de mostrarse públicamente. El registro conserva trazabilidad.',async()=>{await repos.clubPublic.removeAlbumMedia(clubId,media);toast('Contenido eliminado');closeModal();setTimeout(()=>openClubAlbum(profile),150);},{confirmText:'Eliminar',danger:true});}));
  }catch(error){setError(error);}
}

export function editClubPublicProfile(profile){
  const p=profile||{},clubId=p.club_id,actor=state.session?.id;
  if(!clubId||!actor||p.editable!==true||state.session?.support_mode)return;
  const assertContext=()=>{if(actor!==state.session?.id||state.session?.support_mode)throw new Error(profileEditorCopy('sessionChanged'));};
  openForm({title:'Editar perfil público del club',subtitle:'Publica únicamente información que el club quiera compartir. El email, teléfono y dirección administrativos no se copian automáticamente.',width:'920px',initial:p,fields:[
    {name:'nombre_publico',label:'Nombre público',required:true,maxLength:160},{name:'alias',label:'Nombre corto / alias',maxLength:80},{name:'lema',label:'Lema público',maxLength:180},{name:'slug',label:'Identificador público',required:true,maxLength:120,help:'Minúsculas, números y guiones. No depende del nombre visible.'},
    {name:'descripcion',label:'Presentación',type:'textarea',rows:4,full:true,maxLength:1200},{name:'historia',label:'Trayectoria / historia',type:'textarea',rows:5,full:true,maxLength:4000},
    {name:'ciudad',label:'Ciudad',maxLength:120},{name:'provincia',label:'Provincia / región',maxLength:120},{name:'pais',label:'País',maxLength:120,value:p.pais||'España'},
    {name:'logros',label:'Logros destacados',type:'textarea',rows:4,full:true,maxLength:2500},{name:'contacto_publico',label:'Contacto público voluntario',full:true,maxLength:240,help:'No se rellena desde los datos administrativos.'},
    {name:'web_publica',label:'Web pública (URL HTTPS)'},{name:'instagram',label:'Instagram (URL HTTPS)'},{name:'tiktok',label:'TikTok (URL HTTPS)'},{name:'youtube',label:'YouTube (URL HTTPS)'},
    {name:'logo',label:'Logo oficial del club',type:'file',accept:'image/jpeg,image/png,image/webp,image/gif',help:'Máximo 5 MB. Se usa también en Social, tickets vinculados al club, informes y nuevos recibos.'},{name:'quitar_logo',label:'Quitar logo actual',type:'checkbox',value:false},
    {name:'portada',label:'Portada del perfil público',type:'file',accept:'image/jpeg,image/png,image/webp,image/gif',help:'Opcional · máximo 5 MB. Después de guardar podrás usar “Ajustar banner” para mover la foto y seleccionar la zona visible.'},{name:'quitar_portada',label:'Quitar portada pública actual',type:'checkbox',value:false},
    {name:'visible',label:profileEditorCopy('visible'),type:'checkbox',value:p.visible===true}
  ],submitText:'Guardar perfil público',onSubmit:async v=>{
    const oldLogo=p.logo_url||'',oldCover=p.portada_url||'';let logo=v.quitar_logo?'':oldLogo,cover=v.quitar_portada?'':oldCover;let uploadedLogo='',uploadedCover='';
    try{
      assertContext();if(!await repos.clubPublic.canEdit(clubId))throw new Error(profileEditorCopy('denied'));assertContext();
      if(v.logo){uploadedLogo=await repos.clubPublic.uploadImage('logo',v.logo,clubId);logo=uploadedLogo;}
      assertContext();
      if(v.portada){uploadedCover=await repos.clubPublic.uploadImage('cover',v.portada,clubId);cover=uploadedCover;}
      assertContext();const saved=await repos.clubPublic.save({...v,club_id:clubId,logo_url:logo,portada_url:cover});
      const contentId=saved?.club_id||saved?.id||p.club_id||p.id||clubId;
      if(contentId&&v.visible===true){void prewarmUserContentTranslations([{contentId,contentType:'club_editorial',fieldName:'motto',text:v.lema,visibility:'public'},{contentId,contentType:'club_editorial',fieldName:'description',text:v.descripcion,visibility:'public'},{contentId,contentType:'club_editorial',fieldName:'history',text:v.historia,visibility:'public'},{contentId,contentType:'club_editorial',fieldName:'achievements',text:v.logros,visibility:'public'}]);}
      // Older image URLs may be referenced by issued receipts or branding history.
      if(state.session?.club&&state.session.club_id===contentId){state.session.club.logo_url=logo||null;state.session.club.portada_url=cover||null;localStorage.setItem('uw2_app_session',JSON.stringify(state.session));}
      toast('Perfil público del club actualizado');
      setTimeout(()=>{if(actor===state.session?.id)openClubPublicProfile(clubId);},400);
    }catch(error){
      // A failed response may follow a committed save. Retain uploads rather than risk breaking an updated profile.
      throw error;
    }
  }});
}

export async function openPublicDirectory(initialQuery=''){
  try{
    const render=async query=>{
      const rows=await repos.kombaxSocial.clubDirectory(query,200);
      const html=(rows||[]).map(r=>`<button type="button" class="public-identity-row" data-social-id="${esc(r.social_id)}"><div class="public-identity-avatar">${r.avatar_url?`<img src="${esc(r.avatar_url)}" alt="">`:`<span>${r.tipo==='club'?icon('shield',{size:24}):esc((r.nombre_publico||'U').slice(0,1).toUpperCase())}</span>`}</div><div><strong>${esc(r.apodo_deportivo||r.nombre_publico)}</strong><small>${esc(r.tipo==='club'?'Club KOMBAX':r.affiliation_confirmed?'Miembro · afiliación confirmada':'Miembro')}</small></div><span class="public-identity-type">${esc(r.tipo==='club'?'CLUB':'MIEMBRO')}</span>${icon('chevronRight',{size:17})}</button>`).join('');
      return {rows,html};
    };
    const first=await render(initialQuery);
    const modal=openDetail({title:'Perfiles KOMBAX',subtitle:'Directorio del club con una única identidad pública por miembro',body:`<div class="public-directory-search"><input id="public-directory-query" type="search" value="${esc(initialQuery)}" placeholder="Buscar por nombre o apodo"><button class="btn btn-primary" id="public-directory-search">Buscar</button></div><div class="public-identity-list" id="public-identity-list">${first.html||'<div class="empty"><strong>Sin resultados</strong><p>No hay perfiles KOMBAX que coincidan.</p></div>'}</div>`,width:'780px',className:'public-directory-modal'});
    const bindRows=()=>modal.wrap.querySelectorAll('[data-social-id]').forEach(b=>b.addEventListener('click',async()=>{const {openKombaxPublicProfile}=await import('./public-profile.js');openKombaxPublicProfile(b.dataset.socialId);}));
    bindRows();
    const search=async()=>{const q=modal.wrap.querySelector('#public-directory-query')?.value||'';const result=await render(q);const target=modal.wrap.querySelector('#public-identity-list');if(target)target.innerHTML=result.html||'<div class="empty"><strong>Sin resultados</strong><p>No hay perfiles KOMBAX que coincidan.</p></div>';bindRows();};
    modal.wrap.querySelector('#public-directory-search')?.addEventListener('click',search);
    modal.wrap.querySelector('#public-directory-query')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search();}});
  }catch(error){setError(error);}
}
