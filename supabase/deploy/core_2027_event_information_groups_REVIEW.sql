-- Additive, independent from competitor coordination / ticket access.
-- Apply only after review. One organizer-enabled public information room per event.
BEGIN;
CREATE SCHEMA kx_event_information_private;
REVOKE ALL ON SCHEMA kx_event_information_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_event_information_private.rooms(
 event_id uuid PRIMARY KEY REFERENCES public.kombax_eventos_publicos(id) ON DELETE RESTRICT,
 enabled boolean NOT NULL DEFAULT true, created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE kx_event_information_private.members(
 event_id uuid NOT NULL REFERENCES kx_event_information_private.rooms(event_id) ON DELETE RESTRICT,
 actor uuid NOT NULL, active boolean NOT NULL DEFAULT true,
 joined_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(event_id,actor)
);
CREATE TABLE kx_event_information_private.messages(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES kx_event_information_private.rooms(event_id) ON DELETE RESTRICT,
 actor uuid NOT NULL, request_id uuid NOT NULL, body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 1000),
 organizer boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 hidden boolean NOT NULL DEFAULT false, hidden_by uuid, hidden_at timestamptz,
 UNIQUE(event_id,actor,request_id)
);
CREATE INDEX ON kx_event_information_private.messages(event_id,created_at DESC,id DESC);
CREATE INDEX ON kx_event_information_private.messages(actor,created_at DESC);
CREATE INDEX ON kx_event_information_private.members(actor,event_id) WHERE active;
ALTER TABLE kx_event_information_private.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_information_private.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_information_private.messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_event_information_private FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_event_information_private.adult(a uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$ SELECT a IS NOT NULL AND EXISTS(SELECT 1 FROM auth.users u WHERE u.id=a AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false) AND (u.banned_until IS NULL OR u.banned_until<=now()))
 AND EXISTS(SELECT 1 FROM public.kombax_account_private_r117 g WHERE g.perfil_id=a AND g.fecha_nacimiento<=(current_date-interval '18 years')::date) $$;
