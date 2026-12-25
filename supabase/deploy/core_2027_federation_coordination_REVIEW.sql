-- Staged: institutional coordination for an existing active relationship only.
-- Both sides explicitly opt in. Never grant access to either organization's private records.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_fed_coord_private;
REVOKE ALL ON SCHEMA kx_fed_coord_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS kx_fed_coord_private.links(
 relationship_id uuid PRIMARY KEY,
 relationship_version timestamptz NOT NULL,
 epoch uuid NOT NULL DEFAULT gen_random_uuid(), federation_enabled boolean NOT NULL DEFAULT false, club_enabled boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS kx_fed_coord_private.requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_key uuid NOT NULL UNIQUE,
 relationship_id uuid NOT NULL REFERENCES kx_fed_coord_private.links(relationship_id) ON DELETE RESTRICT,
 epoch uuid NOT NULL, origin_side text NOT NULL CHECK(origin_side IN ('federation','club')),
 actor uuid NOT NULL, topic text NOT NULL CHECK(topic IN ('licenses','documents','events','coordination')),
 subject text NOT NULL CHECK(char_length(subject) BETWEEN 1 AND 160), body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 3000),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','answered','closed')),
 response text CHECK(response IS NULL OR char_length(response) BETWEEN 1 AND 3000), response_actor uuid,
 created_at timestamptz NOT NULL DEFAULT now(), answered_at timestamptz, closed_at timestamptz, closed_by uuid,
 CHECK((response IS NULL)=(response_actor IS NULL)), CHECK((response IS NULL)=(answered_at IS NULL)),
 CHECK((status='closed')=(closed_at IS NOT NULL)), CHECK((closed_at IS NULL)=(closed_by IS NULL)),
 CHECK(status<>'answered' OR response IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS kx_fed_coord_requests_scope_idx ON kx_fed_coord_private.requests(relationship_id,epoch,created_at DESC,id);
CREATE TABLE IF NOT EXISTS kx_fed_coord_private.audit(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), relationship_id uuid NOT NULL, epoch uuid NOT NULL, actor uuid NOT NULL,
 actor_side text NOT NULL CHECK(actor_side IN ('federation','club')), operation text NOT NULL, request_id uuid,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE kx_fed_coord_private.links ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_coord_private.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_coord_private.audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_fed_coord_private FROM PUBLIC,anon,authenticated;
-- Invalidate consent within the same transaction as any legacy relationship change.
CREATE OR REPLACE FUNCTION kx_fed_coord_private.invalidate_relationship()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
BEGIN
 IF TG_OP='DELETE' THEN
   UPDATE kx_fed_coord_private.links SET epoch=gen_random_uuid(),federation_enabled=false,club_enabled=false,updated_at=now() WHERE relationship_id=OLD.id;
   RETURN OLD;
 END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.status IS DISTINCT FROM OLD.status OR NEW.club_id IS DISTINCT FROM OLD.club_id OR NEW.federation_profile_id IS DISTINCT FROM OLD.federation_profile_id OR NEW.updated_at IS DISTINCT FROM OLD.updated_at THEN
   UPDATE kx_fed_coord_private.links SET epoch=gen_random_uuid(),federation_enabled=false,club_enabled=false,relationship_version=NEW.updated_at,updated_at=now() WHERE relationship_id=OLD.id;
 END IF;
 RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION kx_fed_coord_private.invalidate_relationship() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS kx_fed_coord_invalidate_v1 ON public.kombax_federation_club_relationships_v200;
CREATE TRIGGER kx_fed_coord_invalidate_v1 AFTER UPDATE OR DELETE ON public.kombax_federation_club_relationships_v200 FOR EACH ROW EXECUTE FUNCTION kx_fed_coord_private.invalidate_relationship();
CREATE OR REPLACE FUNCTION public.app_kx_fed_coord_v1(p_relationship_id uuid,p_side text,p_action text DEFAULT 'state',p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE
 u uuid:=auth.uid(); r public.kombax_federation_club_relationships_v200%ROWTYPE;
 l kx_fed_coord_private.links%ROWTYPE; q kx_fed_coord_private.requests%ROWTYPE;
 own_ok boolean:=false; other_ok boolean:=false; active boolean:=false;
 key uuid; item uuid; v_topic text; v_subject text; v_body text; result jsonb; row_count bigint; changed boolean:=false;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()) AND coalesce(a.is_anonymous,false)=false) THEN RAISE EXCEPTION 'KX_COORD_AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_side IS NULL OR p_action IS NULL OR p_side NOT IN ('federation','club') OR p_action NOT IN ('state','enable','disable','create','reply','close') OR p_relationship_id IS NULL THEN RAISE EXCEPTION 'KX_COORD_INVALID' USING ERRCODE='22023'; END IF;
 IF p_action='state' THEN
   SELECT rr.* INTO r FROM public.kombax_federation_club_relationships_v200 rr JOIN public.clubes c ON c.id=rr.club_id JOIN public.perfiles_kombax_directos f ON f.id=rr.federation_profile_id WHERE rr.id=p_relationship_id AND rr.status='active' AND c.activo AND f.tipo='federacion' AND f.estado='activo' AND f.verificacion_estado='verificado';
 ELSE
   SELECT rr.* INTO r FROM public.kombax_federation_club_relationships_v200 rr JOIN public.clubes c ON c.id=rr.club_id JOIN public.perfiles_kombax_directos f ON f.id=rr.federation_profile_id WHERE rr.id=p_relationship_id AND rr.status='active' AND c.activo AND f.tipo='federacion' AND f.estado='activo' AND f.verificacion_estado='verificado' FOR SHARE OF rr,c,f;
 END IF;
 IF r.id IS NULL OR NOT (CASE WHEN p_side='federation' THEN coalesce(public.app_kombax_federation_team_has_capability_v200(r.federation_profile_id,'federation.team.communications'),false) OR coalesce(public.app_kombax_federation_team_has_capability_v200(r.federation_profile_id,'federation.clubs.manage'),false) ELSE coalesce(public.app_kombax_club_federation_staff_v200(r.club_id),false) END) THEN RAISE EXCEPTION 'KX_COORD_FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_action<>'state' THEN
   INSERT INTO kx_fed_coord_private.links(relationship_id,relationship_version) VALUES(r.id,r.updated_at) ON CONFLICT(relationship_id) DO NOTHING;
   SELECT * INTO l FROM kx_fed_coord_private.links WHERE relationship_id=r.id FOR UPDATE;
   IF l.relationship_version IS DISTINCT FROM r.updated_at THEN
     UPDATE kx_fed_coord_private.links SET relationship_version=r.updated_at,epoch=gen_random_uuid(),federation_enabled=false,club_enabled=false,updated_at=now() WHERE relationship_id=r.id RETURNING * INTO l;
   END IF;
   IF p_action='enable' THEN
     changed:=CASE WHEN p_side='federation' THEN NOT l.federation_enabled ELSE NOT l.club_enabled END;
     IF changed THEN UPDATE kx_fed_coord_private.links SET federation_enabled=CASE WHEN p_side='federation' THEN true ELSE federation_enabled END,club_enabled=CASE WHEN p_side='club' THEN true ELSE club_enabled END,updated_at=now() WHERE relationship_id=r.id RETURNING * INTO l; END IF;
   ELSIF p_action='disable' THEN
     changed:=l.federation_enabled OR l.club_enabled;
     IF changed THEN UPDATE kx_fed_coord_private.links SET epoch=gen_random_uuid(),federation_enabled=false,club_enabled=false,updated_at=now() WHERE relationship_id=r.id RETURNING * INTO l; END IF;
   ELSE
     IF NOT(l.federation_enabled AND l.club_enabled) THEN RAISE EXCEPTION 'KX_COORD_NOT_MUTUAL' USING ERRCODE='42501'; END IF;
     IF p_action='create' THEN
       key:=nullif(p_payload->>'request_key','')::uuid;v_topic:=p_payload->>'topic';v_subject:=btrim(coalesce(p_payload->>'subject',''));v_body:=btrim(coalesce(p_payload->>'body',''));
       IF key IS NULL OR v_topic IS NULL OR v_topic NOT IN ('licenses','documents','events','coordination') OR char_length(v_subject) NOT BETWEEN 1 AND 160 OR char_length(v_body) NOT BETWEEN 1 AND 3000 THEN RAISE EXCEPTION 'KX_COORD_INVALID_REQUEST' USING ERRCODE='22023'; END IF;
       INSERT INTO kx_fed_coord_private.requests(request_key,relationship_id,epoch,origin_side,actor,topic,subject,body) VALUES(key,r.id,l.epoch,p_side,u,v_topic,v_subject,v_body) ON CONFLICT(request_key) DO NOTHING RETURNING * INTO q;
       IF q.id IS NULL THEN SELECT * INTO q FROM kx_fed_coord_private.requests WHERE request_key=key; IF q.relationship_id IS DISTINCT FROM r.id OR q.epoch IS DISTINCT FROM l.epoch OR q.origin_side IS DISTINCT FROM p_side OR q.actor IS DISTINCT FROM u OR q.topic IS DISTINCT FROM v_topic OR q.subject IS DISTINCT FROM v_subject OR q.body IS DISTINCT FROM v_body THEN RAISE EXCEPTION 'KX_COORD_REQUEST_CONFLICT' USING ERRCODE='42501'; END IF; ELSE changed:=true; END IF;
     ELSE
       item:=nullif(p_payload->>'id','')::uuid;
       SELECT * INTO q FROM kx_fed_coord_private.requests WHERE id=item AND relationship_id=r.id AND epoch=l.epoch FOR UPDATE;
       IF q.id IS NULL THEN RAISE EXCEPTION 'KX_COORD_FORBIDDEN' USING ERRCODE='42501'; END IF;
       IF p_action='reply' THEN
         v_body:=btrim(coalesce(p_payload->>'response',''));
         IF q.origin_side=p_side THEN RAISE EXCEPTION 'KX_COORD_FORBIDDEN' USING ERRCODE='42501'; END IF;
         IF char_length(v_body) NOT BETWEEN 1 AND 3000 THEN RAISE EXCEPTION 'KX_COORD_INVALID_RESPONSE' USING ERRCODE='22023'; END IF;
         IF q.status='answered' AND q.response_actor=u AND q.response=v_body THEN NULL;
         ELSIF q.status='open' THEN UPDATE kx_fed_coord_private.requests SET response=v_body,response_actor=u,answered_at=now(),status='answered' WHERE id=q.id RETURNING * INTO q;changed:=true;
         ELSE RAISE EXCEPTION 'KX_COORD_STATE_CONFLICT'; END IF;
       ELSE
         IF q.origin_side<>p_side THEN RAISE EXCEPTION 'KX_COORD_FORBIDDEN' USING ERRCODE='42501'; END IF;
         IF q.status<>'closed' THEN UPDATE kx_fed_coord_private.requests SET status='closed',closed_by=u,closed_at=now() WHERE id=q.id RETURNING * INTO q;changed:=true; END IF;
       END IF;
     END IF;
   END IF;
   IF changed THEN INSERT INTO kx_fed_coord_private.audit(relationship_id,epoch,actor,actor_side,operation,request_id) VALUES(r.id,l.epoch,u,p_side,p_action,q.id); END IF;
 ELSE SELECT * INTO l FROM kx_fed_coord_private.links WHERE relationship_id=r.id; END IF;
 IF l.relationship_id IS NOT NULL AND l.relationship_version=r.updated_at THEN
   own_ok:=CASE WHEN p_side='federation' THEN l.federation_enabled ELSE l.club_enabled END;
   other_ok:=CASE WHEN p_side='federation' THEN l.club_enabled ELSE l.federation_enabled END;
   active:=own_ok AND other_ok;
 END IF;
 result:='[]'::jsonb;row_count:=0;
 IF active THEN
   SELECT count(*) INTO row_count FROM kx_fed_coord_private.requests t WHERE t.relationship_id=r.id AND t.epoch=l.epoch;
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'origin_side',t.origin_side,'topic',t.topic,'subject',t.subject,'body',t.body,'status',t.status,'response',t.response,'created_at',t.created_at,'answered_at',t.answered_at,'closed_at',t.closed_at) ORDER BY t.created_at DESC,t.id),'[]'::jsonb) INTO result FROM (SELECT * FROM kx_fed_coord_private.requests z WHERE z.relationship_id=r.id AND z.epoch=l.epoch ORDER BY z.created_at DESC,z.id LIMIT 250) t;
 END IF;
 RETURN jsonb_build_object('relationship_id',r.id,'federation_profile_id',r.federation_profile_id,'club_id',r.club_id,'side',p_side,'own_enabled',own_ok,'other_enabled',other_ok,'active',active,'requests',result,'total',row_count,'request_id',q.id);
