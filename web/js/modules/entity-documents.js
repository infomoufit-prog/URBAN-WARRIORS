import {releaseReady} from '../core/release-readiness.js';
import {inspectMigrationFiles} from '../core/assist-attachments.js';
import {t,getLocale} from '../i18n/index.js';
import {assistArchiveCopy} from '../i18n/assist-private-archive-copy.js';
import {pdfIndexActions,reviewEntityPdf,removeEntityPdfIndex} from '../ui/entity-pdf-index.js';
import {entityPdfCopy as PDF} from '../i18n/entity-pdf-copy.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {esc,dateFmt,humanError} from '../core/utils.js';
import {card,openForm,openDetail,confirmDialog,toast,setError} from '../ui/components.js';
const bucket='kx-entity-documents';
const categories=[['facturas','Facturas'],['gastos','Gastos'],['fiscalidad','Fiscalidad'],['federativas','Federativas'],['subvenciones','Subvenciones'],['otro','Otro']];
const fiscalCategories=new Set(['facturas','gastos','fiscalidad','subvenciones']);
export const canFiscalArchive=()=>Boolean(state.session?.club_id&&!state.session.support_mode&&['direccion','economia'].includes(state.session.rol));
const options=categories.map(([value,label])=>({value,label}));
const categoryOptions=({profileId=null,fiscalOnly=false,role=state.session?.rol}={})=>options.filter(x=>
 (!fiscalOnly||fiscalCategories.has(x.value))&&
 (profileId||role==='direccion'||(role==='economia'&&fiscalCategories.has(x.value))||(role==='secretaria'&&['federativas','otro'].includes(x.value))));

