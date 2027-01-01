-- REVIEW ONLY. Private internal-event portrait, exact purpose, no new photo storage.
-- Install disabled; one explicit time-limited club/event activation required per event.
begin;
create schema kx_arena_portrait_private;
revoke all on schema kx_arena_portrait_private from public,anon,authenticated,service_role;
create table kx_arena_portrait_private.activation(
 event_id uuid primary key references public.eventos_competicion(id) on delete cascade,
 club_id uuid not null references public.clubes(id) on delete cascade,
 enabled boolean not null default false, epoch uuid not null default gen_random_uuid(),
 expires_at timestamptz not null check(isfinite(expires_at))
);
create table kx_arena_portrait_private.grants(
 id uuid primary key default gen_random_uuid(), event_id uuid not null, club_id uuid not null,
 registration_id uuid not null, socio_id uuid not null, account_id uuid not null,
 photo_revision uuid not null, activation_epoch uuid not null, native_epoch text not null,
 notice_version text not null check(notice_version='arena-internal-staff-portrait-v1'),
 granted_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null,
 revoked_at timestamptz, check(expires_at>granted_at and expires_at<=granted_at+interval '31 days')
);
create unique index arena_portrait_one_open on kx_arena_portrait_private.grants(registration_id) where revoked_at is null;
create index arena_portrait_subject_idx on kx_arena_portrait_private.grants(club_id,socio_id) where revoked_at is null;
create index arena_portrait_event on kx_arena_portrait_private.grants(event_id,club_id) where revoked_at is null;
alter table kx_arena_portrait_private.activation enable row level security;
alter table kx_arena_portrait_private.grants enable row level security;
revoke all on all tables in schema kx_arena_portrait_private from public,anon,authenticated,service_role;
create function kx_arena_portrait_private.notice() returns text language sql immutable set search_path='' as $$
 select 'Autorizo voluntariamente que mi foto deportiva privada ya guardada se muestre solo al equipo de gestión autorizado (dirección y secretaría) de este club en la Arena de este evento interno, hasta que finalice, venza el permiso o lo retire. No se publica ni se comparte con otros participantes, familias, clubes o redes. Puedo retirar este permiso sin afectar a mi inscripción.'::text
$$;
create function kx_arena_portrait_private.live() returns boolean language sql stable set search_path='' as $$
 select auth.uid() is not null and kx_event_publication_private.session_live() is true and kx_sport_record_private.account_live(auth.uid()) is true
$$;
create function kx_arena_portrait_private.staff(c uuid) returns boolean language sql stable set search_path='' as $$
 select kx_arena_portrait_private.live() and kx_club_fighter_private.member_record_actor(c) is true and public.app_puede_gestionar_eventos_v033(c) is true
