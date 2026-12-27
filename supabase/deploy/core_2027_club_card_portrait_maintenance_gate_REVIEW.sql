-- REVIEW only, apply after portrait_manager_REVIEW and before activating storage.
-- Install a private replay ledger and fail-closed maintenance gate; no HTTP, scheduling,
-- deletion, enabling, or configuration flags change on this migration.
BEGIN;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE enabled) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_DISABLE_BEFORE_MIGRATION'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.portrait_guard_v1(uuid,uuid,uuid,uuid,uuid,integer,boolean)')) IS DISTINCT FROM 'c94154242b4045b2243fbe8de53fca76'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_cc_portrait_read_v1(uuid,uuid,uuid,uuid,uuid,integer)')) IS DISTINCT FROM '6fe67d237519ec2bad403a50168ab590'
 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_SOURCE_CHANGED'; END IF;
END $$;
CREATE TABLE kx_club_card_private.portrait_maintenance_config_v2(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false
);
INSERT INTO kx_club_card_private.portrait_maintenance_config_v2(singleton) VALUES(true);
CREATE TABLE kx_club_card_private.portrait_maintenance_runs_v2(
 jti_hash text PRIMARY KEY CHECK(jti_hash~'^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL, started_at timestamptz NOT NULL DEFAULT clock_timestamp(), finished_at timestamptz,
 purged integer CHECK(purged BETWEEN 0 AND 25), failed integer CHECK(failed BETWEEN 0 AND 25),
 probe_required boolean NOT NULL,probe_ok boolean,
 CHECK((finished_at IS NULL AND purged IS NULL AND failed IS NULL AND probe_ok IS NULL) OR
       (finished_at IS NOT NULL AND purged IS NOT NULL AND failed IS NOT NULL AND purged+failed<=25
        AND (probe_required AND probe_ok IS NOT NULL OR NOT probe_required AND probe_ok IS NULL)))
);
ALTER TABLE kx_club_card_private.portrait_maintenance_config_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_club_card_private.portrait_maintenance_runs_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_card_private.portrait_maintenance_config_v2,kx_club_card_private.portrait_maintenance_runs_v2 FROM PUBLIC,anon,authenticated,service_role;

-- Called exclusively by the verified OIDC Edge worker. Unique replay hash, bounded lease,
-- at most one batch per five minutes across every token. Retain hashes past maximum JWT lifetime.
CREATE FUNCTION public.kx_cc_portrait_maintenance_begin_v2(p_jti_hash text,p_expires_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE needs_probe boolean;
BEGIN
 IF p_jti_hash IS NULL OR p_jti_hash!~'^[0-9a-f]{64}$' OR p_expires_at IS NULL OR NOT isfinite(p_expires_at) OR p_expires_at<=clock_timestamp()
 OR p_expires_at>clock_timestamp()+interval '10 minutes' THEN RETURN jsonb_build_object('accepted',false); END IF;
 PERFORM 1 FROM kx_club_card_private.portrait_maintenance_config_v2 WHERE singleton AND enabled FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='kx-club-card-portrait-v1' AND versioning_status='DISABLED') THEN RETURN jsonb_build_object('accepted',false); END IF;
 DELETE FROM kx_club_card_private.portrait_maintenance_runs_v2 WHERE expires_at<clock_timestamp()-interval '8 days';
 IF EXISTS(SELECT 1 FROM kx_club_card_private.portrait_maintenance_runs_v2 WHERE jti_hash=p_jti_hash OR started_at>clock_timestamp()-interval '5 minutes') THEN RETURN jsonb_build_object('accepted',false); END IF;
 SELECT NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_maintenance_runs_v2 WHERE probe_ok=true AND failed=0 AND finished_at>clock_timestamp()-interval '7 days')
 OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kx-club-card-portrait-v1' AND name='__maintenance__/kx-portrait-probe.jpg') INTO needs_probe;
 INSERT INTO kx_club_card_private.portrait_maintenance_runs_v2(jti_hash,expires_at,probe_required) VALUES(p_jti_hash,p_expires_at,needs_probe);
 RETURN jsonb_build_object('accepted',true,'probe_required',needs_probe);
