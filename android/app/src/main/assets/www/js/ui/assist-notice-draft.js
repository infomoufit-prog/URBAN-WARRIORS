import {createAssistNoticeDraft,noticeImageAllowed} from '../core/assist-notice-draft.js';
import {noticeDraftCopy} from '../i18n/assist-notice-draft-copy.js';
import {clubWorkflowCopy} from '../i18n/assist-club-workflows-copy.js';
export function mountAssistNoticeDraft(host,{getContext,isCurrent,locale='es',fields={},file=null,onSaved,onCancel,beforeConfirm=async()=>true,transportFactory,release}={}){
 const L=k=>noticeDraftCopy(k,locale),C=k=>clubWorkflowCopy(k,locale);
 let disposed=false,busy=false,objectUrl='',preview=null,attached=file,values={type:'noticia',title:'',body:'',audience:'todos',...fields};
 const live=()=>!disposed&&host.isConnected&&isCurrent?.()===true;
 const element=(tag,text='',attrs={})=>{const el=document.createElement(tag);el.textContent=text;for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el};
 const button=(key,fn)=>{const b=element('button',L(key),{type:'button',class:'btn btn-ghost'});b.onclick=fn;return b};
 const clean=()=>{if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl='';};
 const stop=()=>{disposed=true;controller?.cancel();clean();host.replaceChildren();};
 let controller;
 try{controller=createAssistNoticeDraft({getContext,isCurrent:live,transportFactory,release})}catch{host.append(element('p',L('blocked'),{role:'status'}));return {dispose:stop,consume:async()=>false};}
 function draw(editing=false){
  if(!live()||busy)return;clean();host.replaceChildren();const status=element('p',editing?L('edit'):L('review'),{role:'status'});host.append(status);
  if(editing){
   for(const [key,max] of [['title',160],['body',4000]]){
    const l=element('label',C(key)),input=element(key==='body'?'textarea':'input','',{maxlength:String(max)});input.value=values[key];input.oninput=()=>{values[key]=input.value};l.append(input);host.append(l);
   }
   const l=element('label',C('audience')),select=element('select');for(const opt of ['todos','familias','monitores']){const o=element('option',C(opt),{value:opt});o.selected=opt===values.audience;select.append(o)}select.onchange=()=>values.audience=select.value;l.append(select);host.append(l);
   host.append(button('review',()=>draw()));return;
  }
  try{preview=controller.prepare(values,attached)}catch{status.textContent=L('invalid');draw(true);return;}
  for(const [key,value] of [['title',values.title],['body',values.body],['audience',C(values.audience)]])host.append(element('p',C(key)+': '+value));
  const l=element('label',L('attach')),input=element('input','',{type:'file',accept:'image/jpeg,image/png,image/webp,image/gif'});input.onchange=()=>{if(!live()||busy)return;const f=input.files?.[0];if(!noticeImageAllowed(f)){status.textContent=L('invalid');return}attached=f;draw()};l.append(input);host.append(l);
  let consent=null;
  if(attached){
   const img=element('img','',{alt:attached.name});objectUrl=URL.createObjectURL(attached);img.src=objectUrl;img.style.maxWidth='100%';img.style.maxHeight='180px';host.append(img,element('p',L('local')));
   const label=element('label'),check=element('input','',{type:'checkbox'});consent=check;label.append(check,document.createTextNode(L('publicAsset')));host.append(label);
  }
  const save=button('confirm',async()=>{if(!live()||busy||consent&&!consent.checked)return;busy=true;for(const control of host.querySelectorAll('button,input,textarea,select'))control.disabled=true;
   try{if(!await beforeConfirm()||!live())throw Error('KX_ASSIST_NOTICE_SCOPE');const result=await controller.confirm(preview,{confirmed:true,publicAssetConfirmed:consent?.checked===true});if(live()){clean();host.replaceChildren(element('p',L('saved'),{role:'status'}));onSaved?.(result);}}
   catch{if(live()){clean();host.replaceChildren(element('p',L('unverified'),{role:'status'}));}}finally{busy=false;}
  });save.className='btn btn-primary';if(consent){save.disabled=true;consent.onchange=()=>save.disabled=!consent.checked}
  host.append(save,button('edit',()=>{controller.edit();draw(true)}),button('cancel',()=>{controller.cancel();clean();host.replaceChildren(element('p',L('cancelled'),{role:'status'}));onCancel?.()}));
 }
 draw(!values.title||!values.body);
 return {dispose:stop,attach(f){if(!live()||busy||!noticeImageAllowed(f))return false;attached=f;draw();return true;},consume:async()=>false};
}
