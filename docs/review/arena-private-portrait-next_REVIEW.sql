-- REVIEW ONLY: independent event-private upload. No old portrait source, no public photo.
-- Installation is disabled, no event activation row, no automatic cron enrollment.
begin;
create schema kx_arena_portrait_private;
revoke all on schema kx_arena_portrait_private from public,anon,authenticated,service_role;
create table kx_arena_portrait_private.activation(
 event_id uuid primary key references public.eventos_competicion(id) on delete cascade,
 club_id uuid not null references public.clubes(id) on delete cascade,
 enabled boolean not null default false, epoch uuid not null default gen_random_uuid(), expires_at timestamptz not null check(isfinite(expires_at))
);
create table kx_arena_portrait_private.maintenance(singleton boolean primary key check(singleton),enabled boolean not null default false,last_attempt timestamptz,last_success timestamptz,failures integer not null default 0,purged integer not null default 0);
insert into kx_arena_portrait_private.maintenance(singleton) values(true);
create table kx_arena_portrait_private.grants(
 id uuid primary key default gen_random_uuid(), event_id uuid not null, club_id uuid not null,
 registration_id uuid not null, socio_id uuid not null, account_id uuid not null,
 activation_epoch uuid not null, notice_version text not null check(notice_version='arena-internal-staff-upload-v2'),
 granted_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null,
 revoked_at timestamptz, uploaded_at timestamptz, purged_at timestamptz,
 check(expires_at>granted_at and expires_at<=granted_at+interval '31 days')
);
-- Bytes are a single, replaceable, independent event photo; delete on retirement.
create table kx_arena_portrait_private.images(
 grant_id uuid primary key references kx_arena_portrait_private.grants(id) on delete cascade,
 revision uuid not null unique default gen_random_uuid(),request_id uuid not null,
 request_digest bytea not null check(octet_length(request_digest)=32),
 jpeg bytea not null check(octet_length(jpeg) between 4 and 131072),
 updated_at timestamptz not null default clock_timestamp()
);
create unique index arena_portrait_one_open on kx_arena_portrait_private.grants(registration_id) where revoked_at is null;
create index arena_portrait_subject_idx on kx_arena_portrait_private.grants(club_id,socio_id) where revoked_at is null;
create index arena_portrait_account_idx on kx_arena_portrait_private.grants(account_id) where revoked_at is null;
create index arena_portrait_event on kx_arena_portrait_private.grants(event_id,club_id) where revoked_at is null;
create index arena_portrait_expiry on kx_arena_portrait_private.grants(expires_at) where revoked_at is null;
alter table kx_arena_portrait_private.activation enable row level security;
alter table kx_arena_portrait_private.maintenance enable row level security;
alter table kx_arena_portrait_private.grants enable row level security;
alter table kx_arena_portrait_private.images enable row level security;
revoke all on all tables in schema kx_arena_portrait_private from public,anon,authenticated,service_role;
create function kx_arena_portrait_private.notice() returns text language sql immutable set search_path='' as $$
 select 'Autorizo voluntariamente subir una foto mía para este evento interno, visible solo al equipo de gestión autorizado (dirección y secretaría) de este club en su Arena. Se elimina al retirar el permiso, finalizar o vencer el evento o cambiar la inscripción. No se publica ni se comparte con otros participantes, familias, clubes o redes. Retirar el permiso no afecta a mi inscripción.'::text
$$;
create function kx_arena_portrait_private.live() returns boolean language sql stable set search_path='' as $$
 select auth.uid() is not null and kx_event_publication_private.session_live() is true and kx_sport_record_private.account_live(auth.uid()) is true
$$;
create function kx_arena_portrait_private.staff(c uuid) returns boolean language sql stable set search_path='' as $$
 select kx_arena_portrait_private.live() and kx_club_fighter_private.member_record_actor(c) is true and public.app_puede_gestionar_eventos_v033(c) is true