END$$;
CREATE FUNCTION public.kx_cc_portrait_maintenance_finish_v2(p_jti_hash text,p_purged integer,p_failed integer,p_probe_ok boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_purged IS NULL OR p_failed IS NULL OR p_purged<0 OR p_failed<0 OR p_purged>25 OR p_failed>25 OR p_purged+p_failed>25 THEN RETURN false; END IF;
 PERFORM 1 FROM kx_club_card_private.portrait_maintenance_config_v2 WHERE singleton FOR UPDATE;
 -- A successful probe receipt requires that the exact non-user test key is gone from metadata.
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='kx-club-card-portrait-v1' AND versioning_status='DISABLED') THEN RETURN false; END IF;
 IF p_probe_ok IS true AND EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kx-club-card-portrait-v1' AND name='__maintenance__/kx-portrait-probe.jpg') THEN RETURN false; END IF;
 UPDATE kx_club_card_private.portrait_maintenance_runs_v2 SET finished_at=clock_timestamp(),purged=p_purged,failed=p_failed,probe_ok=p_probe_ok
 WHERE jti_hash=p_jti_hash AND finished_at IS NULL AND started_at>clock_timestamp()-interval '10 minutes'
 AND (probe_required AND p_probe_ok IS NOT NULL AND (p_probe_ok OR p_failed>0) OR NOT probe_required AND p_probe_ok IS NULL);
 RETURN FOUND;
END$$;

-- Production bucket is verified unversioned. A delete marker must never be treated as physical purge.
CREATE FUNCTION kx_club_card_private.portrait_bucket_safe_v2() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM storage.buckets WHERE id='kx-club-card-portrait-v1' AND public IS false AND file_size_limit=524288
          AND allowed_mime_types=ARRAY['image/jpeg'] AND versioning_status='DISABLED')
 AND EXISTS(SELECT 1 FROM pg_class WHERE oid='storage.objects'::regclass AND relrowsecurity)
 AND EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid='storage.objects'::regclass AND p.polname='kx_cc_portrait_no_client_v1'
  AND NOT p.polpermissive AND p.polcmd='*'
  AND (SELECT array_agg(r.rolname::text ORDER BY r.rolname) FROM pg_roles r WHERE r.oid=ANY(p.polroles))=ARRAY['anon','authenticated']
  AND pg_get_expr(p.polqual,p.polrelid)='(bucket_id <> ''kx-club-card-portrait-v1''::text)'
  AND pg_get_expr(p.polwithcheck,p.polrelid)='(bucket_id <> ''kx-club-card-portrait-v1''::text)')
$$;

-- A successful receipt, recent (three scheduled opportunities), is necessary both
-- for initial activation and every later write; old cleanup backlog, failures and
-- missed runs fail closed. Reads/withdrawal are not gated by maintenance health.
CREATE FUNCTION kx_club_card_private.portrait_maintenance_ready_v2() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.portrait_bucket_safe_v2() AND EXISTS(SELECT 1 FROM kx_club_card_private.portrait_maintenance_config_v2 WHERE singleton AND enabled)
 AND EXISTS(SELECT 1 FROM kx_club_card_private.portrait_maintenance_runs_v2 WHERE probe_ok=true AND failed=0 AND finished_at>statement_timestamp()-interval '7 days')
 AND EXISTS(SELECT 1 FROM kx_club_card_private.portrait_maintenance_runs_v2 r WHERE r.finished_at IS NOT NULL AND r.failed=0
 AND r.finished_at>statement_timestamp()-interval '90 minutes'
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_maintenance_runs_v2 n WHERE n.started_at>r.started_at AND
  (coalesce(n.failed,0)>0 OR n.finished_at IS NULL AND n.started_at<statement_timestamp()-interval '5 minutes')))
 AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kx-club-card-portrait-v1' AND name='__maintenance__/kx-portrait-probe.jpg')
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.portraits_v1 p WHERE
 (p.state='purge' AND p.changed_at<statement_timestamp()-interval '2 hours')
 OR (p.state='reserved' AND p.granted_at<statement_timestamp()-interval '2 hours'))
