-- Separate member fiche portrait and declared total projection; all gates default OFF.
begin;
create table kx_club_fighter_private.member_portrait_config_20241(singleton boolean primary key check(singleton),private_enabled boolean not null default false,public_enabled boolean not null default false);
insert into kx_club_fighter_private.member_portrait_config_20241 values(true,false,false);
create table kx_club_fighter_private.member_portraits_20241(club_id uuid not null,socio_id uuid not null,account_id uuid,evidence_doc uuid,evidence_ref uuid unique,evidence_date date not null,evidence_until date,actor uuid not null,created_at timestamptz not null default now(),revoked_at timestamptz,revision uuid not null default gen_random_uuid(),jpeg bytea check(jpeg is null or (octet_length(jpeg) between 4 and 131072 and substring(jpeg,1,2)=decode('ffd8','hex') and substring(jpeg,octet_length(jpeg)-1,2)=decode('ffd9','hex'))),primary key(club_id,socio_id),foreign key(club_id,socio_id) references kx_club_fighter_private.member_sport_records(club_id,socio_id) on delete cascade,check((evidence_doc is null)<>(evidence_ref is null)),check(evidence_ref is null or (evidence_until is not null and isfinite(evidence_date) and isfinite(evidence_until) and evidence_until between evidence_date and (evidence_date+interval '1 year')::date)));
create table kx_club_fighter_private.member_public_extras_20241(candidate_id uuid primary key references kx_club_fighter_private.member_sport_transition_candidates(id) on delete cascade,publication_revision bigint not null,record_revision bigint not null,proof_epoch text not null,grant_id uuid not null references kx_club_fighter_private.publication_grants(id),photo_revision uuid,totals boolean not null,actor uuid not null,created_at timestamptz not null default now(),revoked_at timestamptz,check(totals or photo_revision is not null));
alter table kx_club_fighter_private.member_portrait_config_20241 enable row level security;
alter table kx_club_fighter_private.member_portraits_20241 enable row level security;
alter table kx_club_fighter_private.member_public_extras_20241 enable row level security;
revoke all on kx_club_fighter_private.member_portrait_config_20241,kx_club_fighter_private.member_portraits_20241,kx_club_fighter_private.member_public_extras_20241 from public,anon,authenticated,service_role;
create function kx_club_fighter_private.member_portrait_subject_20241(p_club uuid,p_socio uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.socios s join kx_club_fighter_private.member_sport_records r on r.club_id=s.club_id and r.socio_id=s.id join public.clubes c on c.id=s.club_id and c.activo where s.club_id=p_club and s.id=p_socio and s.estado='activo' and s.fecha_nacimiento between (current_date-interval '120 years')::date and (current_date-interval '18 years')::date and r.linked_account is not distinct from s.perfil_id and (s.perfil_id is null or (s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno' and kx_sport_record_private.account_live(s.perfil_id) and exists(select 1 from public.kombax_account_private_r117 a where a.perfil_id=s.perfil_id and a.fecha_nacimiento=s.fecha_nacimiento and a.fecha_nacimiento<=(current_date-interval '18 years')::date) and exists(select 1 from public.miembros_club m where m.club_id=s.club_id and m.perfil_id=s.perfil_id and m.activo and m.rol='alumno') and (select count(*) from public.socios ss where ss.club_id=s.club_id and ss.perfil_id=s.perfil_id)=1 and not exists(select 1 from public.kx_sport_athletes_r280 a where a.account_id=s.perfil_id))))
$$;
create function kx_club_fighter_private.member_portrait_current_20241(p_club uuid,p_socio uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_club_fighter_private.member_portraits_20241 w join public.socios s on s.id=w.socio_id and s.club_id=w.club_id and s.perfil_id is not distinct from w.account_id where w.club_id=p_club and w.socio_id=p_socio and w.revoked_at is null and exists(select 1 from kx_club_fighter_private.member_portrait_config_20241 where singleton and private_enabled) and kx_club_fighter_private.member_portrait_subject_20241(p_club,p_socio) and (w.evidence_doc is not null and kx_club_fighter_private.valid_document(p_club,p_socio,w.evidence_doc,w.evidence_date) or w.evidence_ref is not null and w.evidence_until>=current_date))
$$;
create function public.kx_member_sport_portrait_status_20241(p_club uuid,p_socio uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare w kx_club_fighter_private.member_portraits_20241;enabled boolean;valid boolean;
begin
 if not coalesce(kx_club_fighter_private.member_record_actor(p_club),false) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 -- Existence is scoped to manager's actual club roster, not arbitrary subjects.
 if not exists(select 1 from public.socios s where s.club_id=p_club and s.id=p_socio and s.estado='activo') then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 select private_enabled into enabled from kx_club_fighter_private.member_portrait_config_20241 where singleton;
 select * into w from kx_club_fighter_private.member_portraits_20241 where club_id=p_club and socio_id=p_socio;
 valid:=kx_club_fighter_private.member_portrait_current_20241(p_club,p_socio);
 return jsonb_build_object('enabled',enabled,'public_enabled',exists(select 1 from kx_club_fighter_private.member_portrait_config_20241 where singleton and public_enabled),'member',p_socio,'eligible',enabled and kx_club_fighter_private.member_portrait_subject_20241(p_club,p_socio) and (w.socio_id is null or valid),'attested',valid,'revoked',w.revoked_at is not null,'revision',w.revision,'present',valid and w.jpeg is not null,'stored',w.jpeg is not null,'photo',case when valid and w.jpeg is not null then replace(encode(w.jpeg,'base64'),chr(10),'') end);
end$$;
create function public.kx_member_sport_portrait_attest_20241(p_club uuid,p_socio uuid,p_doc uuid,p_ref uuid,p_signed date,p_until date,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare st jsonb;person public.socios;day date;expiry date;
begin
 st:=public.kx_member_sport_portrait_status_20241(p_club,p_socio);
 if p_confirm is distinct from true or not coalesce((st->>'eligible')::boolean,false) or (p_doc is null)=(p_ref is null) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_socio::text,742));
 select * into person from public.socios where club_id=p_club and id=p_socio for share;
 if not found or person.perfil_id=auth.uid() or not kx_club_fighter_private.member_portrait_subject_20241(p_club,p_socio) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 if p_doc is not null then select fecha_documento into day from public.documentos_socios where id=p_doc for share;if not kx_club_fighter_private.valid_document(p_club,p_socio,p_doc,day) then raise exception 'MEMBER_PORTRAIT_DOCUMENT';end if;
 else day:=p_signed;expiry:=coalesce(p_until,(day+interval '1 year')::date);if p_ref='00000000-0000-0000-0000-000000000000' or day is null or not isfinite(day) or day>current_date or expiry is null or not isfinite(expiry) or expiry<current_date or expiry<day or expiry>(day+interval '1 year')::date then raise exception 'MEMBER_PORTRAIT_DOCUMENT';end if;end if;
 insert into kx_club_fighter_private.member_portraits_20241(club_id,socio_id,account_id,evidence_doc,evidence_ref,evidence_date,evidence_until,actor) values(p_club,p_socio,person.perfil_id,p_doc,p_ref,day,expiry,auth.uid()) on conflict(club_id,socio_id) do nothing;
 return public.kx_member_sport_portrait_status_20241(p_club,p_socio);
end$$;
create function public.kx_member_sport_portrait_save_20241(p_actor uuid,p_session uuid,p_club uuid,p_socio uuid,p_expected_revision uuid,p_jpeg text) returns boolean language plpgsql security definer set search_path='' as $$
declare w kx_club_fighter_private.member_portraits_20241;b bytea;
begin
 if not kx_club_fighter_private.manager(p_club,p_actor) or not kx_sport_record_private.account_live(p_actor) or not kx_directory.web_portrait_session_v1(p_actor,p_session) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_socio::text,742));perform 1 from public.socios where id=p_socio and club_id=p_club for share;if not found then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 perform 1 from auth.sessions where id=p_session and user_id=p_actor and (not_after is null or not_after>statement_timestamp()) for share;if not found then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 perform 1 from public.miembros_club where club_id=p_club and perfil_id=p_actor and activo and rol in ('direccion','secretaria') for share;if not found then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 select * into w from kx_club_fighter_private.member_portraits_20241 where club_id=p_club and socio_id=p_socio for update;
 if not found or w.revision is distinct from p_expected_revision or not kx_club_fighter_private.member_portrait_current_20241(p_club,p_socio) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 if p_jpeg is null or length(p_jpeg)>174764 or p_jpeg!~'^[A-Za-z0-9+/]+={0,2}$' then raise exception 'MEMBER_PORTRAIT_INVALID';end if;b:=decode(p_jpeg,'base64');
 update kx_club_fighter_private.member_portraits_20241 set jpeg=b,revision=gen_random_uuid() where club_id=p_club and socio_id=p_socio;
 return true;
end$$;
create function public.kx_member_sport_portrait_remove_20241(p_club uuid,p_socio uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not kx_event_publication_private.session_live() or not (kx_club_fighter_private.member_record_actor(p_club) or exists(select 1 from kx_club_fighter_private.member_portraits_20241 w where club_id=p_club and socio_id=p_socio and account_id=auth.uid())) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_socio::text,742));update kx_club_fighter_private.member_portraits_20241 set jpeg=null,revoked_at=coalesce(revoked_at,now()),revision=gen_random_uuid() where club_id=p_club and socio_id=p_socio;
 update kx_club_fighter_private.member_public_extras_20241 x set revoked_at=coalesce(x.revoked_at,now()) where exists(select 1 from kx_club_fighter_private.member_sport_transition_candidates c where c.id=x.candidate_id and c.club_id=p_club and c.socio_id=p_socio);
 return true;
