-- Applied in production, migration history version 20261221013129. Archive only; do not replay automatically.
DO $migration$
DECLARE v_def text;
BEGIN
 SELECT pg_get_constraintdef(oid) INTO STRICT v_def FROM pg_constraint WHERE conrelid='public.notificaciones'::regclass AND conname='notificaciones_subject_scope_v199' AND contype='c';
 IF v_def LIKE '%platform_application%' AND v_def LIKE '%professional_credential%' THEN
   EXECUTE 'ALTER TABLE public.notificaciones ADD CONSTRAINT notificaciones_subject_scope_owner_fix CHECK ((' || substring(v_def from 7) || ') OR (club_id IS NULL AND subject_type = ''platform_application'' AND subject_id IS NOT NULL AND perfil_id IS NOT NULL AND rol_destino IS NULL AND tipo = ''owner_action''))';
   ALTER TABLE public.notificaciones DROP CONSTRAINT notificaciones_subject_scope_v199;
   ALTER TABLE public.notificaciones RENAME CONSTRAINT notificaciones_subject_scope_owner_fix TO notificaciones_subject_scope_v199;
 ELSE RAISE EXCEPTION 'Unexpected existing notification constraint; migration aborted'; END IF;
END $migration$;
