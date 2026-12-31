// A DEMO is not a conversation. Persist only a known synthetic prompt identifier
// and the public catalog listing UUID in sessionStorage; never arbitrary text,
// names, messages, credentials, or raw account/identity identifiers.
export const DEMO_PRACTICE_KEY='kx-showcase-demo-practice-20250';
export const DEMO_PRESETS=Object.freeze(['general','availability','sizes','shipping']);
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
const digestPattern=/^[0-9a-f]{64}$/;const ttl=2*60*60*1000,max=12;
export function createShowcaseDemoPracticeStore({readScope,storage=()=>globalThis.sessionStorage,cryptoApi=()=>globalThis.crypto,now=()=>Date.now()}={}){
 let observed=null,epoch=0,hydrated=false,entries=new Map(),salt=null,scopeHash=null,expiry=null,queue=Promise.resolve();
 const safeRemove=()=>{try{const target=storage();if(!target)return false;target.removeItem(DEMO_PRACTICE_KEY);return true;}catch{return false;}};
 const reset=(scope)=>{observed=scope;epoch++;hydrated=false;entries=new Map();salt=null;scopeHash=null;expiry=null;safeRemove()};
 const scopeValue=()=>{const x=readScope();return {key:String(x.key),persist:x.persist===true}};
 const same=(a,b)=>a?.key===b?.key&&a?.persist===b?.persist;
 const snapshot=()=>{const next=scopeValue();if(!observed)observed=next;else if(!same(observed,next)||expiry!==null&&expiry<=now())reset(next);return {scope:next,epoch};};
 const current=ticket=>{const next=snapshot();return next.epoch===ticket.epoch&&same(next.scope,ticket.scope)};
 const contextChanged=({bootstrap=false}={})=>{const next=scopeValue();if(!observed&&bootstrap){observed=next;epoch++;return;}reset(next);};
 const hash=async (s,key)=>Array.from(new Uint8Array(await cryptoApi().subtle.digest('SHA-256',new TextEncoder().encode(s+'|'+key))),b=>b.toString(16).padStart(2,'0')).join('');
 const validRecord=r=>r&&Object.keys(r).sort().join(',')==='expires,items,salt,scope,v'&&r.v===1&&uuid(r.salt)&&typeof r.scope==='string'&&digestPattern.test(r.scope)&&Number.isSafeInteger(r.expires)&&r.expires>now()&&r.expires<=now()+ttl&&Array.isArray(r.items)&&r.items.length<=max&&r.items.every(i=>i&&Object.keys(i).sort().join(',')==='id,preset'&&uuid(i.id)&&DEMO_PRESETS.includes(i.preset))&&new Set(r.items.map(i=>i.id)).size===r.items.length;
 const hydrate=async ticket=>{if(hydrated)return;if(!ticket.scope.persist){safeRemove();hydrated=true;return;}try{const raw=storage()?.getItem(DEMO_PRACTICE_KEY);if(raw&&raw.length<=4096){const r=JSON.parse(raw);if(validRecord(r)){const checked=await hash(r.salt,ticket.scope.key);if(!current(ticket))return;if(checked===r.scope){entries=new Map(r.items.map(i=>[i.id,i.preset]));salt=r.salt;scopeHash=r.scope;expiry=r.expires;hydrated=true;return;}}}if(current(ticket))safeRemove();}catch{if(current(ticket))safeRemove()}if(current(ticket))hydrated=true;};
 const persist=async ticket=>{if(!current(ticket)||!ticket.scope.persist)return false;if(!entries.size)return safeRemove();try{if(!salt||!scopeHash){const nextSalt=cryptoApi().randomUUID(),nextHash=await hash(nextSalt,ticket.scope.key);if(!current(ticket))return false;salt=nextSalt;scopeHash=nextHash;}if(!current(ticket))return false;const target=storage();if(!target)return false;expiry=now()+ttl;target.setItem(DEMO_PRACTICE_KEY,JSON.stringify({v:1,salt,scope:scopeHash,expires:expiry,items:[...entries].map(([id,preset])=>({id,preset}))}));return true;}catch{return false;}};
 const run=fn=>{const ticket=snapshot(),p=queue.catch(()=>{}).then(async()=>{if(!current(ticket))return null;await hydrate(ticket);if(!current(ticket))return null;return fn(ticket)});queue=p;return p;};
 return {snapshot,current,contextChanged,list:async()=>await run(()=>[...entries].map(([id,preset])=>({id,preset})))||[],save:(id,preset)=>run(async ticket=>{if(!uuid(id)||!DEMO_PRESETS.includes(preset))return false;entries.delete(id);entries.set(id,preset);expiry=now()+ttl;while(entries.size>max)entries.delete(entries.keys().next().value);return persist(ticket);}),remove:id=>run(async ticket=>{entries.delete(id);return ticket.scope.persist?persist(ticket):true}),clear:()=>run(async ticket=>{entries.clear();return ticket.scope.persist?persist(ticket):true})};
}
