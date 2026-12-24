// The URL is a navigation hint only. Callers must resolve it from fresh authorized targets.
export function readWorkspaceLocation(href=location.href){
  const raw=new URL(href).searchParams.get('kx_space');
  return raw==='personal'||/^profile:[A-Za-z0-9_-]{1,100}$/.test(raw||'')||/^club:[A-Za-z0-9_-]{1,100}:[a-z_]{1,40}$/.test(raw||'')?raw:null;
}
export function writeWorkspaceLocation(key,{replace=false,hash=null}={}){
  const url=new URL(location.href);if(key)url.searchParams.set('kx_space',key);else url.searchParams.delete('kx_space');
  if(hash!==null){url.hash=hash;if(key)for(const oneShot of ['club','profile','discover','explore','selection','view','sport_id'])url.searchParams.delete(oneShot);}
  if(url.href!==location.href)history[replace?'replaceState':'pushState'](history.state,'',url.href);
}
export function sessionWorkspaceKey(session){return session?.club_id&&session?.rol?`club:${session.club_id}:${session.rol}`:null;}
