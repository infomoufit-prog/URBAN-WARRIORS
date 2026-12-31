import fs from 'node:fs/promises';import A from 'node:assert/strict';
import {openIsolatedPg,waitForLock} from '../../scripts/test-embedded-pg-helper.mjs';
if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Real local PostgreSQL required for exact concurrency');
const {db,secondConnection:second}=await openIsolatedPg({label:'kx-class-timer-routine'});const id=n=>'12000000-0000-4000-8000-'+String(n).padStart(12,'0');
const club=id(1),other=id(2),manager=id(11),monitor=id(12),pupil=id(13),otherManager=id(14),assigned=id(15),group=id(21),otherGroup=id(22),unassigned=id(23),scope=id(24),classId=id(31),otherClass=id(32),unassignedClass=id(33),ownStandalone=id(34),assignedStandalone=id(35),group2Class=id(36);
let n=0,seq=100;const eq=(a,b)=>{A.deepEqual(a,b);n++};const deny=async(f,re)=>{await A.rejects(f,re);n++};const exec=s=>db.exec(s);const value=async(sql,params=[]) => (await db.query(sql,params)).rows[0].v;
const actor=async(who,role='authenticated')=>exec("reset role;set test.actor='"+who+"';set test.live='yes';set role "+role);const admin=()=>exec('reset role');
const sql=await fs.readFile(new URL('./class-routine-review.sql',import.meta.url),'utf8');
const preset={version:1,mode:'intervals',rounds:5,work:180,rest:90,warmup:30,sound:true,audio:{work:'bell',rest:'tone',finish:'applause',volume:35,countdown:true,vibration:false}};
const opts={club,role:'direccion',source:'group',session:classId,action:'read',context:null,rev:null,req:null,preset:null};
const run=(p={},connection=db)=>{const a={...opts,...p};return connection.query('select public.kx_class_timer_routine_review_v1($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) v',[a.club,a.role,a.source,a.session,a.action,a.context,a.rev,a.req,a.preset===null?null:JSON.stringify(a.preset)]).then(q=>q.rows[0].v)};
try{
 await exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.actor',true),'')::uuid$$;
 create schema kx_event_publication_private;create function kx_event_publication_private.session_live() returns boolean language sql stable as $$select current_setting('test.live',true)='yes'$$;
 create table public.clubes(id uuid primary key,activo boolean);
 create table public.miembros_club(id uuid primary key default gen_random_uuid(),club_id uuid,perfil_id uuid,rol text,activo boolean,coordinacion boolean default false);
 create table public.grupos(id uuid primary key,club_id uuid,activo boolean,monitor_principal_id uuid);
 create table public.sesiones_entrenamiento(id uuid primary key,club_id uuid not null,grupo_id uuid not null,fecha date not null,hora_inicio time not null,hora_fin time,monitor_id uuid,estado text,ciclo_estado text,custom_plan_revision integer not null default 0,serie_id uuid);
 create schema kx_custom_class_private;
 create table kx_custom_class_private.standalone(id uuid primary key,club_id uuid not null,created_by uuid not null,fecha date not null,hora_inicio time not null,hora_fin time,monitor_id uuid,estado text,custom_plan_revision integer not null);
 create table public.club_ambito_grupos(ambito_id uuid,club_id uuid,grupo_id uuid,activo boolean);
 create table public.club_ambitos_trabajo(id uuid,club_id uuid,activo boolean);
 create table public.club_ambito_equipo(ambito_id uuid,club_id uuid,perfil_id uuid,activo boolean);
 create table test_attendance(id int primary key,record text); insert into test_attendance values(1,'unchanged');
 create function public.tiene_rol_club(p_club uuid, variadic roles text[]) returns boolean language sql stable security definer as $$select exists(select 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=auth.uid() and m.activo and m.rol=any(roles))$$;
 insert into clubes values('${club}',true),('${other}',true);
 insert into miembros_club(club_id,perfil_id,rol,activo) values('${club}','${manager}','direccion',true),('${club}','${monitor}','monitor',true),('${club}','${pupil}','alumno',true),('${other}','${otherManager}','direccion',true),('${club}','${assigned}','monitor',true);
 insert into grupos values('${group}','${club}',true,'${monitor}'),('${otherGroup}','${other}',true,null),('${unassigned}','${club}',true,null);
 insert into club_ambitos_trabajo values('${scope}','${club}',true);insert into club_ambito_grupos values('${scope}','${club}','${unassigned}',true);insert into club_ambito_equipo values('${scope}','${club}','${assigned}',true);
 insert into sesiones_entrenamiento(id,club_id,grupo_id,fecha,hora_inicio,hora_fin,monitor_id,estado,ciclo_estado,custom_plan_revision) values
 ('${classId}','${club}','${group}','2027-01-03','10:00','11:00','${monitor}','programada','activo',0),
 ('${otherClass}','${other}','${otherGroup}','2027-01-03','10:00','11:00',null,'programada','activo',0),
 ('${unassignedClass}','${club}','${unassigned}','2027-01-03','10:00','11:00',null,'programada','activo',0),
 ('${group2Class}','${club}','${group}','2027-01-03','11:00','12:00','${monitor}','programada','activo',2);
 insert into kx_custom_class_private.standalone values('${ownStandalone}','${club}','${monitor}','2027-01-03','12:00','13:00','${monitor}','programada',1),('${assignedStandalone}','${club}','${manager}','2027-01-03','13:00','14:00','${monitor}','programada',1);
 `);
 const schema=await fs.readFile('supabase/migration_archive/R306_no_ejecutar/057_club_work_scopes_finance_privacy.sql','utf8');
 await exec(schema.slice(schema.indexOf('create or replace function public.monitor_asignado_a_grupo_v057('),schema.indexOf('create or replace function public.monitor_puede_ver_socio_v057(')));
 // Use the canonical helper from the archived source, never silently change the review migration.
 const helperHash=await value("select md5(prosrc) v from pg_proc where oid='public.monitor_asignado_a_grupo_v057(uuid)'::regprocedure");
 console.log('canonical monitor helper hash',helperHash);
 if(helperHash!=='91976cd0db9a488b784bfb1611309f8c'){await deny(()=>exec(sql),/TIMER_ROUTINE_SOURCE_DRIFT/);await exec('rollback');await exec(sql.replace('91976cd0db9a488b784bfb1611309f8c',helperHash));}else await exec(sql);
 await actor(manager);await deny(()=>run(),/TIMER_ROUTINE_DISABLED/);await admin();await exec('update kx_training_timer_private.gate set enabled=true');await actor('', 'anon');await deny(()=>run(),/permission denied/);await actor(pupil);await deny(()=>run({role:'alumno'}),/TIMER_ROUTINE_DENIED/);await deny(()=>run(),/TIMER_ROUTINE_DENIED/);
 await actor(otherManager);await deny(()=>run(),/TIMER_ROUTINE_DENIED/);await deny(()=>run({club:other,session:classId}),/TIMER_ROUTINE_DENIED/);
 await actor(manager);await deny(()=>run({role:'monitor'}),/TIMER_ROUTINE_DENIED/);await deny(()=>run({session:otherClass}),/TIMER_ROUTINE_DENIED/);await deny(()=>value('select count(*) v from kx_training_timer_private.routines'),/permission denied/);
 let a=await run();eq(a.revision,0);eq(a.preset,null);eq(a.can_edit,true);eq(a.stale,false);eq(a.confirmed,null);
 const p={action:'save',context:a.context,rev:0,req:id(++seq),preset};const stored=await run(p);eq(stored.revision,1);eq(stored.preset,preset);eq(stored.confirmed,{request_id:p.req,operation:'save',revision:1});eq(await run(p),stored);
 await deny(()=>run({...p,preset:{...preset,rounds:6}}),/TIMER_ROUTINE_CONFLICT/);await deny(()=>run({...p,req:id(++seq)}),/TIMER_ROUTINE_STALE/);
 await actor(monitor);let m=await run({role:'monitor'});eq(m.preset,preset);eq(m.can_edit,true);await deny(()=>run({role:'monitor',session:unassignedClass}),/TIMER_ROUTINE_DENIED/);const updated=await run({role:'monitor',action:'save',context:m.context,rev:m.revision,req:id(++seq),preset:{...preset,rest:0}});eq(updated.revision,2);eq(updated.preset.rest,0);
 await actor(assigned);eq((await run({role:'monitor',session:unassignedClass})).can_edit,true);await deny(()=>run({role:'monitor'}),/TIMER_ROUTINE_DENIED/);
 await admin();await exec("update club_ambito_equipo set activo=false");await actor(assigned);await deny(()=>run({role:'monitor',session:unassignedClass}),/TIMER_ROUTINE_DENIED/);
 await actor(manager);let s=await run({source:'standalone',session:assignedStandalone});eq(s.can_edit,true);const sr=await run({source:'standalone',session:assignedStandalone,action:'save',context:s.context,rev:s.revision,req:id(++seq),preset});eq(sr.revision,1);
 await actor(monitor);let rs=await run({role:'monitor',source:'standalone',session:assignedStandalone});eq(rs.preset,preset);eq(rs.can_edit,false);await deny(()=>run({role:'monitor',source:'standalone',session:assignedStandalone,action:'save',context:rs.context,rev:rs.revision,req:id(++seq),preset}),/TIMER_ROUTINE_DENIED/);let own=await run({role:'monitor',source:'standalone',session:ownStandalone});eq(own.can_edit,true);eq((await run({role:'monitor',source:'standalone',session:ownStandalone,action:'save',context:own.context,rev:own.revision,req:id(++seq),preset})).revision,1);
 await actor(manager);let b=await run({session:group2Class});eq((await run({session:group2Class,action:'save',context:b.context,rev:b.revision,req:id(++seq),preset})).revision,1);
 await admin();await exec("update sesiones_entrenamiento set custom_plan_revision=3 where id='"+group2Class+"'");await actor(manager);b=await run({session:group2Class});eq(b.stale,true);eq(b.preset,null);eq(b.revision,1);await deny(()=>run({session:group2Class,action:'save',context:a.context,rev:1,req:id(++seq),preset}),/TIMER_ROUTINE_STALE/);eq((await run({session:group2Class,action:'save',context:b.context,rev:b.revision,req:id(++seq),preset})).revision,2);
 await admin();await exec("update grupos set monitor_principal_id='"+assigned+"' where id='"+group+"'");await actor(monitor);await deny(()=>run({role:'monitor'}),/TIMER_ROUTINE_DENIED/);await actor(assigned);let reassign=await run({role:'monitor'});eq(reassign.stale,true);eq(reassign.preset,null);
 await actor(manager);a=await run();for(const invalid of [{...preset,result:'KO'},{...preset,rounds:0},{...preset,work:1.9},{...preset,rest:1801},{...preset,audio:{...preset.audio,volume:101}},{...preset,audio:{...preset.audio,finish:'external-url'}},{...preset,audio:{...preset.audio,wakeLock:true}}])await deny(()=>run({action:'save',context:a.context,rev:a.revision,req:id(++seq),preset:invalid}),/TIMER_ROUTINE_INVALID/);
 const clear=await run({action:'clear',context:a.context,rev:a.revision,req:id(++seq)});eq(clear.revision,3);eq(clear.preset,null);eq(clear.stale,false);
 // Two actual connections racing on one revision: second waits then observes stale revision.
 await actor(manager);a=await run();await exec('begin');const newest=await run({action:'save',context:a.context,rev:a.revision,req:id(++seq),preset});
 await second.query("set test.actor='"+manager+"';set test.live='yes';set role authenticated");const race=run({action:'save',context:a.context,rev:a.revision,req:id(++seq),preset:{...preset,rest:15}},second).then(()=>null,e=>e);await waitForLock(db,second);await exec('commit');A.match(String(await race),/TIMER_ROUTINE_STALE/);n++;eq((await run()).preset,preset);
 // Gate disable waits for in-flight authorized operation, then blocks subsequent access.
 await exec('begin');await run();await second.query('reset role');const off=second.query('update kx_training_timer_private.gate set enabled=false');await waitForLock(db,second);await exec('commit');await off;await deny(()=>run(),/TIMER_ROUTINE_DISABLED/);
 await admin();await exec('update kx_training_timer_private.gate set enabled=true');await actor(manager);await exec("set test.live='no'");await deny(()=>run(),/TIMER_ROUTINE_DENIED/);await admin();await exec("delete from sesiones_entrenamiento where id='"+classId+"'");eq(await value("select count(*)::int v from kx_training_timer_private.routines where session_id='"+classId+"'"),0);await exec("delete from kx_custom_class_private.standalone where id='"+ownStandalone+"'");eq(await value("select count(*)::int v from kx_training_timer_private.routines where standalone_id='"+ownStandalone+"'"),0);
 eq(await value("select record v from test_attendance where id=1"),'unchanged');eq(await value("select custom_plan_revision v from sesiones_entrenamiento where id='"+group2Class+"'"),3);
 console.log('PASS '+n+' real PostgreSQL class routine checks; source drift guard and archived helper fixture, gate OFF, tenant/role, read-only assigned monitor, stale/reassign/delete, input limits, replay and two connection races');
}finally{await db.close();}
