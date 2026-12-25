-- REVIEW ROLLBACK ONLY BEFORE ANY SYSTEM AUDIT ROW EXISTS.
-- Refuse rather than discard audit history or fabricate a user actor.
-- Restores the broken prior archive behavior: a separate incident decision is required.
-- No data deletion and no cron change.
begin;
set local lock_timeout = '5s';
lock table public.contenido_ciclo_auditoria in access exclusive mode;
do $guard$
begin
  if (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.app_ciclo_expirar_club_v133(uuid)')) is distinct from 'f3037229c1abd62e33a1ec0847d5b609' then
    raise exception 'LIFECYCLE_AUDIT_ROLLBACK_SOURCE_DRIFT';
  end if;
  if exists(select 1 from public.contenido_ciclo_auditoria where actor_tipo<>'usuario' or realizado_por is null or actor_sistema is not null or accion not in ('archivar','papelera','restaurar')) then
    raise exception 'LIFECYCLE_AUDIT_HISTORY_MUST_BE_PRESERVED';
  end if;
end
$guard$;
CREATE OR REPLACE FUNCTION public.app_ciclo_expirar_club_v133(p_club_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_table text; v_type text; v_count integer; v_total integer:=0; v_ids uuid[];
begin
  if p_club_id is null then raise exception 'LIFECYCLE_CLUB_REQUIRED'; end if;
  foreach v_type in array array['publicacion','comunicacion','evento','notificacion','material','documento','seguimiento','asistencia','sesion'] loop
    v_table:=case v_type when 'publicacion' then 'publicaciones_comunidad' when 'comunicacion' then 'comunicaciones' when 'evento' then 'eventos_competicion' when 'notificacion' then 'notificaciones' when 'material' then 'material_catalogo' when 'documento' then 'documentos_socios' when 'seguimiento' then 'seguimiento' when 'asistencia' then 'asistencias' when 'sesion' then 'sesiones_entrenamiento' end;
    execute format('select array_agg(id) from public.%I where club_id=$1 and ciclo_estado=''papelera'' and restaurar_hasta is not null and restaurar_hasta<=now()',v_table) into v_ids using p_club_id;
    v_count:=coalesce(array_length(v_ids,1),0);
    if v_count>0 then
      perform set_config('kombax.lifecycle_gateway','on',true);
      execute format('update public.%I set ciclo_estado=''archivado'',archivado_en=coalesce(archivado_en,now()),archivado_por=coalesce(archivado_por,papelera_por),papelera_en=null,papelera_por=null,restaurar_hasta=null where club_id=$1 and id=any($2)',v_table) using p_club_id,v_ids;
      insert into public.contenido_ciclo_auditoria(club_id,recurso_tipo,recurso_id,accion,estado_anterior,estado_nuevo,motivo,realizado_por) select p_club_id,v_type,x,'papelera_expirada','papelera','archivado','Fin de ventana de restauración de 30 días',null from unnest(v_ids) x;
      v_total:=v_total+v_count;
    end if;
  end loop;
  select array_agg(id) into v_ids from public.sesiones_entrenamiento where club_id=p_club_id and ciclo_estado='activo' and estado in ('completada','cancelada') and fecha < current_date-60;
  v_count:=coalesce(array_length(v_ids,1),0);
  if v_count>0 then
    perform set_config('kombax.lifecycle_gateway','on',true);
    update public.sesiones_entrenamiento set ciclo_estado='archivado',archivado_en=now(),archivado_por=null where club_id=p_club_id and id=any(v_ids);
    insert into public.contenido_ciclo_auditoria(club_id,recurso_tipo,recurso_id,accion,estado_anterior,estado_nuevo,motivo,realizado_por) select p_club_id,'sesion',x,'archivo_automatico','activo','archivado','Sesión finalizada hace más de 60 días',null from unnest(v_ids) x;
    v_total:=v_total+v_count;
  end if;
  select array_agg(id) into v_ids from public.notificaciones n where n.club_id=p_club_id and n.ciclo_estado='activo' and n.creado_en < now()-interval '90 days' and not public.app_notificacion_requiere_accion_v034(n.id);
  v_count:=coalesce(array_length(v_ids,1),0);
  if v_count>0 then
    perform set_config('kombax.lifecycle_gateway','on',true);
    update public.notificaciones set ciclo_estado='archivado',archivado_en=now(),archivado_por=null where club_id=p_club_id and id=any(v_ids);
    insert into public.contenido_ciclo_auditoria(club_id,recurso_tipo,recurso_id,accion,estado_anterior,estado_nuevo,motivo,realizado_por) select p_club_id,'notificacion',x,'archivo_automatico','activo','archivado','Aviso informativo con más de 90 días',null from unnest(v_ids) x;
    v_total:=v_total+v_count;
  end if;
  return jsonb_build_object('ok',true,'club_id',p_club_id,'procesados',v_total);
end $function$;
alter table public.contenido_ciclo_auditoria
  add constraint contenido_ciclo_auditoria_accion_check check(accion in ('archivar','papelera','restaurar')),
  alter column realizado_por set not null,
  drop constraint contenido_ciclo_auditoria_actor_v20214_check,
  drop column actor_sistema,
  drop column actor_tipo;
revoke all on function public.app_ciclo_expirar_club_v133(uuid) from public,anon,authenticated;
grant execute on function public.app_ciclo_expirar_club_v133(uuid) to service_role;
commit;