const sheetMimes=['text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const allowedMimes=['application/pdf','image/jpeg','image/png','image/webp',...sheetMimes];
const fiscalMeta=[['fecha','Fecha','date'],['periodo','Periodo'],['proveedor','Proveedor'],['cif','CIF/NIF'],['numero','Número de factura'],['base','Base (€)','number'],['iva','IVA (€)','number'],['total','Total (€)','number'],['justificante','Justificante de pago'],['centro_coste','Centro de coste'],['subvencion','Subvención'],['licencia','Referencia licencia'],['caducidad','Caducidad','date'],['carpeta','Carpeta / proyecto / año'],['etiquetas','Etiquetas']];
export function entityDocumentsCard({profileId=null,fiscalOnly=false}={}){
 if(fiscalOnly&&(profileId||!canFiscalArchive()))return '';
 if(!profileId&&(!state.session?.club_id||!['direccion','secretaria','economia'].includes(state.session.rol)))return '';
 if(profileId&&(!state.session?.id||state.session?.support_mode))return '';
 const intro=profileId?'Archivo privado de esta identidad. No comparte documentos con clubes afiliados ni con otras identidades.':'Facturas, gastos, fiscalidad, subvenciones y otros documentos generales del club. Selecciona la categoría al guardar. No requiere alumno y nunca se publica a familia/alumno.';
 return card('Documentos de entidad', '<p>'+esc(intro)+'</p><div id="entity-doc-controls"><input id="entity-doc-query" type="search" placeholder="Buscar documento, proveedor, proyecto…"><select id="entity-doc-category" aria-label="Categoría de documentos de entidad"><option value="">Todas las categorías</option>'+categoryOptions({profileId,fiscalOnly}).map(o=>'<option value="'+esc(o.value)+'">'+esc(o.label)+'</option>').join('')+'</select><select id="entity-doc-status"><option value="vigente">Vigentes</option><option value="archivado">Archivados</option><option value="sustituido">Sustituidos</option><option value="todos">Todos</option><option value="pendiente">Mis subidas pendientes</option></select><button class="btn btn-primary" id="entity-doc-new">Subir documento de entidad</button><span id="entity-doc-count" class="badge badge-neutral" aria-live="polite"></span></div><div id="entity-doc-results" aria-live="polite">Cargando…</div>');
}
export function attachEntityDocuments({profileId=null,isActive=()=>true,fiscalOnly=false}={}){
 if(fiscalOnly&&(profileId||!canFiscalArchive()))return;
 const result=document.getElementById('entity-doc-results');if(!result)return;
 const key=accountContextKey(state.session),club=state.session.club_id;
 const target=profileId?{p_profile_id:profileId}:{p_club_id:club};
 const storageBucket=profileId?'kx-profile-documents':bucket;
 const guard=()=>{if(key!==accountContextKey(state.session)||!result.isConnected||(fiscalOnly&&(!canFiscalArchive()||!isActive()))||(profileId&&(!isActive()||state.session?.support_mode)))throw new Error('El espacio activo ha cambiado.');};
 const rpc=(name,args)=>{guard();return backend.globalWriteRpc(profileId?name.replace('app_kx_entity_docs_','app_kx_profile_docs_'):name,{...target,...args});};
 const read=(name,args)=>{guard();return backend.globalReadRpc(profileId?name.replace('app_kx_entity_docs_','app_kx_profile_docs_'):name,{...target,...args});};
 const load=async()=>{try{
 const query=document.getElementById('entity-doc-query')?.value||'',status=document.getElementById('entity-doc-status')?.value||'vigente',category=document.getElementById('entity-doc-category')?.value||'';
 const list=await read('app_kx_entity_docs_list',{p_query:query,p_status:status});guard();if(!result.isConnected)return;
 if(query!==document.getElementById('entity-doc-query')?.value||status!==document.getElementById('entity-doc-status')?.value||category!==(document.getElementById('entity-doc-category')?.value||''))return;
 if(!Array.isArray(list))throw Error('No se pudo consultar el archivo de entidad.');
 const allowed=new Set(categoryOptions({profileId,fiscalOnly}).map(o=>o.value));
 const rows=list.filter(d=>allowed.has(d.category)&&(!category||d.category===category));
 document.getElementById('entity-doc-count').textContent=rows.length+' documentos'+(list.length>=500?' entre los cargados':'');
 // Preserve the actual scroll position while refreshing rows after an archive/restore.
 const scrolling=document.scrollingElement,scrollY=scrolling?.scrollTop||window.scrollY||0;
 const prior=Array.from(result.querySelectorAll('[data-doc-card]')).filter(node=>node.getBoundingClientRect().bottom>=0);
 const offsets=prior.slice(0,4).map(node=>({id:node.dataset.docCard,top:node.getBoundingClientRect().top}));
 result.innerHTML=rows.length?rows.map(d=>`<article class="card" data-doc-card="${esc(d.id)}"><strong data-kx-user-content>${esc(d.nombre)}</strong><p><small><span>${esc(categories.find(x=>x[0]===d.category)?.[1]||d.category)}</span> · <span>${esc(d.estado)}</span> · <span>Interno</span> · ${dateFmt(d.creado_en)}</small></p><p data-kx-user-content>${esc(d.metadata?.proveedor||'')} ${esc(d.metadata?.numero||'')} ${esc(d.metadata?.carpeta||'')}</p>${['base','iva','total'].some(k=>d.metadata?.[k]!==undefined&&d.metadata[k]!=='')?'<p>'+[['base','Base (€)'],['iva','IVA (€)'],['total','Total (€)']].filter(([k])=>d.metadata?.[k]!==undefined&&d.metadata[k]!=='').map(([k,l])=>'<span>'+esc(l)+'</span>: <span data-kx-user-content>'+esc(d.metadata[k])+'</span>').join(' · ')+'</p>':''}<div class="row-actions">${d.estado==='pendiente'?'<button class="btn btn-primary btn-sm" data-doc-action="finalize" data-id="'+esc(d.id)+'">Verificar y recuperar</button><button class="btn btn-ghost btn-sm" data-doc-action="abandon" data-id="'+esc(d.id)+'">Descartar reserva vacía (30 min)</button>':(sheetMimes.includes(d.mime_type)?'':'<button class="btn btn-ghost btn-sm" data-doc-action="view" data-id="'+esc(d.id)+'">Ver</button>')+'<button class="btn btn-ghost btn-sm" data-doc-action="download" data-id="'+esc(d.id)+'">Descargar</button>'}${['vigente','archivado'].includes(d.estado)?'<details class="kx-entity-doc-actions"><summary class="btn btn-ghost btn-sm">'+esc(t('common.actions.more'))+'</summary><div class="row-actions">':''}${d.estado==='vigente'?'<button class="btn btn-ghost btn-sm" data-doc-action="edit" data-id="'+esc(d.id)+'">Ficha</button><button class="btn btn-ghost btn-sm" data-doc-action="replace" data-id="'+esc(d.id)+'">Sustituir</button><button class="btn btn-ghost btn-sm" data-doc-action="archive" data-id="'+esc(d.id)+'">Archivar</button>':d.estado==='archivado'?'<button class="btn btn-primary btn-sm" data-doc-action="restore" data-id="'+esc(d.id)+'">Restaurar</button>':''}${profileId?'':pdfIndexActions(d)}${['vigente','archivado'].includes(d.estado)?'</div></details>':''}</div>${!profileId&&d.matched_content?'<small data-pdf-match>'+esc(PDF('matched'))+'</small>':''}</article>`).join(''):'<p>No hay documentos de entidad para este filtro.</p>';
 if(offsets.length||scrollY){const matching=offsets.map(x=>({old:x,node:Array.from(result.querySelectorAll('[data-doc-card]')).find(n=>n.dataset.docCard===x.id)})).find(x=>x.node);const top=matching?(scrolling?.scrollTop||0)+matching.node.getBoundingClientRect().top-matching.old.top:scrollY;if(scrolling)scrolling.scrollTop=Math.max(0,top);}
 result.querySelectorAll('[data-doc-action]').forEach(btn=>btn.addEventListener('click',()=>act(rows.find(d=>d.id===btn.dataset.id),btn.dataset.docAction)));
 }catch(e){if(result.isConnected){result.textContent='No se pudo consultar el archivo de entidad: '+humanError(e);document.getElementById('entity-doc-count').textContent='Sin consultar';}}};
 const upload=(old=null)=>openForm({title:old?'Sustituir documento de entidad':'Subir documento de entidad',subtitle:assistArchiveCopy('nativeSubtitle',getLocale()),fields:[
 {name:'nombre',label:'Nombre del documento',required:true},{name:'category',label:'Categoría',type:'select',required:true,options:categoryOptions({profileId,fiscalOnly}).filter(x=>!old||x.value===old.category)},
 ...fiscalMeta.map(([name,label,type])=>({name,label,type:type||'text',...(type==='number'?{step:'0.01'}:{})})),
 {name:'archivo',label:'Archivo',type:'file',required:true,accept:'.pdf,.jpg,.jpeg,.png,.webp'+(releaseReady('assistPrivateArchive20232')?',.csv,.xlsx':'')}],initial:old?{nombre:old.nombre,category:old.category,...old.metadata}:{},onSubmit:async v=>{
 guard();if(!categoryOptions({profileId,fiscalOnly}).some(x=>x.value===v.category)||old&&old.category!==v.category)throw Error('Selecciona una categoría de documento autorizada.');let f=v.archivo;if(!f||!f.size||f.size>10485760)throw new Error(assistArchiveCopy('nativeSubtitle',getLocale()));const ext=f.name.split('.').pop().toLowerCase();if(['csv','xlsx'].includes(ext)){if(!releaseReady('assistPrivateArchive20232'))throw new Error('Formato no admitido.');const check=await inspectMigrationFiles([f],{localReview:true});guard();if(!check.ok||check.rows.some(r=>r.localReview?.status==='unreadable'))throw new Error('Formato no admitido.');f=new File([f],f.name,{type:ext==='csv'?sheetMimes[0]:sheetMimes[1]});}if(!allowedMimes.includes(f.type))throw new Error('Formato no admitido.');
 const metadata=Object.fromEntries(fiscalMeta.filter(([k])=>v[k]!==null&&v[k]!==undefined&&v[k]!=='').map(([k])=>[k,v[k]]));
 const r=await rpc('app_kx_entity_docs_reserve',{p_nombre:v.nombre,p_category:v.category,p_metadata:metadata,p_filename:f.name,p_mime_type:f.type,p_size:f.size,p_replace:old?.id||null});
 guard();await backend.upload(storageBucket,r.storage_path,f,false);guard();await rpc('app_kx_entity_docs_finalize',{p_id:r.id});guard();toast('Documento guardado en el archivo interno');await load();
 }});
 const act=async(d,action)=>{if(!d)return;try{
 guard();
 if(action==='pdf_index'){if(profileId)throw new Error('KX_PDF_SCOPE');await reviewEntityPdf(d,club,load);return;}
 if(action==='pdf_remove'){if(profileId)throw new Error('KX_PDF_SCOPE');removeEntityPdfIndex(d,club,load);return;}
 if(action==='finalize'){await rpc('app_kx_entity_docs_finalize',{p_id:d.id});guard();await load();return;}
 if(action==='abandon'){await rpc('app_kx_entity_docs_state',{p_id:d.id,p_action:'abandon'});guard();await load();return;}
 if(action==='replace'){upload(d);return;}
 if(action==='edit'){openForm({title:'Ficha documental de entidad',fields:[{name:'nombre',label:'Nombre del documento',required:true},...fiscalMeta.map(([name,label,type])=>({name,label,type:type||'text',...(type==='number'?{step:'0.01'}:{})}))],initial:{nombre:d.nombre,...d.metadata},onSubmit:async v=>{const metadata=Object.fromEntries(fiscalMeta.filter(([k])=>v[k]!==null&&v[k]!==undefined&&v[k]!=='').map(([k])=>[k,v[k]]));await rpc('app_kx_entity_docs_update',{p_id:d.id,p_nombre:v.nombre,p_metadata:metadata,p_expected:d.actualizado_en});guard();await load();}});return;}
 if(action==='archive'||action==='restore'){confirmDialog(action==='archive'?'Archivar documento':'Restaurar documento',d.nombre+' · se conserva el historial.',async()=>{await rpc('app_kx_entity_docs_state',{p_id:d.id,p_action:action});guard();await load();},{confirmText:action==='archive'?'Archivar':'Restaurar'});return;}
 if(action==='view'&&sheetMimes.includes(d.mime_type))return;
 const access=await rpc('app_kx_entity_docs_access',{p_id:d.id,p_action:action});guard();
 const blob=await backend.download(storageBucket,access.storage_path,60);guard();if(!allowedMimes.includes(blob.type)||blob.type!==access.mime_type)throw new Error('Formato no admitido.');if(blob.type==='application/pdf'&&new TextDecoder().decode(await blob.slice(0,5).arrayBuffer())!=='%PDF-')throw new Error('Formato no admitido.');guard();
 const href=URL.createObjectURL(blob);
 if(action==='download'){const a=document.createElement('a');a.href=href;a.download=access.filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),3000);}
 else{const modal=openDetail({title:d.nombre,subtitle:'Documento interno',body:blob.type==='application/pdf'?'<div class="row-actions"><a class="btn btn-primary" target="_blank" rel="noopener noreferrer" href="'+esc(href)+'">PDF ↗</a><a class="btn btn-ghost" download="'+esc(access.filename)+'" href="'+esc(href)+'">Descargar</a></div><iframe title="Vista previa del documento PDF" sandbox style="width:100%;height:65vh" src="'+esc(href)+'"></iframe>':'<img alt="Vista previa" style="max-width:100%;max-height:65vh" src="'+esc(href)+'">'});modal.wrap.addEventListener('kx:modal-before-close',()=>URL.revokeObjectURL(href),{once:true});}
 }catch(e){setError(e);}};
 let timer;document.getElementById('entity-doc-query').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(load,250);});document.getElementById('entity-doc-status').addEventListener('change',load);document.getElementById('entity-doc-category').addEventListener('change',load);document.getElementById('entity-doc-new').addEventListener('click',()=>upload());load();
}

