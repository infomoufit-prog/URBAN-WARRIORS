-- Additive read-only organizer inbox, no new room, member or notification records.
-- Exact active subject + canonical organizer rights. The personal account keeps its existing authorized indexes.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.app_kx_event_information_v1(uuid,text,jsonb)') AND md5(prosrc)='e2a3bedc719d1141d994eedd72a23b0f')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('kx_event_lifecycle_private.principal(uuid,text,uuid)') AND md5(prosrc)='972e8cb4047e21de20e3e8677061489a')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('kx_event_work_r321.event_owner(uuid,uuid)') AND md5(prosrc)='d3b54c8cd6e385d593aec5d58c87b088')
 THEN RAISE EXCEPTION 'EVENT_INBOX_CONTRACT_CHANGED'; END IF;
END $$;
CREATE FUNCTION public.app_kx_event_inbox_subject_20234(p_subject_type text,p_subject_id uuid)
RETURNS TABLE(event_id uuid,title text,work boolean,information boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT e.id,e.nombre,
  kx_event_work_r321.event_owner(e.id,auth.uid()),
  EXISTS(SELECT 1 FROM kx_event_information_private.rooms r WHERE r.event_id=e.id)
 FROM public.kombax_eventos_publicos e
 WHERE p_subject_type IN ('club','perfil_directo') AND p_subject_id IS NOT NULL
 AND kx_event_information_private.adult(auth.uid())
 AND kx_event_lifecycle_private.principal(e.id,p_subject_type,p_subject_id)
 AND e.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso')
 AND (kx_event_work_r321.event_owner(e.id,auth.uid()) OR EXISTS(SELECT 1 FROM kx_event_information_private.rooms r WHERE r.event_id=e.id))
 ORDER BY e.nombre,e.id LIMIT 60
$$;
REVOKE ALL ON FUNCTION public.app_kx_event_inbox_subject_20234(text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_event_inbox_subject_20234(text,uuid) TO authenticated;
COMMIT;