$$;
create function kx_arena_portrait_private.scope(c uuid,e uuid,r uuid) returns table(socio uuid,account_id uuid,revision uuid,epoch uuid,native_epoch text,event_stamp text,expires_at timestamptz) language sql stable security definer set search_path='' as $$
 select p.socio_id,s.perfil_id,w.revision,a.epoch,coalesce((select er.id::text||':'||coalesce(er.evidence_hash,'') from kx_enrollment_sheet_private.records er where er.club_id=s.club_id and er.socio_id=s.id and er.state='signed' and er.snapshot->>'version'='ES-20235.3' order by er.signed_at desc,er.id desc limit 1),'none'),concat_ws('|',v.fecha,v.hora_inicio,v.hora_fin,v.estado,v.ciclo_estado),least(a.expires_at,((v.fecha+coalesce(v.hora_fin,time '23:59:59')) at time zone 'Europe/Madrid'),statement_timestamp()+interval '30 days')
 from public.eventos_competicion v join kx_arena_portrait_private.activation a on a.event_id=v.id and a.club_id=v.club_id
 join public.evento_participantes p on p.evento_id=v.id and p.club_id=v.club_id
 join public.socios s on s.id=p.socio_id and s.club_id=p.club_id
 join kx_club_fighter_private.member_portraits_20241 w on w.club_id=s.club_id and w.socio_id=s.id and w.account_id=s.perfil_id
 where v.id=e and v.club_id=c and p.id=r and v.ciclo_estado='activo' and v.estado in ('abierto','cerrado')
 and a.enabled and a.expires_at>statement_timestamp() and ((v.fecha+coalesce(v.hora_fin,time '23:59:59')) at time zone 'Europe/Madrid')>statement_timestamp() and v.fecha between (statement_timestamp() at time zone 'Europe/Madrid')::date and ((statement_timestamp() at time zone 'Europe/Madrid')::date+30)
 and p.estado='confirmado' and p.externo is false and s.perfil_id is not null and s.estado='activo'
 and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno'
 and w.jpeg is not null and kx_club_fighter_private.member_portrait_current_20241(c,p.socio_id) is true
 -- The existing portrait subject contract already requires exact linked, active adult account and matching roster/account DOB; no public age-verification claim.
 and kx_club_fighter_private.member_portrait_subject_20241(c,p.socio_id) is true
$$;
create function kx_arena_portrait_private.choice_revision(c uuid,e uuid,r uuid) returns text language sql stable set search_path='' as $$
 select encode(sha256(convert_to(concat_ws('|',c,e,r,t.socio,t.account_id,t.revision,t.epoch,t.native_epoch,t.event_stamp),'UTF8')),'hex') from kx_arena_portrait_private.scope(c,e,r) t where t.account_id=auth.uid()
$$;
create function kx_arena_portrait_private.current_grant(g kx_arena_portrait_private.grants) returns boolean language sql stable security definer set search_path='' as $$
 select g.revoked_at is null and g.expires_at>statement_timestamp() and exists(select 1 from kx_arena_portrait_private.scope(g.club_id,g.event_id,g.registration_id) t where t.socio=g.socio_id and t.account_id=g.account_id and t.revision=g.photo_revision and t.epoch=g.activation_epoch and t.native_epoch=g.native_epoch)