// Only a responsible direction member can explicitly reclassify one selected legacy file.
export function migrateLegacyDocument(doc,reload){
 if(!doc||state.session?.rol!=='direccion'||state.session?.support_mode||doc.tipo!=='otro'||doc.estado!=='vigente')return;
 const key=accountContextKey(state.session),club=state.session.club_id;
 const guard=()=>{if(key!==accountContextKey(state.session)||state.session?.rol!=='direccion'||state.session?.support_mode)throw new Error('El espacio activo ha cambiado.');};
 const previousCopy=async status=>{guard();const rows=await backend.globalReadRpc('app_kx_entity_docs_list',{p_club_id:club,p_query:doc.id,p_status:status});guard();if(!Array.isArray(rows))throw Error('No se pudo comprobar el archivo de entidad.');return rows.find(r=>r.club_id===club&&r.metadata?.legacy_document_id===doc.id);};
 openForm({title:'Copiar y clasificar en documentos de entidad',subtitle:'Revisa primero el contenido, no solo el nombre. Si es un documento general del club, elige su categoría. La copia será interna; el original se conserva intacto en el expediente del alumno. Puedes archivarlo por separado tras comprobar la copia.',fields:[{name:'nombre',label:'Nombre del documento',required:true},{name:'category',label:'Categoría de entidad',type:'select',required:true,options},{name:'confirm',label:'He verificado que el archivo corresponde a la entidad y no contiene datos de un alumno innecesarios.',type:'checkbox',value:false}],initial:{nombre:doc.nombre},onSubmit:async v=>{
 if(v.confirm!==true)throw new Error('Debes verificar el documento antes de copiarlo.');
 if(!options.some(x=>x.value===v.category))throw Error('Selecciona la categoría de entidad.');
 guard();
 // Avoid repeated copies after a confirmed or interrupted operation. The server
 // still validates the role, source, category and storage path for every reserve.
 if(await previousCopy('todos'))throw Error('Ya existe una copia de este documento en el archivo de entidad. Consulta todos los estados antes de volver a copiar.');
 if(await previousCopy('pendiente'))throw Error('Hay una copia pendiente de verificar. Abre Mis subidas pendientes en Documentos de entidad para recuperarla.');
 const reserved=await backend.globalWriteRpc('app_kx_entity_docs_reserve_from_member',{p_club_id:club,p_member_document:doc.id,p_nombre:v.nombre,p_category:v.category,p_metadata:{}});
 guard();const blob=await backend.download('member-documents',reserved.source_path,60);guard();if(blob.type!==reserved.source_mime||blob.size!==Number(reserved.source_size))throw new Error('El archivo original no coincide con su ficha.');
 await backend.upload(bucket,reserved.storage_path,blob,false);guard();const final=await backend.globalWriteRpc('app_kx_entity_docs_finalize',{p_club_id:club,p_id:reserved.id});guard();
 if(final?.id!==reserved.id||final.estado!=='vigente')throw Error('No se ha podido confirmar la copia. Revisa las subidas pendientes antes de repetir.');
 const checked=await previousCopy('vigente');
 if(!checked||checked.id!==reserved.id||checked.category!==v.category||checked.estado!=='vigente')throw Error('La copia se ha guardado, pero falta comprobar la clasificación. Revisa Documentos de entidad; no vuelvas a copiarla automáticamente.');
 toast('Copia clasificada y comprobada. El original se conserva.');await reload();
 },submitText:'Copiar y clasificar',closeOnlyOwned:true});
}
