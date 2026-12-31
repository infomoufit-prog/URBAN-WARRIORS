-- REVIEW ONLY: no public API, bytes, upload, storage policy, projection or activation.
begin;
create schema kx_fed_portrait_private;
revoke all on schema kx_fed_portrait_private from public,anon,authenticated,service_role;
create table kx_fed_portrait_private.config(singleton boolean primary key check(singleton),attestation_enabled boolean not null default false,transport_enabled boolean not null default false check(not transport_enabled),public_enabled boolean not null default false check(not public_enabled));
insert into kx_fed_portrait_private.config values(true,false,false,false);
create table kx_fed_portrait_private.grants(
 id uuid primary key default gen_random_uuid(), directory_grant_id uuid not null references kx_fed_directory_private.grants(id), actor_id uuid not null,
 evidence_ref uuid not null unique check(evidence_ref<>'00000000-0000-0000-0000-000000000000'::uuid),
 signed_on date not null,valid_until date not null,notice_version text not null check(notice_version='federation-portrait-document-v1'),
 notice_digest bytea not null,granted_at timestamptz not null default clock_timestamp(),revoked_at timestamptz,
 check(isfinite(signed_on) and isfinite(valid_until) and valid_until between signed_on and (signed_on+interval '1 year')::date));
create unique index kx_fed_portrait_one_scope on kx_fed_portrait_private.grants(directory_grant_id);
create table kx_fed_portrait_private.audit(id uuid primary key default gen_random_uuid(),grant_id uuid not null references kx_fed_portrait_private.grants(id),actor uuid,operation text not null,created_at timestamptz not null default clock_timestamp());
alter table kx_fed_portrait_private.config enable row level security;
alter table kx_fed_portrait_private.grants enable row level security;
alter table kx_fed_portrait_private.audit enable row level security;
revoke all on all tables in schema kx_fed_portrait_private from public,anon,authenticated,service_role;
create function kx_fed_portrait_private.notice() returns text language sql immutable set search_path='' as $$
 select 'Autorizo a esta federación a tratar mi fotografía deportiva que entrego para esta finalidad y a mostrarla en mi ficha deportiva de Descubrir, también sin registro, mientras estén vigentes esta autorización, mi licencia y la delegación de publicación. No autoriza reutilizar una foto privada del club, documentos, datos de contacto ni imágenes de otra finalidad. Puedo retirar este permiso sin afectar a mi licencia ni a la publicación básica.'::text
