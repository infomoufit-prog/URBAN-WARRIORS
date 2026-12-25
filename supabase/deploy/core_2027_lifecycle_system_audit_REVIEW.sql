-- REVIEW ONLY: repair audited automatic archive, not the metrics collector or cron.
-- Existing maintenance can resume physical policy purges at its next scheduled run.
-- Before applying: independently approve the current retention backlog and maintenance window.
-- No purge execution, schedule change, data deletion, new user or paid service in this script.
begin;
set local lock_timeout = '5s';

do $guard$
begin
  if (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.app_ciclo_expirar_club_v133(uuid)')) is distinct from 'feaeb79b9427233b22207bd69003187b'
     or (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.app_ciclo_mantenimiento_global_v133()')) is distinct from '1ad5a154da4bd1fdad176862d265c991'
     or (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.app_ciclo_mantenimiento_v133(uuid)')) is distinct from '605bc59dfc02276a82487cfbd38d2d6d'
     or (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.app_kombax_data_maintenance_v133()')) is distinct from '18f4609e9f8c74e0fc40afdff0950e8c'
  then raise exception 'LIFECYCLE_AUDIT_SOURCE_DRIFT'; end if;

  if (select pg_get_constraintdef(oid) from pg_constraint where conrelid='public.contenido_ciclo_auditoria'::regclass and conname='contenido_ciclo_auditoria_accion_check')
       is distinct from 'CHECK ((accion = ANY (ARRAY[''archivar''::text, ''papelera''::text, ''restaurar''::text])))'
     or not exists(select 1 from pg_attribute where attrelid='public.contenido_ciclo_auditoria'::regclass and attname='realizado_por' and attnotnull and not attisdropped)
     or not exists(select 1 from pg_constraint where conrelid='public.contenido_ciclo_auditoria'::regclass and conname='contenido_ciclo_auditoria_realizado_por_fkey' and contype='f' and confrelid='public.perfiles'::regclass and confdeltype='r')
  then raise exception 'LIFECYCLE_AUDIT_SCHEMA_DRIFT'; end if;

  if not exists(select 1 from pg_class where oid='public.contenido_ciclo_auditoria'::regclass and relrowsecurity)
     or has_table_privilege('anon','public.contenido_ciclo_auditoria','SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('authenticated','public.contenido_ciclo_auditoria','INSERT,UPDATE,DELETE')
     or has_function_privilege('anon','public.app_ciclo_expirar_club_v133(uuid)','EXECUTE')
     or has_function_privilege('authenticated','public.app_ciclo_expirar_club_v133(uuid)','EXECUTE')
     or has_function_privilege('authenticated','public.app_ciclo_mantenimiento_global_v133()','EXECUTE')
     or has_function_privilege('authenticated','public.app_kombax_data_maintenance_v133()','EXECUTE')
  then raise exception 'LIFECYCLE_AUDIT_GRANT_DRIFT'; end if;
end
$guard$;

-- Human attribution remains mandatory (FK preserved). Only the two exact
-- non-destructive automated lifecycle actions can have a NULL human actor,
-- and must instead carry the canonical policy-engine attribution.
-- No enum/API grants are broadened; manual definitive deletion is NOT enabled here.
alter table public.contenido_ciclo_auditoria
  add column actor_tipo text not null default 'usuario',
  add column actor_sistema text,
  add constraint contenido_ciclo_auditoria_actor_v20214_check check (
    (
      actor_tipo='usuario' and realizado_por is not null and actor_sistema is null
      and accion in ('archivar','papelera','restaurar')
    ) or (
      actor_tipo='sistema' and realizado_por is null and actor_sistema is not null
      and actor_sistema='kombax.lifecycle.v133'
      and (
        (accion='papelera_expirada' and estado_anterior='papelera' and estado_nuevo='archivado'
         and recurso_tipo in ('publicacion','comunicacion','evento','notificacion','material','documento','seguimiento','asistencia','sesion'))
        or
        (accion='archivo_automatico' and estado_anterior='activo' and estado_nuevo='archivado'
         and recurso_tipo in ('sesion','notificacion'))
      )
    )
  ),
  drop constraint contenido_ciclo_auditoria_accion_check,
  alter column realizado_por drop not null;

comment on column public.contenido_ciclo_auditoria.actor_tipo is
  'usuario: mandatory referenced human profile; sistema: canonical automatic archive policy actor, never a fabricated user.';
comment on column public.contenido_ciclo_auditoria.actor_sistema is
  'Only kombax.lifecycle.v133 for automatic archive/expired-trash actions under the conditional CHECK.';

create or replace function public.app_ciclo_expirar_club_v133(p_club_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
  v_table text;
  v_type text;
  v_count integer;
  v_total integer:=0;
  v_previous_gate text:=coalesce(pg_catalog.current_setting('kombax.lifecycle_gateway',true),'');
begin
  if p_club_id is null then raise exception 'LIFECYCLE_CLUB_REQUIRED'; end if;
  perform pg_catalog.set_config('kombax.lifecycle_gateway','on',true);

  foreach v_type in array array['publicacion','comunicacion','evento','notificacion','material','documento','seguimiento','asistencia','sesion'] loop
    v_table:=case v_type when 'publicacion' then 'publicaciones_comunidad' when 'comunicacion' then 'comunicaciones' when 'evento' then 'eventos_competicion' when 'notificacion' then 'notificaciones' when 'material' then 'material_catalogo' when 'documento' then 'documentos_socios' when 'seguimiento' then 'seguimiento' when 'asistencia' then 'asistencias' when 'sesion' then 'sesiones_entrenamiento' end;
    -- UPDATE rechecks the predicate at write time. Audit only rows actually changed.
    execute pg_catalog.format($stmt$
      with changed as (
        update public.%I set ciclo_estado='archivado',
          archivado_en=coalesce(archivado_en,now()),archivado_por=coalesce(archivado_por,papelera_por),
          papelera_en=null,papelera_por=null,restaurar_hasta=null
        where club_id=$1 and ciclo_estado='papelera' and restaurar_hasta is not null and restaurar_hasta<=now()
        returning id
      )
      insert into public.contenido_ciclo_auditoria(club_id,recurso_tipo,recurso_id,accion,estado_anterior,estado_nuevo,motivo,realizado_por,actor_tipo,actor_sistema)
      select $1,$2,id,'papelera_expirada','papelera','archivado','Fin de ventana de restauración de 30 días',null,'sistema','kombax.lifecycle.v133' from changed
    $stmt$,v_table) using p_club_id,v_type;
    get diagnostics v_count=row_count;
    v_total:=v_total+v_count;
  end loop;

  with changed as (
    update public.sesiones_entrenamiento set ciclo_estado='archivado',archivado_en=now(),archivado_por=null
    where club_id=p_club_id and ciclo_estado='activo' and estado in ('completada','cancelada') and fecha<current_date-60
    returning id
  )
  insert into public.contenido_ciclo_auditoria(club_id,recurso_tipo,recurso_id,accion,estado_anterior,estado_nuevo,motivo,realizado_por,actor_tipo,actor_sistema)
  select p_club_id,'sesion',id,'archivo_automatico','activo','archivado','Sesión finalizada hace más de 60 días',null,'sistema','kombax.lifecycle.v133' from changed;
  get diagnostics v_count=row_count;
  v_total:=v_total+v_count;

  with changed as (
    update public.notificaciones n set ciclo_estado='archivado',archivado_en=now(),archivado_por=null
    where n.club_id=p_club_id and n.ciclo_estado='activo' and n.creado_en < now()-interval '90 days'
      and not public.app_notificacion_requiere_accion_v034(n.id)
    returning n.id
  )
  insert into public.contenido_ciclo_auditoria(club_id,recurso_tipo,recurso_id,accion,estado_anterior,estado_nuevo,motivo,realizado_por,actor_tipo,actor_sistema)
  select p_club_id,'notificacion',id,'archivo_automatico','activo','archivado','Aviso informativo con más de 90 días',null,'sistema','kombax.lifecycle.v133' from changed;
  get diagnostics v_count=row_count;
  v_total:=v_total+v_count;

  perform pg_catalog.set_config('kombax.lifecycle_gateway',v_previous_gate,true);
  return jsonb_build_object('ok',true,'club_id',p_club_id,'procesados',v_total);
end
$fn$;

-- Preserve the existing service-only function ACL. Authenticated managers use the
-- unchanged checked club wrapper, not this internal entrypoint.
revoke all on function public.app_ciclo_expirar_club_v133(uuid) from public,anon,authenticated;
grant execute on function public.app_ciclo_expirar_club_v133(uuid) to service_role;
commit;
