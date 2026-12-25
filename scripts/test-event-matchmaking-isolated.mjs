import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openIsolatedPg} from './test-embedded-pg-helper.mjs';
const {db}=await openIsolatedPg({label:'kx-match-control'});const id=n=>'00000000-2021-4000-8000-'+String(n).padStart(12,'0');
const actor=id(2),club=id(3),other=id(4),ev=id(17),fed=id(1),a=id(10),b=id(15),session=id(90);
const source=readFileSync('supabase/deploy/core_2027_event_matchmaking_REVIEW.sql','utf8');
await db.exec(`
create role anon;create role authenticated;create role service_role;create schema auth;create schema kx_event_lifecycle_private;
create table auth.users(id uuid,deleted_at timestamptz,is_anonymous bool,banned_until timestamptz,email_confirmed_at timestamptz);
create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
insert into auth.users values('${actor}',null,false,null,now());insert into auth.sessions values('${session}','${actor}',null);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('app.session',true))$$;
select set_config('app.actor','${actor}',false);select set_config('app.session','${session}',false);
create table public.clubes(id uuid,activo bool);create table public.miembros_club(club_id uuid,perfil_id uuid,activo bool,rol text,coordinacion bool);insert into public.clubes values('${club}',true),('${other}',true);insert into public.miembros_club values('${club}','${actor}',true,'direccion',false);
create table public.kombax_eventos_publicos(id uuid,creador_tipo text,creador_club_id uuid,creador_perfil_directo_id uuid,estado text,tipo text,fecha_inicio timestamptz,fecha_fin timestamptz);
insert into public.kombax_eventos_publicos values('${ev}','club','${club}',null,'inscripciones_cerradas','velada',now()+interval '1 hour',now()+interval '2 hours');
create function kx_event_lifecycle_private.assert_save_actor(e uuid,t text,s uuid) returns void language plpgsql as $$begin if auth.uid() is distinct from '${actor}'::uuid or not exists(select 1 from public.kombax_eventos_publicos x where x.id=e and x.creador_tipo=t and x.creador_club_id=s) then raise exception 'DENIED';end if;end$$;
create table public.kombax_evento_participantes_publicos(id uuid,evento_id uuid,estado_inscripcion text,origen text,nombre_publico text,disciplina text,categoria text,competidor_social_profile_id uuid,club_social_profile_id uuid,club_nombre text);
create table public.kombax_social_perfiles(id uuid,visible bool,estado text,perfil_directo_id uuid);
create table public.perfiles_kombax_directos(id uuid,perfil_id uuid,tipo text,estado text,publico bool,verificacion_estado text,moderacion_estado text,fecha_nacimiento_verificada date,nombre_publico text);
create table public.kombax_account_private_r117(perfil_id uuid,fecha_nacimiento date);
create table public.kombax_fighter_discovery_v221(competitor_profile_id uuid,social_profile_id uuid,discoverable bool,disciplines text[],competition_level text,fight_count_declared int);
create table public.kombax_event_official_weigh_ins_v218(id uuid default gen_random_uuid(),event_source text,public_event_id uuid,public_participant_id uuid,weight_kg numeric,weighed_at timestamptz,verified_by uuid,locked_at timestamptz);
create table public.kx_sport_athletes_r280(id uuid,competitor_id uuid,account_id uuid,visible bool);
create table public.kx_sport_licenses_r280(athlete_id uuid,issuer_id uuid,kind text,status text,verified_at timestamptz,valid_from date,valid_until date,discipline text,category text);
create table public.kombax_evento_combates_publicos(id uuid,evento_id uuid,participante_a_id uuid,participante_b_id uuid,estado text,visible_publico bool);
create table public.app_mutation_requests(request_id uuid);
create function public.app_kombax_eventos_mutate_v253(op text,p jsonb,r uuid) returns jsonb language plpgsql as $$declare f uuid:=gen_random_uuid();begin insert into public.kombax_evento_combates_publicos values(f,(p->>'evento_id')::uuid,(p->>'participante_a_id')::uuid,(p->>'participante_b_id')::uuid,p->>'estado',(p->>'visible_publico')::boolean);insert into public.app_mutation_requests values(r);return jsonb_build_object('ok',true,'data',jsonb_build_object('id',f));end$$;
insert into public.perfiles_kombax_directos values('${fed}','${actor}','federacion','activo',true,'verificado','normal',null,'DEMO FED');
`);
for(const [i,reg,clubId,weight,count] of [[0,a,club,70,6],[1,b,other,71,5]]){
 const d=id(40+i),s=id(50+i),u=id(60+i),at=id(70+i);
 await db.exec(`insert into auth.users values('${u}',null,false,null,now());insert into public.kombax_evento_participantes_publicos values('${reg}','${ev}','aceptada','kombax','DEMO ${i}','Boxeo','Senior 70 kg','${s}','${clubId}','DEMO CLUB ${i}');
 insert into public.kombax_social_perfiles values('${s}',true,'activo','${d}');
 insert into public.perfiles_kombax_directos values('${d}','${u}','competidor','activo',true,'verificado','normal',current_date-interval '25 years','DEMO ${i}');
 insert into public.kombax_account_private_r117 values('${u}',current_date-interval '25 years');
 insert into public.kombax_fighter_discovery_v221 values('${d}','${s}',true,array['Boxeo'],'amateur',${count});
 insert into public.kombax_event_official_weigh_ins_v218(event_source,public_event_id,public_participant_id,weight_kg,weighed_at,verified_by,locked_at) values('kombax_event','${ev}','${reg}',${weight},now(),'${actor}',now());
 insert into public.kx_sport_athletes_r280 values('${at}','${d}','${u}',true);
 insert into public.kx_sport_licenses_r280 values('${at}','${fed}','competitor','verified',now(),current_date-1,current_date+1,'Boxeo','Senior 70 kg');`);
}
await db.exec(source);
let assertions=0;
const rules={federation_id:fed,discipline:'Boxeo',category:'Senior 70 kg',reference:'DEMO regulation',min_age:18,max_age:35,max_age_gap:4,min_weight:68,max_weight:72,max_weight_gap:2,min_fights:5,max_weighin_hours:12,different_clubs:true,confirmed:true};
const args=[ev,'club',club],q=async(sql,params=[]) => (await db.query(sql,params)).rows[0].r;
const context=()=>q('select public.app_kx_event_matchmaking_context_v1($1,$2,$3) r',args);
const search=(r=rules,anchor=a)=>q('select public.app_kx_event_matchmaking_search_v1($1,$2,$3,$4,$5::jsonb) r',[...args,anchor,JSON.stringify(r)]);
const propose=(confirm=true,r=rules,c=b,request=id(91))=>q('select public.app_kx_event_matchmaking_propose_v1($1,$2,$3,$4,$5,$6::jsonb,$7,$8) r',[...args,a,c,JSON.stringify(r),request,confirm]);
const check=async(test)=>{await test();assertions++};
await check(()=>assert.rejects(context(),/MATCHMAKING_DISABLED/));
await db.exec('update kx_event_match_private.release set enabled=true');
await check(async()=>assert.equal((await context()).registrations.length,2));
await check(async()=>assert.equal((await search()).candidates[0].registration_id,b));
await check(async()=>assert.equal((await search()).candidates[0].score,92));
await check(async()=>assert.equal((await search()).candidates[0].age_years,undefined));
await check(async()=>assert.equal((await search({...rules,min_fights:6})).candidates.length,0));
await check(()=>assert.rejects(search({...rules,min_fights:''}),/MATCHMAKING_RULES/));
await check(()=>assert.rejects(search({...rules,min_age:16}),/MATCHMAKING_RULES/));
await check(()=>assert.rejects(search({...rules,confirmed:false}),/MATCHMAKING_RULES/));
await check(async()=>assert.equal((await search({...rules,max_weight_gap:0})).candidates.length,0));
for(const [sql,undo] of [
 [`update public.kombax_fighter_discovery_v221 set fight_count_declared=null where competitor_profile_id='${id(41)}'`,`update public.kombax_fighter_discovery_v221 set fight_count_declared=5 where competitor_profile_id='${id(41)}'`],
 [`update public.kx_sport_licenses_r280 set status='revoked' where athlete_id='${id(71)}'`,`update public.kx_sport_licenses_r280 set status='verified' where athlete_id='${id(71)}'`],
 [`update public.kombax_evento_participantes_publicos set categoria='Otro' where id='${b}'`,`update public.kombax_evento_participantes_publicos set categoria='Senior 70 kg' where id='${b}'`],
 [`update public.kombax_event_official_weigh_ins_v218 set weighed_at=now()-interval '3 days' where public_participant_id='${b}'`,`update public.kombax_event_official_weigh_ins_v218 set weighed_at=now() where public_participant_id='${b}'`],
 [`update public.kombax_account_private_r117 set fecha_nacimiento=current_date-interval '17 years' where perfil_id='${id(61)}'`,`update public.kombax_account_private_r117 set fecha_nacimiento=current_date-interval '25 years' where perfil_id='${id(61)}'`],
 [`update public.kombax_evento_participantes_publicos set club_social_profile_id='${club}' where id='${b}'`,`update public.kombax_evento_participantes_publicos set club_social_profile_id='${other}' where id='${b}'`],
 [`update public.kx_sport_athletes_r280 set visible=false where id='${id(71)}'`,`update public.kx_sport_athletes_r280 set visible=true where id='${id(71)}'`]
]){
 await db.exec(sql);await check(async()=>assert.equal((await search()).candidates.length,0));await check(()=>assert.rejects(propose(),/MATCHMAKING_INELIGIBLE/));await db.exec(undo);
}
for(const [sql,undo] of [
 [`update auth.users set banned_until=now()+interval '1 day' where id='${id(61)}'`,`update auth.users set banned_until=null where id='${id(61)}'`],
 [`update public.kombax_account_private_r117 set fecha_nacimiento=current_date-interval '17 years' where perfil_id='${id(61)}';update public.perfiles_kombax_directos set fecha_nacimiento_verificada=current_date-interval '17 years' where id='${id(41)}'`,`update public.kombax_account_private_r117 set fecha_nacimiento=current_date-interval '25 years' where perfil_id='${id(61)}';update public.perfiles_kombax_directos set fecha_nacimiento_verificada=current_date-interval '25 years' where id='${id(41)}'`]
]){
 await db.exec(sql);await check(async()=>assert.equal(JSON.stringify(await context()).includes('DEMO 1'),false));await check(async()=>assert.equal((await search()).candidates.length,0));await db.exec(undo);
}
await check(()=>assert.rejects(q('select public.app_kx_event_matchmaking_context_v1($1,$2,$3) r',[ev,'club',other]),/MATCHMAKING_SUBJECT/));
await db.exec("update public.clubes set activo=false");await check(()=>assert.rejects(context(),/MATCHMAKING_SUBJECT/));await db.exec("update public.clubes set activo=true");
await db.exec("select set_config('app.session','bad',false)");await check(()=>assert.rejects(context(),/MATCHMAKING_SESSION/));await db.exec(`select set_config('app.session','${session}',false)`);
await db.exec("update public.kombax_eventos_publicos set tipo='federativo'");
await check(()=>assert.rejects(context(),/MATCHMAKING_FEDERATION_BRIDGE_REQUIRED/));
await db.exec(`create function public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid,uuid) returns boolean language sql as $$select $1='${ev}' and $2 in ('${a}','${b}') and $3='club' and $4='${club}' and $5='${fed}'$$;update public.kx_sport_licenses_r280 set status='revoked'`);
await check(async()=>assert.equal((await search()).candidates[0].registration_id,b));
await db.exec(`create or replace function public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid,uuid) returns boolean language sql as $$select $2='${a}'$$`);
await check(async()=>assert.equal((await search()).candidates.length,0));
await check(()=>assert.rejects(propose(),/MATCHMAKING_INELIGIBLE/));
await db.exec("update public.kombax_eventos_publicos set tipo='velada';update public.kx_sport_licenses_r280 set status='verified'");
await check(()=>assert.rejects(propose(false),/MATCHMAKING_CONFIRM/));
const saved=await propose();await check(async()=>assert.equal(saved.state,'propuesto'));await check(async()=>assert.equal(saved.visible_publico,false));
await check(async()=>assert.equal((await propose()).replayed,true));await check(()=>assert.rejects(propose(true,{...rules,min_fights:4}),/MATCHMAKING_REPLAY/));
await check(async()=>assert.equal((await search()).anchor_eligible,false));
await check(async()=>assert.equal(await q("select has_function_privilege('anon','public.app_kx_event_matchmaking_context_v1(uuid,text,uuid)','execute') r"),false));
await check(async()=>assert.equal(await q("select has_function_privilege('authenticated','kx_event_match_private.eligible(uuid,timestamptz,text,uuid,jsonb)','execute') r"),false));

