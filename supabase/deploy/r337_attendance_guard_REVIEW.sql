-- R337 candidate. Review only: do not apply without approval. Equivalent attendance guard is also staged in PR #7; reconcile before deployment.
begin;
create or replace function private.kx_attendance_started_r336()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare v_start timestamp without time zone; v_zone text;
begin
  if new.estado::text not in ('presente','ausente','retraso') then return new; end if;
  select s.fecha+s.hora_inicio,coalesce(nullif(c.zona_horaria,''),'Europe/Madrid')
    into v_start,v_zone
    from public.sesiones_entrenamiento s join public.clubes c on c.id=s.club_id
    where s.id=new.sesion_id and s.club_id=new.club_id;
  if v_start is null then raise exception 'KX_ATTENDANCE_SESSION_REQUIRED'; end if;
  if v_start at time zone v_zone > now() then raise exception 'KX_ATTENDANCE_SESSION_FUTURE'; end if;
  return new;
end $$;
revoke execute on function private.kx_attendance_started_r336() from public, anon, authenticated;
create or replace trigger kx_attendance_started_r336 before insert or update of estado,sesion_id,club_id on public.asistencias
for each row execute function private.kx_attendance_started_r336();
commit;
