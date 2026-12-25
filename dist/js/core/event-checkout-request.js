// Stable idempotency per exact choice for the life of one explicit checkout widget.
// A different event/category/quantity is a new intent; retries of the same choice
// never create a new Stripe reservation. No credentials or payment details are retained.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function secureId(){
 if(typeof globalThis.crypto?.randomUUID==='function')return globalThis.crypto.randomUUID();
 if(typeof globalThis.crypto?.getRandomValues!=='function')throw Error('EVENT_CHECKOUT_SECURE_RANDOM_REQUIRED');
 const b=globalThis.crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}
export function createEventCheckoutRequestScope(eventId,generate=secureId){
 const seen=new Map();
 return (categoryId,quantity)=>{
  if(!eventId||!Number.isInteger(quantity)||quantity<1||quantity>20)throw Error('EVENT_CHECKOUT_CHOICE_INVALID');
  const key=JSON.stringify([String(eventId),categoryId==null?null:String(categoryId),quantity]);
  if(!seen.has(key)){const id=generate();if(!UUID.test(String(id)))throw Error('EVENT_CHECKOUT_REQUEST_ID_INVALID');seen.set(key,id);}
  return seen.get(key);
 };
}
