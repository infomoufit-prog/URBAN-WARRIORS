begin;
-- Explicit pilot enrollment is required; the migration enrolls nobody.
-- The staged command still independently checks active club, membership, and adult eligibility.
create function public.app_kx_group_available_r306(p_club_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
   and exists(select 1 from kx_groups_r299.scopes s where s.kind='club' and s.id=p_club_id and s.enabled)
   and kx_groups_r299.club_eligible(p_club_id,auth.uid())
$$;
revoke all on function public.app_kx_group_available_r306(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_group_available_r306(uuid) to authenticated;
grant execute on function public.app_kx_group_command_r299(text,jsonb) to authenticated;
commit;
