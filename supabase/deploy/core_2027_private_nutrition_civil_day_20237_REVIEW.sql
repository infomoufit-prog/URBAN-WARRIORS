-- REVIEW only; additive correction for the diary's Madrid civil day.
-- Do not change the historical migration, age checks, consent, RLS or grants.
begin;
do $guard$
declare old_body text;
begin
 select btrim(p.prosrc,E' \n\r\t') into old_body from pg_proc p
 where p.oid=to_regprocedure('kx_nutrition_private.valid_range(date,date)')
   and p.prorettype='boolean'::regtype and p.provolatile='s' and not p.prosecdef
   and p.prolang=(select oid from pg_language where lanname='sql')
   and not has_function_privilege('anon',p.oid,'execute')
   and not has_function_privilege('authenticated',p.oid,'execute')
   and not has_function_privilege('service_role',p.oid,'execute');
 if old_body is distinct from
 'select a is not null and b is not null and a<=b and b-a<=61 and a>=current_date-interval ''5 years'' and b<=current_date'
 then raise exception 'NUTRITION_CIVIL_DAY_DRIFT';end if;
end $guard$;
-- The instant parameter permits deterministic testing of the same predicate
-- at Madrid midnight and daylight-saving transitions; no app role can call it.
create function kx_nutrition_private.valid_range_at(a date,b date,at_instant timestamptz)
returns boolean language sql stable set search_path='' as $$
 select a is not null and b is not null and at_instant is not null
   and a<=b and b-a<=61
   and a>=(at_instant at time zone 'Europe/Madrid')::date-interval '5 years'
   and b<=(at_instant at time zone 'Europe/Madrid')::date
$$;
revoke all on function kx_nutrition_private.valid_range_at(date,date,timestamptz) from public,anon,authenticated,service_role;
create or replace function kx_nutrition_private.valid_range(a date,b date)
returns boolean language sql stable set search_path='' as $$
 select kx_nutrition_private.valid_range_at(a,b,statement_timestamp())
$$;
-- CREATE OR REPLACE preserves the existing owner and privileges; enforce the
-- original private contract without changing public RPCs.
revoke all on function kx_nutrition_private.valid_range(date,date) from public,anon,authenticated,service_role;
commit;
