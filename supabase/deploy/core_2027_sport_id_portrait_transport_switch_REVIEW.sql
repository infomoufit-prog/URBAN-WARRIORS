-- Independent operator-controlled transport gate. No credential or new paid service.
-- Default OFF; activating requires existing write gate and a real recent maintenance probe.
BEGIN;
CREATE TABLE kx_sport_id_private.portrait_transport_config_v3(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_sport_id_private.portrait_transport_config_v3 VALUES(true,false);
ALTER TABLE kx_sport_id_private.portrait_transport_config_v3 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_sport_id_private.portrait_transport_config_v3 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.kx_sid_portrait_transport_enabled_v3() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM kx_sport_id_private.portrait_transport_config_v3 WHERE singleton AND enabled)
$$;
CREATE FUNCTION kx_sport_id_private.portrait_set_transport_v3(p_enabled boolean) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_enabled IS NULL THEN RAISE EXCEPTION 'SID_PHOTO_INPUT'; END IF;
 PERFORM 1 FROM kx_sport_id_private.portrait_write_config_v2 WHERE singleton FOR SHARE;
 PERFORM 1 FROM kx_sport_id_private.portrait_maintenance_config_v2 WHERE singleton FOR SHARE;
 IF p_enabled AND NOT public.kx_sid_portrait_write_ready_v2() THEN RAISE EXCEPTION 'SID_PHOTO_ACTIVATION_NOT_READY'; END IF;
 UPDATE kx_sport_id_private.portrait_transport_config_v3 SET enabled=p_enabled WHERE singleton;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.kx_sid_portrait_transport_enabled_v3(),kx_sport_id_private.portrait_set_transport_v3(boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_sid_portrait_transport_enabled_v3() TO service_role;
COMMIT;
