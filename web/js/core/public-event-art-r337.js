// R337: only previously published, individually approved presentation art is packaged.
export const PUBLIC_EVENT_ART_SLUGS=Object.freeze(['noche-impacto-barcelona','urban-warriors-jiujitsu-interclub','urban-warriors-muay-thai-seminar']);
// Map only the six already-approved presentation assets retained in production.
export function approvedPackagedEventArt(raw){
  const value=String(raw||'').trim().replace(/^https:\/\/(?:www\.)?kombax\.es\//i,'./');
  const match=value.match(/^(?:\.\/|\/)?assets\/(?:demo-events|public-event-art)\/([a-z0-9-]+)\/(poster|banner)\.webp$/);
  return match&&PUBLIC_EVENT_ART_SLUGS.includes(match[1])?'./assets/public-event-art/'+match[1]+'/'+match[2]+'.webp':'';
}
export function eventDisplayImage(raw,{allowExamples=false}={}){
  const value=String(raw||'').trim();
  const packaged=approvedPackagedEventArt(value);if(packaged)return packaged;
  const legacy=value.replace(/^https:\/\/(?:www\.)?kombax\.es\//i,'./');
  // Other sample assets are intentionally absent from production; never widen the release.
  if(/^(?:\.\/|\/)?assets\/demo-events\//i.test(legacy))return allowExamples?legacy:'';
  return /^(https?:\/\/|\.\/|\/)/i.test(value)?value:'';
}
export function publicEventVisual(record,{preferPoster=false,supabaseUrl=globalThis.window?.UW_CONFIG?.supabase?.url||'https://poggsobhtutbuagjiydc.supabase.co'}={}){
  for(const raw of preferPoster?[record?.poster_url,record?.banner_url]:[record?.banner_url,record?.poster_url]){
    const value=String(raw||'');
    const local=approvedPackagedEventArt(value);
    if(local)return local;
    try{const u=new URL(value),base=new URL(supabaseUrl);if(base.protocol==='https:'&&['poggsobhtutbuagjiydc.supabase.co','ltsqqpgsjmkyhxtgnsbx.supabase.co'].includes(base.hostname)&&u.origin===base.origin&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/storage\/v1\/object\/public\/(kombax-public-media|club-public-media)\/[a-z0-9/_.-]+\.(webp|png|jpe?g)$/i.test(u.pathname))return u.href;}catch{}
  }
  return '';
}
