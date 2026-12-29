-- REVIEW ONLY: separate junior sports record publication foundation. No public RPC or existing directory changes.
-- Do not apply automatically. Production activation requires legal and operational review, exact evidence ingestion and independent UI regression.
begin;
create schema kx_junior_sport_private;
revoke all on schema kx_junior_sport_private from public,anon,authenticated,service_role;
create table kx_junior_sport_private.config(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_junior_sport_private.config values(true,false);
create table kx_junior_sport_private.review (
  account_id uuid primary key references public.perfiles(id) on delete cascade,
  club_id uuid not null references public.clubes(id) on delete cascade,
  socio_id uuid not null unique references public.socios(id) on delete cascade,
  revision bigint not null check(revision>0),
  verified_dob date not null, account_epoch timestamptz not null,
  identity_source uuid not null,
  guardian_id uuid not null references public.perfiles(id) on delete cascade,
  guardian_link uuid not null, guardian_request uuid not null,
  -- Independently reviewed legal representative evidence, not the private club card permission.
  guardian_authority_ref uuid not null, guardian_authority_expires timestamptz not null,
  owner_reviewed_by uuid not null references public.perfiles(id) on delete cascade,
  owner_reviewed_at timestamptz not null, expires_at timestamptz not null,
  -- Consent for the exact revision and public-purpose projection, separate from enrollment.
  holder_assent_at timestamptz, guardian_authorization_at timestamptz,
  policy_version text not null check(policy_version='junior-public-sport-20239-v1'),
  revoked_at timestamptz,
  -- Fixed pseudonym generated without names, dates, club or location identifiers.
  public_alias text not null unique default ('DEMO-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))) check(public_alias~'^DEMO-[0-9A-F]{12}$'),
  discipline text not null check(discipline in ('boxeo','kickboxing','muay-thai','mma','bjj','karate','judo','taekwondo')),
  age_category text not null check(age_category in ('juvenil')),
  registered_results integer not null check(registered_results between 0 and 1000),
  wins integer not null check(wins between 0 and registered_results),
  losses integer not null check(losses between 0 and registered_results),
  draws integer not null check(draws between 0 and registered_results),
  check(wins+losses+draws<=registered_results),
  check(account_id<>guardian_id and owner_reviewed_by not in(account_id,guardian_id)),
  check(expires_at>owner_reviewed_at and expires_at<=owner_reviewed_at+interval '1 year'),
  check(guardian_authority_expires>=expires_at)
);
alter table kx_junior_sport_private.config enable row level security;
alter table kx_junior_sport_private.review enable row level security;
revoke all on all tables in schema kx_junior_sport_private from public,anon,authenticated,service_role;

create function kx_junior_sport_private.current_review(p_account uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(
 select 1 from kx_junior_sport_private.review r
 join public.socios s on s.id=r.socio_id and s.club_id=r.club_id and s.perfil_id=r.account_id
 join public.perfiles_kombax_directos dp on dp.id=r.identity_source and dp.perfil_id=r.account_id
 join public.kombax_account_private_r117 a on a.perfil_id=r.account_id
 where r.account_id=p_account and r.revoked_at is null and r.expires_at>now() and r.guardian_authority_expires>now()
 and exists(select 1 from kx_junior_sport_private.config where singleton and enabled)
 and r.verified_dob<= (kx_club_card_private.today()-interval '16 years')::date and r.verified_dob>(kx_club_card_private.today()-interval '18 years')::date
 and a.fecha_nacimiento=r.verified_dob and a.actualizado_en=r.account_epoch
 and s.fecha_nacimiento=r.verified_dob and dp.fecha_nacimiento_verificada=r.verified_dob and dp.verificacion_estado='verificado' and dp.estado='activo' and dp.moderacion_estado='normal'
 and not exists(select 1 from public.perfiles_kombax_directos x where x.perfil_id=r.account_id and x.estado='activo' and x.fecha_nacimiento_verificada is not null and x.fecha_nacimiento_verificada<>r.verified_dob)
 and kx_club_card_private.member_valid(r.club_id,r.socio_id)
 and kx_club_card_private.account_valid(r.account_id) and kx_club_card_private.account_valid(r.guardian_id)
 and s.kombax_acceso_modo='alumno' and (select count(*) from public.socios x where x.club_id=r.club_id and x.perfil_id=r.account_id and x.estado='activo')=1
 and exists(select 1 from public.miembros_club m where m.club_id=r.club_id and m.perfil_id=r.account_id and m.activo and m.rol::text='alumno')
 and kx_club_card_private.guardian_current(r.guardian_request,r.club_id,r.socio_id,r.guardian_id)
 and kx_club_card_private.guardian_link(r.club_id,r.socio_id,r.guardian_id)=r.guardian_link
 and r.holder_assent_at>=r.owner_reviewed_at and r.holder_assent_at<=now() and r.guardian_authorization_at>=r.owner_reviewed_at and r.guardian_authorization_at<=now()
 )
$$;
-- Intentionally PRIVATE. No public caller and no integration into old adult catalog.
-- Synthetic projection establishes exactly which fields a future, independently reviewed endpoint can expose.
create function kx_junior_sport_private.minimal_projection(p_account uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('alias',r.public_alias,'discipline',r.discipline,'category',r.age_category,'results',r.registered_results,'wins',r.wins,'losses',r.losses,'draws',r.draws,'verified_competition',false)
 from kx_junior_sport_private.review r where r.account_id=p_account and kx_junior_sport_private.current_review(p_account)
$$;
revoke all on all functions in schema kx_junior_sport_private from public,anon,authenticated,service_role;
commit;
