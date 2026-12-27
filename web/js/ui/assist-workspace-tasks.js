import {federationCompetitionCopy} from '../i18n/federation-competitions-copy.js';
import {assistConversationCopy} from '../i18n/assist-conversation-copy.js';
import {suggestAssistWorkflow} from '../core/assist-workflow-intent.js';
// The only entry point from the Assist chat to deterministic native tasks.
// A proposal never takes commands from the conversational model, and a prepared
// object is kept only in the current DOM session, not a local storage or chat log.
import {assistWorkspaceCopy} from '../i18n/assist-workspace-copy.js';
import {accountContextKey} from '../core/account-context.js';
import {releaseReady} from '../core/release-readiness.js';
import {backend} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {state} from '../core/state.js';
import {usageWorkspaceContext,openUsageWorkspaceModule} from './personal-navigation.js';
import {clubWorkflows,availableClubWorkflows,executeClubWorkflow} from '../core/assist-club-workflows.js';
import {clubWorkflowCopy} from '../i18n/assist-club-workflows-copy.js';
import {brandWorkflows,brandWorkflowScope,executeBrandWorkflow,cancelBrandWorkflow} from '../core/assist-brand-workflows.js';
import {brandAssistCopy} from '../i18n/assist-brand-workflows-copy.js';
import {personalWorkflows,personalWorkflowContext,assistPersonalCopy} from '../core/assist-personal-workflows.js';
import {federationEventWorkflows,federationEventScope,executeFederationCompetitionDraft,federationEventWorkflowCopy,openFederationEventWorkflowForm,federationCompetitionOptions} from '../core/assist-federation-event-workflows.js';
const UUID=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const source=(locale,isCurrent)=>({session:state.session,workspace:usageWorkspaceContext(),tenantRef:state.session?.club_id?`club:${state.session.club_id}`:usageWorkspaceContext()?.profileId?`profile:${usageWorkspaceContext().profileId}`:null,locale,isCurrent,assertCurrent:isCurrent,repos,backend,releaseReady,readRpc:(name,args)=>backend.globalReadRpc(name,args),writeRpc:(name,args)=>backend.globalWriteRpc(name,args)});
const scopeKey=ctx=>JSON.stringify([accountContextKey(ctx.session),ctx.tenantRef,ctx.workspace?.type,ctx.workspace?.verified,ctx.workspace?.modules]);
const isClub=spec=>clubWorkflows.includes(spec),isBrand=spec=>brandWorkflows.includes(spec),isPersonal=spec=>personalWorkflows.includes(spec);
function matches(spec,ctx){
 if(!ctx.session?.id||ctx.session.support_mode||ctx.session.platform_legal_required||ctx.session.birth_date_required||['platform-admin','owner-support'].includes(ctx.session.scope))return false;
 if(isClub(spec))return availableClubWorkflows(ctx).includes(spec);
 if(isBrand(spec))return Boolean(brandWorkflowScope(ctx.session,ctx.workspace,ctx.tenantRef,spec.contexts));
 if(isPersonal(spec)){const c=personalWorkflowContext(ctx);return Boolean(c&&spec.contexts.includes(c.kind)&&spec.roles.includes(c.role));}
 const scope=federationEventScope(ctx);return Boolean(scope&&spec.contexts.includes(scope.type)&&spec.roles.includes(scope.role));
}
function label(spec,key,locale){return (isClub(spec)?clubWorkflowCopy(key,locale):isBrand(spec)?brandAssistCopy(key,locale):isPersonal(spec)?assistPersonalCopy(key,locale):federationEventWorkflowCopy(key,locale))||key;}
function element(tag,text='',className=''){const e=document.createElement(tag);e.className=className;if(text)e.textContent=text;return e;}
function action(text,cls='btn btn-ghost'){const e=element('button',text,cls);e.type='button';return e;}
function makeFields(spec,locale,current){
 const inputs=[],box=element('div','','kx-assist-task-fields');
 for(const field of spec.fields||[]){
  const row=element('label'),name=label(spec,field.labelKey,locale),title=element('span',name+(field.required?' *':''));row.append(title);let input,get;
  if(field.type==='weekdays'){
   const check=element('div','','kx-assist-days'),items=[];for(let i=1;i<=7;i++){const item=element('label'),c=element('input');c.type='checkbox';item.append(c,element('span',clubWorkflowCopy('day'+i,locale)));check.append(item);items.push(c);}row.append(check);get=()=>items.flatMap((c,i)=>c.checked?[i+1]:[]);inputs.push({field,get});box.append(row);continue;
  }
  if(field.type==='entity'){input=element('select');input.disabled=true;const item=element('option');item.value='';input.append(item);void federationCompetitionOptions(source(locale,current)).then(rows=>{if(!current()||!input.isConnected)return;for(const row of rows){const opt=element('option',row.label);opt.value=row.id;input.append(opt);}input.disabled=false;}).catch(()=>{});}
  else if(['choice','select'].includes(field.type)&&Array.isArray(field.options)){input=element('select');const empty=element('option');empty.value='';input.append(empty);for(const option of field.options){const val=typeof option==='object'?option.value:option;const item=element('option',label(spec,typeof option==='object'?option.labelKey:String(val),locale)||String(val));item.value=val;input.append(item);}}
  else if(['textarea','json'].includes(field.type)){input=element('textarea');input.rows=4;input.maxLength=field.max||4000;}
  else {input=element('input');input.type=['date','time','integer','number'].includes(field.type)?(['integer','number'].includes(field.type)?'number':field.type):'text';if(field.type==='decimal')input.inputMode='decimal';if(field.type==='uuid')input.maxLength=36;if(field.max!=null){if(input.type==='number')input.max=field.max;else input.maxLength=field.max;}if(field.min!=null&&input.type==='number')input.min=field.min;}
  input.required=Boolean(field.required);get=()=>{if(!input.value)return undefined;if(input.type==='number')return Number(input.value);if(field.type==='json')return JSON.parse(input.value);return input.value;};
  row.append(input);box.append(row);inputs.push({field,get});
 }
 return {box,values:()=>Object.fromEntries(inputs.map(x=>[x.field.key,x.get()]).filter(([,v])=>v!==undefined))};
}
// All DTO values are rendered as text nodes, never HTML. Never display raw IDs
// or internal context keys from the stored normalized operation.
function renderValue(parent,value,spec,locale,depth=0){
 if(depth>4||value==null)return;
 if(Array.isArray(value)){for(const item of value.slice(0,200)){const row=element('div','','kx-assist-preview-row');renderValue(row,item,spec,locale,depth+1);parent.append(row);}return;}
 if(typeof value==='object'){
  if(Object.hasOwn(value,'value')&&(Object.hasOwn(value,'label')||Object.hasOwn(value,'key'))){if(!UUID.test(String(value.value)))parent.append(element('strong',value.label||label(spec,value.key,locale)),element('p',isPersonal(spec)?assistPersonalCopy(value.value,locale)||String(value.value):String(value.value)));return;}
  for(const [key,val] of Object.entries(value)){if(/(^id$|id$|^scope|^tenant|^context|^actor|token|password|secret|normalized|^route$|^kind$)/i.test(key)||val==null||UUID.test(String(val)))continue;const row=element('div','','kx-assist-preview-row');row.append(element('strong',label(spec,key,locale)));renderValue(row,val,spec,locale,depth+1);parent.append(row);}return;
 }
 if(['number','string','boolean'].includes(typeof value)&&!UUID.test(String(value))){parent.append(element('p',String(value)));}
}
export function workspaceTaskAvailable(locale='es'){const ctx=source(locale,()=>false);return [...clubWorkflows,...brandWorkflows,...federationEventWorkflows,...personalWorkflows].some(spec=>matches(spec,ctx));}
export function workspaceTaskIdAvailable(id,locale='es'){const ctx=source(locale,()=>false);return [...clubWorkflows,...brandWorkflows,...federationEventWorkflows,...personalWorkflows].some(spec=>spec.id===id&&matches(spec,ctx));}
export function workspaceTaskSuggestion(question,locale='es'){const ctx=source(locale,()=>false);const entries=[...clubWorkflows,...brandWorkflows,...federationEventWorkflows,...personalWorkflows].filter(s=>matches(s,ctx));return suggestAssistWorkflow(question,entries.map(spec=>({id:spec.id,label:label(spec,spec.labelKey,locale)})));}
export function mountWorkspaceTasks({target,results,locale,isCurrent,onTab,close,clubRoutes,onOpenNative=null,enabled=true}){
 const C=k=>assistWorkspaceCopy(k,locale);let generation=0,prepared=null,chosen=null,active=true;
 const base=source(locale,()=>false),key=scopeKey(base),live=()=>active&&target.isConnected&&isCurrent()&&scopeKey(source(locale,()=>false))===key;
 const entries=enabled?[...clubWorkflows,...brandWorkflows,...federationEventWorkflows,...personalWorkflows].filter(s=>matches(s,base)):[];
 const picker=element('select'),caption=element('label',C('choose'));caption.append(picker);const blank=element('option',C('choose'));blank.value='';picker.append(blank);for(const spec of entries){const opt=element('option',label(spec,spec.labelKey,locale));opt.value=spec.id;picker.append(opt);}
 const body=element('div'),status=element('p');status.setAttribute('role','status');target.replaceChildren(element('h3',C('tasks')),element('p',C('tasksIntro')),entries.length?caption:element('p',C('taskEmpty')),body,status);
 const outcome=element('p',C('resultsEmpty')),preview=element('div','','kx-assist-preview');results.replaceChildren(element('h3',C('results')),outcome,preview);
 function discard(){generation++;results.hidden=true;if(prepared&&chosen&&isBrand(chosen))cancelBrandWorkflow(prepared);prepared=null;preview.replaceChildren();outcome.textContent=C('resultsEmpty');}
 function select(){discard();chosen=entries.find(x=>x.id===picker.value)||null;body.replaceChildren();status.textContent='';if(!chosen)return;const spec=chosen,form=element('form','','kx-assist-task-form'),{box,values}=makeFields(spec,locale,()=>live()&&chosen===spec),button=action(C('prepare'),'btn btn-primary');button.type='submit';form.append(element('h4',label(spec,spec.labelKey,locale)),box,button);body.append(form);form.addEventListener('input',()=>{discard();button.disabled=false;status.textContent='';});
  form.onsubmit=async e=>{e.preventDefault();if(!live()||!form.reportValidity())return;discard();const gen=generation;const current=()=>live()&&gen===generation&&chosen===spec;button.disabled=true;status.textContent=C('working');try{
    const ctx=source(locale,current);ctx.fields=values();if(!matches(spec,ctx))throw Error('scope');const p=await spec.prepare(ctx);if(!current()||!p||p.actionId!==spec.id&&!(p.actionId===null&&(p.readOnly===true||p.formOnly===true)))return;
    prepared=p;results.hidden=false;outcome.textContent=C('preview');status.textContent='';preview.replaceChildren(element('h4',label(spec,spec.labelKey,locale)));if(p.hint)preview.append(element('p',p.hint));renderValue(preview,p.preview,spec,locale);preview.append(element('small',C('localOnly')));const controls=element('div','','row-actions'),cancel=action(C('cancel'));controls.append(cancel);preview.append(controls);cancel.onclick=()=>{discard();onTab('tasks');};
    const direct=(isClub(spec)&&spec.mode==='draft')||(isBrand(spec)&&spec.mutation===true)||spec.id==='federation.competition.draft'&&!p.formOnly;
    const handoff=spec.mode==='form'||p.formOnly===true||p.preview?.kind==='handoff';
    if(direct||handoff){const confirm=action(C(direct?'confirm':'openForm'),'btn btn-primary');controls.prepend(confirm);confirm.onclick=async()=>{
      if(!current()||prepared!==p||direct&&!window.confirm(C('confirm'))||!current())return;prepared=null;confirm.disabled=true;cancel.disabled=true;picker.disabled=true;form.querySelectorAll('input,textarea,select,button').forEach(e=>e.disabled=true);outcome.textContent=C('working');const runtime=source(locale,current);let oneUse=false;
      try{if(direct){let result;if(isClub(spec))result=await executeClubWorkflow({prepared:p,getCurrent:()=>source(locale,current),assertConfirmed:d=>d===p&&current()&&!oneUse&&(oneUse=true),assertCurrent:current,repos});else if(isBrand(spec))result=await executeBrandWorkflow(p,{...runtime,confirmed:true});else{const requestId=crypto.randomUUID();result=await executeFederationCompetitionDraft({ctx:runtime,prepared:p,requestId,consumeConfirmation:proof=>{if(oneUse||!current()||proof?.requestId!==requestId||proof?.actionId!==p.actionId||JSON.stringify(proof.scope)!==JSON.stringify(p.scope)||JSON.stringify(proof.normalized)!==JSON.stringify(p.normalized))return false;oneUse=true;return true;}});}if(!current())return;if(!(result?.ok===true||result?.status==='saved'||result?.verified===true))throw Error('unconfirmed');outcome.textContent=C('completed');}
      else{if(typeof onOpenNative==='function'&&await onOpenNative(spec.id)===true){if(current())outcome.textContent=C('opened');return;}const route=p.route||p.normalized?.route||spec.route;if(!isClub(spec)&&!isBrand(spec)&&!isPersonal(spec)&&p.formOnly){await openFederationEventWorkflowForm({ctx:runtime,workflowId:spec.id,prepared:p,navigate:async targetRoute=>{if(!current())throw Error('scope');if(runtime.session.club_id&&clubRoutes().includes(targetRoute)){const app=await import('../app.js');return app.navigateAssistTask(targetRoute,null,null,current);}if(runtime.workspace?.profileId&&targetRoute==='my-events'){const m=await import('../modules/kombax-events.js');if(!current())throw Error('scope');return m.renderMyEventsCenter();}if(runtime.workspace?.modules?.includes(targetRoute))return openUsageWorkspaceModule(targetRoute);throw Error('route');}});}else if(runtime.session.club_id){if(!clubRoutes().includes(route))throw Error('route');const app=await import('../app.js');if(!current())return;const opened=await app.navigateAssistTask(route,p.entry,p.nextEntry,current);if(!opened)throw Error('route');}else if(runtime.workspace?.profileId){if(!current())throw Error('route');if(route==='identity_profile'){const b=document.querySelector('.kx-personal-sidebar [data-module="identity_profile"]');if(!b||b.disabled)throw Error('route');close();b.click();}else {if(!(runtime.workspace.modules||[]).includes(route))throw Error('route');close();await openUsageWorkspaceModule(route);}}else if(['profile','showcase','events'].includes(route)){close();window.dispatchEvent(new CustomEvent('kx-personal-navigate',{detail:{target:route}}));}else throw Error('route');if(current())outcome.textContent=C('opened');}}
      catch{if(current())outcome.textContent=C('unavailable');}finally{if(current()){picker.disabled=false;form.querySelectorAll('input,textarea,select,button').forEach(e=>e.disabled=false);controls.replaceChildren();}}
    };}
    onTab('results');
  }catch{if(current())status.textContent=C('invalid');}finally{if(current())button.disabled=false;}
  };}
 picker.onchange=select;
 const cleanup=()=>{active=false;discard();};
 cleanup.suggest=question=>{if(!live()||prepared)return false;const id=suggestAssistWorkflow(question,entries.map(spec=>({id:spec.id,label:label(spec,spec.labelKey,locale)})));if(!id)return false;picker.value=id;select();return true;};
 cleanup.selectId=id=>{if(!live()||prepared||!entries.some(spec=>spec.id===id))return false;picker.value=id;select();return true;};
 return cleanup;
}