if(process.env.KX_MATCH_CONTROL_20212!=='0'){
 // Real matcher overlay and exact evidence schema, mocked scope/legacy/federation adapter (combined harness covers actual implementations).
 await db.exec(`delete from public.kombax_evento_combates_publicos;delete from kx_event_match_private.proposals;delete from public.app_mutation_requests;
 create schema kx_event_sport_control_private;create schema kx_event_license_private;
 create table kx_event_sport_control_private.config(singleton boolean,enabled boolean);insert into kx_event_sport_control_private.config values(true,true);
 create table kx_event_sport_control_private.controls(event_source text,event_id uuid,registration_id uuid,revision int,arrived_at timestamptz,decision text,license_review text,weight_review text,document_review text,incident_code text);
 create table kx_event_sport_control_private.audit(event_source text,event_id uuid,registration_id uuid,revision int,action text,actor uuid,snapshot jsonb,created_at timestamptz);
 create table kx_event_sport_control_private.ops(event_source text,event_id uuid,registration_id uuid,action text,result_revision int,actor uuid,created_at timestamptz);
 create table public.kombax_federation_licenses_v200(id uuid);
 create table kx_event_license_private.consents(event_id uuid,registration_id uuid,holder_id uuid,license_id uuid,federation_id uuid,revision int,scope_version text,withdrawn_at timestamptz);
 create function kx_event_sport_control_private.scope(text,uuid,text,uuid,boolean) returns jsonb language sql as $$select '{"can_write":true,"classification_known":true,"federation_required":true,"docs_required":true}'::jsonb$$;
 create or replace function public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid,uuid) returns boolean language sql as $$select exists(select 1 from kx_event_license_private.consents c where c.event_id=$1 and c.registration_id=$2 and c.federation_id=$5 and c.withdrawn_at is null) and $3='club' and $4='${club}'$$;
 update public.kombax_eventos_publicos set tipo='federativo';`);
 for(const [i,reg] of [[0,a],[1,b]]){
  await db.exec(`insert into public.kombax_federation_licenses_v200 values('${id(80+i)}');insert into kx_event_license_private.consents values('${ev}','${reg}','${id(60+i)}','${id(80+i)}','${fed}',1,'consent-v1',null);
 insert into kx_event_sport_control_private.controls values('kombax_event','${ev}','${reg}',4,now()-interval '10 minutes','pending','pass','pass','pass','none');
 insert into kx_event_sport_control_private.ops values('kombax_event','${ev}','${reg}','weigh',2,'${actor}',now()-interval '10 minutes'),('kombax_event','${ev}','${reg}','decision',4,'${actor}',now()-interval '2 minutes');
 insert into kx_event_sport_control_private.audit values('kombax_event','${ev}','${reg}',2,'weigh','${actor}','{}',now()),('kombax_event','${ev}','${reg}',4,'decision','${actor}','{"decision":"apt","license_review":"pass","weight_review":"pass","document_review":"pass","incident_code":"none"}',now());`);
 }
 await db.exec(readFileSync('supabase/deploy/core_2027_event_matchmaking_control_20212_REVIEW.sql','utf8'));
 await check(async()=>assert.equal((await search()).anchor_eligible,false));
 await db.exec(`update kx_event_sport_control_private.controls set decision='apt' where registration_id='${a}'`);
 await check(async()=>assert.equal((await search()).candidates.length,0));
 await db.exec(`update kx_event_sport_control_private.controls set decision='apt' where registration_id='${b}'`);
 await check(async()=>assert.equal((await search()).candidates[0].registration_id,b));
 for(const [change,restore] of [
 [`update kx_event_sport_control_private.controls set document_review='pending' where registration_id='${b}'`,`update kx_event_sport_control_private.controls set document_review='pass' where registration_id='${b}'`],
 [`update kx_event_sport_control_private.controls set incident_code='other' where registration_id='${b}'`,`update kx_event_sport_control_private.controls set incident_code='none' where registration_id='${b}'`],
 [`update kx_event_sport_control_private.controls set revision=5 where registration_id='${b}'`,`update kx_event_sport_control_private.controls set revision=4 where registration_id='${b}'`],
 [`update kx_event_license_private.consents set withdrawn_at=now() where registration_id='${b}'`,`update kx_event_license_private.consents set withdrawn_at=null where registration_id='${b}'`],
 [`update kx_event_sport_control_private.config set enabled=false`,`update kx_event_sport_control_private.config set enabled=true`]
 ]){
  await db.exec(change);await check(async()=>assert.equal((await search()).candidates.length,0));await check(()=>assert.rejects(propose(),/MATCHMAKING_INELIGIBLE/));await db.exec(restore);
 }
 const fresh=await propose();
 await check(async()=>assert.equal(fresh.state,'propuesto'));
 await check(async()=>assert.equal((await propose()).replayed,true));
 await check(()=>assert.rejects(db.exec(`update public.kombax_evento_combates_publicos set visible_publico=true where id='${fresh.fight_id}'`),/MATCHMAKING_PRIVATE_PROPOSAL_ONLY/));
 await check(()=>assert.rejects(db.exec(`update public.kombax_evento_combates_publicos set estado='confirmado' where id='${fresh.fight_id}'`),/MATCHMAKING_PRIVATE_PROPOSAL_ONLY/));
 await db.exec(`update kx_event_sport_control_private.controls set revision=5,decision='pending' where registration_id='${b}'`);
 await check(()=>assert.rejects(propose(),/MATCHMAKING_PROPOSAL_STALE/));
 await check(async()=>assert.equal(await q("select invalidation_reason r from kx_event_match_private.proposals where request_id=$1",[id(91)]),'control_changed'));
 await check(()=>assert.rejects(db.exec(`update public.kombax_evento_combates_publicos set estado='propuesto' where id='${fresh.fight_id}'`),/MATCHMAKING_PROPOSAL_STALE/));
 await db.exec(`update public.kombax_evento_combates_publicos set estado='cancelado',visible_publico=false where id='${fresh.fight_id}'`);
 await check(async()=>assert.equal(await q("select estado r from public.kombax_evento_combates_publicos where id=$1",[fresh.fight_id]),'cancelado'));
 await db.exec(`update kx_event_sport_control_private.controls set revision=4,decision='apt' where registration_id='${b}'`);
 const newer=await propose(true,rules,b,id(92));
 await db.exec(`update kx_event_license_private.consents set revision=2,withdrawn_at=now() where registration_id='${b}'`);
 await check(()=>assert.rejects(propose(true,rules,b,id(92)),/MATCHMAKING_PROPOSAL_STALE/));
 await check(async()=>assert.equal(await q("select invalidation_reason r from kx_event_match_private.proposals where request_id=$1",[id(92)]),'consent_changed'));
 await check(async()=>assert.equal(await q("select has_function_privilege('authenticated','kx_event_match_private.control_stamp(uuid,uuid,text,uuid,uuid)','execute') r"),false));
 // New exact approved federation policy independently bounds actual official weight.
 // Fixture adapter intentionally does NOT enforce that weight: matcher must fail itself.
 await db.exec(`delete from public.kombax_evento_combates_publicos;delete from kx_event_match_private.proposals;delete from public.app_mutation_requests;
 update kx_event_license_private.consents set revision=3,withdrawn_at=null;
 alter table kx_event_sport_control_private.controls add column federation_apt_stamp jsonb;
 update kx_event_sport_control_private.controls set federation_apt_stamp='{"policy_version":"v1"}';`);
 await db.exec(readFileSync('supabase/deploy/core_2027_event_matchmaking_policy_20212_REVIEW.sql','utf8'));
 await check(async()=>assert.equal((await search()).anchor_eligible,false)); // no publication policy helper
 await db.exec(`create schema kx_event_publication_private;create table kx_event_publication_private.fixture(approved boolean,version text,weight_min numeric,weight_max numeric,issuer uuid,age_min int,age_max int);insert into kx_event_publication_private.fixture values(true,'v1',68,72,'${fed}',18,35);
 create function kx_event_publication_private.lock_registration_policy(uuid) returns void language sql as $$select null::void$$;
 create function kx_event_publication_private.registration_policy(uuid,text,text) returns jsonb language sql as $$select jsonb_build_object('eligible',approved,'policy_version',version,'federation_id',issuer,'weight_min',weight_min,'weight_max',weight_max,'age_min',age_min,'age_max',age_max) from kx_event_publication_private.fixture$$;
 create function kx_event_sport_control_private.federated_apt_stamp(uuid,uuid,text,uuid) returns jsonb language sql as $$select jsonb_build_object('policy_version',version) from kx_event_publication_private.fixture where approved$$;`);
 await check(async()=>assert.equal((await search()).candidates[0].registration_id,b));
 await db.exec("update kx_event_publication_private.fixture set weight_max=70.5");
 await check(async()=>assert.equal((await search({...rules,min_weight:65,max_weight:80,max_weight_gap:9})).candidates.length,0));
 await check(()=>assert.rejects(propose(true,{...rules,min_weight:65,max_weight:80,max_weight_gap:9}),/MATCHMAKING_INELIGIBLE/));
 await db.exec("update kx_event_publication_private.fixture set weight_max=72,approved=false");
 await check(async()=>assert.equal((await search()).anchor_eligible,false));
 await check(()=>assert.rejects(propose(),/MATCHMAKING_INELIGIBLE/));
 await db.exec(`update kx_event_publication_private.fixture set approved=true,issuer='${id(888)}'`);
 await check(async()=>assert.equal((await search()).anchor_eligible,false));
 await db.exec(`update kx_event_publication_private.fixture set issuer='${fed}',age_max=24`);
 await check(async()=>assert.equal((await search()).anchor_eligible,false));
 await db.exec(`update kx_event_publication_private.fixture set age_max=35,version='v2'`);
 await check(async()=>assert.equal((await search()).anchor_eligible,false)); // stale frozen apt
 await db.exec(`update kx_event_sport_control_private.controls set federation_apt_stamp='{"policy_version":"v2"}'`);
 const policyProposal=await propose();await check(async()=>assert.equal(policyProposal.state,'propuesto'));
 await check(async()=>assert.equal(await q("select federation_evidence->'anchor'->>'policy_version' r from kx_event_match_private.proposals where request_id=$1",[id(91)]),'v2'));
 await db.exec("update kx_event_publication_private.fixture set approved=false");
 await check(()=>assert.rejects(propose(),/MATCHMAKING_PROPOSAL_STALE/));

}
console.log('PASS',assertions,'assertions (isolated '+(process.env.KX_EMBEDDED_PG_MODULE?'PostgreSQL':'PGlite')+'; legacy mutation/exact actor and control adapter mocked)');
await db.close();
