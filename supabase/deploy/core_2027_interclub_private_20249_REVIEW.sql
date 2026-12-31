-- Interclub private temporary access. REVIEW ONLY. No public Events, payments, enrolment or permanent cards.
BEGIN;
DO $guard$
BEGIN
 IF to_regnamespace('kx_interclub_private_20249') IS NOT NULL
 OR NOT EXISTS(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.session_live()') and md5(prosrc)='20e7abb175b469b4b7fd999435b86cc4')
 OR NOT EXISTS(select 1 from pg_proc where oid=to_regprocedure('kx_event_information_private.adult(uuid)') and md5(prosrc)='e19a93bb306cdd7be38f1b2985c7c8bd')
 OR NOT EXISTS(select 1 from pg_proc where oid=to_regprocedure('kx_fed_event_transfer_private.active_account(uuid)') and md5(prosrc)='732a695181dfcaadc5b007986890eae3')
 OR to_regprocedure('extensions.gen_random_bytes(integer)') IS NULL
 THEN raise exception 'INTERCLUB_CONTRACT_DRIFT'; END IF;
END $guard$;
create schema kx_interclub_private_20249;
revoke all on schema kx_interclub_private_20249 from public,anon,authenticated,service_role;
create table kx_interclub_private_20249.gate(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_interclub_private_20249.gate values(true,false);
create table kx_interclub_private_20249.events(
 club_id uuid not null,event_id uuid not null,enabled boolean not null default false,
 starts_at timestamptz not null,ends_at timestamptz not null,configured_by uuid not null,updated_at timestamptz not null default now(),invalidated_at timestamptz,
 primary key(club_id,event_id),foreign key(club_id,event_id) references public.eventos_competicion(club_id,id) on delete restrict,check(ends_at>starts_at)
);
create table kx_interclub_private_20249.staff(
 club_id uuid not null,event_id uuid not null,account_id uuid not null,granted_by uuid not null,granted_at timestamptz not null default now(),
 expires_at timestamptz not null,revoked_at timestamptz,
 primary key(club_id,event_id,account_id),foreign key(club_id,event_id) references kx_interclub_private_20249.events(club_id,event_id) on delete restrict
);
create table kx_interclub_private_20249.passes(
 id uuid primary key default gen_random_uuid(),club_id uuid not null,event_id uuid not null,issuer uuid not null,request_id uuid not null,
 kind text not null check(kind in('family','guest','club_guest')),delivery text not null check(delivery in('holder','physical','claim')),
 holder_account uuid,family_link_id uuid,label text not null check(char_length(label) between 1 and 100),status text not null check(status in('pending','issued','revoked')),
 created_at timestamptz not null default now(),expires_at timestamptz not null,revoke_at timestamptz,revoked_by uuid,
 qr_digest bytea unique,claim_digest bytea unique,claim_until timestamptz,revision integer not null default 1,
 foreign key(club_id,event_id) references kx_interclub_private_20249.events(club_id,event_id) on delete restrict,
 unique(club_id,event_id,issuer,request_id),unique(club_id,event_id,id),
 check((kind='family')=(delivery='holder')),check((kind='family')=(family_link_id is not null)),check(delivery<>'physical' or holder_account is null),
 check((status='pending' and delivery='claim' and holder_account is null and claim_digest is not null and claim_until is not null and qr_digest is null)
 or (status='issued' and qr_digest is not null and claim_digest is null and claim_until is null and (delivery='physical' or holder_account is not null))
 or (status='revoked' and revoke_at is not null and revoked_by is not null and qr_digest is null and claim_digest is null and claim_until is null))
);
create unique index interclub_one_live_holder on kx_interclub_private_20249.passes(club_id,event_id,holder_account) where holder_account is not null and status='issued';
create index interclub_pass_holder on kx_interclub_private_20249.passes(holder_account,created_at desc);
create table kx_interclub_private_20249.checkins(
 club_id uuid not null,event_id uuid not null,pass_id uuid not null,checked_at timestamptz not null default now(),actor uuid not null,request_id uuid not null,
 primary key(club_id,event_id,pass_id),unique(club_id,event_id,actor,request_id),
 foreign key(club_id,event_id,pass_id) references kx_interclub_private_20249.passes(club_id,event_id,id) on delete restrict
);
create table kx_interclub_private_20249.audit(
 id uuid primary key default gen_random_uuid(),club_id uuid not null,event_id uuid not null,actor uuid not null,operation text not null,
 reference_id uuid,created_at timestamptz not null default now()
);
-- Private, bounded rate state: no token, name, request contents, or public visibility.
create table kx_interclub_private_20249.rate_windows(
 actor_id uuid not null,scope_id uuid not null,action text not null check(action in('claim','checkin')),
 window_start timestamptz not null,attempts smallint not null check(attempts between 1 and 60),
 primary key(actor_id,scope_id,action)
);
create index interclub_rate_expiry on kx_interclub_private_20249.rate_windows(window_start);
alter table kx_interclub_private_20249.rate_windows enable row level security;
alter table kx_interclub_private_20249.gate enable row level security;
alter table kx_interclub_private_20249.events enable row level security;
alter table kx_interclub_private_20249.staff enable row level security;
alter table kx_interclub_private_20249.passes enable row level security;
alter table kx_interclub_private_20249.checkins enable row level security;
alter table kx_interclub_private_20249.audit enable row level security;
revoke all on all tables in schema kx_interclub_private_20249 from public,anon,authenticated,service_role;
create function kx_interclub_private_20249.live() returns boolean language sql stable set search_path='' as $$
 select coalesce(auth.uid() is not null and kx_event_publication_private.session_live() and kx_event_information_private.adult(auth.uid()),false);
$$;
create function kx_interclub_private_20249.enabled() returns boolean language sql stable set search_path='' as $$
 select coalesce((select enabled from kx_interclub_private_20249.gate where singleton),false);
$$;
-- Every RPC mutation takes a shared row lock before touching events, passes or counters.
-- An operator UPDATE of the singleton waits for earlier mutations, then subsequent ones fail closed.
create function kx_interclub_private_20249.mutation_gate() returns boolean language plpgsql volatile set search_path='' as $$
declare enabled_now boolean;begin
 select enabled into enabled_now from kx_interclub_private_20249.gate where singleton for share;
 return coalesce(enabled_now,false);
end $$;
create function kx_interclub_private_20249.rate_attempt(a uuid,e uuid,k text) returns boolean language plpgsql volatile set search_path='' as $$
declare moment timestamptz:=clock_timestamp();lim int;allowed boolean;rate_scope uuid;begin
 if a is null or k not in('claim','checkin') or (k='checkin' and e is null) then return false;end if;
 -- Claim code cannot reveal a scoped event to an unsuccessful claimant. Bucket all claims for the actor.
 rate_scope:=case when k='claim' then '00000000-0000-0000-0000-000000000000'::uuid else e end;
 lim:=case when k='claim' then 10 else 60 end;
 -- Bounded, indexed, opportunistic cleanup; never block unrelated actors on stale rows.
 delete from kx_interclub_private_20249.rate_windows r where r.ctid in(select w.ctid from kx_interclub_private_20249.rate_windows w where w.window_start<moment-interval '1 day' order by w.window_start limit 32 for update skip locked);
 insert into kx_interclub_private_20249.rate_windows as r(actor_id,scope_id,action,window_start,attempts) values(a,rate_scope,k,moment,1)
 on conflict(actor_id,scope_id,action) do update set window_start=case when r.window_start<=moment-interval '60 seconds' then moment else r.window_start end,attempts=case when r.window_start<=moment-interval '60 seconds' then 1 else r.attempts+1 end
 where r.window_start<=moment-interval '60 seconds' or r.attempts<lim;
 allowed:=found;return allowed;
end $$;
create function kx_interclub_private_20249.manager(c uuid,e uuid) returns boolean language sql stable set search_path='' as $$
 select coalesce(kx_interclub_private_20249.live() and exists(select 1 from public.eventos_competicion i
 join public.clubes cl on cl.id=i.club_id and cl.activo
 join public.miembros_club m on m.club_id=c and m.perfil_id=auth.uid() and m.activo
 where i.club_id=c and i.id=e and i.ciclo_estado='activo' and (m.rol::text in ('direccion','secretaria') or coalesce(m.coordinacion,false))),false);
$$;
-- Record automatic invalidation separately from actor-driven revocation. A restored event must not resurrect old credentials.
create function kx_interclub_private_20249.invalidate_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.fecha is distinct from old.fecha or new.hora_inicio is distinct from old.hora_inicio or new.hora_fin is distinct from old.hora_fin or new.ciclo_estado is distinct from old.ciclo_estado or (new.estado is distinct from old.estado and new.estado in('finalizado','cancelado')) then
  update kx_interclub_private_20249.events set enabled=false,invalidated_at=now(),updated_at=now() where club_id=old.club_id and event_id=old.id and enabled;
 end if;return new;
end $$;
create trigger kx_interclub_event_change_20249 after update of fecha,hora_inicio,hora_fin,ciclo_estado,estado on public.eventos_competicion for each row execute function kx_interclub_private_20249.invalidate_event();
create function kx_interclub_private_20249.invalidate_club() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.activo is distinct from old.activo or new.zona_horaria is distinct from old.zona_horaria then
  update kx_interclub_private_20249.events set enabled=false,invalidated_at=now(),updated_at=now() where club_id=old.id and enabled;
 end if;return new;
end $$;
create trigger kx_interclub_club_change_20249 after update of activo,zona_horaria on public.clubes for each row execute function kx_interclub_private_20249.invalidate_club();
create function kx_interclub_private_20249.history_manager(c uuid,e uuid) returns boolean language sql stable set search_path='' as $$
 select coalesce(kx_interclub_private_20249.live() and exists(select 1 from public.eventos_competicion i join public.clubes cl on cl.id=i.club_id and cl.activo join public.miembros_club m on m.club_id=c and m.perfil_id=auth.uid() and m.activo where i.club_id=c and i.id=e and (m.rol::text in ('direccion','secretaria') or coalesce(m.coordinacion,false))),false);
$$;
create function kx_interclub_private_20249.family(c uuid,a uuid) returns boolean language sql stable set search_path='' as $$
 select coalesce(kx_event_information_private.adult(a) and exists(select 1 from public.tutores_socios t
 join public.socios s on s.id=t.socio_id and s.club_id=t.club_id and s.estado='activo' and s.kombax_acceso_estado='activo'
 join public.clubes cl on cl.id=t.club_id and cl.activo
 where t.club_id=c and t.tutor_perfil_id=a),false);
$$;
create function kx_interclub_private_20249.family_link(c uuid,a uuid,p_link uuid) returns boolean language sql stable set search_path='' as $$
 select coalesce(kx_interclub_private_20249.family(c,a) and exists(select 1 from public.tutores_socios t join public.socios s on s.id=t.socio_id and s.club_id=t.club_id and s.estado='activo' and s.kombax_acceso_estado='activo' where t.id=p_link and t.club_id=c and t.tutor_perfil_id=a),false);
$$;
create function kx_interclub_private_20249.window(c uuid,e uuid) returns table(starts_at timestamptz,ends_at timestamptz) language sql stable set search_path='' as $$
 select ((i.fecha+i.hora_inicio) at time zone z.name)-interval '30 minutes',((i.fecha+i.hora_fin) at time zone z.name)
 from public.eventos_competicion i join public.clubes cl on cl.id=i.club_id and cl.activo
 join pg_catalog.pg_timezone_names z on z.name=cl.zona_horaria
 where i.club_id=c and i.id=e and i.ciclo_estado='activo' and i.estado not in ('finalizado','cancelado') and i.hora_inicio is not null and i.hora_fin>i.hora_inicio;
$$;
create function kx_interclub_private_20249.exact(c uuid,e uuid) returns boolean language sql stable set search_path='' as $$
 select kx_interclub_private_20249.enabled() and exists(select 1 from kx_interclub_private_20249.events x
 join kx_interclub_private_20249.window(c,e) w on w.starts_at=x.starts_at and w.ends_at=x.ends_at
 where x.club_id=c and x.event_id=e and x.enabled);
$$;
create function kx_interclub_private_20249.reader(c uuid,e uuid) returns boolean language sql stable set search_path='' as $$
 select coalesce(kx_interclub_private_20249.live() and kx_interclub_private_20249.exact(c,e) and (kx_interclub_private_20249.manager(c,e) or exists(select 1 from kx_interclub_private_20249.staff g join public.miembros_club m on m.club_id=g.club_id and m.perfil_id=g.account_id and m.activo
 where g.club_id=c and g.event_id=e and g.account_id=auth.uid() and g.revoked_at is null and g.expires_at>now() and m.rol::text in('direccion','secretaria','monitor'))),false);
$$;
create function kx_interclub_private_20249.new_token(prefix text) returns text language sql volatile set search_path='' as $$
 select prefix||encode(extensions.gen_random_bytes(32),'hex');
$$;
create function kx_interclub_private_20249.digest_token(token text) returns bytea language sql immutable strict set search_path='' as $$
 select pg_catalog.sha256(pg_catalog.convert_to(token,'UTF8'));
$$;
create function kx_interclub_private_20249.status_row(p kx_interclub_private_20249.passes) returns text language sql stable set search_path='' as $$
 select case when p.status='revoked' then 'revoked' when not kx_interclub_private_20249.exact(p.club_id,p.event_id) or p.expires_at<=now() or (p.holder_account is not null and not kx_event_information_private.adult(p.holder_account)) or (p.kind='family' and not kx_interclub_private_20249.family_link(p.club_id,p.holder_account,p.family_link_id)) then 'expired'
 when p.status='pending' and p.claim_until<=now() then 'expired' when p.status='pending' then 'pending'
 when exists(select 1 from kx_interclub_private_20249.checkins t where t.club_id=p.club_id and t.event_id=p.event_id and t.pass_id=p.id) then 'used' else 'valid' end;
$$;
create function kx_interclub_private_20249.project(p kx_interclub_private_20249.passes) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',p.id,'club_id',p.club_id,'event_id',p.event_id,'kind',p.kind,'delivery',p.delivery,'label',p.label,'status',kx_interclub_private_20249.status_row(p),'revision',p.revision,'expires_at',p.expires_at,'checked_in',exists(select 1 from kx_interclub_private_20249.checkins t where t.club_id=p.club_id and t.event_id=p.event_id and t.pass_id=p.id),'event_name',i.nombre,'event_date',i.fecha)
 from public.eventos_competicion i where i.id=p.event_id and i.club_id=p.club_id;
$$;
create function kx_interclub_private_20249.log(c uuid,e uuid,op text,r uuid) returns void language sql set search_path='' as $$
 insert into kx_interclub_private_20249.audit(club_id,event_id,actor,operation,reference_id) values(c,e,auth.uid(),op,r);
$$;
create function public.app_kx_interclub_status_20249(p_club uuid,p_event uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m boolean:=kx_interclub_private_20249.manager(p_club,p_event);r boolean:=kx_interclub_private_20249.reader(p_club,p_event);x kx_interclub_private_20249.events;begin
 if not kx_interclub_private_20249.enabled() or (not m and not r) then return jsonb_build_object('available',false,'protected_history',case when kx_interclub_private_20249.history_manager(p_club,p_event) then exists(select 1 from kx_interclub_private_20249.events y where y.club_id=p_club and y.event_id=p_event) else false end);end if;
 select * into x from kx_interclub_private_20249.events where club_id=p_club and event_id=p_event;
 return jsonb_build_object('available',true,'club_id',p_club,'event_id',p_event,'can_manage',m,'can_read',r,'enabled',kx_interclub_private_20249.exact(p_club,p_event),'starts_at',x.starts_at,'ends_at',x.ends_at,
 'window_ready',exists(select 1 from kx_interclub_private_20249.window(p_club,p_event)), 'needs_reset',x.invalidated_at is not null, 'protected_history',x.event_id is not null,
 'checked_in',(select count(*) from kx_interclub_private_20249.checkins t where t.club_id=p_club and t.event_id=p_event));
end $$;
create function public.app_kx_interclub_list_20249(p_club uuid,p_event uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_interclub_private_20249.enabled() or not kx_interclub_private_20249.manager(p_club,p_event) then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 return jsonb_build_object('club_id',p_club,'event_id',p_event,'rows',coalesce((select jsonb_agg(kx_interclub_private_20249.project(p) order by p.created_at desc,p.id) from (select * from kx_interclub_private_20249.passes where club_id=p_club and event_id=p_event order by created_at desc,id limit 500) p),'[]'));
end $$;
create function public.app_kx_interclub_options_20249(p_club uuid,p_event uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_interclub_private_20249.manager(p_club,p_event) or not kx_interclub_private_20249.exact(p_club,p_event) then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 return jsonb_build_object('club_id',p_club,'event_id',p_event,
 'families',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'label',x.label) order by x.label,x.id) from (select distinct p.id,left(concat_ws(' ',p.nombre,p.apellidos),100) label from public.tutores_socios t join public.perfiles p on p.id=t.tutor_perfil_id where t.club_id=p_club and kx_interclub_private_20249.family(p_club,p.id) order by label,p.id limit 250) x),'[]'),
 'staff',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'label',x.label,'granted',x.granted) order by x.label,x.id) from (select distinct p.id,left(concat_ws(' ',p.nombre,p.apellidos),100) label,exists(select 1 from kx_interclub_private_20249.staff g where g.club_id=p_club and g.event_id=p_event and g.account_id=p.id and g.revoked_at is null and g.expires_at>now()) granted from public.miembros_club m join public.perfiles p on p.id=m.perfil_id where m.club_id=p_club and m.activo and m.rol::text in ('direccion','secretaria','monitor') and kx_event_information_private.adult(p.id) order by label,p.id limit 250) x),'[]'));
