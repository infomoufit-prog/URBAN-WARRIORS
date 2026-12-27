import * as resumeToken from '../supabase/functions/_shared/assist-resume-token.mjs';
import * as assistContext from '../supabase/functions/_shared/assist-authorized-context.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import * as gate from '../supabase/functions/_shared/assist-management-gate.mjs';
import {migrationAggregate} from '../supabase/functions/_shared/migration-aggregate.mjs';
import {USAGE_HELP_INSTRUCTIONS,usageHelpContent,usageOutputCap} from '../supabase/functions/_shared/usage-help-guide.ts';
import {selectHelpTopics} from '../supabase/functions/_shared/usage-help-knowledge.js';
const catalog=JSON.parse(readFileSync('supabase/functions/_shared/usage-help-catalog.json','utf8'));
let n=0;
const check=(condition,label)=>{assert.ok(condition,label);n++;};
const id='11111111-1111-4111-8111-111111111111',tenant='club:'+id;
const identity={entity_type:'club',entity_id:id,entity_name:'Demo autorizado',groups:[{nombre:'Boxeo'},{nombre:'Doble'},{nombre:'Doble'}]};
const reqBody={ticket_id:'ticket1',message:'Crea aviso para todos',client_request_id:'request1',specialty:'management',tenant_ref:tenant,management_requested:true,management_consent:true};
for(const message of ['Crea un cargo para mis alumnos','Prepara un aviso','Analiza las fotos','Lee el PDF','Qué pagos faltan','Cuántos alumnos tengo','Show me my payments','Create a class','paga una cuota','Quiero que crees un aviso','Revisa mi cuenta','nombre qa@example.com','Consulta 123456789','Mi saldo','¿Cómo hago esto y luego crea un cargo?','Quiero crear un cargo','Necesito preparar un aviso','Me gustaría registrar alumnos','I want to create a class','Je veux préparer un événement','Quero criar um produto','Ich möchte einen Bericht erstellen','Vorrei creare un prodotto','ช่วยสร้างข้อมูล','Gusto kong gumawa ng report'])check(gate.requiresManagement(message),message);
for(const message of ['¿Cómo creo una sesión?','¿Qué es una cuota?','¿Dónde está Finanzas?','¿Qué es Stripe?','¿Y eso para qué sirve?','Crear una cuenta','Hola','How do I create a class?','Quiero saber qué es una cuota','Necesito entender las licencias'])check(!gate.requiresManagement(message),message);
check(gate.containsPrivateHelpData('qa@example.com'),'private history');check(gate.requiresManagement('hola',{files:[{id:'secret'}]}),'attachment requires recognition');check(!gate.managementConsentState({management_requested:true,management_consent:'true'}).approved,'strict boolean');
const proposal={workflow_id:'club.notice.draft',fields:{title:'Aviso demo',body:'Entrenamiento con normalidad',audience:'todos'}};
check(gate.validateManagementProposal(proposal,identity,'direccion')?.requires_confirmation===true,'valid proposal');
check(gate.validateManagementProposal({workflow_id:'club.charge.oneoff',fields:{}},identity,'direccion')?.type==='workflow_handoff','financial form only');
check(gate.validateManagementProposal({workflow_id:'club.charge.oneoff',fields:{amount:50}},identity,'direccion')===null,'amount never accepted');
const brand={...identity,entity_type:'marca'};
check(gate.validateManagementProposal({workflow_id:'brand.catalog.product',fields:{}},brand,'marca')?.needs_review===true,'brand product native handoff');
check(gate.validateManagementProposal({workflow_id:'brand.campaign.draft',fields:{title:'Fake'}},brand,'marca')===null,'brand no model writes');
check(gate.validateManagementProposal({workflow_id:'federation.licenses',fields:{}},{...identity,entity_type:'federacion'},'federacion')?.type==='workflow_handoff','federation native license handoff');
check(gate.validateManagementProposal({workflow_id:'club.registration',fields:{}},brand,'marca')===null,'no cross identity handoff');
check(gate.validateManagementProposal({workflow_id:'personal.sportId',fields:{}},{...identity,entity_type:'competidor'},'competidor')?.type==='workflow_handoff','competitor personal card handoff');
check(gate.validateManagementProposal({workflow_id:'brand.catalog.product',fields:{}},brand,'competidor')===null,'server identity type required');
for(const [candidate,ctx,role] of [
 [{...proposal,route:'finance'},identity,'direccion'],
 [{...proposal,fields:{...proposal.fields,id}},identity,'direccion'],
 [{...proposal,workflow_id:'__proto__',fields:{}},identity,'direccion'],
 [{...proposal,workflow_id:'club.charge.oneoff'},identity,'direccion'],
 [proposal,identity,'alumno'],
 [proposal,{...identity,entity_type:'marca'},'direccion'],
 [{...proposal,fields:{...proposal.fields,body:'qa@example.com'}},identity,'direccion'],
 [{...proposal,fields:{...proposal.fields,title:'a'.repeat(161)}},identity,'direccion'],
 [{...proposal,fields:{...proposal.fields,audience:'ID real'}},identity,'direccion'],
 [{...proposal,fields:{title:'Aviso'}},identity,'direccion'],
 [{workflow_id:'club.class.create',fields:{group:'Doble',date:'2027-01-03',start:'10:00'}},identity,'direccion'],
 [{workflow_id:'club.class.create',fields:{group:'Boxeo',date:'2027-02-31',start:'10:00'}},identity,'direccion'],
 [{workflow_id:'club.class.create',fields:{group:'Boxeo',date:'2027-01-03',start:'10:00',end:'09:00'}},identity,'direccion'],
 [{workflow_id:'club.schedule.weekly',fields:{group:'Boxeo',date:'2027-01-03',start:'10:00',weekdays:[1,1]}},identity,'direccion']
])check(gate.validateManagementProposal(candidate,ctx,role)===null,'reject invalid '+candidate.workflow_id);
check(gate.validateManagementProposal({workflow_id:'club.schedule.weekly',fields:{group:'Boxeo',date:'2027-01-03',start:'10:00',weekdays:[1,3]}},identity,'secretaria')!==null,'valid weekly');
let calls=[],ctxIdentity=identity,category='MANAGEMENT',tickets=[{ticket_id:'ticket1',category:'MANAGEMENT',tenant_ref:tenant}],role='direccion',usage={input_tokens:40,output_tokens:20},output={assistant_message:'Borrador pendiente; no se ha guardado',proposal},reserve=true,credits=3,remaining=3,configured=true,existingMessages=[],reused=false,priorTicket='ticket1',anonymous=false,files=[];
const fetch=async(url,options={})=>{
 let body=options.body?JSON.parse(options.body):null;calls.push({url,body});
 if(url.endsWith('/auth/v1/user'))return Response.json({id:'qa-user',is_anonymous:anonymous});
 if(url.endsWith('app_kombax_assist_identity_context_fix16'))return Response.json(ctxIdentity);
 if(url.endsWith('app_kombax_ai_credits_r97'))return Response.json({tenant_ref:tenant,available:credits});
 if(url.endsWith('app_kombax_assist_dashboard_v227'))return Response.json({assistance:{remaining,messages_per_conversation:5}});
 if(url.endsWith('app_kombax_assist_messages_v227'))return Response.json(existingMessages);
 if(url.endsWith('app_kombax_customer_ops_tickets_r60'))return Response.json(tickets);
 if(url.endsWith('app_kombax_assist_turn_reserve_v227'))return Response.json(reserve?{ok:true,turn_id:'t1',reused}:{ok:false,reason:'limit'});
 if(url.endsWith('app_kombax_ai_turn_result_r103'))return Response.json({status:'COMPLETED',ticket_id:priorTicket,message:'Respuesta anterior'});
 if(url.endsWith('app_kombax_assist_turn_internal_v227'))return Response.json({category,identity_context:ctxIdentity,management_context:{students_count:2},files,messages:[],model_alias:'existing-server-model',max_output_tokens:500});
 if(url.endsWith('app_usage_help_audience_r274'))return Response.json({kind:'club',type:'club',role,paid:false,userId:'qa-user'});
 if(url.endsWith('app_kombax_assist_turn_complete_v103')||url.endsWith('app_kombax_assist_turn_fail_v227'))return Response.json({ok:true});
 if(url.includes('api.openai.com'))return Response.json({id:'mock-response',output_text:JSON.stringify(output),usage});
 throw Error('Unexpected call '+url);
};
function mount(file){
 const source=readFileSync(file,'utf8').replace(/^import .*;\r?\n/gm,'');
 let handler;
 vm.runInNewContext(stripTypeScriptTypes(source),{...resumeToken,...assistContext,...gate,migrationAggregate,USAGE_HELP_INSTRUCTIONS,usageHelpContent,usageOutputCap,catalog,selectHelpTopics,Deno:{env:{get:k=>({SUPABASE_URL:'https://mock.invalid',SUPABASE_ANON_KEY:'mock-anon',SUPABASE_SERVICE_ROLE_KEY:'mock-service',OPENAI_API_KEY:configured?'mock-provider':''}[k])},serve:fn=>handler=fn},fetch,Request,Response,URL,AbortSignal,Uint8Array,btoa,console});
 return handler;
}
const assist=mount('supabase/functions/kombax-assist-r38/index.ts'),free=mount('supabase/functions/kombax-usage-help/index.ts');
async function call(handler,body){calls=[];const r=await handler(new Request('https://mock.invalid',{method:'POST',headers:{authorization:'Bearer mock'},body:JSON.stringify(body)}));return [r.status,await r.json()];}
const noReserve=()=>!calls.some(c=>/reserve|openai|storage/.test(c.url));
let r=await call(assist,{...reqBody,specialty:'usage'});check(r[0]===409&&noReserve(),'paid usage cannot process management');
r=await call(free,{message:reqBody.message,tenant_ref:tenant,request_id:'11111111-1111-4111-8111-111111111111'});check(r[0]===409&&noReserve(),'free usage cannot process management');
r=await call(free,{message:'Hola',tenant_ref:tenant,request_id:'11111111-1111-4111-8111-111111111111',usage_history:[{role:'assistant',content:'qa@example.com'}]});check(r[0]===409&&noReserve(),'free prior private data never provider');
r=await call(assist,{...reqBody,management_consent:false});check(r[0]===409&&noReserve(),'consent absent');
r=await call(assist,{...reqBody,tenant_ref:'club:invalid'});check(r[0]===403&&noReserve(),'invalid tenant');
tickets=[];r=await call(assist,reqBody);check(r[0]===403&&noReserve(),'ticket scope mismatch');tickets=[{ticket_id:'ticket1',category:'MANAGEMENT',tenant_ref:tenant}];
r=await call(assist,{action:'management_status',tenant_ref:tenant});check(r[0]===200&&r[1].management_allowed===true&&noReserve(),'status no reservation');
credits=0;r=await call(assist,{action:'management_status',tenant_ref:tenant});check(r[1].management_allowed===false&&noReserve(),'no credits');credits=3;
remaining=0;r=await call(assist,{action:'management_status',tenant_ref:tenant});check(r[1].management_allowed===false&&r[1].management_can_create===false&&noReserve(),'no allowance');
r=await call(assist,{action:'management_status',tenant_ref:tenant,ticket_id:'ticket1'});check(r[1].management_allowed===false&&!r[1].management_can_continue&&noReserve(),'empty existing ticket not continuation');
existingMessages=[{role:'USER',content_text:'PRIVATE'},{role:'ASSISTANT',content_text:'PRIVATE'}];
r=await call(assist,{action:'management_status',tenant_ref:tenant,ticket_id:'ticket1'});check(r[1].management_allowed===true&&r[1].management_can_continue===true&&r[1].management_can_create===false&&r[1].ticket_id==='ticket1'&&!JSON.stringify(r[1]).includes('PRIVATE')&&noReserve(),'exact ticket can continue without new allowance');
r=await call(assist,{action:'management_status',tenant_ref:tenant,ticket_id:'foreign'});check(r[1].management_allowed===false&&!calls.some(c=>c.url.endsWith('app_kombax_assist_messages_v227'))&&noReserve(),'foreign ticket denied before messages');
existingMessages=Array.from({length:5},()=>({role:'ASSISTANT',content_text:'PRIVATE'}));
r=await call(assist,{action:'management_status',tenant_ref:tenant,ticket_id:'ticket1'});check(!r[1].management_can_continue&&noReserve(),'completed turn cap');
existingMessages=[];remaining=3;
r=await call(assist,{action:'management_status',tenant_ref:tenant,ticket_id:'foreign'});check(!r[1].management_allowed&&r[1].management_can_create&&noReserve(),'foreign supplied ticket denied despite separate create eligibility');
ctxIdentity={...identity,entity_id:'22222222-2222-4222-8222-222222222222'};r=await call(assist,{action:'management_status',tenant_ref:tenant});check(r[1].management_allowed===false&&noReserve(),'no resolved scope fallback');
r=await call(assist,reqBody);check(r[0]===403&&!calls.some(c=>c.url.includes('openai'))&&calls.some(c=>c.url.endsWith('fail_v227')),'context change releases reservation');ctxIdentity=identity;
category='MIGRATION';r=await call(assist,reqBody);check(r[0]===403&&!calls.some(c=>c.url.includes('openai')),'ticket category mismatch fails');category='MANAGEMENT';
files=[{storage_path:'private'}];r=await call(assist,reqBody);check(r[0]===403&&!calls.some(c=>/openai|storage/.test(c.url)),'files require Migration channel');files=[];
reserve=false;r=await call(assist,reqBody);check(r[0]===429&&!calls.some(c=>c.url.includes('openai')),'reserve limit');reserve=true;
r=await call(assist,reqBody);check(r[0]===200&&r[1].action?.requires_confirmation===true,'proposal valid and pending');
const model=calls.find(c=>c.url.includes('openai'));const ledger=calls.find(c=>c.url.endsWith('complete_v103'));
check(model.body.store===false&&model.body.model==='existing-server-model'&&!model.body.tools,'server model, no tools');
check(ledger.body.p_usage.input_tokens===40&&ledger.body.p_usage_source==='OPENAI_RESPONSE'&&ledger.body.p_assistant_text===output.assistant_message,'meter official before result');
check(!calls.some(c=>/mutate|save|create|charge|publish|send/.test(c.url)),'no operational RPC write');
output={assistant_message:'Texto',proposal:{...proposal,workflow_id:'club.charge.oneoff'}};r=await call(assist,reqBody);check(!r[1].action,'financial proposal rejected');
output={assistant_message:'Texto',proposal};role='alumno';r=await call(assist,reqBody);check(!r[1].action,'server role denies proposal');role='direccion';
usage={input_tokens:1.5,output_tokens:10};r=await call(assist,reqBody);check(r[0]===502&&!r[1].action&&!calls.some(c=>c.url.endsWith('complete_v103')),'invalid accounting fails closed');usage={input_tokens:40,output_tokens:20};
reused=true;r=await call(assist,reqBody);check(r[0]===200&&!r[1].action&&!calls.some(c=>c.url.includes('openai')),'idempotent prior text only');
priorTicket='other';r=await call(assist,reqBody);check(r[0]===409&&!calls.some(c=>c.url.includes('openai')),'wrong prior ticket not returned');
reused=false;anonymous=true;r=await call(assist,reqBody);check(r[0]===401&&noReserve(),'anonymous rejected');
console.log('PASS '+n+' management consent, routing, scoped reservation, strict preview & usage checks (mock only)');
