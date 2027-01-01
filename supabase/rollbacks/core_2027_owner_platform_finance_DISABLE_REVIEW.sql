-- Emergency reversible disable. No table data changed.
begin;
revoke execute on function public.app_kx_owner_platform_finance_read_review() from public,anon,authenticated,service_role;
commit;
