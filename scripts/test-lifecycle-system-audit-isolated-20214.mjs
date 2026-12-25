import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const baseline=read('scripts/fixtures/retention-audit-baseline-20214.sql');
const patch=read('supabase/deploy/core_2027_lifecycle_system_audit_REVIEW.sql');
const rollback=read('supabase/rollbacks/core_2027_lifecycle_system_audit_REVIEW_rollback.sql');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const c1=uuid(1),c2=uuid(2), manager1=uuid(3),manager2=uuid(4);
const tables=['publicaciones_comunidad','comunicaciones','eventos_competicion','notificaciones','material_catalogo','documentos_socios','seguimiento','asistencias','sesiones_entrenamiento'];
const row=async(db,s,p=[]) => (await db.query(s,p)).rows[0];
let checks=0;
function check(val,msg){assert.ok(val,msg);checks++;}
function eq(a,b,msg){assert.deepEqual(a,b,msg);checks++;}
async function denied(db,query,matcher,args=[]){await assert.rejects(db.query(query,args),matcher);checks++;}
async function fixture(){
  const db=new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
       select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to anon,authenticated,service_role;
    create table public.clubes(id uuid primary key);
    create table public.perfiles(id uuid primary key);
    create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean,coordinacion boolean);
    grant select on public.miembros_club to authenticated;
    create function public.app_kombax_support_club_v140(uuid) returns boolean language sql stable as $$ select false $$;
    create table public.contenido_ciclo_auditoria(
      id bigint generated always as identity primary key,
      club_id uuid not null references public.clubes(id) on delete cascade,
      recurso_tipo text not null,
      recurso_id uuid not null,
      accion text not null check(accion in ('archivar','papelera','restaurar')),
      estado_anterior text not null,estado_nuevo text not null,motivo text,
      realizado_por uuid not null references public.perfiles(id) on delete restrict,
      realizado_en timestamptz not null default now(),check(char_length(coalesce(motivo,''))<=500)
    );
    alter table public.contenido_ciclo_auditoria enable row level security;
    revoke all on public.contenido_ciclo_auditoria from public,anon,authenticated;
    grant select on public.contenido_ciclo_auditoria to authenticated;
    grant select,insert,update,delete on public.contenido_ciclo_auditoria to service_role;
    create policy contenido_ciclo_auditoria_select_v038 on public.contenido_ciclo_auditoria for select to authenticated using (
      exists(select 1 from public.miembros_club m where m.club_id=contenido_ciclo_auditoria.club_id and m.perfil_id=(select auth.uid()) and m.activo and (m.rol in ('direccion','secretaria') or coalesce(m.coordinacion,false)))
    );
    ${tables.map(t=>`create table public.${t}(id uuid primary key,club_id uuid not null,ciclo_estado text not null default 'activo',
       archivado_en timestamptz,archivado_por uuid,papelera_en timestamptz,papelera_por uuid,restaurar_hasta timestamptz,
       estado text,fecha date,creado_en timestamptz default now(),actionable boolean default false);`).join('\n')}
    create function public.app_notificacion_requiere_accion_v034(p_id uuid) returns boolean stable language sql as $$
      select actionable from public.notificaciones where id=p_id
    $$;
    -- Deliberate harmless stub: never run the production retention purge, even here.
    create table public.fixture_purge_marker(ran_at timestamptz default now());
    create function public.app_kombax_retention_purge_v133() returns jsonb language plpgsql as $$
      begin insert into public.fixture_purge_marker default values; return jsonb_build_object('fixture_stub',true); end
    $$;
  `);
  await db.exec(baseline);
  await db.exec(`
    ${tables.map(t=>`create trigger ${t}_guard_ciclo_v038 before update on public.${t} for each row execute function public.app_guard_ciclo_v038();`).join('\n')}
    revoke all on function public.app_ciclo_expirar_club_v133(uuid),public.app_ciclo_mantenimiento_global_v133(),public.app_kombax_data_maintenance_v133() from public,anon,authenticated;
    grant execute on function public.app_ciclo_expirar_club_v133(uuid),public.app_ciclo_mantenimiento_global_v133(),public.app_kombax_data_maintenance_v133() to service_role;
    revoke all on function public.app_ciclo_mantenimiento_v133(uuid),public.app_ciclo_accion_v038(uuid,text,uuid[],text,text) from public,anon;
    grant execute on function public.app_ciclo_mantenimiento_v133(uuid),public.app_ciclo_accion_v038(uuid,text,uuid[],text,text) to authenticated;
  `);
  await db.query('insert into public.clubes values($1),($2)',[c1,c2]);
  await db.query('insert into public.perfiles values($1),($2)',[manager1,manager2]);
  await db.query("insert into public.miembros_club values($1,$2,'direccion',true,false),($3,$4,'direccion',true,false)",[c1,manager1,c2,manager2]);
  for(let i=0;i<tables.length;i++){
    await db.query(`insert into public.${tables[i]}(id,club_id,ciclo_estado,papelera_en,papelera_por,restaurar_hasta) values($1,$2,'papelera',now()-interval '31 days',$3,now()-interval '1 day')`,[uuid(100+i),c1,manager1]);
  }
  await db.query("insert into public.publicaciones_comunidad(id,club_id,ciclo_estado,papelera_en,restaurar_hasta) values($1,$2,'papelera',now(),now()+interval '29 days')",[uuid(200),c1]);
  await db.query("insert into public.publicaciones_comunidad(id,club_id) values($1,$2)",[uuid(201),c1]);
  await db.query("insert into public.sesiones_entrenamiento(id,club_id,estado,fecha) values($1,$2,'completada',current_date-61),($3,$2,'pendiente',current_date-75),($4,$2,'cancelada',current_date-60)",[uuid(210),c1,uuid(211),uuid(212)]);
  await db.query("insert into public.notificaciones(id,club_id,creado_en,actionable) values($1,$2,now()-interval '91 days',false),($3,$2,now()-interval '91 days',true),($4,$2,now()-interval '89 days',false),($5,$6,now()-interval '91 days',false)",[uuid(220),c1,uuid(221),uuid(222),uuid(230),c2]);
  return db;
}
async function role(db,rol,user=''){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role '+rol)}
async function count(db,t,filter='true'){return Number((await row(db,`select count(*) n from public.${t} where ${filter}`)).n);}
const db=await fixture();
try{
  // Exact former production path fails; the whole archived change rolls back.
  await role(db,'service_role');
  await denied(db,'select public.app_kombax_data_maintenance_v133()',/null value in column "realizado_por"/);
  await db.exec('reset role');
  eq(await count(db,'contenido_ciclo_auditoria'),0,'failed prior run leaves no audit');
  eq(await count(db,'fixture_purge_marker'),0,'no retention even in fixture on failed archive');
  eq((await row(db,'select ciclo_estado from public.notificaciones where id=$1',[uuid(220)])).ciclo_estado,'activo','old update rolled back');

  // Live-source guards execute against exact captured functions and fixture schema.
  await db.exec(patch);
  check((await row(db,"select not has_function_privilege('authenticated','public.app_ciclo_expirar_club_v133(uuid)','EXECUTE') ok")).ok,'internal helper remains unexposed');
  check((await row(db,"select not has_table_privilege('authenticated','public.contenido_ciclo_auditoria','INSERT,UPDATE,DELETE') ok")).ok,'no direct user DML');
  check((await row(db,"select relrowsecurity from pg_class where oid='public.contenido_ciclo_auditoria'::regclass")).relrowsecurity,'RLS preserved');
  check((await row(db,"select exists(select 1 from pg_constraint where conrelid='public.contenido_ciclo_auditoria'::regclass and conname='contenido_ciclo_auditoria_realizado_por_fkey' and confdeltype='r') ok")).ok,'human FK ON DELETE RESTRICT preserved');
  await role(db,'authenticated',manager1);
  await denied(db,'select public.app_ciclo_expirar_club_v133($1)',/permission denied/,[c1]);
  await denied(db,'select public.app_kombax_data_maintenance_v133()',/permission denied/);
  await denied(db,'select public.app_ciclo_mantenimiento_v133($1)',/LIFECYCLE_FORBIDDEN/,[c2]);
  const result=(await row(db,'select public.app_ciclo_mantenimiento_v133($1) result',[c1])).result;
  eq(result.procesados,11,'9 expired trash + one old session + one old informational notice');
  eq((await row(db,"select coalesce(current_setting('kombax.lifecycle_gateway',true),'') setting")).setting,'','local lifecycle gateway restored');
  eq(await count(db,'contenido_ciclo_auditoria'),11,'RLS-visible own-club system rows');
  const manual=(await row(db,"select public.app_ciclo_accion_v038($1,'publicacion',array[$2]::uuid[],'archivar','fixture human') result",[c1,uuid(201)])).result;
  eq(manual.actualizados,1,'original manual archive continues working');
  eq(await count(db,'contenido_ciclo_auditoria',"actor_tipo='usuario' and realizado_por is not null and actor_sistema is null"),1,'manual human attribution intact');
  await role(db,'anon');
  await denied(db,'select public.app_ciclo_mantenimiento_v133($1)',/permission denied/,[c1]);
  await denied(db,'select * from public.contenido_ciclo_auditoria',/permission denied/);
  await db.exec('reset role');
  eq((await row(db,'select ciclo_estado from public.notificaciones where id=$1',[uuid(221)])).ciclo_estado,'activo','actionable notification never auto-archives');
  eq((await row(db,'select ciclo_estado from public.notificaciones where id=$1',[uuid(222)])).ciclo_estado,'activo','young notice kept');
  eq((await row(db,'select ciclo_estado from public.sesiones_entrenamiento where id=$1',[uuid(211)])).ciclo_estado,'activo','unfinished session kept');
  eq((await row(db,'select ciclo_estado from public.sesiones_entrenamiento where id=$1',[uuid(212)])).ciclo_estado,'activo','exact 60-day boundary kept');
  eq((await row(db,'select ciclo_estado from public.publicaciones_comunidad where id=$1',[uuid(200)])).ciclo_estado,'papelera','unexpired restore window kept');
  eq((await row(db,'select archivado_por from public.publicaciones_comunidad where id=$1',[uuid(100)])).archivado_por,manager1,'previous human trash origin retained as metadata');
  eq((await row(db,'select ciclo_estado from public.notificaciones where id=$1',[uuid(230)])).ciclo_estado,'activo','other club unaffected by scoped manager call');
  eq(await count(db,'contenido_ciclo_auditoria',"actor_tipo='sistema' and actor_sistema='kombax.lifecycle.v133' and realizado_por is null"),11,'canonical system attribution, no invented profile');

  // Same real global scheduler entrypoint; only physical purge dependency is a harmless stub.
  await role(db,'service_role');
  const global=(await row(db,'select public.app_kombax_data_maintenance_v133() result')).result;
  eq(global.lifecycle.expirados,1,'scheduled wrapper archives other club only');
  eq(global.retention.fixture_stub,true,'purge dependency is isolated stub');
  const repeat=(await row(db,'select public.app_kombax_data_maintenance_v133() result')).result;
  eq(repeat.lifecycle.expirados,0,'repeated run idempotent');
  await db.exec('reset role');
  eq(await count(db,'contenido_ciclo_auditoria'),13,'one audit per actual changed row plus manual');
  eq(await count(db,'fixture_purge_marker'),2,'wrapper reached harmless stub twice');

  // Regression matrix: malformed audit combinations are rejected even by privileged test inserts.
  const ins="insert into public.contenido_ciclo_auditoria(club_id,recurso_tipo,recurso_id,accion,estado_anterior,estado_nuevo,motivo,realizado_por,actor_tipo,actor_sistema) values($1,$2,$3,$4,$5,$6,'fixture',$7,$8,$9)";
  const cases=[
    ['publicacion','archivar','activo','archivado',null,'usuario',null],
    ['notificacion','archivo_automatico','activo','archivado',manager1,'usuario',null],
    ['notificacion','archivo_automatico','activo','archivado',null,'sistema',null],
    ['notificacion','archivo_automatico','activo','archivado',null,'sistema','otro'],
    ['notificacion','archivo_automatico','activo','archivado',manager1,'sistema','kombax.lifecycle.v133'],
    ['notificacion','archivo_automatico','activo','papelera',null,'sistema','kombax.lifecycle.v133'],
    ['notificacion','archivo_automatico','papelera','archivado',null,'sistema','kombax.lifecycle.v133'],
    ['documento','archivo_automatico','activo','archivado',null,'sistema','kombax.lifecycle.v133'],
    ['inventado','papelera_expirada','papelera','archivado',null,'sistema','kombax.lifecycle.v133'],
    ['notificacion','restaurar','archivado','activo',null,'sistema','kombax.lifecycle.v133'],
    ['notificacion','eliminar_definitivo','papelera','eliminado',manager1,'usuario',null],
    ['notificacion','archivar','activo','archivado',manager1,'usuario','kombax.lifecycle.v133'],
    ['notificacion','archivar','activo','archivado',uuid(999),'usuario',null]
  ];
  for (const [resource,action,prior,next,human,kind,sys] of cases){
     await denied(db,ins,/check constraint|foreign key/,[c1,resource,uuid(300),action,prior,next,human,kind,sys]);
  }
  eq(await count(db,'contenido_ciclo_auditoria'),13,'invalid rows never persist');

  // Atomic write+audit: inject failure; externally visible state remains unmodified.
  await db.query("insert into public.notificaciones(id,club_id,creado_en,actionable) values($1,$2,now()-interval '95 days',false)",[uuid(240),c1]);
  await db.exec("create function public.fixture_abort_system() returns trigger language plpgsql as $$ begin if new.actor_tipo='sistema' then raise exception 'FIXTURE_AUDIT_FAILED'; end if; return new; end $$;create trigger fixture_abort before insert on public.contenido_ciclo_auditoria for each row execute function public.fixture_abort_system()");
  await role(db,'service_role');
  await denied(db,'select public.app_ciclo_expirar_club_v133($1)',/FIXTURE_AUDIT_FAILED/,[c1]);
  await db.exec('reset role');
  eq((await row(db,'select ciclo_estado from public.notificaciones where id=$1',[uuid(240)])).ciclo_estado,'activo','audit rejection rolls back affected state');
  eq(await count(db,'contenido_ciclo_auditoria'),13,'no phantom audit');
  await db.exec('drop trigger fixture_abort on public.contenido_ciclo_auditoria;drop function public.fixture_abort_system()');

  // Rollback must refuse if it would destroy valid system-attributed audit history.
  await assert.rejects(db.exec(rollback),/LIFECYCLE_AUDIT_HISTORY_MUST_BE_PRESERVED/);checks++;
  await db.exec('rollback');
  eq(await count(db,'contenido_ciclo_auditoria'),13,'rollback refusal preserves history');
} finally { await db.close(); }

const clean=await fixture();
try{
  await clean.exec(patch);
  await clean.exec(rollback);
  eq((await row(clean,"select md5(prosrc) hash from pg_proc where oid='public.app_ciclo_expirar_club_v133(uuid)'::regprocedure")).hash,'feaeb79b9427233b22207bd69003187b','rollback restores exact former function');
  check((await row(clean,"select attnotnull from pg_attribute where attrelid='public.contenido_ciclo_auditoria'::regclass and attname='realizado_por'")).attnotnull,'old NOT NULL restored');
  eq(await count(clean,'contenido_ciclo_auditoria'),0,'clean rollback preserves all rows');
} finally { await clean.close(); }
console.log(`PASS lifecycle system audit · ${checks} checks · exact cron/manager entrypoints with isolated fixtures and harmless purge stub · production untouched`);
