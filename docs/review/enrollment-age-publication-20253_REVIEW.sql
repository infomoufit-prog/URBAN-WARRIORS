-- REVIEW only; after private workflow. Deliberately separate gate and review.
-- Never treat a signed enrollment or manager declaration itself as adult proof.
BEGIN;
CREATE TABLE kx_club_fighter_private.enrollment_age_publication_gate_20253(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL DEFAULT false,activation_epoch uuid NOT NULL DEFAULT gen_random_uuid());
INSERT INTO kx_club_fighter_private.enrollment_age_publication_gate_20253(singleton,enabled) VALUES(true,false);
CREATE TRIGGER enrollment_age_publication_gate_epoch_20253 BEFORE UPDATE OF enabled ON kx_club_fighter_private.enrollment_age_publication_gate_20253 FOR EACH ROW EXECUTE FUNCTION kx_club_fighter_private.enrollment_age_gate_epoch_reset_20253();
ALTER TABLE kx_club_fighter_private.enrollment_age_publication_gate_20253 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_fighter_private.enrollment_age_publication_gate_20253 FROM PUBLIC,anon,authenticated,service_role;
-- Exact live original check is audited before apply; old source kinds stay unchanged.
ALTER TABLE kx_club_fighter_private.member_sport_transition_candidates DROP CONSTRAINT member_sport_transition_candidates_evidence_kind_check;
ALTER TABLE kx_club_fighter_private.member_sport_transition_candidates ADD CONSTRAINT member_sport_transition_candidates_evidence_kind_check CHECK(evidence_kind IN ('sport_document','prior_verified_age','enrollment_reference_verified'));
CREATE TABLE kx_club_fighter_private.enrollment_age_candidate_bindings_20253(
 candidate_id uuid NOT NULL REFERENCES kx_club_fighter_private.member_sport_transition_candidates(id) ON DELETE CASCADE,
 candidate_revision bigint NOT NULL CHECK(candidate_revision>0),case_id uuid NOT NULL REFERENCES kx_club_fighter_private.enrollment_age_cases_20253(id),
 case_revision bigint NOT NULL CHECK(case_revision>0),activation_epoch uuid NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(candidate_id,candidate_revision)
);
ALTER TABLE kx_club_fighter_private.enrollment_age_candidate_bindings_20253 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_fighter_private.enrollment_age_candidate_bindings_20253 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_club_fighter_private.enrollment_age_publication_enabled_20253() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$SELECT kx_club_fighter_private.enrollment_age_gate_20253() AND coalesce((SELECT enabled FROM kx_club_fighter_private.enrollment_age_publication_gate_20253 WHERE singleton),false)$$;
CREATE FUNCTION kx_club_fighter_private.enrollment_age_candidate_current_20253(c kx_club_fighter_private.member_sport_transition_candidates) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$SELECT kx_club_fighter_private.enrollment_age_publication_enabled_20253() AND EXISTS(
 SELECT 1 FROM kx_club_fighter_private.enrollment_age_candidate_bindings_20253 b
 JOIN kx_club_fighter_private.enrollment_age_cases_20253 a ON a.id=b.case_id AND a.revision=b.case_revision AND a.source_fingerprint=b.source_fingerprint
 WHERE b.candidate_id=c.id AND b.candidate_revision=c.revision AND b.activation_epoch=(SELECT activation_epoch FROM kx_club_fighter_private.enrollment_age_publication_gate_20253 WHERE singleton) AND a.account_id=c.account_id AND a.grant_id=c.grant_id AND a.club_id=c.club_id AND a.socio_id=c.socio_id
 AND kx_club_fighter_private.enrollment_age_case_current_20253(a))
