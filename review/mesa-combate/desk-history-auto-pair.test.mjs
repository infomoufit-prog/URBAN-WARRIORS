// Run with PGLITE_MODULE pointing to an installed @electric-sql/pglite module.
import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const {openIsolatedPg,waitForLock}=await import(process.env.KX_PG_HELPER||'../../scripts/test-embedded-pg-helper.mjs');if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Real local PostgreSQL module is required; no single-session simulation for this test');const {db,secondConnection}=await openIsolatedPg({label:'kx-mesa-race'});assert(secondConnection);
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'), [a,c,event,f,g,r,b,x]=Array.from({length:8},(_,i)=>id(i+1));
const sql=await readFile(new URL('./desk-connected-review.sql',import.meta.url),'utf8');
await db.exec(`create role anon;create role authenticated;create role service_role;
create schema auth;create schema kx_event_publication_private;create schema kx_event_staff_20235;create schema kx_event_ops_20235;create schema kombax_commercial;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('demo.actor',true),'')::uuid$$;
create function kx_event_publication_private.session_live() returns boolean language sql as $$select current_setting('demo.live',true)='yes'$$;
create function kx_event_staff_20235.account_ok(uuid) returns boolean language sql as $$select $1=auth.uid()$$;
create function kombax_commercial.active_plan_r64(text,uuid) returns text language sql as $$select case when $1='club' and $2='${c}' then current_setting('demo.plan',true) end$$;
create function kx_event_ops_20235.organizer(uuid,uuid) returns boolean language sql as $$select $1='${event}' and $2=auth.uid() and current_setting('demo.role',true)='org'$$;
create function kx_event_staff_20235.roles(uuid,uuid) returns text[] language sql as $$select case when $1='${event}' and $2=auth.uid() then array[current_setting('demo.role',true)] else '{}'::text[] end$$;
create function public.app_puede_gestionar_eventos_v033(uuid) returns boolean language sql as $$select $1='${c}'$$;
create table kx_event_staff_20235.grants(event_id uuid,actor uuid,revoked_at timestamptz,role_code text);
create table miembros_club(club_id uuid,perfil_id uuid,activo bool,rol text,coordinacion bool);
create table eventos_competicion(id uuid,club_id uuid,ciclo_estado text,estado text);
create table kombax_eventos_publicos(id uuid,creador_tipo text,creador_club_id uuid,estado text);
create table evento_combates(id uuid,evento_id uuid,club_id uuid,participante_a_id uuid,participante_b_id uuid,tatami_ring text,estado text);
create table kombax_evento_combates_publicos(id uuid,evento_id uuid,participante_a_id uuid,participante_b_id uuid,tatami_ring text,estado text);
create table evento_participantes(id uuid,club_id uuid,evento_id uuid,estado text);
create table demo_reg(id uuid,event uuid,eligible bool);
create function kx_event_ops_20235.registrations(uuid) returns table(id uuid,name text) language sql as $$select r.id,'Persona de muestra'::text from public.demo_reg r where r.event=$1 and eligible$$;
set demo.actor='${a}';set demo.live='yes';set demo.plan='premium';set demo.role='event_fight_registry';
insert into miembros_club values('${c}','${a}',true,'direccion',false);
insert into eventos_competicion values('${event}','${c}','activo','abierto');
insert into kombax_eventos_publicos values('${event}','club','${c}','en_curso');
insert into evento_participantes values('${r}','${c}','${event}','confirmado'),('${b}','${c}','${event}','confirmado');
insert into demo_reg values('${r}','${event}',true),('${b}','${event}',true);
insert into evento_combates values('${f}','${event}','${c}','${r}','${b}','Ring A','pendiente'),('${g}','${event}','${c}','${r}','${b}',' ring a ','pendiente');
insert into kombax_evento_combates_publicos values('${f}','${event}','${r}','${b}','Ring A','confirmado'),('${g}','${event}','${r}','${b}',' ring a ','programado');`);
await db.exec("alter table evento_combates add column ganador_participante_id uuid, add column resultado text;alter table kombax_evento_combates_publicos add column ganador_participante_id uuid,add column resultado text,add column resultado_estado text not null default 'pendiente'");await db.exec(`alter table eventos_competicion add column nombre text;alter table kombax_eventos_publicos add column nombre text;alter table evento_participantes add column nombre text,add column apellidos text;alter table evento_combates add column orden int,add column categoria_texto text;alter table kombax_evento_combates_publicos add column orden int,add column categoria text;update eventos_competicion set nombre='Interclub';update kombax_eventos_publicos set nombre='Events';update evento_participantes set nombre='Privado';update evento_combates set orden=1;update kombax_evento_combates_publicos set orden=1;`);await db.exec(sql);let n=0;const check=(desc,fn)=>Promise.resolve().then(fn).then(()=>{n++;console.log('PASS',desc)});
let seq=40;const call=(p={})=>db.query('select kx_mesa_review.record($1,$2,$3,$4,$5,$6,$7,$8) as v',[p.source||'events',p.club||c,p.event||event,p.fight||f,p.op||'start',p.rev??0,p.decision??null,p.req||id(++seq)]).then(q=>q.rows[0].v);
const deny=(desc,p,match)=>check(desc,()=>assert.rejects(call(p),match));
const state=(q)=>db.exec(q);const rid=id(++seq);const verify=(p,obj)=>call(p).then(out=>assert.deepEqual(out,obj));
await check('no public RPC or direct table grants',async()=>{for(const r of ['anon','authenticated','service_role']){let q=await db.query("select has_schema_privilege($1,'kx_mesa_review','USAGE') as s,has_function_privilege($1,'kx_mesa_review.record(text,uuid,uuid,uuid,text,integer,text,uuid)','EXECUTE') as f,has_table_privilege($1,'kx_mesa_review.marks','SELECT') as t",[r]);assert.deepEqual(q.rows[0],{s:false,f:false,t:false})}});
await state("set demo.live='no'");await deny('inactive session',{},/MESA_DENIED/);await state("set demo.live='yes';set demo.plan='club'");await deny('non premium',{},/MESA_DENIED/);await state("set demo.plan='premium';set demo.role='box_office'");await deny('ticket staff cannot operate',{},/MESA_DENIED/);await state("set demo.role='event_fight_registry'");
await deny('wrong event',{event:x},/MESA_DENIED/);await deny('wrong tenant',{club:x},/MESA_DENIED/);await deny('wrong fight',{fight:x},/MESA_INELIGIBLE/);
await state("update demo_reg set eligible=false");await deny('both must be eligible',{},/MESA_INELIGIBLE/);await state("update demo_reg set eligible=true");
await state("update kombax_evento_combates_publicos set resultado_estado='oficial'");await deny('previous official record cannot be reopened',{},/MESA_INELIGIBLE/);await state("update kombax_evento_combates_publicos set resultado_estado='pendiente'");
await deny('no external decision on start',{decision:'red'},/MESA_INVALID/);await deny('no automatic result',{op:'finish',decision:'red'},/MESA_NOT_LIVE/);
await check('start authorized event',()=>verify({req:rid},{revision:1,official:false,operation:'start'}));await check('retry same request',()=>verify({req:rid},{revision:1,official:false,operation:'start'}));
await deny('request collision',{req:rid,fight:g},/MESA_CONFLICT/);await deny('two fights cannot run on one normalized ring',{fight:g},/one_live/);await deny('stale operator fails',{op:'finish',decision:'red'},/MESA_STALE/);
await state("set demo.role='event_media_registry'");await deny('revoked permission blocks even replay',{req:rid},/MESA_DENIED/);await state("set demo.role='org'");
await deny('official status not an outcome',{op:'finish',rev:1,decision:'official'},/MESA_INVALID/);
await check('explicit provisional result only',()=>verify({op:'finish',rev:1,decision:'draw'},{revision:2,official:false,operation:'finish'}));
await check('separate event sources, same IDs',()=>verify({source:'interclub'},{revision:1,official:false,operation:'start'}));
await state("update miembros_club set rol='monitor'");await deny('monitor not implicit manager',{source:'interclub',op:'finish',rev:1,decision:'red'},/MESA_DENIED/);await state("update miembros_club set rol='direccion';update eventos_competicion set ciclo_estado='archivado'");await deny('archived internevent blocked',{source:'interclub',op:'finish',rev:1,decision:'red'},/MESA_DENIED/);await state("update eventos_competicion set ciclo_estado='activo'");
await state("update evento_participantes set estado='retirado'");await deny('withdrawal blocks use',{source:'interclub',op:'finish',rev:1,decision:'red'},/MESA_INELIGIBLE/);await state("update evento_participantes set estado='confirmado'");
await state("update evento_combates set tatami_ring='B'");await deny('changed canonical bout blocks stale sheet',{source:'interclub',op:'finish',rev:1,decision:'blue'},/MESA_STALE/);
await check('canonical rows unedited; no federation writes',async()=>{const q=await db.query("select (select count(*)::int from evento_combates where estado='pendiente') as i,(select count(*)::int from kombax_evento_combates_publicos where estado in ('programado','confirmado')) as e,(select count(*)::int from kx_mesa_review.receipts) as receipts");assert.deepEqual(q.rows[0],{i:2,e:2,receipts:3})});
await state("update evento_combates set tatami_ring='Ring A'");
const rpc=(source='events',act='list',payload={},club=c,ev=event)=>db.query('select public.app_kx_fight_desk_review($1,$2,$3,$4,$5::jsonb) as v',[source,ev,club,act,JSON.stringify(payload)]).then(q=>q.rows[0].v);
await check('gate disabled by default',()=>assert.rejects(rpc(),/MESA_DENIED/));
await state('update kx_mesa_review.gate set enabled=true');
await check('scoped authenticated external read',async()=>{const out=await rpc();assert.equal(out.event,event);assert.equal(out.club,c);assert.equal(out.official,false);assert.equal(out.rows.find(z=>z.id===f).state,'done');assert.equal(out.rows.find(z=>z.id===g).state,'wait')});
await check('manual result without starting clock or bout',async()=>{const out=await rpc('interclub','record',{fight:g,revision:0,request:id(++seq),decision:'no_decision'});assert.equal(out.confirmed.revision,1);assert.equal(out.sheet.rows.find(z=>z.id===g).state,'done')});
await check('external event selector scoped',async()=>{const out=await rpc('events','index',{},null,null);assert.equal(out.events.length,1);assert.equal(out.events[0].id,event)});
await check('scope-identical interclub read',async()=>{const out=await rpc('interclub');assert.equal(out.rows.find(z=>z.id===f).state,'live')});
const r2=id(++seq); await check('confirm RPC returns updated sheet',async()=>{const out=await rpc('events','start',{fight:g,revision:0,request:r2,decision:null});assert.equal(out.confirmed.revision,1);assert.equal(out.sheet.rows.find(z=>z.id===g).state,'live');});
await check('second operator stale simulated sequential',()=>assert.rejects(rpc('events','finish',{fight:g,revision:0,request:id(++seq),decision:'red'}),/MESA_STALE/));
await check('replay same data gives same confirmation',async()=>{const out=await rpc('events','start',{fight:g,revision:0,request:r2,decision:null});assert.equal(out.confirmed.revision,1)});
await state("set demo.role='box_office'");
await check('non-event staff cannot read',()=>assert.rejects(rpc(),/MESA_DENIED/));
await state("set demo.role='event_fight_registry';update kx_mesa_review.gate set enabled=false");
await check('disable gate removes access even with prior request',()=>assert.rejects(rpc('events','start',{fight:g,revision:0,request:r2,decision:null}),/MESA_DENIED/));

