import {mountWebPushSettings} from '../core/web-push.js';
import {client} from '../core/backend.js';
import {getLocale} from '../i18n/index.js';
import {releaseReady} from '../core/release-readiness.js';
import {canUseClubChargeShortcut} from '../core/kombax-quick-access.js';
import {counterCopy} from '../i18n/r282-counter-copy.js';
import {openClubCounterSales} from './club-counter-sales.js';
import {productViewToolbar,bindProductView} from '../ui/product-catalog-view.js';
import { repos } from '../core/repositories.js';
import { state } from '../core/state.js';
import {accountContextKey,accountContextChanged,createContextClock} from '../core/account-context.js';
import {creationScope,sameCreationScope} from '../core/assist-actions.js';
import {assistActionCopy as actionCopy} from '../i18n/assist-actions-copy.js';
import { has } from '../core/permissions.js';
import { esc, dateFmt, dtFmt, money, humanError } from '../core/utils.js';
import { pageHeader, quickRow, card, table, empty, badge, openForm, openDetail, closeModal, confirmDialog, toast, setError, setMainHtml } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { mediaFrameAttrs, openMediaFramingEditor } from '../ui/media-framing.js';
import { localizeSystemText } from '../i18n/legacy-runtime.js';
import { t } from '../i18n/index.js';
import { contentTranslationAttrs, translateUserContentValue, prewarmUserContentTranslations } from '../i18n/user-content-translation.js';

const bind=(selector,fn)=>document.querySelectorAll(selector).forEach(el=>el.addEventListener('click',()=>fn(el.dataset.id,el)));
const options=(rows,label=(r)=>r.nombre)=>rows.map(r=>({value:r.id,label:label(r)}));
const kindLabel=(x)=>({noticia:'Noticia',evento:'Evento',clase:'Clase',cartel:'Cartel'}[x]||x||'Noticia');
const audienceLabel=(x)=>({todos:'Todo el club',familias:'Familias y alumnado',monitores:'Monitores'}[x]||x||'Todo el club');
const orderLabel=(x)=>({reservado:'Solicitado',pendiente_validacion:'Pendiente de validación',preparado:'Preparado',validado:'Validado y cargado',entregado:'Entregado',cancelado:'Cancelado'}[x]||x||'Solicitado');
const clubName=()=>String(state.session?.club?.nombre||'Tu club');
const clubMark=()=>clubName().split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]?.toUpperCase()).join('')||'KX';
let communicationLimit=40;
let materialOrderLimit=10;
let notificationLimit=80;

async function communicationDetail(x,{can=false,reload=()=>{}}={}){
  const when=x.evento_fecha||x.publicada_en||x.programada_para||x.creado_en;
  const titleTranslation=await translateUserContentValue({contentId:x.id,contentType:'communication_message',fieldName:'title',text:x.titulo||'',sourceLocale:x.source_locale||x.idioma||null,visibility:'public'});
  const displayTitle=titleTranslation?.translated_text||x.titulo||'Publicación';
  const body=`<article class="publication-detail">
    ${x.imagen_url?`<div class="publication-cover"><img ${mediaFrameAttrs(x.media_presentation,"community")} src="${esc(x.imagen_url)}" alt="${esc(x.titulo||'Publicación')}"></div>`:`<div class="publication-cover publication-cover-placeholder"><span>${icon('shield',{size:64})}</span><strong>${esc(clubName().toUpperCase())}</strong></div>`}
    <div class="publication-detail-content">
      <div class="detail-badges">${badge(kindLabel(x.tipo),'neutral')} ${badge(audienceLabel(x.audiencia),'neutral')} ${badge(x.estado||'publicada',x.estado==='publicada'?'ok':x.estado==='programada'?'warn':x.estado==='archivada'?'neutral':'neutral')}</div>
      <div class="publication-meta-grid">
        <div><small>Fecha</small><strong>${esc(dtFmt(when))}</strong></div>
        ${x.ubicacion?`<div><small>Ubicación</small><strong>${icon('mapPin',{size:14})} ${esc(x.ubicacion)}</strong></div>`:''}
      </div>
      <div class="publication-copy">${String(x.cuerpo||'').split(/\n+/).filter(Boolean).map((paragraph,index)=>`<p ${contentTranslationAttrs({contentId:x.id,contentType:'communication_message',fieldName:`body_${index}`,sourceLocale:x.source_locale||x.idioma||'',visibility:'public'})}>${esc(paragraph)}</p>`).join('')||'<p class="muted">Sin contenido adicional.</p>'}</div>
    </div>
  </article>`;
  const actions=can?`${x.imagen_url?`<button class="btn btn-ghost detail-frame-comm">${icon('image',{size:16})} Ajustar imagen</button>`:''}<button class="btn btn-ghost detail-edit">${icon('edit',{size:16})} Editar</button>${x.estado!=='archivada'?`<button class="btn btn-ghost detail-archive">${icon('archive',{size:16})} Archivar</button>`:''}<button class="btn btn-danger detail-delete">${icon('trash',{size:16})} Eliminar</button>`:'';
  const modal=openDetail({title:displayTitle,subtitle:`${kindLabel(x.tipo)} · ${audienceLabel(x.audiencia)}`,body,actions,width:'920px',className:'publication-modal'});
  if(can){
    modal.wrap.querySelector('.detail-frame-comm')?.addEventListener('click',()=>openMediaFramingEditor({title:`Ajustar publicación · ${x.titulo||'Comunidad'}`,subtitle:'Ajusta la portada sin modificar la imagen original.',src:x.imagen_url,initial:x.media_presentation,preset:'community',onSave:async presentation=>{await repos.mediaFraming.set('communication',x.id,presentation);x.media_presentation=presentation;setTimeout(()=>communicationDetail(x,{can,reload}),80);}}));
    modal.wrap.querySelector('.detail-edit')?.addEventListener('click',()=>{closeModal();openCommunicationForm(x,reload)});
    modal.wrap.querySelector('.detail-archive')?.addEventListener('click',()=>confirmDialog('Archivar publicación','La publicación dejará de aparecer en el feed habitual, pero conservará su trazabilidad.',async()=>{await repos.communications.save({...x,estado:'archivada'});toast('Publicación archivada');closeModal();await reload();},{confirmText:'Archivar'}));
    modal.wrap.querySelector('.detail-delete')?.addEventListener('click',()=>confirmDialog('Eliminar publicación y contenido','Se eliminarán la publicación, sus avisos vinculados y la imagen almacenada en el espacio multimedia del club. Esta acción es definitiva.',async()=>{await repos.communications.delete(x.id);toast('Publicación e imagen eliminadas');closeModal();await reload();},{confirmText:'Eliminar definitivamente',danger:true}));
  }
}

