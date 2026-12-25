export function parseMinimumFights(value){
  if(value===null||value===undefined||String(value).trim()==='')return null;
  const n=Number(value);
  return Number.isInteger(n)&&n>=0&&n<=9999?n:NaN;
}
export function filterDiscoveryByMinimum(rows,minimum,target='all'){
  if(minimum===null||target==='professional')return rows;
  if(!Number.isInteger(minimum))return [];
  const qualifies=f=>{
    const raw=f.fight_count_declared??f.fight_count;
    const known=parseMinimumFights(raw);
    return (f.target_type??f.profile_type??f.tipo)==='competitor'&&known!==null&&Number.isInteger(known)&&known>=minimum;
  };
  return rows.flatMap(row=>{
    if(!Array.isArray(row.facets)||!row.facets.length)return qualifies(row)?[row]:[];
    const facets=row.facets.filter(qualifies);
    return facets.length?[{...row,facets}]:[];
  });
}
const numeric={min_age:[18,99,true],max_age:[18,99,true],max_age_gap:[0,10,true],min_weight:[15,300,false],max_weight:[15,300,false],max_weight_gap:[0,10,false],min_fights:[0,9999,true],max_weighin_hours:[1,72,true]};
export function matchmakingRules(input){
  if(!input||input.confirmed!==true||typeof input.different_clubs!=='boolean'||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.federation_id||''))return null;
  const rules={confirmed:true,different_clubs:input.different_clubs,federation_id:input.federation_id};
  for(const [key,min,max] of [['reference',3,160],['discipline',1,100],['category',1,100]]){
    const value=String(input[key]??'').trim();if(value.length<min||value.length>max)return null;rules[key]=value;
  }
  for(const [key,[min,max,integer]] of Object.entries(numeric)){
    if(String(input[key]??'').trim()==='')return null;
    const n=Number(input[key]);if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))return null;rules[key]=n;
  }
  return rules.min_age<=rules.max_age&&rules.min_weight<=rules.max_weight?rules:null;
}
export function matchResponseInScope(result,eventId,actor,anchor=null){
  return result?.event_id===eventId&&result?.actor_type===actor?.type&&result?.actor_id===actor?.id&&(anchor===null||result?.anchor_id===anchor);
}