const prop=await readFile(new URL('./desk-history-auto-pair-followup.sql',import.meta.url),'utf8');
const ar=id(90),ab=id(91),ur=id(92),ub=id(93),sr=id(94),sb=id(95),cr=id(96),cb=id(97),gr=id(98),gb=id(99),mr=id(100),mb=id(101);
await db.exec(`
create schema kx_club_fighter_private;create schema kx_club_record_validation_20247;create schema kx_sport_record_private;
create table kx_sport_athletes_r280(id uuid,account_id uuid,competitor_id uuid,adult bool,revision int);
create table kombax_social_perfiles(id uuid,perfil_directo_id uuid);
create table kombax_evento_participantes_publicos(id uuid,evento_id uuid,competidor_social_profile_id uuid,origen text,estado_inscripcion text);
create table kombax_account_private_r117(perfil_id uuid,fecha_nacimiento date);
create table socios(id uuid,club_id uuid,perfil_id uuid,estado text,fecha_nacimiento date);
create table kx_sport_record_private.grants(id uuid,athlete_id uuid,account_id uuid,club_grant_id uuid,valid bool);
create table kx_club_fighter_private.publication_grants(id uuid,club_id uuid);
create table kombax_event_connections_v220(internal_event_id uuid,public_event_id uuid);
create function kx_club_record_validation_20247.enabled() returns boolean language sql as $$select current_setting('demo.validation',true)='yes'$$;
create function kx_club_fighter_private.member_record_actor(uuid) returns boolean language sql as $$select $1='${c}' AND current_setting('demo.role',true)='org'$$;
create function kx_sport_record_private.adult_card(uuid,uuid) returns boolean language sql as $$select exists(select 1 from public.kx_sport_athletes_r280 x where x.id=$1 and x.account_id=$2 and x.adult)$$;
create function kx_club_record_validation_20247.authorized(uuid,uuid,text,uuid) returns boolean language sql as $$select $1='${c}' AND CASE WHEN $3='athlete' THEN exists(select 1 from kx_sport_record_private.grants x where x.id=$4 and x.athlete_id=$2 and valid) ELSE $2 in ('${mr}','${mb}') END$$;
create function kx_club_record_validation_20247.source(uuid,uuid,text,uuid) returns jsonb language sql as $$select CASE WHEN $3='athlete' THEN (select jsonb_build_object('revision',x.revision) from public.kx_sport_athletes_r280 x where x.id=$2) ELSE jsonb_build_object('revision',1) END$$;
alter table evento_participantes add column socio_id uuid,add column externo bool not null default false;
insert into kx_sport_athletes_r280 values('${ar}','${ur}','${cr}',true,1),('${ab}','${ub}','${cb}',true,1);
insert into kombax_social_perfiles values('${sr}','${cr}'),('${sb}','${cb}');
insert into kombax_evento_participantes_publicos values('${r}','${event}','${sr}','kombax','aceptada'),('${b}','${event}','${sb}','kombax','aceptada');
insert into kx_club_fighter_private.publication_grants values('${gr}','${c}'),('${gb}','${c}');
insert into kx_sport_record_private.grants values('${id(102)}','${ar}','${ur}','${gr}',true),('${id(103)}','${ab}','${ub}','${gb}',true);
insert into socios values('${mr}','${c}',NULL,'activo','1998-01-01'),('${mb}','${c}',NULL,'activo','1998-01-01');
update evento_participantes set socio_id=case when id='${r}' then '${mr}'::uuid else '${mb}'::uuid end;
alter table evento_combates add column disciplina_texto text;alter table eventos_competicion add column fecha date;
alter table kombax_evento_combates_publicos add column disciplina text,add column hora_programada timestamptz;
alter table kombax_eventos_publicos add column fecha_inicio timestamptz;
update evento_combates set disciplina_texto='Prueba';update eventos_competicion set fecha='2027-01-03';
update kombax_evento_combates_publicos set disciplina='Prueba';update kombax_eventos_publicos set fecha_inicio='2027-01-03 10:00:00+00';
set demo.role='org';set demo.validation='yes';update kx_mesa_review.gate set enabled=true;
`);
await db.exec(prop);
const decide=(op,expected=0,decision=null,src='events',fight=f,req=id(++seq),confirm=true)=>db.query('select kx_mesa_proposal_review.decide($1,$2,$3,$4,$5,$6,$7,$8,$9) as v',[src,c,event,fight,op,expected,decision,req,confirm]).then(x=>x.rows[0].v);
const current=(src='events',fId=f)=>db.query('select kx_mesa_proposal_review.current_pair($1,$2,$3,$4) as v',[src,c,event,fId]).then(x=>x.rows[0].v);
await check('proposal gate off',()=>assert.rejects(decide('confirm'),/PROPOSAL_DENIED/));
await state('update kx_mesa_proposal_review.config set enabled=true');
await check('no direct grants for proposal or audit',async()=>{const q=await db.query("select has_schema_privilege('authenticated','kx_mesa_proposal_review','USAGE') as s,has_function_privilege('anon','kx_mesa_proposal_review.decide(text,uuid,uuid,uuid,text,integer,text,uuid,boolean)','EXECUTE') as f,has_table_privilege('authenticated','kx_mesa_proposal_review.pairs','SELECT') as t");assert.deepEqual(q.rows[0],{s:false,f:false,t:false})});
await state("set demo.role='event_fight_registry'");await check('staff cannot confirm authority',()=>assert.rejects(decide('confirm'),/PROPOSAL_DENIED/));await state("set demo.role='org'");
await check('explicit confirmation required',()=>assert.rejects(decide('confirm',0,null,'events',f,id(++seq),false),/PROPOSAL_DENIED/));
await check('manual desk result can be confirmed only privately',async()=>{const out=await decide('confirm');assert.equal(out.event_revision,1);assert.equal(out.event_status,'confirmed');assert.equal(out.official,false);assert.equal(out.record_written,false);assert.equal(out.pending_pair,false)});
await check('propose before both links active forbidden',async()=>{await state("update kx_sport_record_private.grants set valid=false");await assert.rejects(decide('propose',1),/PROPOSAL_BOTH_LINKS_REQUIRED/);await state("update kx_sport_record_private.grants set valid=true")});
await check('one minor blocks both histories',async()=>{await state("update kx_sport_athletes_r280 set adult=false where id='"+ab+"'");await assert.rejects(decide('propose',1),/PROPOSAL_BOTH_LINKS_REQUIRED/);await state("update kx_sport_athletes_r280 set adult=true")});
await check('missing bout date or discipline forbids proposal',async()=>{await state("update kombax_evento_combates_publicos set disciplina=null");await assert.rejects(decide('propose',1),/PROPOSAL_STALE/);await state("update kombax_evento_combates_publicos set disciplina='Prueba'")});
await check('ambiguous athlete account blocks both proposals',async()=>{await state("insert into kx_sport_athletes_r280 values('"+id(190)+"','"+ur+"','"+id(191)+"',true,1)");await assert.rejects(decide('propose',1),/PROPOSAL_BOTH_LINKS_REQUIRED/);await state("delete from kx_sport_athletes_r280 where id='"+id(190)+"'")});
await check('unknown revision rejected',()=>assert.rejects(decide('propose',0),/PROPOSAL_STALE/));
await check('linked internal/public counterpart not silently duplicated',async()=>{await state("insert into kombax_event_connections_v220 values('"+event+"','"+event+"')");await assert.rejects(decide('propose',1),/PROPOSAL_LINKED_EVENT/);await state("delete from kombax_event_connections_v220")});
const pr=id(++seq);
await check('atomic proposal for both',async()=>{const out=await decide('propose',1,null,'events',f,pr);assert.equal(out.pending_pair,true);assert.equal(out.record_written,false);assert.equal(await current(),true)});
await check('same request idempotent',async()=>{const out=await decide('propose',1,null,'events',f,pr);assert.equal(out.pair_revision,1);await assert.rejects(decide('revoke',1,null,'events',f,pr),/PROPOSAL_CONFLICT/)});
await check('second request never duplicates',()=>assert.rejects(decide('propose',1),/PROPOSAL_ALREADY_PENDING/));
await check('changed scope / revision invalidates pair at read time',async()=>{await state("update kx_sport_athletes_r280 set revision=2 where id='"+ar+"'");assert.equal(await current(),false);await state("update kx_sport_athletes_r280 set revision=1 where id='"+ar+"'");await state("update kx_sport_record_private.grants set valid=false");assert.equal(await current(),false);await state("update kx_sport_record_private.grants set valid=true")});
await check('explicit correction revokes both old proposals',async()=>{const out=await decide('correct',1,'red');assert.equal(out.event_revision,2);assert.equal(out.pending_pair,false);assert.equal(await current(),false);assert.equal(out.official,false)});
await check('reproposal produces complementary win and loss',async()=>{const out=await decide('propose',2);assert.equal(out.pair_revision,3);const x=(await db.query("select red_target->>'outcome' as r,blue_target->>'outcome' as b from kx_mesa_proposal_review.pairs where source='events'")).rows[0];assert.deepEqual(x,{r:'win',b:'loss'})});
await check('event revocation invalidates both and preserves audit',async()=>{const out=await decide('revoke',2);assert.equal(out.event_status,'revoked');assert.equal(await current(),false);const q=(await db.query('select count(*)::int as n from kx_mesa_proposal_review.audit')).rows[0];assert.equal(q.n,7)});
await check('Interclub manual result can confirm without canonical athlete',async()=>{const out=await decide('confirm',0,null,'interclub',g);assert.equal(out.event_status,'confirmed');const r=await decide('propose',1,null,'interclub',g);assert.equal(r.pending_pair,true);assert.equal(await current('interclub',g),true)});
await check('private member age check blocks proposal projection',async()=>{await state("update socios set fecha_nacimiento='2020-01-01' where id='"+mr+"'");assert.equal(await current('interclub',g),false)});
await check('canonical totals and event rows untouched',async()=>{const q=await db.query("select (select count(*)::int from evento_combates where estado='pendiente') as i,(select count(*)::int from kombax_evento_combates_publicos where estado in ('programado','confirmado')) as e");assert.deepEqual(q.rows[0],{i:2,e:2})});

