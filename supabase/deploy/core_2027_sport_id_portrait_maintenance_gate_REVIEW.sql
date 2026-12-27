-- REVIEW after private portrait + account withdrawal. All switches initially OFF.
-- No HTTP, schedule, data deletion, or production activation.
BEGIN;
-- Service transport accesses exact SECURITY DEFINER RPCs only.
REVOKE ALL ON kx_sport_id_private.portraits_v1,kx_sport_id_private.portrait_withdrawals_v1 FROM service_role;
CREATE TABLE kx_sport_id_private.portrait_maintenance_config_v2(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false
);
INSERT INTO kx_sport_id_private.portrait_maintenance_config_v2(singleton) VALUES(true);
CREATE TABLE kx_sport_id_private.portrait_maintenance_runs_v2(
 jti_hash text PRIMARY KEY CHECK(jti_hash~'^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL, started_at timestamptz NOT NULL DEFAULT clock_timestamp(), finished_at timestamptz,
 purged integer CHECK(purged BETWEEN 0 AND 25), failed integer CHECK(failed BETWEEN 0 AND 25),
 probe_required boolean NOT NULL,probe_ok boolean,
 CHECK((finished_at IS NULL AND purged IS NULL AND failed IS NULL AND probe_ok IS NULL) OR
       (finished_at IS NOT NULL AND purged IS NOT NULL AND failed IS NOT NULL AND purged+failed<=25
        AND (probe_required AND probe_ok IS NOT NULL OR NOT probe_required AND probe_ok IS NULL)))
);
ALTER TABLE kx_sport_id_private.portrait_maintenance_config_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_sport_id_private.portrait_maintenance_runs_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_sport_id_private.portrait_maintenance_config_v2,kx_sport_id_private.portrait_maintenance_runs_v2 FROM PUBLIC,anon,authenticated,service_role;

-- Called exclusively by the verified OIDC Edge worker. Unique replay hash, bounded lease,
-- at most one batch per five minutes across every token. Retain hashes past maximum JWT lifetime.
CREATE FUNCTION public.kx_sid_portrait_maintenance_begin_v2(p_jti_hash text,p_expires_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE needs_probe boolean;
BEGIN
 IF p_jti_hash IS NULL OR p_jti_hash!~'^[0-9a-f]{64}$' OR p_expires_at IS NULL OR NOT isfinite(p_expires_at) OR p_expires_at<=clock_timestamp()
 OR p_expires_at>clock_timestamp()+interval '10 minutes' THEN RETURN jsonb_build_object('accepted',false); END IF;
 PERFORM 1 FROM kx_sport_id_private.portrait_maintenance_config_v2 WHERE singleton AND enabled FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='kx-sport-id-portrait-v1' AND versioning_status='DISABLED') THEN RETURN jsonb_build_object('accepted',false); END IF;
 DELETE FROM kx_sport_id_private.portrait_maintenance_runs_v2 WHERE expires_at<clock_timestamp()-interval '8 days';
 IF EXISTS(SELECT 1 FROM kx_sport_id_private.portrait_maintenance_runs_v2 WHERE jti_hash=p_jti_hash OR started_at>clock_timestamp()-interval '5 minutes') THEN RETURN jsonb_build_object('accepted',false); END IF;
 SELECT NOT EXISTS(SELECT 1 FROM kx_sport_id_private.portrait_maintenance_runs_v2 WHERE probe_ok=true AND failed=0 AND finished_at>clock_timestamp()-interval '7 days')
 OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kx-sport-id-portrait-v1' AND name='__maintenance__/kx-portrait-probe.jpg') INTO needs_probe;
 INSERT INTO kx_sport_id_private.portrait_maintenance_runs_v2(jti_hash,expires_at,probe_required) VALUES(p_jti_hash,p_expires_at,needs_probe);
 RETURN jsonb_build_object('accepted',true,'probe_required',needs_probe);
END$$;
CREATE FUNCTION public.kx_sid_portrait_maintenance_finish_v2(p_jti_hash text,p_purged integer,p_failed integer,p_probe_ok boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_purged IS NULL OR p_failed IS NULL OR p_purged<0 OR p_failed<0 OR p_purged>25 OR p_failed>25 OR p_purged+p_failed>25 THEN RETURN false; END IF;
 PERFORM 1 FROM kx_sport_id_private.portrait_maintenance_config_v2 WHERE singleton FOR UPDATE;
 -- A successful probe receipt requires that the exact non-user test key is gone from metadata.
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='kx-sport-id-portrait-v1' AND versioning_status='DISABLED') THEN RETURN false; END IF;
 IF p_probe_ok IS true AND EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kx-sport-id-portrait-v1' AND name='__maintenance__/kx-portrait-probe.jpg') THEN RETURN false; END IF;
 UPDATE kx_sport_id_private.portrait_maintenance_runs_v2 SET finished_at=clock_timestamp(),purged=p_purged,failed=p_failed,probe_ok=p_probe_ok
 WHERE jti_hash=p_jti_hash AND finished_at IS NULL AND started_at>clock_timestamp()-interval '10 minutes'
 AND (probe_required AND p_probe_ok IS NOT NULL AND (p_probe_ok OR p_failed>0) OR NOT probe_required AND p_probe_ok IS NULL);
 RETURN FOUND;
END$$;

-- Production bucket is verified unversioned. A delete marker must never be treated as physical purge.
CREATE FUNCTION kx_sport_id_private.portrait_bucket_safe_v2() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM storage.buckets WHERE id='kx-sport-id-portrait-v1' AND public IS false AND file_size_limit=524288
          AND allowed_mime_types=ARRAY['image/jpeg'] AND versioning_status='DISABLED')
 AND EXISTS(SELECT 1 FROM pg_class WHERE oid='storage.objects'::regclass AND relrowsecurity)
 AND EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid='storage.objects'::regclass AND p.polname='kx_sid_portrait_v1_no_client'
  AND NOT p.polpermissive AND p.polcmd='*'
  AND (SELECT array_agg(r.rolname::text ORDER BY r.rolname) FROM pg_roles r WHERE r.oid=ANY(p.polroles))=ARRAY['anon','authenticated']
  AND pg_get_expr(p.polqual,p.polrelid)='(bucket_id <> ''kx-sport-id-portrait-v1''::text)'
  AND pg_get_expr(p.polwithcheck,p.polrelid)='(bucket_id <> ''kx-sport-id-portrait-v1''::text)')