end$$;
-- An independently verified age decision must be the same revision, not merely current again after renewal.
create function kx_club_fighter_private.member_extras_proof_epoch_20241(p_candidate uuid) returns text language sql stable security definer set search_path='' as $$
 select case c.evidence_kind when 'sport_document' then (select 'doc:'||d.revision::text from kx_club_fighter_private.sport_doc_age_referrals d where d.account_id=c.account_id and d.grant_id=c.grant_id and d.revoked_at is null) when 'prior_verified_age' then (select 'prior:'||e.revision::text||':'||r.revision::text from kx_club_fighter_private.member_adult_evidence e join kx_club_fighter_private.member_age_reuse_choices r on r.account_id=e.account_id and r.grant_id=e.grant_id where e.account_id=c.account_id and e.grant_id=c.grant_id and e.revoked_at is null and r.revoked_at is null) end from kx_club_fighter_private.member_sport_transition_candidates c where c.id=p_candidate
$$;
-- Explicit public use of photo/totals already covered by same documentary authority. Bind to exact current public record and grant.
create function public.kx_member_sport_public_extras_attest_20241(p_club uuid,p_socio uuid,p_photo boolean,p_totals boolean,p_confirm boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare c kx_club_fighter_private.member_sport_transition_candidates;p kx_club_fighter_private.member_directory_publications;w kx_club_fighter_private.member_portraits_20241;
begin
 if not kx_club_fighter_private.member_record_actor(p_club) or p_confirm is distinct from true or p_photo is null or p_totals is null or not(p_photo or p_totals) or not exists(select 1 from kx_club_fighter_private.member_portrait_config_20241 where singleton and public_enabled) then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_socio::text,742));
 select * into c from kx_club_fighter_private.member_sport_transition_candidates where club_id=p_club and socio_id=p_socio for share;if not found then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 select * into p from kx_club_fighter_private.member_directory_publications where candidate_id=c.id for share;if not found or not exists(select 1 from kx_directory.member_sports_only_20237 d where d.slug=p.slug) then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 select * into w from kx_club_fighter_private.member_portraits_20241 where club_id=p_club and socio_id=p_socio for share;if not found or not kx_club_fighter_private.member_portrait_current_20241(p_club,p_socio) or (p_photo and w.jpeg is null) then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 if exists(select 1 from kx_club_fighter_private.member_public_extras_20241 where candidate_id=c.id and revoked_at is not null) then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 insert into kx_club_fighter_private.member_public_extras_20241(candidate_id,publication_revision,record_revision,proof_epoch,grant_id,photo_revision,totals,actor) values(c.id,p.revision,c.source_revision,kx_club_fighter_private.member_extras_proof_epoch_20241(c.id),c.grant_id,case when p_photo then w.revision end,p_totals,auth.uid()) on conflict(candidate_id) do update set publication_revision=excluded.publication_revision,record_revision=excluded.record_revision,proof_epoch=excluded.proof_epoch,grant_id=excluded.grant_id,photo_revision=excluded.photo_revision,totals=excluded.totals,actor=excluded.actor where kx_club_fighter_private.member_public_extras_20241.revoked_at is null;
 return true;
