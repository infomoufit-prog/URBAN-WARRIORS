const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const minor=n=>{if(typeof n!=='string'||!/^\d{1,30}$/.test(n))throw Error('KX_MANUAL_AMOUNT');return BigInt(n);};
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
export function manualFinancePeriod(filters={},today=new Date()){
 const y=Number(filters.year||today.getFullYear()),m=Number(filters.month||0);
 if(!Number.isInteger(y)||y<2000||y>2200||!Number.isInteger(m)||m<0||m>12)throw Error('KX_MANUAL_PERIOD');
 return {from:y+'-'+String(m||1).padStart(2,'0')+'-01',to:m?new Date(Date.UTC(y,m,0)).toISOString().slice(0,10):y+'-12-31'};
}
export function manualFinanceQuery({club,from,to,limit=15,offset=0}){
 if(!uuid(club)||!day(from)||!day(to)||from>to||(Date.parse(to)-Date.parse(from))/86400000>3660||!Number.isInteger(limit)||limit<1||limit>200||!Number.isInteger(offset)||offset<0||offset>100000)throw Error('KX_MANUAL_PERIOD');
 return {club,from,to,limit,offset};
}
export function manualFinanceProjection(query,data){
 const q=manualFinanceQuery(query);
 if(!data||String(data.club_id).toLowerCase()!==q.club.toLowerCase()||data.from!==q.from||data.to!==q.to||data.currency!=='EUR'||data.basis!=='validated_additional_income'||!Number.isSafeInteger(data.count)||data.count<0||!Array.isArray(data.rows)||!Array.isArray(data.monthly)||data.rows.length!==Math.min(q.limit,Math.max(0,data.count-q.offset)))throw Error('KX_MANUAL_SCOPE');
 const o=minor(data.oneoff_minor),c=minor(data.counter_minor),total=minor(data.total_minor);if(o+c!==total)throw Error('KX_MANUAL_SUM');
 const months=new Set(),monthly=data.monthly.map(r=>{
  if(typeof r.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month)||r.month<q.from.slice(0,7)||r.month>q.to.slice(0,7)||months.has(r.month))throw Error('KX_MANUAL_MONTH');
  months.add(r.month);const a=minor(r.oneoff_minor),b=minor(r.counter_minor),t=minor(r.total_minor);if(a+b!==t)throw Error('KX_MANUAL_SUM');return {month:r.month,oneoff:a,counter:b,total:t};
 }).sort((a,b)=>a.month.localeCompare(b.month));
 if(monthly.reduce((n,r)=>n+r.oneoff,0n)!==o||monthly.reduce((n,r)=>n+r.counter,0n)!==c)throw Error('KX_MANUAL_SUM');
 const ids=new Set(),rows=data.rows.map(r=>{
  const id=r.source+':'+r.id;
  if(!['oneoff','counter'].includes(r.source)||!uuid(r.id)||ids.has(id)||!['cash','bank_transfer','card'].includes(r.method)||(r.source==='counter'&&r.method==='card')||!day(r.paid_date)||r.paid_date<q.from||r.paid_date>q.to||typeof r.concept!=='string'||(r.buyer_name!==null&&typeof r.buyer_name!=='string')||(r.receipt_no!==null&&typeof r.receipt_no!=='string'))throw Error('KX_MANUAL_ROW');
  ids.add(id);return {...r,amount:minor(r.amount_minor)};
 });
 if(q.offset===0&&rows.length===data.count&&rows.reduce((n,r)=>n+r.amount,0n)!==total)throw Error('KX_MANUAL_SUM');
 return {query:q,oneoff:o,counter:c,total,count:data.count,monthly,rows};
}
