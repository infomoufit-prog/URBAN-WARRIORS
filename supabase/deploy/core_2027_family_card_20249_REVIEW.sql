-- REVIEW ONLY: separate private permanent family card. Gate remains OFF; no data backfill.
begin;
create schema if not exists kx_family_card_private;
revoke all on schema kx_family_card_private from public,anon,authenticated,service_role;
create table if not exists kx_family_card_private.config(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_family_card_private.config(singleton,enabled) values(true,false) on conflict do nothing;
create table if not exists kx_family_card_private.cards(
 club_id uuid not null,tutor_id uuid not null,anchor_id uuid not null,revision integer not null check(revision>0),
 card_id uuid not null unique default gen_random_uuid(),issued_at timestamptz not null default now(),issued_by uuid not null,
 revoked_at timestamptz,print_digest bytea unique,primary key(club_id,tutor_id));
create table if not exists kx_family_card_private.presentations(card_id uuid primary key,revision integer not null,digest bytea not null unique,expires_at timestamptz not null);
create table if not exists kx_family_card_private.audit(id uuid primary key default gen_random_uuid(),club_id uuid not null,tutor_id uuid not null,revision integer not null,operation text not null check(operation in ('issued','revoked')),actor uuid,at timestamptz not null default now());
create index if not exists family_card_active_anchor_idx on kx_family_card_private.cards(anchor_id) where revoked_at is null;
create index if not exists family_card_active_tutor_idx on kx_family_card_private.cards(tutor_id) where revoked_at is null;
alter table kx_family_card_private.audit enable row level security;
alter table kx_family_card_private.config enable row level security;
alter table kx_family_card_private.cards enable row level security;
alter table kx_family_card_private.presentations enable row level security;
revoke all on all tables in schema kx_family_card_private from public,anon,authenticated,service_role;
create or replace function kx_family_card_private.enabled() returns boolean language sql stable security definer set search_path='' as $$select coalesce((select enabled from kx_family_card_private.config where singleton),false)$$;
create or replace function kx_family_card_private.require_live() returns void language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_family_card_private.enabled() or not kx_club_card_private.session_valid() then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
end $$;
-- Serializes privileged operations against emergency disable. Keep config changes isolated.
create or replace function kx_family_card_private.lock_enabled() returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform 1 from kx_family_card_private.config where singleton and enabled for share;
 return found;
end $$;
create or replace function kx_family_card_private.require_live_write() returns void language plpgsql security definer set search_path='' as $$
begin
 if not kx_family_card_private.lock_enabled() then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
 perform kx_club_card_private.require_live_write(false);
end $$;
-- Portal requires an approved active roster link AND active familia role AND adult verified account.
create or replace function kx_family_card_private.anchor_current(p_club uuid,p_tutor uuid,p_anchor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select kx_club_card_private.adult_account(p_tutor) and exists(select from public.clubes where id=p_club and activo)
 and exists(select from public.miembros_club m where m.club_id=p_club and m.perfil_id=p_tutor and m.rol::text='familia' and m.activo)
 and exists(select from public.tutores_socios t where t.id=p_anchor and t.club_id=p_club and t.tutor_perfil_id=p_tutor and kx_club_card_private.member_valid(t.club_id,t.socio_id))
$$;
create or replace function kx_family_card_private.anchor(p_club uuid,p_tutor uuid) returns uuid language sql stable security definer set search_path='' as $$
 select t.id from public.tutores_socios t where t.club_id=p_club and t.tutor_perfil_id=p_tutor and kx_family_card_private.anchor_current(p_club,p_tutor,t.id) order by t.id limit 1
$$;
create or replace function kx_family_card_private.current_card(c kx_family_card_private.cards) returns boolean language sql stable security definer set search_path='' as $$
 select c.revoked_at is null and kx_family_card_private.anchor_current(c.club_id,c.tutor_id,c.anchor_id)
$$;
create or replace function kx_family_card_private.card_model(c kx_family_card_private.cards) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('club_id',c.club_id,'card_id',c.card_id,'revision',c.revision,'state',case when kx_family_card_private.current_card(c) then 'active' else 'revoked' end,'holder_name',concat_ws(' ',p.nombre,p.apellidos),'club_name',cl.nombre,'print_qr',c.print_digest is not null,'issued_at',c.issued_at)
 from public.perfiles p,public.clubes cl where p.id=c.tutor_id and cl.id=c.club_id
$$;
create or replace function kx_family_card_private.lock_anchor(p_club uuid,p_tutor uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid;s uuid;
begin
 perform kx_club_card_private.lock_active_club(p_club);
 perform 1 from public.kombax_account_private_r117 where perfil_id=p_tutor for share;
 perform 1 from auth.users where id=p_tutor for share;
 perform 1 from public.miembros_club where club_id=p_club and perfil_id=p_tutor and rol::text='familia' and activo for share;
 a:=kx_family_card_private.anchor(p_club,p_tutor);
 if a is null then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
 select socio_id into s from public.tutores_socios where id=a and club_id=p_club and tutor_perfil_id=p_tutor;
 if not found then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
 perform 1 from public.socios where id=s and club_id=p_club for share;
 if not found then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
 perform 1 from public.tutores_socios where id=a and club_id=p_club and socio_id=s and tutor_perfil_id=p_tutor for share;
 if not found then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
 if not kx_family_card_private.anchor_current(p_club,p_tutor,a) then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
 return a;
end $$;
create or replace function public.kx_family_card_list_20249(p_club uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform kx_family_card_private.require_live();
 if not kx_club_card_private.manager(p_club,auth.uid()) then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('tutor_id',t.tutor_perfil_id,'holder_name',concat_ws(' ',p.nombre,p.apellidos),'card',case when c.card_id is not null then kx_family_card_private.card_model(c) else null end) order by p.nombre,p.apellidos,t.tutor_perfil_id) from (select distinct tutor_perfil_id from public.tutores_socios where club_id=p_club) t join public.perfiles p on p.id=t.tutor_perfil_id left join kx_family_card_private.cards c on c.club_id=p_club and c.tutor_id=t.tutor_perfil_id where kx_family_card_private.anchor(p_club,t.tutor_perfil_id) is not null),'[]'::jsonb);
end $$;
create or replace function public.kx_family_card_own_20249(p_club uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c kx_family_card_private.cards;
begin
 perform kx_family_card_private.require_live();
 if kx_family_card_private.anchor(p_club,auth.uid()) is null then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
 select * into c from kx_family_card_private.cards where club_id=p_club and tutor_id=auth.uid();
 if not found then return jsonb_build_object('club_id',p_club,'state','pending');end if;
 return kx_family_card_private.card_model(c);
end $$;
create or replace function public.kx_family_card_issue_20249(p_club uuid,p_tutor uuid,p_revision integer,p_confirm boolean,p_print boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;c kx_family_card_private.cards;v text;
begin
 perform kx_family_card_private.require_live();perform kx_family_card_private.require_live_write();perform kx_club_card_private.lock_manager(p_club,auth.uid());
 if p_confirm is distinct from true or p_revision is null or p_print is null then raise exception 'FAMILY_CARD_CONFIRM';end if;
 a:=kx_family_card_private.lock_anchor(p_club,p_tutor);
 perform pg_advisory_xact_lock(hashtextextended('family-card:'||p_club::text||':'||p_tutor::text,0));
 select * into c from kx_family_card_private.cards where club_id=p_club and tutor_id=p_tutor for update;
 if coalesce(c.revision,0)<>p_revision then raise exception 'FAMILY_CARD_CONFLICT';end if;
 if c.card_id is not null and kx_family_card_private.current_card(c) then return jsonb_build_object('card',kx_family_card_private.card_model(c),'token',null,'existing',true);end if;
 if p_print then v:=kx_club_card_private.new_token();end if;
 insert into kx_family_card_private.cards(club_id,tutor_id,anchor_id,revision,issued_by,print_digest) values(p_club,p_tutor,a,p_revision+1,auth.uid(),case when v is not null then sha256(convert_to(v,'UTF8')) end)
 on conflict(club_id,tutor_id) do update set anchor_id=excluded.anchor_id,revision=excluded.revision,issued_by=excluded.issued_by,issued_at=now(),revoked_at=null,print_digest=excluded.print_digest returning * into c;
 delete from kx_family_card_private.presentations where card_id=c.card_id;
 return jsonb_build_object('card',kx_family_card_private.card_model(c),'token',case when v is not null then 'KX-FAMILY-'||v end,'existing',false);
end $$;
create or replace function public.kx_family_card_revoke_20249(p_club uuid,p_tutor uuid,p_revision integer,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare c kx_family_card_private.cards;
begin
 perform kx_family_card_private.require_live();perform kx_family_card_private.require_live_write();perform kx_club_card_private.lock_manager(p_club,auth.uid());
 if p_confirm is distinct from true or p_revision is null then raise exception 'FAMILY_CARD_CONFIRM';end if;
 perform pg_advisory_xact_lock(hashtextextended('family-card:'||p_club::text||':'||p_tutor::text,0));
 update kx_family_card_private.cards set revoked_at=coalesce(revoked_at,now()),print_digest=null where club_id=p_club and tutor_id=p_tutor and revision=p_revision returning * into c;
 if not found then raise exception 'FAMILY_CARD_CONFLICT';end if;
 delete from kx_family_card_private.presentations where card_id=c.card_id;
 return jsonb_build_object('card',kx_family_card_private.card_model(c));
end $$;
-- A new 5-minute digital presentation replaces the prior digital QR only. Permanent print is independent.
create or replace function public.kx_family_card_present_20249(p_club uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare c kx_family_card_private.cards;v text;e timestamptz:=now()+interval '5 minutes';
begin
 perform kx_family_card_private.require_live();perform kx_family_card_private.require_live_write();
 perform kx_family_card_private.lock_anchor(p_club,auth.uid());
 perform pg_advisory_xact_lock(hashtextextended('family-card:'||p_club::text||':'||auth.uid()::text,0));
 select * into c from kx_family_card_private.cards where club_id=p_club and tutor_id=auth.uid() for update;
 if not found or not kx_family_card_private.current_card(c) then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
 if not kx_club_card_private.rate_allow(p_club,auth.uid()) then raise exception 'FAMILY_CARD_UNAVAILABLE' using errcode='42501';end if;
 v:=kx_club_card_private.new_token();
 insert into kx_family_card_private.presentations values(c.card_id,c.revision,sha256(convert_to(v,'UTF8')),e)
 on conflict(card_id) do update set revision=excluded.revision,digest=excluded.digest,expires_at=excluded.expires_at;
 return jsonb_build_object('card',kx_family_card_private.card_model(c),'token','KX-FAMILY-'||v,'expires_at',e);
end $$;
create or replace function public.kx_family_card_verify_20249(p_club uuid,p_token text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c kx_family_card_private.cards;d bytea;fail jsonb:='{"valid":false}'::jsonb;
begin
 if not kx_family_card_private.enabled() or not kx_club_card_private.session_valid() or not kx_club_card_private.manager(p_club,auth.uid()) then return fail;end if;
 if not kx_family_card_private.lock_enabled() then return fail;end if;
 if p_token is null or p_token!~'^KX-FAMILY-[0-9a-f]{64}$' or not kx_club_card_private.rate_allow(p_club,auth.uid()) then return fail;end if;
 d:=sha256(convert_to(substr(p_token,11),'UTF8'));
 select c1.* into c from kx_family_card_private.cards c1 left join kx_family_card_private.presentations p on p.card_id=c1.card_id and p.revision=c1.revision and p.expires_at>now() where c1.club_id=p_club and (c1.print_digest=d or p.digest=d);
 if not found or not kx_family_card_private.current_card(c) then return fail;end if;
 return jsonb_build_object('valid',true,'card',kx_family_card_private.card_model(c));
end $$;
-- Loss/change of the stored source permanently revokes card, even if a different
-- tutor link still exists. Authorized manager may reissue without a duplicate.
create or replace function kx_family_card_private.source_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
  -- Subtract unrelated fields via a per-table projection; do not revoke on a no-op update.
  if tg_table_name='tutores_socios' then
   if ROW(old.id,old.club_id,old.socio_id,old.tutor_perfil_id) is not distinct from ROW(new.id,new.club_id,new.socio_id,new.tutor_perfil_id) then return null;end if;
  elsif tg_table_name='socios' then
   if ROW(old.id,old.club_id,old.estado,old.kombax_acceso_estado,old.fecha_alta,old.fecha_baja,old.fecha_nacimiento) is not distinct from ROW(new.id,new.club_id,new.estado,new.kombax_acceso_estado,new.fecha_alta,new.fecha_baja,new.fecha_nacimiento) then return null;end if;
  elsif tg_table_name='miembros_club' then
   if ROW(old.club_id,old.perfil_id,old.rol,old.activo) is not distinct from ROW(new.club_id,new.perfil_id,new.rol,new.activo) then return null;end if;
  elsif tg_table_name='clubes' then
   if old.activo is not distinct from new.activo then return null;end if;
  elsif tg_table_name='kombax_account_private_r117' then
   if ROW(old.perfil_id,old.fecha_nacimiento) is not distinct from ROW(new.perfil_id,new.fecha_nacimiento) then return null;end if;
  elsif tg_table_name='users' then
   if ROW(old.deleted_at,old.email_confirmed_at,old.is_anonymous,old.banned_until) is not distinct from ROW(new.deleted_at,new.email_confirmed_at,new.is_anonymous,new.banned_until) then return null;end if;
  end if;
 end if;
 if tg_table_name='tutores_socios' then
  update kx_family_card_private.cards set revoked_at=now(),print_digest=null where anchor_id=old.id and revoked_at is null;
 elsif tg_table_name='socios' then
  update kx_family_card_private.cards c set revoked_at=now(),print_digest=null where revoked_at is null and exists(select from public.tutores_socios t where t.id=c.anchor_id and t.club_id=old.club_id and t.socio_id=old.id);
 elsif tg_table_name='miembros_club' then
  if old.rol::text='familia' and old.activo then update kx_family_card_private.cards set revoked_at=now(),print_digest=null where club_id=old.club_id and tutor_id=old.perfil_id and revoked_at is null;end if;
 elsif tg_table_name='clubes' then update kx_family_card_private.cards set revoked_at=now(),print_digest=null where club_id=old.id and revoked_at is null;
 elsif tg_table_name='kombax_account_private_r117' then update kx_family_card_private.cards set revoked_at=now(),print_digest=null where tutor_id=old.perfil_id and revoked_at is null;
 elsif tg_table_name='users' then update kx_family_card_private.cards set revoked_at=now(),print_digest=null where tutor_id=old.id and revoked_at is null;
 end if;
 return null;
end $$;
create trigger kx_family_card_tutor_20249 after update of id,club_id,socio_id,tutor_perfil_id or delete on public.tutores_socios for each row execute function kx_family_card_private.source_change();
create trigger kx_family_card_member_20249 after update of id,club_id,estado,kombax_acceso_estado,fecha_alta,fecha_baja,fecha_nacimiento or delete on public.socios for each row execute function kx_family_card_private.source_change();
create trigger kx_family_card_role_20249 after update of club_id,perfil_id,rol,activo or delete on public.miembros_club for each row execute function kx_family_card_private.source_change();
create trigger kx_family_card_club_20249 after update of activo or delete on public.clubes for each row execute function kx_family_card_private.source_change();
create trigger kx_family_card_age_20249 after update of perfil_id,fecha_nacimiento or delete on public.kombax_account_private_r117 for each row execute function kx_family_card_private.source_change();
-- Auth table review required before release; no auth metadata or token reads.
create trigger kx_family_card_auth_20249 after update of deleted_at,email_confirmed_at,is_anonymous,banned_until or delete on auth.users for each row execute function kx_family_card_private.source_change();
create or replace function kx_family_card_private.audit_card() returns trigger language plpgsql security definer set search_path='' as $audit$
begin
 if tg_op='INSERT' then insert into kx_family_card_private.audit(club_id,tutor_id,revision,operation,actor) values(new.club_id,new.tutor_id,new.revision,'issued',auth.uid());
 elsif old.revision<>new.revision then insert into kx_family_card_private.audit(club_id,tutor_id,revision,operation,actor) values(new.club_id,new.tutor_id,new.revision,'issued',auth.uid());
 elsif old.revoked_at is null and new.revoked_at is not null then delete from kx_family_card_private.presentations where card_id=new.card_id;insert into kx_family_card_private.audit(club_id,tutor_id,revision,operation,actor) values(new.club_id,new.tutor_id,new.revision,'revoked',auth.uid());end if;
 return null;
end $audit$;
create trigger kx_family_card_audit_20249 after insert or update on kx_family_card_private.cards for each row execute function kx_family_card_private.audit_card();
revoke all on all functions in schema kx_family_card_private from public,anon,authenticated,service_role;
revoke all on function public.kx_family_card_list_20249(uuid),public.kx_family_card_own_20249(uuid),public.kx_family_card_issue_20249(uuid,uuid,integer,boolean,boolean),public.kx_family_card_revoke_20249(uuid,uuid,integer,boolean),public.kx_family_card_present_20249(uuid),public.kx_family_card_verify_20249(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.kx_family_card_list_20249(uuid),public.kx_family_card_own_20249(uuid),public.kx_family_card_issue_20249(uuid,uuid,integer,boolean,boolean),public.kx_family_card_revoke_20249(uuid,uuid,integer,boolean),public.kx_family_card_present_20249(uuid),public.kx_family_card_verify_20249(uuid,text) to authenticated;
commit;