$$;
-- Exact authenticated holder; no roster/document/signature/portrait bytes returned here.
create function public.kx_arena_portrait_choice_status_next(p_club uuid,p_event uuid,p_registration uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g kx_arena_portrait_private.grants;t record;holder boolean;
begin
 if not kx_arena_portrait_private.live() then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 select * into g from kx_arena_portrait_private.grants where club_id=p_club and event_id=p_event and registration_id=p_registration and account_id=auth.uid() and revoked_at is null;
 select exists(select 1 from public.evento_participantes p join public.socios s on s.club_id=p.club_id and s.id=p.socio_id where p.club_id=p_club and p.evento_id=p_event and p.id=p_registration and not p.externo and s.perfil_id=auth.uid() and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno' and s.estado='activo') into holder;
 if not holder and g.id is null then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 select * into t from kx_arena_portrait_private.scope(p_club,p_event,p_registration) where account_id=auth.uid();
 return jsonb_build_object('registration',p_registration,'can_authorize',holder and t.revision is not null,'can_withdraw',g.id is not null,'active',g.id is not null and kx_arena_portrait_private.current_grant(g),'grant',g.id,'revision',t.revision,'choice_revision',kx_arena_portrait_private.choice_revision(p_club,p_event,p_registration),'notice',kx_arena_portrait_private.notice(),'version','arena-internal-staff-portrait-v1');
end$$;
create function public.kx_arena_portrait_choice_next(p_club uuid,p_event uuid,p_registration uuid,p_expected uuid,p_revision uuid,p_authorize boolean,p_confirm boolean,p_notice_version text,p_choice_revision text) returns jsonb language plpgsql security definer set search_path='' as $$
declare g kx_arena_portrait_private.grants;t record;
begin
 if not kx_arena_portrait_private.live() or p_confirm is distinct from true or p_authorize is null or p_notice_version is distinct from 'arena-internal-staff-portrait-v1' then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 -- Serialize choices with parent event and participant mutation, then source revision.
 perform 1 from public.eventos_competicion where id=p_event and club_id=p_club for share;
 if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 perform 1 from public.evento_participantes where id=p_registration and evento_id=p_event and club_id=p_club for update;
 if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 select * into g from kx_arena_portrait_private.grants where registration_id=p_registration and club_id=p_club and event_id=p_event and revoked_at is null for update;
 if g.id is distinct from p_expected or (g.id is not null and g.account_id is distinct from auth.uid()) then raise exception 'ARENA_PORTRAIT_STALE' using errcode='42501';end if;
 if not p_authorize then
  if g.id is null then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
  update kx_arena_portrait_private.grants set revoked_at=clock_timestamp() where id=g.id;
  return jsonb_build_object('registration',p_registration,'active',false,'grant',null);
 end if;
 select * into t from kx_arena_portrait_private.scope(p_club,p_event,p_registration) where account_id=auth.uid();
 if not found or p_revision is distinct from t.revision or p_choice_revision is null or p_choice_revision is distinct from kx_arena_portrait_private.choice_revision(p_club,p_event,p_registration) then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 perform 1 from kx_club_fighter_private.member_portraits_20241 where club_id=p_club and socio_id=t.socio and revision=t.revision for share;
 if not found then raise exception 'ARENA_PORTRAIT_STALE' using errcode='42501';end if;
 if g.id is not null and kx_arena_portrait_private.current_grant(g) then return jsonb_build_object('registration',p_registration,'active',true,'grant',g.id);end if;
 if g.id is not null then update kx_arena_portrait_private.grants set revoked_at=clock_timestamp() where id=g.id;end if;
 insert into kx_arena_portrait_private.grants(event_id,club_id,registration_id,socio_id,account_id,photo_revision,activation_epoch,native_epoch,notice_version,expires_at)
 values(p_event,p_club,p_registration,t.socio,auth.uid(),t.revision,t.epoch,t.native_epoch,'arena-internal-staff-portrait-v1',t.expires_at) returning * into g;
 return jsonb_build_object('registration',p_registration,'active',true,'grant',g.id);
end$$;
-- Revalidate all grants each poll. Bytes returned only for newly changed exact grant,
-- response contains no names/accounts/documents/URLs; private Arena staff-only, no public API.
create function public.kx_arena_portraits_read_next(p_club uuid,p_event uuid,p_registrations uuid[],p_known jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb;
begin
 if not kx_arena_portrait_private.staff(p_club) or p_registrations is null or cardinality(p_registrations)>12 or p_known is null or jsonb_typeof(p_known)<>'object' or octet_length(p_known::text)>1800 then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 if not exists(select 1 from public.eventos_competicion v where v.id=p_event and v.club_id=p_club and v.ciclo_estado='activo' and v.estado in ('abierto','cerrado')) then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('registration',g.registration_id,'grant',g.id,'photo',case when p_known->>g.registration_id::text is distinct from g.id::text then replace(encode(w.jpeg,'base64'),chr(10),'') end)),'[]'::jsonb) into rows
 from kx_arena_portrait_private.grants g join kx_club_fighter_private.member_portraits_20241 w on w.club_id=g.club_id and w.socio_id=g.socio_id and w.revision=g.photo_revision
 where g.club_id=p_club and g.event_id=p_event and g.registration_id=any(p_registrations)
 and g.revoked_at is null and kx_arena_portrait_private.current_grant(g) is true
 and exists(select 1 from public.evento_combates f where f.club_id=p_club and f.evento_id=p_event and f.estado<>'cancelado' and g.registration_id in(f.participante_a_id,f.participante_b_id));
 return jsonb_build_object('club',p_club,'event',p_event,'rows',rows);
end$$;
-- Retire on cancellation, deletion, exact registration assignment or event scope/date change.
-- Reconfirming/restoring must not revive old consent. Preserve audit rows and history.
create function kx_arena_portrait_private.retire_registration() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then update kx_arena_portrait_private.grants set revoked_at=clock_timestamp() where registration_id=old.id and revoked_at is null;return old;end if;
 if row(new.id,new.club_id,new.evento_id,new.socio_id,new.externo,new.estado) is distinct from row(old.id,old.club_id,old.evento_id,old.socio_id,old.externo,old.estado) then
  update kx_arena_portrait_private.grants set revoked_at=clock_timestamp() where registration_id=old.id and revoked_at is null;
 end if;return new;
end$$;
create trigger kx_arena_portrait_registration_next after update or delete on public.evento_participantes for each row execute function kx_arena_portrait_private.retire_registration();
create function kx_arena_portrait_private.retire_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then update kx_arena_portrait_private.grants set revoked_at=clock_timestamp() where event_id=old.id and revoked_at is null;return old;end if;
 if row(new.id,new.club_id,new.fecha,new.hora_inicio,new.hora_fin,new.ciclo_estado) is distinct from row(old.id,old.club_id,old.fecha,old.hora_inicio,old.hora_fin,old.ciclo_estado) or new.estado not in('abierto','cerrado') then
  update kx_arena_portrait_private.grants set revoked_at=clock_timestamp() where event_id=old.id and revoked_at is null;
 end if;return new;
end$$;
create trigger kx_arena_portrait_event_next after update or delete on public.eventos_competicion for each row execute function kx_arena_portrait_private.retire_event();
create function kx_arena_portrait_private.retire_subject() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then update kx_arena_portrait_private.grants set revoked_at=clock_timestamp() where club_id=old.club_id and socio_id=old.id and revoked_at is null;return old;end if;
 if row(new.id,new.club_id,new.perfil_id,new.estado,new.fecha_nacimiento,new.kombax_acceso_estado,new.kombax_acceso_modo) is distinct from row(old.id,old.club_id,old.perfil_id,old.estado,old.fecha_nacimiento,old.kombax_acceso_estado,old.kombax_acceso_modo) then
  update kx_arena_portrait_private.grants set revoked_at=clock_timestamp() where club_id=old.club_id and socio_id=old.id and revoked_at is null;
 end if;return new;
end$$;
create trigger kx_arena_portrait_subject_next after update or delete on public.socios for each row execute function kx_arena_portrait_private.retire_subject();
-- Rotate epoch automatically when an activation window changes (including off/on).
create function kx_arena_portrait_private.rotate_activation() returns trigger language plpgsql set search_path='' as $$
begin
 if row(new.enabled,new.expires_at,new.event_id,new.club_id) is distinct from row(old.enabled,old.expires_at,old.event_id,old.club_id) then new.epoch:=gen_random_uuid();end if;return new;
end$$;
create trigger kx_arena_portrait_activation_next before update on kx_arena_portrait_private.activation for each row execute function kx_arena_portrait_private.rotate_activation();
revoke all on all functions in schema kx_arena_portrait_private from public,anon,authenticated,service_role;
revoke all on function public.kx_arena_portrait_choice_status_next(uuid,uuid,uuid),public.kx_arena_portrait_choice_next(uuid,uuid,uuid,uuid,uuid,boolean,boolean,text,text),public.kx_arena_portraits_read_next(uuid,uuid,uuid[],jsonb) from public,anon,authenticated,service_role;
grant execute on function public.kx_arena_portrait_choice_status_next(uuid,uuid,uuid),public.kx_arena_portrait_choice_next(uuid,uuid,uuid,uuid,uuid,boolean,boolean,text,text),public.kx_arena_portraits_read_next(uuid,uuid,uuid[],jsonb) to authenticated;
commit;
