-- REVIEW only; dependent on core_20234_web_push_REVIEW.sql.
-- Both existing workers must be upgraded before enabling this gate.
begin;
alter table kx_web_push_private.config add column if not exists legacy_native_enabled boolean not null default false;
create table if not exists kx_web_push_private.legacy_native_leases (
 notification_id uuid primary key references public.notificaciones(id) on delete cascade,
 lease_id uuid not null unique default gen_random_uuid(),
 phase text not null check(phase in ('claimed','sending','unknown')),
 expires_at timestamptz not null,
 started_at timestamptz not null default clock_timestamp()
);
alter table kx_web_push_private.legacy_native_leases enable row level security;
revoke all on kx_web_push_private.legacy_native_leases from public,anon,authenticated,service_role;

create or replace function public.app_kx_legacy_native_claim_internal_v1(p_notification uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare n public.notificaciones; l kx_web_push_private.legacy_native_leases; newlease uuid;
begin
 if not exists(select 1 from kx_web_push_private.config where singleton and legacy_native_enabled) then return null;end if;
 -- All operations acquire the canonical row lock before touching the lease.
 select * into n from public.notificaciones where id=p_notification for update;
 if not found or n.push_enviado_en is not null then return null;end if;
 select * into l from kx_web_push_private.legacy_native_leases where notification_id=p_notification for update;
 if found then
   if l.phase='unknown' or l.expires_at>clock_timestamp() then return null;end if;
   if l.phase='sending' then
      -- A previous transport might have accepted a push. Never replay an
      -- ambiguous send even if its worker crashed or the lease expired.
      update kx_web_push_private.legacy_native_leases set phase='unknown' where notification_id=p_notification;
      update public.notificaciones set push_intentos=5,push_error='delivery_outcome_unknown' where id=p_notification and push_enviado_en is null;
      return null;
   end if;
   delete from kx_web_push_private.legacy_native_leases where notification_id=p_notification;
 end if;
 if coalesce(n.push_intentos,0)>=5 or n.ciclo_estado is distinct from 'activo' or coalesce(n.leida,false)
 or coalesce(n.programada_para,n.creado_en)>clock_timestamp()
 or n.creado_en<clock_timestamp()-interval '14 days'
 or (n.tipo='aviso_cobro' and exists(select 1 from public.configuracion_avisos_cuota q where q.club_id=n.club_id and not q.canal_push))
 then return null;end if;
 insert into kx_web_push_private.legacy_native_leases(notification_id,phase,expires_at)
 values(p_notification,'claimed',clock_timestamp()+interval '2 minutes') returning lease_id into newlease;
 return newlease;
end $$;

-- Recheck access, recipient's read state, opt-out and token ownership in the
-- same DB transaction as marking the attempt "sending". A fresh token is
-- returned only to the service role. No send if any condition changed.
create or replace function public.app_kx_legacy_native_begin_internal_v1(p_notification uuid,p_lease uuid,p_device uuid)
returns text language plpgsql security definer set search_path='' as $$
declare n public.notificaciones;l kx_web_push_private.legacy_native_leases;d public.dispositivos_push;
begin
 if not exists(select 1 from kx_web_push_private.config where singleton and legacy_native_enabled) then return null;end if;
 select * into n from public.notificaciones where id=p_notification for update;
 if not found or n.push_enviado_en is not null or n.ciclo_estado is distinct from 'activo' or coalesce(n.leida,false)
 or coalesce(n.programada_para,n.creado_en)>clock_timestamp()
 or (n.tipo='aviso_cobro' and exists(select 1 from public.configuracion_avisos_cuota q where q.club_id=n.club_id and not q.canal_push))
 then return null;end if;
 select * into l from kx_web_push_private.legacy_native_leases where notification_id=p_notification and lease_id=p_lease for update;
 if not found or l.phase not in ('claimed','sending') or l.expires_at<=clock_timestamp() then return null;end if;
 select * into d from public.dispositivos_push where id=p_device and activo and plataforma='android';
 if not found or nullif(d.token,'') is null then return null;end if;
 if n.perfil_id is not null and n.perfil_id<>d.perfil_id then return null;end if;
 if n.perfil_id is null and (n.club_id is null or (n.rol_destino is null and n.audiencia is distinct from 'todos')) then return null;end if;
 if n.club_id is not null and d.club_id is distinct from n.club_id then return null;end if;
 if not exists(select 1 from public.miembros_club m join public.clubes c on c.id=m.club_id and c.activo
    where m.club_id=d.club_id and m.perfil_id=d.perfil_id and m.activo
    and (n.perfil_id is not null or n.rol_destino is null or m.rol=n.rol_destino)) then return null;end if;
 if not exists(select 1 from auth.users u where u.id=d.perfil_id and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())) then return null;end if;
 if not kx_web_push_private.pref(d.perfil_id,kx_web_push_private.category(n.tipo))
 or exists(select 1 from public.notificaciones_lecturas r where r.perfil_id=d.perfil_id and r.notificacion_id=n.id)
 or exists(select 1 from public.dispositivos_push x where x.token=d.token and x.activo and x.perfil_id<>d.perfil_id)
 then return null;end if;
 if l.phase='claimed' then
   if coalesce(n.push_intentos,0)>=5 then return null;end if;
   update public.notificaciones set push_intentos=coalesce(push_intentos,0)+1,push_error='sending_outcome_unconfirmed' where id=p_notification;
 end if;
 -- renew only before a provider call; each call has an 8s timeout and
 -- no other worker may claim a sending lease, expired or not.
 update kx_web_push_private.legacy_native_leases set phase='sending',expires_at=clock_timestamp()+interval '2 minutes' where notification_id=p_notification and lease_id=p_lease;
 return d.token;
