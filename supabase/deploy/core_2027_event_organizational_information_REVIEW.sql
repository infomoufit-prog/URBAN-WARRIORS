-- Apply AFTER event_inbox_subject_20234 and professional participation.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.app_kx_event_information_v1(uuid,text,jsonb)') AND md5(prosrc)='e2a3bedc719d1141d994eedd72a23b0f') THEN RAISE EXCEPTION 'EVENT_INFORMATION_CONTRACT_CHANGED'; END IF;
END $$;
CREATE TABLE kx_event_professional_20235.information_subjects(
 event_id uuid NOT NULL, actor uuid NOT NULL, actor_type text NOT NULL, subject_id uuid NOT NULL,
 PRIMARY KEY(event_id,actor), FOREIGN KEY(event_id,actor) REFERENCES kx_event_information_private.members(event_id,actor)
);
ALTER TABLE kx_event_professional_20235.information_subjects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_event_professional_20235.information_subjects FROM PUBLIC,anon,authenticated,service_role;
-- Original implementation is private, preserving rate limits, organizer controls,
-- consent, history and idempotent sends without a second public bypass.
ALTER FUNCTION public.app_kx_event_information_v1(uuid,text,jsonb) SET SCHEMA kx_event_professional_20235;
ALTER FUNCTION kx_event_professional_20235.app_kx_event_information_v1(uuid,text,jsonb) RENAME TO information_original;
REVOKE ALL ON FUNCTION kx_event_professional_20235.information_original(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.app_kx_event_information_v1(p_event uuid,p_action text,p jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); t text:=p->>'actor_type'; sid uuid; social uuid; expected kx_event_professional_20235.information_subjects; allowed boolean:=false; manager boolean:=false; joined boolean:=false; result jsonb;
BEGIN
 IF a IS NULL OR NOT kx_event_information_private.adult(a) OR NOT coalesce(kx_event_publication_private.session_live(),false) OR jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'EVENT_INFORMATION_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 IF nullif(p->>'actor_id','') IS NOT NULL THEN sid:=(p->>'actor_id')::uuid; END IF;
 IF t IN ('club','federacion','competidor','profesional','marca') AND sid IS NOT NULL THEN
  social:=kx_event_professional_20235.actor_social(a,t,sid);
  allowed:=social IS NOT NULL AND coalesce(public.app_kombax_eventos_puede_actuar_social_v160(social),false) AND cardinality(kx_event_professional_20235.roles(t,sid))>0;
 END IF;
 IF p->>'subject_type' IN ('club','perfil_directo') AND nullif(p->>'subject_id','') IS NOT NULL THEN
  manager:=coalesce(kx_event_lifecycle_private.principal(p_event,p->>'subject_type',(p->>'subject_id')::uuid),false);
 END IF;
 IF p_action='join' THEN PERFORM pg_advisory_xact_lock(hashtextextended('event-info-scope:'||p_event::text||':'||a::text,0)); END IF;
 SELECT * INTO expected FROM kx_event_professional_20235.information_subjects WHERE event_id=p_event AND actor=a;
 SELECT EXISTS(SELECT 1 FROM kx_event_information_private.members WHERE event_id=p_event AND actor=a AND active) INTO joined;
 -- Historic active members retain their room access. New joins bind to a subject;
 -- leaving does not erase the binding or permit an unscoped rejoin.
 IF p_action='leave' THEN RETURN kx_event_professional_20235.information_original(p_event,p_action,p); END IF;
 IF expected.actor IS NOT NULL THEN
  allowed:=allowed AND t=expected.actor_type AND sid=expected.subject_id;
 ELSIF joined AND p_action IN ('status','history','send') THEN allowed:=true;
 END IF;
 IF p_action='join' AND NOT allowed THEN RAISE EXCEPTION 'EVENT_INFORMATION_ROLE_REQUIRED' USING ERRCODE='42501'; END IF;
 IF NOT (allowed OR manager) THEN
  IF p_action='status' THEN RETURN jsonb_build_object('available',false,'joined',false,'manager',false); END IF;
  RAISE EXCEPTION 'EVENT_INFORMATION_ROLE_REQUIRED' USING ERRCODE='42501';
 END IF;
 result:=kx_event_professional_20235.information_original(p_event,p_action,p);
 IF p_action='join' AND expected.actor IS NULL AND NOT joined AND result->>'ok'='true' THEN
  INSERT INTO kx_event_professional_20235.information_subjects VALUES(p_event,a,t,sid);
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.app_kx_event_information_v1(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_event_information_v1(uuid,text,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.app_kx_event_information_index_v1() RETURNS TABLE(event_id uuid,title text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$ SELECT e.id,e.nombre FROM kx_event_information_private.members m
 JOIN kx_event_information_private.rooms r ON r.event_id=m.event_id AND r.enabled
 JOIN public.kombax_eventos_publicos e ON e.id=m.event_id
 WHERE m.actor=auth.uid() AND m.active AND kx_event_information_private.adult(auth.uid()) AND kx_event_information_private.public_open(e.id)
 AND NOT EXISTS(SELECT 1 FROM kx_event_professional_20235.information_subjects b WHERE b.event_id=m.event_id AND b.actor=m.actor)
 ORDER BY m.joined_at DESC,e.id LIMIT 50 $$;
CREATE FUNCTION public.app_kx_event_information_subject_index_20235(p_actor_type text,p_subject_id uuid)
RETURNS TABLE(event_id uuid,title text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT e.id,e.nombre FROM kx_event_professional_20235.information_subjects b
 JOIN kx_event_information_private.members m ON m.event_id=b.event_id AND m.actor=b.actor AND m.active
 JOIN kx_event_information_private.rooms r ON r.event_id=m.event_id AND r.enabled
 JOIN public.kombax_eventos_publicos e ON e.id=m.event_id
 WHERE b.actor=auth.uid() AND b.actor_type=p_actor_type AND b.subject_id=p_subject_id AND kx_event_information_private.adult(auth.uid())
 AND kx_event_professional_20235.actor_social(auth.uid(),p_actor_type,p_subject_id) IS NOT NULL AND cardinality(kx_event_professional_20235.roles(p_actor_type,p_subject_id))>0
 AND kx_event_information_private.public_open(e.id)
 ORDER BY m.joined_at DESC,e.id LIMIT 50
$$;
REVOKE ALL ON FUNCTION public.app_kx_event_information_subject_index_20235(text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_event_information_subject_index_20235(text,uuid) TO authenticated;
COMMIT;
