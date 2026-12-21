-- Additive audit fixes; no receipt number, amount or payment status changes.
begin;
alter table public.recibos_cuota add column if not exists referencia text;
create or replace function private.kx_receipt_reference_r336()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.pago_id is not null then
    select nullif(btrim(p.referencia),'') into new.referencia
      from public.pagos p
      where p.id=new.pago_id and p.club_id=new.club_id and p.cuota_id=new.cuota_id and p.socio_id=new.socio_id;
  end if;
  return new;
end $$;
revoke execute on function private.kx_receipt_reference_r336() from public, anon, authenticated;
create or replace trigger kx_receipt_reference_r336 before insert on public.recibos_cuota
for each row execute function private.kx_receipt_reference_r336();
update public.recibos_cuota r set referencia=nullif(btrim(p.referencia),'')
from public.pagos p
where p.id=r.pago_id and p.club_id=r.club_id and p.cuota_id=r.cuota_id and p.socio_id=r.socio_id
  and r.referencia is null and nullif(btrim(p.referencia),'') is not null and p.estado_validacion='validado';

-- Prevent future physical attendance even when the caller uses a direct RPC or check-in.
-- A justified absence may be registered in advance; reservations remain unchanged.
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