$$;
CREATE FUNCTION kx_club_card_private.portrait_maintenance_health_v2() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('maintenance_enabled',coalesce((SELECT enabled FROM kx_club_card_private.portrait_maintenance_config_v2 WHERE singleton),false),
 'ready',kx_club_card_private.portrait_maintenance_ready_v2(),'last_attempt',(SELECT max(started_at) FROM kx_club_card_private.portrait_maintenance_runs_v2),
 'last_success',(SELECT max(finished_at) FROM kx_club_card_private.portrait_maintenance_runs_v2 WHERE failed=0),
 'last_probe_success',(SELECT max(finished_at) FROM kx_club_card_private.portrait_maintenance_runs_v2 WHERE probe_ok=true AND failed=0),
 'last_purged',(SELECT purged FROM kx_club_card_private.portrait_maintenance_runs_v2 ORDER BY started_at DESC LIMIT 1),
 'last_failed',(SELECT failed FROM kx_club_card_private.portrait_maintenance_runs_v2 ORDER BY started_at DESC LIMIT 1),
 'pending_purge',(SELECT count(*) FROM kx_club_card_private.portraits_v1 WHERE state='purge'),
 'expired_reservations',(SELECT count(*) FROM kx_club_card_private.portraits_v1 WHERE state='reserved' AND granted_at<statement_timestamp()-interval '15 minutes'))
$$;

-- Separate operational kill switches, kept private to the DB operator. Disabling maintenance
-- is refused while portraits are enabled or remain in Storage (to avoid indefinite retention).
-- Always disable photo writes first, finish physical purge if appropriate, then stop maintenance.
CREATE FUNCTION kx_club_card_private.portrait_set_maintenance_v2(p_enabled boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_enabled IS NULL THEN RAISE EXCEPTION 'CLUB_PORTRAIT_INPUT'; END IF;
 PERFORM 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton FOR UPDATE;
 PERFORM 1 FROM kx_club_card_private.portrait_maintenance_config_v2 WHERE singleton FOR UPDATE;
 IF NOT p_enabled AND (EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE enabled)
 OR EXISTS(SELECT 1 FROM kx_club_card_private.portraits_v1)
 OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kx-club-card-portrait-v1')) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_PURGE_STILL_REQUIRED'; END IF;
 UPDATE kx_club_card_private.portrait_maintenance_config_v2 SET enabled=p_enabled WHERE singleton;
 RETURN true;
END$$;
CREATE FUNCTION kx_club_card_private.portrait_activate_v2() RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton FOR UPDATE;
 PERFORM 1 FROM kx_club_card_private.portrait_maintenance_config_v2 WHERE singleton FOR UPDATE;
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.portrait_maintenance_ready_v2()
 OR NOT kx_club_card_private.portrait_bucket_safe_v2()
 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_ACTIVATION_NOT_READY'; END IF;
 UPDATE kx_club_card_private.portrait_config_v1 SET enabled=true WHERE singleton;
 RETURN true;
END$$;
CREATE FUNCTION kx_club_card_private.portrait_deactivate_v2() RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 UPDATE kx_club_card_private.portrait_config_v1 SET enabled=false WHERE singleton;
 RETURN true;
END$$;

CREATE OR REPLACE FUNCTION kx_club_card_private.portrait_guard_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_write boolean)
 RETURNS kx_club_card_private.consents LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; c kx_club_card_private.cards;
