// Explicit allowlist of public presentation artwork already packaged with the three published events.
// No participant portraits, youth imagery, private gallery paths or arbitrary local files.
export const PUBLIC_EVENT_ART=Object.freeze({
 'noche-impacto-barcelona':Object.freeze(['poster.webp','banner.webp','fight-card-full.webp','main-event.webp','co-main.webp','undercard.webp','album-promo.webp','press-day.webp','highlights.webp','results.webp','tickets-venue.webp']),
 'urban-warriors-jiujitsu-interclub':Object.freeze(['poster.webp','banner.webp','main-event.webp','registrations.webp','album-official.webp','results-highlights.webp']),
 'urban-warriors-muay-thai-seminar':Object.freeze(['poster.webp','banner.webp','album-01-clinch.webp','album-02-knee-technique.webp'])
});
const local=/^(?:\.\/|\/)?assets\/demo-events\/([a-z0-9-]+)\/([a-z0-9-]+\.webp)$/;
export function publicEventArt(value){
 const s=String(value||'').trim(),m=local.exec(s);
 if(m&&Object.hasOwn(PUBLIC_EVENT_ART,m[1])&&PUBLIC_EVENT_ART[m[1]].includes(m[2]))return '/assets/public-event-art/'+m[1]+'/'+m[2];
 try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return '';
 if(u.hostname!=='poggsobhtutbuagjiydc.supabase.co'||!/^\/storage\/v1\/object\/public\/(kombax-public-media|club-public-media)\/[a-z0-9/_.-]+\.(webp|png|jpe?g)$/i.test(u.pathname))return '';
 return u.href;}catch{return '';}
}
export function publicEventGallery(poster){
 const m=/^\/assets\/public-event-art\/([a-z0-9-]+)\/poster\.webp$/.exec(poster||'');
 return m&&Object.hasOwn(PUBLIC_EVENT_ART,m[1])?PUBLIC_EVENT_ART[m[1]].filter(file=>file!=='poster.webp'&&file!=='banner.webp').map(file=>'/assets/public-event-art/'+m[1]+'/'+file):[];
}
