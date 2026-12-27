import assert from 'node:assert/strict';import {assistChargeReadIntent,readAssistCharges} from '../web/js/core/assist-charge-read.js';import {chargeCopy,chargeStatus} from '../web/js/i18n/assist-charge-read-copy.js';
const id='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222';
for(const q of ['Primer cargo','¿Cuál fue el primer cargo?','Muéstrame el último cobro','Dime el primer cargo que hemos creado','Muestra los cargos de 2026','Show the first charge'])assert(assistChargeReadIntent(q),q);
for(const q of ['Crea un cargo','Cómo crear un cargo','Muestra los cargos y cancela el primero','Cuánto hemos cobrado','Dime el saldo'])assert.equal(assistChargeReadIntent(q),null,q);
assert.equal(assistChargeReadIntent('Primer cargo').order,'oldest');assert.equal(assistChargeReadIntent('Último cobro puntual').kind,'oneoff');assert.equal(assistChargeReadIntent('Dime los cargos de María').needsInput,true);assert.equal(assistChargeReadIntent('Dime cargos pendientes').needsInput,true);assert.equal(assistChargeReadIntent('Muestra cargos de 2026').year,2026);assert.equal(assistChargeReadIntent('Muestra cargos alumno: María Test').member,'María Test');
let session={id:'a',club_id:id,rol:'direccion'},calls=[],response={club_id:id,status:'ok',year:null,kind:'all',order:'latest',limit:10,total:1,rows:[{id,kind:'quota',concept:'Fixture',amount_minor:100,state:'pendiente',created_at:'2026-01-01T10:00:00Z',reference:id,demo:false,iban:'should not pass'}]};
const backend={globalReadRpc:async(n,a)=>{calls.push([n,a]);return response;}},options={backend,sessionSource:()=>session,tenantRef:'club:'+id};
const r=await readAssistCharges(options);assert.equal(r.rows[0].amount_minor,100);assert(!('iban' in r.rows[0]));assert.equal(calls.length,1);assert.equal(calls[0][0],'app_kx_assist_charge_read_v1');
response={...response,total:0,rows:[]};assert.equal((await readAssistCharges(options)).total,0);
response={...response,status:'member_ambiguous'};assert.equal((await readAssistCharges(options)).status,'member_ambiguous');
response={...response,club_id:other};await assert.rejects(readAssistCharges(options),/RESPONSE/);
session={...session,rol:'alumno'};let prior=calls.length;await assert.rejects(readAssistCharges(options),/SCOPE/);assert.equal(calls.length,prior);
session={...session,rol:'direccion'};await assert.rejects(readAssistCharges({...options,backend:{globalReadRpc:async()=>{session={...session,club_id:other};return response;}}}),/SCOPE/);
for(const locale of ['es','en','fr','pt','it','de','fil','th']){assert.notEqual(chargeCopy('title',locale),'title');assert.notEqual(chargeStatus('provider_processing',locale),'provider_processing');}
console.log('PASS read-intent exactness, explicit clarification, strict projection, zero/error distinction, role and delayed context invalidation, 8 languages');