try{
 await state("set demo.role='org';set demo.live='yes';set demo.validation='yes';update kx_mesa_review.gate set enabled=true;update kx_mesa_proposal_review.config set enabled=true;update kx_sport_record_private.grants set valid=true");
 await secondConnection.query("set demo.actor='"+id(300)+"';set demo.live='yes';set demo.plan='premium';set demo.role='org';set demo.validation='yes'");
 const rpc2=(op,p)=>secondConnection.query('select public.app_kx_fight_desk_review($1,$2,$3,$4,$5::jsonb) as v',['events',event,c,op,JSON.stringify(p)]);
 const decision2=(op,expected)=>secondConnection.query("select kx_mesa_proposal_review.decide($1,$2,$3,$4,$5,$6,$7,$8,$9) as v",['events',c,event,g,op,expected,null,id(++seq),true]);
 async function raceCase(desc,first,second,expected){
  await db.exec('BEGIN');let blocked;
  try{
   await first();const attempt=second().then(result=>({result}),error=>({error}));blocked=await waitForLock(db,secondConnection);
   await db.exec('COMMIT');const result=await attempt;assert(blocked,'Expected two simultaneous sessions to contend');assert.match(result.error?.message||'',expected);
  }catch(error){await db.exec('ROLLBACK').catch(()=>{});throw error;}
  console.log('PASS',desc);n++;
 }
 await raceCase('two physical sessions race to close one bout; exactly one confirmed',()=>rpc('events','finish',{fight:g,revision:1,request:id(++seq),decision:'blue'}),()=>rpc2('finish',{fight:g,revision:1,request:id(++seq),decision:'red'}),/MESA_STALE/);
 await raceCase('two organizers race to confirm same bout',()=>decide('confirm',0,null,'events',g),()=>decision2('confirm',0),/PROPOSAL_STALE/);
 await raceCase('two organizers race to produce dual history proposal',()=>decide('propose',1,null,'events',g),()=>decision2('propose',1),/PROPOSAL_ALREADY_PENDING/);
 const counts=(await db.query("select (select count(*)::int from kx_mesa_proposal_review.results where source='events' and fight=$1) as r,(select count(*)::int from kx_mesa_proposal_review.pairs where source='events' and fight=$1) as p",( [g]))).rows[0];assert.deepEqual(counts,{r:1,p:1});
 const h=id(310),i=id(311);
 await db.query("insert into kombax_evento_combates_publicos(id,evento_id,participante_a_id,participante_b_id,tatami_ring,estado,resultado_estado,disciplina,orden) values($1,$3,$4,$5,'Ring A','confirmado','pendiente','Prueba',3),($2,$3,$4,$5,' ring a ','programado','pendiente','Prueba',4)",[h,i,event,r,b]);
 await raceCase('two physical sessions race to start different bouts on same normalized ring',()=>rpc('events','start',{fight:h,revision:0,request:id(++seq),decision:null}),()=>rpc2('start',{fight:i,revision:0,request:id(++seq),decision:null}),/one_live/);
 await secondConnection.query("set demo.actor='"+a+"'");
 const sameRequest=id(++seq),samePayload={fight:h,revision:1,request:sameRequest,decision:'draw'};
 await db.exec('BEGIN');let replayAttempt;
 try {
  const first=await rpc('events','finish',samePayload);
  replayAttempt=rpc2('finish',samePayload).then(x=>x.rows[0].v,e=>{throw e});
  assert(await waitForLock(db,secondConnection),'Expected same-actor replay to wait for first commit');await db.exec('COMMIT');
  const second=await replayAttempt;assert.deepEqual(second.confirmed,first.confirmed);
  const c0=(await db.query('select count(*)::int as n from kx_mesa_review.receipts where actor=$1 and request=$2',[a,sameRequest])).rows[0];assert.equal(c0.n,1);
  n++;console.log('PASS two simultaneous identical requests return one committed receipt');
 }catch(e){await db.exec('ROLLBACK').catch(()=>{});if(replayAttempt)await replayAttempt.catch(()=>{});throw e}

 // Gate disable must wait for an in-flight authorized operation. Both gate rows
 // are always acquired core -> phase3 -> event -> fight.
 async function raceGate(desc,first,sql,deny){
  await db.exec('BEGIN');let attempt;
  try {
   await first();attempt=secondConnection.query(sql).then(x=>({x}),error=>({error}));assert(await waitForLock(db,secondConnection),'Shutdown must wait for the in-flight call');
   await db.exec('COMMIT');assert(!(await attempt).error);await deny();n++;console.log('PASS',desc);
  }catch(error){await db.exec('ROLLBACK').catch(()=>{});if(attempt)await attempt.catch(()=>{});throw error}
 }
 await raceGate('emergency core disable waits for in-flight authorized read',()=>rpc(), "update kx_mesa_review.gate set enabled=false where id",()=>assert.rejects(rpc(),/MESA_DENIED/));
 await db.exec("update kx_mesa_review.gate set enabled=true where id");
 await raceGate('emergency phase3 disable waits for in-flight private confirmation',()=>decide('confirm',0,null,'events',h), "update kx_mesa_proposal_review.config set enabled=false where singleton",()=>assert.rejects(decide('propose',1,null,'events',h),/PROPOSAL_DENIED/));
 await db.exec("update kx_mesa_proposal_review.config set enabled=true where singleton");
 const j=id(312);await db.query("insert into kombax_evento_combates_publicos(id,evento_id,participante_a_id,participante_b_id,tatami_ring,estado,resultado_estado,disciplina,orden) values($1,$2,$3,$4,'Ring B','confirmado','pendiente','Prueba',5)",[j,event,r,b]);
 await raceGate('emergency core disable waits for in-flight start mutation',()=>rpc('events','start',{fight:j,revision:0,request:id(++seq),decision:null}),"update kx_mesa_review.gate set enabled=false where id",()=>assert.rejects(rpc('events','finish',{fight:j,revision:1,request:id(++seq),decision:'red'}),/MESA_DENIED/));
 await db.exec("update kx_mesa_review.gate set enabled=true where id");
 // In reverse order, a committed shutdown must make a previously waiting caller fail.
 const primaryPid=Number((await db.query('select pg_backend_pid() as pid')).rows[0].pid);
 await secondConnection.query('BEGIN');let waiting;
 try {
  await secondConnection.query("update kx_mesa_review.gate set enabled=false where id");
  waiting=rpc().then(x=>({x}),error=>({error}));
  assert(await waitForLock({query:(q,p)=>secondConnection.query(q,p)},{processID:primaryPid}),'RPC must wait for shutdown');
  await secondConnection.query('COMMIT');const out=await waiting;assert.match(out.error?.message||'',/MESA_DENIED/);n++;console.log('PASS committed gate shutdown wins over waiting caller');
 }catch(e){await secondConnection.query('ROLLBACK').catch(()=>{});if(waiting)await waiting.catch(()=>{});throw e}
 await db.exec("update kx_mesa_review.gate set enabled=true where id");

 // New organizer-confirmation flow: both proposals in one atomic operation, or
 // retain the event confirmation with a human-readable pending reason.
 const k=id(313),l=id(314),u=id(315);
 await db.query("insert into kombax_evento_combates_publicos(id,evento_id,participante_a_id,participante_b_id,tatami_ring,estado,resultado_estado,disciplina,orden) values($1,$4,$5,$6,'Ring B','confirmado','pendiente','Prueba',6),($2,$4,$5,$6,'Ring B','confirmado','pendiente','Prueba',7),($3,$4,$5,$6,'Ring B','confirmado','pendiente','Prueba',8)",[k,l,u,event,r,b]);
 const manual=fight=>rpc('events','record',{fight,revision:0,request:id(++seq),decision:'blue'});
 await manual(k);await manual(l);await manual(u);
 await secondConnection.query("set demo.actor='"+id(300)+"'");
 const autoReq=id(++seq),autoConfirm=(f,request)=>decide('confirm_prepare',0,null,'events',f,request);
 await raceCase('two organizers race to confirm and prepare histories atomically',()=>autoConfirm(k,autoReq),()=>secondConnection.query("select kx_mesa_proposal_review.decide($1,$2,$3,$4,$5,$6,$7,$8,$9) as v",['events',c,event,k,'confirm_prepare',0,null,id(++seq),true]),/PROPOSAL_STALE/);
 await check('atomic confirmation generates one complementary pair with provenance',async()=>{const out=await autoConfirm(k,autoReq);assert.equal(out.replayed,true);assert.equal(out.pending_pair,true);assert.equal(out.official,false);assert.equal(out.record_written,false);assert.equal(out.history_preparation,'pending_review');const q=(await db.query("select count(*)::int as n,max(red_target->>'outcome') as red,max(blue_target->>'outcome') as blue from kx_mesa_proposal_review.pairs where source='events' and fight=$1",[k])).rows[0];assert.deepEqual(q,{n:1,red:'loss',blue:'win'})});
 await check('confirmation persists without eligible pair when one adult scope revoked',async()=>{await state("update kx_sport_record_private.grants set valid=false where athlete_id='"+ab+"'");const out=await autoConfirm(l,id(++seq));assert.equal(out.event_status,'confirmed');assert.equal(out.pending_pair,false);assert.equal(out.history_preparation,'awaiting_eligible_links');assert.equal((await db.query('select count(*)::int as n from kx_mesa_proposal_review.pairs where fight=$1',[l])).rows[0].n,0);assert.equal((await db.query("select count(*)::int as n from kx_mesa_proposal_review.results where fight=$1 and status='confirmed'",[l])).rows[0].n,1);await state("update kx_sport_record_private.grants set valid=true")});
 await check('later explicit proposal after linking works without duplicate result',async()=>{const out=await decide('propose',1,null,'events',l);assert.equal(out.pending_pair,true);assert.equal(out.event_revision,1);assert.equal(out.record_written,false)});
 await check('linked internal/public counterpart retains result but no duplicate pair',async()=>{await state("insert into kombax_event_connections_v220 values('"+event+"','"+event+"')");const out=await autoConfirm(u,id(++seq));assert.equal(out.event_status,'confirmed');assert.equal(out.pending_pair,false);assert.equal(out.history_preparation,'awaiting_event_reconciliation');assert.equal((await db.query('select count(*)::int as n from kx_mesa_proposal_review.pairs where fight=$1',[u])).rows[0].n,0);await state("delete from kombax_event_connections_v220")});
 await check('correction of a combined result revokes pair atomically',async()=>{const out=await decide('correct',1,'draw','events',k);assert.equal(out.event_revision,2);assert.equal(out.pending_pair,false);assert.equal(await current('events',k),false)});
 await check('staff cannot use combined action',async()=>{await state("set demo.role='event_fight_registry'");await assert.rejects(autoConfirm(k,id(++seq)),/PROPOSAL_DENIED/);await state("set demo.role='org'")});
 // Connected phase3 API: actor-scoped, no target IDs, independent gate, replay safe.
 await db.exec(await readFile(new URL('./desk-history-api-review.sql',import.meta.url),'utf8'));
 const historyRpc=async(op='list',payload={})=>(await db.query('select public.app_kx_fight_desk_history_review($1,$2,$3,$4,$5) as v',['events',event,c,op,payload])).rows[0].v;
 await check('history API only authenticated has execute',async()=>{const q=(await db.query("select has_function_privilege('authenticated','public.app_kx_fight_desk_history_review(text,uuid,uuid,text,jsonb)','EXECUTE') as a, has_function_privilege('anon','public.app_kx_fight_desk_history_review(text,uuid,uuid,text,jsonb)','EXECUTE') as n,has_function_privilege('service_role','public.app_kx_fight_desk_history_review(text,uuid,uuid,text,jsonb)','EXECUTE') as s")).rows[0];assert.deepEqual(q,{a:true,n:false,s:false})});
 await check('history API returns only scoped private statuses no athlete target or actor IDs',async()=>{const x=await historyRpc();assert.equal(x.official,false);assert.equal(x.record_written,false);assert.equal(x.event,event);assert(x.rows.some(z=>z.fight===k&&z.event_revision===2&&z.pair_status==='revoked'));assert(!JSON.stringify(x).includes(ar)&&!JSON.stringify(x).includes(ab));assert(x.rows.every(z=>Object.keys(z).every(k=>['fight','event_revision','event_status','pair_status','can_confirm','can_correct','can_prepare','can_revoke'].includes(k))))});
 await check('operator without organizer authority denied phase3 and explicit confirm required',async()=>{await state("set demo.role='event_fight_registry'");await assert.rejects(historyRpc(),/PROPOSAL_DENIED/);await state("set demo.role='org'");await assert.rejects(historyRpc('propose',{fight:k,revision:2,request:id(++seq),confirm:false}),/PROPOSAL_INVALID/)});
 await check('history API correction or propose revision and replay stays private',async()=>{const payload={fight:k,revision:2,request:id(++seq),confirm:true};const r=await historyRpc('propose',payload);assert.equal(r.pending_pair,true);assert.equal(r.official,false);assert.equal(r.record_written,false);assert((await historyRpc('propose',payload)).replayed);assert((await historyRpc()).rows.some(x=>x.fight===k&&x.pair_status==='pending_review'));await historyRpc('revoke',{fight:k,revision:2,request:id(++seq),confirm:true});assert((await historyRpc()).rows.some(x=>x.fight===k&&x.event_status==='revoked'))});
 await check('history API gate off denies without disabling core read',async()=>{await state('update kx_mesa_proposal_review.config set enabled=false');await assert.rejects(historyRpc(),/PROPOSAL_DENIED/);assert((await rpc()).rows.length>0);await state('update kx_mesa_proposal_review.config set enabled=true')});
 // Ring-aware history list adapter must preserve private authorization and scope filtering.
 await db.exec("alter table kx_event_staff_20235.grants add column invite_id uuid, add column granted_at timestamptz;create table if not exists perfiles(id uuid primary key,nombre text,apellidos text)");
 await db.exec(await readFile(new URL('./desk-ring-assignment-review.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('./desk-ring-history-adapter-review.sql',import.meta.url),'utf8'));
 await check('ring-aware private history legacy compatible and exact organizer ring view',async()=>{let x=await historyRpc();assert.equal(x.official,false);await state("update kx_mesa_ring_review.config set mode='assigned',activated=true");x=await historyRpc('list',{ring:'Ring B'});assert(x.rows.some(z=>z.fight===k));assert(!x.rows.some(z=>z.fight===f));await state("set demo.role='event_fight_registry'");await assert.rejects(historyRpc('list',{ring:'Ring B'}),/PROPOSAL_DENIED/);await state("set demo.role='org'")});
 const activate=await readFile(new URL('./desk-activation-checklist.sql',import.meta.url),'utf8'),rollback=await readFile(new URL('./desk-rollback-checklist.sql',import.meta.url),'utf8');
 await check('real PostgreSQL activation without approval fails closed',async()=>{await assert.rejects(db.exec(activate),/MESA_ACTIVATION_NOT_APPROVED/);await db.exec('ROLLBACK')});
 await check('real PostgreSQL exact rollback review leaves both gates unchanged',async()=>{await db.exec(rollback);assert.equal((await db.query('select enabled from kx_mesa_review.gate')).rows[0].enabled,true);assert.equal((await db.query('select enabled from kx_mesa_proposal_review.config')).rows[0].enabled,true)});
 // Simulate the authorized recovery COMMIT in this disposable database only.
 await check('real PostgreSQL synthetic committed rollback closes access without removing data',async()=>{await db.exec(rollback.replace(/ROLLBACK;\s*$/,'COMMIT;'));assert.equal((await db.query('select enabled from kx_mesa_review.gate')).rows[0].enabled,false);assert.equal((await db.query('select enabled from kx_mesa_proposal_review.config')).rows[0].enabled,false);await assert.rejects(rpc(),/MESA_DENIED/);await assert.rejects(decide('revoke',1,null,'events',g),/PROPOSAL_DENIED/);assert.equal((await db.query("select count(*)::int as n from kx_mesa_proposal_review.pairs where source='events' and fight=$1",[g])).rows[0].n,1)});
 console.log(n+' checks, including 10 genuine loopback races and guarded rollback. No remote database.');
}finally{await db.close();}