CREATE FUNCTION kx_event_information_private.public_open(e uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$ SELECT EXISTS(SELECT 1 FROM kx_public_explorer_r316.modes m WHERE m.kind='events' AND m.enabled)
 AND EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e
 AND v.visibilidad='publico' AND public.app_kombax_event_visibility_mode_v236(v.id)='public'
 AND v.publicado_en<=now() AND v.fecha_inicio IS NOT NULL AND v.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso')) $$;
REVOKE ALL ON FUNCTION kx_event_information_private.adult(uuid),kx_event_information_private.public_open(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.app_kx_event_information_v1(p_event uuid,p_action text,p jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid:=auth.uid(); manager boolean:=false; enabled boolean:=false; joined boolean:=false; opened boolean:=false; req uuid; msg text; mid uuid; prior text; before_at timestamptz; before_id uuid;
BEGIN
 IF a IS NULL OR p_event IS NULL OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=a AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false) AND (u.banned_until IS NULL OR u.banned_until<=now())) THEN RAISE EXCEPTION 'EVENT_INFORMATION_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_action='leave' THEN UPDATE kx_event_information_private.members SET active=false WHERE event_id=p_event AND actor=a; RETURN jsonb_build_object('ok',true);END IF;
 IF NOT kx_event_information_private.adult(a) THEN RAISE EXCEPTION 'EVENT_INFORMATION_ADULT_REQUIRED' USING ERRCODE='42501';END IF;
 IF p->>'subject_type' IN ('club','perfil_directo') AND nullif(p->>'subject_id','') IS NOT NULL THEN
 manager:=coalesce(kx_event_lifecycle_private.principal(p_event,p->>'subject_type',(p->>'subject_id')::uuid),false);
 END IF;
 SELECT coalesce((SELECT r.enabled FROM kx_event_information_private.rooms r WHERE r.event_id=p_event),false) INTO enabled;
 SELECT EXISTS(SELECT 1 FROM kx_event_information_private.members m WHERE m.event_id=p_event AND m.actor=a AND m.active) INTO joined;
 opened:=kx_event_information_private.public_open(p_event);
 IF p_action='status' THEN
  -- No state leak for an event the caller cannot see.
  IF NOT opened AND NOT manager THEN RETURN jsonb_build_object('available',false,'joined',joined,'manager',false);END IF;
  RETURN jsonb_build_object('available',opened AND enabled,'joined',joined,'manager',manager,'enabled',enabled);
 END IF;
 IF p_action IN ('enable','close','hide') THEN
  IF NOT manager THEN RAISE EXCEPTION 'EVENT_INFORMATION_MANAGE_REQUIRED' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM public.kombax_eventos_publicos v WHERE v.id=p_event AND v.estado NOT IN ('cancelado','finalizado') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'EVENT_INFORMATION_UNAVAILABLE';END IF;
  IF p_action='enable' THEN
   INSERT INTO kx_event_information_private.rooms(event_id,created_by) VALUES(p_event,a) ON CONFLICT(event_id) DO UPDATE SET enabled=true,updated_at=now();
  ELSIF p_action='close' THEN UPDATE kx_event_information_private.rooms SET enabled=false,updated_at=now() WHERE event_id=p_event;
  ELSE
   UPDATE kx_event_information_private.messages SET hidden=true,hidden_by=a,hidden_at=now()
    WHERE event_id=p_event AND id=(p->>'message_id')::uuid AND NOT hidden;
   IF NOT FOUND THEN RAISE EXCEPTION 'EVENT_INFORMATION_MESSAGE_UNAVAILABLE';END IF;
  END IF;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF NOT opened OR NOT enabled THEN RAISE EXCEPTION 'EVENT_INFORMATION_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_action='join' THEN
  IF p->>'consent' IS DISTINCT FROM 'event-info-v1' THEN RAISE EXCEPTION 'EVENT_INFORMATION_CONSENT_REQUIRED';END IF;
  INSERT INTO kx_event_information_private.members(event_id,actor) VALUES(p_event,a) ON CONFLICT(event_id,actor) DO UPDATE SET active=true,joined_at=now();
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF NOT joined THEN RAISE EXCEPTION 'EVENT_INFORMATION_JOIN_REQUIRED' USING ERRCODE='42501';END IF;
 IF p_action='history' THEN
  before_at:=nullif(p->>'before_at','')::timestamptz;before_id:=nullif(p->>'before_id','')::uuid;
  IF (before_at IS NULL)<>(before_id IS NULL) THEN RAISE EXCEPTION 'EVENT_INFORMATION_CURSOR';END IF;
  RETURN (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at,x.id),'[]'::jsonb) FROM
   (SELECT m.id,m.body,m.organizer,m.created_at,m.actor=a AS mine FROM kx_event_information_private.messages m
    WHERE m.event_id=p_event AND NOT m.hidden AND (before_at IS NULL OR (m.created_at,m.id)<(before_at,before_id))
    ORDER BY m.created_at DESC,m.id DESC LIMIT 50) x);
 ELSIF p_action='send' THEN
  req:=nullif(p->>'request_id','')::uuid;msg:=btrim(coalesce(p->>'body',''));
  IF req IS NULL OR char_length(msg) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'EVENT_INFORMATION_MESSAGE_INVALID';END IF;
  -- Serialize limits across all event groups per actor; replays are idempotent.
  PERFORM pg_advisory_xact_lock(hashtextextended('event-information:'||a::text,0));
  SELECT m.id,m.body INTO mid,prior FROM kx_event_information_private.messages m WHERE m.event_id=p_event AND m.actor=a AND m.request_id=req;
  IF mid IS NOT NULL THEN IF prior<>msg THEN RAISE EXCEPTION 'EVENT_INFORMATION_REQUEST_REUSED';END IF;RETURN jsonb_build_object('ok',true,'id',mid);END IF;
  IF EXISTS(SELECT 1 FROM kx_event_information_private.messages m WHERE m.event_id=p_event AND m.actor=a AND m.created_at>clock_timestamp()-interval '2 seconds')
  OR (SELECT count(*) FROM kx_event_information_private.messages m WHERE m.actor=a AND m.created_at>clock_timestamp()-interval '1 minute')>=10 THEN RAISE EXCEPTION 'EVENT_INFORMATION_RATE_LIMIT';END IF;
  -- Recheck after lock to prevent late send after exit/closure.
  PERFORM 1 FROM kx_event_information_private.rooms r JOIN kx_event_information_private.members m ON m.event_id=r.event_id WHERE r.event_id=p_event AND r.enabled AND m.actor=a AND m.active FOR UPDATE OF r,m;
  IF NOT FOUND OR NOT kx_event_information_private.public_open(p_event) THEN RAISE EXCEPTION 'EVENT_INFORMATION_UNAVAILABLE';END IF;
  INSERT INTO kx_event_information_private.messages(event_id,actor,request_id,body,organizer) VALUES(p_event,a,req,msg,manager) RETURNING id INTO mid;
  RETURN jsonb_build_object('ok',true,'id',mid);
 END IF;
 RAISE EXCEPTION 'EVENT_INFORMATION_OPERATION_INVALID';
END $$;
CREATE FUNCTION public.app_kx_event_information_index_v1() RETURNS TABLE(event_id uuid,title text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$ SELECT e.id,e.nombre FROM kx_event_information_private.members m
 JOIN kx_event_information_private.rooms r ON r.event_id=m.event_id AND r.enabled
 JOIN public.kombax_eventos_publicos e ON e.id=m.event_id
 WHERE m.actor=auth.uid() AND m.active AND kx_event_information_private.adult(auth.uid()) AND kx_event_information_private.public_open(e.id)
 ORDER BY m.joined_at DESC,e.id LIMIT 50 $$;
REVOKE ALL ON FUNCTION public.app_kx_event_information_v1(uuid,text,jsonb),public.app_kx_event_information_index_v1() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_event_information_v1(uuid,text,jsonb),public.app_kx_event_information_index_v1() TO authenticated;
COMMIT;
