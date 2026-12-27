import {chargeReadScope,readAssistCharges} from '../core/assist-charge-read.js';
import {sameAssistScope} from '../core/assist-grounded.js';
import {chargeCopy,chargeStatus} from '../i18n/assist-charge-read-copy.js';
import {accountContextChanged} from '../core/account-context.js';
import {workspaceIdentityChanged} from './personal-navigation.js';
export function mountAssistChargeRead(target,{intent,tenantRef,isCurrent=()=>true,locale='es',sessionSource,backend,conversation=true}){
 const c=key=>chargeCopy(key,locale),section=document.createElement('section');section.className='card kx-assist-charge-read';target.append(section);
 const scope=chargeReadScope(sessionSource(),tenantRef);
 const append=(parent,tag,text)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
 let disposed=false,running=false,watchdog;
 const valid=()=>!disposed&&section.isConnected&&isCurrent()===true&&sameAssistScope(scope,chargeReadScope(sessionSource(),tenantRef));
 const dispose=()=>{disposed=true;clearInterval(watchdog);window.removeEventListener(accountContextChanged,revoke);window.removeEventListener(workspaceIdentityChanged,revoke);section.replaceChildren();};
 const revoke=()=>{dispose();section.textContent=c('denied');};
 if(!scope||!valid()){revoke();return dispose;}
 window.addEventListener(accountContextChanged,revoke);window.addEventListener(workspaceIdentityChanged,revoke);watchdog=setInterval(()=>{if(!valid())revoke();},250);
 append(section,'h4',c('title'));append(section,'p',c('source'));append(section,'small',c('limit'));
 const form=document.createElement('form');section.append(form);
 const field=(key,type,value)=>{const l=append(form,'label',c(key));const input=document.createElement('input');input.type=type;input.value=value??'';l.append(input);return input;};
 const member=field('member','text',intent.member);member.maxLength=120;
 const ref=field('ref','text',intent.reference);ref.maxLength=40;
 const year=field('year','number',intent.year);year.min=2000;year.max=2099;
 const select=(key,options,value)=>{const l=append(form,'label',c(key));const s=document.createElement('select');for(const opt of options){const o=append(s,'option',c(opt));o.value=opt;}s.value=value;l.append(s);return s;};
 const kind=select('kind',['all','quota','oneoff'],intent.kind),order=select('order',['oldest','latest'],intent.order);
 const button=append(form,'button',c('search'));button.type='submit';button.className='btn btn-primary btn-sm';
 const status=append(section,'p','');status.setAttribute('role','status');const results=append(section,'div','');
 const run=async()=>{if(running||!valid())return;running=true;button.disabled=true;results.replaceChildren();status.textContent=c('waiting');
  try{const y=year.value.trim(),r=await readAssistCharges({backend,sessionSource,tenantRef,assertCurrent:valid,member:member.value,reference:ref.value,year:y?Number(y):null,kind:kind.value,order:order.value,limit:intent.limit});
   if(!valid())return;
   if(r.status!=='ok'){status.textContent=c(r.status==='member_ambiguous'?'ambiguous':'missing');return;}
   status.textContent=r.total?c('shown')+': '+r.rows.length+' / '+r.total:c('zero');
   const currency=new Intl.NumberFormat(locale,{style:'currency',currency:'EUR'}),date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'});
   append(results,'p',c('year')+': '+(r.year??c('all'))+' · '+c(r.kind)+' · '+c(r.order)+' · Europe/Madrid');
   for(const row of r.rows){const article=append(results,'article','');const title=append(article,'strong',row.concept);title.dataset.userContent='true';append(article,'p',currency.format(row.amount_minor/100)+' · '+chargeStatus(row.state,locale)+(row.demo?' · '+c('demo'):''));append(article,'small',c(row.kind)+' · '+c('date')+': '+date.format(new Date(row.created_at)));const refText=append(article,'p',c('reference')+': '+row.reference);refText.style.overflowWrap='anywhere';}
  }catch{if(valid())status.textContent=c('failed');}finally{running=false;if(valid())button.disabled=false;}
 };
 form.addEventListener('submit',e=>{e.preventDefault();void run();});
 if(intent.needsInput)status.textContent=c('clarify');else {if(conversation)form.hidden=true;void run();}
 return dispose;
}
