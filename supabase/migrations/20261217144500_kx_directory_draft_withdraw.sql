begin;
-- Draft and revocation only. Existing DOB sources are not independent adult proof.
create table kx_directory.publication_drafts (
 athlete_id uuid primary key references public.kx_sport_athletes_r280(id) on delete restrict,
 owner_account_id uuid not null,
 published_slug text unique references kx_directory.profiles(slug) on delete set null,
 directory_requested boolean not null default false,
 google_requested boolean not null default false,
 matching_requested boolean not null default false,
 updated_at timestamptz not null default statement_timestamp(),
 check (directory_requested or (not google_requested and not matching_requested))
);
alter table kx_directory.publication_drafts enable row level security;
revoke all on kx_directory.publication_drafts from public,anon,authenticated;

-- Independent reviewer marker, stored privately without date of birth or documents.
create table kx_directory.adult_attestations (
 athlete_id uuid primary key references public.kx_sport_athletes_r280(id) on delete restrict,
 owner_account_id uuid not null,
 verified_by uuid not null,
 verified_at timestamptz not null default statement_timestamp(),
 evidence_kind text not null check (evidence_kind in ('independent_identity_review','trusted_age_attestation')),
 revoked_at timestamptz,
 check (verified_by <> owner_account_id),
 check (revoked_at is null or revoked_at >= verified_at)
);
alter table kx_directory.adult_attestations enable row level security;
revoke all on kx_directory.adult_attestations from public,anon,authenticated;
grant usage on schema kx_directory to service_role;
grant select,insert,update on kx_directory.adult_attestations to service_role;

create function public.kx_directory_draft_v1(p_athlete_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare v_owner uuid:=auth.uid(); v_d kx_directory.publication_drafts;
begin
 if v_owner is null or not exists(select 1 from public.kx_sport_athletes_r280 a
   join public.perfiles_kombax_directos c on c.id=a.competitor_id
   where a.id=p_athlete_id and a.account_id=v_owner and c.perfil_id=v_owner and c.tipo='competidor') then
   raise exception 'NOT_AUTHORIZED' using errcode='42501';
 end if;
 select * into v_d from kx_directory.publication_drafts
 where athlete_id=p_athlete_id and owner_account_id=v_owner;
 return jsonb_build_object('directory_requested',coalesce(v_d.directory_requested,false),
 'google_requested',coalesce(v_d.google_requested,false),'matching_requested',coalesce(v_d.matching_requested,false),
 'published',false,'blocker',case when exists(select 1 from kx_directory.adult_attestations a where a.athlete_id=p_athlete_id and a.owner_account_id=v_owner and a.verified_at<=statement_timestamp() and a.revoked_at is null) then 'PUBLICATION_REVIEW_REQUIRED' else 'INDEPENDENT_ADULT_VERIFICATION_REQUIRED' end);
end $$;

create function public.kx_directory_save_draft_v1(p_athlete_id uuid,p_directory boolean,p_google boolean default false,p_matching boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare v_owner uuid:=auth.uid(); v_slug text;
begin
 if v_owner is null then raise exception 'NOT_AUTHORIZED' using errcode='42501';end if;
 perform 1 from public.kx_sport_athletes_r280 a join public.perfiles_kombax_directos c on c.id=a.competitor_id
 where a.id=p_athlete_id and a.account_id=v_owner and c.perfil_id=v_owner
 and c.tipo='competidor' and (not coalesce(p_directory,false) or c.estado='activo') for update of a,c;
 if not found then raise exception 'NOT_AUTHORIZED' using errcode='42501';end if;
 if p_directory is null or p_google is null or p_matching is null or
  (not p_directory and (p_google or p_matching)) then raise exception 'INVALID_DRAFT_CONSENT' using errcode='22023';end if;
 insert into kx_directory.publication_drafts(athlete_id,owner_account_id,directory_requested,google_requested,matching_requested)
 values (p_athlete_id,v_owner,p_directory,p_google,p_matching)
 on conflict (athlete_id) do update set directory_requested=p_directory,google_requested=p_google,
  matching_requested=p_matching,updated_at=statement_timestamp()
 where publication_drafts.owner_account_id=v_owner returning published_slug into v_slug;
 if not found then raise exception 'NOT_AUTHORIZED' using errcode='42501';end if;
 if v_slug is not null then
  update kx_directory.profiles set
   revoked_at=case when not p_directory then coalesce(revoked_at,statement_timestamp()) else revoked_at end,
   google_opt_in_at=case when not p_google then null else google_opt_in_at end,
   matching_opt_in_at=case when not p_matching then null else matching_opt_in_at end
   where slug=v_slug;
 end if;
 return public.kx_directory_draft_v1(p_athlete_id);
end $$;
create function public.kx_directory_withdraw_v1(p_athlete_id uuid)
returns jsonb language sql security definer set search_path=pg_catalog as $$
 select public.kx_directory_save_draft_v1(p_athlete_id,false,false,false)
$$;
revoke all on function public.kx_directory_draft_v1(uuid), public.kx_directory_save_draft_v1(uuid,boolean,boolean,boolean),
 public.kx_directory_withdraw_v1(uuid) from public,anon,authenticated;
grant execute on function public.kx_directory_draft_v1(uuid), public.kx_directory_save_draft_v1(uuid,boolean,boolean,boolean),
 public.kx_directory_withdraw_v1(uuid) to authenticated;
commit;
