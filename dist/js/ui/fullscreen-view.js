// Best-effort native fullscreen, with caller-owned viewport fallback. No result or timer state.
export function createFullscreenView(element,{current=()=>true,onExit=()=>{}}={}){
 let disposed=false,requested=false,native=false,generation=0;
 const own=()=>document.fullscreenElement===element;
 const exitNative=()=>{if(own()&&typeof document.exitFullscreen==='function')try{void Promise.resolve(document.exitFullscreen()).catch(()=>{})}catch{}};
 const changed=()=>{if(own()){if(disposed||!requested||!current())exitNative();else native=true;return;}if(native){native=false;if(requested&&!disposed){requested=false;generation++;onExit()}}};
 document.addEventListener('fullscreenchange',changed);
 function enter(){if(disposed||!current()||requested)return;requested=true;const mine=++generation;
  if(typeof element.requestFullscreen!=='function'||document.fullscreenEnabled===false)return;
  try{void Promise.resolve(element.requestFullscreen()).then(()=>{if(disposed||!requested||!current())exitNative();else if(mine===generation&&own())native=true}).catch(()=>{});}catch{}
 }
 function exit(){requested=false;native=false;generation++;exitNative()}
 function dispose(){if(disposed)return;disposed=true;exit();document.removeEventListener('fullscreenchange',changed)}
 return {enter,exit,dispose};
}
