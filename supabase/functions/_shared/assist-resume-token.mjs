// Server-only opaque continuation. AES-GCM authenticates and encrypts the
// bounded reference. No credentials, transcript, names or account PII is in
// plaintext token; fresh JWT and exact current role/ticket/tail are required.
const VERSION='kx-assist-resume-v1', TTL=72*60*60*1000;
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const TENANT=/^(club|profile):[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>{if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s)||s.length>2048)throw Error('INVALID_TOKEN');const v=s.replace(/-/g,'+').replace(/_/g,'/');const out=Uint8Array.from(atob(v+'='.repeat((4-v.length%4)%4)),c=>c.charCodeAt(0));if(b64(out)!==s)throw Error('INVALID_TOKEN');return out;};
const utf=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
async function keyFromSecret(secret){
 if(typeof secret!=='string'||!secret)return null;
 // Domain-separated derivation never includes the provider key or sends the server secret out.
 const hash=await crypto.subtle.digest('SHA-256',utf.encode(VERSION+'\u0000'+secret));
 return await crypto.subtle.importKey('raw',hash,{name:'AES-GCM'},false,['encrypt','decrypt']);
}
const validRole=v=>typeof v==='string'&&/^[a-z_]{1,32}(?::[a-z_]{1,32})?$/.test(v);
const valid=(x,now)=>x&&typeof x==='object'&&Object.keys(x).sort().join(',')==='actor,anchor,exp,iat,role,tail,tenant,ticket,v'&&x.v===1&&UUID.test(x.actor)&&TENANT.test(x.tenant)&&validRole(x.role)&&typeof x.ticket==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(x.ticket)&&UUID.test(x.anchor)&&UUID.test(x.tail)&&Number.isSafeInteger(x.iat)&&Number.isSafeInteger(x.exp)&&x.exp-x.iat===TTL&&x.iat<=now+1000&&x.exp>now;
export async function sealAssistResume(secret,scope,now=Date.now()){
 try{
  const x={v:1,actor:scope.actor,tenant:scope.tenant,role:scope.role,ticket:scope.ticket,anchor:scope.anchor,tail:scope.tail,iat:now,exp:now+TTL};
  if(!valid(x,now))return null;
  const key=await keyFromSecret(secret);if(!key)return null;
  const nonce=crypto.getRandomValues(new Uint8Array(12));
  const result=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:utf.encode(VERSION)},key,utf.encode(JSON.stringify(x)));
  return VERSION+'.'+b64(nonce)+'.'+b64(new Uint8Array(result));
 }catch{return null;}
}
export async function openAssistResume(secret,token,scope,now=Date.now()){
 try{
  if(typeof token!=='string'||token.length>2048)return null;
  const parts=token.split('.');if(parts.length!==3||parts[0]!==VERSION)return null;
  const nonce=unb64(parts[1]);if(nonce.length!==12)return null;
  const encrypted=unb64(parts[2]),key=await keyFromSecret(secret);if(!key)return null;
  const x=JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce,additionalData:utf.encode(VERSION)},key,encrypted)));
  if(!valid(x,now)||x.actor!==scope.actor||x.tenant!==scope.tenant||x.role!==scope.role||(scope.ticket!==undefined&&x.ticket!==scope.ticket))return null;
  return x;
 }catch{return null;}
}
const roles=new Set(['USER','ASSISTANT']);
export function exactAssistMessages(rows){
 if(!Array.isArray(rows)||rows.length>=120||rows.some(x=>!UUID.test(x?.message_id)||!roles.has(String(x?.role||'').toUpperCase())||typeof x.content_text!=='string'))return null;
 if(new Set(rows.map(x=>x.message_id)).size!==rows.length)return null;
 return rows;
}
export function resumedAssistHistory(rows,binding){
 const r=exactAssistMessages(rows);if(!r||!binding||r.at(-1)?.message_id!==binding.tail||String(r.at(-1)?.role).toUpperCase()!=='ASSISTANT')return null;
 const i=r.findIndex(x=>x.message_id===binding.anchor);
 if(i<0||String(r[i].role).toUpperCase()!=='USER')return null;
 // The validated anchor starts a fresh, role-bound history. A changed tail
 // invalidates previously issued tokens even if the actor still owns the ticket.
 return r.slice(i);
}
export function appendedAssistMessage(previous,next,role,content){
 const old=exactAssistMessages(previous),fresh=exactAssistMessages(next);if(!old||!fresh||fresh.length!==old.length+1||old.some((m,i)=>m.message_id!==fresh[i].message_id))return null;
 const row=fresh.at(-1);return String(row.role).toUpperCase()===role&&row.content_text===content?row:null;
}
export function activeManagementTicket(tickets,tenant,ticket){
 if(!Array.isArray(tickets))return null;
 const t=tickets.find(t=>t?.ticket_id===ticket&&t.tenant_ref===tenant&&t.category==='MANAGEMENT'&&['OPEN','GUIDED_SESSION','IN_PROGRESS','ANSWERED','WAITING_USER','PENDING'].includes(String(t.status||'').toUpperCase()));
 return t||null;
}