const commFields=[
  {name:'tipo',label:'Tipo',type:'select',value:'noticia',options:['noticia','evento','clase','cartel'].map(x=>({value:x,label:kindLabel(x)}))},
  {name:'titulo',label:'Título',required:true},
  {name:'audiencia',label:'Audiencia',type:'select',value:'todos',options:[{value:'todos',label:'Todo el club'},{value:'familias',label:'Familias y alumnado'},{value:'monitores',label:'Monitores'}]},
  {name:'estado',label:'Estado',type:'select',value:'borrador',options:[{value:'borrador',label:'Borrador'},{value:'programada',label:'Programada'},{value:'publicada',label:'Publicar ahora'},{value:'archivada',label:'Archivada'}]},
  {name:'evento_fecha',label:'Fecha/hora del evento o publicación programada',type:'datetime-local'},
  {name:'ubicacion',label:'Ubicación'},
  {name:'imagen',label:'Imagen de portada',type:'file',accept:'image/jpeg,image/png,image/webp,image/gif',help:'JPG, PNG, WEBP o GIF · máximo 5 MB. Al reemplazarla se elimina el archivo anterior.'},
  {name:'quitar_imagen',label:'Quitar imagen actual',type:'checkbox',value:false},
  {name:'cuerpo',label:'Contenido',type:'textarea',full:true,required:true,rows:8}
];
function openCommunicationForm(x={estado:'borrador',tipo:'noticia',audiencia:'todos'},reload=()=>{},assistScope=null){
  const openedIn=accountContextKey(state.session);let stale=false;const invalidate=()=>{stale=true;};const current=()=>!stale&&openedIn===accountContextKey(state.session)&&has(state.session,'communication')&&(!assistScope||sameCreationScope(assistScope,creationScope(state.session,assistScope.tenantRef,'notice')));
  const fields=assistScope?commFields.filter(f=>!['imagen','quitar_imagen','estado'].includes(f.name)):commFields;
  const modal=openForm({title:assistScope?actionCopy('notice'):x.id?'Editar publicación':'Nueva publicación',subtitle:assistScope?actionCopy('noticeInfo'):x.imagen_url?'Puedes conservar, sustituir o eliminar la imagen actual.':'Publica una noticia, evento, clase o cartel con imagen.',fields,initial:{...x,quitar_imagen:false},onSubmit:async v=>{
    if(!current())throw Error('KOMBAX_CONTEXT_CHANGED');if(assistScope)v.estado='borrador';
    const oldImage=x.imagen_url||'';let imageUrl=v.quitar_imagen?'':oldImage;let uploaded='';
    try{if(v.imagen){uploaded=await repos.communications.uploadImage(v.imagen);imageUrl=uploaded;}if(!current())throw Error('KOMBAX_CONTEXT_CHANGED');const saved=await repos.communications.save({...x,...v,imagen_url:imageUrl,id:x.id||null});const savedId=saved?.id||x.id;if(savedId&&!assistScope)void Promise.all([prewarmUserContentTranslations({contentId:savedId,contentType:'communication_message',fieldName:'title',text:v.titulo||'',visibility:'public'}),prewarmUserContentTranslations({contentId:savedId,contentType:'communication_message',fieldName:'body',text:v.cuerpo||'',visibility:'public'})]);if(oldImage&&oldImage!==imageUrl)await repos.communications.removeImage(oldImage).catch(()=>{});window.dispatchEvent(new CustomEvent('uw-notifications-changed'));toast(v.estado==='publicada'?'Publicación guardada y notificada':v.estado==='programada'?'Publicación programada':'Publicación guardada');await reload();return saved;}catch(e){if(uploaded)await repos.communications.removeImage(uploaded).catch(()=>{});throw e;}
  },width:'840px'});
  window.addEventListener(accountContextChanged,invalidate);modal.wrap.addEventListener('kx:modal-before-close',()=>window.removeEventListener(accountContextChanged,invalidate),{once:true});
}