END $function$;
REVOKE ALL ON FUNCTION public.app_kx_fed_coord_v1(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_fed_coord_v1(uuid,text,text,jsonb) TO authenticated;
-- Read-only agenda. Return no messages, responses, account IDs, internal notes or files.
CREATE OR REPLACE FUNCTION public.app_kx_fed_coord_inbox_v1(p_subject_id uuid,p_side text,p_limit integer DEFAULT 100,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $function$
DECLARE u uuid:=auth.uid(); out_data jsonb;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()) AND coalesce(a.is_anonymous,false)=false) THEN RAISE EXCEPTION 'KX_COORD_AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_subject_id IS NULL OR p_side IS NULL OR p_side NOT IN ('federation','club') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 250 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'KX_COORD_INVALID' USING ERRCODE='22023'; END IF;
 IF p_side='federation' THEN
   IF NOT EXISTS(SELECT 1 FROM public.perfiles_kombax_directos f WHERE f.id=p_subject_id AND f.tipo='federacion' AND f.estado='activo' AND f.verificacion_estado='verificado') OR NOT (coalesce(public.app_kombax_federation_team_has_capability_v200(p_subject_id,'federation.team.communications'),false) OR coalesce(public.app_kombax_federation_team_has_capability_v200(p_subject_id,'federation.clubs.manage'),false)) THEN RAISE EXCEPTION 'KX_COORD_FORBIDDEN' USING ERRCODE='42501'; END IF;
 ELSE
   IF NOT EXISTS(SELECT 1 FROM public.clubes c WHERE c.id=p_subject_id AND c.activo) OR NOT coalesce(public.app_kombax_club_federation_staff_v200(p_subject_id),false) THEN RAISE EXCEPTION 'KX_COORD_FORBIDDEN' USING ERRCODE='42501'; END IF;
 END IF;
 WITH eligible AS MATERIALIZED(
 SELECT r.id AS relationship_id,l.epoch,CASE WHEN p_side='federation' THEN c.nombre ELSE f.nombre_publico END AS counterpart
 FROM public.kombax_federation_club_relationships_v200 r
 JOIN public.clubes c ON c.id=r.club_id AND c.activo
 JOIN public.perfiles_kombax_directos f ON f.id=r.federation_profile_id AND f.tipo='federacion' AND f.estado='activo' AND f.verificacion_estado='verificado'
 JOIN kx_fed_coord_private.links l ON l.relationship_id=r.id AND l.relationship_version=r.updated_at AND l.federation_enabled AND l.club_enabled
 WHERE r.status='active' AND CASE WHEN p_side='federation' THEN r.federation_profile_id=p_subject_id ELSE r.club_id=p_subject_id END
 ), scoped AS MATERIALIZED(
 SELECT e.relationship_id,e.counterpart,q.id,q.origin_side,q.topic,q.subject,q.status,q.created_at,q.answered_at,q.closed_at
 FROM eligible e JOIN kx_fed_coord_private.requests q ON q.relationship_id=e.relationship_id AND q.epoch=e.epoch
 ), page AS(
 SELECT * FROM scoped ORDER BY CASE WHEN status='open' AND origin_side<>p_side THEN 0 WHEN status='answered' AND origin_side=p_side THEN 1 WHEN status='closed' THEN 3 ELSE 2 END,coalesce(closed_at,answered_at,created_at) DESC,id LIMIT p_limit OFFSET p_offset
 )
 SELECT jsonb_build_object('side',p_side,'subject_id',p_subject_id,'limit',p_limit,'offset',p_offset,
   'active_relationships',(SELECT count(*) FROM eligible),
   'incoming_open',(SELECT count(*) FROM scoped WHERE status='open' AND origin_side<>p_side),
   'outgoing_open',(SELECT count(*) FROM scoped WHERE status='open' AND origin_side=p_side),
   'outgoing_answered',(SELECT count(*) FROM scoped WHERE status='answered' AND origin_side=p_side),
   'total',(SELECT count(*) FROM scoped),
   'requests',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY CASE WHEN p.status='open' AND p.origin_side<>p_side THEN 0 WHEN p.status='answered' AND p.origin_side=p_side THEN 1 WHEN p.status='closed' THEN 3 ELSE 2 END,coalesce(p.closed_at,p.answered_at,p.created_at) DESC,p.id),'[]'::jsonb) FROM page p)
 ) INTO out_data;
 RETURN out_data;
END $function$;
REVOKE ALL ON FUNCTION public.app_kx_fed_coord_inbox_v1(uuid,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_fed_coord_inbox_v1(uuid,text,integer,integer) TO authenticated;
COMMIT;