// Conversation adapter uses the very same catalog, role checks and one-shot
// mutation primitives as the existing task UI, without rendering a picker.
export async function conversationWorkflowAdapter(id,locale,isCurrent){
 const base=source(locale,isCurrent),key=scopeKey(base),live=()=>isCurrent()&&scopeKey(source(locale,isCurrent))===key;
 const spec=[...clubWorkflows,...brandWorkflows,...federationEventWorkflows,...personalWorkflows].find(s=>s.id===id&&matches(s,base));
 if(!spec||!live())return null;
 let direct=(isClub(spec)&&spec.mode==='draft')||(isBrand(spec)&&spec.mutation===true)||spec.id==='federation.competition.draft';
 const fields=[];for(const f of spec.fields||[]){
   let options=(f.options||[]).map(o=>{const val=typeof o==='object'?o.value:o;return {value:val,label:label(spec,typeof o==='object'?o.labelKey:String(val),locale)};});
   if(f.type==='entity'){const rows=await federationCompetitionOptions(source(locale,live));if(!live())return null;options=rows.filter(r=>id!=='federation.competition.draft'||r.revision===0).map(r=>({value:r.id,label:r.label}));if(!options.length)direct=false;}
   if(f.type==='json'&&id==='federation.competition.draft'){
     const Q=k=>assistConversationCopy(k,locale);const opts=['bracket','round_robin','individual','custom'].map(v=>({value:v,label:federationCompetitionCopy(v==='round_robin'?'roundRobin':v,locale)}));
     fields.push({key:'format',type:'choice',label:Q('formatChoice'),required:true,options:opts},{key:'rings',type:'integer',label:Q('ringCount'),min:1,max:100},{key:'official_slots',type:'integer',label:Q('officialCount'),min:0,max:500},{key:'category',type:'text',label:Q('categoryLabel'),max:64});continue;
   }
   if(['json','uuid'].includes(f.type)){direct=false;continue;}
   fields.push({...f,label:label(spec,f.labelKey,locale),options});
 }
 let prepared=null,used=false;
 return {id,label:label(spec,spec.labelKey,locale),fields,direct,live,
   async prepare(values){if(!live())throw Error('scope');used=false;const safe=id==='federation.competition.draft'?{eventId:values.eventId,draft:{format:values.format,rings:values.rings??null,official_slots:values.official_slots??null,categories:values.category?[{label:values.category,min_kg:null,max_kg:null,capacity:null}]:[]}}:values;prepared=await spec.prepare({...source(locale,live),fields:safe});if(!live()||!prepared||prepared.actionId!==spec.id&&!(prepared.actionId===null&&(prepared.readOnly||prepared.formOnly)))throw Error('invalid');return prepared;},
   canExecute(p){return direct&&p===prepared&&!p.formOnly&&!p.readOnly&&!used&&live();},
   renderPreview(host,p){if(!live()||p!==prepared)return;renderValue(host,p.preview,spec,locale);},
   async execute(p,confirmed){if(!this.canExecute(p)||confirmed!==true)throw Error('confirmation');used=true;const runtime=source(locale,live);let oneUse=false;
     if(isClub(spec))return executeClubWorkflow({prepared:p,getCurrent:()=>source(locale,live),assertConfirmed:d=>d===p&&live()&&!oneUse&&(oneUse=true),assertCurrent:live,repos});
     if(isBrand(spec))return executeBrandWorkflow(p,{...runtime,confirmed:true});
     const requestId=crypto.randomUUID();return executeFederationCompetitionDraft({ctx:runtime,prepared:p,requestId,consumeConfirmation:proof=>{if(oneUse||!live()||proof?.requestId!==requestId||proof?.actionId!==p.actionId||JSON.stringify(proof.scope)!==JSON.stringify(p.scope)||JSON.stringify(proof.normalized)!==JSON.stringify(p.normalized))return false;oneUse=true;return true;}});
   },cancel(){if(prepared&&isBrand(spec))cancelBrandWorkflow(prepared);prepared=null;used=true;}
 };
}