export function openAssistNoticeDraft(scope,current){
 if(!current()||!document.getElementById('new-comm')||!sameCreationScope(scope,creationScope(state.session,scope.tenantRef,'notice')))return false;
 openCommunicationForm({estado:'borrador',tipo:'noticia',audiencia:'todos'},renderCommunications,scope);return true;
}
export async function renderCommunications(){
  const communicationContext=accountContextKey(state.session);
  setMainHtml('<div class="loading-card">Cargando comunicaciones…</div>');
  try{
    const items=await repos.communications.list(communicationLimit);if(communicationContext!==accountContextKey(state.session)||state.route!=='communications')return;const can=has(state.session,'communication');
    const visible=can?items:items.filter(x=>x.estado==='publicada');
    const feed=visible.map(x=>`<article class="feed-card publication-card" data-id="${esc(x.id)}"><button class="feed-open" data-id="${esc(x.id)}" aria-label="Abrir ${esc(x.titulo||'publicación')}"><div class="feed-media">${x.imagen_url?`<img ${mediaFrameAttrs(x.media_presentation,"community")} src="${esc(x.imagen_url)}" alt="">`:`<div class="feed-placeholder brand-feed-placeholder">${icon('shield',{size:42})}<span>${esc(clubMark())}</span></div>`}</div><div class="feed-body"><div>${badge(kindLabel(x.tipo),'neutral')} ${can?badge(x.estado,x.estado==='publicada'?'ok':x.estado==='programada'?'warn':'neutral'):''}</div><h3 ${contentTranslationAttrs({contentId:x.id,contentType:'communication_message',fieldName:'title',sourceLocale:x.source_locale||x.idioma||'',visibility:'public'})}>${esc(x.titulo)}</h3><p ${contentTranslationAttrs({contentId:x.id,contentType:'communication_message',fieldName:'body_preview',sourceLocale:x.source_locale||x.idioma||'',visibility:'public'})}>${esc(String(x.cuerpo||'').slice(0,210))}${String(x.cuerpo||'').length>210?'…':''}</p><div class="feed-meta"><span>${esc(audienceLabel(x.audiencia))} · ${dtFmt(x.evento_fecha||x.publicada_en||x.programada_para||x.creado_en)}</span><span class="feed-more">Leer más ${icon('chevronRight',{size:14})}</span></div></div></button>${can?`<div class="feed-admin-actions">${x.imagen_url?`<button class="btn btn-ghost btn-sm frame-comm" data-id="${esc(x.id)}">${icon('image',{size:14})} Ajustar</button>`:''}<button class="btn btn-ghost btn-sm edit-comm" data-id="${esc(x.id)}">${icon('edit',{size:14})} Editar</button><button class="btn btn-ghost btn-sm archive-comm" data-id="${esc(x.id)}">${icon('archive',{size:14})} Archivar</button><button class="btn btn-danger btn-sm delete-comm" data-id="${esc(x.id)}">${icon('trash',{size:14})} Eliminar</button></div>`:''}</article>`).join('');
    setMainHtml(`${pageHeader('Comunicaciones',can?'Feed editorial activo. Archiva lo antiguo y consulta el histórico bajo demanda; elimina solo contenido creado por error.':'Noticias, eventos y avisos del club',can?'<a class="btn btn-ghost" href="#archive">'+icon('archive',{size:16})+' Histórico</a><button class="btn btn-primary" id="new-comm">'+icon('plus',{size:16})+' Nueva publicación</button>':'','Contenido')}<div class="feed">${feed||empty('Sin comunicaciones')}</div>${items.length>=communicationLimit&&communicationLimit<300?'<div class="load-more-wrap"><button class="btn btn-ghost" id="load-more-communications">Ver publicaciones anteriores</button></div>':''}`);
    const reload=()=>renderCommunications();
    document.getElementById('new-comm')?.addEventListener('click',()=>openCommunicationForm(undefined,reload));
    document.getElementById('load-more-communications')?.addEventListener('click',()=>{communicationLimit=Math.min(300,communicationLimit+40);renderCommunications();});
    bind('.feed-open',id=>communicationDetail(items.find(x=>x.id===id),{can,reload}));
    bind('.frame-comm',id=>{const x=items.find(row=>row.id===id);if(!x?.imagen_url)return;openMediaFramingEditor({title:`Ajustar publicación · ${x.titulo||'Comunidad'}`,subtitle:'El original se conserva; este ajuste controla la tarjeta y la portada.',src:x.imagen_url,initial:x.media_presentation,preset:'community',onSave:async presentation=>{await repos.mediaFraming.set('communication',x.id,presentation);x.media_presentation=presentation;await reload();}});});
    bind('.edit-comm',id=>openCommunicationForm(items.find(x=>x.id===id),reload));
    bind('.archive-comm',id=>{const x=items.find(i=>i.id===id);confirmDialog('Archivar publicación','La publicación se conserva, pero deja de mostrarse en el feed habitual.',async()=>{await repos.communications.save({...x,estado:'archivada'});toast('Publicación archivada');await reload();},{confirmText:'Archivar'})});
    bind('.delete-comm',id=>{const x=items.find(i=>i.id===id);confirmDialog('Eliminar publicación y contenido','Se borrarán esta publicación, sus avisos vinculados y su imagen guardada. Esta acción no se puede deshacer.',async()=>{await repos.communications.delete(id);toast('Publicación e imagen eliminadas');await reload();},{confirmText:'Eliminar definitivamente',danger:true})});
  }catch(e){setError(e);setMainHtml(`${pageHeader('Comunicaciones')} ${empty('No se pudieron cargar las comunicaciones',humanError(e))}`)}
}

async function openMaterialMovements(product){
  let offset=0;const pageSize=10;let rows=[];
  const draw=async()=>{const page=await repos.material.movements(product.id,{limit:pageSize,offset});rows.push(...(page?.items||[]));offset=Number(page?.next_offset||rows.length);const body=`<div class="kx-stock-movements">${rows.length?rows.map(x=>`<article><div><strong>${esc(x.movement_type||'movimiento')}</strong><small>${dtFmt(x.created_at)}${x.variant_name?` · ${esc(x.variant_name)}`:''}</small></div><span>${Number(x.quantity_delta||0)>0?'+':''}${Number(x.quantity_delta||0)} uds.</span><small>Stock ${x.stock_before??'—'} → ${x.stock_after??'—'}${x.unit_cost!=null?` · coste ${money(x.unit_cost)}`:''}${x.unit_sale!=null?` · venta ${money(x.unit_sale)}`:''}${x.gross_margin!=null?` · margen ${money(x.gross_margin)}`:''}</small></article>`).join(''):empty('Sin movimientos',t('r89.inventoryMovesEmpty'))}</div>${page?.has_more?`<button class="btn btn-ghost" id="material-movements-more">${esc(t('r89.load10'))}</button>`:''}`;const modal=openDetail({title:`Movimientos · ${product.nombre}`,subtitle:t('r89.history10'),body,width:'820px'});modal.wrap.querySelector('#material-movements-more')?.addEventListener('click',async()=>{modal.close?.();await draw();});};
  await draw();
}
function openMaterialPricing(product,variant=null,reload=()=>{}){
  const currentCost=variant?.precio_compra_medio??product.precio_compra_medio??'';const currentSale=variant?.precio_venta??product.precio??'';const currentMin=variant?.stock_minimo??product.stock_minimo??'';const supplier=variant?.proveedor??product.proveedor??'';
  openForm({title:t('r89.costAndSale'),subtitle:`${product.nombre}${variant?` · ${[variant.talla,variant.color].filter(Boolean).join(' · ')}`:''}`,fields:[{name:'unit_cost',label:t('r89.purchaseAvg'),type:'number',step:'0.01',min:0,value:currentCost},{name:'sale_price',label:'Precio de venta',type:'number',step:'0.01',min:0,value:currentSale},{name:'minimum_stock',label:t('r89.minStock'),type:'number',min:0,value:currentMin},{name:'supplier',label:t('r89.supplier'),value:supplier},{name:'note',label:'Nota',type:'textarea',full:true}],submitText:t('r89.saveEconomic'),onSubmit:async v=>{await repos.material.inventoryMutate('pricing',{material_id:product.id,variant_id:variant?.id||null,unit_cost:v.unit_cost,sale_price:v.sale_price,minimum_stock:v.minimum_stock,supplier:v.supplier,note:v.note});toast('Costes y precios actualizados');await reload();}});
}
function openMaterialPurchase(product,variant=null,reload=()=>{}){
  openForm({title:t('r89.purchaseTitle'),subtitle:t('r89.purchaseHelp'),fields:[{name:'quantity',label:'Unidades compradas',type:'number',min:1,value:1,required:true},{name:'unit_cost',label:'Coste unitario real',type:'number',step:'0.01',min:0,required:true,value:variant?.precio_compra_medio??product.precio_compra_medio??''},{name:'supplier',label:t('r89.supplier'),value:variant?.proveedor??product.proveedor??''},{name:'note',label:'Referencia / nota',type:'textarea',full:true}],submitText:t('r89.registerPurchase'),onSubmit:async v=>{await repos.material.inventoryMutate('purchase',{material_id:product.id,variant_id:variant?.id||null,quantity:v.quantity,unit_cost:v.unit_cost,supplier:v.supplier,note:v.note});toast(t('r89.purchaseSaved'));await reload();}});
}
function openMaterialAdjustment(product,variant=null,reload=()=>{}){
  const current=Number(variant?.stock??product.stock??0);
  openForm({title:'Ajustar stock',subtitle:t('r89.adjustHelp'),fields:[{name:'operation',label:'Tipo',type:'select',value:'manual_adjustment',options:[{value:'manual_adjustment',label:'Ajuste de inventario'},{value:'internal_use',label:'Consumo interno'},{value:'loss',label:t('r89.loss')},{value:'return',label:t('r89.returnStock')}]},{name:'new_stock',label:t('r89.newStock'),type:'number',min:0,value:current},{name:'quantity',label:t('r89.operationQty'),type:'number',min:1,value:1},{name:'note',label:'Motivo',type:'textarea',full:true,required:true}],submitText:t('r89.saveMovement'),onSubmit:async v=>{await repos.material.inventoryMutate(v.operation,{material_id:product.id,variant_id:variant?.id||null,new_stock:v.new_stock,quantity:v.quantity,note:v.note});toast('Movimiento de stock registrado');await reload();}});
}

