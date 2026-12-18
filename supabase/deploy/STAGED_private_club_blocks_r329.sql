begin;
-- Deliberately separate from the R329 private room rollout. This function
-- shares the established R299 club-scope block state; it creates no reports.
create function public.app_kx_club_private_blocks_r329(
  p_club uuid,p_action text,p_room uuid default null,p_post uuid default null,p_member uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  a uuid:=auth.uid();
  owner uuid;
  target uuid;
begin
  if a is null or not kx_private_club_rooms_r329.eligible(p_club,a)
    or not exists(select 1 from kx_private_club_rooms_r329.pilot o where o.club_id=p_club and o.enabled)
    or not exists(select 1 from kx_groups_r299.scopes o where o.kind='club' and o.id=p_club and o.enabled) then
    raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';
  end if;
  if p_action='list' then
    return (select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) from (
      select b.blocked_id as id,
        case when kx_private_club_rooms_r329.eligible(p_club,b.blocked_id)
        then left(nullif(btrim(concat_ws(' ',u.nombre,u.apellidos)),''),100) end as name
      from kx_groups_r299.blocks b left join public.perfiles u on u.id=b.blocked_id
      where b.scope_kind='club' and b.scope_id=p_club and b.blocker_id=a
      order by b.blocked_id limit 100
    ) x);
  elsif p_action='unblock' then
    delete from kx_groups_r299.blocks b where b.scope_kind='club' and b.scope_id=p_club
      and b.blocker_id=a and b.blocked_id=p_member;
    return jsonb_build_object('ok',true);
  elsif p_action is distinct from 'block' or p_room is null or p_post is null then
    raise exception 'PRIVATE_ROOM_INVALID' using errcode='22023';
  end if;
  select g.owner_id into owner from kx_private_club_rooms_r329.rooms g
    where g.id=p_room and g.club_id=p_club and (
      (g.owner_id=a and exists(select 1 from public.miembros_club m where m.club_id=p_club
        and m.perfil_id=a and m.activo and m.rol in ('direccion','secretaria')))
      or exists(select 1 from kx_private_club_rooms_r329.roster z where z.room_id=g.id
        and z.member_id=a and z.active and z.accepted)
    ) for update;
  if not found then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
  select m.author_id into target from kx_private_club_rooms_r329.posts m
    where m.id=p_post and m.room_id=p_room and m.author_id<>a
    and kx_private_club_rooms_r329.eligible(p_club,m.author_id)
    and (m.author_id=owner or exists(select 1 from kx_private_club_rooms_r329.roster z
      where z.room_id=p_room and z.member_id=m.author_id and z.active and z.accepted));
  if not found then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
  if exists(select 1 from kx_groups_r299.blocks b where b.scope_kind='club' and b.scope_id=p_club
      and b.blocker_id=a and b.blocked_id=target) then return jsonb_build_object('ok',true);end if;
  if not kx_groups_r299.visible_author('club',p_club,a,target) then
    raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';
  end if;
  insert into kx_groups_r299.blocks(scope_kind,scope_id,blocker_id,blocked_id)
    values('club',p_club,a,target) on conflict do nothing;
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.app_kx_club_private_blocks_r329(uuid,text,uuid,uuid,uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.app_kx_club_private_blocks_r329(uuid,text,uuid,uuid,uuid) to authenticated;
commit;
