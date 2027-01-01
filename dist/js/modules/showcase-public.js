import {buyerActionCopy} from '../i18n/showcase-buyer-actions-copy.js';
import {publicEntryCopy} from '../i18n/public-entry-r334-copy.js';
import {showcasePublicExtra} from '../i18n/r339-release-copy.js';
import {publicEntryMarkup,bindPublicEntry} from '../ui/public-entry-r334.js';
import { backend } from '../core/backend.js';
import { state } from '../core/state.js';
import {accountContextKey,accountContextChanged,createContextClock} from '../core/account-context.js';
import {createShowcaseDemoPracticeStore,DEMO_PRESETS} from '../core/showcase-demo-practice-20250.js';
import { esc } from '../core/utils.js';
import { getLocale } from '../i18n/index.js';
import { openDetail,discardModalLayer } from '../ui/components.js';
import {bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import { brandHero } from '../ui/brand-hero.js';
import { icon } from '../ui/icons.js';

const PAGE_SIZE=24;
const SAMPLE_SLUGS=new Set(['urban-warriors-guantes-integrales-elite-r19-demo','urban-warriors-casco-integral-pro-r19-demo','urban-performance-whey-recovery-r19-demo']);
const strings={
es:['Explora el equipamiento','de combate','Encuentra productos de clubes y marcas. Explora sin cuenta y accede solo cuando quieras comprar o pedir.','Productos de Showcase','Buscar por producto o marca','Buscar','Todas las categorías','Ver producto','Crear cuenta o iniciar sesión para comprar','Consultar compra','No hay productos para esta búsqueda.','Cargando productos…','No hemos podido cargar el catálogo.','Reintentar','Ver más','Precio orientativo','Catálogo de demostración','Accede con tu cuenta para continuar con este producto. No se realizará ningún pedido automáticamente.'],
ca:['Explora el material','de combat','Troba productes de clubs i marques. Explora sense compte i accedeix només quan vulguis comprar o fer una comanda.','Productes de Showcase','Cerca per producte o marca','Cerca','Totes les categories','Veure producte','Crea un compte o inicia sessió per comprar','Consultar compra','No hi ha productes per a aquesta cerca.','Carregant productes…','No hem pogut carregar el catàleg.','Torna-ho a provar','Veure’n més','Preu orientatiu','Catàleg de demostració','Accedeix al teu compte per continuar amb aquest producte. No es farà cap comanda automàticament.'],
en:['Explore combat','gear','Find products from clubs and brands. Browse without an account, and sign in when you want to order.','Showcase products','Search product or brand','Search','All categories','View product','Sign in or create an account to buy','Check purchase options','No products match this search.','Loading products…','Could not load the catalog.','Try again','See more','Reference price','Demo catalog','Sign in to continue with this product. No order will be placed automatically.']
};
const listCopy=()=>strings[getLocale().split('-')[0]]||strings.en;
const uuid=value=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(String(value||''));
export const safeImage=value=>{try{const u=new URL(String(value||''));return u.protocol==='https:'&&!u.username&&!u.password&&!/\/storage\/v1\/object\/(sign|authenticated)\//i.test(u.pathname)&&!u.searchParams.has('token')?u.href:'';}catch{return '';}};
const currency=value=>/^[A-Z]{3}$/.test(String(value||''))?value:'EUR';
const isInternal=r=>r?.demo===true||SAMPLE_SLUGS.has(r?.slug)||/(?:\[QA(?:\s+TEST)?\]|QA[-_ ]TEST|\bfictici[oa]\b|\bde demostraci[oó]n\b)/i.test([r?.nombre,r?.resumen].join(' '));
const marketMode=value=>['demo','showcase','sale','sale_pending','info'].includes(value)?value:'info';
const marketModeHtml=mode=>`<span class="kx-showcase-mode kx-showcase-mode--${esc(marketMode(mode))}">${esc(buyerActionCopy(marketMode(mode)))}</span>`;
const pendingReason=value=>['salePendingPrice','salePendingStock','salePendingPlan','salePendingPayment'].includes(value)?value:null;
async function browseShowcaseMode(read,args){
  // Only v3 proves the readiness of the card-payment, plan and available-stock gates.
  // Older/missing/error reads remain consultable but never imply readiness for purchase.
  try{const rows=await read('app_kx_public_showcase_browse_v3',args);if(!Array.isArray(rows))throw Error('SHOWCASE_CATALOG_READ_INVALID');return rows;}
  catch{try{const rows=await read('app_kx_public_showcase_browse_v2',args);if(!Array.isArray(rows))throw Error('SHOWCASE_CATALOG_READ_INVALID');return rows.map(r=>r?.commercial_mode==='sale'?{...r,commercial_mode:'sale_pending',commercial_pending_reason:'salePendingPayment'}:r);}catch(error){if(!/PGRST202|42883|could not find the function|does not exist/i.test([error?.code,error?.message].join(' ')))throw error;return read('app_kx_public_showcase_browse_r335',args);}}
}
function selectProduct(r,{demo=false,publicDemoCatalog=false}={}){
  const publicDemo=publicDemoCatalog&&r?.demo===true&&r?.can_continue===false&&!/(?:\[QA(?:\s+TEST)?\]|QA[-_ ]TEST)/i.test([r?.slug,r?.nombre,r?.resumen].join(' '));
  if(!uuid(r?.id)||!String(r?.nombre||'').trim()||(!publicDemo&&!String(r?.resumen||r?.descripcion||'').trim())||String(r?.sujeto_tipo)==='profesional'||['servicios','servicios-profesionales'].includes(r?.categoria_slug)||(!demo&&!publicDemo&&isInternal(r)))return null;
  return {id:r.id,name:r.nombre,summary:r.resumen||'',description:r.descripcion||r.resumen||'',brand:r.marca_nombre||'',category:r.categoria_nombre||'',image:demo&&/^\/assets\/[a-z0-9/_.-]+$/i.test(r.imagen_url||'')?r.imagen_url:safeImage(r.imagen_url),price:r.precio_orientativo!=null&&Number.isFinite(Number(r.precio_orientativo))&&Number(r.precio_orientativo)>=0?Number(r.precio_orientativo):null,currency:currency(r.moneda),commercialMode:publicDemo?'demo':marketMode(r.commercial_mode),commercialPendingReason:pendingReason(r.commercial_pending_reason),demo:publicDemo,canContinue:!publicDemo&&(publicDemoCatalog?r.can_continue===true:r.can_continue!==false)};
}
// A known synthetic prompt can be restored after reload in this authenticated tab.
// Free text remains in the current dialog only. Guest practice remains volatile.
const demoPractice=createShowcaseDemoPracticeStore({readScope:()=>({key:accountContextKey(state.session),persist:Boolean(state.session?.id&&!state.session.support_mode)})});
// A public detail can lead to an authenticated purchase/contact continuation.
// A delayed read or a suspended modal must not cross an actor/identity change.
const publicDetailClock=createContextClock(()=>accountContextKey(state.session));
if(typeof window!=='undefined'){
  for(const event of [accountContextChanged,'kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed'])window.addEventListener(event,()=>{publicDetailClock.invalidate();demoPractice.contextChanged({bootstrap:event===accountContextChanged});});
  for(const event of ['hashchange','popstate'])window.addEventListener(event,()=>publicDetailClock.invalidate());
}
export const showcaseDemoPractices=()=>demoPractice.list();
export const removeShowcaseDemoPractice=id=>demoPractice.remove(id);
export const clearShowcaseDemoPractices=()=>demoPractice.clear();
export const showcaseDemoPresetText=key=>buyerActionCopy(({general:'demoExample',availability:'demoPresetAvailability',sizes:'demoPresetSizes',shipping:'demoPresetShipping'})[key]||'demoExample');
function openShowcaseDemoInquiry(item){
 if(item?.demo!==true||item.canContinue!==false||!uuid(item.id)||state.session?.support_mode)return;
 const ticket=demoPractice.snapshot(),current=()=>demoPractice.current(ticket);
 const modal=openDetail({title:buyerActionCopy('demoTitle'),subtitle:item.name||item.nombre||'Showcase',width:'520px',body:`<section class="kx-showcase-demo-inquiry"><p class="kx-showcase-demo-disclaimer">${esc(buyerActionCopy('demoSafetyShort'))}</p><details class="kx-showcase-demo-safety"><summary>${esc(buyerActionCopy('demoSafetyDetails'))}</summary><p>${esc(buyerActionCopy('demoInboxNotice'))}</p></details><div data-kx-demo-chat role="log" aria-live="polite"></div><label>${esc(buyerActionCopy('demoPresetChoose'))}<select data-kx-demo-preset>${DEMO_PRESETS.map(k=>`<option value="${k}">${esc(showcaseDemoPresetText(k))}</option>`).join('')}<option value="custom">${esc(buyerActionCopy('demoCustom'))}</option></select></label><label for="kx-showcase-demo-message"><span>${esc(buyerActionCopy('demoComposer'))}</span><textarea id="kx-showcase-demo-message" rows="3" maxlength="1000" autocomplete="off" spellcheck="false">${esc(showcaseDemoPresetText('general'))}</textarea></label><p data-kx-demo-inquiry-result role="status" hidden></p></section>`,actions:`<button type="button" class="btn btn-ghost" data-kx-demo-clear>${esc(buyerActionCopy('demoClear'))}</button><button type="button" class="btn btn-showcase" id="kx-showcase-demo-rehearse">${icon('message',{size:16})} ${esc(buyerActionCopy('demoSubmit'))}</button>`});
 bindCommerceViewGuard(current,{wrap:modal.wrap,discard:()=>discardModalLayer(modal.wrap)});
 const input=modal.wrap.querySelector('#kx-showcase-demo-message'),select=modal.wrap.querySelector('[data-kx-demo-preset]'),chat=modal.wrap.querySelector('[data-kx-demo-chat]'),result=modal.wrap.querySelector('[data-kx-demo-inquiry-result]');let touched=false,serial=0;
 const live=()=>current()&&modal.wrap.isConnected&&input?.isConnected;
 const add=(role,message,style)=>{const bubble=document.createElement('article'),label=document.createElement('strong'),body=document.createElement('p');bubble.className='kx-showcase-demo-bubble '+style;label.textContent=role;body.textContent=message;bubble.append(label,body);chat.append(bubble);};
 const draw=(value,status)=>{chat.replaceChildren();add(buyerActionCopy('demoYou'),value,'is-local');add(buyerActionCopy('demoReplyLabel'),buyerActionCopy('demoReply'),'is-example');result.hidden=false;result.textContent=buyerActionCopy(status);};
 const clearText=()=>{if(input)input.value='';if(chat)chat.replaceChildren();};modal.wrap.addEventListener('kx:modal-before-close',clearText,{once:true});
 select?.addEventListener('change',()=>{touched=true;serial++;input.value=DEMO_PRESETS.includes(select.value)?showcaseDemoPresetText(select.value):'';});
 input?.addEventListener('input',()=>{touched=true;serial++;const key=DEMO_PRESETS.find(k=>showcaseDemoPresetText(k)===input.value.trim());select.value=key||'custom';});
 void demoPractice.list().then(rows=>{if(!live()||touched)return;const found=rows.find(i=>i.id===item.id);if(found){select.value=found.preset;input.value=showcaseDemoPresetText(found.preset);draw(input.value,'demoRestored');}});
 modal.wrap.querySelector('[data-kx-demo-clear]')?.addEventListener('click',async()=>{if(!live())return;touched=true;const attempt=++serial;clearText();select.value='general';input.value=showcaseDemoPresetText('general');result.hidden=true;const removed=await demoPractice.remove(item.id);if(!live()||attempt!==serial)return;result.hidden=false;result.textContent=buyerActionCopy(removed?'demoCleared':'demoClearFailed');});
 modal.wrap.querySelector('#kx-showcase-demo-rehearse')?.addEventListener('click',async()=>{if(!live()||!chat||!result)return;touched=true;const attempt=++serial,value=input.value.trim().slice(0,1000);result.hidden=false;if(!value){result.textContent=buyerActionCopy('demoEmpty');return;}const preset=DEMO_PRESETS.find(k=>showcaseDemoPresetText(k)===value);draw(value,preset?'demoDone':'demoTransient');input.value='';select.value='custom';// A free-text exercise stays in this open dialog only. Save only an explicitly chosen exact sample.
 const saved=preset?await demoPractice.save(item.id,preset):false;if(live()&&attempt===serial&&preset&&saved)result.textContent=buyerActionCopy('demoSavedPreset');});
}
function mountPublicShowcase({onPurchase,onAccount,onProfile,read=backend.publicRpc.bind(backend),demo=false,entryProduct=null,exactDetail=false,onSelected=()=>{},onUnavailable=()=>{}}={}){
  const copy=listCopy(),entry=publicEntryCopy(getLocale());
  const extra=showcasePublicExtra(getLocale());
  const host=document.getElementById('main-view');
  if(!host)return;
  host.innerHTML=`<div class="kombax-showcase-page kx-public-showcase kx-public-premium-r337" data-explore-area="showcase"><button type="button" class="btn btn-showcase kx-public-catalog-jump" data-kx-public-catalog-jump>${icon('search',{size:17})} ${esc(copy[4])} ${icon('chevronRight',{size:16})}</button>${brandHero({area:'showcase',headline:copy[0],accent:copy[1],body:entry.showcase})}<section class="kx-public-catalog-panel" aria-labelledby="kx-public-shop-title"><div class="kx-public-catalog-heading"><div><span class="page-kicker">${esc(entry.free)}</span><h2 id="kx-public-shop-title">${esc(copy[3])}</h2></div><button type="button" class="btn btn-ghost" data-shop-clear>${esc(extra.clear)}</button></div>${demo?`<p class="page-kicker">${esc(copy[16])}</p>`:''}<form class="kx-public-shop-search"><label><span>${esc(copy[4])}</span><input id="kx-public-shop-query" type="search" maxlength="100" placeholder="${esc(copy[4])}"></label><label><span>${esc(copy[6])}</span><select id="kx-public-shop-category"><option value="">${esc(copy[6])}</option></select></label><button class="btn btn-showcase" type="submit">${icon('search',{size:16})} ${esc(copy[5])}</button></form><p data-shop-status role="status"></p><div class="showcase-grid" data-shop-results></div><div class="kx-public-shop-more"></div></section>${publicEntryMarkup({area:'showcase',signedIn:Boolean(state.session?.id)})}</div>`;
  bindPublicEntry(host,{onAccount,onProfile});
  const field=host.querySelector('#kx-public-shop-query'), category=host.querySelector('#kx-public-shop-category'), form=host.querySelector('.kx-public-shop-search'), status=host.querySelector('[data-shop-status]'), grid=host.querySelector('[data-shop-results]'), more=host.querySelector('.kx-public-shop-more');
  host.querySelector('[data-kx-public-catalog-jump]')?.addEventListener('click',()=>{if(!field?.isConnected)return;field.scrollIntoView({block:'center',behavior:'auto'});field.focus({preventScroll:true});});
  host.querySelector('[data-shop-clear]').addEventListener('click',()=>{field.value='';category.value='';filters={p_query:'',p_categoria:null};void load();});
  let serial=0,detailSerial=0,cursor=null,filters={p_query:'',p_categoria:null},rows=[];
  // Production browse returns explicitly marked, non-actionable demos. Legacy/local
  // fallback keeps the previous strict exclusion; no client override of a server denial.
  const browse=async(args,detail=false)=>{
    if(!demo){
      try{return {data:await browseShowcaseMode(read,{p_id:args.p_id||null,p_query:detail&&args.p_id?'':args.p_query||'',p_categoria:args.p_categoria||null,p_cursor:args.p_cursor||null,p_cursor_id:args.p_cursor_id||null,p_limit:args.p_limit||PAGE_SIZE}),publicDemoCatalog:true};}
      catch(error){if(!/PGRST202|42883|could not find the function|does not exist/i.test([error?.code,error?.message].join(' ')))throw error;}
    }
    const {p_id,...legacyArgs}=args;
    return {data:detail&&exactDetail?await read('app_kx_public_showcase_detail_r330',{p_id}):await read('app_kombax_showcase_list_v054',legacyArgs),publicDemoCatalog:false};
  };
  const displayPrice=(item)=>new Intl.NumberFormat(getLocale(),{style:'currency',currency:item.currency}).format(item.price);
  const image=(item)=>item.image?`<img src="${esc(item.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:`<div>${icon('shoppingBag',{size:32})}<span>${esc(item.category||'Showcase')}</span></div>`;
  const detailContext=()=>{const generation=++detailSerial,session=state.session,ticket=publicDetailClock.snapshot();return ()=>generation===detailSerial&&host.isConnected&&grid.isConnected&&state.session===session&&publicDetailClock.current(ticket);};
  async function cardInquiry(item,purchaseIntent=null){
    const current=detailContext();let fresh;
    try{const {data,publicDemoCatalog}=await browse({p_id:item.id,p_query:'',p_categoria:null,p_cursor:null,p_cursor_id:null,p_limit:PAGE_SIZE},true);fresh=(Array.isArray(data)?data:[]).map(r=>selectProduct(r,{demo,publicDemoCatalog})).find(r=>r?.id===item.id);}catch{if(current())status.textContent=copy[12];return;}
    if(!current())return;
    if(!fresh){status.textContent=copy[10];onUnavailable(item.id);return;}
    if(fresh.demo!==item.demo){status.textContent=buyerActionCopy('demoChanged');return;}
    if(fresh.demo){if(!purchaseIntent)openShowcaseDemoInquiry(fresh);return;}
    if(!fresh.canContinue||(purchaseIntent&&fresh.commercialMode!=='sale')){status.textContent=purchaseIntent?buyerActionCopy('salePendingNote'):extra.info;return;}
    if(onSelected(fresh.id,{restored:false})===false||!current())return;
    onPurchase?.({id:fresh.id,name:fresh.name,inquiry:!purchaseIntent,purchaseIntent:purchaseIntent||null});
  }
  async function productDetail(item,{restored=false}={}){
    const current=detailContext();let fresh,failed=false;
    try{const {data,publicDemoCatalog}=await browse({p_id:item.id,p_query:item.name||'',p_categoria:null,p_cursor:null,p_cursor_id:null,p_limit:PAGE_SIZE},true);fresh=(Array.isArray(data)?data:[]).map(r=>selectProduct(r,{demo,publicDemoCatalog})).find(r=>r?.id===item.id);}catch{failed=true}
    if(!current())return;
    if(!fresh){status.textContent=failed?copy[12]:copy[10];if(!failed)onUnavailable(item.id);return;}item=fresh;if((item.canContinue&&onSelected(item.id,{restored})===false)||!current())return;
    const detail=openDetail({title:item.name,subtitle:item.brand||'Showcase',width:'820px',className:'showcase-detail',body:`<div class="showcase-detail-grid"><div class="showcase-detail-media">${image(item)}</div><div><span class="page-kicker">${esc(item.category||'Showcase')}</span>${marketModeHtml(item.commercialMode)}<p>${esc(item.description)}</p>${item.price===null?'':`<div class="showcase-reference-price"><span>${esc(copy[15])}</span><strong>${esc(displayPrice(item))}</strong></div>`}<p>${esc(item.canContinue?copy[17]:item.demo?extra.demo:extra.info)}</p></div></div>`,actions:item.demo?`<button type="button" class="btn btn-showcase kx-showcase-card-inquiry" id="kx-public-shop-demo-inquiry">${icon('message',{size:16})} ${esc(buyerActionCopy('demoAsk'))}</button>`:item.canContinue?`${item.commercialMode==='sale'?`<button type="button" class="btn btn-showcase" id="kx-public-shop-buy">${esc(state.session?.id?entry.purchase:entry.purchaseGate)}</button>`:''}<button type="button" class="btn btn-ghost" id="kx-public-shop-contact">${esc(state.session?.id?entry.contact:entry.contactGate)}</button>`:''});
    bindCommerceViewGuard(current,{wrap:detail.wrap,discard:()=>discardModalLayer(detail.wrap)});
    const act=(purchaseIntent=null)=>{if(!current())return;detail.close();if(current())void cardInquiry(item,purchaseIntent);};
    if(item.demo){detail.wrap.querySelector('#kx-public-shop-demo-inquiry')?.addEventListener('click',()=>act());return;}
    if(!item.canContinue)return;
    for(const action of ['buy','contact'])detail.wrap.querySelector('#kx-public-shop-'+action)?.addEventListener('click',()=>act(action==='buy'?'buy':null));
  }
  function draw(){
    grid.innerHTML=rows.map(item=>`<article class="showcase-item"><div class="showcase-item-visual">${image(item)}</div><div class="showcase-item-body"><span class="page-kicker">${esc(item.brand)}${item.demo?` · ${esc(copy[16])}`:''}</span>${marketModeHtml(item.commercialMode)}<h3>${esc(item.name)}</h3><p>${esc(item.summary)}</p>${item.price===null?'':`<p><strong>${esc(displayPrice(item))}</strong> <small>${esc(copy[15])}</small></p>`}${item.canContinue?'':`<small class="kx-public-item-state">${esc(item.demo?extra.demo:extra.info)}</small>`}<button type="button" class="btn ${item.canContinue?'btn-showcase':'btn-ghost'}" data-public-product="${esc(item.id)}" aria-label="${esc(copy[7]+': '+item.name)}">${esc(copy[7])} ${icon('arrowUpRight',{size:14})}</button>${item.canContinue&&item.commercialMode==='sale'?`<button type="button" class="btn btn-showcase" data-public-purchase="cart" data-product-id="${esc(item.id)}">${esc(buyerActionCopy(state.session?.id?'chooseForCart':'signInCart'))}</button><button type="button" class="btn btn-primary" data-public-purchase="buy" data-product-id="${esc(item.id)}">${esc(buyerActionCopy(state.session?.id?'chooseForPurchase':'signInBuy'))}</button>`:''}${item.commercialMode==='sale_pending'?`<p class="kx-showcase-card-pending">${esc(buyerActionCopy(item.commercialPendingReason||'salePendingNote'))}</p>`:''}${item.demo||item.canContinue?`<button type="button" class="btn btn-showcase kx-showcase-card-inquiry" data-public-inquiry="${esc(item.id)}">${icon('message',{size:16})} ${esc(buyerActionCopy(item.demo?'demoAsk':state.session?.id?'askInfo':'signInAsk'))}</button>`:''}</div></article>`).join('');
    grid.querySelectorAll('[data-public-product]').forEach(button=>button.addEventListener('click',()=>{const item=rows.find(x=>x.id===button.dataset.publicProduct);if(item)productDetail(item);}));
    grid.querySelectorAll('[data-public-inquiry]').forEach(button=>button.addEventListener('click',()=>{const item=rows.find(x=>x.id===button.dataset.publicInquiry);if(item)void cardInquiry(item);}));
    grid.querySelectorAll('[data-public-purchase]').forEach(button=>button.addEventListener('click',()=>{const item=rows.find(x=>x.id===button.dataset.productId);if(item)void cardInquiry(item,button.dataset.publicPurchase);}));
  }
  function action(label,fn){more.innerHTML='';const button=document.createElement('button');button.type='button';button.className='btn btn-ghost';button.textContent=label;button.addEventListener('click',fn);more.append(button);}
  async function load(append=false){
    const request=++serial;detailSerial++;
    const previous=append?cursor:null;
    more.innerHTML='';
    if(!append){rows=[];cursor=null;grid.innerHTML='';}
    status.textContent=copy[11];
    try{
      const {data,publicDemoCatalog}=await browse({...filters,p_cursor:previous?.date||null,p_cursor_id:previous?.id||null,p_limit:PAGE_SIZE});
      if(request!==serial||!host.isConnected)return;
      if(!Array.isArray(data))throw new Error('Invalid public catalog');
      const last=data.at(-1);
      cursor=data.length===PAGE_SIZE&&uuid(last?.id)&&last.publicado_en?{id:last.id,date:last.publicado_en}:null;
      const seen=new Set(rows.map(item=>item.id));
      for(const row of data){const item=selectProduct(row,{demo,publicDemoCatalog});if(item&&!seen.has(item.id)){seen.add(item.id);rows.push(item);}}
      status.textContent=rows.length?`${rows.length} ${extra.found}`:filters.p_query?extra.none(filters.p_query):copy[10];
      draw();if(cursor&&(cursor.id!==previous?.id||cursor.date!==previous?.date))action(copy[14],()=>void load(true));
    }catch{if(request!==serial||!host.isConnected)return;status.textContent=copy[12];action(copy[13],()=>void load(append));}
  }
  read('app_kombax_showcase_categorias_v042',{}).then(list=>{
    if(!category.isConnected||!Array.isArray(list))return;
    for(const entry of list){
      if(!/^[a-z0-9-]{1,70}$/.test(entry?.slug||'')||!entry.nombre||['servicios','servicios-profesionales'].includes(entry.slug))continue;
      category.add(new Option(entry.nombre,entry.slug));
    }
  }).catch(()=>{});
  form.addEventListener('submit',e=>{e.preventDefault();filters={p_query:field.value.trim(),p_categoria:category.value||null};void load();});
  category.addEventListener('change',()=>form.requestSubmit());
  if(exactDetail&&uuid(entryProduct?.id)){void load().then(()=>{if(grid.isConnected)void productDetail({id:entryProduct.id},{restored:true});});}
  else if(entryProduct?.id&&entryProduct?.name){field.value=String(entryProduct.name);filters={p_query:field.value,p_categoria:null};void load().then(()=>{const item=rows.find(x=>x.id===entryProduct.id);if(item)void productDetail(item);});}else void load();
}

export { mountPublicShowcase, selectProduct };


export {browseShowcaseMode,marketModeHtml,openShowcaseDemoInquiry};
