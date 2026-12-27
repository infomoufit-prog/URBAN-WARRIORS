// Read-only checkout preflight. This is not a stock reservation or a payment.
// The ordinary server checkout still validates stock, price, buyer and seller.
export const stableVariantKey=value=>{
 if(value==null)return '';
 if(typeof value!=='object'||Array.isArray(value))return null;
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 const copy={...value};delete copy.stock;return JSON.stringify(canonical(copy));
};
const cents=v=>v!=null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>0?Math.round(Number(v)*100):null;
export function checkoutLineMatches(row,detail,publicMode){
 if(publicMode!=='sale'||!row?.product_id||detail?.id!==row.product_id||!row.seller_provider_id||detail.marca_id!==row.seller_provider_id||detail.commerce_enabled!==true||detail.seller_account_active!==true)return false;
 if(cents(row.unit_amount)==null||cents(row.unit_amount)!==cents(detail.precio_venta)||String(row.currency||'').toUpperCase()!=='EUR'||String(detail.moneda||'').toUpperCase()!=='EUR')return false;
 const quantity=Number(row.quantity);if(!Number.isInteger(quantity)||quantity<1||quantity>99)return false;
 const stock=detail.stock==null?null:Number(detail.stock);if(stock!=null&&(!Number.isInteger(stock)||stock<quantity))return false;
 const variants=Array.isArray(detail.variantes)?detail.variantes:[];
 if(!variants.length)return row.variant==null&&(stock!=null||detail.fulfillment==='digital');
 const key=stableVariantKey(row.variant);if(key==null||key==='')return false;
 const matching=variants.filter(v=>stableVariantKey(v)===key);if(matching.length!==1)return false;
 const remaining=matching[0].stock;if(remaining!=null&&(!Number.isInteger(Number(remaining))||Number(remaining)<quantity))return false;
 return stock!=null||remaining!=null||detail.fulfillment==='digital';
}
export async function validateCheckoutLines(rows,{readPublic,readDetail,valid}){
 if(!Array.isArray(rows)||!rows.length||rows.length>20||!valid())return false;
 if(rows.some(r=>r.seller_provider_id!==rows[0].seller_provider_id))return false;
 const seen=new Set(),totalByProduct=new Map(),details=new Map();
 for(const row of rows){
  if(!valid())return false;
  try{
   const key=row.product_id+'|'+stableVariantKey(row.variant);if(seen.has(key))return false;seen.add(key);
   let detail=details.get(row.product_id);
   if(!detail){const publicRows=await readPublic(row.product_id);if(!valid()||!Array.isArray(publicRows)||publicRows.length!==1)return false;const record=publicRows[0];if(record?.id!==row.product_id||record.demo!==false||record.can_continue!==true||record.commercial_mode!=='sale')return false;
    detail=await readDetail(row.product_id);if(!valid()||!detail)return false;details.set(row.product_id,detail);}
   if(!checkoutLineMatches(row,detail,'sale'))return false;
   totalByProduct.set(row.product_id,(totalByProduct.get(row.product_id)||0)+Number(row.quantity));if(detail.stock!=null&&totalByProduct.get(row.product_id)>Number(detail.stock))return false;
  }catch{return false;}
 }
 return valid();
}
