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

// Both popstate and hashchange can describe the same traversal. Resolve one at
// a time; a quick second traversal supersedes the older URL before it renders.
export function installWorkspaceHistory({restore,onFallback,onError=()=>{}}){
  let queue=Promise.resolve(),pendingHref=null,generation=0;
  const onNavigation=()=>{
    const href=location.href;if(pendingHref===href)return;
    pendingHref=href;const ticket=++generation;
    const current=()=>ticket===generation&&location.href===href;
    queue=queue.catch(()=>{}).then(async()=>{
      if(!current())return;
      if(readWorkspaceLocation()&&await restore(current))return;
      if(!current())return;
      await onFallback();
    }).catch(onError).finally(()=>{if(ticket===generation)pendingHref=null;});
    return queue;
  };
  window.addEventListener('popstate',onNavigation);
  window.addEventListener('hashchange',onNavigation);
  return ()=>{generation++;pendingHref=null;window.removeEventListener('popstate',onNavigation);window.removeEventListener('hashchange',onNavigation);};
}