end $$;
create function public.app_kx_interclub_configure_20249(p_club uuid,p_event uuid,p_enable boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare w record;begin
 if not kx_interclub_private_20249.live() or not kx_interclub_private_20249.mutation_gate() then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 perform 1 from public.eventos_competicion i where i.club_id=p_club and i.id=p_event for update;
 if not found or p_enable is null or not kx_interclub_private_20249.enabled() or not kx_interclub_private_20249.manager(p_club,p_event) then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 if not p_enable then update kx_interclub_private_20249.events set enabled=false,invalidated_at=null,updated_at=now(),configured_by=auth.uid() where club_id=p_club and event_id=p_event;
 update kx_interclub_private_20249.passes set status='revoked',revoke_at=now(),revoked_by=auth.uid(),qr_digest=null,claim_digest=null,claim_until=null,revision=revision+1 where club_id=p_club and event_id=p_event and status<>'revoked';
 update kx_interclub_private_20249.staff set revoked_at=coalesce(revoked_at,now()) where club_id=p_club and event_id=p_event;
 else
 select * into w from kx_interclub_private_20249.window(p_club,p_event);
 if not found or w.ends_at<=now() then raise exception 'INTERCLUB_WINDOW_REQUIRED';end if;
 if exists(select 1 from kx_interclub_private_20249.events x where x.club_id=p_club and x.event_id=p_event and x.invalidated_at is not null) then raise exception 'INTERCLUB_RESET_REQUIRED';end if;
 if exists(select 1 from kx_interclub_private_20249.events x where x.club_id=p_club and x.event_id=p_event and (x.starts_at<>w.starts_at or x.ends_at<>w.ends_at)) and exists(select 1 from kx_interclub_private_20249.passes p where p.club_id=p_club and p.event_id=p_event and p.status in('pending','issued')) then raise exception 'INTERCLUB_WINDOW_CHANGED';end if;
 insert into kx_interclub_private_20249.events(club_id,event_id,enabled,starts_at,ends_at,configured_by) values(p_club,p_event,true,w.starts_at,w.ends_at,auth.uid())
 on conflict(club_id,event_id) do update set enabled=true,starts_at=excluded.starts_at,ends_at=excluded.ends_at,configured_by=auth.uid(),updated_at=now();
 end if;
 perform kx_interclub_private_20249.log(p_club,p_event,case when p_enable then 'enable' else 'disable' end,p_event);
 return public.app_kx_interclub_status_20249(p_club,p_event);
end $$;
create function public.app_kx_interclub_staff_20249(p_club uuid,p_event uuid,p_account uuid,p_grant boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare x kx_interclub_private_20249.events;begin
 if not kx_interclub_private_20249.live() or not kx_interclub_private_20249.mutation_gate() then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 perform 1 from public.eventos_competicion i where i.club_id=p_club and i.id=p_event for update;
 if not found or p_grant is null or not kx_interclub_private_20249.manager(p_club,p_event) or not kx_interclub_private_20249.exact(p_club,p_event) then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 select * into x from kx_interclub_private_20249.events where club_id=p_club and event_id=p_event;
 if p_grant then
 if not kx_event_information_private.adult(p_account) or not exists(select 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=p_account and m.activo and m.rol::text in('direccion','secretaria','monitor')) then raise exception 'INTERCLUB_STAFF_DENIED';end if;
 insert into kx_interclub_private_20249.staff(club_id,event_id,account_id,granted_by,expires_at) values(p_club,p_event,p_account,auth.uid(),x.ends_at)
 on conflict(club_id,event_id,account_id) do update set granted_by=auth.uid(),granted_at=now(),expires_at=x.ends_at,revoked_at=null;
 else update kx_interclub_private_20249.staff set revoked_at=coalesce(revoked_at,now()) where club_id=p_club and event_id=p_event and account_id=p_account;end if;
 perform kx_interclub_private_20249.log(p_club,p_event,case when p_grant then 'staff_grant' else 'staff_revoke' end,p_account);
 return jsonb_build_object('ok',true,'club_id',p_club,'event_id',p_event,'granted',p_grant);
end $$;
create function public.app_kx_interclub_issue_20249(p_club uuid,p_event uuid,p_kind text,p_delivery text,p_holder uuid,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare x kx_interclub_private_20249.events;v kx_interclub_private_20249.passes;t text;l text;link_id uuid;begin
 if not kx_interclub_private_20249.live() or not kx_interclub_private_20249.mutation_gate() then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 perform 1 from public.eventos_competicion i where i.club_id=p_club and i.id=p_event for update;
 if not found or p_request is null or not kx_interclub_private_20249.manager(p_club,p_event) or not kx_interclub_private_20249.exact(p_club,p_event) then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 select * into x from kx_interclub_private_20249.events where club_id=p_club and event_id=p_event;
 if x.ends_at<=now() or p_kind is null or p_delivery is null or p_kind not in('family','guest','club_guest') or p_delivery not in('holder','physical','claim') or (p_kind='family')<>(p_delivery='holder') or (p_kind='club_guest' and p_delivery<>'claim') or (p_delivery='holder')<>(p_holder is not null) then raise exception 'INTERCLUB_INVALID';end if;
 if p_kind='family' and not kx_interclub_private_20249.family(p_club,p_holder) then raise exception 'INTERCLUB_FAMILY_DENIED';end if;
 select * into v from kx_interclub_private_20249.passes where club_id=p_club and event_id=p_event and issuer=auth.uid() and request_id=p_request;
 if found then
 if v.kind<>p_kind or v.delivery<>p_delivery or (p_delivery='holder' and v.holder_account is distinct from p_holder) then raise exception 'INTERCLUB_REQUEST_CONFLICT';end if;
 return kx_interclub_private_20249.project(v)||jsonb_build_object('ok',true,'replayed',true);
 end if;
 if (select count(*) from kx_interclub_private_20249.passes where club_id=p_club and event_id=p_event)>=500 then raise exception 'INTERCLUB_LIMIT';end if;
 if p_kind='family' then select t.id into link_id from public.tutores_socios t join public.socios a on a.id=t.socio_id and a.club_id=t.club_id where t.club_id=p_club and t.tutor_perfil_id=p_holder and a.estado='activo' and a.kombax_acceso_estado='activo' order by t.id limit 1; if link_id is null then raise exception 'INTERCLUB_FAMILY_DENIED';end if;
 select left(trim(concat_ws(' ',nombre,apellidos)),100) into l from public.perfiles where id=p_holder; l:=coalesce(nullif(l,''),'Familiar');
 else l:=case when p_kind='club_guest' then 'Representante invitado' else 'Invitado' end;end if;
 t:=kx_interclub_private_20249.new_token(case when p_delivery='claim' then 'KXICLAIM1:' else 'KXIC1:' end);
 insert into kx_interclub_private_20249.passes(club_id,event_id,issuer,request_id,kind,delivery,holder_account,family_link_id,label,status,expires_at,qr_digest,claim_digest,claim_until)
 values(p_club,p_event,auth.uid(),p_request,p_kind,p_delivery,p_holder,link_id,l,case when p_delivery='claim' then 'pending' else 'issued' end,x.ends_at,
 case when p_delivery<>'claim' then kx_interclub_private_20249.digest_token(t) end,case when p_delivery='claim' then kx_interclub_private_20249.digest_token(t) end,case when p_delivery='claim' then least(x.ends_at,now()+interval '24 hours') end) returning * into v;
 perform kx_interclub_private_20249.log(p_club,p_event,'issue',v.id);
 return kx_interclub_private_20249.project(v)||jsonb_build_object('ok',true,'replayed',false,case when p_delivery='claim' then 'claim_code' else 'qr' end,t);
end $$;
create function public.app_kx_interclub_claim_20249(p_claim text) returns jsonb language plpgsql security definer set search_path='' as $$
declare v kx_interclub_private_20249.passes;t text;begin
 if not kx_interclub_private_20249.live() or not kx_interclub_private_20249.mutation_gate() then return jsonb_build_object('ok',false);end if;
 if not kx_interclub_private_20249.rate_attempt(auth.uid(),null,'claim') or p_claim is null or length(p_claim)<>74 or p_claim !~ '^KXICLAIM1:[a-f0-9]{64}$' then return jsonb_build_object('ok',false);end if;
 select * into v from kx_interclub_private_20249.passes where claim_digest=kx_interclub_private_20249.digest_token(p_claim) and status='pending';
 if not found then return jsonb_build_object('ok',false);end if;
 perform 1 from public.eventos_competicion where club_id=v.club_id and id=v.event_id for update;
 if not found then return jsonb_build_object('ok',false);end if;
 select * into v from kx_interclub_private_20249.passes where id=v.id and claim_digest=kx_interclub_private_20249.digest_token(p_claim) and status='pending' for update;
 if not found or kx_interclub_private_20249.status_row(v)<>'pending' or not kx_interclub_private_20249.live() or v.issuer=auth.uid() or exists(select 1 from kx_interclub_private_20249.passes p where p.club_id=v.club_id and p.event_id=v.event_id and p.holder_account=auth.uid() and p.status='issued') then return jsonb_build_object('ok',false);end if;
 t:=kx_interclub_private_20249.new_token('KXIC1:');
 update kx_interclub_private_20249.passes set holder_account=auth.uid(),status='issued',claim_digest=null,claim_until=null,qr_digest=kx_interclub_private_20249.digest_token(t),revision=revision+1 where id=v.id returning * into v;
 perform kx_interclub_private_20249.log(v.club_id,v.event_id,'claim',v.id);
 return kx_interclub_private_20249.project(v)||jsonb_build_object('ok',true,'qr',t);
end $$;
create function public.app_kx_interclub_holder_20249() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_interclub_private_20249.enabled() or not kx_interclub_private_20249.live() then return jsonb_build_object('available',false,'rows','[]'::jsonb);end if;
 return jsonb_build_object('available',true,'rows',coalesce((select jsonb_agg(kx_interclub_private_20249.project(p) order by p.created_at desc,p.id) from (select * from kx_interclub_private_20249.passes where holder_account=auth.uid() and status in('issued','revoked') order by created_at desc,id limit 100) p),'[]'));
end $$;
create function public.app_kx_interclub_rotate_20249(p_club uuid,p_event uuid,p_pass uuid,p_expected_revision integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare v kx_interclub_private_20249.passes;t text;begin
 if not kx_interclub_private_20249.live() or not kx_interclub_private_20249.mutation_gate() then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 perform 1 from public.eventos_competicion where club_id=p_club and id=p_event for update;
 if not found or not kx_interclub_private_20249.enabled() or not kx_interclub_private_20249.live() then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 select * into v from kx_interclub_private_20249.passes where club_id=p_club and event_id=p_event and id=p_pass for update;
 if not found or (v.holder_account is distinct from auth.uid() and not kx_interclub_private_20249.manager(p_club,p_event)) or p_expected_revision is distinct from v.revision or kx_interclub_private_20249.status_row(v) not in('valid','pending') then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 if v.status='pending' and not kx_interclub_private_20249.manager(p_club,p_event) then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 t:=kx_interclub_private_20249.new_token(case when v.status='pending' then 'KXICLAIM1:' else 'KXIC1:' end);
 update kx_interclub_private_20249.passes set qr_digest=case when status='issued' then kx_interclub_private_20249.digest_token(t) end,
 claim_digest=case when status='pending' then kx_interclub_private_20249.digest_token(t) end,claim_until=case when status='pending' then least(expires_at,now()+interval '24 hours') end,revision=revision+1 where id=v.id returning * into v;
 perform kx_interclub_private_20249.log(p_club,p_event,'rotate',v.id);
 return kx_interclub_private_20249.project(v)||jsonb_build_object('ok',true,case when v.status='pending' then 'claim_code' else 'qr' end,t);
end $$;
create function public.app_kx_interclub_revoke_20249(p_club uuid,p_event uuid,p_pass uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v kx_interclub_private_20249.passes;begin
 if not kx_interclub_private_20249.live() or not kx_interclub_private_20249.mutation_gate() then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 perform 1 from public.eventos_competicion where club_id=p_club and id=p_event for update;
 if not found or not kx_interclub_private_20249.enabled() or not kx_interclub_private_20249.manager(p_club,p_event) then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 select * into v from kx_interclub_private_20249.passes where club_id=p_club and event_id=p_event and id=p_pass for update;
 if not found then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 if v.status<>'revoked' then update kx_interclub_private_20249.passes set status='revoked',revoke_at=now(),revoked_by=auth.uid(),qr_digest=null,claim_digest=null,claim_until=null,revision=revision+1 where id=v.id returning * into v;
 perform kx_interclub_private_20249.log(p_club,p_event,'revoke',v.id);end if;
 return kx_interclub_private_20249.project(v)||jsonb_build_object('ok',true);
end $$;
create function public.app_kx_interclub_checkin_20249(p_club uuid,p_event uuid,p_qr text,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v kx_interclub_private_20249.passes;x kx_interclub_private_20249.events;prev kx_interclub_private_20249.checkins;outcome text;begin
 if not kx_interclub_private_20249.reader(p_club,p_event) or not kx_interclub_private_20249.mutation_gate() then raise exception 'INTERCLUB_DENIED' using errcode='42501';end if;
 if not kx_interclub_private_20249.rate_attempt(auth.uid(),p_event,'checkin') then return jsonb_build_object('outcome','unconfirmed','event_id',p_event);end if;
 perform 1 from public.eventos_competicion i where i.club_id=p_club and i.id=p_event for update;
 if not found or not kx_interclub_private_20249.reader(p_club,p_event) then return jsonb_build_object('outcome','unconfirmed','event_id',p_event);end if;
 if p_request is null or p_qr is null or length(p_qr)<>70 or p_qr !~ '^KXIC1:[a-f0-9]{64}$' then return jsonb_build_object('outcome','invalid','event_id',p_event);end if;
 select * into x from kx_interclub_private_20249.events where club_id=p_club and event_id=p_event;
 if now()<x.starts_at or now()>=x.ends_at or not exists(select 1 from public.eventos_competicion i where i.club_id=p_club and i.id=p_event and i.estado in('abierto','cerrado')) then return jsonb_build_object('outcome','invalid','event_id',p_event);end if;
 select * into v from kx_interclub_private_20249.passes p where p.club_id=p_club and p.event_id=p_event and p.qr_digest=kx_interclub_private_20249.digest_token(p_qr) for update;
 if not found or kx_interclub_private_20249.status_row(v) not in('valid','used') then return jsonb_build_object('outcome','invalid','event_id',p_event);end if;
 select * into prev from kx_interclub_private_20249.checkins where club_id=p_club and event_id=p_event and actor=auth.uid() and request_id=p_request;
 if found and prev.pass_id<>v.id then return jsonb_build_object('outcome','invalid','event_id',p_event);end if;
 insert into kx_interclub_private_20249.checkins(club_id,event_id,pass_id,actor,request_id) values(p_club,p_event,v.id,auth.uid(),p_request) on conflict do nothing;
 outcome:=case when found then 'valid' else 'already_used' end;
 if outcome='valid' then perform kx_interclub_private_20249.log(p_club,p_event,'checkin',v.id);end if;
 return jsonb_build_object('outcome',outcome,'club_id',p_club,'event_id',p_event,'kind',v.kind,'checked_in',(select count(*) from kx_interclub_private_20249.checkins t where t.club_id=p_club and t.event_id=p_event));
end $$;
revoke all on all functions in schema kx_interclub_private_20249 from public,anon,authenticated,service_role;
DO $acl$
DECLARE f record;BEGIN
 FOR f IN select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'app_kx_interclub_%_20249' LOOP
 EXECUTE format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);
 EXECUTE format('grant execute on function %s to authenticated',f.signature);
 END LOOP;
END $acl$;
COMMIT;
