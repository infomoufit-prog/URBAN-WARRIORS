import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {qaOptions,qaErrors,qaPayload,qaSafeDiagnostic,qaSameRevision,qaOutcome} from '../core/owner-qa-review-model.js';
import {ownerQaCopy as C} from '../i18n/owner-qa-review-copy.js';
const node=(tag,text='',cls='')=>{const el=document.createElement(tag);el.textContent=text;el.className=cls;return el;};
const btn=(label,fn)=>{const b=node('button',label,'btn btn-ghost');b.type='button';b.onclick=fn;return b;};
const uuidRe=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const label=(key,v)=>C(key==='expected'&&v==='saved'?'savedExpected':v)||v;
export const ownerQaTitle=()=>C('title');
export async function mountOwnerQaReview(root,{valid=()=>true,read=(a)=>backend.globalReadRpc('kx_owner_qa_review_read_v1',a),write=(a,g)=>backend.globalWriteRpc('kx_owner_qa_review_save_v1',a,g)}={}){
 const opened=state.session,live=()=>root?.isConnected&&valid()&&state.session===opened&&opened?.platform_level==='owner'&&!opened.support_mode;
 if(!live())return;
 let gen=0,busy=false,pending=null,authorized=false;
 const intro=node('p',C('intro'),'muted'),status=node('p','','muted'),formHost=node('div'),list=node('div','','kx-platform-review-list');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');formHost.dataset.ownerQaForm='';list.dataset.ownerQaList='';
 const setStatus=k=>{if(live())status.textContent=C(k);};
 const controls=node('div','','row-actions'),refresh=btn(C('refresh'),()=>{if(!busy&&!pending)void load();}),create=btn(C('new'),()=>{if(authorized&&!busy&&!pending)showForm();});create.className='btn btn-primary';controls.append(create,refresh);
 root.replaceChildren(intro,controls,status,formHost,list);create.disabled=true;
 const readRows=async(id=null)=>{const out=await read({p_case:id,p_limit:40});if(!live()||out?.ok!==true||out.case_id!==id||!Array.isArray(out.rows)||out.rows.some(r=>!uuidRe.test(r.case_id)||!Number.isInteger(r.revision)||!uuidRe.test(r.request_id)))throw Error('QA_UNCONFIRMED');return out.rows;};
 const disableTop=v=>{create.disabled=v||!authorized;refresh.disabled=v;};
 function renderRows(rows,history=false){
  if(!live())return;list.replaceChildren();
  if(history)list.append(node('h4',C('caseHistory')),btn(C('back'),()=>{if(!busy&&!pending)void load();}));
  if(!rows.length)list.append(node('p',C('empty')));
  for(const r of rows){
   const article=node('article','','card');article.style.overflowWrap='anywhere';
   article.append(node('strong',r.result+' · '+label('route',r.route)),node('p',C('build')+' '+r.build+' · '+label('role_tested',r.role_tested)+' · '+label('action',r.action)));
   article.append(node('p',C('expected')+': '+label('expected',r.expected)+' · '+C('observed')+': '+label('observed',r.observed)),node('p',C('evidence')+': '+label('evidence',r.evidence)+' · '+C(r.error_ref==='none'?'none':r.error_ref)),node('small','R'+r.revision+' · '+new Date(r.created_at).toLocaleString()));
   if(r.telemetry_id!==null)article.append(node('p',C('telemetry_id')+': '+r.telemetry_id));
   article.append(node('p',C(r.incident_state),'muted'));
   const actions=node('div','','row-actions');
   if(r.incident_state!=='none'){
    const ref='QA-'+r.case_id;article.append(node('p',C('reference')+': '+ref));actions.append(btn(C('copy'),async()=>{if(!live())return;try{await navigator.clipboard.writeText(ref);setStatus('copied');}catch{setStatus('QA_UNCONFIRMED');}}));
   }
   if(!history){actions.append(btn(C('history'),()=>{if(!busy&&!pending)void load(r.case_id);}),btn(C('retest'),()=>{if(!busy&&!pending)showForm(r);}));}
   article.append(actions);list.append(article);
  }
 }
 async function load(id=null){
  const n=++gen;try{const rows=await readRows(id);if(live()&&n===gen){authorized=true;create.disabled=false;status.textContent='';renderRows(rows,!!id);}}catch(e){if(live()&&n===gen){authorized=false;create.disabled=true;list.replaceChildren();setStatus(qaSafeDiagnostic(e));}}
 }
 function showForm(prior=null,prefill={}){
  if(!live()||!authorized||busy||pending)return;++gen;disableTop(true);list.hidden=true;formHost.replaceChildren();
  const form=node('form','','form-grid');form.style.gridTemplateColumns='minmax(0,1fr)';const fields={};
  function field(key,el){const l=node('label',C(key),'field full');el.name=key;l.append(el);fields[key]=el;form.append(l);return l;}
  function select(key,values,value=''){const s=node('select');s.required=true;s.append(new Option(C('choose'),''));for(const v of values)s.append(new Option(label(key,v),v));s.value=value;field(key,s);return s;}
  const build=node('input');build.type='number';build.min='20000';build.max='999999';build.required=true;build.value=String(window.UW_CONFIG?.release?.build||prior?.build||'');field('build',build);
  for(const key of ['route','role_tested','action','expected']){const s=select(key,qaOptions[key],prior?.[key]||prefill[key]||'');s.disabled=!!prior;}
  const observed=select('observed',qaOptions.observed),evidence=select('evidence',qaOptions.evidence),error=select('error_ref',[]);
  const telemetry=node('input');telemetry.type='number';telemetry.min='1';telemetry.max='999999999999999';const tl=field('telemetry_id',telemetry);tl.hidden=true;tl.style.display='none';
  observed.onchange=()=>{error.replaceChildren(new Option(C('choose'),''));const values=qaErrors[observed.value]||[];for(const v of values)error.append(new Option(label('error_ref',v),v));if(values.length===1)error.value=values[0];};
  evidence.onchange=()=>{const show=evidence.value==='owner_telemetry';tl.hidden=!show;tl.style.display=show?'':'none';telemetry.required=show;if(!show)telemetry.value='';};
  // Safe prefill accepts controlled route/role/action/expected only. Owner picks observed/evidence; no automated finding.
  const check=node('input');check.type='checkbox';check.required=true;field('confirm',check);
  const actions=node('div','','row-actions'),submit=node('button',C('save'),'btn btn-primary');submit.type='submit';submit.disabled=true;
  const cancel=btn(C('cancel'),()=>{if(busy)return;pending=null;formHost.replaceChildren();list.hidden=false;disableTop(false);status.textContent='';void load();});
  actions.append(cancel,submit);form.append(actions);formHost.append(form);build.focus();
  check.onchange=()=>{submit.disabled=!check.checked||busy;};
  form.onsubmit=async e=>{
   e.preventDefault();if(!live()||busy||!check.checked)return;
   if(!pending){
    let p;try{p=qaPayload({...Object.fromEntries(Object.entries(fields).map(([k,el])=>[k,el.value])),attested:check.checked});}catch(err){setStatus(qaSafeDiagnostic(err));return;}
    pending={p_case:prior?.case_id||crypto.randomUUID(),p_revision:prior?.revision||0,p_request:crypto.randomUUID(),p_data:p};
   }
   busy=true;submit.disabled=true;cancel.disabled=true;for(const el of Object.values(fields))el.disabled=true;setStatus('saving');
   const req=pending;
   try{
    const reply=await write(req,live);
    if(!live()||reply?.ok!==true||!qaSameRevision(reply.row,req))throw Error('QA_UNCONFIRMED');
    const history=await readRows(req.p_case);if(!live()||!history.some(r=>qaSameRevision(r,req)))throw Error('QA_UNCONFIRMED');
    pending=null;formHost.replaceChildren();disableTop(false);list.hidden=false;renderRows(history,true);setStatus('saved');
   }catch(err){
    if(live()){
      setStatus(qaSafeDiagnostic(err));submit.textContent=C('retry');submit.disabled=false;cancel.textContent=C('discard');cancel.disabled=false;
      // Preserve exact request/fields on ambiguous failure. Explicit discard/reload only.
    }
   }finally{busy=false;}
  };
 }
 await load();
 return {prepare(context={}){if(!live()||!authorized||busy||pending||formHost.childElementCount)return false;const prefill=Object.fromEntries(['route','role_tested','action','expected'].filter(k=>qaOptions[k].includes(context[k])).map(k=>[k,context[k]]));showForm(null,prefill);return true;}};
}