$$;
-- Preserve the existing function identity, ACL, old source semantics and all original joins/guards.
CREATE OR REPLACE FUNCTION kx_club_fighter_private.member_transition_ready(p_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 select exists(select 1 from kx_club_fighter_private.member_sport_transition_candidates c
 join kx_club_fighter_private.member_sport_records r on r.club_id=c.club_id and r.socio_id=c.socio_id and r.linked_account=c.account_id and r.revision=c.source_revision
 join public.socios s on s.id=c.socio_id and s.club_id=c.club_id and s.perfil_id=c.account_id and s.estado='activo'
 join kx_club_fighter_private.publication_grants g on g.id=c.grant_id and g.account_id=c.account_id and g.club_id=c.club_id and g.socio_id=c.socio_id
 where c.id=p_id and c.revoked_at is null and exists(select 1 from kx_club_fighter_private.member_sport_transition_config where singleton and enabled)
 and kx_club_fighter_private.grant_current(g.id) and CASE WHEN c.evidence_kind='enrollment_reference_verified' THEN kx_club_fighter_private.enrollment_age_candidate_current_20253(c) ELSE kx_club_fighter_private.member_transition_age_ok(c.account_id,c.grant_id,c.evidence_kind) END
 and not exists(select 1 from public.kx_sport_athletes_r280 a where a.account_id=c.account_id))
$$;
-- Old transition_prepare is intentionally NOT changed; it rejects the new source kind.
CREATE FUNCTION public.kx_enrollment_age_publication_status_20253(p_club uuid,p_socio uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; g uuid; c kx_club_fighter_private.enrollment_age_cases_20253; t kx_club_fighter_private.member_sport_transition_candidates;
BEGIN
 IF kx_club_fighter_private.member_record_actor(p_club) IS NOT TRUE THEN RAISE EXCEPTION 'AGE_PUBLICATION_FORBIDDEN' USING ERRCODE='42501';END IF;
 IF NOT kx_club_fighter_private.enrollment_age_publication_enabled_20253() THEN RETURN jsonb_build_object('enabled',false);END IF;
 SELECT perfil_id INTO a FROM public.socios WHERE id=p_socio AND club_id=p_club AND estado='activo';
 SELECT x.id INTO g FROM kx_club_fighter_private.publication_grants x WHERE x.club_id=p_club AND x.socio_id=p_socio AND x.account_id=a AND kx_club_fighter_private.grant_current(x.id) ORDER BY x.id LIMIT 1;
 SELECT * INTO c FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.club_id=p_club AND x.socio_id=p_socio AND x.account_id=a AND x.grant_id=g AND kx_club_fighter_private.enrollment_age_case_current_20253(x);
 SELECT * INTO t FROM kx_club_fighter_private.member_sport_transition_candidates x WHERE x.club_id=p_club AND x.socio_id=p_socio AND x.account_id=a;
 RETURN jsonb_build_object('enabled',true,'member',p_socio,'grant',g,'case',c.id,'case_revision',c.revision,'age_ready',c.id IS NOT NULL,
 'bound',coalesce(t.evidence_kind='enrollment_reference_verified' AND t.revoked_at IS NULL AND kx_club_fighter_private.enrollment_age_candidate_current_20253(t),false));
END$$;
CREATE FUNCTION public.kx_member_sport_transition_prepare_enrollment_20253(p_club uuid,p_socio uuid,p_grant uuid,p_case uuid,p_case_revision bigint,p_source_revision bigint,p_revision bigint,p_confirm boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.socios;r kx_club_fighter_private.member_sport_records;c kx_club_fighter_private.member_sport_transition_candidates;a kx_club_fighter_private.enrollment_age_cases_20253;cid uuid;
BEGIN
 IF kx_club_fighter_private.member_record_actor(p_club) IS NOT TRUE OR p_confirm IS DISTINCT FROM true THEN RAISE EXCEPTION 'MEMBER_TRANSITION_FORBIDDEN';END IF;
 PERFORM 1 FROM kx_club_fighter_private.member_sport_transition_config WHERE singleton AND enabled FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'MEMBER_TRANSITION_DISABLED';END IF;
 PERFORM 1 FROM kx_club_fighter_private.enrollment_age_reference_gate_20253 WHERE singleton AND enabled FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'AGE_PUBLICATION_DISABLED';END IF;
 PERFORM 1 FROM kx_club_fighter_private.enrollment_age_publication_gate_20253 WHERE singleton AND enabled FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'AGE_PUBLICATION_DISABLED';END IF;
 SELECT * INTO s FROM public.socios WHERE club_id=p_club AND id=p_socio AND estado='activo' FOR UPDATE;IF NOT FOUND OR s.perfil_id IS NULL THEN RAISE EXCEPTION 'MEMBER_TRANSITION_LINK_REQUIRED';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(s.perfil_id::text,702));
 PERFORM 1 FROM kx_club_fighter_private.publication_grants g WHERE g.id=p_grant AND g.club_id=p_club AND g.socio_id=p_socio AND g.account_id=s.perfil_id FOR SHARE;
 IF NOT FOUND OR NOT kx_club_fighter_private.grant_current(p_grant) THEN RAISE EXCEPTION 'MEMBER_TRANSITION_EVIDENCE_REQUIRED';END IF;
 SELECT * INTO a FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.id=p_case AND x.account_id=s.perfil_id AND x.club_id=p_club AND x.socio_id=p_socio AND x.grant_id=p_grant FOR SHARE;
 IF NOT FOUND OR a.revision IS DISTINCT FROM p_case_revision OR NOT kx_club_fighter_private.enrollment_age_case_current_20253(a) THEN RAISE EXCEPTION 'MEMBER_TRANSITION_EVIDENCE_REQUIRED';END IF;
 SELECT * INTO r FROM kx_club_fighter_private.member_sport_records WHERE club_id=p_club AND socio_id=p_socio FOR SHARE;
 IF NOT FOUND OR r.linked_account IS DISTINCT FROM s.perfil_id OR r.revision IS DISTINCT FROM p_source_revision THEN RAISE EXCEPTION 'MEMBER_TRANSITION_STALE';END IF;
 IF EXISTS(SELECT 1 FROM public.kx_sport_athletes_r280 k WHERE k.account_id=s.perfil_id) THEN RAISE EXCEPTION 'MEMBER_TRANSITION_RECONCILE';END IF;
 SELECT * INTO c FROM kx_club_fighter_private.member_sport_transition_candidates WHERE account_id=s.perfil_id FOR UPDATE;
 IF FOUND AND (c.club_id<>p_club OR c.socio_id<>p_socio) THEN RAISE EXCEPTION 'MEMBER_TRANSITION_RECONCILE';END IF;
 IF EXISTS(SELECT 1 FROM kx_club_fighter_private.member_sport_transition_candidates old WHERE old.club_id=p_club AND old.socio_id=p_socio AND old.account_id<>s.perfil_id) THEN RAISE EXCEPTION 'MEMBER_TRANSITION_RECONCILE';END IF;
 IF p_revision IS DISTINCT FROM coalesce(c.revision,0) THEN RAISE EXCEPTION 'MEMBER_TRANSITION_STALE';END IF;
 IF c.id IS NOT NULL AND c.revoked_at IS NULL AND c.grant_id=p_grant AND c.evidence_kind='enrollment_reference_verified' AND c.source_revision=p_source_revision
 AND EXISTS(SELECT 1 FROM kx_club_fighter_private.enrollment_age_candidate_bindings_20253 b WHERE b.candidate_id=c.id AND b.candidate_revision=c.revision AND b.activation_epoch=(SELECT activation_epoch FROM kx_club_fighter_private.enrollment_age_publication_gate_20253 WHERE singleton) AND b.case_id=a.id AND b.case_revision=a.revision AND b.source_fingerprint=a.source_fingerprint)
 THEN RETURN public.kx_member_sport_transition_read_20237(p_club,p_socio);END IF;
 INSERT INTO kx_club_fighter_private.member_sport_transition_candidates(account_id,club_id,socio_id,grant_id,evidence_kind,source_revision,revision,prepared_by) VALUES(s.perfil_id,p_club,p_socio,p_grant,'enrollment_reference_verified',p_source_revision,p_revision+1,auth.uid())
 ON CONFLICT(account_id) DO UPDATE SET grant_id=excluded.grant_id,evidence_kind=excluded.evidence_kind,source_revision=excluded.source_revision,revision=excluded.revision,prepared_by=excluded.prepared_by,prepared_at=now(),revoked_at=null RETURNING id INTO cid;
 INSERT INTO kx_club_fighter_private.enrollment_age_candidate_bindings_20253(candidate_id,candidate_revision,case_id,case_revision,activation_epoch,source_fingerprint) VALUES(cid,p_revision+1,a.id,a.revision,(SELECT activation_epoch FROM kx_club_fighter_private.enrollment_age_publication_gate_20253 WHERE singleton),a.source_fingerprint);
 INSERT INTO kx_club_fighter_private.member_sport_transition_audit(candidate_id,revision,actor,action) VALUES(cid,p_revision+1,auth.uid(),'prepare');
 RETURN public.kx_member_sport_transition_read_20237(p_club,p_socio);
END$$;
REVOKE ALL ON FUNCTION kx_club_fighter_private.enrollment_age_publication_enabled_20253(),kx_club_fighter_private.enrollment_age_candidate_current_20253(kx_club_fighter_private.member_sport_transition_candidates) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.kx_enrollment_age_publication_status_20253(uuid,uuid),public.kx_member_sport_transition_prepare_enrollment_20253(uuid,uuid,uuid,uuid,bigint,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_enrollment_age_publication_status_20253(uuid,uuid),public.kx_member_sport_transition_prepare_enrollment_20253(uuid,uuid,uuid,uuid,bigint,bigint,bigint,boolean) TO authenticated;
COMMIT;
