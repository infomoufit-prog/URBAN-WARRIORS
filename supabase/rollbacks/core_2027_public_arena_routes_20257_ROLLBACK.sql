-- Review only. In the exact successor, links fail closed if this resolver is absent.
begin;
do $f$begin if md5(pg_get_functiondef(to_regprocedure('public.app_kx_public_arena_routes_20257(uuid[])'))) is distinct from '9b7b49f3bfe29bf16d43a3222be72d3b' then raise exception 'ARENA_ROUTE_REVIEW_HASH_MISMATCH';end if;end$f$;
revoke all on function public.app_kx_public_arena_routes_20257(uuid[]) from anon,authenticated;
drop function public.app_kx_public_arena_routes_20257(uuid[]);
commit;
