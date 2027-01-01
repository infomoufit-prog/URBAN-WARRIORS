import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {openIsolatedPg,waitForLock} from '../../scripts/test-embedded-pg-helper.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-arena-awards'});const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');const [actor,event,bout,a,b,club,fed,foreign,otherActor,sa,sb,otherClub]=Array.from({length:12},(_,i)=>id(i+1));
let n=0,seq=50;const check=async(s,fn)=>{await fn();n++;console.log('PASS '+s)};
try{
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema kx_event_publication_private;create schema kx_event_ops_20235;create schema kx_event_lifecycle_private;create schema kx_fed_directory_private;create schema kx_fed_award_review;create schema kx_fed_comp_scope_review;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('demo.actor',true),'')::uuid$$;
create function kx_event_publication_private.session_live() returns boolean language sql as $$select current_setting('demo.session',true)='live'$$;
create table public.kombax_eventos_publicos(id uuid primary key,estado text,creador_tipo text,creador_club_id uuid,creador_perfil_directo_id uuid);
create table public.kombax_evento_participantes_publicos(id uuid primary key,evento_id uuid,estado_inscripcion text,origen text,competidor_social_profile_id uuid,disciplina text,categoria text,nombre_publico text);
create table public.kombax_evento_combates_publicos(id uuid primary key,evento_id uuid,participante_a_id uuid,participante_b_id uuid,estado text,resultado_estado text,resultado_publicado_en timestamptz,ganador_participante_id uuid,disciplina text,categoria text,actualizado_en timestamptz);
create table kx_event_lifecycle_private.actions(event_id uuid);
create table kx_fed_award_review.config(singleton boolean primary key,enabled boolean);insert into kx_fed_award_review.config values(true,true);
create table kx_fed_award_review.entries(id uuid primary key,federation uuid,event uuid,fight uuid,recipient_registration uuid,kind text,official_snapshot jsonb,status text,label text,revision int not null default 1);
create function kx_event_ops_20235.organizer(uuid,uuid) returns boolean language sql as $$select $1='${event}' and $2 in('${actor}','${otherActor}') and current_setting('demo.role',true)='organizer'$$;
create function public.app_kombax_evento_puede_gestionar_v160(uuid) returns boolean language sql as $$select $1='${event}' and current_setting('demo.role',true)='organizer'$$;
create function kx_fed_directory_private.authority(uuid,uuid) returns boolean language sql as $$select $1='${fed}' and $2=auth.uid() and current_setting('demo.role',true)='organizer'$$;
create function kx_event_publication_private.authority(uuid) returns table(federation_id uuid,authority_version text) language sql as $$select '${fed}'::uuid,'v1'::text where exists(select 1 from public.kombax_eventos_publicos where id=$1 and estado='en_curso')$$;
create function kx_fed_award_review.bout(e uuid,b uuid) returns jsonb language sql as $$select jsonb_build_object('red',x.participante_a_id,'blue',x.participante_b_id,'discipline',x.disciplina,'category',x.categoria,'state',x.estado,'result_state',x.resultado_estado,'winner',x.ganador_participante_id,'published_at',x.resultado_publicado_en,'updated_at',x.actualizado_en) from public.kombax_evento_combates_publicos x where x.id=b and x.evento_id=e and (select count(*) from public.kombax_evento_participantes_publicos p where p.id in(x.participante_a_id,x.participante_b_id) and p.estado_inscripcion='aceptada')=2$$;
create function kx_fed_award_review.current_source(uuid) returns boolean language sql as $$select exists(select 1 from kx_fed_award_review.entries x where x.id=$1 and x.status='pending_review' and x.official_snapshot=kx_fed_award_review.bout(x.event,x.fight))$$;
create function kx_fed_comp_scope_review.snapshot(uuid,uuid,text,integer) returns jsonb language plpgsql as $$begin if $1<>'${fed}' or $2<>'${club}' or current_setting('demo.role',true)<>'affiliate' then raise exception 'SCOPE_DENIED';end if;return jsonb_build_object('events',jsonb_build_array(jsonb_build_object('event','${event}')));end$$;
create function kx_fed_comp_scope_review.own_regs(uuid,uuid,uuid) returns table(registration uuid) language sql as $$select '${a}'::uuid where $1='${event}' and $2='${club}' and $3='${fed}'$$;
insert into public.kombax_eventos_publicos values('${event}','en_curso','perfil_directo',null,'${fed}'),('${foreign}','en_curso','club','${otherClub}',null);
insert into public.kombax_evento_participantes_publicos values('${a}','${event}','aceptada','kombax','${sa}','Judo','-73','Synthetic red'),('${b}','${event}','aceptada','kombax','${sb}','Judo','-73','Synthetic blue');
insert into public.kombax_evento_combates_publicos values('${bout}','${event}','${a}','${b}','finalizado','oficial','2025-01-01','${a}','Judo','-73','2025-01-01');
set demo.actor='${actor}';set demo.session='live';set demo.role='organizer';
`);
await db.exec(await readFile(new URL('./arena-awards-review.sql',import.meta.url),'utf8'));
const call=(act='list',p={},e=event)=>db.query('select public.app_kx_arena_award_review($1,$2,$3) as v',[e,act,p]).then(q=>q.rows[0].v);
const payload=(p={})=>({request:id(++seq),revision:0,kind:'gold',bout,recipient:a,confirm:true,...p});
await check('gate off',()=>assert.rejects(call(),/AWARD_DENIED/));
await db.exec('update kx_arena_award_review.config set enabled=true');
await check('official win does not create medals',async()=>assert.equal((await call()).entries.length,0));
await check('foreign tenant, unconfirmed and invalid gold denied',async()=>{await assert.rejects(call('list',{},foreign),/AWARD_DENIED/);await assert.rejects(call('issue',payload({confirm:false})),/AWARD_DENIED/);await assert.rejects(call('issue',payload({recipient:b})),/AWARD_SOURCE_REQUIRED/)});
let gold,silver;const first=payload();
await check('explicit validated gold and replay not duplicate',async()=>{gold=await call('issue',first);assert.equal(gold.revision,1);assert.equal((await call('issue',first)).replayed,true);await assert.rejects(call('issue',{...first,kind:'silver'}),/AWARD_CONFLICT/);await assert.rejects(call('issue',payload()),/one_medal_per_division/)});
await check('independent silver from explicit award not win',async()=>{silver=await call('issue',payload({recipient:b,kind:'silver'}));const r=await call();assert.equal(r.entries.length,2);assert(r.private&&r.entries.every(x=>x.current&&x.provenance==='federation_at_issuance'))});
if(secondConnection){
 await secondConnection.query("set demo.actor='"+otherActor+"';set demo.session='live';set demo.role='organizer'");
 await check('native race same explicit medal slot no duplicate after concurrent request',async()=>{
  await db.exec("BEGIN");let pending;
  try{
   await call('revoke',{entry:silver.entry,revision:1,request:id(++seq),confirm:true});
   const replacement=payload({recipient:b,kind:'bronze'});silver=await call('issue',replacement);
   pending=secondConnection.query('select public.app_kx_arena_award_review($1,$2,$3) as v',[event,'issue',payload({recipient:b,kind:'silver'})]).then(x=>({x}),error=>({error}));
   assert(await waitForLock(db,secondConnection));await db.exec('COMMIT');
   assert.match((await pending).error?.message||'',/one_medal_per_division/);
  }catch(e){await db.exec('ROLLBACK').catch(()=>{});if(pending)await pending.catch(()=>{});throw e}
 });
}
await check('affiliate sees own only, cannot issue, wrong club denied',async()=>{await db.exec("set demo.role='affiliate'");const r=await call('list',{club,federation:fed,year:2027});assert.equal(r.entries.length,1);assert.equal(r.entries[0].recipient,a);assert.equal(r.can_manage,false);await assert.rejects(call('issue',payload()),/AWARD_DENIED/);await assert.rejects(call('list',{club:otherClub,federation:fed,year:2027}),/SCOPE_DENIED/);await db.exec("set demo.role='organizer'")});
await check('stale result no current award; explicit correction preserves revision',async()=>{await db.exec("update public.kombax_evento_combates_publicos set actualizado_en='2026-01-01'");assert((await call()).entries.every(x=>!x.current));const q=await call('correct',payload({entry:gold.entry,revision:1}));assert.equal(q.revision,2);assert((await call()).entries.find(x=>x.id===gold.entry).current);await assert.rejects(call('correct',payload({entry:gold.entry,revision:1})),/AWARD_STALE/)});
await check('mixed invalid recipient and current award remains boolean; no stale identity disclosure',async()=>{
 await db.exec("update public.kombax_evento_participantes_publicos set estado_inscripcion='retirada' where id='"+b+"'");
 const r=await call();assert(r.entries.every(x=>typeof x.current==='boolean'));assert(r.entries.every(x=>!x.current&&x.recipient_name===null));
 await db.exec("update public.kombax_evento_participantes_publicos set estado_inscripcion='aceptada' where id='"+b+"'");
 assert((await call()).entries.find(x=>x.id===gold.entry).current);
});
await check('title requires explicit pending declaration',async()=>{await assert.rejects(call('issue',payload({kind:'championship_belt',title_entry:id(100)})),/AWARD_SOURCE_REQUIRED/);await db.query("insert into kx_fed_award_review.entries(id,federation,event,fight,recipient_registration,kind,official_snapshot,status,label) values($1,$2,$3,$4,$5,'championship_belt',kx_fed_award_review.bout($3,$4),'pending_review','Synthetic belt')",[id(100),fed,event,bout,a]);await db.exec('update kx_fed_award_review.config set enabled=false');await assert.rejects(call('issue',payload({kind:'championship_belt',title_entry:id(100)})),/AWARD_SOURCE_REQUIRED/);await db.exec('update kx_fed_award_review.config set enabled=true');const t=await call('issue',payload({kind:'championship_belt',title_entry:id(100)}));assert.equal((await call()).entries.find(x=>x.id===t.entry).title_label,'Synthetic belt');await db.exec("update kx_fed_award_review.entries set revision=2 where id='"+id(100)+"'");assert.equal((await call()).entries.find(x=>x.id===t.entry).current,false);await db.exec("update kx_fed_award_review.entries set revision=1 where id='"+id(100)+"'");await assert.rejects(call('issue',payload({kind:'championship_belt',title_entry:id(100)})),/one_title_award/)});
await check('issued federation provenance historical after finalization; no new final issuance',async()=>{await db.exec("update public.kombax_eventos_publicos set estado='finalizado' where id='"+event+"'");const r=await call();assert.equal(r.can_issue,false);assert(r.entries.find(x=>x.id===gold.entry).current);assert.equal(r.entries.find(x=>x.id===gold.entry).provenance,'federation_at_issuance');await assert.rejects(call('issue',payload({kind:'bronze'})),/AWARD_DENIED/)});
await check('revocation survives finalization; audit preserved',async()=>{const q=await call('revoke',{entry:gold.entry,revision:2,request:id(++seq),confirm:true});assert(q.revoked);assert(!(await call()).entries.some(x=>x.id===gold.entry));assert.equal(Number((await db.query('select count(*) n from kx_arena_award_review.audit where record_id=$1',[gold.entry])).rows[0].n),3)});
await check('logout and direct raw/anon access denied',async()=>{await db.exec("set demo.session='revoked'");await assert.rejects(call(),/AWARD_DENIED/);await db.exec("set demo.session='live'");const r=(await db.query("select has_schema_privilege('authenticated','kx_arena_award_review','USAGE') s,has_function_privilege('anon','public.app_kx_arena_award_review(uuid,text,jsonb)','EXECUTE') a,has_table_privilege('authenticated','kx_arena_award_review.records','SELECT') t")).rows[0];assert.deepEqual(r,{s:false,a:false,t:false})});
if(secondConnection){
 await check('native race gate disable waits for issuance transaction and denies subsequent reads',async()=>{
 await db.exec('BEGIN');let pending;
 try{await call();pending=secondConnection.query('update kx_arena_award_review.config set enabled=false');assert(await waitForLock(db,secondConnection));await db.exec('COMMIT');await pending;await assert.rejects(call(),/AWARD_DENIED/)}
 catch(e){await db.exec('ROLLBACK').catch(()=>{});if(pending)await pending.catch(()=>{});throw e}
 });
}
await check('gate off again denies list and mutation',async()=>{await db.exec("update kx_arena_award_review.config set enabled=false");await assert.rejects(call(),/AWARD_DENIED/);await assert.rejects(call('issue',payload()),/AWARD_DENIED/)});
console.log(n+' checks PASS, synthetic SQL only; concurrent sessions '+Boolean(secondConnection));
}finally{await db.close()}
