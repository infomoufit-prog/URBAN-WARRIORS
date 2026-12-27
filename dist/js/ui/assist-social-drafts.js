import {createEditorialDraftController} from '../core/assist-social-drafts.js';
import {noticeImageAllowed} from '../core/assist-notice-draft.js';
import {noticeDraftCopy} from '../i18n/assist-notice-draft-copy.js';
import {socialDraftCopy} from '../i18n/assist-social-drafts-copy.js';
import {clubWorkflowCopy} from '../i18n/assist-club-workflows-copy.js';
export function mountAssistEditorialDraft(host,{kind='social',mode='create',body='',file=null,getContext,isCurrent,locale='es',onSaved,onCancel,beforeConfirm=async()=>true,transportFactory,enabled}={}){
 const L=k=>socialDraftCopy(k,locale),N=k=>noticeDraftCopy(k,locale),C=k=>clubWorkflowCopy(k,locale);
 let disposed=false,busy=false,url='',selected=null,fields={body},preview=null,attached=noticeImageAllowed(file)?file:null;
 const live=()=>!disposed&&host.isConnected&&isCurrent?.()===true;
 const el=(tag,text='',attrs={})=>{const x=document.createElement(tag);x.textContent=text;for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x};
 const btn=(text,fn)=>{const x=el('button',text,{type:'button',class:'btn btn-ghost'});x.onclick=fn;return x};
 const clear=()=>{if(url)URL.revokeObjectURL(url);url='';host.replaceChildren()};
 let controller;
 const dispose=()=>{disposed=true;controller?.cancel();clear();};
 const error=()=>{if(live()){clear();host.append(el('p',L('unavailable'),{role:'status'}));}};
 try{controller=createEditorialDraftController({kind,getContext,isCurrent:live,transportFactory,enabled})}catch{error();return {dispose,consume:async()=>false};}
 function localPhoto(){
  if(kind!=='social')return;
  const input=el('input','',{type:'file',accept:'image/jpeg,image/png,image/webp,image/gif'}),label=el('label',N('attach'));input.onchange=()=>{const f=input.files?.[0];if(live()&&!busy&&noticeImageAllowed(f)){attached=f;drawPreview()}};label.append(input);host.append(label);
  if(attached){const img=el('img','',{alt:attached.name});url=URL.createObjectURL(attached);img.src=url;img.style.maxWidth='100%';img.style.maxHeight='180px';host.append(img,el('p',L('photo')));}
 }
 function drawEdit(){
  if(!live()||busy)return;clear();
  for(const key of kind==='notice'?['title','body']:['body']){
   const label=el('label',key==='body'?L('editText'):C('title')),input=el(key==='body'?'textarea':'input','',{maxlength:key==='body'?'4000':'160'});input.value=fields[key]||'';input.oninput=()=>fields[key]=input.value;label.append(input);host.append(label);
  }
  if(kind==='notice'){const label=el('label',C('audience')),select=el('select');for(const opt of ['todos','familias','monitores']){const o=el('option',C(opt),{value:opt});o.selected=fields.audience===opt;select.append(o)}select.onchange=()=>fields.audience=select.value;label.append(select);host.append(label)}
  host.append(btn(N('review'),drawPreview),btn(N('cancel'),cancel));
 }
 function cancel(){controller.cancel();clear();host.append(el('p',N('cancelled')));onCancel?.();}
 function drawPreview(){
  if(!live()||busy)return;clear();
  try{preview=controller.prepare(fields,selected)}catch{drawEdit();return;}
  host.append(el('p',N('review')),el('p',fields.body));if(kind==='notice')host.append(el('p',fields.title),el('p',C(fields.audience)));
  localPhoto();const save=btn(N('confirm'),async()=>{if(!live()||busy)return;busy=true;for(const x of host.querySelectorAll('button,input,textarea,select'))x.disabled=true;
   try{if(!await beforeConfirm()||!live())throw Error('KX_ASSIST_DRAFT_SCOPE');const result=await controller.confirm(preview,true);if(live()){clear();host.append(el('p',L('saved'),{role:'status'}));if(attached)host.append(el('p',L('notSaved')));onSaved?.(result);}}
   catch{error()}finally{busy=false;}
  });save.className='btn btn-primary';host.append(save,btn(L('edit'),drawEdit),btn(N('cancel'),cancel));
 }
 async function list(){
  if(!live()||busy)return;clear();busy=true;
  try{const records=await controller.list();if(!live())return;host.append(el('p',records.length?L('select'):L('none')));
   for(const r of records){const text=kind==='notice'?r.titulo:r.body;host.append(btn(text.slice(0,100),()=>{if(!live()||busy)return;selected=r;fields=kind==='notice'?{title:r.titulo,body:r.cuerpo,audience:r.audiencia}:{body:r.body};drawEdit()}));}
   host.append(btn(N('cancel'),cancel));
  }catch{error()}finally{busy=false;}
 }
 if(kind==='notice'||mode==='edit'||mode==='list')void list();else if(body.trim())drawPreview();else drawEdit();
 return {dispose,attach(f){if(kind!=='social'||!live()||busy||!noticeImageAllowed(f))return false;attached=f;drawPreview();return true;},consume:async(text)=>{if(!live()||busy||selected)return false;if(typeof text==='string'&&text.trim()&&mode==='create'){fields.body=text;drawPreview();return true;}return false;}};
}
