import assert from 'node:assert/strict';import vm from 'node:vm';import {stripTypeScriptTypes} from 'node:module';import {readFileSync} from 'node:fs';
const src=readFileSync('supabase/functions/invite-email/index.ts','utf8').replace(/^import .*edge-runtime.*;\r?\n/,'');let handler,type='equipo',expiry='2000-01-01T00:00:00Z',state='pendiente',authorized=true,calls=[],sends=0,updates=0,claims=0;
const id='00000000-0000-4000-8000-000000000001';
const fetch=async(url,opts)=>{calls.push(url);if(url.includes('email_payload')){assert.equal(opts.headers.authorization,'Bearer fixture-caller');if(!authorized)return Response.json({message:'denied'},{status:403});
return Response.json({id,tipo:type,estado:state,expira_en:expiry,email:'fixture@fixture-kombax-mail.com',codigo:'DEMO-ONLY',nombre:'QA',rol:'monitor',club_slug:'fixture',club_nombre:'Club QA',federation_name:'Federation QA'});}
 if(url.includes('claim_email')){claims++;return Response.json({status:'claimed',attempt_id:'fixture-attempt'})}if(url.includes('finish_email')||url.includes('email_estado')||url.includes('email_state')){updates++;return Response.json(true)}if(url.includes('api.resend.com')){sends++;return Response.json({id:'provider-fixture'})}throw Error('Unexpected mocked URL')};
vm.runInNewContext(stripTypeScriptTypes(src),{Deno:{env:{get:n=>({SUPABASE_URL:'https://fixture.invalid',SUPABASE_ANON_KEY:'fixture',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',KOMBAX_WEB_URL:'https://fixture.invalid',RESEND_API_KEY:'fixture-resend'}[n])},serve:fn=>handler=fn},fetch,Response,Request,URL,URLSearchParams,AbortSignal,console});
const make=()=>new Request('https://fixture.invalid',{method:'POST',headers:{authorization:'Bearer fixture-caller','content-type':'application/json'},body:JSON.stringify(type==='federation_team'?{federation_invitation_id:id}:{invitation_id:id})});
let checked=0;
for(type of ['equipo','federation_team','alumno']){
 for(expiry of ['2000-01-01T00:00:00Z','2000-01-01T01:00:00+01:00',undefined,'bad-date']){
  const before=[sends,updates,claims],r=await handler(make()),out=await r.json();console.log('OBSERVED',type,expiry??'missing',r.status,sends-before[0]);
  assert.equal(r.status,409);assert.equal(out.error,'invite_expired');assert.deepEqual([sends,updates,claims],before);checked+=3;
 }
 expiry='2099-01-01T01:00:00+01:00';const before=sends;for(state of ['aceptada','revocada','cancelled','expired']){const denied=await handler(make());assert.equal(denied.status,409);assert.equal(sends,before);checked+=2;}state='pendiente';
 authorized=false;const unauth=await handler(make());assert.equal(unauth.status,403);assert.equal(sends,before);checked+=2;authorized=true;
 const good=await handler(make());assert.equal(good.status,200);assert.equal(sends,before+1);checked+=2;
}
console.log('PASS '+checked+' invite expiry cases all types; provider mocked/no real email');
const {verifiedTeamAdmin}=await import('../web/js/core/team-admin-verified.js');
const club='fixture-club',email='fixture@fixture-kombax-mail.com',role='monitor';let session={id:'fixture-account',club_id:club,scope:'club',rol:'direccion',active_club_role:'direccion',roles:['direccion']};
let item={id,club_id:club,email,rol:role,coordinacion:false,estado:'pendiente',tipo_invitacion:'equipo',email_estado:'pendiente',expira_en:'2099-12-01T10:00:00Z'},clientSends=0;
const team=verifiedTeamAdmin({backend:{select:async()=>[{...item}]},sessionSource:()=>session});
const mockSend=async()=>{clientSends++;item.email_estado='enviado';return {ok:true,invitation_id:id,provider_accepted:true,tracking_recorded:true}};
for(const value of [undefined,'bad-date','2000-01-01T00:00:00Z']){item.expira_en=value;await assert.rejects(()=>team.sendInvite(id,email,role,mockSend),/KX_TEAM_INVITE_UNVERIFIED/);assert.equal(clientSends,0);checked+=2;}
item.expira_en='2099-12-01T11:00:00+01:00';item.email_estado='enviado';assert.deepEqual(await team.sendInvite(id,email,role,mockSend),{accepted:true,tracked:true,duplicate:true});assert.equal(clientSends,0);checked+=2;
item.email_estado='pendiente';assert.deepEqual(await team.sendInvite(id,email,role,mockSend),{accepted:true,tracked:true});assert.equal(clientSends,1);checked+=2;
session={...session,club_id:'other-club'};await assert.rejects(()=>team.sendInvite(id,email,role,mockSend),/KX_TEAM_CONTEXT_CHANGED/);assert.equal(clientSends,1);checked+=2;
console.log('PASS '+checked+' total expiry/verified team readback assertions, already-sent deduped without real provider');
