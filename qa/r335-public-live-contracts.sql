-- R335: production-safe, anonymous public API smoke report.
-- Run with psql -v ON_ERROR_STOP=1 -f qa/r335-public-live-contracts.sql
-- Requires a database role allowed to SET ROLE anon. No writes or personal data.
-- A true result with sample_size=0 is NOT an end-to-end certification.
-- In particular, real commercial listings need a nonempty actionable sample.
begin read only;
set local role anon;
with
products as materialized (
  select * from public.app_kx_public_showcase_browse_r335(p_limit => 24)
),
events as materialized (
  select * from public.app_kx_public_event_visuals_r335()
),
checks as (
  select 'showcase_unique_ids' as check_id,
    count(*) = count(distinct id) as passed, count(*)::bigint as sample_size from products
  union all
  select 'showcase_demo_never_actionable',
    count(*) filter (where demo is true and can_continue is distinct from false) = 0,
    count(*) filter (where demo is true) from products
  union all
  select 'showcase_exact_lookup_matches',
    not exists (select 1 from products p where not exists (
      select 1 from public.app_kx_public_showcase_browse_r335(p_id => p.id) d
      where d.id = p.id and d.demo is not distinct from p.demo
        and d.can_continue is not distinct from p.can_continue
    )), count(*) from products
  union all
  select 'showcase_actionable_has_authorized_detail',
    not exists (select 1 from products p where p.can_continue is true and
      not exists (select 1 from public.app_kx_public_showcase_detail_r330(p.id) d where d.id = p.id)),
    count(*) filter (where can_continue is true) from products
  union all
  select 'showcase_unknown_id_empty',
    not exists (select 1 from public.app_kx_public_showcase_browse_r335(p_id => '00000000-0000-0000-0000-000000000000')),
    1::bigint
  union all
  select 'showcase_page_limit',
    (select count(*) <= 1 from public.app_kx_public_showcase_browse_r335(p_limit => 1)), count(*) from products
  union all
  select 'events_unique_ids',
    count(*) = count(distinct id), count(*) from events
  union all
  select 'events_public_visibility_matches_legacy',
    not exists (select 1 from events e where not exists (
      select 1 from public.app_kx_public_events_explorer_r316(p_id => e.id) d where d.id = e.id
    )), count(*) from events
  union all
  select 'events_unknown_id_empty',
    not exists (select 1 from public.app_kx_public_event_visuals_r335(p_id => '00000000-0000-0000-0000-000000000000')),
    1::bigint
)
select check_id, passed, sample_size from checks order by check_id;
rollback;
