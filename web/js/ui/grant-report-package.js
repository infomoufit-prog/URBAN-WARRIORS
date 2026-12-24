import {grantCopy as G} from '../i18n/grant-checklists-copy.js';
import {backend} from '../core/backend.js';
import {assistZip} from '../core/assist-grounded.js';
const amounts=['income_received','expense_recorded','expense_paid','cash_balance','vat_received'];
const finite=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
const dateValid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const allowedMimes=['application/pdf','image/jpeg','image/png','image/webp'];
const statusKeys=['presente','caducado','faltante en resultados autorizados','no comprobable'];
// The caller supplies the existing scoped, reviewed-content scanner. This module
// does not perform metadata/OCR searches itself or send anything to a provider.
export function mountGrantReportButton(target,{scope,current,template,readYear,scanRequirements,status,download}){
 if(!scope?.finance||!['direccion','economia'].includes(scope.role)||!template||typeof scanRequirements!=='function')return;
 const note=document.createElement('p');note.textContent=G('reportNotice');target.append(note);
 const pack=document.createElement('button');pack.type='button';pack.className='btn btn-ghost';pack.dataset.kxGrantReport='';pack.textContent=G('package');target.append(pack);
 const live=()=>pack.isConnected&&current();
 const guard=()=>{if(!live())throw Error('KX_ASSIST_CONTEXT_CHANGED')};
 pack.onclick=async()=>{
  if(pack.disabled||!live())return;let year;
  try{year=readYear()}catch{status.textContent=G('yearRequired');return;}if(!/^20\d\d$/.test(year)){status.textContent=G('yearRequired');return;}
  if(!window.confirm(G('confirmReport')))return;pack.disabled=true;
  try{
   guard();
   const templates=await backend.globalReadRpc('app_kx_grant_templates_list_v1',{p_club_id:scope.id,p_state:'active'});guard();
   const fresh=templates.find(t=>t.id===template.id&&t.version===template.version&&t.club_id===scope.id);if(!fresh)throw Error('KX_GRANT_STALE');
   const {checks,rows,complete}=await scanRequirements(fresh.requirements);guard();
   if(!complete||!Array.isArray(checks)||checks.length!==fresh.requirements.length||!Array.isArray(rows)||rows.some(r=>r.club_id!==scope.id||r.estado!=='vigente'||!scope.categories.includes(r.category)))throw Error('KX_ASSIST_DOC_SCOPE');
   const rowMap=new Map(rows.map(r=>[r.id,r]));
   const today=new Date().toISOString().slice(0,10);
   // Export typed statuses and document references only; never full PDF/OCR text.
   const typedChecks=checks.map((c,i)=>{
    const req=fresh.requirements[i];
    if(c.category!==req.category||c.term!==req.term||!statusKeys.includes(c.state)||!Array.isArray(c.documents))throw Error('KX_ASSIST_DOC_RESPONSE');
    const docs=c.documents.map(d=>{const r=rowMap.get(d.id);if(!r||r.category!==req.category)throw Error('KX_ASSIST_DOC_SCOPE');return {id:r.id,name:r.nombre||r.filename};});
    const valid=docs.filter(d=>{const r=rowMap.get(d.id);return !r.metadata?.caducidad||(dateValid(r.metadata.caducidad)&&r.metadata.caducidad>=today)});
    return {category:req.category,term:req.term,deadline:req.deadline||null,responsible:req.responsible||null,state:c.state==='presente'&&!valid.length?'no comprobable':c.state,documents:docs,validDocumentIds:valid.map(d=>d.id)};
   });
   const ids=new Set(typedChecks.filter(c=>c.state==='presente').flatMap(c=>c.validDocumentIds));
   const matches=[...ids].map(id=>rowMap.get(id));if(matches.length>15)throw Error('KX_ASSIST_PACKAGE_LIMIT');
   const from=year+'-01-01',to=year+'-12-31';
   const [expenses,budget]=await Promise.all([backend.globalReadRpc('app_kx_finance_expenses_v1',{p_club_id:scope.id,p_from:from,p_to:to}),backend.globalReadRpc('app_kx_finance_budget_v1',{p_club_id:scope.id,p_year:Number(year)})]);guard();
   if(expenses?.from!==from||expenses?.to!==to||!expenses?.summary||amounts.some(k=>!finite(expenses.summary[k]))||!Array.isArray(budget)||budget.length>1000||budget.some(b=>typeof b.project!=='string'||!finite(b.executed)||(b.budget!==null&&!finite(b.budget))||(b.remaining!==null&&!finite(b.remaining))))throw Error('KX_ASSIST_FINANCE_RESPONSE');
   const files=[],documents=[];let total=0;
   for(const row of matches){const access=await backend.globalWriteRpc('app_kx_entity_docs_access',{p_club_id:scope.id,p_id:row.id,p_action:'package'});guard();if(!access?.storage_path||!access.filename)throw Error('KX_ASSIST_DOC_RESPONSE');
    const blob=await backend.download('kx-entity-documents',access.storage_path,60);guard();if(!allowedMimes.includes(blob.type)||blob.type!==access.mime_type||!blob.size||blob.size>10*1024*1024||(blob.type==='application/pdf'&&await blob.slice(0,5).text()!=='%PDF-'))throw Error('KX_ASSIST_DOC_RESPONSE');
    total+=blob.size;if(total>39*1024*1024)throw Error('KX_ASSIST_PACKAGE_LIMIT');files.push({name:access.filename,bytes:new Uint8Array(await blob.arrayBuffer())});guard();documents.push({id:row.id,name:row.nombre,category:row.category,filename:access.filename});
   }
   const finance={scope:'club_calendar_year_not_grant_allocation',year:Number(year),period:{from,to},expenses:Object.fromEntries(amounts.map(k=>[k,Number(expenses.summary[k])])),budget:budget.map(b=>({project:b.project,budget:b.budget===null?null:Number(b.budget),executed:Number(b.executed),remaining:b.remaining===null?null:Number(b.remaining)}))};
   const index={format:'kombax-grant-report-v1',club:scope.name,template:{name:fresh.name,version:fresh.version},checked_at:new Date().toISOString(),method:'scoped_archive_search',notice:G('reportNotice'),requirements:typedChecks.map(({validDocumentIds,...c})=>c),finance,documents};
   files.unshift({name:'grant-report.json',bytes:new TextEncoder().encode(JSON.stringify(index,null,2))});guard();download(assistZip(files),'KOMBAX-grant-report.zip');status.textContent=G('reportPrepared');
  }catch(e){if(live())status.textContent=G(String(e?.message||'').includes('STALE')?'stale':'reportFailed')}finally{pack.disabled=false}
 };
}