$$;

-- A successful receipt, recent (three scheduled opportunities), is necessary both
-- for initial activation and every later write; old cleanup backlog, failures and
-- missed runs fail closed. Reads/withdrawal are not gated by maintenance health.
CREATE FUNCTION kx_sport_id_private.portrait_maintenance_ready_v2() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_sport_id_private.portrait_bucket_safe_v2() AND EXISTS(SELECT 1 FROM kx_sport_id_private.portrait_maintenance_config_v2 WHERE singleton AND enabled)
 AND EXISTS(SELECT 1 FROM kx_sport_id_private.portrait_maintenance_runs_v2 WHERE probe_ok=true AND failed=0 AND finished_at>statement_timestamp()-interval '7 days')
 AND EXISTS(SELECT 1 FROM kx_sport_id_private.portrait_maintenance_runs_v2 r WHERE r.finished_at IS NOT NULL AND r.failed=0
 AND r.finished_at>statement_timestamp()-interval '90 minutes'
 AND NOT EXISTS(SELECT 1 FROM kx_sport_id_private.portrait_maintenance_runs_v2 n WHERE n.started_at>r.started_at AND
  (coalesce(n.failed,0)>0 OR n.finished_at IS NULL AND n.started_at<statement_timestamp()-interval '5 minutes')))
 AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kx-sport-id-portrait-v1' AND name='__maintenance__/kx-portrait-probe.jpg')
 AND NOT EXISTS(SELECT 1 FROM kx_sport_id_private.portraits_v1 p WHERE
 (p.state='retired' AND p.delete_after<statement_timestamp()-interval '2 hours')
 OR (p.state='reserved' AND p.reserved_until<statement_timestamp()-interval '2 hours'))
$$;
CREATE FUNCTION kx_sport_id_private.portrait_maintenance_health_v2() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('maintenance_enabled',coalesce((SELECT enabled FROM kx_sport_id_private.portrait_maintenance_config_v2 WHERE singleton),false),
 'ready',kx_sport_id_private.portrait_maintenance_ready_v2(),'last_attempt',(SELECT max(started_at) FROM kx_sport_id_private.portrait_maintenance_runs_v2),
 'last_success',(SELECT max(finished_at) FROM kx_sport_id_private.portrait_maintenance_runs_v2 WHERE failed=0),
 'last_probe_success',(SELECT max(finished_at) FROM kx_sport_id_private.portrait_maintenance_runs_v2 WHERE probe_ok=true AND failed=0),
 'last_purged',(SELECT purged FROM kx_sport_id_private.portrait_maintenance_runs_v2 ORDER BY started_at DESC LIMIT 1),
 'last_failed',(SELECT failed FROM kx_sport_id_private.portrait_maintenance_runs_v2 ORDER BY started_at DESC LIMIT 1),
 'pending_purge',(SELECT count(*) FROM kx_sport_id_private.portraits_v1 WHERE state='retired'),
 'expired_reservations',(SELECT count(*) FROM kx_sport_id_private.portraits_v1 WHERE state='reserved' AND reserved_until<statement_timestamp()))
