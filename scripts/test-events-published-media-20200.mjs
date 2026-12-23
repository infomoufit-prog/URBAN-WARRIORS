import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {approvedPackagedEventArt,eventDisplayImage,publicEventVisual,PUBLIC_EVENT_ART_SLUGS} from '../web/js/core/public-event-art-r337.js';
for(const slug of PUBLIC_EVENT_ART_SLUGS)for(const kind of ['banner','poster']){
 const old='./assets/demo-events/'+slug+'/'+kind+'.webp', next='./assets/public-event-art/'+slug+'/'+kind+'.webp';
 assert.equal(approvedPackagedEventArt(old),next);
 assert.equal(approvedPackagedEventArt('https://kombax.es/'+old.slice(2)),next);
 assert.equal(eventDisplayImage(old),next);
 assert.equal(publicEventVisual({poster_url:old}),next);
 assert.ok(existsSync(new URL('../web/'+next.slice(2),import.meta.url)));
}
const removed='./assets/demo-events/noche-impacto-barcelona/fighter-hugo-salvatierra.webp';
assert.equal(eventDisplayImage(removed),'');
assert.equal(eventDisplayImage(removed,{allowExamples:true}),removed);
assert.equal(eventDisplayImage('https://kombax.es/assets/demo-events/noche-impacto-barcelona/club-fenix-logo.webp'),'');
const remote='https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/kombax-public-media/club/event/banner.webp';
assert.equal(eventDisplayImage(remote),remote);
assert.equal(publicEventVisual({banner_url:remote}),remote);
assert.equal(publicEventVisual({banner_url:'https://example.com/assets/demo-events/noche-impacto-barcelona/banner.webp'}),'');
assert.equal(publicEventVisual({banner_url:'./assets/demo-events/other-event/banner.webp'}),'');
const src=readFileSync(new URL('../web/js/modules/kombax-events.js',import.meta.url),'utf8');
assert.match(src,/safeImage=value=>eventDisplayImage\(value,\{allowExamples:examplesAllowed\(\)\}\)/);
assert.match(src,/if\(local&&examplesAllowed\(\)\)return local/);
assert.match(src,/bindFightImageFallbacks\(host\);bindEventCoverFallbacks\(host\)/);
assert.match(src,/if\(examplesAllowed\(\)&&event.slug===URBAN_WARRIORS_JIUJITSU_DEMO_SLUG\)/);
assert.match(src,/if\(examplesAllowed\(\)&&event.slug===URBAN_WARRIORS_MUAY_THAI_SEMINAR_SLUG\)/);
console.log('PASS published event media: six approved assets, safe production fallback, local-only demo galleries, real uploads preserved');
