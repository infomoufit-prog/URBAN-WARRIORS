import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {arenaRows,arenaClubResults} from '../web/js/ui/arena-board.js';
const participants=[{id:'a',estado_inscripcion:'aceptada',competidor_social_profile_id:'public-a',nombre:'Ana',apellidos:'Demo',foto_url:'private-secret',club_origen:'Club A'},{id:'b',estado_inscripcion:'pendiente',competidor_social_profile_id:'private-b',nombre:'Berta'}];
const fight={id:'f',orden:1,estado:'finalizado',resultado_estado:'provisional',resultado:'private result',ganador_participante_id:'a',participante_a_id:'a',participante_b_id:'b',a_nombre:'Ana',b_nombre:'Berta',a_foto_url:'https://example.com/public.jpg'};
let r=arenaRows([fight],participants)[0];
assert.equal(r.result,'');assert.equal(r.winner,'');assert.equal(r.a.profile,'public-a');assert.equal(r.b.profile,'');
r=arenaRows([{...fight,resultado_estado:'oficial'}],participants)[0];assert.equal(r.winner,'a');assert.equal(r.state,'done');
r=arenaRows([fight],participants,true)[0];assert.equal(r.a.name,'Ana Demo');assert.equal(r.a.photo,'');assert.equal(r.a.profile,'');assert.equal(r.winner,'a');
assert.equal(arenaRows([{...fight,estado:'cancelado'}],participants).length,0);
assert.deepEqual(arenaRows([{...fight,id:'2',orden:2},fight],participants).map(x=>x.id),['f','2']);
for(const p of ['js/ui/arena-board.js','js/modules/events.js','js/modules/kombax-events.js','js/core/club-navigation.js','js/modules/fight-desk-review.js'])assert.equal(readFileSync('web/'+p,'utf8'),readFileSync('android/app/src/main/assets/www/'+p,'utf8'),p+' Android parity');
console.log('PASS Arena projection, provisional privacy, ordering, private photo isolation and source parity');

const official=arenaRows([{...fight,resultado_estado:'oficial',a_club:'Club A',b_club:'Club B'}],participants);
assert.deepEqual(arenaClubResults(official),[{club:'Club A',wins:1,losses:0},{club:'Club B',wins:0,losses:1}]);
assert.deepEqual(arenaClubResults(arenaRows([{...fight,a_club:'Club A',b_club:'Club B'}],participants)),[]);
console.log('PASS club ranking excludes provisional results');
