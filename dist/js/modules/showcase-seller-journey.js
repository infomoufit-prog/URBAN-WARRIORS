import { esc } from '../core/utils.js';
import { icon } from '../ui/icons.js';
import { sellerCopy as c } from '../i18n/showcase-seller-copy.js';

const applicationState=Object.freeze({
 draft:'draft',submitted:'review',under_review:'review',needs_information:'info',
 limited:'limited',suspended:'suspended',rejected:'rejected',verified:'ready'
});
export function sellerVerificationSteps(data){
 const checks=data?.checks??{},state=data?.application?.status;
 return [
  ['identity',checks.identity_verified===true,'pending'],
  ['application',checks.seller_verified===true,Object.hasOwn(applicationState,state)?applicationState[state]:'pending'],
  ['policies',checks.policies_accepted===true,'pending'],
  ['stripe',checks.stripe_ready===true,'pending']
 ].map(([id,done,status])=>({id,done,status:done?'ready':status==='ready'?'pending':status}));
}
export const sellerStepLabel=(status)=>c(Object.hasOwn(applicationState,status)?applicationState[status]:'pending');
export function sellerJourneyHtml(data,{compact=false,allowCompactAction=false}={}){
 const steps=sellerVerificationSteps(data),next=steps.find(s=>!s.done),done=steps.filter(s=>s.done).length;
 if(!data)return '<p class="kx-seller-journey-note">'+esc(c('unavailable'))+'</p>';
 const progress='<span class="kx-seller-journey-count" data-verification-count>'+done+'/'+steps.length+'</span>';
 return '<section class="kx-seller-journey" data-kx-seller-journey aria-label="'+esc(c('verify'))+'"><header><div><strong>'+esc(c('verify'))+'</strong><p>'+esc(c('plan'))+'</p></div>'+progress+'</header>'+
 '<ol>'+steps.map((s,i)=>'<li class="'+(s.done?'is-done':'is-pending')+'" data-verification-step="'+s.id+'"><span class="kx-seller-step-number" aria-hidden="true">'+(s.done?icon('check',{size:16}):String(i+1))+'</span><span><b>'+esc(c(s.id))+'</b><small>'+esc(c(s.status))+'</small></span></li>').join('')+'</ol>'+
 ((!compact||allowCompactAction)&&next?'<button type="button" class="btn btn-ghost" '+(compact?'data-kx-seller-open-center':'data-kx-seller-jump')+'="'+next.id+'">'+esc(c('step')+': '+c(next.id))+'</button>':'')+'</section>';
}
export function focusSellerJourneyStep(root,id){
 if(!['identity','application','policies','stripe'].includes(id))return;
 const section=root?.querySelector('#showcase-seller-step-'+id);if(!section)return;
 section.scrollIntoView({block:'start',behavior:'instant'});
 // Focus the existing action without executing it; pending checks stay pending.
 (section.querySelector('button:not([disabled])')||section).focus({preventScroll:true});
}
export function bindSellerJourney(root){
 root?.querySelector('[data-kx-seller-jump]')?.addEventListener('click',e=>focusSellerJourneyStep(root,e.currentTarget.dataset.kxSellerJump));
}
const BASIC=new Set(['nombre','listing_kind','categoria_id','resumen','descripcion','imagen_archivo','precio_orientativo']);
export function groupSellerEditorFields(form,{professional=false}={}){
 const baseline=form?.querySelector('.form-grid');
 if(!baseline)return;
 const advanced=[...baseline.children].filter(row=>{const el=row.querySelector('input,select,textarea');return el&&!BASIC.has(el.name);});
 if(!advanced.length)return;
 const heading=document.createElement('h3');
 heading.textContent=c('basics');heading.className='kx-seller-basics-title';
 baseline.before(heading);
 const panel=document.createElement('details');
 panel.className='kx-seller-editor-advanced';panel.dataset.sellerAdvanced='true';
 const summary=document.createElement('summary'), label=document.createElement('b'), hint=document.createElement('small');
 label.textContent=c('advanced');hint.textContent=c(professional?'services':'advancedHint');
 summary.append(label,hint);
 const grid=document.createElement('div');grid.className='form-grid';
 for(const row of advanced)grid.append(row);
 panel.append(summary,grid);
 baseline.after(panel);
 // Keep every original input and backend default. If a browser rejects an
 // optional field already filled in, open its section for native validation.
 panel.addEventListener('invalid',()=>{panel.open=true;},true);
}
export function sellerCatalogControlsHtml(){
 const values=[['all','all'],['borrador','draft'],['publicado','published'],['archive','archived'],['fuera_capacidad','blocked']];
 return '<div class="kx-seller-catalog-filters"><label for="kx-seller-query">'+esc(c('search'))+'<input id="kx-seller-query" type="search" maxlength="160" autocomplete="off"></label><label for="kx-seller-state">'+esc(c('filter'))+'<select id="kx-seller-state">'+values.map(([id,key])=>'<option value="'+id+'">'+esc(c(key))+'</option>').join('')+'</select></label><span class="muted kx-seller-results" aria-live="polite"></span></div><p class="muted kx-seller-no-results" hidden>'+esc(c('none'))+'</p>';
}
const fold=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export function bindSellerCatalogControls(root){
 const query=root.querySelector('#kx-seller-query'),filter=root.querySelector('#kx-seller-state'),count=root.querySelector('.kx-seller-results'),none=root.querySelector('.kx-seller-no-results');
 if(!query||!filter||!count||!none)return;
 const rows=[...root.querySelectorAll('[data-kx-catalog-state]')];
 const update=()=>{
  const text=fold(query.value),selected=filter.value;let visible=0;
  for(const row of rows){
   const state=row.dataset.kxCatalogState;
   const show=(selected==='all'||(selected==='archive'?['archivado','retirado'].includes(state):state===selected))&&fold(row.dataset.kxCatalogSearch).includes(text);
   row.hidden=!show; if(show)visible++;
  }
  count.textContent=visible+'/'+rows.length;
  none.hidden=visible!==0;
 };
 query.addEventListener('input',update);filter.addEventListener('change',update);update();
}
