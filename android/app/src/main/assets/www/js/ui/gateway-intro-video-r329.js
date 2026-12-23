import {introVideoCopy as copy} from '../i18n/gateway-intro-r329-copy.js';
import {esc} from '../core/utils.js';
const media=new URL('../../assets/brand/kombax-intro-r329.mp4',import.meta.url).href;
const poster=new URL('../../assets/brand/kombax-intro-r329-poster.webp',import.meta.url).href;
let deadline=0,automaticConsumed=false,disposePrevious=null;
export function gatewayIntroVideoMarkup(){
 const c=copy();
 return `<section class="gateway-intro-video" aria-labelledby="gateway-intro-video-title" data-kx-intro-video><h2 id="gateway-intro-video-title">${esc(c[0])}</h2><video controls playsinline muted preload="none" poster="${esc(poster)}" width="360" height="640" aria-label="${esc(c[1])}"></video><div class="gateway-intro-video-actions"><button class="btn btn-ghost" type="button" data-intro-play>${esc(c[2])}</button><button class="btn btn-ghost" type="button" data-intro-sound aria-pressed="false">${esc(c[4])}</button></div><p data-intro-status role="status" hidden></p></section>`;
}
export function installGatewayIntroVideo(root=document.querySelector('[data-kx-intro-video]')){
 if(!root)return;
 disposePrevious?.();if(!deadline)deadline=performance.now()+3000;
 const c=copy(),video=root.querySelector('video'),play=root.querySelector('[data-intro-play]'),sound=root.querySelector('[data-intro-sound]'),status=root.querySelector('[data-intro-status]');
 let observer,timer=0,visible=false,autoPlaying=false,disposed=false;
 video.muted=true;
 const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches||window.matchMedia('(prefers-reduced-data: reduce)').matches||navigator.connection?.saveData===true;
 const update=()=>{play.textContent=video.paused?c[2]:c[3];sound.textContent=video.muted?c[4]:c[5];sound.setAttribute('aria-pressed',String(!video.muted));};
 const source=()=>{if(!video.getAttribute('src'))video.src=media;};
 const start=async automatic=>{if(disposed||!root.isConnected)return;automaticConsumed=true;status.hidden=true;if(automatic)video.muted=true;source();autoPlaying=automatic;try{await video.play();if(disposed||!root.isConnected||automatic&&(!visible||document.hidden))video.pause();}catch{autoPlaying=false;if(!automatic){status.hidden=false;status.textContent=c[6];}}update();};
 function consider(){
  if(disposed||!root.isConnected||automaticConsumed)return;
  if(reduced()){automaticConsumed=true;return;}
  const remaining=deadline-performance.now();if(remaining>0){clearTimeout(timer);timer=setTimeout(consider,Math.ceil(remaining)+1);return;}if(!visible||document.hidden)return;
  void start(true);
 }
 const onVisibility=()=>{if(document.hidden&&autoPlaying)video.pause();else consider();};
 const onUserPlay=()=>{automaticConsumed=true;autoPlaying=false;if(video.paused)void start(false);else video.pause();};
 const onSound=()=>{automaticConsumed=true;audioManual();};
 function audioManual(){autoPlaying=false;video.muted=!video.muted;update();}
 play.addEventListener('click',onUserPlay);sound.addEventListener('click',onSound);
 for(const type of ['play','pause','ended','volumechange'])video.addEventListener(type,update);
 video.addEventListener('error',()=>{status.hidden=false;status.textContent=c[6];update();});
 if(typeof IntersectionObserver==='function'){
  observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting&&e.intersectionRatio>=.5);if(!visible&&autoPlaying)video.pause();consider();},{threshold:[0,.5]});
  observer.observe(video);
 }else automaticConsumed=true;
 document.addEventListener('visibilitychange',onVisibility);
 timer=setTimeout(consider,Math.max(0,Math.ceil(deadline-performance.now()))+1);
 const removal=new MutationObserver(()=>{if(!root.isConnected)dispose();});removal.observe(document.body,{subtree:true,childList:true});
 function dispose(){if(disposed)return;disposed=true;clearTimeout(timer);observer?.disconnect();removal.disconnect();document.removeEventListener('visibilitychange',onVisibility);if(!video.paused)video.pause();if(disposePrevious===dispose)disposePrevious=null;}
 disposePrevious=dispose;update();
}
