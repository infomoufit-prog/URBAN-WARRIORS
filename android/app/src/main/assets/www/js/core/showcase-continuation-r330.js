const PENDING='kx_showcase_auth_return_r330',VIEW='kx_showcase_view_r330',TTL=15*60*1000;
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const validShowcaseId=id=>typeof id==='string'&&UUID.test(id);
function read(key,storage,now=Date.now()){
 try{const raw=storage.getItem(key);if(!raw)return null;const p=JSON.parse(raw);
  if(!p||Object.keys(p).length!==2||!validShowcaseId(p.id)||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=now||p.expiresAt>now+TTL){storage.removeItem(key);return null;}
  return {id:p.id.toLowerCase(),expiresAt:p.expiresAt};
 }catch{return null;}
}
function write(key,id,storage,expiresAt=Date.now()+TTL){if(!validShowcaseId(id)||!Number.isSafeInteger(expiresAt)||expiresAt<=Date.now()||expiresAt>Date.now()+TTL)return;try{storage.setItem(key,JSON.stringify({id:id.toLowerCase(),expiresAt}));}catch{}}
function clear(key,id,storage){try{if(!id||read(key,storage)?.id===String(id).toLowerCase())storage.removeItem(key);}catch{}}
// Public destination only. No account data, URLs, credentials, cart or intended mutation.
export function saveShowcaseContinuation(id,storage=localStorage){write(PENDING,id,storage);}
export function readShowcaseContinuation(storage=localStorage){return read(PENDING,storage);}
export function clearShowcaseContinuation(id,storage=localStorage){clear(PENDING,id,storage);}
export function saveShowcaseView(id,expiresAt,storage=sessionStorage){write(VIEW,id,storage,expiresAt);}
export function readShowcaseView(storage=sessionStorage){return read(VIEW,storage);}
export function clearShowcaseView(id,storage=sessionStorage){clear(VIEW,id,storage);}
export function readShowcaseReturn(viewStorage=sessionStorage,pendingStorage=localStorage){return readShowcaseView(viewStorage)||readShowcaseContinuation(pendingStorage);}
export function showcaseReturnAllowed({pathname,params,session,transactional=false,invitation=false}){
 if(!['/','/index.html'].includes(pathname)||transactional||invitation||params.has('explore')||params.has('event')||params.has('club')||params.has('sport_id')||params.has('profile')||params.has('discover')||params.has('payments')||params.has('payment')||params.has('connect_type')||params.has('access_code')||params.has('access_type')||params.has('invite')||params.has('invite_type')||params.has('team_role'))return false;
 return !session||Boolean(session.id&&session.scope==='kombax'&&!session.club_id&&!session.support_mode&&!session.platform_legal_required&&!session.birth_date_required);
}
