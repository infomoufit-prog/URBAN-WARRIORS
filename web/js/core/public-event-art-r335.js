// Published event artwork only. Never resolve a private bucket path or arbitrary relative asset.
const publishedArt=/^(?:\.\/|\/)?assets\/demo-events\/(noche-impacto-barcelona|urban-warriors-jiujitsu-interclub|urban-warriors-muay-thai-seminar)\/(poster|banner)\.webp$/;
export function publicEventArt(value){
 const s=String(value||'').trim(),m=publishedArt.exec(s);
 if(m)return '/assets/public-event-art/'+m[1]+'/'+m[2]+'.webp';
 try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return '';
 if(u.hostname!=='poggsobhtutbuagjiydc.supabase.co'||!/^\/storage\/v1\/object\/public\/(kombax-public-media|club-public-media)\//.test(u.pathname))return '';
 return u.href;}catch{return '';}
}
