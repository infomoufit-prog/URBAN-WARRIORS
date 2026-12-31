import {mountFederationPortrait, appendFederationPortraitWithdrawals} from './federation-sport-portrait-20250.js';
import {sportPublicationStepsCopy as P} from '../i18n/sport-publication-steps-copy-20249.js';
import {backend} from '../core/backend.js';
import {directoryCardScopedWrite} from '../core/directory-card-rpc.js';
import {releaseReady} from '../core/release-readiness.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {esc} from '../core/utils.js';
import {openDetail,openForm,confirmDialog,toast} from '../ui/components.js';
import {federationDirectoryCopy as C,FED_DIRECTORY_NOTICE as VERSION} from '../i18n/federation-directory-publication-copy.js';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const slug=v=>typeof v==='string'&&/^kx-[a-f0-9]{32}$/.test(v);
const list=v=>Array.isArray(v)?v:[];
const canWrite=()=>releaseReady('federationDirectoryDelegation20234')&&releaseReady('federationDirectoryDelegationWithdrawals20234');
const canRevoke=()=>releaseReady('federationDirectoryDelegationWithdrawals20234');
const rpc=(n,a)=>backend.globalReadRpc('kx_federation_directory_'+n+'_v1',a);
const write=(n,a,assert)=>directoryCardScopedWrite(({attest:'federationAttest',publish:'federationPublish',revoke:'federationRevoke'})[n],a,assert);
const requireLive=valid=>{if(!valid())throw Error('KX_CONTEXT_CHANGED');};
function button(label,primary,action){const b=document.createElement('button');b.type='button';b.className='btn '+(primary?'btn-primary':'btn-ghost')+' btn-sm';b.textContent=label;b.onclick=action;return b;}
export function federationDirectoryEntryReady(){return canWrite();}
export function federationDirectoryWithdrawalReady(){return canRevoke();}
export function publicationPreviewMatches(result,expected){const f=result?.full_card;return Boolean(result&&result.slug===expected.slug&&result.public_name===String(expected.name||'').trim()&&result.issuer&&result.representation_source==='federation_confirmed'&&Array.isArray(f?.disciplines)&&f.disciplines.length===1&&f.disciplines[0]===expected.discipline&&f.age===null&&f.fights===null&&f.wins===null&&f.losses===null&&f.draws===null&&f.history===null&&f.history_visible===false&&Array.isArray(f.licenses)&&f.licenses.length===0&&result.training_country===null&&result.training_region===null&&result.public_club===null&&result.google_indexable===false&&result.matching_available===false);}
export async function openFederationDirectoryPublication(fed,{isCurrent=()=>true}={}){
 const context=captureCommerceContext({anchor:null});const valid=()=>context()&&isCurrent()&&canWrite();
 if(!valid()||!uuid(fed))return;
 const modal=openDetail({title:C('entry'),subtitle:C('intro'),body:'<form data-fed-directory-search><label>'+esc(C('search'))+' <input type="search" name="q" maxlength="80"></label><button type="submit" class="btn btn-ghost">'+esc(C('search'))+'</button></form><p data-fed-directory-status role="status"></p><div data-fed-directory-list class="kx-fed-table"></div>'});
 bindCommerceViewGuard(valid,modal);
 const {wrap}=modal,form=wrap.querySelector('[data-fed-directory-search]'),status=wrap.querySelector('[data-fed-directory-status]'),host=wrap.querySelector('[data-fed-directory-list]');
 let generation=0;
 const readArgs=row=>({p_fed:fed,p_competitor:row.competitor_id,p_license:row.licence_id});
 const load=async()=>{const turn=++generation;status.textContent=C('loading');host.replaceChildren();
  try{const rows=list(await rpc('roster',{p_fed:fed,p_query:String(new FormData(form).get('q')||'').trim().slice(0,80)}));
   if(!valid()||!wrap.isConnected||turn!==generation)return;
   status.textContent=rows.length?'':C('empty');
   for(const row of rows.filter(r=>uuid(r?.competitor_id)&&uuid(r.licence_id)&&typeof r.display_name==='string'&&typeof r.discipline==='string')){
    const article=document.createElement('article'),label=document.createElement('strong'),meta=document.createElement('small');label.textContent=row.display_name;meta.textContent=C('license')+': '+row.discipline+' · '+String(row.valid_until||'');
    const action=button(C('publish'),true,async()=>{if(!valid()||action.disabled||!wrap.isConnected)return;action.disabled=true;try{const current=await rpc('status',readArgs(row));if(valid()&&wrap.isConnected)await choose(row,current);}catch{if(valid()&&wrap.isConnected)status.textContent=C('error');}finally{action.disabled=false;}});action.dataset.fedDirectoryPublish='';
    article.append(label,meta,action);host.append(article);
   }
  }catch{if(valid()&&wrap.isConnected&&turn===generation)status.textContent=C('error');}};
 const choose=async(row,st)=>{
  requireLive(valid);if(st?.eligible!==true||st.reason==='holder_review_required'){
   const detail=openDetail({title:C('review'),body:'<p>'+esc(st?.reason==='holder_review_required'?C('holderReview'):C('error'))+'</p>'});bindCommerceViewGuard(valid,detail);return;
  }
  if(st.active===true&&st.reason==='ready'&&uuid(st.id)&&Number.isSafeInteger(st.revision)&&st.revision>=1){
   const f=openForm({closeOnlyOwned:true,title:st.published?C('edit'):C('publish'),subtitle:[st.name,C('license')+': '+st.discipline,C('level')+': '+st.level,C('visible')].join(' · '),fields:[{name:'weight',label:C('weight'),type:'number',min:0.01,max:400,step:'0.01',value:st.weight??''}],submitText:C('publish'),onSubmit:async v=>{
     const assert=()=>requireLive(()=>valid()&&f.wrap.isConnected);assert();const weight=v.weight==null||v.weight===''?null:Number(v.weight);
     if(weight!==null&&(!Number.isFinite(weight)||weight<=0||weight>400))throw Error(C('error'));
     const result=await write('publish',{...readArgs(row),p_grant:st.id,p_revision:st.revision,p_weight:weight},assert);assert();
     if(result?.published!==true||!slug(result.slug))throw Error(C('error'));
     // A committed write is not retried just because a readback is unavailable.
     try{const check=await backend.publicRpc('kx_directory_profile_v2',{p_slug:result.slug});assert();if(publicationPreviewMatches(check,{slug:result.slug,name:st.name,discipline:st.discipline})){toast(C('published'),'ok');return;}}catch{}
     if(valid())toast(C('verifyLater'),'warning');
   }});bindCommerceViewGuard(valid,f);
   const preview=document.createElement('details'),title=document.createElement('summary');title.textContent=P('preview');preview.dataset.fedDirectoryPreview='';preview.open=true;preview.append(title);for(const v of [st.name,st.discipline,st.level]){const p=document.createElement('p');p.textContent=String(v||'');preview.append(p);}const weightPreview=document.createElement('p'),update=()=>{const v=f.form.elements.weight.value;weightPreview.textContent=v?P('weight')+': '+v+' kg':'';};f.form.elements.weight.addEventListener('input',update);update();preview.append(weightPreview);const warning=document.createElement('p');warning.textContent=releaseReady('federationPortraitManage20250')?P('photoIndependent'):P('fedPhotoLimit');preview.append(warning);f.form.querySelector('.modal-actions')?.before(preview);const portrait=document.createElement('section');f.form.querySelector('.modal-actions')?.before(portrait);void mountFederationPortrait(portrait,{fed,directory:st.id,live:()=>valid()&&f.wrap.isConnected,publicBasic:st.published===true,validUntil:st.valid_until});
   if(canRevoke()){
    const revoke=button(C('withdraw'),false,()=>{if(!valid()||!f.wrap.isConnected)return;confirmDialog(C('withdraw'),C('withdrawConfirm'),async()=>{requireLive(valid);const result=await write('revoke',{p_grant:st.id},()=>requireLive(valid));requireLive(valid);if(result!==true)throw Error(C('error'));toast(C('withdrawn'),'ok');},{confirmText:C('withdraw'),danger:true});});revoke.dataset.fedDirectoryRevoke='';f.form.querySelector('.modal-actions')?.prepend(revoke);
   }return;
  }
  if(st.reason!=='document_required')throw Error(C('error'));
  const f=openForm({closeOnlyOwned:true,title:C('document'),subtitle:C('notice'),fields:[
   {name:'reference',label:C('reference').replace(/\s*\(UUID\)/gi,''),required:true,maxLength:36,value:globalThis.crypto?.randomUUID?.()||''},
   {name:'signed',label:C('signed'),type:'date',required:true,value:''},
   {name:'until',label:C('until'),type:'date',value:''},
   {name:'confirm',type:'checkbox',required:true,value:false,label:C('certify'),full:true}
  ],submitText:C('record'),onSubmit:async v=>{const assert=()=>requireLive(()=>valid()&&f.wrap.isConnected);assert();
    if(v.confirm!==true||!uuid(String(v.reference||'').trim())||!/^\d{4}-\d{2}-\d{2}$/.test(String(v.signed||''))||(v.until&&!/^\d{4}-\d{2}-\d{2}$/.test(v.until)))throw Error(C('error'));
    const id=await write('attest',{...readArgs(row),p_reference:String(v.reference).trim(),p_signed:v.signed,p_until:v.until||null,p_version:VERSION,p_confirm:true},assert);assert();
    if(!uuid(id))throw Error(C('error'));const check=await rpc('status',readArgs(row));assert();if(check?.active!==true||check.id!==id||check.reason!=='ready')throw Error(C('error'));toast(C('recorded'),'ok');
  }});bindCommerceViewGuard(valid,f);
  const generate=button(C('generate'),false,()=>{if(valid()&&f.wrap.isConnected&&globalThis.crypto?.randomUUID)f.form.elements.reference.value=crypto.randomUUID();});f.form.elements.reference.readOnly=true;f.form.elements.reference.after(generate);
 };
 form.addEventListener('submit',e=>{e.preventDefault();void load();});await load();
}
export async function openFederationDirectoryGrants(){
 const context=captureCommerceContext({anchor:null});const valid=()=>context()&&canRevoke();
 if(!valid())return;
 const modal=openDetail({title:C('mine'),subtitle:C('withdrawConfirm'),body:'<p data-fed-grants-status role="status"></p><div data-fed-grants-list class="kx-fed-table"></div>'});bindCommerceViewGuard(valid,modal);
 const {wrap}=modal,status=wrap.querySelector('[data-fed-grants-status]'),host=wrap.querySelector('[data-fed-grants-list]');
 try{const rows=list(await rpc('mine',{}));if(!valid()||!wrap.isConnected)return;status.textContent=rows.length?'':C('noGrants');
  for(const row of rows.filter(r=>uuid(r?.id))){const article=document.createElement('article'),label=document.createElement('strong'),meta=document.createElement('small');label.textContent=String(row.federation_name||'');meta.textContent=(row.active?C('active'):row.revoked?C('withdrawn'):C('inactive'))+' · '+String(row.valid_until||'');article.append(label,meta);
   if(row.revoked!==true){const b=button(C('withdraw'),false,()=>{if(!valid()||!wrap.isConnected)return;confirmDialog(C('withdraw'),C('withdrawConfirm'),async()=>{requireLive(valid);const result=await write('revoke',{p_grant:row.id},()=>requireLive(valid));requireLive(valid);if(result!==true)throw Error(C('error'));const check=list(await rpc('mine',{})).find(g=>g.id===row.id);requireLive(valid);if(check?.revoked!==true)throw Error(C('error'));toast(C('withdrawn'),'ok');},{confirmText:C('withdraw'),danger:true});});b.dataset.fedGrantsRevoke='';article.append(b);}host.append(article);
  }
 await appendFederationPortraitWithdrawals(host,{live:()=>valid()&&wrap.isConnected});
 }catch{if(valid()&&wrap.isConnected)status.textContent=C('error');}
}
