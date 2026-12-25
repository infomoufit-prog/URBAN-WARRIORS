const currencies=Object.freeze(['EUR','USD','GBP']);
const maxPlan=100000000000n;
const uint=value=>{if(typeof value!=='string'||!/^\d{1,30}$/.test(value))throw Error('KX_BUDGET_AMOUNT');return BigInt(value);};
const sint=value=>{if(typeof value!=='string'||!/^-?\d{1,30}$/.test(value))throw Error('KX_BUDGET_AMOUNT');return BigInt(value);};
export function budgetScope({scope,subject,year,currency}){
 const y=Number(year);
 if(!['club','federation'].includes(scope)||typeof subject!=='string'||!/^\p{ASCII_Hex_Digit}{8}-\p{ASCII_Hex_Digit}{4}-\p{ASCII_Hex_Digit}{4}-\p{ASCII_Hex_Digit}{4}-\p{ASCII_Hex_Digit}{12}$/u.test(subject)||!Number.isInteger(y)||y<2000||y>2200||!currencies.includes(currency)||(scope==='club'&&currency!=='EUR'))throw Error('KX_BUDGET_SCOPE');
 return {scope,subject,year:y,currency};
}
export function budgetMinorInput(input){
 const s=String(input??'').trim();
 if(!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(s))throw Error('KX_BUDGET_INPUT');
 const [whole,decimal='']=s.replace(',','.').split('.');
 const minor=BigInt(whole)*100n+BigInt(decimal.padEnd(2,'0'));
 if(minor>maxPlan)throw Error('KX_BUDGET_INPUT');
 return minor.toString();
}
export const budgetMajorInput=minor=>{const n=uint(minor);return (n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0');};
export function budgetProjection(expected,data){
 const e=budgetScope(expected);
 if(!data||data.scope!==e.scope||String(data.subject_id).toLowerCase()!==e.subject.toLowerCase()||data.year!==e.year||data.currency!==e.currency||data.basis!==(e.scope==='club'?'validated_cash':'manual_r120_done')||!Number.isInteger(data.revision)||data.revision<0||typeof data.can_write!=='boolean')throw Error('KX_BUDGET_RESPONSE_SCOPE');
 const i=uint(data.actual_income_minor),x=uint(data.actual_expense_minor),r=uint(data.actual_refund_minor),o=uint(data.actual_outflow_minor),b=sint(data.actual_balance_minor);
 if(o!==x+r||b!==i-o)throw Error('KX_BUDGET_RESPONSE_TOTAL');
 const names=['planned_income_minor','planned_outflow_minor','planned_balance_minor','income_deviation_minor','outflow_deviation_minor','balance_deviation_minor'];
 let plan=null;
 if(data.revision===0){if(names.some(k=>data[k]!==null))throw Error('KX_BUDGET_INVENTED_PLAN');}
 else{
  const pi=uint(data.planned_income_minor),po=uint(data.planned_outflow_minor),pb=sint(data.planned_balance_minor),di=sint(data.income_deviation_minor),doo=sint(data.outflow_deviation_minor),db=sint(data.balance_deviation_minor);
  if(pi>maxPlan||po>maxPlan||pb!==pi-po||di!==i-pi||doo!==o-po||db!==b-pb)throw Error('KX_BUDGET_RESPONSE_TOTAL');
  plan={income:pi,outflow:po,balance:pb,deviationIncome:di,deviationOutflow:doo,deviationBalance:db};
 }
 return Object.freeze({...e,revision:data.revision,canWrite:data.can_write,actual:Object.freeze({income:i,expense:x,refund:r,outflow:o,balance:b}),plan:plan?Object.freeze(plan):null});
}
export function budgetVisualRows(data){
 return [
  {key:'income',planned:data.plan?.income??null,actual:data.actual.income,deviation:data.plan?.deviationIncome??null,favorable:data.plan===null?null:data.plan.deviationIncome>=0n},
  {key:'outflow',planned:data.plan?.outflow??null,actual:data.actual.outflow,deviation:data.plan?.deviationOutflow??null,favorable:data.plan===null?null:data.plan.deviationOutflow<=0n},
  {key:'balance',planned:data.plan?.balance??null,actual:data.actual.balance,deviation:data.plan?.deviationBalance??null,favorable:data.plan===null?null:data.plan.deviationBalance>=0n}
 ];
}
export function budgetBarPercent(value,max){const n=value===null?0n:(value<0n?-value:value);return max<=0n?0:Number((n*10000n/max)>10000n?10000n:n*10000n/max)/100;}
