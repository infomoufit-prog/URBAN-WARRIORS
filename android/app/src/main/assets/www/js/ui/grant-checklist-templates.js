import {grantCopy as T} from '../i18n/grant-checklists-copy.js';
import {assistGroundedCopy as C} from '../i18n/assist-grounded-copy.js';
import {backend} from '../core/backend.js';
import {esc} from '../core/utils.js';
const ROLES=['direccion','economia','secretaria'];
const roleLabels={direccion:'direction',economia:'economy',secretaria:'secretary'};
const blank=category=>({category,term:'',deadline:'',responsible:''});
const errorText=err=>{const code=String(err?.message||err);return T(code.includes('STALE')?'stale':code.includes('FORBIDDEN')?'denied':code.includes('LIMIT')?'limit':code.includes('DUPLICATE')||code.includes('unique')?'duplicate':code.includes('INVALID')?'invalid':'failed')};
export function mountGrantTemplates(target,{scope,current,onUse}){
 if(!scope?.finance||!['direccion','economia'].includes(scope.role))return;
 const root=document.createElement('section');root.className='card kx-grant-template-panel';
 root.innerHTML=`<h3>${esc(T('title'))}</h3><p>${esc(T('notice'))}</p><div class="row-actions"><button type="button" class="btn btn-ghost" data-kx-grant-load>${esc(T('load'))}</button><button type="button" class="btn btn-primary" data-kx-grant-new>${esc(T('new'))}</button><select data-kx-grant-state aria-label="${esc(T('title'))}"><option value="active">${esc(T('active'))}</option><option value="archived">${esc(T('archived'))}</option></select></div><p role="status" data-kx-grant-status></p><div data-kx-grant-list></div><div data-kx-grant-editor></div>`;
 target.append(root);
 const valid=()=>root.isConnected&&current();
 const guard=()=>{if(!valid())throw Error('KX_ASSIST_CONTEXT_CHANGED')};
 const status=root.querySelector('[data-kx-grant-status]'),list=root.querySelector('[data-kx-grant-list]'),editor=root.querySelector('[data-kx-grant-editor]'),stateSelect=root.querySelector('[data-kx-grant-state]');
 const allowed=r=>r&&scope.categories.includes(r.category)&&typeof r.term==='string';
 const rpc=(name,args,write=false)=>{guard();return (write?backend.globalWriteRpc:backend.globalReadRpc)(name,{p_club_id:scope.id,...args})};
 let request=0,busy=false;
 const setBusy=value=>{busy=value;root.querySelector('[data-kx-grant-load]').disabled=value;root.querySelector('[data-kx-grant-new]').disabled=value;stateSelect.disabled=value;};
 const refresh=async(saved=false)=>{
  const seq=++request,wanted=stateSelect.value;status.textContent=T('loading');list.replaceChildren();if(!saved)editor.replaceChildren();
  try{const rows=await rpc('app_kx_grant_templates_list_v1',{p_state:wanted});guard();if(seq!==request||wanted!==stateSelect.value)return;
   if(!Array.isArray(rows)||rows.some(r=>r.club_id!==scope.id||!Array.isArray(r.requirements)||r.requirements.some(x=>!allowed(x))))throw Error('KX_GRANT_FORBIDDEN');
   status.textContent=saved?T('saved'):'';
   list.innerHTML=rows.length?rows.map((r,i)=>`<article class="card"><strong data-user-content>${esc(r.name)}</strong><p>${esc(T('version'))} ${esc(r.version)} · ${esc(r.requirements.length)}</p><div class="row-actions">${wanted==='active'?`<button type="button" class="btn btn-primary" data-kx-grant-use="${i}">${esc(T('use'))}</button><button type="button" class="btn btn-ghost" data-kx-grant-edit="${i}">${esc(T('edit'))}</button>`:''}<button type="button" class="btn btn-ghost" data-kx-grant-lifecycle="${i}">${esc(T(wanted==='active'?'archive':'restore'))}</button></div></article>`).join(''):`<p>${esc(T('empty'))}</p>`;
   list.querySelectorAll('[data-kx-grant-use]').forEach(b=>b.onclick=()=>{if(valid())onUse(rows[Number(b.dataset.kxGrantUse)])});
   list.querySelectorAll('[data-kx-grant-edit]').forEach(b=>b.onclick=()=>{if(valid()&&!busy)edit(rows[Number(b.dataset.kxGrantEdit)])});
   list.querySelectorAll('[data-kx-grant-lifecycle]').forEach(b=>b.onclick=async()=>{if(!valid()||busy||!window.confirm(T('confirmState')))return;const r=rows[Number(b.dataset.kxGrantLifecycle)];setBusy(true);b.disabled=true;try{await rpc('app_kx_grant_templates_state_v1',{p_id:r.id,p_expected_version:r.version,p_action:wanted==='active'?'archive':'restore',p_confirm:true},true);guard();await refresh(true);}catch(e){if(valid())status.textContent=errorText(e)}finally{if(valid()){setBusy(false);b.disabled=false;}}});
  }catch(e){if(valid()&&seq===request)status.textContent=errorText(e)}
 };
 function edit(previous=null){
  if(!valid())return;editor.innerHTML=`<form data-kx-grant-form><label>${esc(T('name'))}<input name="name" maxlength="150" value="${esc(previous?.name||'')}" required></label><div data-kx-grant-rows></div><div class="row-actions"><button type="button" class="btn btn-ghost" data-kx-grant-add>${esc(T('add'))}</button><button type="submit" class="btn btn-primary">${esc(T('save'))}</button><button type="button" class="btn btn-ghost" data-kx-grant-cancel>${esc(T('cancel'))}</button></div><p role="alert" data-kx-grant-error></p></form>`;
  const form=editor.querySelector('form'),container=form.querySelector('[data-kx-grant-rows]'),error=form.querySelector('[data-kx-grant-error]');
  const append=r=>{if(container.children.length>=30){error.textContent=T('max');return;}const elt=document.createElement('div');elt.className='card form-grid';
   elt.innerHTML=`<label>${esc(T('category'))}<select data-kx-grant-category required>${scope.categories.map(c=>`<option value="${esc(c)}" ${r.category===c?'selected':''}>${esc(C(c))}</option>`).join('')}</select></label><label>${esc(T('term'))}<input data-kx-grant-term maxlength="150" required value="${esc(r.term||'')}"></label><label>${esc(T('deadline'))}<input data-kx-grant-date type="date" min="2000-01-01" max="2099-12-31" value="${esc(r.deadline||'')}"></label><label>${esc(T('responsible'))}<select data-kx-grant-responsible><option value="">${esc(T('none'))}</option>${ROLES.map(role=>`<option value="${role}" ${r.responsible===role?'selected':''}>${esc(T(roleLabels[role]))}</option>`).join('')}</select></label><button type="button" class="btn btn-ghost" data-kx-grant-remove>${esc(T('remove'))}</button>`;container.append(elt);elt.querySelector('[data-kx-grant-remove]').onclick=()=>{if(!busy&&container.children.length>1)elt.remove()};};
  (previous?.requirements||[blank(scope.categories[0])]).forEach(append);
  form.querySelector('[data-kx-grant-add]').onclick=()=>{if(!busy)append(blank(scope.categories[0]))};form.querySelector('[data-kx-grant-cancel]').onclick=()=>{if(!busy)editor.replaceChildren()};
  form.onsubmit=async e=>{e.preventDefault();if(!valid()||busy)return;
   const name=String(form.elements.name.value).trim(),req=[...container.children].map(r=>({category:r.querySelector('[data-kx-grant-category]').value,term:r.querySelector('[data-kx-grant-term]').value.trim(),deadline:r.querySelector('[data-kx-grant-date]').value||null,responsible:r.querySelector('[data-kx-grant-responsible]').value||null}));
   if(!name||!req.length||req.some(r=>!r.term||!allowed(r))){error.textContent=T('invalid');return;}
   if(!window.confirm(T('confirm')))return;setBusy(true);const button=form.querySelector('[type=submit]');button.disabled=true;
   try{await rpc('app_kx_grant_templates_save_v1',{p_id:previous?.id||null,p_expected_version:previous?.version??null,p_name:name,p_requirements:req,p_confirm:true},true);guard();editor.replaceChildren();stateSelect.value='active';await refresh(true)}catch(err){if(valid())error.textContent=errorText(err)}finally{if(valid()){setBusy(false);button.disabled=false}}
  };
 }
 root.querySelector('[data-kx-grant-load]').onclick=()=>{if(!busy)refresh()};stateSelect.onchange=()=>{if(!busy)refresh()};root.querySelector('[data-kx-grant-new]').onclick=()=>{if(valid()&&!busy)edit()};
}
