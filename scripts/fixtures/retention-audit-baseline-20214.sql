-- Exact production function definitions captured by read-only catalog query on 2026-12-25.
-- Test fixture only. No user records. Never execute against a remote database.
-- Non-guarded app_guard_ciclo_v038 CRLF normalized; guarded functions preserve exact bodies.
CREATE OR REPLACE FUNCTION public.app_ciclo_accion_v038(p_club_id uuid, p_recurso_tipo text, p_ids uuid[], p_accion text, p_motivo text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_uid uuid:=auth.uid();v_table text;v_id uuid;v_old text;v_new text;v_count integer:=0;v_restore timestamptz;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.app_puede_gestionar_ciclo_v038(p_club_id) then raise exception 'LIFECYCLE_FORBIDDEN'; end if;
  if p_accion is null or p_accion not in ('archivar','papelera','restaurar') then raise exception 'LIFECYCLE_ACTION_INVALID'; end if;
  if coalesce(array_length(p_ids,1),0)=0 or array_length(p_ids,1)>200 then raise exception 'LIFECYCLE_IDS_INVALID'; end if;
  v_table:=case p_recurso_tipo when 'publicacion' then 'publicaciones_comunidad' when 'comunicacion' then 'comunicaciones' when 'evento' then 'eventos_competicion' when 'notificacion' then 'notificaciones' when 'material' then 'material_catalogo' when 'documento' then 'documentos_socios' when 'seguimiento' then 'seguimiento' when 'asistencia' then 'asistencias' when 'sesion' then 'sesiones_entrenamiento' else null end;
  if v_table is null then raise exception 'LIFECYCLE_RESOURCE_INVALID'; end if;
  if p_recurso_tipo='notificacion' and p_accion<>'restaurar' and exists(select 1 from public.notificaciones n where n.club_id=p_club_id and n.id=any(p_ids) and public.app_notificacion_requiere_accion_v034(n.id)) then raise exception 'LIFECYCLE_ACTIONABLE_NOTIFICATION'; end if;
  perform set_config('kombax.lifecycle_gateway','on',true);
  foreach v_id in array p_ids loop
    execute format('select ciclo_estado,restaurar_hasta from public.%I where club_id=$1 and id=$2 for update',v_table) into v_old,v_restore using p_club_id,v_id;
    if v_old is null then continue; end if;
    if p_accion='restaurar' and v_old='papelera' and v_restore is not null and v_restore<=now() then raise exception 'LIFECYCLE_RESTORE_EXPIRED'; end if;
    v_new:=case p_accion when 'archivar' then 'archivado' when 'papelera' then 'papelera' else 'activo' end;
    if v_old=v_new then continue; end if;
    execute format('update public.%I set ciclo_estado=$1,archivado_en=case when $1=''archivado'' then coalesce(archivado_en,now()) when $1=''activo'' then null else archivado_en end,archivado_por=case when $1=''archivado'' then coalesce(archivado_por,$2) when $1=''activo'' then null else archivado_por end,papelera_en=case when $1=''papelera'' then now() else null end,papelera_por=case when $1=''papelera'' then $2 else null end,restaurar_hasta=case when $1=''papelera'' then now()+interval ''30 days'' else null end where club_id=$3 and id=$4',v_table) using v_new,v_uid,p_club_id,v_id;
    insert into public.contenido_ciclo_auditoria(club_id,recurso_tipo,recurso_id,accion,estado_anterior,estado_nuevo,motivo,realizado_por) values(p_club_id,p_recurso_tipo,v_id,p_accion,v_old,v_new,nullif(btrim(coalesce(p_motivo,'')),''),v_uid);
    v_count:=v_count+1;
  end loop;
  return jsonb_build_object('ok',true,'club_id',p_club_id,'recurso_tipo',p_recurso_tipo,'accion',p_accion,'actualizados',v_count);
end $function$;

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

CREATE OR REPLACE FUNCTION public.app_ciclo_mantenimiento_global_v133()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_club uuid; v_total integer:=0; v_result jsonb;
begin for v_club in select id from public.clubes loop v_result:=public.app_ciclo_expirar_club_v133(v_club); v_total:=v_total+coalesce((v_result->>'procesados')::integer,0); end loop; return jsonb_build_object('ok',true,'expirados',v_total,'checked_at',now()); end $function$;

CREATE OR REPLACE FUNCTION public.app_ciclo_mantenimiento_v133(p_club_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$ begin if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if; if not public.app_puede_gestionar_ciclo_v038(p_club_id) then raise exception 'LIFECYCLE_FORBIDDEN'; end if; return public.app_ciclo_expirar_club_v133(p_club_id); end $function$;

CREATE OR REPLACE FUNCTION public.app_guard_ciclo_v038()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if (new.ciclo_estado,new.archivado_en,new.archivado_por,new.papelera_en,new.papelera_por,new.restaurar_hasta)
     is distinct from
     (old.ciclo_estado,old.archivado_en,old.archivado_por,old.papelera_en,old.papelera_por,old.restaurar_hasta)
     and coalesce(current_setting('kombax.lifecycle_gateway',true),'')<>'on' then
    raise exception 'LIFECYCLE_GATEWAY_REQUIRED';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.app_kombax_data_maintenance_v133()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$ declare v_lifecycle jsonb;v_purge jsonb; begin v_lifecycle:=public.app_ciclo_mantenimiento_global_v133(); v_purge:=public.app_kombax_retention_purge_v133(); return jsonb_build_object('ok',true,'lifecycle',v_lifecycle,'retention',v_purge,'ran_at',now()); end $function$;

CREATE OR REPLACE FUNCTION public.app_puede_gestionar_ciclo_v038(p_club_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select public.app_kombax_support_club_v140(p_club_id)
    or exists(select 1 from public.miembros_club m where m.club_id=p_club_id and m.perfil_id=auth.uid() and m.activo and (m.rol in ('direccion','secretaria') or coalesce(m.coordinacion,false)));
$function$;
