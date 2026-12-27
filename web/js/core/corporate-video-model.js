// Corporate visual covers only. The original, authorized MP4 is not yet attached.
// Do not turn this on until the verified 123391.mp4 derivative is committed at src.
export const CORPORATE_COVER = Object.freeze({
  ready: false,
  src: new URL('../../assets/brand/kombax-corporate-123391.mp4', import.meta.url).href,
  poster: new URL('../../assets/brand-heroes/gateway-kombax-community.webp', import.meta.url).href
});

export function corporateVideoAllowed({ready,visible,hidden,reducedMotion,reducedData,saveData,manualPaused}={}){
  return ready===true&&visible===true&&!hidden&&!reducedMotion&&!reducedData&&!saveData&&!manualPaused;
}

export const CORPORATE_COVER_SELECTORS=Object.freeze({
  gateway:'.gateway-entry-visual .gateway-entry-media',
  signedHome:'.kx-prepilot-home-stage .kx-prepilot-home-stage-media',
  // Managed identity and club dashboards: never select an uploaded personal/club banner.
  workspace:'.kx-workspace-cover.is-kombax-default',
  // Member/family dashboard only; public profile uses a different, private-data-safe class.
  member:'#main-view .profile-hero'
});
