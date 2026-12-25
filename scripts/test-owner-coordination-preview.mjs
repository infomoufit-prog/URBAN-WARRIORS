import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
let handler, enabled=true, authenticated=true, owner=true, failPeer=false, models=[], starts=[], completed=[], calls=[];
const reply={assistant_message:'KX-QA-SYNTHETIC',risk_level:'low',confidence:.95,findings:[],next_steps:[],document_checks:[],proposed_action:{action:'recommend_status',status:'verified',requires_human:false}};
const fetch=async(url,opts={})=>{
  calls.push(url);const body=opts.body?JSON.parse(opts.body):{};
  if(url.endsWith('/auth/v1/user'))return new Response(JSON.stringify({id:'qa-owner'}),{status:authenticated?200:401});
  if(url.endsWith('/app_kombax_owner_agent_turn_start_r105')){starts.push(body);return owner?Response.json({turn_id:'turn-'+starts.length,conversation_id:'conversation-'+starts.length}):new Response('{}',{status:403});}
  if(url.endsWith('/app_kombax_owner_verification_context_r118'))return Response.json({context:{counts:{clubs:3}},history:[{message:'PRIVATE-HISTORY-QA'}],documents:[{id:'PRIVATE-DOC-QA'}]});
  if(url.endsWith('/app_kombax_owner_insights_r278'))return Response.json({});
  if(url.includes('api.openai.com')){models.push(body);if(failPeer&&models.length===2)throw Error('mock peer failure');return Response.json({id:'response-'+models.length,usage:{input_tokens:1,output_tokens:1},output_text:JSON.stringify({...reply,assistant_message:models.length===1?'KX-QA-SYNTHETIC':'ACK-KX-QA-SYNTHETIC'})});}
  if(url.endsWith('/app_kombax_owner_agent_turn_complete_r105')){completed.push(body);return Response.json({ok:true});}
  throw Error('Unexpected call to '+url);
};
const env={SUPABASE_URL:'https://qa.invalid',SUPABASE_ANON_KEY:'qa-public',SUPABASE_SERVICE_ROLE_KEY:'qa-service',OPENAI_API_KEY:'qa-secret'};
const source=stripTypeScriptTypes(readFileSync('supabase/functions/kombax-owner-agents-r105/index.ts','utf8').replace(/^import .*;\r?\n/gm,''));
vm.runInNewContext(source,{Deno:{env:{get:k=>k==='KOMBAX_OWNER_COORDINATION_ENABLED'?(enabled?'true':'false'):env[k]},serve:fn=>handler=fn},ownerKnowledge:()=>'',ownerInsightSections:()=>[],fetch,Request,Response,Headers,AbortSignal,AbortController,crypto,console:{log(){},error(){}},setTimeout,clearTimeout,btoa});
const req=(extra={})=>new Request('https://qa.invalid',{method:'POST',headers:{authorization:'Bearer owner-session','content-type':'application/json'},body:JSON.stringify({agent:'owner_operations',message:'/coordinar Prueba de colaboración sin datos reales',...extra})});
const reset=()=>{models=[];starts=[];completed=[];calls=[];};
enabled=false;assert.equal((await handler(req())).status,403);assert.equal(models.length,0);enabled=true;
authenticated=false;assert.equal((await handler(req())).status,401);assert.equal(models.length,0);authenticated=true;
owner=false;assert.equal((await handler(req())).status,403);assert.equal(models.length,0);owner=true;reset();
assert.equal((await handler(req({document_ids:['qa-doc']}))).status,400);assert.equal(models.length,0);
let result=await (await handler(req({context_type:'platform_application'}))).json();
assert.equal(result.coordination.status,'completed');assert.equal(models.length,2);assert.ok(models.every(m=>m.instructions.includes('ESTÁNDAR PREMIUM ACUMULATIVO')));assert.equal(starts.length,2);assert.equal(starts[0].p_context_type,'platform_summary');assert.equal(starts[1].p_agent,'pilot_intelligence');assert.equal(starts[1].p_context_type,'pilot_summary');assert.ok(result.message.includes('ACK-KX-QA-SYNTHETIC'));assert.ok(starts[1].p_message.includes('KX-QA-SYNTHETIC'));assert.equal(completed.length,2);assert.ok(completed.every(x=>x.p_proposed_action.action==='none'));assert.ok(models.every(m=>!JSON.stringify(m.input).includes('PRIVATE-HISTORY-QA')&&!JSON.stringify(m.input).includes('PRIVATE-DOC-QA')));assert.ok(!calls.some(u=>/report_from_turn|verification_apply/.test(u)));
reset();failPeer=true;result=await (await handler(req())).json();assert.equal(result.coordination.status,'failed');assert.ok(!result.message.includes('ACK-'));assert.equal(models.length,2);assert.equal(completed.length,2);failPeer=false;
reset();result=await (await handler(req({agent:'pilot_intelligence',message:'/coordinar Genera informe PDF de prueba'}))).json();assert.equal(result.coordination.status,'completed');assert.equal(starts[1].p_agent,'owner_operations');assert.ok(!calls.some(u=>/report_from_turn|verification_apply|owner-report/.test(u)));assert.equal(models.length,2);
console.log('PASS coordinación explícita: feature flag, autenticación, Owner, documentos bloqueados, ambos sentidos, auditoría, no ejecución de acciones, fallo explícito. Proveedor y RPC 100% simulados.');