async function productDetail(product,{variants=[],members=[],can=false,canManage=false,reload=()=>{}}={}){
  const ownVariants=variants.filter(v=>v.material_id===product.id&&v.activa);
  const stock=ownVariants.length?ownVariants.reduce((s,v)=>s+Number(v.stock||0),0):Number(product.stock||0);
  const nameTranslation=await translateUserContentValue({contentId:product.id,contentType:'club_material_name',fieldName:'name',text:product.nombre||'',sourceLocale:product.source_locale||product.idioma||null,visibility:'tenant'});
  const displayName=nameTranslation?.translated_text||product.nombre||'Material';
  const body=`<article class="product-detail">
    <div class="product-detail-media">${product.imagen_url?`<img ${mediaFrameAttrs(product.media_presentation,"material")} src="${esc(product.imagen_url)}" alt="${esc(product.nombre)}">`:`<div class="product-detail-placeholder">${icon('shield',{size:70})}<strong>${esc(clubName().toUpperCase())}</strong></div>`}</div>
    <div class="product-detail-info"><div class="page-kicker">${esc(product.categoria||'Material del club')}</div><h2 ${contentTranslationAttrs({contentId:product.id,contentType:'club_material_name',fieldName:'name',sourceLocale:product.source_locale||product.idioma||'',visibility:'tenant'})}>${esc(product.nombre)}</h2><p ${contentTranslationAttrs({contentId:product.id,contentType:'club_material_description',fieldName:'description',sourceLocale:product.source_locale||product.idioma||'',visibility:'tenant'})}>${esc(product.descripcion||'Material oficial del club.')}</p><div class="product-detail-price">${money(product.precio)}</div>${canManage?`<div class="product-cost-summary"><span>${esc(t('r89.avgPurchase'))} <strong>${product.precio_compra_medio!=null?money(product.precio_compra_medio):'Sin registrar'}</strong></span><span>Margen/u <strong>${product.precio_compra_medio!=null?money(Number(product.precio||0)-Number(product.precio_compra_medio||0)):'—'}</strong></span><span>Proveedor <strong>${esc(product.proveedor||'—')}</strong></span></div>`:''}<div class="product-stock ${stock>0?'in':'out'}">${stock>0?`${stock} unidades disponibles`:'Consulta disponibilidad'}</div>
      ${ownVariants.length?`<div class="variant-grid">${ownVariants.map(v=>`<div class="variant-chip"><strong>${esc([v.talla,v.color].filter(Boolean).join(' · ')||v.referencia||'Variante')}</strong><small>${Number(v.stock||0)} uds.${v.referencia?` · ${esc(v.referencia)}`:''}</small></div>`).join('')}</div>`:''}
    </div>
  </article>`;
  let actions='';
  if(can)actions=`${product.imagen_url?`<button class="btn btn-ghost detail-frame-material">${icon('image',{size:16})} Ajustar imagen</button>`:''}<button class="btn btn-ghost detail-edit-material">${icon('edit',{size:16})} Editar</button><button class="btn btn-ghost detail-variant-material">${icon('plus',{size:16})} Añadir variante</button>${canManage?`<button class="btn btn-primary detail-purchase-material">${esc(t('r89.registerPurchase'))}</button><button class="btn btn-ghost detail-pricing-material">${esc(t('r89.costSale'))}</button><button class="btn btn-ghost detail-adjust-material">Ajustar stock</button><button class="btn btn-ghost detail-movements-material">Movimientos</button>`:''}${product.activo?`<button class="btn btn-ghost detail-archive-material">${icon('archive',{size:16})} Desactivar</button>`:''}<button class="btn btn-ghost detail-delete-material">${icon('archive',{size:16})} Archivar</button>${canManage?`<button class="btn btn-danger detail-purge-material">${icon('trash',{size:16})} Eliminar sin histórico</button>`:''}`;
  else actions=`<button class="btn btn-primary detail-request-material">${icon('shoppingBag',{size:16})} Solicitar material</button>`;
  const modal=openDetail({title:displayName,subtitle:`${product.categoria||'Material'} · ${money(product.precio)}`,body,actions,width:'900px',className:'product-modal'});
  if(can){
    modal.wrap.querySelector('.detail-frame-material')?.addEventListener('click',()=>openMediaFramingEditor({title:`Ajustar material · ${product.nombre}`,subtitle:'El modo recomendado muestra el artículo completo. El original se conserva.',src:product.imagen_url,initial:product.media_presentation,preset:'material',onSave:async presentation=>{await repos.mediaFraming.set('material_item',product.id,presentation);product.media_presentation=presentation;setTimeout(()=>productDetail(product,{variants,members,can,canManage,reload}),80);}}));
    modal.wrap.querySelector('.detail-edit-material')?.addEventListener('click',()=>{closeModal();openMaterialForm(product,reload)});
    modal.wrap.querySelector('.detail-variant-material')?.addEventListener('click',()=>{closeModal();openVariantForm(product,reload)});
    modal.wrap.querySelector('.detail-archive-material')?.addEventListener('click',()=>confirmDialog('Desactivar material','El artículo dejará de mostrarse a familias y alumnado, pero conservará pedidos e histórico.',async()=>{await repos.material.save({...product,activo:false});toast('Material desactivado');closeModal();await reload();},{confirmText:'Desactivar'}));
    modal.wrap.querySelector('.detail-purchase-material')?.addEventListener('click',()=>{closeModal();openMaterialPurchase(product,null,reload)});
    modal.wrap.querySelector('.detail-pricing-material')?.addEventListener('click',()=>{closeModal();openMaterialPricing(product,null,reload)});
    modal.wrap.querySelector('.detail-adjust-material')?.addEventListener('click',()=>{closeModal();openMaterialAdjustment(product,null,reload)});
    modal.wrap.querySelector('.detail-movements-material')?.addEventListener('click',()=>openMaterialMovements(product));
    modal.wrap.querySelector('.detail-delete-material')?.addEventListener('click',()=>confirmDialog('Archivar material',t('r89.safeMaterialArchive'),async()=>{await repos.lifecycle.action('material',[product.id],'archivar','Archivo desde Materiales');toast('Material archivado');closeModal();await reload();},{confirmText:'Archivar'}));
    modal.wrap.querySelector('.detail-purge-material')?.addEventListener('click',()=>confirmDialog('Eliminar material definitivamente','Solo se puede eliminar un material SIN pedidos ni entregas vinculadas. El servidor comprobará el historial antes de borrar. Si tiene movimientos, utiliza Archivar para conservarlos.',async()=>{await repos.material.delete(product.id);toast('Material eliminado definitivamente: no existía historial de pedidos ni entregas.');closeModal();await reload();},{confirmText:'Eliminar si no tiene histórico',danger:true}));
  }else modal.wrap.querySelector('.detail-request-material')?.addEventListener('click',()=>{closeModal();openMaterialRequest(product.id,{members,variants,items:[product],reload})});
}