$$;


CREATE TABLE kx_sport_id_private.portrait_write_config_v2(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_sport_id_private.portrait_write_config_v2 VALUES(true,false);
ALTER TABLE kx_sport_id_private.portrait_write_config_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_sport_id_private.portrait_write_config_v2 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.kx_sid_portrait_write_ready_v2() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_sport_id_private.portrait_maintenance_ready_v2() AND EXISTS(SELECT 1 FROM kx_sport_id_private.portrait_write_config_v2 WHERE singleton AND enabled)
$$;
CREATE FUNCTION kx_sport_id_private.portrait_write_guard_v2() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 -- No interference with withdrawal, retirement, cleanup or ordinary read.
 IF TG_OP='UPDATE' AND NEW.state<>'attached' THEN RETURN NEW; END IF;
 PERFORM 1 FROM kx_sport_id_private.portrait_write_config_v2 WHERE singleton AND enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'SID_PHOTO_WRITE_DISABLED'; END IF;
 PERFORM 1 FROM kx_sport_id_private.portrait_maintenance_config_v2 WHERE singleton AND enabled FOR SHARE;
 IF NOT FOUND OR NOT public.kx_sid_portrait_write_ready_v2() THEN RAISE EXCEPTION 'SID_PHOTO_MAINTENANCE_UNAVAILABLE'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER kx_sid_portrait_write_guard_v2 BEFORE INSERT OR UPDATE OF state ON kx_sport_id_private.portraits_v1 FOR EACH ROW EXECUTE FUNCTION kx_sport_id_private.portrait_write_guard_v2();
CREATE FUNCTION kx_sport_id_private.portrait_set_maintenance_v2(p_enabled boolean) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_enabled IS NULL THEN RAISE EXCEPTION 'SID_PHOTO_INPUT'; END IF;
 PERFORM 1 FROM kx_sport_id_private.portrait_write_config_v2 WHERE singleton FOR UPDATE;
 PERFORM 1 FROM kx_sport_id_private.portrait_maintenance_config_v2 WHERE singleton FOR UPDATE;
 IF NOT p_enabled AND (EXISTS(SELECT 1 FROM kx_sport_id_private.portrait_write_config_v2 WHERE enabled) OR EXISTS(SELECT 1 FROM kx_sport_id_private.portraits_v1 WHERE state<>'deleted') OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kx-sport-id-portrait-v1')) THEN RAISE EXCEPTION 'SID_PHOTO_PURGE_STILL_REQUIRED'; END IF;
 UPDATE kx_sport_id_private.portrait_maintenance_config_v2 SET enabled=p_enabled WHERE singleton;
 RETURN true;
END $$;
CREATE FUNCTION kx_sport_id_private.portrait_activate_v2() RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM kx_sport_id_private.portrait_write_config_v2 WHERE singleton FOR UPDATE;
 PERFORM 1 FROM kx_sport_id_private.portrait_maintenance_config_v2 WHERE singleton FOR UPDATE;
 IF NOT kx_sport_id_private.portrait_maintenance_ready_v2() THEN RAISE EXCEPTION 'SID_PHOTO_ACTIVATION_NOT_READY'; END IF;
 UPDATE kx_sport_id_private.portrait_write_config_v2 SET enabled=true WHERE singleton;
 RETURN true;
END $$;
CREATE FUNCTION kx_sport_id_private.portrait_deactivate_v2() RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 UPDATE kx_sport_id_private.portrait_write_config_v2 SET enabled=false WHERE singleton;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.kx_sid_portrait_maintenance_begin_v2(text,timestamptz),public.kx_sid_portrait_maintenance_finish_v2(text,integer,integer,boolean),public.kx_sid_portrait_write_ready_v2(),kx_sport_id_private.portrait_bucket_safe_v2(),kx_sport_id_private.portrait_maintenance_ready_v2(),kx_sport_id_private.portrait_maintenance_health_v2(),kx_sport_id_private.portrait_set_maintenance_v2(boolean),kx_sport_id_private.portrait_activate_v2(),kx_sport_id_private.portrait_deactivate_v2(),kx_sport_id_private.portrait_write_guard_v2() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_sid_portrait_maintenance_begin_v2(text,timestamptz),public.kx_sid_portrait_maintenance_finish_v2(text,integer,integer,boolean),public.kx_sid_portrait_write_ready_v2() TO service_role;
COMMIT;
