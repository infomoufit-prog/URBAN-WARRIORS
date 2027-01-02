import {ownerPlatformFinanceCopy as C} from '../i18n/owner-platform-finance-copy.js';
const groups={access_projection:['subjects','stripe_rows','manual_rows','other_rows'],provider_snapshot:['total','active','trialing','attention','ended','unknown_or_expired'],requests:['live','test','mode_unknown','live_open','live_completed','test_open','test_completed'],configured_plans:['live','test']};
export function validOwnerFinance(r){
 if(r?.ok!==true||r.review_only!==true||r.request_window_days!==30||r.subscription_mode_resolved!==false||r.club_private_finance_included!==false||!Number.isFinite(Date.parse(r.as_of)))return false;
 if(!r.financial_actuals||r.financial_actuals.available!==false||!['revenue_minor','invoices_total','collected_minor','reconciled_minor'].every(k=>r.financial_actuals[k]===null))return false;
 if(!Object.entries(groups).every(([g,keys])=>keys.every(k=>Number.isSafeInteger(r[g]?.[k])&&r[g][k]>=0)))return false;
 const s=r.provider_snapshot,a=r.requests;
 return (s.last_sync===null||Number.isFinite(Date.parse(s.last_sync))&&Date.parse(s.last_sync)<=Date.parse(r.as_of))&&s.active+s.trialing+s.attention+s.ended+s.unknown_or_expired===s.total&&a.live_open+a.live_completed<=a.live&&a.test_open+a.test_completed<=a.test;
}
// Export only the same allowlisted aggregate snapshot; no accounting amounts or private data.
export function ownerFinanceCSV(r){
 if(!validOwnerFinance(r))throw Error('OWNER_FINANCE_EXPORT_UNCONFIRMED');
 const rows=[['section','metric','value'],['metadata','as_of',new Date(r.as_of).toISOString()],['metadata','scope','platform_aggregates_only'],['metadata','request_window_days',r.request_window_days],['metadata','subscription_mode_resolved',false],['metadata','club_private_finance_included',false]];
 for(const [section,keys] of Object.entries(groups))for(const key of keys)rows.push([section,key,r[section][key]]);
 rows.push(['provider_snapshot','last_sync',r.provider_snapshot.last_sync===null?'':new Date(r.provider_snapshot.last_sync).toISOString()]);
 rows.push(['financial_actuals','available',false]);
 for(const key of ['revenue_minor','invoices_total','collected_minor','reconciled_minor'])rows.push(['financial_actuals',key,'']);
 return '\uFEFF'+rows.map(row=>row.map(cell=>'"'+String(cell).replace(/"/g,'""')+'"').join(',')).join('\r\n')+'\r\n';
}
export function mountOwnerPlatformFinance(slot,{valid,read,locale='es'}){
 let seq=0,dead=false,expires=0,timer=null;
 const current=()=>!dead&&slot.isConnected&&valid()&&!document.hidden;
 const label=k=>C(k,locale);
 const node=(tag,value='',className='')=>{const el=document.createElement(tag);el.textContent=value;if(className)el.className=className;return el;};
 const block=()=>{slot.replaceChildren(node('h4',label('title')),node('p',label('note'),'muted'));};
 const refreshButton=()=>{const b=node('button',label('refresh'),'btn btn-ghost');b.type='button';b.onclick=()=>load();slot.append(b);};
 const clear=()=>{seq++;expires=0;slot.replaceChildren();if(current()){block();slot.append(node('p',label('unavailable')));refreshButton();}};
 const display=r=>{
  block();
  const nf=new Intl.NumberFormat(locale);
  const number=v=>nf.format(v);
  const line=(parent,k,v)=>{const a=node('article'),d=node('div');d.append(node('strong',label(k)),node('small',String(v)));a.append(d);parent.append(a);};
  const list=(key,entries)=>{slot.append(node('h4',label(key)));const l=node('div','','kx-platform-review-list');entries.forEach(([k,v])=>line(l,k,v));slot.append(l);};
  const x=r.access_projection,s=r.provider_snapshot,a=r.requests,p=r.configured_plans;
  list('access',[['subjects',number(x.subjects)],['manual',number(x.manual_rows)],['stripe',number(x.stripe_rows)],['other',number(x.other_rows)]]);
  list('snapshot',[['total',number(s.total)],['active',number(s.active)],['trial',number(s.trialing)],['attention',number(s.attention)],['ended',number(s.ended)],['uncertain',number(s.unknown_or_expired)],['sync',s.last_sync?new Date(s.last_sync).toLocaleString(locale):label('unavailable')]]);
  list('requests',[['live',number(a.live)+' · '+label('open')+' '+number(a.live_open)+' · '+label('completed')+' '+number(a.live_completed)],['test',number(a.test)+' · '+label('open')+' '+number(a.test_open)+' · '+label('completed')+' '+number(a.test_completed)],['uncertain',number(a.mode_unknown)]]);
  list('plans',[['live',number(p.live)],['test',number(p.test)]]);
  slot.append(node('p',label('actuals'),'alert'));
  const exportSeq=seq,b=node('button',label('exportCsv'),'btn btn-ghost');b.type='button';
  b.onclick=()=>{
   if(!b.isConnected||exportSeq!==seq||!current()||!expires||Date.now()>=expires){if(exportSeq===seq&&current())clear();return;}
   let url=null,a=null;
   try{
    const csv=ownerFinanceCSV(r);
    url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a=document.createElement('a');a.href=url;a.download='kombax-finance-review-'+new Date(r.as_of).toISOString().slice(0,10)+'.csv';
    document.body.append(a);a.click();
   }catch{if(exportSeq===seq&&current()){b.disabled=true;slot.append(node('p',label('unavailable'),'alert'));}}
   finally{if(a)a.remove();if(url){const issued=url;setTimeout(()=>URL.revokeObjectURL(issued),1000);}}
  };
  slot.append(b);refreshButton();
 };
 async function load(){
  const n=++seq;expires=0;if(!current()){slot.replaceChildren();return;}block();slot.append(node('p',label('loading')));
  const start=Date.now();
  try{const r=await read();if(n!==seq||!current())return;if(!validOwnerFinance(r)||Date.now()-start>=30000)throw Error('unconfirmed');expires=start+30000;display(r);}
  catch{if(n===seq&&current()){block();slot.append(node('p',label('denied'),'alert'));refreshButton();}}
 }
 const onVisibility=()=>{clear();if(current())void load();};
 document.addEventListener('visibilitychange',onVisibility);window.addEventListener('focus',onVisibility);
 const dispose=()=>{if(dead)return;dead=true;seq++;clearInterval(timer);document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('focus',onVisibility);slot.replaceChildren();};
 timer=setInterval(()=>{if(!slot.isConnected||!valid())dispose();else if(document.hidden||expires&&Date.now()>=expires)clear();},1000);
 void load();
 return {dispose};
}
