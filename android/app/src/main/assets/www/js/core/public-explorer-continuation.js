const KEY='kx_public_explorer_continuation_r316',UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const valid=(kind,id)=>['social','events'].includes(kind)&&UUID.test(id||'');
// Only a public item identifier, not credentials, account identifiers or an intended mutation.
export function savePublicExplorerContinuation(kind,selection,storage=localStorage){if(!valid(kind,selection))return;try{storage.setItem(KEY,JSON.stringify({kind,selection,expiresAt:Date.now()+30*60*1000}));}catch{}}
export function clearPublicExplorerContinuation(storage=localStorage){try{storage.removeItem(KEY);}catch{}}
export function takePublicExplorerContinuation(storage=localStorage){try{const raw=storage.getItem(KEY);storage.removeItem(KEY);if(!raw)return null;const p=JSON.parse(raw);return valid(p.kind,p.selection)&&Number.isFinite(p.expiresAt)&&p.expiresAt>Date.now()?{kind:p.kind,selection:p.selection}:null;}catch{return null;}}
