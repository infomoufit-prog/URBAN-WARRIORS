-- Additive rollout for active clubs; existing disabled settings are never overwritten.
insert into kx_groups_r299.scopes(kind,id,enabled)
select 'club',c.id,true from public.clubes c
where c.activo and exists(select 1 from public.miembros_club m where m.club_id=c.id and m.activo and m.rol in ('direccion','secretaria') and kx_groups_r299.club_eligible(c.id,m.perfil_id))
on conflict(kind,id) do nothing;
insert into kx_private_club_rooms_r329.pilot(club_id,enabled)
select s.id,true from kx_groups_r299.scopes s join public.clubes c on c.id=s.id and c.activo
where s.kind='club' and s.enabled
on conflict(club_id) do nothing;
