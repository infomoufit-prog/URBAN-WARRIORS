-- R335: verified in forced-rollback tests on the demo club: admin-only recipient/history, service-role execution, replay protection, three audit rows and outsider denial. Push/email delivery still requires an authenticated real-device test.
-- Separate test data; never references cuotas, never calls procesar_avisos_cobro.
begin;
create table if not exists public.kx_reminder_test_runs_r335 (
  id uuid primary key,
  club_id uuid not null references public.clubes(id),
  administrator_id uuid not null references public.perfiles(id),
  created_at timestamptz not null default now()
);
create table if not exists public.kx_reminder_test_delivery_r335 (
  run_id uuid not null references public.kx_reminder_test_runs_r335(id),
  channel text not null check(channel in ('app','push','email')),
  status text not null default 'pending' check(status in ('pending','accepted','failed','unavailable')),
  provider_reference text,
  error_code text,
  attempted_at timestamptz,
  completed_at timestamptz,
  primary key(run_id,channel)
);
alter table public.kx_reminder_test_runs_r335 enable row level security;
alter table public.kx_reminder_test_delivery_r335 enable row level security;
revoke all on public.kx_reminder_test_runs_r335, public.kx_reminder_test_delivery_r335 from public,anon,authenticated;
grant select on public.kx_reminder_test_runs_r335, public.kx_reminder_test_delivery_r335 to authenticated;
grant select,insert,update on public.kx_reminder_test_runs_r335, public.kx_reminder_test_delivery_r335 to service_role;
drop policy if exists kx_reminder_test_runs_own_r335 on public.kx_reminder_test_runs_r335;
create policy kx_reminder_test_runs_own_r335 on public.kx_reminder_test_runs_r335 for select to authenticated using (
 administrator_id=(select auth.uid()) and public.tiene_rol_club(club_id,variadic array['direccion'::public.rol_club])
);
drop policy if exists kx_reminder_test_delivery_own_r335 on public.kx_reminder_test_delivery_r335;
create policy kx_reminder_test_delivery_own_r335 on public.kx_reminder_test_delivery_r335 for select to authenticated using (
 exists(select 1 from public.kx_reminder_test_runs_r335 r where r.id=run_id)
);
-- Even other administrators of the same club cannot see a recipient's test notification via table reads.
drop policy if exists kx_reminder_test_notice_recipient_r335 on public.notificaciones;
create policy kx_reminder_test_notice_recipient_r335 on public.notificaciones as restrictive for all to authenticated
using (tipo<>'aviso_cobro_test' or perfil_id=(select auth.uid()))
with check (tipo<>'aviso_cobro_test' or perfil_id=(select auth.uid()));
drop policy if exists kx_reminder_test_notice_service_insert_r335 on public.notificaciones;
create policy kx_reminder_test_notice_service_insert_r335 on public.notificaciones as restrictive for insert to authenticated
with check (tipo<>'aviso_cobro_test');
-- Internal service-only RPCs; the Edge Function authenticates the bearer and never accepts a recipient.
create or replace function public.app_kx_reminder_test_begin_internal_r335(p_run_id uuid,p_club_id uuid,p_admin_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_run_id is null or not exists(select 1 from public.miembros_club m where m.club_id=p_club_id and m.perfil_id=p_admin_id and m.rol='direccion' and m.activo) then raise exception 'TEST_ADMIN_REQUIRED'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_club_id::text||':'||p_admin_id::text,335));
 if exists(select 1 from public.kx_reminder_test_runs_r335 where id=p_run_id) then
   if not exists(select 1 from public.kx_reminder_test_runs_r335 where id=p_run_id and club_id=p_club_id and administrator_id=p_admin_id) then raise exception 'TEST_REQUEST_CONFLICT'; end if;
   return false;
 end if;
 if exists(select 1 from public.kx_reminder_test_runs_r335 where club_id=p_club_id and administrator_id=p_admin_id and created_at>now()-interval '5 minutes') then raise exception 'TEST_RATE_LIMIT'; end if;
 insert into public.kx_reminder_test_runs_r335(id,club_id,administrator_id) values(p_run_id,p_club_id,p_admin_id);
 insert into public.kx_reminder_test_delivery_r335(run_id,channel) values(p_run_id,'app'),(p_run_id,'push'),(p_run_id,'email');
 return true;
end $$;
revoke all on function public.app_kx_reminder_test_begin_internal_r335(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.app_kx_reminder_test_begin_internal_r335(uuid,uuid,uuid) to service_role;
create or replace function public.app_kx_reminder_test_app_internal_r335(p_run_id uuid,p_admin_id uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_club uuid; v_notice uuid;
begin
 select club_id into v_club from public.kx_reminder_test_runs_r335 where id=p_run_id and administrator_id=p_admin_id;
 if v_club is null or not exists(select 1 from public.miembros_club where club_id=v_club and perfil_id=p_admin_id and rol='direccion' and activo) then raise exception 'TEST_ADMIN_REQUIRED'; end if;
 perform 1 from public.kx_reminder_test_delivery_r335 where run_id=p_run_id and channel='app' and status='pending' for update;
 if not found then raise exception 'TEST_APP_ALREADY_ATTEMPTED'; end if;
 insert into public.notificaciones(club_id,perfil_id,tipo,titulo,cuerpo,ruta,datos,creada_por,push_intentos)
 values(v_club,p_admin_id,'aviso_cobro_test','[PRUEBA] Aviso KOMBAX','Simulación de una cuota ficticia. No existe deuda ni cargo real.','notifications',pg_catalog.jsonb_build_object('test',true,'run_id',p_run_id),p_admin_id,5)
 returning id into v_notice;
 update public.kx_reminder_test_delivery_r335 set status='accepted',provider_reference=v_notice::text,attempted_at=now(),completed_at=now() where run_id=p_run_id and channel='app';
 return v_notice;
end $$;
revoke all on function public.app_kx_reminder_test_app_internal_r335(uuid,uuid) from public,anon,authenticated;
grant execute on function public.app_kx_reminder_test_app_internal_r335(uuid,uuid) to service_role;
commit;
