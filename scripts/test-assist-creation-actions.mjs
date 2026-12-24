import assert from 'node:assert/strict';
import {assistCreationIntent,creationScope,sameCreationScope,CREATE_FORMS} from '../web/js/core/assist-actions.js';
import {assistActionCopy} from '../web/js/i18n/assist-actions-copy.js';
import {setLocale} from '../web/js/i18n/index.js';
const id='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222';
const tenant='club:'+id, session={id:'a',club_id:id,scope:'club',rol:'direccion',active_club_role:'direccion',roles:['direccion','alumno'],club:{nombre:'Club test'}};
for(const [query,kind] of [['Crea una clase mañana a las 9','class'],['Dar de alta un alumno','student'],['Crear un evento','event'],['Crea un aviso para alumnos','notice'],['Create a class','class'],['Créer un cours','class'],['Criar uma aula','class'],['Crea una lezione','class'],['Erstelle einen Unterricht','class'],['Gumawa ng klase','class'],['สร้างคลาส','class']])assert.deepEqual(assistCreationIntent(query),{kind,blocked:false},query);
for(const query of ['No crees una clase','Crea alumno y evento','Crea alumno y envía invitación','Crea un evento y cobra 15 euros','Crea clase y cancela el resto'])assert.equal(assistCreationIntent(query)?.blocked,true,query);
assert.equal(assistCreationIntent('Qué identidad y permisos necesito para crear una clase'),null);
assert.equal(assistCreationIntent('Dame el resumen financiero'),null);
for(const q of ['Dame los nuevos alumnos','Cuántas clases nuevas hay','Lista publicaciones','Crea una lista de alumnos'])assert.equal(assistCreationIntent(q),null,q);
assert.deepEqual(assistCreationIntent('Nuevo alumno'),{kind:'student',blocked:false});
assert.equal(assistCreationIntent('Crea un aviso para alumnos y crea evento')?.blocked,true);
for(const kind of Object.keys(CREATE_FORMS)){
 const scope=creationScope(session,tenant,kind);assert.ok(scope,kind);
 assert.equal(creationScope({...session,rol:'alumno',active_club_role:'alumno'},tenant,kind),null);
 assert.equal(creationScope({...session,rol:'familia',active_club_role:'familia'},tenant,kind),null);
 assert.equal(creationScope({...session,support_mode:true},tenant,kind),null);
 assert.equal(creationScope(session,'club:'+other,kind),null);
 assert.equal(creationScope({...session,active_club_role:'alumno'},tenant,kind),null);
 assert.equal(sameCreationScope(scope,creationScope({...session,id:'b'},tenant,kind)),false);
}
const global={id:'a',scope:'kombax',rol:'kombax'},profile={profileId:other,type:'federacion',name:'Federación QA',modules:['organizer_events']};
assert.ok(creationScope(global,'profile:'+other,'event',profile));
assert.equal(creationScope(global,'profile:'+id,'event',profile),null);
assert.equal(creationScope(global,'profile:'+other,'student',profile),null);
assert.equal(creationScope(global,'profile:'+other,'event',{...profile,modules:[]}),null);
for(const locale of ['es','en','fr','pt','it','de','th','fil']){setLocale(locale,{persist:false});for(const key of ['preview','identity','request','local','manual','open','cancel','blocked','denied','changed','unavailable','class','student','event','notice','classInfo','studentInfo','eventInfo','noticeInfo'])assert.ok(assistActionCopy(key)!==key,locale+key);}
console.log('PASS deterministic creation actions, role/tenant isolation, no implied permission and all 8 locales');
