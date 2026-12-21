// R337: only previously published, individually approved presentation art is packaged.
export const PUBLIC_EVENT_ART_SLUGS=Object.freeze(['noche-impacto-barcelona','urban-warriors-jiujitsu-interclub','urban-warriors-muay-thai-seminar']);
export function publicEventVisual(record,{preferPoster=false,supabaseUrl=globalThis.window?.UW_CONFIG?.supabase?.url||'https://poggsobhtutbuagjiydc.supabase.co'}={}){
  for(const raw of preferPoster?[record?.poster_url,record?.banner_url]:[record?.banner_url,record?.poster_url]){
    const value=String(raw||'');
    const local=value.match(/^(?:\.\/|\/)?assets\/demo-events\/([a-z0-9-]+)\/(poster|banner)\.webp$/);
    if(local&&PUBLIC_EVENT_ART_SLUGS.includes(local[1]))return './assets/public-event-art/'+local[1]+'/'+local[2]+'.webp';
    try{const u=new URL(value),base=new URL(supabaseUrl);if(base.protocol==='https:'&&['poggsobhtutbuagjiydc.supabase.co','ltsqqpgsjmkyhxtgnsbx.supabase.co'].includes(base.hostname)&&u.origin===base.origin&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/storage\/v1\/object\/public\/(kombax-public-media|club-public-media)\/[a-z0-9/_.-]+\.(webp|png|jpe?g)$/i.test(u.pathname))return u.href;}catch{}
  }
  return '';
}
