-- REVIEW / isolated demo only: no outbox, notification, email, push, recipient account or network delivery.
-- The default is disabled plus an empty server-administered exact demo allowlist.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_event_comms_demo_private;
REVOKE ALL ON SCHEMA kx_event_comms_demo_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS kx_event_comms_demo_private.config(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_event_comms_demo_private.config VALUES(true,false) ON CONFLICT(singleton) DO NOTHING;
CREATE TABLE IF NOT EXISTS kx_event_comms_demo_private.pilot(actor uuid NOT NULL,side text NOT NULL CHECK(side IN('club','federation','event')),subject uuid NOT NULL,actor_type text NOT NULL CHECK(actor_type IN('club','perfil_directo')),actor_id uuid NOT NULL,PRIMARY KEY(actor,side,subject,actor_type,actor_id));
CREATE TABLE IF NOT EXISTS kx_event_comms_demo_private.messages(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor uuid NOT NULL,side text NOT NULL,subject uuid NOT NULL,actor_type text NOT NULL,actor_id uuid NOT NULL,
 audience text NOT NULL CHECK(audience IN('affiliated_clubs','club_registrants','event_participants','event_spectators')),
 template text NOT NULL CHECK(template IN('schedule','registration','reminder','change','general')),
 title text NOT NULL CHECK(char_length(title) BETWEEN 3 AND 100),body text NOT NULL CHECK(char_length(body) BETWEEN 5 AND 1600),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','approved','simulated','cancelled')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 approved_at timestamptz,simulated_at timestamptz,simulated_read_at timestamptz,
 CHECK(simulated_at IS NULL OR approved_at IS NOT NULL),CHECK(simulated_read_at IS NULL OR simulated_at IS NOT NULL),CHECK(status<>'simulated' OR simulated_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS event_comms_demo_scope ON kx_event_comms_demo_private.messages(actor,side,subject,actor_type,actor_id,created_at DESC);
CREATE TABLE IF NOT EXISTS kx_event_comms_demo_private.requests(request_key uuid PRIMARY KEY,actor uuid NOT NULL,side text NOT NULL,subject uuid NOT NULL,actor_type text NOT NULL,actor_id uuid NOT NULL,operation text NOT NULL,payload_digest text NOT NULL,message_id uuid REFERENCES kx_event_comms_demo_private.messages(id),revision integer,created_at timestamptz NOT NULL DEFAULT now(),CHECK((message_id IS NULL)=(revision IS NULL)));
ALTER TABLE kx_event_comms_demo_private.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_comms_demo_private.pilot ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_comms_demo_private.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_comms_demo_private.requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_event_comms_demo_private FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.app_kx_event_communications_demo_v1(p_side text,p_subject uuid,p_actor_type text,p_actor_id uuid,p_action text DEFAULT 'state',p_payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
DECLARE u uuid:=auth.uid();e public.kombax_eventos_publicos%ROWTYPE;d public.perfiles_kombax_directos%ROWTYPE;m kx_event_comms_demo_private.messages%ROWTYPE;k kx_event_comms_demo_private.requests%ROWTYPE;
 enabled boolean; req uuid;msg uuid;rev integer;aud text;tpl text;ttl text;txt text;digest text;receipt jsonb;rows jsonb;off integer;lim integer;
BEGIN
 IF p_side IS NULL OR p_side NOT IN('club','federation','event') OR p_subject IS NULL OR p_actor_id IS NULL OR p_actor_type IS NULL OR p_actor_type NOT IN('club','perfil_directo') OR p_action IS NULL OR p_action NOT IN('state','create','edit','approve','cancel','simulate','simulate_read') OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR length(p_payload::text)>10000 THEN RAISE EXCEPTION 'KX_COMMS_INVALID' USING ERRCODE='22023';END IF;
 PERFORM 1 FROM auth.users a WHERE a.id=u AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()) AND NOT coalesce(a.is_anonymous,false) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_COMMS_FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT c.enabled INTO enabled FROM kx_event_comms_demo_private.config c WHERE c.singleton FOR SHARE;
 IF NOT coalesce(enabled,false) THEN RAISE EXCEPTION 'KX_COMMS_DISABLED' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM kx_event_comms_demo_private.pilot a WHERE a.actor=u AND a.side=p_side AND a.subject=p_subject AND a.actor_type=p_actor_type AND a.actor_id=p_actor_id FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_COMMS_FORBIDDEN' USING ERRCODE='42501';END IF;
 IF (p_side='club' AND (p_actor_type<>'club' OR p_actor_id<>p_subject)) OR (p_side='federation' AND (p_actor_type<>'perfil_directo' OR p_actor_id<>p_subject)) THEN RAISE EXCEPTION 'KX_COMMS_FORBIDDEN' USING ERRCODE='42501';END IF;
 IF p_actor_type='club' THEN
   PERFORM 1 FROM public.clubes c WHERE c.id=p_actor_id AND c.activo FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'KX_COMMS_FORBIDDEN' USING ERRCODE='42501';END IF;
   PERFORM 1 FROM public.miembros_club a WHERE a.club_id=p_actor_id AND a.perfil_id=u AND a.activo AND (a.rol::text IN('direccion','secretaria') OR coalesce(a.coordinacion,false)) FOR SHARE;
   IF NOT FOUND OR NOT coalesce(public.app_puede_gestionar_eventos_v033(p_actor_id),false) THEN RAISE EXCEPTION 'KX_COMMS_FORBIDDEN' USING ERRCODE='42501';END IF;
 ELSE
   SELECT * INTO d FROM public.perfiles_kombax_directos a WHERE a.id=p_actor_id AND a.perfil_id=u AND a.estado='activo' AND a.verificacion_estado='verificado' AND a.moderacion_estado='normal' AND a.workflow_estado IN('verified','limited') FOR SHARE;
   IF d.id IS NULL OR (p_side='federation' AND d.tipo IS DISTINCT FROM 'federacion') THEN RAISE EXCEPTION 'KX_COMMS_FORBIDDEN' USING ERRCODE='42501';END IF;
 END IF;
 IF p_side='event' THEN
   SELECT * INTO e FROM public.kombax_eventos_publicos a WHERE a.id=p_subject FOR SHARE;
   IF e.id IS NULL OR NOT coalesce((p_actor_type='club' AND e.creador_tipo='club' AND e.creador_club_id=p_actor_id) OR (p_actor_type='perfil_directo' AND e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=p_actor_id),false) OR NOT coalesce(public.app_kombax_evento_puede_gestionar_v160(e.id),false) OR NOT coalesce(public.app_kombax_eventos_sujeto_puede_organizar_v160(p_actor_type,p_actor_id),false) THEN RAISE EXCEPTION 'KX_COMMS_FORBIDDEN' USING ERRCODE='42501';END IF;
 END IF;
 IF p_action='state' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x WHERE x NOT IN('offset','limit')) THEN RAISE EXCEPTION 'KX_COMMS_INVALID' USING ERRCODE='22023';END IF;
   off:=coalesce((p_payload->>'offset')::integer,0);lim:=coalesce((p_payload->>'limit')::integer,20);
   IF off NOT BETWEEN 0 AND 10000 OR lim NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'KX_COMMS_INVALID' USING ERRCODE='22023';END IF;
 ELSE
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x WHERE x NOT IN('request_key','message_id','expected_revision','audience','template','title','body','confirmed')) OR p_payload->'confirmed' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'KX_COMMS_INVALID' USING ERRCODE='22023';END IF;
   req:=(p_payload->>'request_key')::uuid;IF req IS NULL THEN RAISE EXCEPTION 'KX_COMMS_INVALID' USING ERRCODE='22023';END IF;
   IF p_action IN('create','edit') THEN
     aud:=p_payload->>'audience';tpl:=p_payload->>'template';ttl:=btrim(p_payload->>'title');txt:=btrim(p_payload->>'body');
     IF aud IS NULL OR NOT ((p_side='club' AND aud='club_registrants') OR (p_side='federation' AND aud='affiliated_clubs') OR (p_side='event' AND aud IN('event_participants','event_spectators'))) OR tpl IS NULL OR tpl NOT IN('schedule','registration','reminder','change','general') OR coalesce(char_length(ttl),0) NOT BETWEEN 3 AND 100 OR coalesce(char_length(txt),0) NOT BETWEEN 5 AND 1600 THEN RAISE EXCEPTION 'KX_COMMS_INVALID' USING ERRCODE='22023';END IF;
   ELSIF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x WHERE x NOT IN('request_key','message_id','expected_revision','confirmed')) THEN RAISE EXCEPTION 'KX_COMMS_INVALID' USING ERRCODE='22023';END IF;
   IF p_action='create' THEN
     IF p_payload ? 'message_id' OR p_payload ? 'expected_revision' THEN RAISE EXCEPTION 'KX_COMMS_INVALID' USING ERRCODE='22023';END IF;
   ELSE
     msg:=(p_payload->>'message_id')::uuid;rev:=(p_payload->>'expected_revision')::integer;
     IF msg IS NULL OR rev IS NULL OR rev<=0 THEN RAISE EXCEPTION 'KX_COMMS_INVALID' USING ERRCODE='22023';END IF;
   END IF;
   -- Serialize the exact authorized identity scope; requests also have a global key.
   PERFORM pg_advisory_xact_lock(hashtextextended(p_side||':'||p_subject::text,0));
   digest:=encode(sha256(convert_to((p_payload-'request_key')::text,'UTF8')),'hex');
   INSERT INTO kx_event_comms_demo_private.requests(request_key,actor,side,subject,actor_type,actor_id,operation,payload_digest) VALUES(req,u,p_side,p_subject,p_actor_type,p_actor_id,p_action,digest) ON CONFLICT(request_key) DO NOTHING;
   SELECT * INTO k FROM kx_event_comms_demo_private.requests a WHERE a.request_key=req FOR UPDATE;
   IF k.actor IS DISTINCT FROM u OR k.side IS DISTINCT FROM p_side OR k.subject IS DISTINCT FROM p_subject OR k.actor_type IS DISTINCT FROM p_actor_type OR k.actor_id IS DISTINCT FROM p_actor_id OR k.operation IS DISTINCT FROM p_action OR k.payload_digest IS DISTINCT FROM digest THEN RAISE EXCEPTION 'KX_COMMS_REQUEST_REUSED' USING ERRCODE='42501';END IF;
   IF k.message_id IS NULL THEN
     IF p_action='create' THEN
       IF (SELECT count(*) FROM kx_event_comms_demo_private.messages a WHERE a.side=p_side AND a.subject=p_subject AND a.created_at>now()-interval '24 hours')>=10 THEN RAISE EXCEPTION 'KX_COMMS_LIMIT';END IF;
       INSERT INTO kx_event_comms_demo_private.messages(actor,side,subject,actor_type,actor_id,audience,template,title,body) VALUES(u,p_side,p_subject,p_actor_type,p_actor_id,aud,tpl,ttl,txt) RETURNING * INTO m;
     ELSE
       SELECT * INTO m FROM kx_event_comms_demo_private.messages a WHERE a.id=msg AND a.actor=u AND a.side=p_side AND a.subject=p_subject AND a.actor_type=p_actor_type AND a.actor_id=p_actor_id FOR UPDATE;
       IF m.id IS NULL OR m.revision<>rev THEN RAISE EXCEPTION 'KX_COMMS_REVISION' USING ERRCODE='42501';END IF;
       IF p_action='edit' AND m.status='draft' THEN UPDATE kx_event_comms_demo_private.messages a SET audience=aud,template=tpl,title=ttl,body=txt,revision=a.revision+1,updated_at=now() WHERE a.id=m.id RETURNING * INTO m;
       ELSIF p_action='approve' AND m.status='draft' THEN UPDATE kx_event_comms_demo_private.messages a SET status='approved',approved_at=now(),revision=a.revision+1,updated_at=now() WHERE a.id=m.id RETURNING * INTO m;
       ELSIF p_action='cancel' AND m.status IN('draft','approved') THEN UPDATE kx_event_comms_demo_private.messages a SET status='cancelled',revision=a.revision+1,updated_at=now() WHERE a.id=m.id RETURNING * INTO m;
       ELSIF p_action='simulate' AND m.status='approved' THEN
         IF (SELECT count(*) FROM kx_event_comms_demo_private.messages a WHERE a.side=p_side AND a.subject=p_subject AND a.simulated_at>now()-interval '24 hours')>=3 OR EXISTS(SELECT 1 FROM kx_event_comms_demo_private.messages a WHERE a.side=p_side AND a.subject=p_subject AND a.simulated_at>now()-interval '10 minutes') OR EXISTS(SELECT 1 FROM kx_event_comms_demo_private.messages a WHERE a.side=p_side AND a.subject=p_subject AND a.audience=m.audience AND a.title=m.title AND a.body=m.body AND a.simulated_at>now()-interval '24 hours') THEN RAISE EXCEPTION 'KX_COMMS_LIMIT';END IF;
         UPDATE kx_event_comms_demo_private.messages a SET status='simulated',simulated_at=now(),revision=a.revision+1,updated_at=now() WHERE a.id=m.id RETURNING * INTO m;
       ELSIF p_action='simulate_read' AND m.status='simulated' AND m.simulated_read_at IS NULL THEN UPDATE kx_event_comms_demo_private.messages a SET simulated_read_at=now(),revision=a.revision+1,updated_at=now() WHERE a.id=m.id RETURNING * INTO m;
       ELSE RAISE EXCEPTION 'KX_COMMS_TRANSITION' USING ERRCODE='42501';END IF;
     END IF;
     UPDATE kx_event_comms_demo_private.requests a SET message_id=m.id,revision=m.revision WHERE a.request_key=req RETURNING * INTO k;
   END IF;
   receipt:=jsonb_build_object('request_key',req,'operation',p_action,'message_id',k.message_id,'revision',k.revision,'demo',true);off:=0;lim:=20;
 END IF;
 SELECT coalesce(jsonb_agg(q.row ORDER BY q.created_at DESC,q.id),'[]'::jsonb) INTO rows FROM (
   SELECT a.created_at,a.id,jsonb_build_object('id',a.id,'audience',a.audience,'template',a.template,'title',a.title,'body',a.body,'status',a.status,'revision',a.revision,'created_at',a.created_at,'approved_at',a.approved_at,'simulated_at',a.simulated_at,'simulated_read_at',a.simulated_read_at,'simulated_recipient_count',3,'simulated_delivery_count',CASE WHEN a.simulated_at IS NULL THEN 0 ELSE 3 END,'simulated_read_count',CASE WHEN a.simulated_read_at IS NULL THEN 0 ELSE 1 END) row
   FROM kx_event_comms_demo_private.messages a WHERE a.actor=u AND a.side=p_side AND a.subject=p_subject AND a.actor_type=p_actor_type AND a.actor_id=p_actor_id ORDER BY a.created_at DESC,a.id LIMIT lim OFFSET off
 ) q;
 RETURN jsonb_build_object('side',p_side,'subject_id',p_subject,'actor_type',p_actor_type,'actor_id',p_actor_id,'demo',true,'delivery_mode','simulation_only','messages',rows,'receipt',receipt);
END $s$;
REVOKE ALL ON FUNCTION public.app_kx_event_communications_demo_v1(text,uuid,text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_event_communications_demo_v1(text,uuid,text,uuid,text,jsonb) TO authenticated;
COMMENT ON FUNCTION public.app_kx_event_communications_demo_v1(text,uuid,text,uuid,text,jsonb) IS 'Disabled by default, explicitly allowlisted isolated DEMO communication workflow. No real recipients, no outbox, email, messages, push, publication or delivery.';
COMMIT;