end $$;

create or replace function public.app_kx_legacy_native_finish_internal_v1(p_notification uuid,p_lease uuid,p_result text)
returns boolean language plpgsql security definer set search_path='' as $$
declare n public.notificaciones;l kx_web_push_private.legacy_native_leases; attempts integer;
begin
 if p_result not in ('accepted','failed','no_active_push_devices','preferences_disabled','revoked','delivery_outcome_unknown') then raise exception 'INVALID_PUSH_OUTCOME';end if;
 select * into n from public.notificaciones where id=p_notification for update;
 if not found then return false;end if;
 select * into l from kx_web_push_private.legacy_native_leases where notification_id=p_notification and lease_id=p_lease for update;
 if not found or n.push_enviado_en is not null then return false;end if;
 -- A positive provider response can resolve an unknown outcome, not a
 -- negative/stale finalization. A claimed lease cannot claim acceptance.
 if p_result='accepted' and l.phase not in ('sending','unknown') then return false;end if;
 if l.phase='unknown' and p_result<>'accepted' then return false;end if;
 if l.phase='sending' and p_result in ('no_active_push_devices','preferences_disabled','revoked') then p_result:='delivery_outcome_unknown';end if;
 attempts:=least(5,coalesce(n.push_intentos,0)+(case when l.phase='claimed' then 1 else 0 end));
 if p_result in ('preferences_disabled','revoked','delivery_outcome_unknown') then attempts:=5;end if;
 update public.notificaciones set push_intentos=attempts,
 push_enviado_en=case when p_result='accepted' then clock_timestamp() else null end,
 push_error=case when p_result='accepted' then null else p_result end
 where id=p_notification;
 if p_result='delivery_outcome_unknown' then
    update kx_web_push_private.legacy_native_leases set phase='unknown' where notification_id=p_notification;
 else
    delete from kx_web_push_private.legacy_native_leases where notification_id=p_notification;
 end if;
 return true;
end $$;
revoke all on function public.app_kx_legacy_native_claim_internal_v1(uuid),public.app_kx_legacy_native_begin_internal_v1(uuid,uuid,uuid),public.app_kx_legacy_native_finish_internal_v1(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.app_kx_legacy_native_claim_internal_v1(uuid),public.app_kx_legacy_native_begin_internal_v1(uuid,uuid,uuid),public.app_kx_legacy_native_finish_internal_v1(uuid,uuid,text) to service_role;
commit;