const itemFields=(disciplines)=>[
  {name:'disciplina_id',label:'Disciplina',type:'select',options:options(disciplines.filter(d=>d.activa))},
  {name:'nombre',label:'Nombre',required:true},{name:'categoria',label:'Categoría'},
  {name:'precio_compra_medio',label:t('r89.purchaseAvg'),type:'number',step:'0.01',min:0},{name:'precio',label:'Precio de venta',type:'number',step:'0.01',min:0,value:0},{name:'stock_minimo',label:t('r89.minStock'),type:'number',min:0},{name:'proveedor',label:t('r89.supplier')},{name:'stock',label:'Stock base',type:'number',min:0,value:0},{name:'referencia',label:'Referencia'},
  {name:'imagen',label:'Imagen del producto',type:'file',accept:'image/jpeg,image/png,image/webp,image/gif',help:'JPG, PNG, WEBP o GIF · máximo 5 MB. Si sustituyes la imagen, la anterior se elimina.'},
  {name:'quitar_imagen',label:'Quitar imagen actual',type:'checkbox',value:false},
  {name:'descripcion',label:'Descripción',type:'textarea',full:true,rows:5},{name:'obligatorio',label:'Obligatorio',type:'checkbox',value:false},{name:'activo',label:'Activo',type:'checkbox',value:true}
];
let _materialDisciplines=[];
function openMaterialForm(x={activo:true,obligatorio:false},reload=()=>{}){
  openForm({title:x.id?'Editar material':'Nuevo material',subtitle:x.imagen_url?'Puedes conservar, sustituir o eliminar la imagen actual.':'Añade una fotografía para una tienda más visual.',fields:itemFields(_materialDisciplines),initial:{...x,quitar_imagen:false},onSubmit:async v=>{const oldImage=x.imagen_url||'';let imageUrl=v.quitar_imagen?'':oldImage;let uploaded='';try{if(v.imagen){uploaded=await repos.material.uploadImage(v.imagen);imageUrl=uploaded;}const saved=await repos.material.save({...x,...v,imagen_url:imageUrl,id:x.id||null});const savedId=saved?.id||x.id;if(savedId)await repos.material.inventoryMutate('pricing',{material_id:savedId,unit_cost:v.precio_compra_medio,sale_price:v.precio,minimum_stock:v.stock_minimo,supplier:v.proveedor,note:t('r89.materialUpdateNote')});if(savedId)void Promise.all([prewarmUserContentTranslations({contentId:savedId,contentType:'club_material_name',fieldName:'name',text:v.nombre||'',visibility:'tenant'}),prewarmUserContentTranslations({contentId:savedId,contentType:'club_material_description',fieldName:'description',text:v.descripcion||'',visibility:'tenant'})]);if(oldImage&&oldImage!==imageUrl)await repos.material.removeImage(oldImage).catch(()=>{});toast('Material guardado');await reload();}catch(e){if(uploaded)await repos.material.removeImage(uploaded).catch(()=>{});throw e;}},width:'760px'});
}
function openVariantForm(product,reload=()=>{}){
  openForm({title:'Nueva variante',subtitle:product?.nombre||'',fields:[{name:'talla',label:'Talla'},{name:'color',label:'Color'},{name:'referencia',label:'Referencia'},{name:'stock',label:'Stock',type:'number',min:0,value:0},{name:'activa',label:'Activa',type:'checkbox',value:true}],onSubmit:async v=>{await repos.material.saveVariant({...v,material_id:product.id});toast('Variante guardada');await reload();}});
}
function openMaterialRequest(materialId='',ctx={}){
  const {members=[],variants=[],items=[],reload=()=>{},canManage=false}=ctx;
  if(!members.length){toast('No hay un alumno vinculado disponible para esta solicitud.','error');return;}
  const activeItems=items.filter(i=>i.activo!==false);
  const fields=[{name:'socio_id',label:'Alumno',type:'select',required:true,options:options(members,m=>`${m.apellidos||''}, ${m.nombre}`.replace(/^, /,''))},{name:'material_id',label:'Artículo',type:'select',required:true,value:materialId,options:options(activeItems)},{name:'variante_id',label:'Talla / color (opcional)',type:'select',options:[]},{name:'cantidad',label:'Cantidad',type:'number',min:1,value:1},{name:'observaciones',label:'Observaciones',type:'textarea',full:true,placeholder:'Talla aproximada, consulta o detalle para secretaría…'},...(canManage?[{name:'validar_ahora',label:'Validar ahora, descontar stock y generar cargo',type:'checkbox',value:false,full:true,help:'Si no lo marcas, quedará pendiente para que otra persona autorizada lo valide.'}]:[])];
  const modal=openForm({title:canManage?'Registrar retirada de material':'Solicitar material al club',subtitle:canManage?'Puedes dejarla pendiente o validarla de forma atómica.':'El club validará la retirada antes de descontar stock y generar el cargo.',fields,submitText:canManage?'Registrar retirada':'Enviar para validar',onSubmit:async v=>{const out=await repos.material.request(v);toast(out?.estado==='validado'?'Retirada validada y cargo generado':'Retirada pendiente de validación');await reload();}});
  const materialSelect=modal.form.elements.material_id,variantSelect=modal.form.elements.variante_id;
  const refreshVariants=()=>{const mid=materialSelect.value;const opts=variants.filter(v=>v.activa&&v.material_id===mid);variantSelect.innerHTML='<option value="">Sin variante</option>'+opts.map(v=>`<option value="${esc(v.id)}">${esc([v.talla,v.color].filter(Boolean).join(' · ')||v.referencia||'Variante')} · stock ${Number(v.stock||0)}</option>`).join('');};
  materialSelect.addEventListener('change',refreshVariants);refreshVariants();
}

