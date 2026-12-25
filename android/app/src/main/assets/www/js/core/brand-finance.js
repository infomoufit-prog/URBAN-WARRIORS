const currencies=['EUR','USD','GBP'],kinds=['income','expense','refund'],states=['done','cancelled'];
const cents=value=>{const s=String(value??'');if(!/^\d{1,30}$/.test(s))throw Error('KX_BRAND_AMOUNT_INVALID');return BigInt(s);};
export function brandFinanceMinor(value){return cents(value);}
export function brandFinanceFormat(value,currency,locale=undefined){
 if(!currencies.includes(currency))throw Error('KX_BRAND_CURRENCY');
 let n=typeof value==='bigint'?value:cents(value);const negative=n<0n;if(negative)n=-n;
 const formatter=new Intl.NumberFormat(locale,{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:'always'});
 const pieces=formatter.formatToParts(n/100n);let out=pieces.map(p=>p.type==='fraction'?String(n%100n).padStart(2,'0'):p.value).join('');
 return negative?'−'+out:out;
}
export function brandFinanceFilters(value={}){
 const x={};for(const key of ['date_from','date_to']){const raw=String(value[key]||'');if(raw){if(!/^\d{4}-\d{2}-\d{2}$/.test(raw)||!Number.isFinite(Date.parse(raw))||new Date(raw).toISOString().slice(0,10)!==raw)throw Error('KX_BRAND_DATE');x[key]=raw;}}
 if(x.date_from&&x.date_to&&x.date_from>x.date_to)throw Error('KX_BRAND_DATE');
 for(const [key,allowed] of [['kind',kinds],['state',states],['currency',currencies]]){if(value[key]){if(!allowed.includes(value[key]))throw Error('KX_BRAND_FILTER');x[key]=value[key];}}
 for(const [key,limit] of [['category',80],['query',120]]){if(value[key])x[key]=String(value[key]).trim().slice(0,limit);}
 if(value.campaign_id)x.campaign_id=String(value.campaign_id);
 return x;
}
export function brandFinanceProjection(profileId,data,profileType='marca'){
 if(String(data?.profile_id)!==String(profileId)||data?.profile_type!==profileType||!['marca','federacion'].includes(profileType)||data?.source!=='manual_r120'||!Array.isArray(data?.rows)||!Array.isArray(data?.totals)||!Array.isArray(data?.campaigns)||!Array.isArray(data?.categories))throw Error('KX_BRAND_FINANCE_SCOPE');
 if(!Number.isSafeInteger(data.total)||data.total<0||!Number.isSafeInteger(data.offset)||!Number.isSafeInteger(data.limit))throw Error('KX_BRAND_FINANCE_PAGE');
 const rows=data.rows.map(r=>{if(!r.id||String(r.profile_id)!==String(profileId)||!kinds.includes(r.kind)||!states.includes(r.state)||!currencies.includes(r.currency))throw Error('KX_BRAND_FINANCE_SCOPE');cents(r.amount_minor);return r;});
 const totals=data.totals.map(t=>{if(!currencies.includes(t.currency))throw Error('KX_BRAND_CURRENCY');const income=cents(t.income_minor),expense=cents(t.expense_minor),refund=cents(t.refund_minor);return {...t,balance_minor:(income-expense-refund).toString()};});
 const allowedCurrencies=new Set(totals.map(t=>t.currency));
 const monthly=Array.isArray(data.monthly)?data.monthly.map(r=>{if(!allowedCurrencies.has(r.currency)||!/^\d{4}-\d{2}$/.test(r.month))throw Error('KX_ORG_FINANCE_CHART');const i=cents(r.income_minor),e=cents(r.expense_minor),f=cents(r.refund_minor);return {...r,net_minor:(i-e-f).toString()};}):[];
 const breakdown=Array.isArray(data.breakdown)?data.breakdown.map(r=>{if(!allowedCurrencies.has(r.currency)||!kinds.includes(r.kind)||typeof r.other_group!=='boolean'||(r.other_group?r.category!==null:typeof r.category!=='string'))throw Error('KX_ORG_FINANCE_CHART');cents(r.amount_minor);return r;}):[];
 if(!Array.isArray(data.monthly)||!Array.isArray(data.breakdown)||!Array.isArray(data.monthly_limited))throw Error('KX_ORG_FINANCE_CHART');
 for(const t of totals)for(const kind of kinds){const sum=breakdown.filter(r=>r.currency===t.currency&&r.kind===kind).reduce((a,r)=>a+cents(r.amount_minor),0n);if(sum!==cents(t[kind+'_minor']))throw Error('KX_ORG_FINANCE_CHART');}
 const monthlyLimited=data.monthly_limited.filter(c=>allowedCurrencies.has(c));
 return {...data,rows,totals,monthly,breakdown,monthlyLimited};
}
export function brandFinanceCreatePayload(profileId,input,campaigns){
 const raw=String(input.amount??'').trim().replace(',','.');
 if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(raw))throw Error('KX_BRAND_AMOUNT_INVALID');
 const [whole,fraction='']=raw.split('.');const value=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0')||'0');if(value<=0n||value>100000000000n)throw Error('KX_BRAND_AMOUNT_INVALID');
 if(!kinds.includes(input.kind)||!currencies.includes(input.currency)||!String(input.title||'').trim()||!/^\d{4}-\d{2}-\d{2}$/.test(input.occurred_on||''))throw Error('KX_BRAND_FILTER');
 if(input.campaign_id&&!campaigns.some(c=>String(c.id)===String(input.campaign_id)))throw Error('KX_BRAND_FINANCE_SCOPE');
 return {profile_id:profileId,kind:input.kind,amount_minor:Number(value),currency:input.currency,title:String(input.title).trim().slice(0,180),category:String(input.category||'').trim().slice(0,80),campaign_id:input.campaign_id||null,occurred_on:input.occurred_on,notes:String(input.notes||'').slice(0,2000)};
}