end$$;
create function public.kx_member_sport_public_extras_revoke_20241(p_club uuid,p_socio uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not kx_event_publication_private.session_live() or not (kx_club_fighter_private.member_record_actor(p_club) or exists(select 1 from kx_club_fighter_private.member_portraits_20241 w where club_id=p_club and socio_id=p_socio and account_id=auth.uid())) then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_socio::text,742));update kx_club_fighter_private.member_public_extras_20241 x set revoked_at=coalesce(x.revoked_at,now()) where exists(select 1 from kx_club_fighter_private.member_sport_transition_candidates c where c.id=x.candidate_id and c.club_id=p_club and c.socio_id=p_socio);return true;
end$$;
-- Holder sees only existence of own stored photo (withdrawal stays available when gate off).
create function public.kx_member_sport_portrait_holder_status_20241(p_club uuid,p_socio uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('stored',exists(select 1 from kx_club_fighter_private.member_portraits_20241 w where w.club_id=p_club and w.socio_id=p_socio and w.account_id=auth.uid() and w.jpeg is not null and w.revoked_at is null),'public_extras',exists(select 1 from kx_club_fighter_private.member_public_extras_20241 x join kx_club_fighter_private.member_sport_transition_candidates c on c.id=x.candidate_id where c.club_id=p_club and c.socio_id=p_socio and c.account_id=auth.uid() and x.revoked_at is null)) where auth.uid() is not null and kx_event_publication_private.session_live() and kx_sport_record_private.account_live(auth.uid())
$$;
-- Query-time proof, exact published revision, no internal identifiers or private portrait exposure in public DTO.
create function public.kx_member_sport_public_extras_20241(p_slug text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('photo',case when x.photo_revision=w.revision and w.jpeg is not null then replace(encode(w.jpeg,'base64'),chr(10),'') end,'totals',case when x.totals then jsonb_build_object('fights',r.fights,'wins',r.wins,'losses',r.losses,'draws',r.draws,'no_contests',r.no_contests,'source','club_declared') end)
 from kx_directory.member_sports_only_20237 d join kx_club_fighter_private.member_directory_publications p on p.slug=d.slug join kx_club_fighter_private.member_public_extras_20241 x on x.candidate_id=p.candidate_id and x.publication_revision=p.revision and x.revoked_at is null join kx_club_fighter_private.member_sport_transition_candidates c on c.id=x.candidate_id and c.grant_id=x.grant_id and c.source_revision=x.record_revision join kx_club_fighter_private.member_sport_records r on r.club_id=c.club_id and r.socio_id=c.socio_id and r.revision=x.record_revision join kx_club_fighter_private.member_portraits_20241 w on w.club_id=r.club_id and w.socio_id=r.socio_id
 where d.slug=p_slug and p_slug~'^km-[a-f0-9]{32}$' and exists(select 1 from kx_club_fighter_private.member_portrait_config_20241 where singleton and public_enabled) and kx_club_fighter_private.member_portrait_current_20241(w.club_id,w.socio_id) and x.proof_epoch=kx_club_fighter_private.member_extras_proof_epoch_20241(c.id)
$$;
-- Withdrawal of public publication or member binding invalidation must never expose an old image through a new linkage.
create function kx_club_fighter_private.member_portrait_subject_changed_20241() returns trigger language plpgsql security definer set search_path='' as $$
begin if new.perfil_id is distinct from old.perfil_id or new.club_id is distinct from old.club_id or new.estado is distinct from old.estado or new.fecha_nacimiento is distinct from old.fecha_nacimiento then update kx_club_fighter_private.member_portraits_20241 set jpeg=null,revoked_at=coalesce(revoked_at,now()),revision=gen_random_uuid() where club_id=old.club_id and socio_id=old.id;end if;return new;end$$;
create trigger kx_member_portrait_subject_20241 after update of perfil_id,club_id,estado,fecha_nacimiento on public.socios for each row execute function kx_club_fighter_private.member_portrait_subject_changed_20241();
create function kx_club_fighter_private.member_portrait_document_changed_20241() returns trigger language plpgsql security definer set search_path='' as $$
begin if tg_op='DELETE' or new.club_id is distinct from old.club_id or new.socio_id is distinct from old.socio_id or new.fecha_documento is distinct from old.fecha_documento or new.estado is distinct from old.estado or new.ciclo_estado is distinct from old.ciclo_estado or new.tipo is distinct from old.tipo then update kx_club_fighter_private.member_portraits_20241 set jpeg=null,revoked_at=coalesce(revoked_at,now()),revision=gen_random_uuid() where evidence_doc=old.id;end if;return coalesce(new,old);end$$;
create trigger kx_member_portrait_document_20241 after update of club_id,socio_id,fecha_documento,estado,ciclo_estado,tipo or delete on public.documentos_socios for each row execute function kx_club_fighter_private.member_portrait_document_changed_20241();
create function kx_club_fighter_private.member_extras_withdrawn_20241() returns trigger language plpgsql security definer set search_path='' as $$
begin if new.revoked_at is not null then update kx_club_fighter_private.member_public_extras_20241 set revoked_at=coalesce(revoked_at,now()) where candidate_id=new.candidate_id;end if;return new;end$$;
create trigger kx_member_extras_withdrawn_20241 after update of revoked_at on kx_club_fighter_private.member_directory_publications for each row execute function kx_club_fighter_private.member_extras_withdrawn_20241();
-- Service-only bounded maintenance; bytea storage has no signed URLs or public bucket.
-- Keep evidence audit metadata, erase pixels on expiry/revocation/invalid subject. Gate being OFF alone is not a purge reason.
create function public.kx_sport_fiche_portrait_cleanup_20241(p_limit integer default 50) returns jsonb language plpgsql security definer set search_path='' as $$
declare n integer:=greatest(1,least(coalesce(p_limit,50),100));a integer;b integer;
begin
 with expired as (select r.grant_id from kx_club_fighter_private.portrait_20241 r where r.jpeg is not null and (r.revoked_at is not null or not kx_club_fighter_private.grant_current(r.grant_id)) order by r.created_at,r.grant_id limit n for update skip locked)
 update kx_club_fighter_private.portrait_20241 r set jpeg=null,revoked_at=coalesce(r.revoked_at,now()),revision=gen_random_uuid() from expired x where r.grant_id=x.grant_id;get diagnostics a=row_count;
 with expired as (select w.club_id,w.socio_id from kx_club_fighter_private.member_portraits_20241 w where w.jpeg is not null and (w.revoked_at is not null or not kx_club_fighter_private.member_portrait_subject_20241(w.club_id,w.socio_id) or not exists(select 1 from public.socios s where s.club_id=w.club_id and s.id=w.socio_id and s.perfil_id is not distinct from w.account_id) or (w.evidence_doc is not null and not kx_club_fighter_private.valid_document(w.club_id,w.socio_id,w.evidence_doc,w.evidence_date)) or (w.evidence_ref is not null and w.evidence_until<current_date)) order by w.created_at,w.club_id,w.socio_id limit n for update skip locked)
 update kx_club_fighter_private.member_portraits_20241 w set jpeg=null,revoked_at=coalesce(w.revoked_at,now()),revision=gen_random_uuid() from expired x where w.club_id=x.club_id and w.socio_id=x.socio_id;get diagnostics b=row_count;
 return jsonb_build_object('club_purged',a,'member_purged',b);
end$$;
revoke all on function public.kx_sport_fiche_portrait_cleanup_20241(integer) from public,anon,authenticated,service_role;
grant execute on function public.kx_sport_fiche_portrait_cleanup_20241(integer) to service_role;
revoke all on function kx_club_fighter_private.member_portrait_subject_20241(uuid,uuid),kx_club_fighter_private.member_portrait_current_20241(uuid,uuid),kx_club_fighter_private.member_portrait_subject_changed_20241(),kx_club_fighter_private.member_extras_withdrawn_20241(),kx_club_fighter_private.member_portrait_document_changed_20241(),kx_club_fighter_private.member_extras_proof_epoch_20241(uuid),public.kx_member_sport_portrait_status_20241(uuid,uuid),public.kx_member_sport_portrait_attest_20241(uuid,uuid,uuid,uuid,date,date,boolean),public.kx_member_sport_portrait_save_20241(uuid,uuid,uuid,uuid,uuid,text),public.kx_member_sport_portrait_remove_20241(uuid,uuid),public.kx_member_sport_public_extras_attest_20241(uuid,uuid,boolean,boolean,boolean),public.kx_member_sport_public_extras_20241(text),public.kx_member_sport_public_extras_revoke_20241(uuid,uuid),public.kx_member_sport_portrait_holder_status_20241(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_member_sport_portrait_status_20241(uuid,uuid),public.kx_member_sport_portrait_attest_20241(uuid,uuid,uuid,uuid,date,date,boolean),public.kx_member_sport_portrait_remove_20241(uuid,uuid),public.kx_member_sport_public_extras_attest_20241(uuid,uuid,boolean,boolean,boolean),public.kx_member_sport_public_extras_revoke_20241(uuid,uuid),public.kx_member_sport_portrait_holder_status_20241(uuid,uuid) to authenticated;
grant execute on function public.kx_member_sport_portrait_save_20241(uuid,uuid,uuid,uuid,uuid,text) to service_role;
grant execute on function public.kx_member_sport_public_extras_20241(text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
