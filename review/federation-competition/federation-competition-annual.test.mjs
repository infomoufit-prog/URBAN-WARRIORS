import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const {openIsolatedPg,waitForLock}=await import(process.env.KX_PG_HELPER||'../../scripts/test-embedded-pg-helper.mjs');const {db,secondConnection}=process.env.PGLITE_MODULE&&!process.env.KX_EMBEDDED_PG_MODULE?{db:new (await import(process.env.PGLITE_MODULE)).PGlite(),secondConnection:null}:await openIsolatedPg({label:'kx-fed-panel'});
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');const [fed,otherFed,club,otherClub,user,event,aval,privateEvent,foreign,ownA,ownB,foreignA,foreignB,rel,term,req]=Array.from({length:16},(_,i)=>id(i+1));
const sql=await readFile(new URL('./federation-competition-annual-review.sql',import.meta.url),'utf8');
try{
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema kx_event_publication_private;create schema kx_fed_event_transfer_private;create schema kx_event_lifecycle_private;create schema kx_fed_aff_private;create schema kx_fed_coord_private;create schema kx_event_club_reg_private;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('demo.actor',true),'')::uuid$$;
create function kx_event_publication_private.session_live() returns boolean language sql as $$select current_setting('demo.session',true)='live'$$;
create function kx_fed_event_transfer_private.active_account(uuid) returns boolean language sql as $$select $1=auth.uid()$$;
create function kx_fed_event_transfer_private.actor_allowed(text,uuid) returns boolean language sql as $$select ($1='federation' and $2='${fed}' and current_setting('demo.role',true)='fed') OR ($1='club' and $2='${club}' and current_setting('demo.role',true)='club')$$;
create function kx_fed_event_transfer_private.organizer_eligible(uuid) returns boolean language sql as $$select $1='${fed}'$$;
create function kx_event_publication_private.authority(uuid) returns table(federation_id uuid) language sql as $$select '${fed}'::uuid where $1 in('${event}','${aval}','${privateEvent}')$$;
create table kx_event_lifecycle_private.actions(event_id uuid);
create table kombax_eventos_publicos(id uuid,creador_tipo text,creador_perfil_directo_id uuid,nombre text,fecha_inicio timestamptz,publicado_en timestamptz,visibilidad text,estado text);
create table kombax_evento_participantes_publicos(id uuid,evento_id uuid,estado_inscripcion text,visible_publico bool,nombre_publico text);
create table kombax_evento_combates_publicos(id uuid,evento_id uuid,participante_a_id uuid,participante_b_id uuid,visible_publico bool,estado text,resultado_estado text,resultado_publicado_en timestamptz);
create table kombax_federation_club_relationships_v200(id uuid,federation_profile_id uuid,club_id uuid,status text,updated_at timestamptz);
create table kx_fed_aff_private.terms(id uuid,relationship_id uuid,federation_profile_id uuid,club_id uuid,request_id uuid,ended_at timestamptz,valid_from date,valid_until date);
create table kx_fed_aff_private.requests(id uuid,federation_profile_id uuid,club_id uuid,status text,decided_at timestamptz);
create table kx_fed_coord_private.links(relationship_id uuid,relationship_version timestamptz,club_enabled bool,federation_enabled bool);
create table kx_event_club_reg_private.proposals(id uuid,event_id uuid,club_id uuid,federation_id uuid,registration_id uuid,status text,current bool);
create function kx_event_club_reg_private.club_view_current(kx_event_club_reg_private.proposals) returns boolean language sql as $$select $1.current$$;
create table demo_self(c uuid,e uuid,p uuid);
create function kx_fed_event_transfer_private.self_registrations(uuid,uuid) returns table(source_id uuid) language sql as $$select x.p from public.demo_self x where x.c=$1 and x.e=$2$$;
create function public.app_kombax_event_visibility_mode_v236(uuid) returns text language sql as $$select case when $1='${privateEvent}' then 'selected_clubs' else 'public' end$$;
create function public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid,uuid) returns boolean language sql as $$select $2='${ownA}' and $3='club' and $4='${club}' and $5='${fed}'$$;
create function public.app_kx_fed_competitions_v1(uuid,text,uuid,integer,uuid,jsonb) returns jsonb language sql as $$select jsonb_build_object('federation_id',$1,'events',jsonb_build_array(jsonb_build_object('id','${event}','name','Organizado','starts_at','2027-01-03T10:00:00Z','status','finalizado','registration_accepted',4,'scheduled_matches',2,'official_results',3,'provisional_results',1,'private','Do not serialize this field')),'total',1)$$;
insert into kombax_eventos_publicos values('${event}','perfil_directo','${fed}','Organizado','2027-01-03','2025-01-01','publico','finalizado'),
('${aval}','perfil_directo','${otherFed}','Avalado','2027-01-04','2025-01-01','publico','en_curso'),
('${privateEvent}','perfil_directo','${otherFed}','Private event do NOT expose','2027-01-05','2025-01-01','privado','en_curso'),
('${foreign}','perfil_directo','${otherFed}','Foreign tenant do NOT expose','2027-01-05','2025-01-01','publico','en_curso');
insert into kombax_evento_participantes_publicos values('${ownA}','${event}','aceptada',true,'Private own name'),
('${ownB}','${event}','aceptada',true,'Private own other name'),('${foreignA}','${event}','aceptada',true,'Private other club'),('${foreignB}','${event}','aceptada',false,'Private undisclosed');
insert into kombax_evento_combates_publicos values('${id(30)}','${event}','${ownA}','${ownB}',true,'finalizado','oficial','2025-01-01'),
('${id(31)}','${event}','${foreignA}','${foreignB}',true,'finalizado','oficial','2025-01-01'),
('${id(32)}','${event}','${ownA}','${foreignA}',false,'finalizado','oficial','2025-01-01'),
('${id(33)}','${event}','${ownA}','${ownB}',true,'finalizado','provisional','2025-01-01'),
('${id(34)}','${event}','${ownA}','${ownB}',true,'finalizado','oficial','2099-01-01'),
('${id(35)}','${event}','${ownA}','${foreignB}',true,'finalizado','oficial','2025-01-01');
insert into demo_self values('${club}','${event}','${ownA}'),('${club}','${event}','${ownA}'),('${otherClub}','${event}','${foreignA}');
insert into kx_event_club_reg_private.proposals values('${id(40)}','${event}','${club}','${fed}','${ownB}','registered',true),
('${id(41)}','${event}','${otherClub}','${fed}','${foreignA}','registered',true),
('${id(42)}','${event}','${club}','${fed}','${foreignB}','registered',false);
insert into kombax_federation_club_relationships_v200 values('${rel}','${fed}','${club}','active','2025-01-01');
insert into kx_fed_aff_private.terms values('${term}','${rel}','${fed}','${club}','${req}',null,'2025-01-01','2099-01-01');
insert into kx_fed_aff_private.requests values('${req}','${fed}','${club}','accepted','2025-01-01');
insert into kx_fed_coord_private.links values('${rel}','2025-01-01',true,true);
set demo.actor='${user}';set demo.session='live';set demo.role='fed';
`);
await db.exec("alter table kombax_eventos_publicos add column tipo text not null default 'campeonato';create function public.app_kombax_evento_puede_gestionar_v160(uuid) returns boolean language sql as $$select exists(select 1 from public.kombax_eventos_publicos x where x.id=$1 and x.creador_perfil_directo_id='"+fed+"')$$;");await db.exec(sql);
const state=q=>db.exec(q);let n=0;
const check=async(desc,fn)=>{await fn();n++;console.log('PASS',desc)};
const snap=(side='federation',c=null,f=fed,year=2027)=>db.query('select kx_fed_comp_scope_review.snapshot($1,$2,$3,$4) as v',[f,c,side,year]).then(q=>q.rows[0].v);
await check('gate OFF by default',()=>assert.rejects(snap(),/SCOPE_DENIED/));
await state('update kx_fed_comp_scope_review.config set enabled=true');
await check('federation scope exact, own and published aval distinct',async()=>{const v=await snap();assert.equal(v.events.length,2);assert.deepEqual(v.events.map(x=>x.role),['organized','sanctioned']);assert.equal(v.events[0].official_count,3);assert.equal(v.events[1].provisional_count,null);assert.equal(v.events[1].can_operate_desk,false);assert.equal(v.total_complete,false);assert.equal(v.can_export,false);assert(!JSON.stringify(v).includes('Do not serialize'));assert(!JSON.stringify(v).includes('Private event'));assert(!JSON.stringify(v).includes('Foreign tenant'))});
await check('wrong federation denied',()=>assert.rejects(snap('federation',null,otherFed),/SCOPE_DENIED/));
await check('federation cannot impersonate club',()=>assert.rejects(snap('club',club),/SCOPE_DENIED/));
await state("set demo.role='club'");
await check('club read-only sees own deduplicated registrations and published own bouts only',async()=>{const v=await snap('club',club);const r=v.events.find(x=>x.event===event);assert.equal(v.events.length,2);assert.equal(r.registration_count,2);assert.equal(r.current_license_count,1);assert.equal(Number(r.official_count),1);assert.equal(r.provisional_count,null);assert.equal(r.scheduled_count,null);assert.equal(r.fully_validated_count,null);assert.equal(r.can_operate_desk,false);assert(!JSON.stringify(v).includes('Private own'));assert(!JSON.stringify(v).includes('other club'));assert(!JSON.stringify(v).includes(foreignA));assert(v.events.every(x=>x.role==='club_read_only'))});
await check('other club denied',()=>assert.rejects(snap('club',otherClub),/SCOPE_DENIED/));
await check('non-affiliated federation denied',()=>assert.rejects(snap('club',club,otherFed),/SCOPE_DENIED/));
await check('pending affiliation request does not confer access',async()=>{await state("update kx_fed_aff_private.requests set status='pending'");await assert.rejects(snap('club',club),/SCOPE_DENIED/);await state("update kx_fed_aff_private.requests set status='accepted'")});
await check('expired affiliation denied',async()=>{await state("update kx_fed_aff_private.terms set valid_until='2025-01-02'");await assert.rejects(snap('club',club),/SCOPE_DENIED/);await state("update kx_fed_aff_private.terms set valid_until='2099-01-01'")});
await check('revoked bilateral coordination denies',async()=>{await state("update kx_fed_coord_private.links set federation_enabled=false");await assert.rejects(snap('club',club),/SCOPE_DENIED/);await state("update kx_fed_coord_private.links set federation_enabled=true")});
await check('stale relationship revision denies',async()=>{await state("update kombax_federation_club_relationships_v200 set updated_at='2025-02-01'");await assert.rejects(snap('club',club),/SCOPE_DENIED/);await state("update kombax_federation_club_relationships_v200 set updated_at='2025-01-01'")});
await check('zero own registrants never expands to published totals',async()=>{await state("delete from demo_self;update kx_event_club_reg_private.proposals set current=false");const v=await snap('club',club);assert(v.events.every(x=>Number(x.official_count)===0&&x.registration_count===0))});
await check('no access after logout',async()=>{await state("set demo.session='revoked'");await assert.rejects(snap('club',club),/SCOPE_DENIED/);await state("set demo.session='live'")});
await check('no public/direct access to projection or gate',async()=>{const q=(await db.query("select has_schema_privilege('authenticated','kx_fed_comp_scope_review','USAGE') as s,has_function_privilege('anon','kx_fed_comp_scope_review.snapshot(uuid,uuid,text,integer)','EXECUTE') as f,has_table_privilege('authenticated','kx_fed_comp_scope_review.config','UPDATE') as t")).rows[0];assert.deepEqual(q,{s:false,f:false,t:false})});
if(secondConnection){
 await secondConnection.query("set demo.actor='"+user+"';set demo.session='live';set demo.role='club'");
 let pending;
 await db.exec('BEGIN');try{await snap('club',club);pending=secondConnection.query("update kx_fed_coord_private.links set federation_enabled=false");assert(await waitForLock(db,secondConnection));await db.exec('COMMIT');await pending;await assert.rejects(snap('club',club),/SCOPE_DENIED/);n++;console.log('PASS native race: bilateral read holds link until commit, revocation blocks next read')}catch(e){await db.exec('ROLLBACK').catch(()=>{});if(pending)await pending.catch(()=>{});throw e}
 await state("update kx_fed_coord_private.links set federation_enabled=true");
 const pid=Number((await db.query('select pg_backend_pid() as pid')).rows[0].pid);let wait;
 await secondConnection.query('BEGIN');try{await secondConnection.query("update kx_fed_coord_private.links set federation_enabled=false");wait=snap('club',club).then(x=>({x}),error=>({error}));assert(await waitForLock({query:(q,p)=>secondConnection.query(q,p)},{processID:pid}));await secondConnection.query('COMMIT');const x=await wait;assert.match(x.error?.message||'',/SCOPE_DENIED/);n++;console.log('PASS native race: revocation wins, waiting affiliate read fails closed')}catch(e){await secondConnection.query('ROLLBACK').catch(()=>{});if(wait)await wait.catch(()=>{});throw e}
 await state("update kx_fed_coord_private.links set federation_enabled=true");
}
const annual=(side='federation',c=null,f=fed,year=2027)=>db.query('select kx_fed_comp_scope_review.annual($1,$2,$3,$4) as v',[f,c,side,year]).then(q=>q.rows[0].v);
await state("set demo.role='fed'");
await check('annual totals derive from exact full source beyond page cap',async()=>{
 await db.query("insert into kombax_eventos_publicos(id,creador_tipo,creador_perfil_directo_id,nombre,fecha_inicio,publicado_en,visibilidad,estado,tipo) select gen_random_uuid(),'perfil_directo',$1,'Synthetic extra event','2027-03-01','2025-01-01','publico','finalizado','campeonato' from generate_series(1,151)",[fed]);
 const a=await annual();assert.equal(Number(a.totals.events),153);assert.equal(Number(a.totals.championships_finished),152);assert.equal(Number(a.totals.organized),152);assert.equal(Number(a.totals.sanctioned),1);assert.equal(a.months.length,12);assert.equal(Number(a.months[2].championships_finished),151);assert.equal(a.calendar_page_independent,true);assert.equal(a.historical_sanctions,'current_authority_only');
 const page=await snap();assert.equal(page.events.length,2);
});
await check('undated and wrong year excluded; cancelled separate',async()=>{await db.query("insert into kombax_eventos_publicos(id,creador_tipo,creador_perfil_directo_id,nombre,fecha_inicio,publicado_en,visibilidad,estado,tipo) values(gen_random_uuid(),'perfil_directo',$1,'Undated',null,'2025-01-01','publico','borrador','campeonato'),(gen_random_uuid(),'perfil_directo',$1,'Other year','2028-01-01','2025-01-01','publico','finalizado','campeonato'),(gen_random_uuid(),'perfil_directo',$1,'Cancelled','2027-05-01','2025-01-01','publico','cancelado','campeonato')",[fed]);const a=await annual();assert.equal(Number(a.totals.events),154);assert.equal(Number(a.totals.championships),153);assert.equal(Number(a.totals.cancelled),1);assert.equal(a.undated_excluded,true)});
await check('annual club scope excludes private/cancelled and other federation',async()=>{await state("set demo.role='club'");const a=await annual('club',club);assert.equal(Number(a.totals.events),153);assert.equal(a.can_export,false);assert.equal(a.side,'club');assert(!JSON.stringify(a).includes('Private event'));assert(!JSON.stringify(a).includes('Foreign tenant'))});
await check('revoked affiliation blocks annual result',async()=>{await state("update kx_fed_coord_private.links set club_enabled=false");await assert.rejects(annual('club',club),/SCOPE_DENIED/);await state("update kx_fed_coord_private.links set club_enabled=true")});
await check('gate disabled again denies',async()=>{await state('update kx_fed_comp_scope_review.config set enabled=false');await assert.rejects(snap('club',club),/SCOPE_DENIED/)});
console.log(n+' scope projection checks PASS; fixture only'+(secondConnection?' on native PostgreSQL.':'.'));
}finally{await db.close();}
