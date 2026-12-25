-- Staged bilateral institutional affiliation. Legacy relationships remain separate from this consent record.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_fed_aff_private;
REVOKE ALL ON SCHEMA kx_fed_aff_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS kx_fed_aff_private.requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_key uuid NOT NULL UNIQUE,
 federation_profile_id uuid NOT NULL, club_id uuid NOT NULL,
 origin_side text NOT NULL CHECK(origin_side IN('club','federation')), proposed_by uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN('affiliation','renewal')), duration_months integer NOT NULL CHECK(duration_months BETWEEN 1 AND 24),
 relationship_label text NOT NULL CHECK(char_length(relationship_label) BETWEEN 1 AND 80),
 shared_message text NOT NULL DEFAULT '' CHECK(char_length(shared_message)<=800),
 baseline_relationship_id uuid, baseline_relationship_status text, baseline_relationship_version timestamptz, baseline_term_id uuid,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','accepted','rejected','cancelled','expired')),
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '30 days',
 decided_by uuid, decided_at timestamptz,
 CHECK((status='pending')=(decided_at IS NULL)), CHECK((decided_at IS NULL)=(decided_by IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS kx_fed_aff_one_pending ON kx_fed_aff_private.requests(federation_profile_id,club_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS kx_fed_aff_requests_fed ON kx_fed_aff_private.requests(federation_profile_id,created_at DESC,id);
CREATE INDEX IF NOT EXISTS kx_fed_aff_requests_club ON kx_fed_aff_private.requests(club_id,created_at DESC,id);
CREATE TABLE IF NOT EXISTS kx_fed_aff_private.terms(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL UNIQUE REFERENCES kx_fed_aff_private.requests(id),
 federation_profile_id uuid NOT NULL, club_id uuid NOT NULL, relationship_id uuid NOT NULL,
 valid_from date NOT NULL, valid_until date NOT NULL, accepted_at timestamptz NOT NULL DEFAULT now(),
 ended_at timestamptz, ended_reason text CHECK(ended_reason IN('renewed','withdrawn','relationship_changed')),
 CHECK(valid_until>=valid_from), CHECK((ended_at IS NULL)=(ended_reason IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS kx_fed_aff_current_term ON kx_fed_aff_private.terms(federation_profile_id,club_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS kx_fed_aff_terms_relation ON kx_fed_aff_private.terms(relationship_id) WHERE ended_at IS NULL;
CREATE TABLE IF NOT EXISTS kx_fed_aff_private.audit(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), federation_profile_id uuid NOT NULL, club_id uuid NOT NULL,
 actor uuid, side text CHECK(side IN('federation','club')), operation text NOT NULL,
 request_id uuid, term_id uuid, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE kx_fed_aff_private.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_aff_private.terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_aff_private.audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_fed_aff_private FROM PUBLIC,anon,authenticated;
-- If an old administrative route changes the actual relationship (not a note), never retain bilateral authority.
CREATE OR REPLACE FUNCTION kx_fed_aff_private.invalidate_relationship()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
 IF TG_OP='DELETE' THEN
   UPDATE kx_fed_aff_private.terms SET ended_at=now(),ended_reason='relationship_changed' WHERE relationship_id=OLD.id AND ended_at IS NULL;
   RETURN OLD;
 END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.status IS DISTINCT FROM OLD.status OR NEW.club_id IS DISTINCT FROM OLD.club_id OR NEW.federation_profile_id IS DISTINCT FROM OLD.federation_profile_id THEN
   UPDATE kx_fed_aff_private.terms SET ended_at=now(),ended_reason='relationship_changed' WHERE relationship_id=OLD.id AND ended_at IS NULL;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION kx_fed_aff_private.invalidate_relationship() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS kx_fed_aff_invalidate_v1 ON public.kombax_federation_club_relationships_v200;
CREATE TRIGGER kx_fed_aff_invalidate_v1 AFTER UPDATE OR DELETE ON public.kombax_federation_club_relationships_v200 FOR EACH ROW EXECUTE FUNCTION kx_fed_aff_private.invalidate_relationship();
CREATE OR REPLACE FUNCTION public.app_kx_fed_aff_v1(p_subject_id uuid,p_side text,p_action text DEFAULT 'state',p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 u uuid:=auth.uid(); f uuid; c uuid; v_target uuid; v_id uuid; v_key uuid; v_months integer;
 v_label text; v_message text; v_kind text; v_query text; v_status text; v_op text;
 r public.kombax_federation_club_relationships_v200%ROWTYPE;
 q kx_fed_aff_private.requests%ROWTYPE; t kx_fed_aff_private.terms%ROWTYPE; nt kx_fed_aff_private.terms%ROWTYPE;
 v_date date; v_extension_start date; v_request_id uuid; rs jsonb; ts jsonb; ds jsonb; result jsonb;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id=u AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now()) AND NOT coalesce(a.is_anonymous,false)) THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_subject_id IS NULL OR p_side IS NULL OR p_side NOT IN('club','federation') OR p_action IS NULL OR p_action NOT IN('state','search','request','accept','reject','cancel','withdraw') THEN RAISE EXCEPTION 'KX_AFF_INVALID' USING ERRCODE='22023'; END IF;
 IF p_side='club' THEN
   IF NOT EXISTS(SELECT 1 FROM public.clubes cc WHERE cc.id=p_subject_id AND cc.activo) OR NOT coalesce(public.app_kombax_club_federation_staff_v200(p_subject_id),false) THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
 ELSE
   IF NOT EXISTS(SELECT 1 FROM public.perfiles_kombax_directos ff WHERE ff.id=p_subject_id AND ff.tipo='federacion' AND ff.estado='activo' AND ff.verificacion_estado='verificado') OR NOT coalesce(public.app_kombax_federation_team_has_capability_v200(p_subject_id,'federation.clubs.manage'),false) THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
 END IF;
 IF p_action='search' THEN
   v_query:=lower(btrim(coalesce(p_payload->>'query','')));
   IF char_length(v_query) NOT BETWEEN 3 AND 80 THEN RAISE EXCEPTION 'KX_AFF_SEARCH_QUERY' USING ERRCODE='22023'; END IF;
   IF p_side='club' THEN
     SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'name',x.nombre_publico,'slug',x.slug) ORDER BY x.nombre_publico),'[]'::jsonb) INTO ds FROM(SELECT ff.id,ff.nombre_publico,ff.slug FROM public.perfiles_kombax_directos ff WHERE ff.tipo='federacion' AND ff.estado='activo' AND ff.verificacion_estado='verificado' AND (position(v_query in lower(ff.nombre_publico))>0 OR position(v_query in lower(ff.slug))>0) ORDER BY ff.nombre_publico,ff.id LIMIT 40)x;
   ELSE
     SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.club_id,'name',x.nombre_publico,'slug',x.slug) ORDER BY x.nombre_publico),'[]'::jsonb) INTO ds FROM(SELECT pp.club_id,pp.nombre_publico,pp.slug FROM public.perfiles_club_publicos pp JOIN public.clubes cc ON cc.id=pp.club_id WHERE cc.activo AND pp.visible AND NOT pp.moderacion_oculta AND (position(v_query in lower(pp.nombre_publico))>0 OR position(v_query in lower(pp.slug))>0) ORDER BY pp.nombre_publico,pp.club_id LIMIT 40)x;
   END IF;
   RETURN jsonb_build_object('subject_id',p_subject_id,'side',p_side,'targets',ds);
 END IF;
 IF p_action<>'state' THEN
   IF p_action='request' THEN
     v_target:=nullif(p_payload->>'target_id','')::uuid;v_key:=nullif(p_payload->>'request_key','')::uuid;
     v_months:=nullif(p_payload->>'duration_months','')::integer;v_kind:=p_payload->>'kind';v_label:=btrim(coalesce(p_payload->>'relationship_label',''));v_message:=btrim(coalesce(p_payload->>'shared_message',''));
     IF v_target IS NULL OR v_key IS NULL OR v_months IS NULL OR v_months NOT BETWEEN 1 AND 24 OR v_kind IS NULL OR v_kind NOT IN('affiliation','renewal') OR char_length(v_label) NOT BETWEEN 1 AND 80 OR char_length(v_message)>800 THEN RAISE EXCEPTION 'KX_AFF_INVALID_REQUEST' USING ERRCODE='22023'; END IF;
     f:=CASE WHEN p_side='federation' THEN p_subject_id ELSE v_target END;c:=CASE WHEN p_side='club' THEN p_subject_id ELSE v_target END;
   ELSIF p_action='withdraw' THEN
     v_id:=nullif(p_payload->>'id','')::uuid;
     SELECT x.* INTO t FROM kx_fed_aff_private.terms x WHERE x.id=v_id AND ((p_side='club' AND x.club_id=p_subject_id) OR (p_side='federation' AND x.federation_profile_id=p_subject_id));
     IF t.id IS NULL THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
     f:=t.federation_profile_id;c:=t.club_id;
   ELSE
     v_id:=nullif(p_payload->>'id','')::uuid;
     SELECT x.* INTO q FROM kx_fed_aff_private.requests x WHERE x.id=v_id AND ((p_side='club' AND x.club_id=p_subject_id) OR (p_side='federation' AND x.federation_profile_id=p_subject_id));
     IF q.id IS NULL THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
     f:=q.federation_profile_id;c:=q.club_id;
   END IF;
   -- Stable pair lock for operations in this module; the version and row lock also reject changes by old routes.
   PERFORM pg_advisory_xact_lock(hashtextextended(f::text||':'||c::text,0));
   PERFORM 1 FROM public.clubes cc WHERE cc.id=c AND cc.activo FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
   PERFORM 1 FROM public.perfiles_kombax_directos ff WHERE ff.id=f AND ff.tipo='federacion' AND ff.estado='activo' AND ff.verificacion_estado='verificado' FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
   IF NOT (CASE WHEN p_side='club' THEN coalesce(public.app_kombax_club_federation_staff_v200(c),false) ELSE coalesce(public.app_kombax_federation_team_has_capability_v200(f,'federation.clubs.manage'),false) END) THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
   SELECT rr.* INTO r FROM public.kombax_federation_club_relationships_v200 rr WHERE rr.federation_profile_id=f AND rr.club_id=c FOR UPDATE;
   IF p_action='request' THEN
     IF p_side='federation' AND NOT EXISTS(SELECT 1 FROM public.perfiles_club_publicos pp WHERE pp.club_id=c AND pp.visible AND NOT pp.moderacion_oculta) AND NOT coalesce(r.status='active',false) THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
     -- Idempotency scoped to actor and full original intent.
     SELECT x.* INTO q FROM kx_fed_aff_private.requests x WHERE x.request_key=v_key;
     IF q.id IS NOT NULL THEN
       IF q.federation_profile_id IS DISTINCT FROM f OR q.club_id IS DISTINCT FROM c OR q.origin_side IS DISTINCT FROM p_side OR q.proposed_by IS DISTINCT FROM u OR q.kind IS DISTINCT FROM v_kind OR q.duration_months IS DISTINCT FROM v_months OR q.relationship_label IS DISTINCT FROM v_label OR q.shared_message IS DISTINCT FROM v_message THEN RAISE EXCEPTION 'KX_AFF_REQUEST_CONFLICT' USING ERRCODE='42501'; END IF;
       v_request_id:=q.id;
     ELSE
       SELECT x.* INTO t FROM kx_fed_aff_private.terms x WHERE x.federation_profile_id=f AND x.club_id=c AND x.ended_at IS NULL FOR UPDATE;
       IF v_kind='renewal' AND (t.id IS NULL OR r.status IS DISTINCT FROM 'active' OR t.relationship_id IS DISTINCT FROM r.id) THEN RAISE EXCEPTION 'KX_AFF_NO_RENEWABLE_TERM'; END IF;
       IF v_kind='affiliation' AND t.id IS NOT NULL THEN RAISE EXCEPTION 'KX_AFF_RENEW_INSTEAD'; END IF;
       WITH expired AS(UPDATE kx_fed_aff_private.requests x SET status='expired',decided_by=u,decided_at=now() WHERE x.federation_profile_id=f AND x.club_id=c AND x.status='pending' AND x.expires_at<=now() RETURNING x.id) INSERT INTO kx_fed_aff_private.audit(federation_profile_id,club_id,actor,side,operation,request_id) SELECT f,c,u,p_side,'expire',expired.id FROM expired;
       IF EXISTS(SELECT 1 FROM kx_fed_aff_private.requests x WHERE x.federation_profile_id=f AND x.club_id=c AND x.status='pending') THEN RAISE EXCEPTION 'KX_AFF_PENDING_EXISTS'; END IF;
       INSERT INTO kx_fed_aff_private.requests(request_key,federation_profile_id,club_id,origin_side,proposed_by,kind,duration_months,relationship_label,shared_message,baseline_relationship_id,baseline_relationship_status,baseline_relationship_version,baseline_term_id)
         VALUES(v_key,f,c,p_side,u,v_kind,v_months,v_label,v_message,r.id,r.status,r.updated_at,t.id) RETURNING id INTO v_request_id;
       INSERT INTO kx_fed_aff_private.audit(federation_profile_id,club_id,actor,side,operation,request_id) VALUES(f,c,u,p_side,'request',v_request_id);
     END IF;
   ELSIF p_action='withdraw' THEN
     SELECT x.* INTO t FROM kx_fed_aff_private.terms x WHERE x.id=v_id AND x.club_id=c AND x.federation_profile_id=f FOR UPDATE;
     IF t.id IS NULL THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
     IF t.ended_at IS NULL THEN
       IF r.id IS DISTINCT FROM t.relationship_id OR r.status IS DISTINCT FROM 'active' THEN RAISE EXCEPTION 'KX_AFF_STALE'; END IF;
       UPDATE kx_fed_aff_private.terms SET ended_at=now(),ended_reason='withdrawn' WHERE id=t.id;
       UPDATE public.kombax_federation_club_relationships_v200 SET status='ended',updated_at=now() WHERE id=r.id;
       INSERT INTO kx_fed_aff_private.audit(federation_profile_id,club_id,actor,side,operation,term_id,request_id) VALUES(f,c,u,p_side,'withdraw',t.id,t.request_id);
     ELSIF t.ended_reason<>'withdrawn' THEN RAISE EXCEPTION 'KX_AFF_STALE'; END IF;
     v_request_id:=t.request_id;
   ELSE
     SELECT x.* INTO q FROM kx_fed_aff_private.requests x WHERE x.id=v_id AND x.federation_profile_id=f AND x.club_id=c FOR UPDATE;
     IF q.id IS NULL OR (p_action='cancel' AND q.origin_side<>p_side) OR (p_action IN('accept','reject') AND (q.origin_side=p_side OR q.proposed_by=u)) THEN RAISE EXCEPTION 'KX_AFF_FORBIDDEN' USING ERRCODE='42501'; END IF;
     v_status:=CASE p_action WHEN 'accept' THEN 'accepted' WHEN 'reject' THEN 'rejected' ELSE 'cancelled' END;v_request_id:=q.id;
     IF q.status=v_status AND q.decided_by=u THEN NULL; -- exact retry
     ELSIF q.status<>'pending' OR q.expires_at<=now() THEN RAISE EXCEPTION 'KX_AFF_STATE_CONFLICT';
     ELSE
       IF p_action='accept' THEN
         IF q.baseline_relationship_id IS DISTINCT FROM r.id OR q.baseline_relationship_status IS DISTINCT FROM r.status OR q.baseline_relationship_version IS DISTINCT FROM r.updated_at THEN RAISE EXCEPTION 'KX_AFF_STALE'; END IF;
         SELECT x.* INTO t FROM kx_fed_aff_private.terms x WHERE x.federation_profile_id=f AND x.club_id=c AND x.ended_at IS NULL FOR UPDATE;
         IF q.baseline_term_id IS DISTINCT FROM t.id OR (q.kind='renewal' AND (t.id IS NULL OR t.relationship_id IS DISTINCT FROM r.id OR r.status IS DISTINCT FROM 'active')) THEN RAISE EXCEPTION 'KX_AFF_STALE'; END IF;
         v_extension_start:=CASE WHEN q.kind='renewal' THEN greatest(current_date,t.valid_until+1) ELSE current_date END;
         v_date:=CASE WHEN q.kind='renewal' AND t.valid_until>=current_date THEN t.valid_from ELSE current_date END;
         IF t.id IS NOT NULL THEN UPDATE kx_fed_aff_private.terms SET ended_at=now(),ended_reason='renewed' WHERE id=t.id; END IF;
         IF r.id IS NULL THEN
           INSERT INTO public.kombax_federation_club_relationships_v200(federation_profile_id,club_id,status,relationship_label,private_note,requested_by,approved_by) VALUES(f,c,'active',q.relationship_label,'',q.proposed_by,u) ON CONFLICT(federation_profile_id,club_id) DO NOTHING RETURNING * INTO r;
           IF r.id IS NULL THEN RAISE EXCEPTION 'KX_AFF_STALE'; END IF;
         ELSE
           -- Do not overwrite private_note; retain relationship ID and existing links.
           UPDATE public.kombax_federation_club_relationships_v200 SET status='active',relationship_label=q.relationship_label,approved_by=u,updated_at=now() WHERE id=r.id RETURNING * INTO r;
         END IF;
         INSERT INTO kx_fed_aff_private.terms(request_id,federation_profile_id,club_id,relationship_id,valid_from,valid_until) VALUES(q.id,f,c,r.id,v_date,(v_extension_start+make_interval(months=>q.duration_months))::date-1) RETURNING * INTO nt;
       END IF;
       UPDATE kx_fed_aff_private.requests SET status=v_status,decided_by=u,decided_at=now() WHERE id=q.id;
       INSERT INTO kx_fed_aff_private.audit(federation_profile_id,club_id,actor,side,operation,request_id,term_id) VALUES(f,c,u,p_side,p_action,q.id,nt.id);
     END IF;
   END IF;
 END IF;
 -- Only this exact institution's bilateral history; never expose actor UUIDs, notes or other relationships.
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'federation_profile_id',x.federation_profile_id,'club_id',x.club_id,'counterpart',CASE WHEN p_side='club' THEN x.fed_name ELSE x.club_name END,'origin_side',x.origin_side,'kind',x.kind,'duration_months',x.duration_months,'relationship_label',x.relationship_label,'shared_message',x.shared_message,'status',CASE WHEN x.status='pending' AND x.expires_at<=now() THEN 'expired' ELSE x.status END,'created_at',x.created_at,'expires_at',x.expires_at,'decided_at',x.decided_at,'can_decide',x.status='pending' AND x.expires_at>now() AND x.origin_side<>p_side AND x.proposed_by<>u) ORDER BY x.created_at DESC,x.id),'[]'::jsonb) INTO rs FROM(SELECT qq.*,ff.nombre_publico fed_name,coalesce(pp.nombre_publico,cc.nombre) club_name FROM kx_fed_aff_private.requests qq JOIN public.perfiles_kombax_directos ff ON ff.id=qq.federation_profile_id JOIN public.clubes cc ON cc.id=qq.club_id LEFT JOIN public.perfiles_club_publicos pp ON pp.club_id=cc.id WHERE (p_side='club' AND qq.club_id=p_subject_id) OR (p_side='federation' AND qq.federation_profile_id=p_subject_id) ORDER BY qq.created_at DESC,qq.id LIMIT 150)x;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'request_id',x.request_id,'counterpart_id',CASE WHEN p_side='club' THEN x.federation_profile_id ELSE x.club_id END,'counterpart',CASE WHEN p_side='club' THEN x.fed_name ELSE x.club_name END,'relationship_label',x.relationship_label,'valid_from',x.valid_from,'valid_until',x.valid_until,'state',CASE WHEN x.ended_at IS NOT NULL THEN x.ended_reason WHEN NOT x.available THEN 'unavailable' WHEN x.valid_until<current_date THEN 'expired' WHEN x.valid_from>current_date THEN 'scheduled' ELSE 'active' END,'can_manage',x.ended_at IS NULL AND x.available,'accepted_at',x.accepted_at,'ended_at',x.ended_at) ORDER BY x.accepted_at DESC,x.id),'[]'::jsonb) INTO ts FROM(SELECT tt.*,ff.nombre_publico fed_name,coalesce(pp.nombre_publico,cc.nombre) club_name,qq.relationship_label,(cc.activo AND ff.estado='activo' AND ff.verificacion_estado='verificado' AND coalesce(rr.status='active' AND rr.id=tt.relationship_id AND rr.club_id=tt.club_id AND rr.federation_profile_id=tt.federation_profile_id,false)) available FROM kx_fed_aff_private.terms tt JOIN kx_fed_aff_private.requests qq ON qq.id=tt.request_id JOIN public.perfiles_kombax_directos ff ON ff.id=tt.federation_profile_id JOIN public.clubes cc ON cc.id=tt.club_id LEFT JOIN public.perfiles_club_publicos pp ON pp.club_id=cc.id LEFT JOIN public.kombax_federation_club_relationships_v200 rr ON rr.id=tt.relationship_id WHERE (p_side='club' AND tt.club_id=p_subject_id) OR (p_side='federation' AND tt.federation_profile_id=p_subject_id) ORDER BY tt.accepted_at DESC,tt.id LIMIT 150)x;
 -- Known legacy relationships: display as administrative only, allowing bilateral formalization without claiming prior consent.
 SELECT coalesce(jsonb_agg(jsonb_build_object('counterpart_id',CASE WHEN p_side='club' THEN x.federation_profile_id ELSE x.club_id END,'counterpart',CASE WHEN p_side='club' THEN x.fed_name ELSE x.club_name END,'relationship_label',x.relationship_label,'state','legacy') ORDER BY x.fed_name,x.club_name),'[]'::jsonb) INTO ds FROM(SELECT rr.federation_profile_id,rr.club_id,rr.relationship_label,ff.nombre_publico fed_name,coalesce(pp.nombre_publico,cc.nombre) club_name FROM public.kombax_federation_club_relationships_v200 rr JOIN public.perfiles_kombax_directos ff ON ff.id=rr.federation_profile_id JOIN public.clubes cc ON cc.id=rr.club_id LEFT JOIN public.perfiles_club_publicos pp ON pp.club_id=cc.id WHERE rr.status='active' AND cc.activo AND ff.tipo='federacion' AND ff.estado='activo' AND ff.verificacion_estado='verificado' AND ((p_side='club' AND rr.club_id=p_subject_id) OR (p_side='federation' AND rr.federation_profile_id=p_subject_id)) AND NOT EXISTS(SELECT 1 FROM kx_fed_aff_private.terms tt WHERE tt.relationship_id=rr.id AND tt.ended_at IS NULL) ORDER BY rr.updated_at DESC LIMIT 150)x;
 result:=jsonb_build_object('subject_id',p_subject_id,'side',p_side,'requests',rs,'terms',ts,'legacy',ds,'request_id',v_request_id,'limit',150);
 RETURN result;
END $fn$;
REVOKE ALL ON FUNCTION public.app_kx_fed_aff_v1(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_fed_aff_v1(uuid,text,text,jsonb) TO authenticated;
COMMIT;
