-- KOMBAX 20214 maintenance: isolate daily aggregate analytics from the existing retention job.
-- No data deletion, no new services, no HTTP/network or paid AI calls.
-- Retention currently fails and rolls back its daily snapshots; this job uses existing pg_cron.
begin;
do $$
declare
  expected_command text := $job$select public.app_kombax_metrics_collect_date_v133(wanted.metric_date)
from (values (current_date-1),(current_date)) as wanted(metric_date)
where not exists (
  select 1 from public.kombax_metrics_platform_daily_v133 x
  where x.metric_date=wanted.metric_date and x.collected_at>=current_date::timestamptz
);$job$;
  existing_job record;
begin
  if (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='app_kombax_metrics_collect_date_v133' and pg_get_function_identity_arguments(p.oid)='p_date date') is distinct from '736473c0190b7b47e54e643aeeb07d6a' then
    raise exception 'OWNER_METRICS_COLLECTOR_SOURCE_DRIFT';
  end if;
  if has_function_privilege('anon','public.app_kombax_metrics_collect_date_v133(date)','EXECUTE') or has_function_privilege('authenticated','public.app_kombax_metrics_collect_date_v133(date)','EXECUTE') then
    raise exception 'OWNER_METRICS_COLLECTOR_GRANTS';
  end if;
  select jobid, schedule, command, active into existing_job from cron.job where jobname='kombax-owner-metrics-daily-v133';
  if found then
    if existing_job.schedule<>'35 2 * * *' or existing_job.command<>expected_command or not existing_job.active then
      raise exception 'OWNER_METRICS_JOB_DRIFT';
    end if;
  else
    perform cron.schedule('kombax-owner-metrics-daily-v133','35 2 * * *',expected_command);
  end if;
end $$;
commit;
-- Rollback (only this job, no data change): select cron.unschedule('kombax-owner-metrics-daily-v133');