$$;
create function kx_fed_portrait_private.current_scope(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_fed_portrait_private.grants p join kx_fed_directory_private.grants g on g.id=p.directory_grant_id where p.id=p_id and p.revoked_at is null and p.valid_until>=current_date and p.valid_until<=g.valid_until and kx_fed_directory_private.current_grant(g.id) and kx_fed_directory_private.authority(g.federation_id,p.actor_id))
$$;
-- Future transport must use its own new private path and gate. It cannot consume this predicate alone.
create function kx_fed_portrait_private.attest(p_fed uuid,p_directory uuid,p_reference uuid,p_signed date,p_until date,p_version text,p_confirm boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();g kx_fed_directory_private.grants;p kx_fed_portrait_private.grants;result uuid;
begin
 if not exists(select 1 from kx_fed_portrait_private.config where singleton and attestation_enabled for share) then raise exception 'FED_PORTRAIT_DISABLED';end if;
 if not kx_fed_directory_private.authority(p_fed,u) then raise exception 'NOT_AUTHORIZED';end if;
 select * into g from kx_fed_directory_private.grants where id=p_directory and federation_id=p_fed;
 if not found or g.account_id=u or g.actor_id is distinct from u or not kx_fed_directory_private.current_grant(g.id) then raise exception 'FED_PORTRAIT_DELEGATION_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended(g.competitor_id::text,701));perform pg_advisory_xact_lock(hashtextextended(g.account_id::text,702));
 perform kx_fed_directory_private.lock_scope(g.federation_id,g.competitor_id,g.athlete_id,g.account_id,g.licence_id,u);
 -- Exact existing delegation actor only, so underlying authority revocation is irreversible.
 select * into g from kx_fed_directory_private.grants where id=p_directory and federation_id=p_fed for share;
 if not found or g.actor_id is distinct from u or not kx_fed_directory_private.current_grant(g.id) then raise exception 'FED_PORTRAIT_DELEGATION_REQUIRED';end if;
 if p_confirm is distinct from true or p_version is distinct from 'federation-portrait-document-v1' then raise exception 'FED_PORTRAIT_NOTICE_REQUIRED';end if;
 if p_reference is null or p_reference='00000000-0000-0000-0000-000000000000'::uuid or p_signed is null or not isfinite(p_signed) or p_signed>current_date or p_until is null or not isfinite(p_until) or p_until<current_date or p_until<p_signed or p_until>(p_signed+interval '1 year')::date or p_until>g.valid_until then raise exception 'FED_PORTRAIT_DOCUMENT_REQUIRED';end if;
 if exists(select 1 from kx_fed_directory_private.grants where evidence_ref=p_reference) or exists(select 1 from kx_club_fighter_private.publication_grants where external_reference=p_reference or document_id=p_reference) or exists(select 1 from kx_club_fighter_private.member_portraits_20241 where evidence_ref=p_reference or evidence_doc=p_reference) then raise exception 'FED_PORTRAIT_DOCUMENT_SCOPE_REQUIRED';end if;
 -- A prior withdrawal for this federation/account cannot be bypassed by replacing its licence/grant.
 if exists(select 1 from kx_fed_portrait_private.grants q join kx_fed_directory_private.grants d on d.id=q.directory_grant_id where d.federation_id=p_fed and d.account_id=g.account_id and q.revoked_at is not null) then raise exception 'FED_PORTRAIT_HOLDER_REVIEW_REQUIRED';end if;
 select * into p from kx_fed_portrait_private.grants where directory_grant_id=g.id for update;
 if found then
 if p.actor_id=u and p.evidence_ref=p_reference and p.signed_on=p_signed and p.valid_until=p_until and kx_fed_portrait_private.current_scope(p.id) then return p.id;end if;
 raise exception 'FED_PORTRAIT_HOLDER_REVIEW_REQUIRED';end if;
 insert into kx_fed_portrait_private.grants(directory_grant_id,actor_id,evidence_ref,signed_on,valid_until,notice_version,notice_digest) values(g.id,u,p_reference,p_signed,p_until,p_version,sha256(convert_to(kx_fed_portrait_private.notice(),'UTF8'))) returning id into result;
 insert into kx_fed_portrait_private.audit(grant_id,actor,operation) values(result,u,'scope.document_attested');
 return result;
end$$;
create function kx_fed_portrait_private.revoke(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();g kx_fed_directory_private.grants;
begin
 select d.* into g from kx_fed_directory_private.grants d join kx_fed_portrait_private.grants p on p.directory_grant_id=d.id where p.id=p_id;
 if not found or u is null or not (g.account_id=u or kx_fed_directory_private.authority(g.federation_id,u)) then raise exception 'NOT_AUTHORIZED';end if;
 perform pg_advisory_xact_lock(hashtextextended(g.competitor_id::text,701));perform pg_advisory_xact_lock(hashtextextended(g.account_id::text,702));
 update kx_fed_portrait_private.grants set revoked_at=clock_timestamp() where id=p_id and revoked_at is null;
 if not found then return false;end if;
 insert into kx_fed_portrait_private.audit(grant_id,actor,operation) values(p_id,u,'scope.withdrawn');return true;
end$$;
-- Underlying directory grant changes revoke the portrait once, without affecting its basic grant.
create function kx_fed_portrait_private.directory_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.revoked_at is null and new.revoked_at is not null then
 with revoked as (update kx_fed_portrait_private.grants set revoked_at=clock_timestamp() where directory_grant_id=new.id and revoked_at is null returning id)
 insert into kx_fed_portrait_private.audit(grant_id,actor,operation) select id,auth.uid(),'scope.directory_withdrawal' from revoked;
 end if;return new;
end$$;
create trigger kx_fed_portrait_directory_changed after update of revoked_at on kx_fed_directory_private.grants for each row execute function kx_fed_portrait_private.directory_changed();
revoke all on all functions in schema kx_fed_portrait_private from public,anon,authenticated,service_role;
commit;
