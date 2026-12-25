import {entityPdfCopy as PDF} from '../i18n/entity-pdf-copy.js';
import {mountGrantReportButton} from './grant-report-package.js';
import {mountGrantTemplates} from './grant-checklist-templates.js';
import {assistGroundedCopy as C} from '../i18n/assist-grounded-copy.js';
import {getLocale} from '../i18n/index.js';
import {accountContextChanged} from '../core/account-context.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {usageWorkspaceContext,openUsageWorkspaceModule,workspaceIdentityChanged} from './personal-navigation.js';
import {profileArchiveAssistCopy as P} from '../i18n/entity-documents-copy.js';
import {esc} from '../core/utils.js';
import {assistClubScope,assistProfileScope,sameAssistScope,selectAssistDocuments,selectAssistProfileDocuments,quotaSummary,financeDashboardArgs,DOC_CATEGORIES,assistZip,grantChecklist} from '../core/assist-grounded.js';
const currency=value=>value==null||value===''||!Number.isFinite(Number(value))?C('unavailable'):new Intl.NumberFormat(getLocale(),{style:'currency',currency:'EUR'}).format(Number(value));
const isoNow=()=>new Date().toLocaleString(getLocale());
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u; a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);}
export function mountAssistTools(target,tenantRef,{intent='',question='',identityLabel='',scopeSource=()=>state.session}={}){
 const scopeNow=()=>tenantRef?.startsWith('profile:')?assistProfileScope(scopeSource(),tenantRef,usageWorkspaceContext()):assistClubScope(scopeSource(),tenantRef);
 const scope=scopeNow();
 const section=document.createElement('section');section.className='card kx-assist-grounded-tools';target.append(section);
 if(intent==='identity'){section.textContent=C('identity')+': '+(tenantRef?.startsWith('club:')?(scopeSource()?.club?.nombre||'Club')+' · '+(scopeSource()?.rol||C('noRole')):tenantRef?.startsWith('profile:')?(identityLabel||C('profile')):C('account'))+'. '+C('identityNotice');return section;}
 if(!scope){section.textContent=tenantRef?.startsWith('profile:')?P('denied'):C('denied');return section;}
 let invalidated=false;
 const current=()=>!invalidated&&section.isConnected&&sameAssistScope(scope,scopeNow());
 const revoke=()=>{invalidated=true;clearInterval(watchdog);window.removeEventListener(accountContextChanged,revoke);window.removeEventListener(workspaceIdentityChanged,revoke);section.replaceChildren();section.textContent=C('contextChanged');};
 const watchdog=setInterval(()=>{if(!current())revoke();},300);window.addEventListener(accountContextChanged,revoke);window.addEventListener(workspaceIdentityChanged,revoke);
 const assertCurrent=()=>{if(!current())throw Error('KX_ASSIST_CONTEXT_CHANGED');};
 const profileScope=scope.kind==='profile', docArgs=profileScope?{p_profile_id:scope.id}:{p_club_id:scope.id}, docList=profileScope?'app_kx_profile_docs_list':'app_kx_entity_docs_list', docAccess=profileScope?'app_kx_profile_docs_access':'app_kx_entity_docs_access', docBucket=profileScope?'kx-profile-documents':'kx-entity-documents';
 const selectRows=(raw,category='',year='')=>{if(!Array.isArray(raw)||category&&!scope.categories.includes(category)||raw.some(row=>!row||!scope.categories.includes(row.category)))throw Error('KX_ASSIST_DOC_SCOPE');return profileScope?selectAssistProfileDocuments(raw,scope.id,category,year):selectAssistDocuments(raw,scope.id,category,year);};
 const assertProfileOwner=async()=>{if(profileScope){const allowed=await backend.globalReadRpc('app_kx_profile_docs_allowed',{p_profile_id:scope.id});assertCurrent();if(allowed!==true)throw Error('KX_ASSIST_PROFILE_ARCHIVE_DENIED');}};
 const year=(question.match(/\b20\d\d\b/)||[])[0]||'';
 section.innerHTML=`<strong>${esc(C('read'))} · ${esc(scope.name)} (${esc(profileScope?P('owner'):scope.role)})</strong><p>${esc(C('notice'))}</p>
 <label>${esc(C('year'))} <input type="number" min="2000" max="2099" data-agt-year value="${year}"></label>
 <label>${esc(C('query'))} <input data-agt-query maxlength="100" placeholder=""></label>
 <label>${esc(C('category'))} <select data-agt-category><option value="">${esc(C('all'))}</option>${scope.categories.map(c=>`<option value="${c}">${esc(C(c))}</option>`).join('')}</select></label>
 <div class="row-actions"><button type="button" class="btn btn-ghost" data-agt-doc>${esc(C('search'))}</button>${scope.finance?`<button type="button" class="btn btn-ghost" data-agt-fin>${esc(C('finance'))}</button>`:''}</div>
 <div class="row-actions"><button type="button" class="btn btn-ghost" data-agt-archive>${esc(profileScope?P('archive'):C('archive'))}</button><button type="button" class="btn btn-ghost" data-agt-migrations>${esc(C('migration'))}</button>${scope.finance?`<button type="button" class="btn btn-ghost" data-agt-fin-nav>${esc(C('financeOpen'))}</button>`:''}</div>
 <details><summary>${esc(C('checklist'))}</summary><p>${esc(C('requirements'))}</p><textarea data-agt-requirements maxlength="4000" rows="4" placeholder="${esc(C(DOC_CATEGORIES[0]))} | … | 2027-01-30 | …"></textarea><button type="button" class="btn btn-ghost" data-agt-checklist>${esc(C('check'))}</button></details>
 <p data-agt-status role="status"></p><div data-agt-result></div>`;
 const status=section.querySelector('[data-agt-status]'),result=section.querySelector('[data-agt-result]'),docButton=section.querySelector('[data-agt-doc]'),finButton=section.querySelector('[data-agt-fin]');
 const readYear=()=>{const v=section.querySelector('[data-agt-year]').value.trim();if(v&&!/^20\d\d$/.test(v))throw Error('KX_ASSIST_YEAR');return v;};
 let running=false;
 const run=async fn=>{if(running)return;running=true;docButton.disabled=true;if(finButton)finButton.disabled=true;status.textContent=C('waiting');try{assertCurrent();await assertProfileOwner();await fn();if(current())status.textContent=C('done')+' · '+isoNow();}catch(e){if(current()){result.replaceChildren();status.textContent=e?.message==='KX_ASSIST_PROFILE_ARCHIVE_DENIED'?P('denied'):C('failed')+' '+(String(e?.message||'').startsWith('KX_ASSIST_')?e.message:'KX_ASSIST_READ_UNAVAILABLE');}}finally{running=false;if(current()){docButton.disabled=false;if(finButton)finButton.disabled=false;}}};
 const documents=()=>run(async()=>{
   result.replaceChildren();const year=readYear(),category=section.querySelector('[data-agt-category]').value,query=section.querySelector('[data-agt-query]').value.trim();
   const raw=await backend.globalReadRpc(docList,{...docArgs,p_query:query,p_status:'vigente'});assertCurrent();
   const rows=selectRows(raw,category,year);
   result.innerHTML=`<p>${rows.length} ${esc(C('docsFound'))}. ${esc(C('source'))} · <span data-user-content>${esc(scope.name)}</span> · ${esc(isoNow())}. ${esc(profileScope?C('metadata'):PDF('metadata'))}${raw.length>=500?' · KX_ASSIST_RESULT_LIMIT (500)':''}</p>${rows.map((r,i)=>`<article><strong data-user-content>${esc(r.nombre||r.filename)}</strong><small> · ${esc(C(r.category))} · <span data-user-content>${esc(r.filename)}</span></small>${!profileScope&&r.matched_content?'<small>'+esc(PDF('matched'))+'</small>':''}<button type="button" class="btn btn-ghost btn-sm" data-agt-download="${i}">${esc(C('download'))}</button></article>`).join('')}`;
   if(raw.length<500&&rows.length&&rows.length<=15){const pack=document.createElement('button');pack.type='button';pack.className='btn btn-ghost';pack.textContent=C('package')+' ('+rows.length+')';result.append(pack);pack.onclick=async()=>{if(pack.disabled||!window.confirm(C('confirmPackage')))return;pack.disabled=true;try{assertCurrent();const files=[],index=[];let total=0;for(const r of rows){const file=await backend.globalWriteRpc(docAccess,{...docArgs,p_id:r.id,p_action:'download'});assertCurrent();if(!file?.storage_path||!file.filename)throw Error('KX_ASSIST_DOC_RESPONSE');const blob=await backend.download(docBucket,file.storage_path,60);assertCurrent();total+=blob.size;if(total>39*1024*1024)throw Error('KX_ASSIST_PACKAGE_LIMIT');files.push({name:file.filename,bytes:new Uint8Array(await blob.arrayBuffer())});index.push({file:file.filename,nombre:r.nombre,category:r.category});}files.unshift({name:'indice.json',bytes:new TextEncoder().encode(JSON.stringify({source:C('source'),...(profileScope?{profile:scope.name}:{club:scope.name}),created_at:new Date().toISOString(),documents:index,warning:profileScope?C('metadata'):PDF('metadata')},null,2))});assertCurrent();download(assistZip(files),'KOMBAX-documentos.zip');status.textContent=C('packageDone');}catch{if(current())status.textContent=C('packageError')+' KX_ASSIST_PACKAGE';}finally{pack.disabled=false;}};}
   result.querySelectorAll('[data-agt-download]').forEach(button=>button.onclick=async()=>{if(button.disabled)return;button.disabled=true;try{assertCurrent();const r=rows[Number(button.dataset.agtDownload)];const file=await backend.globalWriteRpc(docAccess,{...docArgs,p_id:r.id,p_action:'download'});assertCurrent();if(!file?.storage_path||!file.filename)throw Error('KX_ASSIST_DOC_RESPONSE');const blob=await backend.download(docBucket,file.storage_path,60);assertCurrent();download(blob,file.filename);}catch{if(current())status.textContent=C('downloadError')+' KX_ASSIST_DOC_DOWNLOAD';}finally{button.disabled=false;}});
 });
 const finance=()=>run(async()=>{
   if(!scope.finance)throw Error('KX_ASSIST_FIN_SCOPE');
   const y=readYear();const d=await backend.globalReadRpc('app_finance_v2_dashboard_v150',financeDashboardArgs(scope.id,y));assertCurrent();
   const s=quotaSummary(d);
   result.innerHTML=`<p>${esc(C('financeSource'))} · ${esc(scope.name)} · ${esc(y||C('allYears'))} · ${esc(isoNow())}</p><dl>${Object.entries(s).map(([k,v])=>`<dt>${esc(C(k))}</dt><dd>${esc(currency(v))}</dd>`).join('')}</dl><p>${esc(C('balanceNotice'))}</p>`;
   if(y){try{const e=await backend.globalReadRpc('app_kx_finance_expenses_v1',{p_club_id:scope.id,p_from:y+'-01-01',p_to:y+'-12-31'});assertCurrent();if(!e?.summary)throw Error();result.insertAdjacentHTML('beforeend',`<p>${esc(C('expenseSource'))}</p><dl>${[[C('income'),'income_received'],[C('recorded'),'expense_recorded'],[C('paid'),'expense_paid'],[C('cash'),'cash_balance']].map(([label,key])=>`<dt>${label}</dt><dd>${esc(currency(e.summary[key]))}</dd>`).join('')}</dl>`);}catch{if(current())result.insertAdjacentHTML('beforeend',`<p>${esc(C('expenseUnavailable'))}</p>`);}}
 });
 const navigation=async route=>{if(!current())return;if(profileScope){
 if(route==='documents'){try{await assertProfileOwner();assertCurrent();await openUsageWorkspaceModule('overview');if(usageWorkspaceContext()?.profileId===scope.id)await openUsageWorkspaceModule('profile_archive');}catch{if(current())status.textContent=P('denied');}}
 else if(route==='migrations')await openUsageWorkspaceModule('migration_guide');
 return;}window.dispatchEvent(new CustomEvent('kx-club-route',{detail:{route}}));};
 section.querySelector('[data-agt-archive]').onclick=()=>navigation('documents');
 section.querySelector('[data-agt-migrations]').onclick=()=>navigation('migrations');
 const navFin=section.querySelector('[data-agt-fin-nav]');if(navFin)navFin.onclick=()=>navigation('finance');
 const scanRequirements=async req=>{
   if(!Array.isArray(req)||!req.length||req.length>30)throw Error('KX_ASSIST_CHECKLIST_EMPTY');
   // Check each requirement against the actual scoped search, including the reviewed
   // club PDF index. Profile archive remains metadata-only. No indexed text leaves SQL.
   const checks=[],files=new Map();let complete=true;
   const today=new Date().toISOString().slice(0,10);
   for(const requirement of req){
    const term=String(requirement.term||'').trim();
    if(!scope.categories.includes(requirement.category)||!term||term.length>200){complete=false;checks.push(...grantChecklist([], [requirement], {complete:false,allowedCategories:scope.categories,today}));continue;}
    try{assertCurrent();const raw=await backend.globalReadRpc(docList,{...docArgs,p_query:term,p_status:'vigente'});assertCurrent();const rows=selectRows(raw);if(raw.length>=500)complete=false;
     const evaluated=grantChecklist(rows,[requirement],{complete:raw.length<500,allowedCategories:scope.categories,checkedContent:!profileScope,today})[0];checks.push(evaluated);
     const ids=new Set(evaluated.documents.map(d=>d.id));for(const row of rows)if(ids.has(row.id))files.set(row.id,row);}
    catch(e){assertCurrent();complete=false;checks.push(...grantChecklist([], [requirement], {complete:false,allowedCategories:scope.categories,today}));}
   }
   return {checks,rows:[...files.values()],complete};
 };
 const runGrant=(req,template=null)=>run(async()=>{
   result.replaceChildren();const {checks:report}=await scanRequirements(req);assertCurrent();
   result.innerHTML=`<p>${esc(C('grantSource'))} · ${esc(isoNow())}. ${esc(C('grantNotice'))}</p><ul>${report.map(r=>`<li><strong data-user-content>${esc(r.term)}</strong> · ${esc(C(({presente:'present',caducado:'expired','faltante en resultados autorizados':'missing','no comprobable':'unknown'})[r.state]))} · ${esc(r.deadline||C('deadline'))} · ${esc(r.responsible||C('responsible'))}<small data-user-content>${esc(r.documents.map(d=>d.name).join(' · '))}</small></li>`).join('')}</ul>`;
   if(template&&!profileScope&&scope.finance)mountGrantReportButton(result,{scope,current,template,readYear,status,download,scanRequirements});
 });
 section.querySelector('[data-agt-checklist]').onclick=()=>runGrant(section.querySelector('[data-agt-requirements]').value.split('\n').filter(l=>l.trim()).slice(0,30).map(l=>{const [category='',term='',deadline='',responsible='']=l.split('|').map(x=>x.trim());const k=DOC_CATEGORIES.find(c=>c===category.toLowerCase()||C(c).toLowerCase()===category.toLowerCase());return {category:k||category.toLowerCase(),term,deadline,responsible};}));
 if(!profileScope)mountGrantTemplates(section.querySelector('details'),{scope,current,onUse:template=>{if(current())void runGrant(template.requirements,template);}});
 docButton.onclick=documents;if(finButton)finButton.onclick=finance;
 if(intent==='finance'){if(finButton)void finance();else status.textContent=profileScope?P('financeDenied'):C('financeDenied');}
 else if(intent==='documents'){
 const q=question.toLowerCase(),matched=[[/factur|invoice|fatur|rechnung|ใบแจ้งหนี้/,DOC_CATEGORIES[0]],[/fiscal|tax|steuer|ภาษี/,DOC_CATEGORIES[2]],[/federativ|federation|verband|สหพันธ์/,DOC_CATEGORIES[3]],[/gasto|expense|depense|despesa|spese|ausgabe|ค่าใช้จ่าย/,DOC_CATEGORIES[1]]].filter(([term])=>term.test(q)).map(x=>x[1]);
 if(matched.length===1&&!q.includes('subvenci')){if(!scope.categories.includes(matched[0])){status.textContent=C('categoryDenied');return section;}section.querySelector('[data-agt-category]').value=matched[0];}
 void documents();}

 return section;
}
