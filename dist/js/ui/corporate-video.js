import {CORPORATE_COVER, CORPORATE_COVER_SELECTORS as SELECTORS, corporateVideoAllowed} from '../core/corporate-video-model.js';

/**
 * Decorates the existing corporate media layer, not a customer's banner or avatar.
 * The former still image remains under the video and survives absent/broken assets.
 * Member/family control panels have no media cover, so insert the same corporate
 * poster above their profile dashboard, never inside the personal profile.
 */
export function installCorporateVideo(root,{asset=CORPORATE_COVER,copy=()=>['','Corporate video','Play','Pause'],win=root?.ownerDocument?.defaultView}={}){
  if(!root||!win||typeof win.MutationObserver!=='function')return ()=>{};
  const doc=root.ownerDocument,entries=new Map();
  const reducedMotion=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reducedData=win.matchMedia?.('(prefers-reduced-data: reduce)');
  const connection=win.navigator?.connection;
  let stopped=false,scheduled=false,manuallyPaused=false,pageSuspended=false;
  const needsStill=()=>Boolean(reducedMotion?.matches||reducedData?.matches||connection?.saveData);
  const addListener=(target,type,listener)=>{target?.addEventListener?.(type,listener);return ()=>target?.removeEventListener?.(type,listener);};
  const make=(tag,cls)=>{const el=doc.createElement(tag);el.className=cls;return el;};

  function addMemberPoster(){
    for(const panel of root.querySelectorAll(SELECTORS.member)){
      if(panel.previousElementSibling?.classList.contains('kx-corporate-portal-cover'))continue;
      const cover=make('section','kx-workspace-cover is-kombax-default kx-corporate-portal-cover');
      const img=make('img','kx-workspace-banner');img.alt='';img.decoding='async';img.src=asset.poster;
      cover.setAttribute('aria-hidden','true');cover.append(img);panel.before(cover);
    }
  }

  function decorate(media,type){
    if(entries.has(media)||asset.ready!==true||typeof win.IntersectionObserver!=='function')return;
    if(type==='workspace'){
      const preview=media.querySelector('img.kx-workspace-banner');
      if(!preview||preview.src!==asset.poster)return; // defense in depth: no custom media override.
    }
    const controlHost=type==='gateway'?media.closest('.gateway-brand-stage')?.querySelector('.gateway-intro'):
      type==='signedHome'?media.closest('.kx-prepilot-home-stage')?.querySelector('.kx-prepilot-home-stage-copy'):
      media.querySelector('.kx-workspace-cover-actions')||media;
    if(!controlHost)return;
    const video=make('video','kx-corporate-cover-video');
    video.setAttribute('aria-hidden','true');video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;
    video.setAttribute('muted','');video.setAttribute('playsinline','');video.preload='none';video.poster=asset.poster;
    video.disablePictureInPicture=true;
    const button=make('button','kx-corporate-cover-toggle');button.type='button';button.hidden=true;
    if(controlHost===media){button.classList.add('kx-corporate-cover-floating');media.removeAttribute('aria-hidden');}
    media.classList.add('kx-corporate-video-mounted');media.append(video);controlHost.append(button);
    let visible=false,failed=false,removed=false,playingPromise=null;
    const shouldPlay=()=>corporateVideoAllowed({ready:!failed&&asset.ready,visible,hidden:doc.hidden||pageSuspended,
      reducedMotion:reducedMotion?.matches,reducedData:reducedData?.matches,saveData:connection?.saveData,manualPaused:manuallyPaused});
    function updateControl(){
      const labels=copy();button.textContent=manuallyPaused?labels[2]:labels[3];
      button.setAttribute('aria-label',manuallyPaused?labels[2]:labels[3]);
      button.setAttribute('aria-pressed',String(manuallyPaused));
      button.hidden=failed||needsStill()||!visible;
    }
    function sync(){
      if(removed)return;
      updateControl();
      if(!shouldPlay()){
        video.pause();
        // If a reduced-motion/data preference changes while loaded, reveal the original still.
        // Remove the source to stop download; do not retry failed media in this mounted cover.
        if(needsStill()&&video.getAttribute('src')){
          video.classList.remove('kx-corporate-cover-playing');video.removeAttribute('src');video.load();
        }
        return;
      }
      if(!media.isConnected)return;
      if(!video.getAttribute('src'))video.src=asset.src;
      if(!video.paused||playingPromise)return;
      try{
        playingPromise=Promise.resolve(video.play()).then(()=>{
          if(removed||!shouldPlay())video.pause();
        }).catch(()=>{
          // Autoplay restrictions or a lost viewport must leave the still poster visible.
          video.classList.remove('kx-corporate-cover-playing');
          if(!removed&&shouldPlay()){manuallyPaused=true;syncAll();}
        }).finally(()=>{playingPromise=null;});
      }catch{manuallyPaused=true;syncAll();}
    }
    const observer=new win.IntersectionObserver(list=>{
      visible=list.some(e=>e.target===media&&e.isIntersecting&&e.intersectionRatio>=0.25);sync();
    },{threshold:[0,0.25]});
    const cleanup=[
      addListener(video,'playing',()=>{if(!removed&&shouldPlay())video.classList.add('kx-corporate-cover-playing');}),
      addListener(video,'error',()=>{if(removed||!video.getAttribute('src'))return;failed=true;video.pause();video.classList.remove('kx-corporate-cover-playing');video.removeAttribute('src');updateControl();}),
      addListener(button,'click',()=>{manuallyPaused=!manuallyPaused;syncAll();})
    ];
    entries.set(media,{sync,dispose(){removed=true;observer.disconnect();cleanup.forEach(fn=>fn());video.pause();video.removeAttribute('src');video.load();video.remove();button.remove();media.classList.remove('kx-corporate-video-mounted');}});
    observer.observe(media);
    sync();
  }
  function syncAll(){for(const entry of entries.values())entry.sync();}
  function scan(){
    if(stopped)return;
    for(const [media,entry] of entries){if(!root.contains(media)){entry.dispose();entries.delete(media);}}
    addMemberPoster();
    for(const type of ['gateway','signedHome','workspace'])for(const media of root.querySelectorAll(SELECTORS[type]))decorate(media,type);
  }
  const mutation=new win.MutationObserver(()=>{if(!scheduled){scheduled=true;queueMicrotask(()=>{scheduled=false;scan();});}});
  mutation.observe(root,{childList:true,subtree:true});
  const cleanup=[addListener(doc,'visibilitychange',syncAll),addListener(reducedMotion,'change',syncAll),addListener(reducedData,'change',syncAll),addListener(connection,'change',syncAll),addListener(win,'pagehide',()=>{pageSuspended=true;syncAll();}),addListener(win,'pageshow',()=>{pageSuspended=false;syncAll();})];
  scan();
  return ()=>{if(stopped)return;stopped=true;mutation.disconnect();cleanup.forEach(fn=>fn());for(const entry of entries.values())entry.dispose();entries.clear();};
}
