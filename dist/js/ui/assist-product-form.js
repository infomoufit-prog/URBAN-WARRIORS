import {accountContextKey} from '../core/account-context.js';
import {assistProductCopy} from '../i18n/assist-product-form-copy.js';
const ID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const isId=x=>typeof x==='string'&&ID.test(x);
const imageTypes=['image/jpeg','image/png','image/webp','image/heic','image/heif','image/avif'];
const extTypes=/\.(jpe?g|png|webp|heic|heif|avif)$/i;
const invalid=()=>{throw Error('KX_ASSIST_PRODUCT_INVALID');};
const deny=()=>{throw Error('KX_ASSIST_PRODUCT_SCOPE');};
const safeText=(v,limit,required=false)=>{if(typeof v!=='string'||v.trim().length>limit||(required&&!v.trim()))invalid();return v.trim();};
const demoPattern=/(?:\bDEMO\b|\[QA(?:\s+TEST)?\]|QA[-_ ]TEST|\bfictici[oa]\b|de demostraci[oó]n)/i;
const scope=(session,workspace,tenantRef)=>{
 if(!isId(session?.id)||session.support_mode||session.platform_legal_required||session.birth_date_required||['platform-admin','owner-support'].includes(session.scope))return null;
 if(session.club_id){if(!isId(session.club_id)||tenantRef!==`club:${session.club_id}`||session.scope==='kombax'||(session.active_club_role&&session.active_club_role!==session.rol)||!['direccion','coordinacion','secretaria','comunicacion'].includes(session.rol))return null;return {id:session.club_id,actor:session.id,account:accountContextKey(session),kind:'club',role:session.rol,tenantRef};}
 if(!isId(workspace?.profileId)||workspace.type!=='marca'||tenantRef!==`profile:${workspace.profileId}`)return null;
 return {id:workspace.profileId,actor:session.id,account:accountContextKey(session),kind:'marca',role:'managed',tenantRef};
};
const same=(a,b)=>a&&b&&a.id===b.id&&a.actor===b.actor&&a.account===b.account&&a.kind===b.kind&&a.role===b.role&&a.tenantRef===b.tenantRef;
const photoOkay=f=>typeof File!=='undefined'&&f instanceof File&&f.size>0&&f.size<=35*1024*1024&&(imageTypes.includes(String(f.type).toLowerCase())||(!f.type||f.type==='application/octet-stream')&&extTypes.test(f.name));
const slugify=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,55)||'item';
const safePublicUrl=(url,path)=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname.endsWith('/storage/v1/object/public/kombax-public-media/'+path);}catch{return false;}};
const localDrafts=new WeakMap();
function valueList(v){if(!Array.isArray(v))deny();return v;}
// The actor and tenant are read from real current UI sources, not chat/model text.
export async function createAssistProductController({sessionSource,workspaceSource=()=>null,tenantRef,repos,backend,assertCurrent}){
 const initial=scope(sessionSource(),workspaceSource(),tenantRef);
 const live=()=>typeof assertCurrent==='function'&&assertCurrent()===true&&same(initial,scope(sessionSource(),workspaceSource(),tenantRef));
 const check=()=>{if(!live())deny();};
 check();
 async function provider(){
  check();
  const p=await backend.globalReadRpc(initial.kind==='club'?'app_kx_assist_club_showcase_provider_v1':'app_kx_brand_showcase_provider_v1',initial.kind==='club'?{p_club_id:initial.id}:{p_profile_id:initial.id});check();
  if(!isId(p?.id)||p.sujeto_tipo!==initial.kind||(initial.kind==='club'?p.club_id!==initial.id:p.perfil_directo_id!==initial.id)||p.estado!=='publicada'||p.verificada!==true)deny();
  return p;
 }
 const [p,categories]=await Promise.all([provider(),repos.kombaxShowcase.categories()]);check();
 const cats=valueList(categories).filter(c=>isId(c?.id)&&typeof c.nombre==='string'&&!['servicios','servicios-profesionales'].includes(c.slug)).map(c=>Object.freeze({id:c.id,name:c.nombre.slice(0,120)}));
 if(!cats.length)deny();
 const isDemo=demoPattern.test(p.nombre||'');
 let used=false,editing=false;
 const prep=fields=>{
  check();if(used||editing)invalid();
  if(!fields||typeof fields!=='object'||Array.isArray(fields)||Object.keys(fields).some(k=>!['name','summary','description','category','type','price','mode','photos'].includes(k)))invalid();
  let nombre=safeText(fields.name,140,true),resumen=safeText(fields.summary,320,true),descripcion=safeText(fields.description,3000,true),tipo=safeText(fields.type||'',80);
  if(!isDemo&&demoPattern.test([nombre,resumen,descripcion].join(' ')))invalid();
  if(isDemo&&!demoPattern.test(nombre))nombre='DEMO · '+nombre.slice(0,132);
  if(!cats.some(c=>c.id===fields.category)||!['showcase','sale'].includes(fields.mode))invalid();
  const price=fields.price===''||fields.price==null?null:typeof fields.price==='string'&&/^\d{1,7}(?:[.,]\d{1,2})?$/.test(fields.price)?Number(fields.price.replace(',','.')):fields.price;
  if(price!==null&&(typeof price!=='number'||!Number.isFinite(price)||price<0||price>9999999||Math.round(price*100)!==Math.round(price*1000000)/10000))invalid();
  if(fields.mode==='sale'&&(!price||price<=0))invalid();
  const photos=Array.from(fields.photos||[]);if(photos.length>4||photos.some(f=>!photoOkay(f)))invalid();
  const slug=slugify(nombre)+'-'+crypto.randomUUID().slice(0,8);
  const payload={id:null,marca_id:p.id,categoria_id:fields.category,slug,nombre,resumen,descripcion,imagen_url:'',galeria:[],precio_orientativo:price,moneda:'EUR',cta_tipo:'info',estado:'borrador',commerce_enabled:false};
  const preview=Object.freeze({provider:p.nombre||'',demo:isDemo,name:nombre,summary:resumen,description:descripcion,category:cats.find(c=>c.id===fields.category).name,type:tipo,price,mode:fields.mode,photos:Object.freeze(photos.map(f=>Object.freeze({name:f.name,size:f.size})))});
  const ticket=Object.freeze({preview});localDrafts.set(ticket,{payload,photos,mode:fields.mode,tipo,expires:Date.now()+5*60*1000,controller:controllerToken});return ticket;
 };
 const controllerToken={};
 async function listExact(id,payload,checkMedia=false){
  check();const rows=valueList(await repos.kombaxShowcase.myItems(p.id,60));check();
  if(rows.some(r=>r.marca_id!==p.id))deny();
  const row=rows.find(r=>r.id===id);
  if(!row||row.estado!=='borrador'||row.nombre!==payload.nombre||row.slug!==payload.slug||row.categoria_id!==payload.categoria_id||row.resumen!==payload.resumen||row.descripcion!==payload.descripcion||(row.precio_orientativo==null?null:Number(row.precio_orientativo))!==payload.precio_orientativo||row.commerce_enabled===true||row.listing_kind&&row.listing_kind!=='product'||(checkMedia&&(row.imagen_url!==payload.imagen_url||JSON.stringify(row.galeria||[])!==JSON.stringify(payload.galeria))))throw Error('KX_ASSIST_PRODUCT_UNCONFIRMED');
  return row;
 }
 const committed=async(ticket,confirmed=false)=>{
  check();const draft=localDrafts.get(ticket);
  if(!confirmed||used||editing||!draft||draft.controller!==controllerToken||Date.now()>draft.expires)deny();
  localDrafts.delete(ticket);used=true;editing=true;
  const outcome={status:'unconfirmed',id:null,images:0,saleIntent:draft.mode==='sale',metadata:false};
  const uploaded=[];let imageWriteStarted=false;
  try{
   const fresh=await provider();check();if(fresh.id!==p.id||fresh.nombre!==p.nombre)deny();
   // Creation is always a draft; no checkout, stock, price activation, publication, communication.
   const saved=await repos.kombaxShowcase.saveItem(draft.payload,live);check();
   if(!isId(saved?.id)||saved.marca_id!==p.id||saved.estado!=='borrador'||saved.commerce_enabled!==false)throw Error('KX_ASSIST_PRODUCT_UNCONFIRMED');
   outcome.id=saved.id;
   const payload={...draft.payload,id:saved.id};await listExact(saved.id,payload);outcome.status='draft';
   // Product type is the supported internal classification (no arbitrary feature tags).
   if(draft.tipo){const result=await repos.kombaxShowcase.saveListingMeta(saved.id,{listing_kind:'product',product_type:draft.tipo,sku:null,stock_alert_threshold:3},live);check();if(result?.ok!==true||result.data?.id!==saved.id||result.data.product_type!==draft.tipo)throw Error('KX_ASSIST_PRODUCT_UNCONFIRMED');outcome.metadata=true;}
   for(const file of draft.photos){const still=await provider();check();if(still.id!==p.id)deny();const out=await repos.kombaxShowcase.uploadImage(p.id,file,live);
    if(!out?.path||!out.path.startsWith(`${initial.actor}/showcase/${p.id}/`)||!safePublicUrl(out.url,out.path))throw Error('KX_ASSIST_PRODUCT_UNCONFIRMED');
    uploaded.push(out);check();
   }
   if(uploaded.length){
    const row=await listExact(saved.id,payload);check();
    // Never overwrite another editor's photo added since draft creation.
    if(row.imagen_url||row.galeria?.length)throw Error('KX_ASSIST_PRODUCT_CHANGED');
    const freshProvider=await provider();check();if(freshProvider.id!==p.id)deny();
    payload.imagen_url=uploaded[0].url;payload.galeria=uploaded.slice(1).map(x=>x.url);
    imageWriteStarted=true;
    const updated=await repos.kombaxShowcase.saveItem(payload,live);check();
    if(updated?.id!==saved.id||updated.marca_id!==p.id||updated.estado!=='borrador'||updated.commerce_enabled!==false)throw Error('KX_ASSIST_PRODUCT_UNCONFIRMED');
    await listExact(saved.id,payload,true);outcome.images=uploaded.length;
   }
   outcome.status='complete';
   return Object.freeze(outcome);
  }catch(error){
   // No deleting a potentially referenced photo after an uncertain item update.
   // Only own confirmed uploads not yet passed to the save RPC; no cleanup under changed identity.
   if(!imageWriteStarted&&live()){let allClean=true;for(const out of uploaded){if(!live()){allClean=false;break;}try{if(await repos.kombaxShowcase.removeUploadedImage(out.path,live)===false)allClean=false;}catch{allClean=false;}}if(!allClean)outcome.cleanupUncertain=true;}
   if(imageWriteStarted||uploaded.length&&!live())outcome.cleanupUncertain=true;
   outcome.error=error?.message==='KX_ASSIST_PRODUCT_CHANGED'?'changed':!live()?'scope':'unconfirmed';
   return Object.freeze(outcome);
  }finally{editing=false;}
 };
 return Object.freeze({live,providerName:p.nombre||'',demo:isDemo,categories:Object.freeze(cats),prepare:prep,confirm:committed,cancel:ticket=>localDrafts.delete(ticket)});
}
const el=(tag,copy,cls)=>{const x=document.createElement(tag);if(copy!=null)x.textContent=copy;if(cls)x.className=cls;return x;};
export async function mountAssistProductForm(target,{sessionSource,workspaceSource,tenantRef,repos,backend,assertCurrent,locale='es',onSaved=()=>{},initialFields={},initialFiles=[],reviewOnMount=false}){
 const L=k=>assistProductCopy(k,typeof locale==='function'?locale():locale);
 const wrap=el('section',null,'kx-assist-product-form'),status=el('p',L('loading'),'kx-assist-product-status');status.setAttribute('role','status');wrap.append(status);target.append(wrap);
 let disposed=false,ticket=null,controller=null,previewUrls=[];
 const releasePreview=()=>{previewUrls.forEach(v=>URL.revokeObjectURL(v));previewUrls=[];};
 const live=()=>!disposed&&wrap.isConnected&&assertCurrent()===true;
 const destroy=()=>{releasePreview();disposed=true;if(ticket)controller?.cancel(ticket);wrap.remove();};
 try{controller=await createAssistProductController({sessionSource,workspaceSource,tenantRef,repos,backend,assertCurrent:live});if(!live())return {dispose:destroy};}catch{if(live())status.textContent=L('blocked');return {dispose:destroy};}
 wrap.prepend(el('h3',L('title')),el('p',controller.providerName),el('p',L('intro'),'kx-assist-product-notice'));
 if(controller.demo)wrap.append(el('p',L('demo'),'kx-assist-product-notice'));
 status.textContent='';
 const form=el('form'),fields={};
 const field=(key,tag='input',type='text',required=false,max=null)=>{const label=el('label',L(key)),input=el(tag);if(tag==='input')input.type=type;if(required)input.required=true;if(max)input.maxLength=max;label.append(input);form.append(label);fields[key]=input;return input;};
 field('name','input','text',true,140);field('summary','textarea','text',true,320);field('description','textarea','text',true,3000);field('type','input','text',false,80);
 const category=field('category','select','text',true);for(const c of controller.categories){const o=el('option',c.name);o.value=c.id;category.append(o);}
 const mode=field('mode','select','text',true);for(const k of ['showcase','sale']){const o=el('option',L(k));o.value=k;mode.append(o);}
 const price=field('price','input','number');price.min='0';price.step='0.01';price.max='9999999';
 const files=field('photos','input','file');files.multiple=true;files.accept=imageTypes.join(',');form.append(el('p',L('mediaNotice'),'kx-assist-product-notice'));
 // Prefill only the existing form, never the controller or write RPC.
 // Any imported/model text is untrusted; fields are still validated on review.
 const allowedInitial={name:140,summary:320,description:3000,type:80};
 for(const [k,max] of Object.entries(allowedInitial)){if(typeof initialFields?.[k]==='string'&&initialFields[k].length<=max)fields[k].value=initialFields[k];}
 const selectedCategory=controller.categories.find(c=>c.id===initialFields?.category||c.name.toLowerCase()===String(initialFields?.category||'').trim().toLowerCase());if(selectedCategory)category.value=selectedCategory.id;else if(reviewOnMount)category.selectedIndex=-1;
 if(['showcase','sale'].includes(initialFields?.mode))mode.value=initialFields.mode;else if(reviewOnMount)mode.selectedIndex=-1;
 if(/^\d{1,7}(?:[.,]\d{1,2})?$/.test(String(initialFields?.price??'')))price.value=String(initialFields.price).replace(',','.');
 let prefilledFiles=Array.isArray(initialFiles)&&initialFiles.length<=4&&initialFiles.every(photoOkay)?[...initialFiles]:[];
 const fileNames=el('p',prefilledFiles.map(f=>f.name).join(' · '),'kx-assist-product-notice');fileNames.hidden=prefilledFiles.length===0;form.append(fileNames);
 const currentFiles=()=>prefilledFiles.length?prefilledFiles:[...files.files];
 files.addEventListener('change',()=>{prefilledFiles=[];fileNames.hidden=true;fileNames.textContent='';});
 if(prefilledFiles.length&&typeof DataTransfer==='function'){try{const transfer=new DataTransfer();for(const f of prefilledFiles)transfer.items.add(f);files.files=transfer.files;}catch{}}

 const preview=el('div',null,'kx-assist-product-preview');preview.hidden=true;
 const prep=el('button',L('preview'),'btn btn-ghost');prep.type='submit';form.append(prep);let editContainer=null;if(reviewOnMount){editContainer=el('details');editContainer.open=false;editContainer.append(el('summary',L('edit')),form);wrap.append(editContainer,preview);}else wrap.append(form,preview);
 form.addEventListener('input',()=>{if(ticket){controller.cancel(ticket);ticket=null;releasePreview();preview.hidden=true;preview.replaceChildren();}});
 form.addEventListener('submit',e=>{e.preventDefault();if(!live()||!controller.live())return;if(ticket)controller.cancel(ticket);try{
  ticket=controller.prepare({...Object.fromEntries(Object.entries(fields).filter(([k])=>k!=='photos').map(([k,v])=>[k,v.value])),photos:currentFiles()});
  const current=ticket,p=ticket.preview;preview.replaceChildren(el('h4',L('review')),el('strong',p.name),el('p',p.summary),el('p',p.description),el('p',p.category+' · '+L(p.mode)),el('p',p.price===null?'—':new Intl.NumberFormat(typeof locale==='function'?locale():locale,{style:'currency',currency:'EUR'}).format(p.price)),el('p',L('photos')+': '+p.photos.length));releasePreview();const gallery=el('div',null,'kx-assist-product-previews');for(const f of currentFiles()){const fig=el('figure');if(['image/jpeg','image/png','image/webp','image/avif'].includes(f.type)){const img=el('img');img.alt=f.name;const url=URL.createObjectURL(f);previewUrls.push(url);img.src=url;fig.append(img);}fig.append(el('small',f.name));gallery.append(fig);}preview.append(gallery);
  if(p.mode==='sale')preview.append(el('p',L('salePending'),'kx-assist-product-notice'));
  const confirm=el('button',L('confirm'),'btn btn-primary');confirm.type='button';preview.append(confirm);preview.hidden=false;status.textContent='';
  confirm.addEventListener('click',async()=>{if(!live()||ticket!==current||confirm.disabled)return;confirm.disabled=true;ticket=null;form.querySelectorAll('input,textarea,select,button').forEach(x=>x.disabled=true);status.textContent=L('saving');
   try{const result=await controller.confirm(current,true);if(!live()){releasePreview();return;}status.textContent=result.status==='complete'?L('saved')+' '+L('photos')+': '+result.images:result.status==='draft'?L('partial'):L('uncertain');if(result.cleanupUncertain)status.textContent+=' '+L('cleanup');if(result.saleIntent)status.textContent+=' '+L('salePending');releasePreview();preview.hidden=true;if(result.status==='complete'||result.status==='draft')onSaved(result);}catch{if(live())status.textContent=L('uncertain');}
  });
 }catch{status.textContent=L('invalid');if(editContainer)editContainer.open=true;}});
 if(reviewOnMount)queueMicrotask(()=>{if(!live())return;if(form.checkValidity())form.requestSubmit();else if(editContainer)editContainer.open=true;});
 return {dispose:destroy};
}
