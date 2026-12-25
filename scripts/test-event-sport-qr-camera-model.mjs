import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {sportQrToken,sportCameraQrToken} from '../web/js/core/event-sport-control-model.js';
import {sportQrRasterSize} from '../web/js/core/event-sport-qr-camera.js';
import {qrMatrix} from '../web/js/modules/kombax-event-visuals.js';
import {eventSportControlCopy,eventSportControlKeys} from '../web/js/i18n/event-sport-control-copy.js';
const source=p=>readFileSync(new URL('../'+p,import.meta.url));
const dir='web/assets/vendor/jsqr-1.4.0/',workerSource=source('web/js/core/event-sport-qr-worker.js').toString('utf8');
assert.equal(createHash('sha256').update(source(dir+'jsQR.js')).digest('hex'),'bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859');
assert.equal(createHash('sha256').update(source(dir+'LICENSE')).digest('hex'),'c6596eb7be8581c18be736c846fb9173b69eccf6ef94c5135893ec56bd92ba08');
assert.match(source(dir+'LICENSE').toString('utf8'),/Apache License/);
const uuid='00000000-0000-4000-8000-000000000100',sport='https://kombax.es/sport-id.html#'+uuid,club='ab'.repeat(32);
assert.equal(sportCameraQrToken('sport_id',sport),uuid);
assert.equal(sportCameraQrToken('sport_id',uuid),null);
assert.equal(sportQrToken('sport_id',uuid),uuid); // keyboard reader/manual path retained
assert.equal(sportCameraQrToken('sport_id','https://kombax.es/event-ticket.html#'+uuid),null);
assert.equal(sportCameraQrToken('sport_id','https://kombax.es.evil.test/sport-id.html#'+uuid),null);
assert.equal(sportCameraQrToken('club_card',club),club);assert.equal(sportCameraQrToken('club_card',sport),null);
assert.equal(sportCameraQrToken('unknown',club),null);
assert.deepEqual(sportQrRasterSize(640,480),{width:640,height:480});
for(const [w,h] of [[1920,1080],[1080,1920],[10000,10000],[4000,400]]){const s=sportQrRasterSize(w,h);assert.ok(s&&s.width<=800&&s.height<=800&&s.width*s.height<=480000);}
for(const [w,h] of [[0,0],[64,100000],[Infinity,640],[640,63],[NaN,640]])assert.equal(sportQrRasterSize(w,h),null);
let output=[],imported=0;
const self={location:{href:'https://kombax.test/js/core/event-sport-qr-worker.js'},postMessage:v=>output.push(v)};
const context=vm.createContext({self,URL,ArrayBuffer,Uint8ClampedArray,Uint8Array,Math,Number,importScripts:url=>{assert.equal(url,'https://kombax.test/assets/vendor/jsqr-1.4.0/jsQR.js');imported++;vm.runInContext(source(dir+'jsQR.js').toString('utf8'),context);}});
vm.runInContext(workerSource,context);assert.equal(imported,1);
const send=data=>{output=[];self.onmessage({data});assert.equal(output.length,1);return output[0];};
for(const data of [{}, {pixels:new ArrayBuffer(16),width:640,height:480,method:'sport_id'},{pixels:new ArrayBuffer(801*64*4),width:801,height:64,method:'sport_id'},{pixels:new ArrayBuffer(800*800*4),width:800,height:800,method:'sport_id'},{pixels:new ArrayBuffer(64*64*4),width:64,height:64,method:'ticket'}])assert.equal(send(data).ok,false);
function decode(text,method){
 const matrix=qrMatrix(text),width=420,height=420,scale=8,offset=Math.floor((width-matrix.length*scale)/2),pixels=new Uint8ClampedArray(width*height*4).fill(255);
 for(let y=0;y<matrix.length;y++)for(let x=0;x<matrix.length;x++)if(matrix[y][x])for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){const i=((offset+y*scale+dy)*width+offset+x*scale+dx)*4;pixels[i]=pixels[i+1]=pixels[i+2]=0;}
 const v=send({pixels:pixels.buffer,width,height,method});assert.equal(v.ok,true);assert.ok(pixels.every(x=>x===0));return v.result;
}
assert.equal(decode(sport,'sport_id'),sport);assert.equal(decode(club,'club_card'),club);
assert.equal(decode('https://kombax.es/event-ticket.html#'+uuid,'sport_id'),null);
assert.equal(decode(uuid,'sport_id'),null);
assert.equal(decode(club,'sport_id'),null);
const paid='KXEVT:'+uuid,free='KXFREE:'+uuid;
assert.equal(decode(paid,'event_ticket'),paid);assert.equal(decode(free,'event_ticket'),free);
assert.equal(decode(sport,'event_ticket'),null);assert.equal(decode(club,'event_ticket'),null);assert.equal(decode(uuid,'event_ticket'),null);assert.equal(decode('https://evil.test/#'+uuid,'event_ticket'),null);
assert.equal(decode(paid,'sport_id'),null);assert.equal(decode(free,'club_card'),null);
assert.equal(sportCameraQrToken('event_ticket',paid),paid);assert.equal(sportCameraQrToken('event_ticket','kxfree:'+uuid.toUpperCase()),free);assert.equal(sportCameraQrToken('event_ticket',uuid),null);
assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage|indexedDB|MediaRecorder|console\.(?:log|error|warn)/.test(workerSource));
for(const lang of ['es','en','fr','pt','it','de','th','fil'])for(const key of eventSportControlKeys)assert.ok(eventSportControlCopy(key,lang),lang+' '+key);
console.log('PASS pinned exact source/license, bounds and invalid buffer rejection, QR domain/type filtering, actual decoder on synthetic raster, frame wiped, no network/storage/log calls, 8 localizations');
