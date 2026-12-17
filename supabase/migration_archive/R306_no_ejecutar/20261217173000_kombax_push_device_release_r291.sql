begin;
create or replace function public.app_kombax_push_device_release_r291(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or p_token is null or char_length(p_token) not between 1 and 2048 then
    raise exception 'PUSH_RELEASE_INVALID';
  end if;
  update public.dispositivos_push
  set activo = false
  where perfil_id = v_uid and plataforma = 'android' and token = p_token and activo;
end
$$;
revoke all on function public.app_kombax_push_device_release_r291(text) from public, anon, authenticated;
grant execute on function public.app_kombax_push_device_release_r291(text) to authenticated;
notify pgrst,'reload schema';
commit;