$$;
create function kx_arena_portrait_private.healthy() returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from kx_arena_portrait_private.maintenance where singleton and enabled and failures=0 and last_success>statement_timestamp()-interval '10 minutes')
$$;
-- Independent holder eligibility, not permission to read/use any historic portrait.
create function kx_arena_portrait_private.scope(c uuid,e uuid,r uuid) returns table(socio uuid,account_id uuid,epoch uuid,event_stamp text,expires_at timestamptz) language sql stable security definer set search_path='' as $$
 select p.socio_id,s.perfil_id,a.epoch,concat_ws('|',v.fecha,v.hora_inicio,v.hora_fin,v.estado,v.ciclo_estado),least(a.expires_at,((v.fecha+coalesce(v.hora_fin,time '23:59:59')) at time zone 'Europe/Madrid'),statement_timestamp()+interval '30 days')
 from public.eventos_competicion v join kx_arena_portrait_private.activation a on a.event_id=v.id and a.club_id=v.club_id
 join public.evento_participantes p on p.evento_id=v.id and p.club_id=v.club_id
 join public.socios s on s.id=p.socio_id and s.club_id=p.club_id join public.clubes cl on cl.id=s.club_id and cl.activo
 where v.id=e and v.club_id=c and p.id=r and v.ciclo_estado='activo' and v.estado in ('abierto','cerrado')
 and a.enabled and a.expires_at>statement_timestamp() and ((v.fecha+coalesce(v.hora_fin,time '23:59:59')) at time zone 'Europe/Madrid')>statement_timestamp()
 and v.fecha between (statement_timestamp() at time zone 'Europe/Madrid')::date and ((statement_timestamp() at time zone 'Europe/Madrid')::date+30)
 and p.estado='confirmado' and p.externo is false and s.perfil_id is not null and s.estado='activo'
 and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno'
 and s.fecha_nacimiento between (current_date-interval '120 years')::date and (current_date-interval '18 years')::date
 and exists(select 1 from public.kombax_account_private_r117 b where b.perfil_id=s.perfil_id and b.fecha_nacimiento=s.fecha_nacimiento)
 and kx_sport_record_private.account_live(s.perfil_id)
 and exists(select 1 from public.miembros_club m where m.club_id=c and m.perfil_id=s.perfil_id and m.activo and m.rol='alumno')
 and (select count(*) from public.socios ss where ss.club_id=c and ss.perfil_id=s.perfil_id)=1
$$;
create function kx_arena_portrait_private.choice_revision(c uuid,e uuid,r uuid) returns text language sql stable set search_path='' as $$
 select encode(sha256(convert_to(concat_ws('|',c,e,r,t.socio,t.account_id,t.epoch,t.event_stamp),'UTF8')),'hex') from kx_arena_portrait_private.scope(c,e,r) t where t.account_id=auth.uid()
$$;
create function kx_arena_portrait_private.current_grant(g kx_arena_portrait_private.grants) returns boolean language sql stable security definer set search_path='' as $$
 select g.revoked_at is null and g.expires_at>statement_timestamp() and exists(select 1 from kx_arena_portrait_private.scope(g.club_id,g.event_id,g.registration_id) t where t.socio=g.socio_id and t.account_id=g.account_id and t.epoch=g.activation_epoch)
$$;
-- Grant metadata retained; actual bytes and upload digest/receipt removed atomically.
create function kx_arena_portrait_private.retire(gid uuid) returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 update kx_arena_portrait_private.grants set revoked_at=coalesce(revoked_at,clock_timestamp()) where id=gid;
 delete from kx_arena_portrait_private.images where grant_id=gid;get diagnostics n=row_count;
 if n>0 then update kx_arena_portrait_private.grants set purged_at=clock_timestamp() where id=gid;end if;
 return n;