export async function renderMaterial(){
  setMainHtml('<div class="loading-card">Cargando material…</div>');
  try{
    const materialContext=accountContextKey(state.session);
    const can=has(state.session,'material'),canManage=has(state.session,'materialManage');const [items,variants,orders,disciplines,members,inventory]=await Promise.all([repos.material.list(),repos.material.variants(),repos.material.orders(materialOrderLimit),repos.catalog.disciplines(),repos.members.list(),canManage?repos.material.inventory().catch(()=>null):Promise.resolve(null)]);if(materialContext!==accountContextKey(state.session)||state.route!=='material')return;_materialDisciplines=disciplines;
    const canCounter=canUseClubChargeShortcut(state.session)&&releaseReady('counterSales');
    const visible=items.filter(x=>x.activo||can);
    const products=visible.map(x=>{const own=variants.filter(v=>v.material_id===x.id&&v.activa);const stock=own.length?own.reduce((sum,v)=>sum+Number(v.stock||0),0):Number(x.stock||0);return `<article class="product-card ${x.activo===false?'product-inactive':''}"><button class="product-open" data-id="${esc(x.id)}"><div class="product-media">${x.imagen_url?`<img ${mediaFrameAttrs(x.media_presentation,"material")} src="${esc(x.imagen_url)}" alt="">`:`<div class="feed-placeholder product-brand-placeholder">${icon('shield',{size:42})}<span>${esc(clubMark())}</span></div>`}</div><div class="product-body"><div class="page-kicker">${esc(x.categoria||'Material')}</div><h3 ${contentTranslationAttrs({contentId:x.id,contentType:'club_material_name',fieldName:'name',sourceLocale:x.source_locale||x.idioma||'',visibility:'tenant'})}>${esc(x.nombre)}</h3><small class="muted" ${contentTranslationAttrs({contentId:x.id,contentType:'club_material_description',fieldName:'description',sourceLocale:x.source_locale||x.idioma||'',visibility:'tenant'})}>${esc(String(x.descripcion||'').slice(0,90))}</small><div class="product-price">${money(x.precio)}</div><div class="product-stock-line"><small>${stock>0?`${stock} disponibles`:'Consultar stock'}</small>${x.activo===false?badge('Desactivado','neutral'):''}</div><span class="product-more">Ver detalles ${icon('chevronRight',{size:14})}</span></div></button></article>`}).join('');
    const orderRows=orders.map(o=>{const v=variants.find(x=>x.id===o.variante_id);const pending=['reservado','pendiente_validacion','preparado'].includes(o.estado);return `<tr><td>${dateFmt(o.creado_en)}</td><td>${esc(members.find(m=>m.id===o.socio_id)?.nombre||'—')}</td><td><strong>${esc(items.find(i=>i.id===o.material_id)?.nombre||'—')}</strong>${v?`<small class="muted">${esc([v.talla,v.color].filter(Boolean).join(' · '))}</small>`:''}</td><td>${esc(o.cantidad)}</td><td>${money(o.importe_total)}</td><td>${badge(orderLabel(o.estado),o.estado==='validado'||o.estado==='entregado'?'ok':o.estado==='cancelado'?'danger':pending?'warn':'neutral')}</td><td>${canManage&&pending?`<div class="row-actions"><button class="btn btn-primary btn-sm validate-material-order" data-id="${esc(o.id)}">Validar y generar cargo</button><button class="btn btn-danger btn-sm cancel-material-order" data-id="${esc(o.id)}">Cancelar</button></div>`:o.cuota_id?`<a class="btn btn-ghost btn-sm" href="#fees">Ver cargo</a>`:''}</td></tr>`});
    setMainHtml(`${pageHeader(can?'Material':'Tienda del club',can?'Catálogo, variantes y pedidos':'Material oficial, equipación y solicitudes',`${can?'<button class="btn btn-primary" id="new-material">'+icon('plus',{size:16})+' Nuevo material</button>':''}${canCounter?'<button class="btn btn-ghost" id="material-counter-sales">'+icon('wallet',{size:16})+' '+esc(counterCopy('sales'))+'</button>':''}<button class="btn btn-ghost" id="request-material">${icon('shoppingBag',{size:16})} Solicitar material</button>`,'Contenido')}${canManage&&inventory?.summary?`<div class="metrics material-inventory-kpis"><div class="metric"><span>Unidades en stock</span><strong>${Number(inventory.summary.units||0)}</strong></div><div class="metric"><span>Valor a coste</span><strong>${money(Number(inventory.summary.inventory_cost||0))}</strong></div><div class="metric"><span>${esc(t('r89.potentialSale'))}</span><strong>${money(Number(inventory.summary.potential_sale||0))}</strong></div><div class="metric"><span>Margen potencial</span><strong>${money(Number(inventory.summary.potential_sale||0)-Number(inventory.summary.inventory_cost||0))}</strong></div></div>`:''}<section class="store-hero"><div><span class="page-kicker">${esc(clubName())} · Material</span><h2>Equípate para entrenar.</h2><p>Consulta material oficial, tallas y disponibilidad. Envía tu solicitud directamente al club.</p></div><div class="store-hero-mark">${icon('shield',{size:58})}<strong>${esc(clubMark())}</strong></div></section>${productViewToolbar('material',state.session)}<div class="material-grid" data-catalog-area="material">${products||empty('Sin material')}</div><div style="height:18px"></div>${card(canManage?'Pedidos':'Mis pedidos',`${orderRows.length?table(['Fecha','Alumno','Artículo','Cant.','Importe','Estado','Acciones'],orderRows):empty('Sin pedidos','Las solicitudes que realices aparecerán aquí con su estado.')}${orders.length>=materialOrderLimit&&materialOrderLimit<400?'<div class="load-more-wrap"><button class="btn btn-ghost" id="load-more-material-orders">Cargar pedidos anteriores</button></div>':''}`)}`);
  bindProductView('material',state.session);
    const reload=()=>renderMaterial();
    document.getElementById('material-counter-sales')?.addEventListener('click',()=>{if(materialContext===accountContextKey(state.session)&&state.route==='material'&&canUseClubChargeShortcut(state.session)&&releaseReady('counterSales'))void openClubCounterSales().catch(setError);});
    document.getElementById('new-material')?.addEventListener('click',()=>openMaterialForm(undefined,reload));
    document.getElementById('request-material')?.addEventListener('click',()=>openMaterialRequest('',{members,variants,items:visible,reload,canManage}));
    document.getElementById('load-more-material-orders')?.addEventListener('click',()=>{materialOrderLimit=Math.min(400,materialOrderLimit+10);renderMaterial();});
    bind('.product-open',id=>productDetail(items.find(x=>x.id===id),{variants,members,can,canManage,reload}));
    bind('.validate-material-order',id=>confirmDialog('Validar retirada y generar cargo','La operación descontará stock, registrará la entrega y añadirá la deuda del material al estado de cuenta.',async()=>{await repos.material.orderStatus(id,'validado');toast('Retirada validada y cargo generado');window.dispatchEvent(new CustomEvent('uw-notifications-changed'));await reload();},{confirmText:'Validar y generar cargo'}));
    bind('.cancel-material-order',id=>confirmDialog('Cancelar retirada','No se descontará stock ni se generará ningún cargo.',async()=>{await repos.material.orderStatus(id,'cancelado');toast('Retirada cancelada');await reload();},{confirmText:'Cancelar retirada',danger:true}));
  }catch(e){setError(e);setMainHtml(`${pageHeader('Material')} ${empty('No se pudo cargar el material',humanError(e))}`)}
}

