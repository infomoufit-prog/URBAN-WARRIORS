-- REVIEW only; apply after enrollment-age-reference-20253_REVIEW.sql in isolated review.
-- This is a private review workflow, NOT a new publication evidence source.
BEGIN;
CREATE TABLE kx_club_fighter_private.enrollment_age_cases_20253(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 club_id uuid NOT NULL,socio_id uuid NOT NULL,account_id uuid NOT NULL,
 grant_id uuid NOT NULL REFERENCES kx_club_fighter_private.publication_grants(id),
 record_id uuid NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 submitted_by uuid NOT NULL,submitted_at timestamptz NOT NULL DEFAULT now(),
 original_check_on date NOT NULL, original_check_kind text NOT NULL CHECK(original_check_kind IN ('identity_original','independent_prior_verification')),
 purpose_kind text NOT NULL CHECK(purpose_kind IN ('existing_written','holder_choice')),
 holder_authorized_at timestamptz,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','revoked','rejected')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),reviewed_by uuid,reviewed_at timestamptz,review_method text CHECK(review_method IN ('identity_original','independent_prior_verification')),expires_at timestamptz,
 revoked_by uuid,revoked_at timestamptz,revoked_by_holder boolean NOT NULL DEFAULT false,
 CHECK(state<>'approved' OR (reviewed_by IS NOT NULL AND reviewed_by<>submitted_by AND reviewed_by<>account_id AND reviewed_at IS NOT NULL AND review_method IS NOT NULL AND expires_at>reviewed_at AND expires_at<=reviewed_at+interval '30 days')),
 CHECK(state<>'revoked' OR (revoked_by IS NOT NULL AND revoked_at IS NOT NULL)),
 CHECK(purpose_kind<>'existing_written' OR holder_authorized_at IS NULL)
);
CREATE UNIQUE INDEX enrollment_age_open_case_20253 ON kx_club_fighter_private.enrollment_age_cases_20253(account_id,club_id,socio_id) WHERE state IN ('pending','approved');
CREATE INDEX enrollment_age_scope_history_20253 ON kx_club_fighter_private.enrollment_age_cases_20253(club_id,socio_id,account_id,submitted_at DESC,id DESC);
CREATE INDEX enrollment_age_holder_history_20253 ON kx_club_fighter_private.enrollment_age_cases_20253(grant_id,account_id,submitted_at DESC,id DESC);
CREATE INDEX enrollment_age_holder_negative_20253 ON kx_club_fighter_private.enrollment_age_cases_20253(club_id,socio_id,account_id,revoked_at) WHERE revoked_by_holder;
CREATE INDEX enrollment_age_review_queue_20253 ON kx_club_fighter_private.enrollment_age_cases_20253(submitted_at,id) WHERE state IN ('pending','approved');

