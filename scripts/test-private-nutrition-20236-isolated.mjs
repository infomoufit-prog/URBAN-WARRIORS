import assert from 'node:assert/strict';
import {makeNutritionFixture} from './fixtures/nutrition-20236-pglite.mjs';
import {nutritionDay} from '../web/js/core/nutrition-model-20236.js';
import {readFileSync} from 'node:fs';
const {db,act,q,id,A,B,MIN,COACH,UNASSIGNED,DIRECTOR,COMP,PRO,C,D,M,OM,YM,CP,PP,G,W,EVENT,PART,PREP,EV2,PART2,PREP2,PUB,PUBPART,PUBPREP,SP,BAD}=await makeNutritionFixture({forceCivilMismatch:true});let checks=0;
const pass=(ok,msg)=>{assert.ok(ok,msg);checks++;};async function denied(fn){let rejected=false;try{await fn()}catch{rejected=true;}pass(rejected,'must reject');}
await db.exec('reset role');
const boundaries=[
 ['2026-12-28T22:59:59Z','2026-12-28','2026-12-29'],
 ['2026-12-28T23:00:00Z','2026-12-29','2026-12-30'],
 ['2026-07-14T21:59:59Z','2026-07-14','2026-07-15'],
 ['2026-07-14T22:00:00Z','2026-07-15','2026-07-16'],
 ['2026-03-29T00:59:59Z','2026-03-29','2026-03-30'],
 ['2026-03-29T01:00:00Z','2026-03-29','2026-03-30'],
 ['2026-10-25T00:59:59Z','2026-10-25','2026-10-26'],
 ['2026-10-25T01:00:00Z','2026-10-25','2026-10-26']
];
for(const [instant,day,tomorrow] of boundaries){
 pass(nutritionDay(new Date(instant))===day,'web civil day at midnight/DST '+instant);
 pass(await q('kx_nutrition_private.valid_range_at($1,$1,$2)',[day,instant]),'SQL same civil day '+instant);
 pass(!(await q('kx_nutrition_private.valid_range_at($1,$1,$2)',[tomorrow,instant])),'SQL rejects future civil day '+instant);
}
const instant='2026-12-28T23:00:00Z';
pass(await q("kx_nutrition_private.valid_range_at('2026-10-29','2026-12-29',$1)",[instant]),'61-day difference inclusive');
pass(!(await q("kx_nutrition_private.valid_range_at('2026-10-28','2026-12-29',$1)",[instant])),'62-day difference rejected');
pass(await q("kx_nutrition_private.valid_range_at('2021-12-29','2021-12-29',$1)",[instant]),'five years inclusive');
pass(!(await q("kx_nutrition_private.valid_range_at('2021-12-28','2021-12-28',$1)",[instant])),'five year lower bound exact');
pass(!(await q("kx_nutrition_private.valid_range_at('2026-12-29','2026-12-28',$1)",[instant])),'reverse range rejected');
pass(!(await q("kx_nutrition_private.valid_range_at(null,'2026-12-29',$1)",[instant])),'null boundary rejected');
for(const role of ['anon','authenticated','service_role']){
 await act(A,role);await denied(()=>q('kx_nutrition_private.valid_range_at($1,$1,$2)',['2026-12-29',instant]));await denied(()=>q('kx_nutrition_private.valid_range($1,$1)',['2026-12-29']));
}
await db.exec('reset role');
await assert.rejects(()=>db.exec(readFileSync('supabase/deploy/core_2027_private_nutrition_civil_day_20237_REVIEW.sql','utf8')),/NUTRITION_CIVIL_DAY_DRIFT/);await db.exec('rollback');checks++;
const today=await q("(statement_timestamp() at time zone 'Europe/Madrid')::date::text"),start=await q("((statement_timestamp() at time zone 'Europe/Madrid')::date-interval '29 days')::date::text"),long=await q("((statement_timestamp() at time zone 'Europe/Madrid')::date-interval '62 days')::date::text");
const context=(k,i)=>q('public.app_kx_nutrition_context_20236($1,$2)',[k,i]);
const consent=(k,i)=>q('public.app_kx_nutrition_consent_20236($1,$2,$3,true)',[k,i,'nutrition-20236.1']);
const report=(k,i,a=start,b=today)=>q('public.app_kx_nutrition_report_20236($1,$2,$3,$4)',[k,i,a,b]);
const mutate=(k,i,op,data,request=id())=>q('public.app_kx_nutrition_mutate_20236($1,$2,$3,$4::jsonb,$5)',[k,i,op,JSON.stringify(data),request]);
const grants=(c,k,i)=>q('public.app_kx_nutrition_coach_grants_20236($1,$2,$3)',[c,k,i]);
const coachReport=(grant,c,k,i)=>q('public.app_kx_nutrition_coach_report_20236($1,$2,$3,$4)',[grant,c,k,i]);
const entry=(x={})=>({id:id(),kind:'meal',day:today,meal:'lunch',food:'Arroz',quantity:200,unit:'g',method:'Cocido',revision:0,...x});
await act(A);pass(!(await context('member',M)).consented,'consent not inferred');await denied(()=>mutate('member',M,'save',entry()));await denied(()=>report('member',M));await denied(()=>consent('member',OM));pass(await consent('member',M),'explicit adult consent');
pass((await context('member',M)).preparations.length===2,'two exact internal prep contexts, no mismatched participant');
await denied(()=>context('prep',BAD));await denied(()=>context('member',OM));await denied(()=>report('member',M,long));
const E=entry(),R=id(),created=await mutate('member',M,'save',E,R);pass(created.id===E.id&&created.revision===1,'create exact row');
pass((await mutate('member',M,'save',E,R)).revision===1,'idempotent');
await denied(()=>mutate('member',M,'save',{...E,food:'Otro'},R));await denied(()=>mutate('prep',PREP,'save',E,id()));await denied(()=>mutate('member',M,'save',{...E,food:'Otro',revision:0}));await denied(()=>mutate('member',M,'save',entry({quantity:0})));await denied(()=>mutate('member',M,'save',entry({quantity:100001})));await denied(()=>mutate('member',M,'save',entry({unit:'kcal'})));
const edited=await mutate('member',M,'save',{...E,revision:1,quantity:210});pass(edited.revision===2,'edit rev');
pass((await report('member',M)).entries[0].quantity===210,'readback edited food quantity');
const P1=entry({food:'Pasta'}),P2=entry({food:'Other prep food'});
await mutate('prep',PREP,'save',P1);await mutate('prep',PREP2,'save',P2);
const tr=entry({kind:'training',activity:'Sparring',minutes:45,intensity:'moderate'});await mutate('prep',PREP,'save',tr);
const prep=await report('prep',PREP);pass(prep.entries.length===2&&prep.entries.some(e=>e.activity==='Sparring'),'prep exact log and self intensity');
pass(prep.weights.length===1&&prep.weights[0].weight_kg===70.25&&!('note'in prep.weights[0])&&!('evidence_path'in prep.weights[0]),'exact prep weigh-in no photo/note or target');
pass(prep.attendance.length===1&&prep.attendance[0].scheduled_minutes===60&&!('intensity'in prep.attendance[0]),'actual same member attendance scheduled duration only');
pass((await report('member',M)).entries.length===1&&(await report('member',M)).weights.length===0,'no cross scope history');
pass((await context('prep',PREP)).candidates.map(x=>x.id).join(',')===COACH,'specific coach only');
await denied(()=>mutate('prep',PREP,'share',{coach_id:DIRECTOR,date_from:start,date_to:today,confirmed:true}));
await denied(()=>mutate('prep',PREP,'share',{coach_id:UNASSIGNED,date_from:start,date_to:today,confirmed:true}));
await denied(()=>mutate('prep',PREP,'share',{coach_id:COACH,date_from:long,date_to:today,confirmed:true}));
await denied(()=>mutate('prep',PREP,'share',{coach_id:COACH,date_from:start,date_to:today,confirmed:false}));
const G1=id(),grant=await mutate('prep',PREP,'share',{coach_id:COACH,date_from:start,date_to:today,confirmed:true},G1);pass(grant.id===G1,'consented range grant');
await act(COACH);await denied(()=>report('prep',PREP));await denied(()=>mutate('prep',PREP,'save',entry()));
pass((await grants(C,'member',M)).length===1,'coach member screen sees exact grant');
pass((await grants(C,'prep',PREP2)).length===0,'not another event');
const shared=await coachReport(G1,C,'prep',PREP);pass(shared.entries.length===2&&shared.weights.length===1&&shared.grant_id===G1,'coach exact granted report');
await denied(()=>coachReport(G1,D,'prep',PREP));await denied(()=>coachReport(G1,C,'prep',PREP2));await denied(()=>coachReport(G1,C,'member',null));await denied(()=>coachReport(G1,C,'arbitrary',PREP));
await act(DIRECTOR);pass((await grants(C,'member',M)).length===0,'director not implicit');await denied(()=>coachReport(G1,C,'prep',PREP));
await act(UNASSIGNED);await denied(()=>coachReport(G1,C,'prep',PREP));await act(B);await denied(()=>coachReport(G1,C,'prep',PREP));
await act(MIN);await denied(()=>context('member',YM));await denied(()=>consent('member',YM));await denied(()=>mutate('member',YM,'save',entry()));
await act('','anon');await denied(()=>context('member',M));await denied(()=>grants(C,'member',M));await denied(()=>coachReport(G1,C,'prep',PREP));
await act(A,'authenticated','no');await denied(()=>report('member',M));
await db.exec(`reset role;update grupos set monitor_principal_id=null where id='${G}'`);await act(COACH);pass((await grants(C,'prep',PREP)).length===0,'removed coach scope invalidates');await denied(()=>coachReport(G1,C,'prep',PREP));
await db.exec(`reset role;update grupos set monitor_principal_id='${COACH}' where id='${G}';update kombax_preparation_access_v216 set status='revoked' where preparation_id='${PREP}'`);await act(COACH);await denied(()=>coachReport(G1,C,'prep',PREP));
await db.exec(`reset role;update kombax_preparation_access_v216 set status='active' where preparation_id='${PREP}'`);await act(A);
pass((await mutate('prep',PREP,'revoke',{id:G1,confirmed:true})).revoked,'athlete revoke');await act(COACH);await denied(()=>coachReport(G1,C,'prep',PREP));
await act(COMP);pass(await consent('competitor',CP),'direct competitor adult private');const cp=entry({food:'Fruta'});await mutate('competitor',CP,'save',cp);pass((await report('competitor',CP)).entries.length===1,'competitor own diary');
pass((await context('competitor',CP)).preparations[0].id===PUBPREP,'competitor linked public preparation');
const PG=id();await mutate('prep',PUBPREP,'save',entry({food:'Yogur'}));await mutate('prep',PUBPREP,'share',{coach_id:PRO,date_from:start,date_to:today,confirmed:true},PG);
await act(PRO);pass((await coachReport(PG,null,'prep',PUBPREP)).weights[0].weight_kg===81,'explicit independent professional preparation coach');await denied(()=>coachReport(PG,C,'prep',PUBPREP));
await act(A);const del=await mutate('member',M,'delete',{id:E.id,revision:2,confirmed:true});pass(del.deleted&&(await report('member',M)).entries.length===0,'delete exact entry');
await act(A);await denied(()=>db.query('select * from kx_nutrition_private.entries'));
await act(COMP);pass(await q('public.app_kx_nutrition_withdraw_20236(true)'),'withdraw consent');
await act(PRO);await denied(()=>coachReport(PG,null,'prep',PUBPREP));await act(COMP);pass(!(await context('competitor',CP)).consented,'withdraw persists');await denied(()=>report('competitor',CP));
await db.exec('reset role');pass((await q("(select count(*)::int from kx_nutrition_private.entries where owner_id='"+COMP+"')"))===0,'withdraw erased logs');
pass((await q("(select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='kx_nutrition_private' and c.relname in ('entries','grants','requests','consents') and c.relrowsecurity)"))===4,'all tables RLS');
// Personal weights are independent of official preparation measurements.
const previousDay=await q("((statement_timestamp() at time zone 'Europe/Madrid')::date-1)::text");
const personal=(x={})=>({id:id(),kind:'weight',day:previousDay,measurement_time:'08:15',weight_kg:71.125,revision:0,...x});
await act(A);const W1=personal(),WR=id();pass((await mutate('member',M,'save',W1,WR)).revision===1,'personal weight saved standalone');
const standalone=await report('member',M);pass(standalone.entries.some(x=>x.kind==='weight'&&x.weight_kg===71.125&&x.measurement_time==='08:15')&&standalone.weights.length===0,'personal weight readback separate from official');
pass((await mutate('member',M,'save',W1,WR)).revision===1,'weight retry stable');
await denied(()=>mutate('member',M,'save',personal({weight_kg:0})));await denied(()=>mutate('member',M,'save',personal({weight_kg:301})));await denied(()=>mutate('member',M,'save',personal({weight_kg:70.1234})));await denied(()=>mutate('member',M,'save',personal({measurement_time:'25:00'})));await denied(()=>mutate('member',M,'save',personal({measurement_time:null})));
await denied(()=>mutate('prep',PREP,'save',{...W1,revision:1,weight_kg:70}));pass((await report('prep',PREP)).weights[0].weight_kg===70.25,'canonical prep unaffected');
pass((await mutate('member',M,'save',{...W1,revision:1,weight_kg:71.3})).revision===2,'edit personal weight');
await act(COACH);await denied(()=>report('member',M));await act(A);const grantWeight=id();await mutate('member',M,'share',{coach_id:COACH,date_from:start,date_to:today,confirmed:true},grantWeight);
await act(COACH);const sharedWeight=await coachReport(grantWeight,C,'member',M);pass(sharedWeight.entries.some(x=>x.kind==='weight'&&x.weight_kg===71.3)&&sharedWeight.weights.length===0,'explicit coach scope reads only shared weight');await denied(()=>coachReport(grantWeight,D,'member',M));await denied(()=>mutate('member',M,'delete',{id:W1.id,revision:2,confirmed:true}));
await act(A);await mutate('member',M,'revoke',{id:grantWeight,confirmed:true});await act(COACH);await denied(()=>coachReport(grantWeight,C,'member',M));await act(A);pass((await mutate('member',M,'delete',{id:W1.id,revision:2,confirmed:true})).deleted,'weight delete');
const W2=personal(),WR2=id();await mutate('member',M,'save',W2,WR2);pass(await q('public.app_kx_nutrition_erase_20236($1,$2,true)',['member',M]),'erase scope');await mutate('member',M,'save',W2,WR2);pass(!(await report('member',M)).entries.some(x=>x.id===W2.id),'late retry cannot resurrect erased data');
await act(COMP);pass(await consent('competitor',CP),'competitor standalone consent');await mutate('competitor',CP,'save',personal());pass((await report('competitor',CP)).entries.some(x=>x.kind==='weight'),'competitor standalone weight');await act(MIN);await denied(()=>mutate('member',YM,'save',personal()));await act('','anon');await denied(()=>mutate('member',M,'save',personal()));
// Dated personal goals are private and not included in an existing coach grant.
const nextDay=await q("((statement_timestamp() at time zone 'Europe/Madrid')::date+10)::text"),goal=(x={})=>({id:id(),goal_kind:'training_log',title:'Registro de sesiones',notes:'DEMO',starts_on:previousDay,ends_on:nextDay,goal_count:4,status:'active',revision:0,...x});
await act(A);const g0=goal(),greq=id();const gs=await mutate('member',M,'goal_save',g0,greq);pass(gs.revision===1&&gs.id===g0.id,'goal saved');pass((await mutate('member',M,'goal_save',g0,greq)).revision===1,'same request idempotent');pass((await context('member',M)).goals[0].progress===0,'no invented progress');
await mutate('member',M,'save',entry({kind:'training',activity:'Técnica',minutes:30,intensity:'light'}));await mutate('prep',PREP,'save',entry({kind:'training',activity:'Other scope',minutes:15,intensity:'light'}));pass((await context('member',M)).goals[0].progress===1,'matching scoped logs only');
const gm=goal({goal_kind:'meal_log',title:'Registrar diario',goal_count:5}),gq=goal({goal_kind:'qualitative',title:'Practicar técnica',goal_count:null});await mutate('member',M,'goal_save',gm);await mutate('member',M,'goal_save',gq);
await mutate('member',M,'save',entry());await mutate('member',M,'save',entry({food:'Fruta'}));const gl=(await context('member',M)).goals;pass(gl.find(x=>x.id===gm.id).progress===1,'meal routine counts distinct dates');pass(gl.find(x=>x.id===gq.id).progress===null,'qualitative no score');
await denied(()=>mutate('member',M,'goal_save',goal({goal_kind:'weight_loss'})));await denied(()=>mutate('member',M,'goal_save',goal({goal_count:0})));await denied(()=>mutate('member',M,'goal_save',goal({status:'fake'})));await denied(()=>mutate('member',M,'goal_save',goal({ends_on:'2099-01-01'})));await denied(()=>mutate('prep',PREP,'goal_save',{...g0,revision:1}));
pass((await mutate('member',M,'goal_save',{...g0,status:'paused',revision:1})).revision===2,'pause user goal');pass((await mutate('member',M,'goal_save',{...g0,status:'completed',revision:2})).revision===3,'mark completed manually');
const gc=id();await mutate('member',M,'share',{coach_id:COACH,date_from:start,date_to:today,confirmed:true},gc);
await act(COACH);await denied(()=>context('member',M));pass(!('goals'in await coachReport(gc,C,'member',M)),'goals not silently shared');await denied(()=>mutate('member',M,'goal_save',goal()));await denied(()=>db.query('select * from kx_nutrition_private.goals'));
await act(A);pass((await mutate('member',M,'goal_delete',{id:g0.id,revision:3,confirmed:true})).deleted,'delete exact goal');pass(!(await context('member',M)).goals.some(x=>x.id===g0.id),'delete persists');
pass(await q('public.app_kx_nutrition_erase_20236($1,$2,true)',['member',M]),'erase goals with scope');pass((await context('member',M)).goals.length===0,'scope goals erased');
await act(COMP);await mutate('competitor',CP,'goal_save',goal());pass((await context('competitor',CP)).goals.length===1,'standalone competitor goal');pass(await q('public.app_kx_nutrition_withdraw_20236(true)'),'withdraw goals');pass((await context('competitor',CP)).goals.length===0,'withdraw erased goals');await act(MIN);await denied(()=>mutate('member',YM,'goal_save',goal()));await act('','anon');await denied(()=>mutate('member',M,'goal_save',goal()));
await db.exec('reset role');pass((await q("(select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='kx_nutrition_private' and c.relname='goals')"))===true,'goals table RLS');
console.log('PASS',checks,'private nutrition SQL isolated checks');await db.close();
