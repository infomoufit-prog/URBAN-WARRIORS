import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectAttendanceSessions,canRecordAttendance,canRecordClassCheckin} from '../web/js/core/tester-fixes-r337.js';
const source=readFileSync(new URL('../web/js/modules/training.js',import.meta.url),'utf8');
const section=source.slice(source.indexOf('export async function renderAttendance'),source.indexOf('export async function renderTracking'));
assert.equal((section.match(/renderAttendance\(/g)||[]).length,1,'no full rerender after save');
assert.match(section,/replaceRecord\(sid,mid,st\);toast/);
assert.match(section,/badgeEl\.textContent=label\(st\)/);
assert.match(section,/selector\.value!==sid/);
assert.match(section,/pending\.has\(k\)/);
const future={id:'future',fecha:'2026-12-23',hora_inicio:'18:00',estado:'programada'},near={...future,id:'near',fecha:'2026-12-22'},now=new Date('2026-12-21T18:00:00Z');
assert.equal(selectAttendanceSessions([future,near],'',now).selected,'near');
assert.equal(selectAttendanceSessions([future,near],'future',now).selected,'future');
for(const st of ['presente','ausente','retraso'])assert.equal(canRecordAttendance(future,st,now),false);
assert.equal(canRecordAttendance(future,'ausencia_justificada',now),true);
assert.equal(canRecordAttendance({...future,estado:'cancelada'},'ausencia_justificada',now),false);
const css=readFileSync(new URL('../web/css/kombax-premium.css',import.meta.url),'utf8');
assert.match(css,/\.kx-attendance-premium \.kx-att-action:disabled/);
assert.match(css,/\.kx-att-actions\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
assert.match(css,/\.kx-attendance-premium\).*?\.kx-assist-launcher-shell\{display:none!important\}/);
for(const l of ['es','en','fr','pt','it','de','th','fil']){const c=(await import('../web/js/i18n/locales/'+l+'/club.js')).default.attendance;assert.ok(c&&c.futureHint&&c.saved&&c.checkin);}
console.log('PASS attendance premium: in-place save, future/cancelled rules, mobile controls, eight locales');

const prior={...future,id:'prior',fecha:'2026-12-20',hora_inicio:'12:00'},today={...prior,id:'today',fecha:'2026-12-21'};
assert.equal(canRecordAttendance(prior,'presente',now),true);
assert.equal(canRecordClassCheckin(prior,now),false);
assert.equal(canRecordClassCheckin(today,now),true);
assert.equal(canRecordClassCheckin({...today,hora_inicio:'23:00'},now),false);
assert.equal(canRecordClassCheckin({...today,estado:'cancelada'},now),false);
assert.equal(canRecordClassCheckin({...today,fecha:'2026-12-22',hora_inicio:'00:05'},new Date('2026-12-21T23:10:00Z')),false,'DB UTC day is still previous day');
assert.match(section,/canRecordClassCheckin\(ses,new Date\(\),zone\)/);
assert.match(section,/checkinDayHint/);
assert.match(section,/checkinManualHint/);
assert.doesNotMatch(section,/\['qr','qr'\]|\['nfc','nfc'\]/,'no suggestion of unimplemented camera/NFC');
for(const l of ['es','en','fr','pt','it','de','th','fil']){const c=(await import('../web/js/i18n/locales/'+l+'/club.js')).default.attendance;assert.ok(c.checkinDayHint&&c.checkinManualHint&&c.checkinCodeHelp&&c.checkinInvalidCode);}
console.log('PASS class access today UTC only; prior attendance unchanged; explicit no camera/NFC; all eight locale messages');