const notificationRoute=(route)=>({fees:'finance',materials:'material',home:'dashboard'}[String(route||'')]||String(route||'dashboard'));
const SYSTEM_NOTIFICATION_TYPES=new Set(['clase','cuota','aviso_cobro','pago','validacion_pago','recibo','reserva_sesion','sesion_cambio']);
const localizedNotificationCopy=(n)=>SYSTEM_NOTIFICATION_TYPES.has(String(n?.tipo||''))?{title:localizeSystemText(n?.titulo||''),body:localizeSystemText(n?.cuerpo||'')}:{title:n?.titulo||'',body:n?.cuerpo||''};

const notificationScopeClock=createContextClock(()=>accountContextKey(state.session,client.session?.user?.id));
if(typeof window!=='undefined')window.addEventListener(accountContextChanged,()=>notificationScopeClock.invalidate());
export async function renderNotifications(){
  const notificationSession=state.session,ticket=notificationScopeClock.snapshot(),route=state.route;
  const currentScope=()=>state.session===notificationSession&&notificationScopeClock.current(ticket)&&state.route===route;
  setMainHtml('<div class="loading-card">Cargando notificaciones…</div>');
  const loading=document.querySelector('#main-view .loading-card');
  const currentNotifications=()=>currentScope()&&!!loading?.isConnected;
  try{
    const items=await repos.notifications.list({limit:notificationLimit});if(!currentNotifications())return;
    const nativePush=Boolean(window.UrbanWarriorsNative?.getNotificationPermissionState);
    const permissionState=nativePush?String(window.UrbanWarriorsNative.getNotificationPermissionState()||'prompt'):'unavailable';
    const pushAction=nativePush?`<button class="btn btn-ghost" id="notification-permission">${permissionState==='granted'?'Notificaciones activadas':permissionState==='settings'||permissionState==='rationale'?'Abrir ajustes de notificaciones':'Activar notificaciones'}</button>`:'';
    const category=(n)=>n.requiere_accion===true?'accion':n.tipo==='reserva_sesion'||n.tipo==='sesion_cambio'||n.tipo==='clase'?'sesiones':n.tipo==='comunidad'?'comunidad':n.tipo==='comunicacion'||n.tipo==='evento'?'comunicaciones':'otros';
    const grouped=new Map();for(const n of items){const key=category(n);const g=grouped.get(key)||{key,items:[],unread:0};g.items.push(n);if(!n.leida)g.unread++;grouped.set(key,g);}
    const labels={accion:'Requiere acción',sesiones:'Sesiones y asistencia',comunidad:'Comunidad del Club',comunicaciones:'Comunicaciones',otros:'Otros avisos'};
    const ordered=[...grouped.values()].sort((a,b)=>(a.key==='accion'?-1:0)-(b.key==='accion'?-1:0));
    const groupCards=ordered.map(g=>{
      const canBulk=g.key!=='accion'&&g.unread>0;
      const initialLimit=g.key==='accion'?20:12;
      const renderRow=n=>{
        const route=notificationRoute(n.ruta);
        const action=n.requiere_accion
          ? `<button class="btn btn-primary btn-sm review-notification" data-id="${esc(n.id)}" data-route="${esc(route)}">${icon('chevronRight',{size:14})} Revisar</button>`
          : `${n.ruta?`<a class="btn btn-ghost btn-sm" href="#${esc(route)}">Ver</a>`:''}${!n.leida?`<button class="btn btn-primary btn-sm mark-read" data-id="${esc(n.id)}">Leída</button>`:badge('Leída','neutral')}`;
        const copy=localizedNotificationCopy(n);
        return quickRow(icon(n.tipo==='evento'?'calendar':n.tipo==='comunicacion'?'megaphone':n.tipo==='comunidad'?'sparkles':'bell'),copy.title,copy.body||`${n.tipo} · ${dtFmt(n.creado_en)}`,action);
      };
      const visibleRows=g.items.slice(0,initialLimit).map(renderRow).join('');
      const extraRows=g.items.slice(initialLimit).map(renderRow).join('');
      const more=extraRows?`<details class="notification-more"><summary>Ver ${g.items.length-initialLimit} avisos más</summary><div class="quick-list">${extraRows}</div></details>`:'';
      return `<section class="notification-group ${g.key==='accion'?'notification-group-action':''}"><header><div><span class="page-kicker">${esc(labels[g.key]||g.key)}</span><h3>${g.items.length} aviso${g.items.length===1?'':'s'}</h3><small>${g.unread} sin leer${g.key==='accion'?' · abre cada tarea para revisarla':''}</small></div><div class="row-actions">${canBulk?`<button class="btn btn-ghost btn-sm mark-group" data-category="${esc(g.key)}">Marcar informativas del grupo</button>`:''}</div></header><div class="quick-list">${visibleRows}</div>${more}</section>`;
    }).join('');
    const unread=items.filter(n=>!n.leida).length;const actionUnread=items.filter(n=>!n.leida&&n.requiere_accion===true).length;const informativeUnread=items.filter(n=>!n.leida&&n.requiere_accion!==true).length;
    setMainHtml(`${pageHeader('Notificaciones','Limpia avisos informativos sin perder tareas pendientes',`${pushAction}${informativeUnread?'<button class="btn btn-primary" id="mark-all-read">Marcar informativas como leídas</button>':''}`,'Cuenta')}<div class="metrics"><div class="metric"><span>Sin leer</span><strong>${unread}</strong><small>${informativeUnread} informativas</small></div><div class="metric"><span>Sin leer que requieren acción</span><strong>${actionUnread}</strong><small>se mantienen hasta resolver la tarea</small></div><div class="metric"><span>Grupos</span><strong>${grouped.size}</strong><small>categorías activas</small></div></div>${actionUnread?'<div class="alert alert-warning notification-action-note"><strong>Hay tareas pendientes</strong><span>“Marcar informativas como leídas” nunca oculta estas tareas. Abre “Revisar” y resuélvelas en su apartado para cerrarlas.</span></div>':''}<div class="notification-groups">${groupCards||empty('Sin notificaciones')}</div>${items.length>=notificationLimit&&notificationLimit<300?'<div class="load-more-wrap"><button class="btn btn-ghost" id="load-more-notifications">Cargar avisos anteriores</button></div>':''}<p class="muted" style="margin-top:14px">El centro carga el historial de forma progresiva. Los avisos antiguos no se descargan todos de golpe.</p>`);
    const pushAccount=client.session?.user?.id,view=document.querySelector('.notification-groups');
    const currentView=()=>currentScope()&&!!view?.isConnected;
    const runNotificationAction=async(action,success)=>{if(!currentView())return;let pending;try{pending=Promise.resolve(action()).then(value=>({value}),error=>({error}));}catch(error){pending=Promise.resolve({error});}await renderNotifications();const result=await pending;if(!currentScope())return;if(result.error){if(result.error.message!=='KOMBAX_CONTEXT_CHANGED')setError(result.error);}else toast(success(result.value));if(currentScope())await renderNotifications();};
    const pushHost=document.createElement('div');
    document.querySelector('.notification-groups')?.before(pushHost);
    void mountWebPushSettings(pushHost,{nativeAction:false,account:pushAccount,rpc:(name,args)=>client.rpc(name,args),locale:getLocale(),current:()=>currentView()&&!!pushAccount&&client.session?.user?.id===pushAccount&&!state.session?.support_mode&&pushHost.isConnected});
    bind('.mark-read',async(id,el)=>{if(!currentView())return;el.disabled=true;await runNotificationAction(()=>repos.notifications.markRead(id),()=> 'Notificación leída y guardada');});
    document.getElementById('mark-all-read')?.addEventListener('click',()=>runNotificationAction(()=>repos.notifications.markInformative(),out=>`${Number(out?.marcadas_informativas??informativeUnread)} avisos informativos marcados como leídos`));
    document.querySelectorAll('.mark-group').forEach(b=>b.addEventListener('click',async()=>{const cat=b.dataset.category;const group=[...grouped.values()].find(g=>g.key===cat);const types=[...new Set((group?.items||[]).filter(n=>!n.leida&&n.requiere_accion!==true).map(n=>n.tipo))];await runNotificationAction(()=>Promise.all(types.map(t=>repos.notifications.markGroup(t))),()=> 'Avisos informativos del grupo marcados como leídos');}));
    document.querySelectorAll('.review-notification').forEach(b=>b.addEventListener('click',()=>{if(!currentView()||b.disabled)return;b.disabled=true;const route=notificationRoute(b.dataset.route);if(location.hash!==`#${route}`)location.hash=`#${route}`;else window.dispatchEvent(new HashChangeEvent('hashchange'));}));
    document.getElementById('load-more-notifications')?.addEventListener('click',()=>{if(!currentView())return;notificationLimit=Math.min(300,notificationLimit+80);repos.notifications.invalidate();renderNotifications();});
    document.getElementById('notification-permission')?.addEventListener('click',()=>{if(!currentView())return;try{if(permissionState==='granted'||permissionState==='settings'||permissionState==='rationale'){window.UrbanWarriorsNative.openNotificationSettings();toast('Revisa el permiso global de KOMBAX en Ajustes');}else{window.UrbanWarriorsNative.requestNotifications();toast('Android mostrará la solicitud oficial de notificaciones');}setTimeout(()=>{if(currentView())renderNotifications();},900);}catch(e){setError(e)}});
  }catch(e){if(!currentNotifications()||e?.message==='KOMBAX_CONTEXT_CHANGED')return;setError(e);setMainHtml(`${pageHeader('Notificaciones')} ${empty('No se pudieron cargar las notificaciones',humanError(e))}`)}
}
