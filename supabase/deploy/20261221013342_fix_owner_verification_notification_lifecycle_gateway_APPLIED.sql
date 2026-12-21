-- Applied in production, migration history version 20261221013342. Archive only; do not replay automatically.
DO $migration$
DECLARE
 v_def text;
 v_old text := 'update public.notificaciones set leida=true,leida_en=coalesce(leida_en,now()),ciclo_estado=''archivado'',archivado_en=coalesce(archivado_en,now())';
 v_new text := 'DECLARE v_previous_gateway text := current_setting(''kombax.lifecycle_gateway'',true); BEGIN
    PERFORM set_config(''kombax.lifecycle_gateway'',''on'',true);
    update public.notificaciones set leida=true,leida_en=coalesce(leida_en,now()),ciclo_estado=''archivado'',archivado_en=coalesce(archivado_en,now())';
 v_tail text := 'where subject_id=v_id and club_id is null and coalesce((datos->>''requiere_accion'')::boolean,false);';
 v_tail_new text := 'where subject_id=v_id and club_id is null and subject_type in (v_kind,''verification'') and coalesce((datos->>''requiere_accion'')::boolean,false);
    PERFORM set_config(''kombax.lifecycle_gateway'',coalesce(v_previous_gateway,''''),true);
   EXCEPTION WHEN OTHERS THEN
    PERFORM set_config(''kombax.lifecycle_gateway'',coalesce(v_previous_gateway,''''),true); RAISE;
   END;';
BEGIN
 SELECT pg_get_functiondef('public.app_kombax_owner_verification_lifecycle_r118()'::regprocedure) INTO STRICT v_def;
 IF strpos(v_def,v_old)=0 OR strpos(v_def,v_tail)=0 OR strpos(v_def,'v_previous_gateway')>0 THEN RAISE EXCEPTION 'Unexpected existing function definition; abort'; END IF;
 EXECUTE replace(replace(v_def,v_old,v_new),v_tail,v_tail_new);
END $migration$;
