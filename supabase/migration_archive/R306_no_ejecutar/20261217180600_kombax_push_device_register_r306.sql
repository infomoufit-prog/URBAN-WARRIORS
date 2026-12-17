begin;
create or replace function public.app_kombax_push_device_register_r306(p_club_id uuid,p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
 if v_uid is null or p_club_id is null or p_token is null or char_length(p_token) not between 1 and 2048
 or not exists(select 1 from public.miembros_club m join public.clubes c on c.id=m.club_id and c.activo
   where m.club_id=p_club_id and m.perfil_id=v_uid and m.activo) then
   raise exception 'PUSH_REGISTER_FORBIDDEN' using errcode='42501';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_token,306));
 update public.dispositivos_push set activo=false
 where token=p_token and plataforma='android' and perfil_id<>v_uid and activo;
 insert into public.dispositivos_push(club_id,perfil_id,plataforma,token,activo,ultimo_uso)
 values(p_club_id,v_uid,'android',p_token,true,now())
 on conflict(club_id,perfil_id,token) do update set plataforma='android',activo=true,ultimo_uso=now();
 return true;
end $$;
revoke all on function public.app_kombax_push_device_register_r306(uuid,text) from public,anon,authenticated;
grant execute on function public.app_kombax_push_device_register_r306(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
