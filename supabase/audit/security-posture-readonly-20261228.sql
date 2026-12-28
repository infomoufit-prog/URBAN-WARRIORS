-- Read-only repeatable production posture inventory. No user rows or secrets.
-- Run with an authorized DBA account; findings are not automatically remediated.
begin read only;
select n.nspname as schema,
 count(*) filter(where c.relrowsecurity) as rls_enabled,
 count(*) filter(where not c.relrowsecurity) as rls_disabled,
 count(*) filter(where not c.relrowsecurity and
  (has_table_privilege('anon',c.oid,'select') or has_table_privilege('authenticated',c.oid,'select'))) as readable_without_rls,
 count(*) filter(where c.relrowsecurity and not exists(select 1 from pg_policy p where p.polrelid=c.oid)) as rls_without_policies
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where c.relkind in ('r','p') and n.nspname in ('public','storage') group by n.nspname;
select count(*) as public_views,
 count(*) filter(where coalesce(c.reloptions,'{}') @> array['security_invoker=true']) as invoker_views,
 count(*) filter(where not (coalesce(c.reloptions,'{}') @> array['security_invoker=true']) and
 (has_table_privilege('anon',c.oid,'select') or has_table_privilege('authenticated',c.oid,'select'))) as granted_non_invoker_views
from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='v';
select count(*) filter(where p.prosecdef and has_function_privilege('anon',p.oid,'execute')) as anon_definers,
 count(*) filter(where p.prosecdef and has_function_privilege('authenticated',p.oid,'execute')) as authenticated_definers,
 count(*) filter(where p.prosecdef and (p.proconfig is null or not exists(select 1 from unnest(p.proconfig) x where x like 'search_path=%'))) as definer_without_explicit_search_path
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f';
select count(*) filter(where public) as public_buckets,count(*) filter(where not public) as private_buckets from storage.buckets;
-- Internal reviewer only: function signatures/ACL, not body or user data.
select n.nspname as schema,p.proname,pg_get_function_identity_arguments(p.oid) as signature,
 has_function_privilege('anon',p.oid,'execute') as anon_exec,
 has_function_privilege('authenticated',p.oid,'execute') as authenticated_exec
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prokind='f' and p.prosecdef
order by 4 desc,5 desc,2,3;
rollback;