end$$;
-- Explicit choice grants permission but DOES NOT upload a photo.
create function public.kx_arena_portrait_choice_status_next(p_club uuid,p_event uuid,p_registration uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g kx_arena_portrait_private.grants;t record;i kx_arena_portrait_private.images;holder boolean;active boolean;
begin
 if not kx_arena_portrait_private.live() then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 select * into g from kx_arena_portrait_private.grants where club_id=p_club and event_id=p_event and registration_id=p_registration and account_id=auth.uid() and revoked_at is null;
 select exists(select 1 from public.evento_participantes p join public.socios s on s.club_id=p.club_id and s.id=p.socio_id where p.club_id=p_club and p.evento_id=p_event and p.id=p_registration and not p.externo and s.perfil_id=auth.uid() and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno' and s.estado='activo') into holder;
 if not holder and g.id is null then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 select * into t from kx_arena_portrait_private.scope(p_club,p_event,p_registration) where account_id=auth.uid();
 active:=g.id is not null and kx_arena_portrait_private.current_grant(g) is true;
 select * into i from kx_arena_portrait_private.images where grant_id=g.id;
 return jsonb_build_object('registration',p_registration,'can_authorize',holder and t.epoch is not null and kx_arena_portrait_private.healthy(),'can_withdraw',g.id is not null,'active',active,'can_upload',active and kx_arena_portrait_private.healthy(),'present',active and i.grant_id is not null,'grant',g.id,'revision',i.revision,'choice_revision',kx_arena_portrait_private.choice_revision(p_club,p_event,p_registration),'notice',kx_arena_portrait_private.notice(),'version','arena-internal-staff-upload-v2');
end$$;
create function public.kx_arena_portrait_choice_next(p_club uuid,p_event uuid,p_registration uuid,p_expected uuid,p_revision uuid,p_authorize boolean,p_confirm boolean,p_notice_version text,p_choice_revision text) returns jsonb language plpgsql security definer set search_path='' as $$
declare g kx_arena_portrait_private.grants;t record;i kx_arena_portrait_private.images;
begin
 if not kx_arena_portrait_private.live() or p_confirm is distinct from true or p_authorize is null or p_notice_version is distinct from 'arena-internal-staff-upload-v2' then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 perform 1 from public.eventos_competicion where id=p_event and club_id=p_club for share;
 if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 perform 1 from public.evento_participantes where id=p_registration and evento_id=p_event and club_id=p_club for update;
 if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 if p_authorize then
  perform 1 from public.socios s join public.evento_participantes p on p.socio_id=s.id and p.club_id=s.club_id where p.id=p_registration and p.evento_id=p_event and p.club_id=p_club for share of s;
  if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
  perform 1 from kx_arena_portrait_private.activation where event_id=p_event and club_id=p_club for update;
  if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 end if;
 select * into g from kx_arena_portrait_private.grants where registration_id=p_registration and club_id=p_club and event_id=p_event and revoked_at is null for update;
 if g.id is distinct from p_expected or (g.id is not null and g.account_id is distinct from auth.uid()) then raise exception 'ARENA_PORTRAIT_STALE' using errcode='42501';end if;
 if not p_authorize then
  if g.id is null then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
  perform kx_arena_portrait_private.retire(g.id);
  return jsonb_build_object('registration',p_registration,'active',false,'grant',null);
 end if;
 select * into t from kx_arena_portrait_private.scope(p_club,p_event,p_registration) where account_id=auth.uid();
 select * into i from kx_arena_portrait_private.images where grant_id=g.id;
 if t.epoch is null or not kx_arena_portrait_private.healthy() or p_revision is distinct from i.revision or p_choice_revision is null or p_choice_revision is distinct from kx_arena_portrait_private.choice_revision(p_club,p_event,p_registration) then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 if g.id is not null and kx_arena_portrait_private.current_grant(g) then return jsonb_build_object('registration',p_registration,'active',true,'grant',g.id);end if;
 if g.id is not null then perform kx_arena_portrait_private.retire(g.id);end if;
 if (select count(*) from kx_arena_portrait_private.grants gg where gg.event_id=p_event and gg.club_id=p_club and gg.revoked_at is null)>=120 then raise exception 'ARENA_PORTRAIT_LIMIT' using errcode='42501';end if;
 insert into kx_arena_portrait_private.grants(event_id,club_id,registration_id,socio_id,account_id,activation_epoch,notice_version,expires_at)
 values(p_event,p_club,p_registration,t.socio,auth.uid(),t.epoch,'arena-internal-staff-upload-v2',t.expires_at) returning * into g;
 return jsonb_build_object('registration',p_registration,'active',true,'grant',g.id);
end$$;
-- Secondary strict structural guard on the trusted, server-reencoded baseline JPEG:
-- bounded, exact 360x460, no EXIF/COM/other APP metadata, one scan, no trailing bytes.
-- Full decoding/resource-bound canonicalization is performed at Edge before this service-only RPC.
create function kx_arena_portrait_private.clean_jpeg(b bytea) returns boolean language plpgsql immutable set search_path='' as $$
declare n integer:=octet_length(b);i integer:=2;m integer;l integer;sof boolean:=false;dqt boolean:=false;dht boolean:=false;jfif boolean:=false;
begin
 if b is null or n<64 or n>131072 or substring(b,1,2)<>decode('ffd8','hex') or substring(b,n-1,2)<>decode('ffd9','hex') then return false;end if;
 while i<n-2 loop
  if get_byte(b,i)<>255 or i+3>=n then return false;end if;
  m:=get_byte(b,i+1);i:=i+2;l:=get_byte(b,i)*256+get_byte(b,i+1);
  if l<2 or i+l>=n then return false;end if;
  if m=224 then
   if jfif or i<>4 or l<>16 or substring(b,i+3,5)<>decode('4a46494600','hex') or get_byte(b,i+14)<>0 or get_byte(b,i+15)<>0 then return false;end if;jfif:=true;
  elsif m=219 then dqt:=true;
  elsif m=196 then dht:=true;
  elsif m=192 then
   if sof or l<>17 or get_byte(b,i+2)<>8 or get_byte(b,i+3)*256+get_byte(b,i+4)<>460 or get_byte(b,i+5)*256+get_byte(b,i+6)<>360 or get_byte(b,i+7)<>3 then return false;end if;sof:=true;
  elsif m=218 then
   if not(sof and dqt and dht) or l<>12 or get_byte(b,i+2)<>3 then return false;end if;
   i:=i+l;
   -- Entropy: escaped bytes and terminal EOI only, no APP/COM/additional scan.
   while i<n-1 loop
    if get_byte(b,i)<>255 then i:=i+1;continue;end if;
    m:=get_byte(b,i+1);
    if m=217 then return i=n-2;end if;
    if m=0 then i:=i+2;continue;end if;
    return false;
   end loop;
   return false;
  else return false;
  end if;
  i:=i+l;
 end loop;
 return false;
end$$;
-- Service receives only sanitized pixels, exact authenticated actor/session, no raw filename or URL.
create function public.kx_arena_portrait_upload_next(p_actor uuid,p_session uuid,p_club uuid,p_event uuid,p_registration uuid,p_grant uuid,p_expected uuid,p_request uuid,p_jpeg text) returns jsonb language plpgsql security definer set search_path='' as $$
declare g kx_arena_portrait_private.grants;i kx_arena_portrait_private.images;b bytea;d bytea;
begin
 if p_actor is null or p_session is null or p_grant is null or p_request is null or not kx_arena_portrait_private.healthy() then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 perform 1 from auth.users where id=p_actor and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now() for share;
 if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 perform 1 from auth.sessions where id=p_session and user_id=p_actor and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 perform 1 from public.eventos_competicion where id=p_event and club_id=p_club for share;
 if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 perform 1 from public.evento_participantes where id=p_registration and evento_id=p_event and club_id=p_club for update;
 if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 perform 1 from public.socios s join public.evento_participantes p on p.socio_id=s.id and p.club_id=s.club_id where p.id=p_registration and p.evento_id=p_event and p.club_id=p_club for share of s;
 if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 perform 1 from kx_arena_portrait_private.activation where event_id=p_event and club_id=p_club for share;
 if not found then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 select * into g from kx_arena_portrait_private.grants where id=p_grant and registration_id=p_registration and event_id=p_event and club_id=p_club and account_id=p_actor for update;
 if not found or not kx_arena_portrait_private.healthy() or not kx_arena_portrait_private.current_grant(g) or g.expires_at<=clock_timestamp() then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 if p_jpeg is null or length(p_jpeg)>174764 or length(p_jpeg)%4<>0 or p_jpeg!~'^[A-Za-z0-9+/]+={0,2}$' then raise exception 'ARENA_PORTRAIT_INVALID' using errcode='22023';end if;
 b:=decode(p_jpeg,'base64');if not kx_arena_portrait_private.clean_jpeg(b) then raise exception 'ARENA_PORTRAIT_INVALID' using errcode='22023';end if;
 d:=sha256(b);
 select * into i from kx_arena_portrait_private.images where grant_id=g.id for update;
 if i.request_id=p_request then
  if i.request_digest is distinct from d then raise exception 'ARENA_PORTRAIT_STALE' using errcode='42501';end if;
  return jsonb_build_object('ok',true,'registration',g.registration_id,'grant',g.id,'revision',i.revision,'replayed',true);
 end if;
 if p_expected is distinct from i.revision then raise exception 'ARENA_PORTRAIT_STALE' using errcode='42501';end if;
 insert into kx_arena_portrait_private.images(grant_id,request_id,request_digest,jpeg) values(g.id,p_request,d,b)
 on conflict(grant_id) do update set request_id=excluded.request_id,request_digest=excluded.request_digest,jpeg=excluded.jpeg,revision=gen_random_uuid(),updated_at=clock_timestamp()
 returning * into i;
 update kx_arena_portrait_private.grants set uploaded_at=clock_timestamp() where id=g.id;
 return jsonb_build_object('ok',true,'registration',g.registration_id,'grant',g.id,'revision',i.revision,'replayed',false);
end$$;
-- Only exact agreed and current image revision, bytes only on change.
create function public.kx_arena_portraits_read_next(p_club uuid,p_event uuid,p_registrations uuid[],p_known jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb;
begin
 if not kx_arena_portrait_private.staff(p_club) or p_registrations is null or cardinality(p_registrations)>12 or p_known is null or jsonb_typeof(p_known)<>'object' or octet_length(p_known::text)>1800 then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 if not exists(select 1 from public.eventos_competicion v where v.id=p_event and v.club_id=p_club and v.ciclo_estado='activo' and v.estado in ('abierto','cerrado')) then raise exception 'ARENA_PORTRAIT_DENIED' using errcode='42501';end if;
 if not kx_arena_portrait_private.healthy() then return jsonb_build_object('club',p_club,'event',p_event,'rows','[]'::jsonb);end if;
 select coalesce(jsonb_agg(jsonb_build_object('registration',g.registration_id,'grant',g.id,'revision',i.revision,'photo',case when p_known->>g.registration_id::text is distinct from i.revision::text then replace(encode(i.jpeg,'base64'),chr(10),'') end)),'[]'::jsonb) into rows
 from kx_arena_portrait_private.grants g join kx_arena_portrait_private.images i on i.grant_id=g.id
 where g.club_id=p_club and g.event_id=p_event and g.registration_id=any(p_registrations)
 and g.revoked_at is null and kx_arena_portrait_private.current_grant(g) is true
 and exists(select 1 from public.evento_combates f where f.club_id=p_club and f.evento_id=p_event and f.estado<>'cancelado' and g.registration_id in(f.participante_a_id,f.participante_b_id));
 return jsonb_build_object('club',p_club,'event',p_event,'rows',rows);
end$$;
-- Triggered retirement preserves history, deletes bytes immediately and never reconsents.
create function kx_arena_portrait_private.retire_registration() returns trigger language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
 if tg_op='DELETE' or row(new.id,new.club_id,new.evento_id,new.socio_id,new.externo,new.estado) is distinct from row(old.id,old.club_id,old.evento_id,old.socio_id,old.externo,old.estado) then
  for gid in select id from kx_arena_portrait_private.grants where registration_id=old.id and revoked_at is null loop perform kx_arena_portrait_private.retire(gid);end loop;
 end if;return case when tg_op='DELETE' then old else new end;
end$$;
create trigger kx_arena_portrait_registration_next after update or delete on public.evento_participantes for each row execute function kx_arena_portrait_private.retire_registration();
create function kx_arena_portrait_private.retire_event() returns trigger language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
 if tg_op='DELETE' or row(new.id,new.club_id,new.fecha,new.hora_inicio,new.hora_fin,new.ciclo_estado) is distinct from row(old.id,old.club_id,old.fecha,old.hora_inicio,old.hora_fin,old.ciclo_estado) or new.estado not in('abierto','cerrado') then
  for gid in select id from kx_arena_portrait_private.grants where event_id=old.id and revoked_at is null loop perform kx_arena_portrait_private.retire(gid);end loop;
 end if;return case when tg_op='DELETE' then old else new end;
end$$;
create trigger kx_arena_portrait_event_next after update or delete on public.eventos_competicion for each row execute function kx_arena_portrait_private.retire_event();
create function kx_arena_portrait_private.retire_subject() returns trigger language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
 if tg_op='DELETE' or row(new.id,new.club_id,new.perfil_id,new.estado,new.fecha_nacimiento,new.kombax_acceso_estado,new.kombax_acceso_modo) is distinct from row(old.id,old.club_id,old.perfil_id,old.estado,old.fecha_nacimiento,old.kombax_acceso_estado,old.kombax_acceso_modo) then
  for gid in select id from kx_arena_portrait_private.grants where club_id=old.club_id and socio_id=old.id and revoked_at is null loop perform kx_arena_portrait_private.retire(gid);end loop;
 end if;return case when tg_op='DELETE' then old else new end;
end$$;
create trigger kx_arena_portrait_subject_next after update or delete on public.socios for each row execute function kx_arena_portrait_private.retire_subject();
create function kx_arena_portrait_private.retire_membership() returns trigger language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
 if old.rol='alumno' and (tg_op='DELETE' or row(new.club_id,new.perfil_id,new.rol,new.activo) is distinct from row(old.club_id,old.perfil_id,old.rol,old.activo)) then
  for gid in select id from kx_arena_portrait_private.grants where club_id=old.club_id and account_id=old.perfil_id and revoked_at is null loop perform kx_arena_portrait_private.retire(gid);end loop;
 end if;return case when tg_op='DELETE' then old else new end;
end$$;
create trigger kx_arena_portrait_membership_next after update or delete on public.miembros_club for each row execute function kx_arena_portrait_private.retire_membership();
create function kx_arena_portrait_private.retire_age_binding() returns trigger language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
 if tg_op='DELETE' or row(new.perfil_id,new.fecha_nacimiento) is distinct from row(old.perfil_id,old.fecha_nacimiento) then
  for gid in select id from kx_arena_portrait_private.grants where account_id=old.perfil_id and revoked_at is null loop perform kx_arena_portrait_private.retire(gid);end loop;
 end if;return case when tg_op='DELETE' then old else new end;
end$$;
create trigger kx_arena_portrait_age_binding_next after update or delete on public.kombax_account_private_r117 for each row execute function kx_arena_portrait_private.retire_age_binding();
create function kx_arena_portrait_private.rotate_activation() returns trigger language plpgsql set search_path='' as $$
begin
 if row(new.enabled,new.expires_at,new.event_id,new.club_id) is distinct from row(old.enabled,old.expires_at,old.event_id,old.club_id) then new.epoch:=gen_random_uuid();end if;return new;
end$$;
create trigger kx_arena_portrait_activation_next before update on kx_arena_portrait_private.activation for each row execute function kx_arena_portrait_private.rotate_activation();
create function kx_arena_portrait_private.retire_activation() returns trigger language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
 if tg_op='DELETE' or new.epoch is distinct from old.epoch then
  for gid in select id from kx_arena_portrait_private.grants where event_id=old.event_id and revoked_at is null loop perform kx_arena_portrait_private.retire(gid);end loop;
 end if;return case when tg_op='DELETE' then old else new end;
end$$;
create trigger kx_arena_portrait_activation_retire_next after update or delete on kx_arena_portrait_private.activation for each row execute function kx_arena_portrait_private.retire_activation();
-- Private DB-local maintenance, bounded each tick; stale/failed maintenance denies new grants,
-- uploads and reads. No network, no service key, no image data in routine result.
create function kx_arena_portrait_private.cleanup(p_limit integer default 200) returns integer language plpgsql security definer set search_path='' as $$
declare gid uuid;n integer:=0;lim integer:=least(200,greatest(1,coalesce(p_limit,200)));
begin
 for gid in select g.id from kx_arena_portrait_private.grants g
 where (g.revoked_at is null and not kx_arena_portrait_private.current_grant(g)) or (g.revoked_at is not null and exists(select 1 from kx_arena_portrait_private.images i where i.grant_id=g.id))
 order by g.expires_at,g.id limit lim for update skip locked loop n:=n+kx_arena_portrait_private.retire(gid);end loop;
 return n;
end$$;
create function kx_arena_portrait_private.tick() returns void language plpgsql security invoker set search_path='' as $$
declare s kx_arena_portrait_private.maintenance;n integer;
begin
 select * into s from kx_arena_portrait_private.maintenance where singleton for update skip locked;
 if not found or not s.enabled then return;end if;
 update kx_arena_portrait_private.maintenance set last_attempt=clock_timestamp() where singleton;
 begin
  n:=kx_arena_portrait_private.cleanup(200);
  if exists(select 1 from kx_arena_portrait_private.images i join kx_arena_portrait_private.grants g on g.id=i.grant_id where not kx_arena_portrait_private.current_grant(g)) then
   update kx_arena_portrait_private.maintenance set last_success=null,failures=1,purged=n where singleton;
  else update kx_arena_portrait_private.maintenance set last_success=clock_timestamp(),failures=0,purged=n where singleton;end if;
 exception when others then
  update kx_arena_portrait_private.maintenance set last_success=null,failures=least(failures+1,1000000) where singleton;
 end;
end$$;
revoke all on all functions in schema kx_arena_portrait_private from public,anon,authenticated,service_role;
revoke all on function public.kx_arena_portrait_choice_status_next(uuid,uuid,uuid),public.kx_arena_portrait_choice_next(uuid,uuid,uuid,uuid,uuid,boolean,boolean,text,text),public.kx_arena_portraits_read_next(uuid,uuid,uuid[],jsonb),public.kx_arena_portrait_upload_next(uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.kx_arena_portrait_choice_status_next(uuid,uuid,uuid),public.kx_arena_portrait_choice_next(uuid,uuid,uuid,uuid,uuid,boolean,boolean,text,text),public.kx_arena_portraits_read_next(uuid,uuid,uuid[],jsonb) to authenticated;
grant execute on function public.kx_arena_portrait_upload_next(uuid,uuid,uuid,uuid,uuid,uuid,uuid,uuid,text) to service_role;
commit;