BEGIN
 PERFORM kx_club_card_private.portrait_actor_v1(p_actor,p_session);
 IF NOT kx_club_card_private.enabled() OR (p_write AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton AND enabled))
 OR NOT kx_club_card_private.viewer(p_club,p_socio,p_actor) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_write THEN
  -- Same ordering as consent decisions; recheck all permissions after subject lock.
  PERFORM 1 FROM auth.users WHERE id=p_actor AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM auth.sessions WHERE id=p_session AND user_id=p_actor AND (not_after IS NULL OR not_after>now()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM kx_club_card_private.config WHERE singleton AND enabled FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE';END IF;
  PERFORM 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton AND enabled FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE';END IF;
  PERFORM 1 FROM kx_club_card_private.portrait_maintenance_config_v2 WHERE singleton AND enabled FOR SHARE;
  IF NOT FOUND OR NOT kx_club_card_private.portrait_maintenance_ready_v2() THEN RAISE EXCEPTION 'CLUB_PORTRAIT_MAINTENANCE_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  PERFORM kx_club_card_private.lock_active_club(p_club);
  con:=kx_club_card_private.current_consent(p_club,p_socio);
  IF NOT kx_club_card_private.portrait_write_allowed_v2(con,p_actor) THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  IF kx_club_card_private.portrait_grantor_v1(con) IS DISTINCT FROM p_actor THEN
   PERFORM kx_club_card_private.lock_manager(p_club,p_actor);
   PERFORM 1 FROM auth.users WHERE id=kx_club_card_private.portrait_grantor_v1(con) AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  END IF;
  PERFORM kx_club_card_private.lock_participant(p_club,p_socio,kx_club_card_private.portrait_grantor_v1(con));
  PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 END IF;
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 c:=kx_club_card_private.latest_card(p_club,p_socio);
 IF c.id IS DISTINCT FROM p_card OR c.revision IS DISTINCT FROM p_revision OR NOT coalesce(kx_club_card_private.card_current(c),false)
 OR NOT kx_club_card_private.consent_current(con) OR NOT kx_club_card_private.viewer(p_club,p_socio,p_actor)
 OR (p_write AND NOT kx_club_card_private.portrait_write_allowed_v2(con,p_actor))
 THEN RAISE EXCEPTION 'CLUB_PORTRAIT_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN con;
END$$;
CREATE OR REPLACE FUNCTION public.kx_cc_portrait_read_v1(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_card uuid,p_revision integer) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; rec kx_club_card_private.portraits_v1;
BEGIN
 con:=kx_club_card_private.portrait_guard_v1(p_actor,p_session,p_club,p_socio,p_card,p_revision,false);
 SELECT * INTO rec FROM kx_club_card_private.portraits_v1 p WHERE p.club_id=p_club AND p.socio_id=p_socio AND p.state='attached' AND p.consent_version=con.version AND p.grantor=kx_club_card_private.portrait_grantor_v1(con);
 RETURN jsonb_build_object('can_write',kx_club_card_private.portrait_write_allowed_v2(con,p_actor) AND EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton AND enabled) AND kx_club_card_private.portrait_maintenance_ready_v2(),'portrait',kx_club_card_private.portrait_model_v1(rec));
END$$;

-- Member-scoped capability only; no admin health metrics or data are exposed to the UI.
CREATE FUNCTION public.kx_club_card_portrait_availability_v2(p_club uuid,p_socio uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid();c kx_club_card_private.consents;active boolean;
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.viewer(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 active:=EXISTS(SELECT 1 FROM kx_club_card_private.portrait_config_v1 WHERE singleton AND enabled);
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'storage_enabled',active,
 'uploads_ready',active AND kx_club_card_private.portrait_maintenance_ready_v2(),
 'can_remove',kx_club_card_private.portrait_write_allowed_v2(c,u));
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_portrait_availability_v2(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_portrait_availability_v2(uuid,uuid) TO authenticated;

-- Existing photo service-only grants are retained. The new lease/final receipt is
-- service-role only, and the health and control functions are operator-private.
REVOKE ALL ON FUNCTION public.kx_cc_portrait_maintenance_begin_v2(text,timestamptz), public.kx_cc_portrait_maintenance_finish_v2(text,integer,integer,boolean),
 kx_club_card_private.portrait_bucket_safe_v2(),kx_club_card_private.portrait_maintenance_ready_v2(),kx_club_card_private.portrait_maintenance_health_v2(),kx_club_card_private.portrait_set_maintenance_v2(boolean),kx_club_card_private.portrait_activate_v2(),kx_club_card_private.portrait_deactivate_v2()
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_cc_portrait_maintenance_begin_v2(text,timestamptz),public.kx_cc_portrait_maintenance_finish_v2(text,integer,integer,boolean) TO service_role;
COMMIT;
