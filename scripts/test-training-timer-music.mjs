import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {trainingMusicMarkup,MUSIC_PROVIDERS} from '../web/js/ui/training-timer-music.js';
const html=trainingMusicMarkup('es');
for(const key of ['files','list','play','prev','next','volume','shuffle','repeat','priority','audio'])assert.ok(html.includes('data-music-'+key));
assert.equal(MUSIC_PROVIDERS.length,4);for(const [,url] of MUSIC_PROVIDERS)assert.equal(new URL(url).protocol,'https:');
const ui=await readFile(new URL('../web/js/ui/round-timer.js',import.meta.url),'utf8');
assert.ok(ui.includes("competition?'':trainingMusicMarkup(getLocale())"));assert.ok(ui.includes('music?.duck(buffer.duration*1000)'));assert.ok(ui.includes('music?.dispose()'));
console.log('OK training music static contract');
