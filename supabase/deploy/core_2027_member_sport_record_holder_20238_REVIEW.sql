-- REVIEW 20238. Existing personal sport records only. Read-only; no publication, ownership or edit grant.
begin;
create function public.kx_member_sport_record_holder_20238(p_club uuid default null,p_socio uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();s public.socios;r kx_club_fighter_private.member_sport_records;a public.kx_sport_athletes_r280;own boolean:=false;guardian boolean:=false;slug_value text;item jsonb;
begin
 if u is null or not coalesce(kx_event_publication_private.session_live() and kx_sport_record_private.account_live(u),false) then return null;end if;
 if (p_club is null)<>(p_socio is null) then return null;end if;
 if p_club is not null then
  select * into s from public.socios where id=p_socio and club_id=p_club and estado='activo';
  if not found or not coalesce(kx_club_card_private.member_valid(p_club,p_socio),false) then return null;end if;
  own:=coalesce(kx_club_card_private.adult_holder(p_club,p_socio,u),false)
    and (select count(*) from public.socios ss where ss.club_id=p_club and ss.perfil_id=u)=1;
  guardian:=kx_club_card_private.guardian_id(p_club,p_socio,u) is not null;
  if not (own or guardian) then return null;end if;
 else
  own:=coalesce(kx_club_card_private.adult_account(u),false);
  if not own then return null;end if;
 end if;
 -- Existing canonical competitor record takes precedence over any roster preparation. No new identity.
 if own then
  select * into a from public.kx_sport_athletes_r280 where account_id=u;
  if found then
   if a.withdrawn_at is not null then return null;end if;
   select l.slug into slug_value from kx_directory.self_publication_v1 l
    where l.account_id=u and l.competitor_id=a.competitor_id and public.kx_directory_profile_v2(l.slug) is not null;
   item:=jsonb_build_object('sporting_name',a.display_name,'discipline',array_to_string(a.declared_disciplines,' · '),'category_kg',null,
     'fights',a.fights,'wins',a.wins,'losses',a.losses,'draws',a.draws,'no_contests',a.no_contests);
   return jsonb_build_object('club_id',p_club,'member_id',p_socio,'source','canonical','record',item,'slug',slug_value);
  end if;
 end if;
 if p_club is null then return null;end if;
 select * into r from kx_club_fighter_private.member_sport_records where club_id=p_club and socio_id=p_socio;
 if not found or (r.linked_account is not null and r.linked_account is distinct from s.perfil_id) then return null;end if;
 -- A guardian can read only the child roster record; no public link or parent account's competitor record.
 if own and not guardian then
  select d.slug into slug_value from kx_club_fighter_private.member_sport_transition_candidates c
   join kx_club_fighter_private.member_directory_publications p on p.candidate_id=c.id
   join kx_directory.member_sports_only_20237 d on d.slug=p.slug
   where c.club_id=p_club and c.socio_id=p_socio and c.account_id=u and c.source_revision=r.revision;
 end if;
 item:=jsonb_build_object('sporting_name',r.sporting_name,'discipline',r.discipline,'category_kg',r.category_kg,
  'fights',r.fights,'wins',r.wins,'losses',r.losses,'draws',r.draws,'no_contests',r.no_contests);
 return jsonb_build_object('club_id',p_club,'member_id',p_socio,'source','member','record',item,'slug',slug_value);
end$$;
revoke all on function public.kx_member_sport_record_holder_20238(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_member_sport_record_holder_20238(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
