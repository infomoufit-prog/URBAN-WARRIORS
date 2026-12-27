import assert from 'node:assert/strict';
import {createConversationFlow,parseConversationField,isConversationCancel,extractConversationLabels} from '../web/js/core/assist-conversation-flow.js';
import {conversationReadIntent,projectConversationRead} from '../web/js/core/assist-conversation-read.js';
import {assistConversationReadLabels} from '../web/js/i18n/assist-conversation-read-copy.js';
import {assistConversationCopy,neutralProviderCopy} from '../web/js/i18n/assist-conversation-copy.js';
const specs=[{key:'name',type:'text',required:true},{key:'date',type:'date',required:true},{key:'amount',type:'decimal',required:false}];
const flow=createConversationFlow(specs,{name:'DEMO'});
assert.equal(flow.next().key,'date');assert.equal(flow.submit('32/12/2027').status,'invalid');assert.equal(flow.submit('28/12/2027').status,'next');assert.equal(flow.next().key,'amount');assert.equal(flow.submit('omitir').status,'done');assert.deepEqual(flow.values(),{name:'DEMO',date:'2027-12-28'});
assert.equal(parseConversationField({type:'entity',options:[{label:'Club A',value:'secret-id'}]},'secret-id').ok,false);
assert.equal(parseConversationField({type:'entity',options:[{label:'Club A',value:'secret-id'}]},'club a').value,'secret-id');
assert.equal(parseConversationField({type:'choice',options:[{label:'Todos',value:'todos'}]},'todos').value,'todos');
assert.equal(parseConversationField({type:'text'},'API key: abc').ok,false);
assert.ok(isConversationCancel('Cancelar'));flow.cancel();assert.deepEqual(flow.values(),{});
assert.deepEqual(conversationReadIntent('Cuántos alumnos activos tenemos',{kind:'club',type:'club'}),{kind:'club_people',period:{}});
assert.equal(conversationReadIntent('Cuántos alumnos tenemos y crea un cobro',{kind:'club'}),null);
assert.equal(conversationReadIntent('Cuántos alumnos tenemos',{kind:'profile',type:'marca'}),null);
assert.deepEqual(projectConversationRead({people:{active_members:5,active_groups:null},secret:{email:'private'}},'es'),[{label:'Alumnos activos',display:'5'},{label:'Grupos activos',display:'—'}]);
for(const l of ['es','en','fr','it','pt','de','fil','th'])for(const k of ['welcome','import','help','expand','collapse','prompt','review','confirm','unsupported','consent','free','memberName'])assert.ok(assistConversationCopy(k,l));
assert.equal(Object.keys(assistConversationReadLabels).length,8);for(const [locale,labels] of Object.entries(assistConversationReadLabels)){assert.equal(labels.length,51,locale);assert.ok(labels.every(x=>typeof x==='string'&&x.trim().length),locale);}
assert.doesNotMatch(neutralProviderCopy('gestión GPT','es'),/GPT/);
console.log('PASS conversational fields, exact choices, cancellation, sensitive text, native read scope, eight locales and provider-neutral copy');

assert.deepEqual(extractConversationLabels([{key:'nombre',label:'Nombre'},{key:'apellidos',label:'Apellidos'}],'Alta alumno Nombre: Ana, Apellidos: Demo'),{nombre:'Ana',apellidos:'Demo'});
assert.deepEqual(extractConversationLabels([{key:'nombre',label:'Nombre'}],'Nombre: Ana; Nombre: Otra'),{});
