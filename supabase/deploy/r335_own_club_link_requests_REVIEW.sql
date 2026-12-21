-- Verified: request owner sees existing pending request; unrelated authenticated account sees no rows.
-- R335: applicant-only readback for existing club link requests.
-- No change to membership, request transitions, or notification side effects.
begin;
create or replace function public.app_kx_my_club_link_requests_r335()
returns table(id uuid,club_id uuid,club_name text,request_kind text,estado text,actualizada_en timestamptz)
language sql stable security definer set search_path='' as $$
 select t.id,t.club_id,c.nombre::text,t.request_kind,t.estado,t.actualizada_en
 from public.kombax_club_interest_threads_r58 t
 join public.clubes c on c.id=t.club_id
 where auth.uid() is not null and t.account_id=auth.uid()
 order by t.actualizada_en desc,t.id
 limit 100;
$$;
revoke all on function public.app_kx_my_club_link_requests_r335() from public,anon;
grant execute on function public.app_kx_my_club_link_requests_r335() to authenticated;
commit;