ALTER TABLE kx_club_fighter_private.enrollment_age_cases_20253 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_fighter_private.enrollment_age_cases_20253 FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_club_fighter_private.enrollment_age_case_audit_20253(
 case_id uuid NOT NULL REFERENCES kx_club_fighter_private.enrollment_age_cases_20253(id),revision bigint NOT NULL,
 actor uuid NOT NULL,action text NOT NULL CHECK(action IN ('request','holder_authorize','approve','reject','revoke')),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(case_id,revision)
);
ALTER TABLE kx_club_fighter_private.enrollment_age_case_audit_20253 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_fighter_private.enrollment_age_case_audit_20253 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_club_fighter_private.enrollment_age_gate_20253() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$SELECT coalesce((SELECT enabled FROM kx_club_fighter_private.enrollment_age_reference_gate_20253 WHERE singleton),false)$$;
CREATE FUNCTION kx_club_fighter_private.enrollment_age_actor_20253(p_account uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$SELECT coalesce(p_account IS NOT NULL AND auth.uid()=p_account AND kx_event_publication_private.session_live() AND kx_sport_record_private.account_live(p_account),false)$$;
CREATE FUNCTION kx_club_fighter_private.enrollment_age_case_source_20253(c kx_club_fighter_private.enrollment_age_cases_20253) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$SELECT coalesce(kx_club_fighter_private.enrollment_age_gate_20253() AND c.source_fingerprint=kx_club_fighter_private.enrollment_age_reference_current_fingerprint_20253(c.club_id,c.socio_id,c.account_id,c.record_id,c.grant_id) AND NOT EXISTS(SELECT 1 FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.club_id=c.club_id AND x.socio_id=c.socio_id AND x.account_id=c.account_id AND x.id<>c.id AND x.revoked_by_holder AND x.revoked_at>=coalesce(c.holder_authorized_at,c.submitted_at)),false)$$;
CREATE FUNCTION kx_club_fighter_private.enrollment_age_case_current_20253(c kx_club_fighter_private.enrollment_age_cases_20253) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$SELECT coalesce(c.state='approved' AND c.revoked_at IS NULL AND c.expires_at>now() AND c.reviewed_by<>c.submitted_by AND c.reviewed_by<>c.account_id
 AND (c.purpose_kind='existing_written' OR c.holder_authorized_at IS NOT NULL) AND kx_club_fighter_private.enrollment_age_case_source_20253(c),false)$$;
CREATE FUNCTION kx_club_fighter_private.enrollment_age_case_projection_20253(c kx_club_fighter_private.enrollment_age_cases_20253) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$SELECT jsonb_build_object('case',c.id,'revision',c.revision,'state',coalesce(c.state,'none'),'purpose',c.purpose_kind,
 'holder_authorized',c.holder_authorized_at IS NOT NULL,'source_current',kx_club_fighter_private.enrollment_age_case_source_20253(c),
 'current',kx_club_fighter_private.enrollment_age_case_current_20253(c),'expires',c.expires_at,
 'review_ready',coalesce(c.state='pending' AND (c.purpose_kind='existing_written' OR c.holder_authorized_at IS NOT NULL) AND kx_club_fighter_private.enrollment_age_case_source_20253(c),false))$$;
-- Manager preview may offer the latest exact signed source, but never exposes signature, DOB, PDF or hash.
CREATE FUNCTION public.kx_enrollment_age_manager_read_20253(p_club uuid,p_socio uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; g uuid; r uuid; signed_at timestamptz; c kx_club_fighter_private.enrollment_age_cases_20253; negative boolean;
BEGIN
 IF kx_club_fighter_private.member_record_actor(p_club) IS NOT TRUE THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 IF NOT kx_club_fighter_private.enrollment_age_gate_20253() THEN RETURN jsonb_build_object('enabled',false);END IF;
 SELECT s.perfil_id INTO a FROM public.socios s WHERE s.club_id=p_club AND s.id=p_socio AND s.estado='activo';
 IF a IS NULL OR NOT kx_club_fighter_private.active_holder(p_club,p_socio,a) THEN RETURN jsonb_build_object('enabled',true,'available',false);END IF;
 SELECT x.id INTO g FROM kx_club_fighter_private.publication_grants x WHERE x.club_id=p_club AND x.socio_id=p_socio AND x.account_id=a AND kx_club_fighter_private.grant_current(x.id) ORDER BY x.id LIMIT 1;
 SELECT d.id,d.signed_at INTO r,signed_at FROM kx_enrollment_sheet_private.records d WHERE d.club_id=p_club AND d.socio_id=p_socio AND d.state='signed' ORDER BY d.signed_at DESC,d.id DESC LIMIT 1;
 SELECT * INTO c FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.club_id=p_club AND x.socio_id=p_socio AND x.account_id=a ORDER BY x.submitted_at DESC,x.id DESC LIMIT 1;
 SELECT EXISTS(SELECT 1 FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.club_id=p_club AND x.socio_id=p_socio AND x.account_id=a AND x.revoked_by_holder) INTO negative;
 RETURN jsonb_build_object('enabled',true,'member',p_socio,'available',kx_club_fighter_private.enrollment_age_reference_fingerprint_20253(p_club,p_socio,a,r,g) IS NOT NULL,'record',r,'signed_at',signed_at,'grant',g,'existing_written_available',NOT negative)||kx_club_fighter_private.enrollment_age_case_projection_20253(c);
END$$;
CREATE FUNCTION public.kx_enrollment_age_manager_request_20253(p_club uuid,p_socio uuid,p_record uuid,p_grant uuid,p_checked_on date,p_checked_kind text,p_purpose text,p_prior_purpose_confirm boolean,p_confirm boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; fingerprint text; c uuid; prior kx_club_fighter_private.enrollment_age_cases_20253; u uuid:=auth.uid();
BEGIN
 IF kx_club_fighter_private.member_record_actor(p_club) IS NOT TRUE OR p_confirm IS DISTINCT FROM true OR p_checked_on IS NULL OR p_checked_on>current_date OR p_checked_on<current_date-interval '1 year'
 OR p_checked_kind IS NULL OR p_checked_kind NOT IN ('identity_original','independent_prior_verification') OR p_purpose IS NULL OR p_purpose NOT IN ('existing_written','holder_choice')
 OR p_prior_purpose_confirm IS DISTINCT FROM (p_purpose='existing_written') THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM kx_club_fighter_private.enrollment_age_reference_gate_20253 WHERE singleton AND enabled FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'AGE_REVIEW_DISABLED';END IF;
 SELECT s.perfil_id INTO a FROM public.socios s WHERE s.id=p_socio AND s.club_id=p_club AND s.estado='activo' FOR SHARE;
 IF a IS NULL OR a=u THEN RAISE EXCEPTION 'AGE_REVIEW_SUBJECT';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(a::text,702));
 PERFORM 1 FROM kx_enrollment_sheet_private.records d WHERE d.id=p_record AND d.club_id=p_club AND d.socio_id=p_socio AND d.state='signed' FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'AGE_REVIEW_SOURCE';END IF;
 INSERT INTO kx_club_fighter_private.enrollment_age_source_epochs_20253(record_id) VALUES(p_record) ON CONFLICT(record_id) DO NOTHING;
 fingerprint:=kx_club_fighter_private.enrollment_age_reference_fingerprint_20253(p_club,p_socio,a,p_record,p_grant);
 IF fingerprint IS NULL THEN RAISE EXCEPTION 'AGE_REVIEW_SOURCE';END IF;
 IF p_purpose='existing_written' AND EXISTS(SELECT 1 FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.club_id=p_club AND x.socio_id=p_socio AND x.account_id=a AND x.revoked_by_holder) THEN RAISE EXCEPTION 'AGE_REVIEW_HOLDER_CHOICE_REQUIRED';END IF;
 SELECT * INTO prior FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.club_id=p_club AND x.socio_id=p_socio AND x.account_id=a AND x.state IN ('pending','approved') FOR UPDATE;
 IF FOUND THEN
  IF prior.state='pending' AND prior.submitted_by=u AND prior.record_id=p_record AND prior.grant_id=p_grant AND prior.source_fingerprint=fingerprint AND prior.original_check_on=p_checked_on AND prior.original_check_kind=p_checked_kind AND prior.purpose_kind=p_purpose THEN RETURN public.kx_enrollment_age_manager_read_20253(p_club,p_socio);END IF;
  RAISE EXCEPTION 'AGE_REVIEW_EXISTING';
 END IF;
 INSERT INTO kx_club_fighter_private.enrollment_age_cases_20253(club_id,socio_id,account_id,grant_id,record_id,source_fingerprint,submitted_by,original_check_on,original_check_kind,purpose_kind) VALUES(p_club,p_socio,a,p_grant,p_record,fingerprint,u,p_checked_on,p_checked_kind,p_purpose) RETURNING id INTO c;
 INSERT INTO kx_club_fighter_private.enrollment_age_case_audit_20253 VALUES(c,1,u,'request',now());
 RETURN public.kx_enrollment_age_manager_read_20253(p_club,p_socio);
END$$;
CREATE FUNCTION public.kx_enrollment_age_holder_read_20253(p_grant uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_fighter_private.enrollment_age_cases_20253;
BEGIN
 IF NOT kx_club_fighter_private.enrollment_age_actor_20253(auth.uid()) OR NOT EXISTS(SELECT 1 FROM kx_club_fighter_private.publication_grants g WHERE g.id=p_grant AND g.account_id=auth.uid()) THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT * INTO c FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.grant_id=p_grant AND x.account_id=auth.uid() ORDER BY submitted_at DESC,id DESC LIMIT 1;
 RETURN jsonb_build_object('enabled',kx_club_fighter_private.enrollment_age_gate_20253(),'grant',p_grant)||kx_club_fighter_private.enrollment_age_case_projection_20253(c);
END$$;
CREATE FUNCTION public.kx_enrollment_age_holder_authorize_20253(p_case uuid,p_revision bigint,p_confirm boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_fighter_private.enrollment_age_cases_20253; u uuid:=auth.uid();
BEGIN
 IF NOT kx_club_fighter_private.enrollment_age_actor_20253(u) OR p_confirm IS DISTINCT FROM true THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM kx_club_fighter_private.enrollment_age_reference_gate_20253 WHERE singleton AND enabled FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'AGE_REVIEW_DISABLED';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(u::text,702));
 SELECT * INTO c FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.id=p_case AND x.account_id=u FOR UPDATE;
 IF NOT FOUND OR c.revision IS DISTINCT FROM p_revision OR c.state<>'pending' OR c.purpose_kind<>'holder_choice' OR NOT kx_club_fighter_private.enrollment_age_case_source_20253(c) THEN RAISE EXCEPTION 'AGE_REVIEW_STALE';END IF;
 IF c.holder_authorized_at IS NULL THEN
 UPDATE kx_club_fighter_private.enrollment_age_cases_20253 SET holder_authorized_at=now(),revision=revision+1 WHERE id=c.id;
 INSERT INTO kx_club_fighter_private.enrollment_age_case_audit_20253 VALUES(c.id,c.revision+1,u,'holder_authorize',now());
 END IF;
 RETURN public.kx_enrollment_age_holder_read_20253(c.grant_id);
END$$;
CREATE FUNCTION public.kx_enrollment_age_owner_queue_20253(p_offset integer DEFAULT 0,p_limit integer DEFAULT 30) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF kx_club_fighter_private.member_age_owner() IS NOT TRUE THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 RETURN coalesce((SELECT jsonb_agg(kx_club_fighter_private.enrollment_age_case_projection_20253(x)) FROM (SELECT * FROM kx_club_fighter_private.enrollment_age_cases_20253 c WHERE c.account_id<>auth.uid() AND c.submitted_by<>auth.uid() AND c.state IN ('pending','approved') ORDER BY c.submitted_at,c.id LIMIT greatest(1,least(coalesce(p_limit,30),30)) OFFSET greatest(0,coalesce(p_offset,0))) x),'[]'::jsonb);
END$$;
CREATE FUNCTION public.kx_enrollment_age_owner_read_20253(p_case uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_fighter_private.enrollment_age_cases_20253;
BEGIN
 IF kx_club_fighter_private.member_age_owner() IS NOT TRUE THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT * INTO c FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.id=p_case AND x.account_id<>auth.uid() AND x.submitted_by<>auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 RETURN kx_club_fighter_private.enrollment_age_case_projection_20253(c)||jsonb_build_object('checked_on',c.original_check_on,'checked_kind',c.original_check_kind,'review_method',c.review_method);
END$$;
CREATE FUNCTION public.kx_enrollment_age_owner_decide_20253(p_case uuid,p_revision bigint,p_decision text,p_verified_dob date,p_verified_name text,p_review_method text,p_original_checked boolean,p_purpose_checked boolean,p_expires_at timestamptz,p_confirm boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_fighter_private.enrollment_age_cases_20253; dob date; subject_name text; u uuid:=auth.uid();
BEGIN
 IF kx_club_fighter_private.member_age_owner() IS NOT TRUE OR p_confirm IS DISTINCT FROM true OR p_decision IS NULL OR p_decision NOT IN ('approve','reject') THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM kx_club_fighter_private.enrollment_age_reference_gate_20253 WHERE singleton AND enabled FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'AGE_REVIEW_DISABLED';END IF;
 SELECT * INTO c FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.id=p_case AND x.account_id<>u AND x.submitted_by<>u;
 IF NOT FOUND THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(c.account_id::text,702));
 SELECT * INTO c FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.id=p_case FOR UPDATE;
 IF c.revision IS DISTINCT FROM p_revision OR c.state<>'pending' THEN RAISE EXCEPTION 'AGE_REVIEW_STALE';END IF;
 IF p_decision='approve' THEN
  PERFORM 1 FROM kx_enrollment_sheet_private.records d WHERE d.id=c.record_id AND d.club_id=c.club_id AND d.socio_id=c.socio_id AND d.state='signed' FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'AGE_REVIEW_SOURCE';END IF;
  IF c.source_fingerprint IS DISTINCT FROM kx_club_fighter_private.enrollment_age_reference_fingerprint_20253(c.club_id,c.socio_id,c.account_id,c.record_id,c.grant_id) THEN RAISE EXCEPTION 'AGE_REVIEW_SOURCE';END IF;
  SELECT a.fecha_nacimiento INTO dob FROM public.kombax_account_private_r117 a WHERE a.perfil_id=c.account_id FOR SHARE;
  SELECT concat_ws(' ',s.nombre,s.apellidos) INTO subject_name FROM public.socios s WHERE s.id=c.socio_id AND s.club_id=c.club_id AND s.perfil_id=c.account_id;
  IF p_original_checked IS DISTINCT FROM true OR p_purpose_checked IS DISTINCT FROM true OR p_review_method IS NULL OR p_review_method NOT IN ('identity_original','independent_prior_verification') OR dob IS NULL OR p_verified_dob IS DISTINCT FROM dob OR p_verified_name IS NULL OR length(btrim(p_verified_name)) NOT BETWEEN 2 AND 160 OR p_verified_name~'[[:cntrl:]<>]' OR subject_name IS NULL OR lower(regexp_replace(btrim(p_verified_name),'[[:space:]]+',' ','g')) IS DISTINCT FROM lower(regexp_replace(btrim(subject_name),'[[:space:]]+',' ','g')) OR p_expires_at IS NULL OR p_expires_at<=now() OR p_expires_at>now()+interval '30 days'
  OR (c.purpose_kind='holder_choice' AND c.holder_authorized_at IS NULL) OR NOT kx_club_fighter_private.enrollment_age_case_source_20253(c) THEN RAISE EXCEPTION 'AGE_REVIEW_PROOF_REQUIRED';END IF;
 ELSE
  IF p_verified_dob IS NOT NULL OR p_verified_name IS NOT NULL OR p_review_method IS NOT NULL OR p_expires_at IS NOT NULL OR p_original_checked IS DISTINCT FROM false OR p_purpose_checked IS DISTINCT FROM false THEN RAISE EXCEPTION 'AGE_REVIEW_REJECT_PAYLOAD';END IF;
 END IF;
 UPDATE kx_club_fighter_private.enrollment_age_cases_20253 SET state=CASE WHEN p_decision='approve' THEN 'approved' ELSE 'rejected' END,revision=revision+1,reviewed_by=u,reviewed_at=now(),review_method=p_review_method,expires_at=p_expires_at WHERE id=c.id;
 INSERT INTO kx_club_fighter_private.enrollment_age_case_audit_20253 VALUES(c.id,c.revision+1,u,p_decision,now());
 RETURN public.kx_enrollment_age_owner_read_20253(c.id);
END$$;
-- Withdrawal remains possible when the gate is disabled or source grant has ended.
CREATE FUNCTION public.kx_enrollment_age_revoke_20253(p_case uuid,p_revision bigint,p_confirm boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_fighter_private.enrollment_age_cases_20253; u uuid:=auth.uid(); holder boolean;
BEGIN
 SELECT * INTO c FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.id=p_case;
 IF NOT FOUND THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 holder:=kx_club_fighter_private.enrollment_age_actor_20253(c.account_id);
 IF p_confirm IS DISTINCT FROM true OR (holder OR kx_club_fighter_private.member_record_actor(c.club_id) OR kx_club_fighter_private.member_age_owner()) IS NOT TRUE THEN RAISE EXCEPTION 'AGE_REVIEW_FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(c.account_id::text,702));
 SELECT * INTO c FROM kx_club_fighter_private.enrollment_age_cases_20253 x WHERE x.id=p_case FOR UPDATE;
 IF c.revision IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'AGE_REVIEW_STALE';END IF;
 IF c.state='revoked' AND (NOT holder OR c.revoked_by_holder) THEN RETURN true;END IF;
 UPDATE kx_club_fighter_private.enrollment_age_cases_20253 SET state='revoked',revision=revision+1,revoked_at=now(),revoked_by=u,revoked_by_holder=revoked_by_holder OR holder WHERE id=c.id;
 INSERT INTO kx_club_fighter_private.enrollment_age_case_audit_20253 VALUES(c.id,c.revision+1,u,'revoke',now());
 RETURN true;
END$$;
REVOKE ALL ON FUNCTION kx_club_fighter_private.enrollment_age_gate_20253(),kx_club_fighter_private.enrollment_age_actor_20253(uuid),kx_club_fighter_private.enrollment_age_case_source_20253(kx_club_fighter_private.enrollment_age_cases_20253),kx_club_fighter_private.enrollment_age_case_current_20253(kx_club_fighter_private.enrollment_age_cases_20253),kx_club_fighter_private.enrollment_age_case_projection_20253(kx_club_fighter_private.enrollment_age_cases_20253) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.kx_enrollment_age_manager_read_20253(uuid,uuid),public.kx_enrollment_age_manager_request_20253(uuid,uuid,uuid,uuid,date,text,text,boolean,boolean),public.kx_enrollment_age_holder_read_20253(uuid),public.kx_enrollment_age_holder_authorize_20253(uuid,bigint,boolean),public.kx_enrollment_age_owner_queue_20253(integer,integer),public.kx_enrollment_age_owner_read_20253(uuid),public.kx_enrollment_age_owner_decide_20253(uuid,bigint,text,date,text,text,boolean,boolean,timestamptz,boolean),public.kx_enrollment_age_revoke_20253(uuid,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_enrollment_age_manager_read_20253(uuid,uuid),public.kx_enrollment_age_manager_request_20253(uuid,uuid,uuid,uuid,date,text,text,boolean,boolean),public.kx_enrollment_age_holder_read_20253(uuid),public.kx_enrollment_age_holder_authorize_20253(uuid,bigint,boolean),public.kx_enrollment_age_owner_queue_20253(integer,integer),public.kx_enrollment_age_owner_read_20253(uuid),public.kx_enrollment_age_owner_decide_20253(uuid,bigint,text,date,text,text,boolean,boolean,timestamptz,boolean),public.kx_enrollment_age_revoke_20253(uuid,bigint,boolean) TO authenticated;
COMMIT;
