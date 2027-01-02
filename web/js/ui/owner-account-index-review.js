import {ownerAccountIndexCopy as C} from '../i18n/owner-account-index-copy.js';
import {ownerMediaCredentialsCopy as MC} from '../i18n/owner-media-credentials-copy.js';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function validOwnerAccountIndex(r,page){
 return r?.ok===true&&r.review_only===true&&r.page===page&&r.page_size===20&&Number.isSafeInteger(r.total)&&r.total>=0&&Array.isArray(r.rows)&&r.rows.length<=20&&r.rows.length===Math.min(20,Math.max(0,r.total-(page-1)*20))&&r.rows.every(x=>x&&uuid.test(x.id)&&x.entidad_tipo==='cuenta'&&typeof x.nombre==='string'&&!x.nombre.includes('@')&&x.referencia==='••••'+x.id.slice(-6)&&['activa','suspendida'].includes(x.estado))&&new Set(r.rows.map(x=>x.id)).size===r.rows.length;
}
export function mountOwnerAccountIndex(section,{valid,owner,read,onOpen,onCredentials=null,onSelectionCleared=()=>{},locale='es'}){
 const target=section.querySelector('[data-owner-account-results]'),pager=section.querySelector('[data-owner-account-pages]'),input=section.querySelector('[data-owner-account-query]'),button=section.querySelector('[data-owner-account-search]');
 if(!target||!pager||!input||!button)return {dispose(){}};
 let seq=0,dead=false,expires=0,timer=null,query='',page=1;
 const current=()=>!dead&&section.isConnected&&valid()&&!document.hidden;
 const label=k=>C(k,locale);
 const el=(tag,text='',cls='')=>{const d=document.createElement(tag);d.textContent=text;if(cls)d.className=cls;return d;};
 const notice=(key)=>{target.replaceChildren(el('p',label(key),'muted'));pager.replaceChildren();};
 const clear=()=>{seq++;expires=0;target.replaceChildren();pager.replaceChildren();input.value='';query='';page=1;};
 const enabled=()=>current()&&owner();
 const buttonNode=(txt,fn,disabled=false)=>{const b=el('button',txt,'btn btn-ghost btn-sm');b.type='button';b.disabled=disabled;b.onclick=fn;return b;};
 const render=(r,n)=>{
  if(!enabled()||n!==seq)return;
  target.replaceChildren();pager.replaceChildren();
  if(!r.rows.length)target.append(el('p',label('empty'),'muted'));
  else{const list=el('div','','kx-platform-review-list');for(const row of r.rows){
    const a=el('article'),d=el('div');d.append(el('strong',row.nombre),el('small',label(row.estado==='activa'?'active':'suspended')+' · '+row.referencia));const exact=()=>enabled()&&n===seq&&Date.now()<expires,subject=Object.freeze({id:row.id,entidad_tipo:'cuenta',nombre:row.nombre}),actions=el('div','','row-actions');a.append(d,actions);actions.append(buttonNode(label('select'),()=>{if(exact()){onSelectionCleared();onOpen(subject,exact);}}));if(typeof onCredentials==='function')actions.append(buttonNode(MC('title',locale),()=>{if(exact()){onSelectionCleared();onCredentials(subject,exact);}}));list.append(a);
   }target.append(list);}
  const totalPages=Math.max(1,Math.ceil(r.total/20));pager.append(buttonNode(label('previous'),()=>{if(enabled()&&n===seq&&page>1)void load(--page);},page===1),el('span',label('page')+' '+page+' '+label('of')+' '+totalPages+' · '+label('total')+' '+r.total),buttonNode(label('next'),()=>{if(enabled()&&n===seq&&page<totalPages)void load(++page);},page>=totalPages||page>=1000));
 };
 async function load(p=1){
  const n=++seq;expires=0;if(!current())return;onSelectionCleared();if(!owner()){notice('denied');return;}notice('loading');
  const start=Date.now();try{const r=await read(query,p);if(!enabled()||n!==seq)return;if(!validOwnerAccountIndex(r,p)||Date.now()-start>=30000)throw Error('unconfirmed');const last=Math.max(1,Math.ceil(r.total/20));if(p>last){await load(last);return;}page=p;expires=start+30000;render(r,n);}catch{if(enabled()&&n===seq)notice('unavailable');}
 }
 const submit=()=>{if(!enabled())return;query=input.value.trim().slice(0,180);page=1;void load(page);};
 const enter=e=>{if(e.key==='Enter'){e.preventDefault();submit();}};
 const inputChanged=()=>{onSelectionCleared();seq++;expires=0;notice('hint');};
 const visibility=()=>{onSelectionCleared();clear();if(current()){if(owner())notice('hint');else notice('denied');}};
 const dispose=()=>{if(dead)return;dead=true;onSelectionCleared();clear();clearInterval(timer);button.removeEventListener('click',submit);input.removeEventListener('keydown',enter);input.removeEventListener('input',inputChanged);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('blur',visibility);};
 input.maxLength=180;button.disabled=!owner();input.disabled=!owner();button.addEventListener('click',submit);input.addEventListener('keydown',enter);input.addEventListener('input',inputChanged);document.addEventListener('visibilitychange',visibility);window.addEventListener('blur',visibility);
 timer=setInterval(()=>{if(!section.isConnected||!valid())dispose();else if(document.hidden||expires&&Date.now()>=expires){clear();if(current())notice('hint');}},1000);
 // No lookup for delegated administrative role, explicitly explain access constraint.
 if(current()&&owner())void load();else if(current())notice('denied');
 return {dispose};
}
