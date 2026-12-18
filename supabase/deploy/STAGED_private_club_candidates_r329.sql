begin;
create function public.app_kx_club_private_candidates_r329(p_club uuid,p_query text default '')
returns table(id uuid,name text,role text) language plpgsql stable security definer set search_path='' as $$
declare a uuid:=auth.uid(); search text:=lower(btrim(coalesce(p_query,'')));
begin
 if length(search)>80 or a is null or not exists(select 1 from kx_groups_r299.scopes s where s.kind='club' and s.id=p_club and s.enabled)
 or not exists(select 1 from kx_private_club_rooms_r329.pilot z where z.club_id=p_club and z.enabled)
 or not kx_private_club_rooms_r329.eligible(p_club,a)
 or not exists(select 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=a and m.activo and m.rol in ('direccion','secretaria'))
 then raise exception 'PRIVATE_ROOM_UNAVAILABLE' using errcode='42501';end if;
 return query select p.id, left(k.display_name,100), k.primary_role
 from public.perfiles p
 cross join lateral (
  select coalesce(nullif(btrim(concat_ws(' ',p.nombre,p.apellidos)),''),'Miembro') as display_name,
  (select m.rol::text from public.miembros_club m where m.club_id=p_club and m.perfil_id=p.id and m.activo 
  order by case m.rol::text when 'direccion' then 0 when 'secretaria' then 1 when 'alumno' then 2 else 3 end,m.rol::text limit 1) as primary_role
 ) k where p.id<>a and k.primary_role is not null and strpos(lower(k.display_name),search)>0
 and kx_private_club_rooms_r329.eligible(p_club,p.id)
 order by lower(k.display_name),p.id limit 50;
end $$;
revoke all on function public.app_kx_club_private_candidates_r329(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_club_private_candidates_r329(uuid,text) to authenticated;
commit;
