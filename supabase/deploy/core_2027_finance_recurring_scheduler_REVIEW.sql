-- Prepared only. Existing per-club Finance QA/pilot and global security gates remain untouched.
-- The Edge function independently validates the cron secret and rechecks the SQL gates.
BEGIN;
DO $preflight$
DECLARE fn regprocedure:=to_regprocedure('private.finance_recurring_dispatch_20235()');
BEGIN
 IF fn IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM pg_proc p JOIN pg_roles r ON p.proowner=r.oid
  WHERE p.oid=fn AND md5(p.prosrc)='053572e3d8323a12db79ce1a41fa8198'
    AND p.prosecdef AND p.proconfig @> ARRAY['search_path=""'] AND r.rolname=current_user
 ) THEN RAISE EXCEPTION 'FINANCE_RECURRING_DISPATCH_SOURCE_CONFLICT'; END IF;
END $preflight$;
CREATE OR REPLACE FUNCTION private.finance_recurring_dispatch_20235()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_url text;v_key text;v_secret text;v_count integer;v_dispatched integer:=0;
 v_club uuid;
BEGIN
 IF NOT coalesce((SELECT pilot_security_enabled FROM public.kombax_security_settings_v149 WHERE singleton=true),false) THEN RETURN 0; END IF;
 -- No secret lookup or HTTP request unless an active, fully opted-in club exists.
 IF NOT EXISTS(SELECT 1 FROM public.clubes c WHERE c.activo
   AND private.finance_flag_v143(c.id,'finance_v2_enabled')
   AND private.finance_flag_v143(c.id,'finance_dashboard_v2_enabled')
   AND private.finance_flag_v143(c.id,'finance_recurring_enabled')
   AND private.finance_flag_v143(c.id,'finance_qa_shadow_approved')
   AND private.finance_flag_v143(c.id,'finance_pilot_live_enabled')) THEN RETURN 0; END IF;
 SELECT count(*)::integer,max(decrypted_secret) FILTER (WHERE name='project_url'),
        max(decrypted_secret) FILTER (WHERE name='publishable_key'),
        max(decrypted_secret) FILTER (WHERE name='uw_cron_secret')
 INTO v_count,v_url,v_key,v_secret
 FROM vault.decrypted_secrets WHERE name IN ('project_url','publishable_key','uw_cron_secret');
 -- Exact existing project endpoint prevents sending a cron secret to a different host.
 -- Duplicate/missing names or empty values fail closed without printing any credential.
 IF v_count<>3 OR rtrim(coalesce(v_url,''),'/')<>'https://poggsobhtutbuagjiydc.supabase.co'
    OR nullif(btrim(coalesce(v_key,'')),'') IS NULL OR nullif(btrim(coalesce(v_secret,'')),'') IS NULL THEN
   RAISE EXCEPTION 'FINANCE_RECURRING_CRON_CONFIGURATION_INCOMPLETE';
 END IF;
 FOR v_club IN SELECT c.id FROM public.clubes c WHERE c.activo
   AND private.finance_flag_v143(c.id,'finance_v2_enabled')
   AND private.finance_flag_v143(c.id,'finance_dashboard_v2_enabled')
   AND private.finance_flag_v143(c.id,'finance_recurring_enabled')
   AND private.finance_flag_v143(c.id,'finance_qa_shadow_approved')
   AND private.finance_flag_v143(c.id,'finance_pilot_live_enabled')
   ORDER BY c.id
 LOOP
   -- Separate club request, no date override: Edge resolves each club's local civil date.
   -- The provider is never invoked; this engine generates pending charges only.
   PERFORM net.http_post(
      url := rtrim(v_url,'/')||'/functions/v1/finance-recurring',
      body := jsonb_build_object('club_id',v_club,'shadow',false,'force_current_cycle',false),
      params := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type','application/json','apikey',v_key,'x-uw-cron-secret',v_secret),
      timeout_milliseconds := 15000);
   v_dispatched:=v_dispatched+1;
 END LOOP;
 RETURN v_dispatched;
END $$;
REVOKE ALL ON FUNCTION private.finance_recurring_dispatch_20235() FROM PUBLIC,anon,authenticated,service_role;

-- Install a named job, without changing unrelated jobs or re-enabling a previously paused job.
-- 05:10 UTC: Edge chooses each club's timezone. In Madrid, this is 06:10/07:10.
DO $cron$
DECLARE v_name constant text:='kombax-finance-recurring-daily-20235';
 v_schedule constant text:='10 5 * * *';
 v_command constant text:='select private.finance_recurring_dispatch_20235();';
 v_jobs integer;
BEGIN
 SELECT count(*)::integer INTO v_jobs FROM cron.job WHERE jobname=v_name;
 IF v_jobs=0 THEN
   PERFORM cron.schedule(v_name,v_schedule,v_command);
 ELSIF v_jobs<>1 OR NOT EXISTS(SELECT 1 FROM cron.job WHERE jobname=v_name AND schedule=v_schedule AND command=v_command AND username=current_user AND database=current_database()) THEN
   RAISE EXCEPTION 'FINANCE_RECURRING_CRON_NAME_CONFLICT';
 END IF;
END $cron$;
COMMIT;
