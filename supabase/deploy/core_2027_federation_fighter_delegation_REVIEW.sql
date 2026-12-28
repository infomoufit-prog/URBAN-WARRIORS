-- Candidate only. Explicit federation authority to publish a minimal directory projection
-- of an already-created, holder-visible adult sports card with an exact active licence.
-- No data import, automatic activation, club grant reuse, or portrait sharing.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.kx_directory_search_v1(text,text,text,text,numeric,numeric,text,boolean,text,integer,integer,text,text,text)'::regprocedure) is distinct from 'c106990f4105706056cd8af7ffe285a5'
 or (select md5(prosrc) from pg_proc where oid='public.kx_directory_profile_v2(text)'::regprocedure) is distinct from '9eef0f07149622353b2916f77bc0548d'
 or (select md5(prosrc) from pg_proc where oid='kx_club_fighter_private.create_grant(uuid,uuid,text,text,boolean,uuid,uuid,uuid,date,date)'::regprocedure) is distinct from '7dacc431334d92cc29a8501ca5ae04c6'
 then raise exception 'FED_DIRECTORY_SOURCE_DRIFT';end if;
end$$;
create schema kx_fed_directory_private;
revoke all on schema kx_fed_directory_private from public,anon,authenticated,service_role;
create table kx_fed_directory_private.config(singleton boolean primary key check(singleton),enabled boolean not null default false);
alter table kx_fed_directory_private.config enable row level security;
insert into kx_fed_directory_private.config values(true,false);
create table kx_fed_directory_private.grants(
 id uuid primary key default gen_random_uuid(), federation_id uuid not null, competitor_id uuid not null,
 athlete_id uuid not null, account_id uuid not null, licence_id uuid not null, licence_discipline text not null check(length(btrim(licence_discipline)) between 1 and 80), actor_id uuid not null,
 evidence_ref uuid not null unique check(evidence_ref<>'00000000-0000-0000-0000-000000000000'::uuid),
 signed_on date not null, valid_until date not null, notice_version text not null check(notice_version='federation-directory-document-v1'),
 notice_digest bytea not null, granted_at timestamptz not null default clock_timestamp(), revision integer not null default 1 check(revision>=1),
 revoked_at timestamptz, published_at timestamptz,
 check(actor_id<>account_id),check(isfinite(signed_on) and isfinite(valid_until) and valid_until between signed_on and (signed_on+interval '1 year')::date)
);
create unique index kx_fed_directory_one_active on kx_fed_directory_private.grants(account_id) where revoked_at is null;
create index kx_fed_directory_source on kx_fed_directory_private.grants(federation_id,licence_id) where revoked_at is null;
create table kx_fed_directory_private.audit(id uuid primary key default gen_random_uuid(),grant_id uuid not null references kx_fed_directory_private.grants(id),actor uuid,operation text not null,created_at timestamptz not null default clock_timestamp());
alter table kx_fed_directory_private.grants enable row level security;
alter table kx_fed_directory_private.audit enable row level security;
revoke all on all tables in schema kx_fed_directory_private from public,anon,authenticated,service_role;
alter table kx_directory.self_publication_v1 add column federation_delegation_id uuid references kx_fed_directory_private.grants(id),add column federation_delegated_at timestamptz;
alter table kx_directory.self_publication_v1 add constraint kx_directory_single_delegation check(delegation_id is null or federation_delegation_id is null);
create function kx_fed_directory_private.notice() returns text language sql immutable set search_path='' as $$
 select 'Autorizo a esta federación a publicar en Descubrir, también sin registro, exclusivamente mi nombre deportivo, nivel declarado, disciplina licenciada y peso de categoría opcional, con el nombre público de la federación. No autoriza foto, edad, contacto, historia, resultados, documentos, número de licencia, indexación en Google ni cotejo de rivales. Puedo retirar este permiso sin afectar a mi licencia.'::text
$$;
create function kx_fed_directory_private.active_account(p_actor uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_actor and u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and coalesce(u.banned_until,'-infinity')<=now())
$$;
-- Narrower than the legacy federation administrator function: no global admin or unrelated club bypass.
create function kx_fed_directory_private.authority(p_fed uuid,p_actor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select kx_fed_directory_private.active_account(p_actor) and exists(select 1 from public.perfiles_kombax_directos f
 where f.id=p_fed and kx_fed_directory_private.active_account(f.perfil_id) and f.tipo='federacion' and f.estado='activo' and f.publico and f.moderacion_estado='normal' and f.verificacion_estado='verificado'
 and (f.perfil_id=p_actor or exists(select 1 from public.kombax_federation_team_v200 t join public.kombax_federation_role_capabilities_v200 rc on rc.role_code=t.role_code
 where t.federation_profile_id=f.id and t.perfil_id=p_actor and t.status='active' and t.accepted_at is not null and t.revoked_at is null
 and t.role_code in ('presidencia','secretaria') and rc.capability_key='federation.licenses.approve')))
$$;
create function kx_fed_directory_private.eligible(p_fed uuid,p_competitor uuid,p_athlete uuid,p_account uuid,p_license uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.perfiles_kombax_directos p join public.kx_sport_athletes_r280 a on a.competitor_id=p.id and a.account_id=p.perfil_id
 join public.kombax_account_private_r117 k on k.perfil_id=p.perfil_id join public.kx_sport_licenses_r280 l on l.athlete_id=a.id
 join public.perfiles_kombax_directos f on f.id=l.issuer_id
 where p.id=p_competitor and p.perfil_id=p_account and p.tipo='competidor' and p.estado='activo' and p.publico and p.moderacion_estado='normal'
 and p.verificacion_estado='verificado' and p.fecha_nacimiento_verificada<=current_date-interval '18 years' and k.fecha_nacimiento<=current_date-interval '18 years'
 and a.id=p_athlete and a.visible and a.withdrawn_at is null and a.competition_level in ('amateur','professional')
 and l.id=p_license and l.issuer_id=p_fed and l.kind='competitor' and l.status='verified' and current_date between l.valid_from and l.valid_until
 and length(btrim(l.discipline)) between 1 and 80 and l.discipline !~ '[[:cntrl:]]'
 and f.tipo='federacion' and f.estado='activo' and f.publico and f.moderacion_estado='normal' and f.verificacion_estado='verificado'
 and kx_fed_directory_private.active_account(p_account) and (select count(*) from public.perfiles_kombax_directos q where q.perfil_id=p_account and q.tipo='competidor' and q.estado='activo')=1)
$$;
-- Lock every authority source while creating/updating a grant. A concurrent revocation
-- either completes first (then fails eligibility) or sees the committed grant in its trigger.
create function kx_fed_directory_private.lock_scope(p_fed uuid,p_competitor uuid,p_athlete uuid,p_account uuid,p_license uuid,p_actor uuid) returns void language plpgsql security definer set search_path='' as $$
declare owner_id uuid;
begin
 select perfil_id into owner_id from public.perfiles_kombax_directos where id=p_fed for share;
 perform 1 from public.perfiles_kombax_directos where id=p_competitor for share;
 perform 1 from auth.users where id in (p_account,p_actor,owner_id) order by id for share;
 perform 1 from public.kombax_account_private_r117 where perfil_id=p_account for share;
 perform 1 from public.kx_sport_athletes_r280 where id=p_athlete for share;
 perform 1 from public.kx_sport_licenses_r280 where id=p_license for share;
 if owner_id is distinct from p_actor then
 perform 1 from public.kombax_federation_team_v200 t where t.federation_profile_id=p_fed and t.perfil_id=p_actor for share;
 perform 1 from public.kombax_federation_role_capabilities_v200 rc where rc.role_code in ('presidencia','secretaria') and rc.capability_key='federation.licenses.approve' for share;
 end if;
 if not kx_fed_directory_private.authority(p_fed,p_actor) or not kx_fed_directory_private.eligible(p_fed,p_competitor,p_athlete,p_account,p_license) then raise exception 'FED_DIRECTORY_ELIGIBILITY_REQUIRED';end if;
end$$;
create function kx_fed_directory_private.current_grant(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_fed_directory_private.grants g where g.id=p_id and g.revoked_at is null and g.valid_until>=current_date
 and kx_fed_directory_private.authority(g.federation_id,g.actor_id)
 and exists(select 1 from public.kx_sport_licenses_r280 l where l.id=g.licence_id and l.discipline=g.licence_discipline)
 and kx_fed_directory_private.eligible(g.federation_id,g.competitor_id,g.athlete_id,g.account_id,g.licence_id))
$$;
create function kx_fed_directory_private.revoke(p_id uuid,p_actor uuid,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update kx_fed_directory_private.grants set revoked_at=clock_timestamp(),revision=revision+1 where id=p_id and revoked_at is null;
 if not found then return false;end if;
 insert into kx_fed_directory_private.audit(grant_id,actor,operation) values(p_id,p_actor,p_reason);
 update kx_directory.profiles p set revoked_at=clock_timestamp(),google_opt_in_at=null,matching_opt_in_at=null,matching_regions=array[]::text[]
 from kx_directory.self_publication_v1 s where s.slug=p.slug and s.federation_delegation_id=p_id and p.revoked_at is null;
 return true;
end$$;
create function public.kx_federation_directory_attest_v1(p_fed uuid,p_competitor uuid,p_license uuid,p_reference uuid,p_signed date,p_until date,p_version text,p_confirm boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a public.kx_sport_athletes_r280; l public.kx_sport_licenses_r280; g kx_fed_directory_private.grants; expiry date; result uuid;
begin
 if not exists(select 1 from kx_fed_directory_private.config where singleton and enabled for share) then raise exception 'FED_DIRECTORY_DISABLED';end if;
 if not kx_fed_directory_private.authority(p_fed,u) then raise exception 'NOT_AUTHORIZED';end if;
 if p_confirm is distinct from true or p_version is distinct from 'federation-directory-document-v1' then raise exception 'FED_DIRECTORY_NOTICE_REQUIRED';end if;
 select * into a from public.kx_sport_athletes_r280 where competitor_id=p_competitor;
 if not found or a.account_id=u then raise exception 'NOT_AUTHORIZED';end if;
 perform pg_advisory_xact_lock(hashtextextended(a.competitor_id::text,701));perform pg_advisory_xact_lock(hashtextextended(a.account_id::text,702));
 perform kx_fed_directory_private.lock_scope(p_fed,p_competitor,a.id,a.account_id,p_license,u);
 select * into l from public.kx_sport_licenses_r280 where id=p_license and issuer_id=p_fed and athlete_id=a.id for share;
 if not found or not kx_fed_directory_private.eligible(p_fed,p_competitor,a.id,a.account_id,p_license) then raise exception 'FED_DIRECTORY_ELIGIBILITY_REQUIRED';end if;
 expiry:=coalesce(p_until,least((p_signed+interval '1 year')::date,l.valid_until));
 if p_reference is null or p_reference='00000000-0000-0000-0000-000000000000'::uuid or p_signed is null or not isfinite(p_signed) or p_signed>current_date or expiry is null or not isfinite(expiry)
 or expiry<current_date or expiry<p_signed or expiry>(p_signed+interval '1 year')::date or expiry>l.valid_until then raise exception 'FED_DIRECTORY_DOCUMENT_REQUIRED';end if;
 -- Never override a personal publication, a club grant, or any earlier recorded withdrawal.
 if exists(select 1 from kx_directory.self_publication_v1 where account_id=a.account_id and federation_delegation_id is null)
 or exists(select 1 from kx_club_fighter_private.publication_grants where account_id=a.account_id)
 or exists(select 1 from kx_club_fighter_private.publication_choices where account_id=a.account_id and allowed=false)
 or exists(select 1 from kx_fed_directory_private.grants where account_id=a.account_id and revoked_at is not null)
 then raise exception 'FED_DIRECTORY_HOLDER_REVIEW_REQUIRED';end if;
 select * into g from kx_fed_directory_private.grants where account_id=a.account_id and revoked_at is null for update;
 if found then
 if g.federation_id=p_fed and g.competitor_id=p_competitor and g.licence_id=p_license and g.evidence_ref=p_reference and g.signed_on=p_signed and g.valid_until=expiry and kx_fed_directory_private.current_grant(g.id) then return g.id;end if;
 raise exception 'FED_DIRECTORY_ALREADY_DELEGATED';end if;
 if exists(select 1 from kx_fed_directory_private.grants where evidence_ref=p_reference) then raise exception 'FED_DIRECTORY_DOCUMENT_REQUIRED';end if;
 insert into kx_fed_directory_private.grants(federation_id,competitor_id,athlete_id,account_id,licence_id,licence_discipline,actor_id,evidence_ref,signed_on,valid_until,notice_version,notice_digest)
 values(p_fed,p_competitor,a.id,a.account_id,p_license,l.discipline,u,p_reference,p_signed,expiry,p_version,sha256(convert_to(kx_fed_directory_private.notice(),'UTF8'))) returning id into result;
 insert into kx_fed_directory_private.audit(grant_id,actor,operation) values(result,u,'grant.document_attested');
 return result;
end$$;
create function public.kx_federation_directory_status_v1(p_fed uuid,p_competitor uuid,p_license uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.kx_sport_athletes_r280; g kx_fed_directory_private.grants; l public.kx_sport_licenses_r280;
begin
 if not kx_fed_directory_private.authority(p_fed,auth.uid()) then raise exception 'NOT_AUTHORIZED';end if;
 select * into a from public.kx_sport_athletes_r280 where competitor_id=p_competitor;
 select * into l from public.kx_sport_licenses_r280 where id=p_license and issuer_id=p_fed and athlete_id=a.id;
 if not found or a.account_id=auth.uid() or not kx_fed_directory_private.eligible(p_fed,p_competitor,a.id,a.account_id,p_license) then return jsonb_build_object('eligible',false);end if;
 select * into g from kx_fed_directory_private.grants where federation_id=p_fed and competitor_id=p_competitor and licence_id=p_license and revoked_at is null;
 return jsonb_build_object('eligible',true,'active',coalesce(kx_fed_directory_private.current_grant(g.id),false),'id',g.id,'revision',g.revision,'name',a.display_name,'discipline',l.discipline,'level',a.competition_level,'valid_until',g.valid_until,'published',g.published_at is not null and kx_fed_directory_private.current_grant(g.id),
 'weight',(select c.category_kg from kx_directory.categories c join kx_directory.self_publication_v1 p on p.slug=c.profile_slug where p.federation_delegation_id=g.id order by c.discipline limit 1),
 'reason',case when g.id is not null and not kx_fed_directory_private.current_grant(g.id) then 'holder_review_required'
 when exists(select 1 from kx_directory.self_publication_v1 where account_id=a.account_id and (federation_delegation_id is null or federation_delegation_id is distinct from g.id))
 or exists(select 1 from kx_club_fighter_private.publication_grants where account_id=a.account_id)
 or exists(select 1 from kx_club_fighter_private.publication_choices where account_id=a.account_id and allowed=false)
 or exists(select 1 from kx_fed_directory_private.grants where account_id=a.account_id and revoked_at is not null)
 or exists(select 1 from kx_fed_directory_private.grants where account_id=a.account_id and revoked_at is null and id is distinct from g.id)
 then 'holder_review_required' when g.id is not null then 'ready' else 'document_required' end);
end$$;
create function public.kx_federation_directory_publish_v1(p_fed uuid,p_competitor uuid,p_license uuid,p_grant uuid,p_revision integer,p_weight numeric default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); g kx_fed_directory_private.grants; a public.kx_sport_athletes_r280;l public.kx_sport_licenses_r280;s kx_directory.self_publication_v1; slug text; issuer text; ts timestamptz:=clock_timestamp();
begin
 if not exists(select 1 from kx_fed_directory_private.config where singleton and enabled for share) then raise exception 'FED_DIRECTORY_DISABLED';end if;
 if not kx_fed_directory_private.authority(p_fed,u) then raise exception 'NOT_AUTHORIZED';end if;
 select * into a from public.kx_sport_athletes_r280 where competitor_id=p_competitor;
 if not found or a.account_id=u then raise exception 'NOT_AUTHORIZED';end if;
 perform pg_advisory_xact_lock(hashtextextended(a.competitor_id::text,701));perform pg_advisory_xact_lock(hashtextextended(a.account_id::text,702));
 select * into g from kx_fed_directory_private.grants where id=p_grant and federation_id=p_fed and competitor_id=p_competitor and athlete_id=a.id and account_id=a.account_id and licence_id=p_license;
 if not found or g.revision is distinct from p_revision or not kx_fed_directory_private.current_grant(g.id) then raise exception 'FED_DIRECTORY_GRANT_REQUIRED';end if;
 perform kx_fed_directory_private.lock_scope(p_fed,p_competitor,a.id,a.account_id,p_license,u);
 if g.actor_id<>u then perform kx_fed_directory_private.lock_scope(p_fed,p_competitor,a.id,a.account_id,p_license,g.actor_id);end if;
 select * into g from kx_fed_directory_private.grants where id=p_grant and federation_id=p_fed and competitor_id=p_competitor and athlete_id=a.id and account_id=a.account_id and licence_id=p_license for update;
 if not found or g.revision is distinct from p_revision or not kx_fed_directory_private.current_grant(g.id) then raise exception 'FED_DIRECTORY_GRANT_REQUIRED';end if;
 select * into l from public.kx_sport_licenses_r280 where id=p_license and issuer_id=p_fed and athlete_id=a.id for share;
 if not found or not kx_fed_directory_private.eligible(p_fed,p_competitor,a.id,a.account_id,p_license) then raise exception 'FED_DIRECTORY_ELIGIBILITY_REQUIRED';end if;
 select * into a from public.kx_sport_athletes_r280 where id=a.id for share;
 select nombre_publico into issuer from public.perfiles_kombax_directos where id=p_fed for share;
 if length(btrim(a.display_name)) not between 1 and 90 or a.display_name~'[[:cntrl:]]' or length(btrim(issuer)) not between 1 and 90 or issuer~'[[:cntrl:]]'
 or p_weight is not null and (p_weight<=0 or p_weight>400 or p_weight<>round(p_weight,2)) then raise exception 'FED_DIRECTORY_FIELDS_INVALID';end if;
 if exists(select 1 from kx_club_fighter_private.publication_grants where account_id=a.account_id and revoked_at is null) then raise exception 'FED_DIRECTORY_HOLDER_REVIEW_REQUIRED';end if;
 select * into s from kx_directory.self_publication_v1 where account_id=a.account_id and competitor_id=p_competitor for update;
 if found and s.federation_delegation_id is distinct from g.id then raise exception 'FED_DIRECTORY_HOLDER_REVIEW_REQUIRED';end if;
 if s.slug is null then
 slug:='kx-'||replace(gen_random_uuid()::text,'-','');
 insert into kx_directory.profiles(slug,public_name,mode,representation_source,issuer,adult_verified_at,public_opt_in_at) values(slug,btrim(a.display_name),a.competition_level,'federation_confirmed',btrim(issuer),ts,ts);
 insert into kx_directory.self_publication_v1(slug,account_id,competitor_id,consent_version,consent_at,federation_delegation_id,federation_delegated_at)
 values(slug,a.account_id,p_competitor,g.notice_version,ts,g.id,ts);
 else
 slug:=s.slug;
 if exists(select 1 from kx_directory.profiles d where d.slug=s.slug and d.revoked_at is not null) then raise exception 'FED_DIRECTORY_HOLDER_REVIEW_REQUIRED';end if;
 update kx_directory.profiles d set public_name=btrim(a.display_name),mode=a.competition_level,representation_source='federation_confirmed',issuer=btrim(issuer),training_country=null,training_region=null,public_club=null,google_opt_in_at=null,matching_opt_in_at=null,matching_regions=array[]::text[],adult_verified_at=ts,public_opt_in_at=ts where d.slug=s.slug;
 update kx_directory.self_publication_v1 set consent_version=g.notice_version,consent_at=ts,federation_delegated_at=ts,full_card_opt_in_at=null,notice_v3_version=null,notice_v3_at=null where kx_directory.self_publication_v1.slug=s.slug;
 end if;
 delete from kx_directory.categories where profile_slug=slug;
 if p_weight is not null then insert into kx_directory.categories(profile_slug,discipline,category_kg,mode) values(slug,btrim(l.discipline),p_weight,a.competition_level);end if;
 update kx_fed_directory_private.grants set published_at=ts,revision=revision+1 where id=g.id;
 insert into kx_fed_directory_private.audit(grant_id,actor,operation) values(g.id,u,'publication.federation');
 return jsonb_build_object('published',true,'slug',slug,'id',a.id);
end$$;
create function public.kx_federation_directory_roster_v1(p_fed uuid,p_query text default '') returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_fed_directory_private.authority(p_fed,auth.uid()) then raise exception 'NOT_AUTHORIZED';end if;
 return coalesce((select jsonb_agg(to_jsonb(r)) from (select a.competitor_id,a.display_name,l.id licence_id,l.discipline,l.valid_until
 from public.kx_sport_athletes_r280 a join public.kx_sport_licenses_r280 l on l.athlete_id=a.id and l.issuer_id=p_fed
 where a.account_id<>auth.uid() and kx_fed_directory_private.eligible(p_fed,a.competitor_id,a.id,a.account_id,l.id)
 and strpos(lower(a.display_name),lower(left(btrim(coalesce(p_query,'')),80)))>0 order by a.display_name,l.id limit 50) r),'[]'::jsonb);
end$$;
create function public.kx_federation_directory_mine_v1() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'federation_name',f.nombre_publico,'valid_until',g.valid_until,'active',kx_fed_directory_private.current_grant(g.id),'revoked',g.revoked_at is not null,'published',g.published_at is not null) order by g.granted_at desc),'[]'::jsonb)
 from kx_fed_directory_private.grants g left join public.perfiles_kombax_directos f on f.id=g.federation_id where g.account_id=auth.uid() and auth.uid() is not null
$$;
create function public.kx_federation_directory_revoke_v1(p_grant uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare g kx_fed_directory_private.grants;
begin
 select * into g from kx_fed_directory_private.grants where id=p_grant;
 if not found or auth.uid() is null or not (g.account_id=auth.uid() or kx_fed_directory_private.authority(g.federation_id,auth.uid())) then raise exception 'NOT_AUTHORIZED';end if;
 perform pg_advisory_xact_lock(hashtextextended(g.competitor_id::text,701));perform pg_advisory_xact_lock(hashtextextended(g.account_id::text,702));
 return kx_fed_directory_private.revoke(g.id,auth.uid(),'grant.withdrawn');
end$$;
-- The already-visible holder card is never changed. Only the public projection is guarded.
-- Public result contains exact licensed discipline; never full athlete/private data.
do $$declare definition text;begin
 select pg_get_functiondef('public.kx_directory_search_v1(text,text,text,text,numeric,numeric,text,boolean,text,integer,integer,text,text,text)'::regprocedure) into definition;
 execute replace(replace(definition,'where a.revoked_at is null','where a.revoked_at is null and not exists(select 1 from kx_directory.self_publication_v1 z where z.slug=a.slug and z.federation_delegation_id is not null and not kx_fed_directory_private.current_grant(z.federation_delegation_id))'),
 'or exists (select 1 from kx_directory.categories c where c.profile_slug=a.slug',
 'or (p_discipline is not null and p_min_kg is null and p_max_kg is null and (p_mode is null or a.mode=p_mode) and exists(select 1 from kx_directory.self_publication_v1 z join kx_fed_directory_private.grants g on g.id=z.federation_delegation_id where z.slug=a.slug and lower(btrim(g.licence_discipline))=lower(btrim(p_discipline)) and kx_fed_directory_private.current_grant(g.id))) or exists (select 1 from kx_directory.categories c where c.profile_slug=a.slug');
 select pg_get_functiondef('public.kx_directory_profile_v2(text)'::regprocedure) into definition;
 execute replace(definition,'''full_card'',case when l.delegation_id','''full_card'',case when l.federation_delegation_id is not null and kx_fed_directory_private.current_grant(l.federation_delegation_id) then jsonb_build_object(''disciplines'',(select jsonb_build_array(v.discipline) from kx_fed_directory_private.grants g join public.kx_sport_licenses_r280 v on v.id=g.licence_id where g.id=l.federation_delegation_id),''age'',null,''fights'',null,''wins'',null,''losses'',null,''draws'',null,''history'',null,''history_visible'',false,''licenses'',''[]''::jsonb) when l.delegation_id');
 -- Both organisation grants serialize on the same account lock; neither may take over the other.
 select pg_get_functiondef('kx_club_fighter_private.create_grant(uuid,uuid,text,text,boolean,uuid,uuid,uuid,date,date)'::regprocedure) into definition;
 if strpos(definition,'perform pg_advisory_xact_lock(hashtextextended(s.perfil_id::text,702));')=0 then raise exception 'FED_DIRECTORY_SOURCE_DRIFT';end if;
 execute replace(definition,'perform pg_advisory_xact_lock(hashtextextended(s.perfil_id::text,702));','perform pg_advisory_xact_lock(hashtextextended(s.perfil_id::text,702)); if exists(select 1 from kx_fed_directory_private.grants where account_id=s.perfil_id and revoked_at is null) then raise exception ''DIRECTORY_ALREADY_DELEGATED'';end if;');
end$$;
-- Holder may publish personally at any time. A deliberate withdrawal revokes an organisation grant.
create function kx_fed_directory_private.takeover() returns trigger language plpgsql security definer set search_path='' as $$
declare g record;
begin
 if tg_op='UPDATE' and old.federation_delegation_id is not null and new.consent_at is distinct from old.consent_at and new.federation_delegated_at is not distinct from old.federation_delegated_at then
 update kx_fed_directory_private.grants set revoked_at=clock_timestamp(),revision=revision+1 where id=old.federation_delegation_id and revoked_at is null;
 if found then insert into kx_fed_directory_private.audit(grant_id,actor,operation) values(old.federation_delegation_id,auth.uid(),'grant.owner_takeover');end if;
 new.federation_delegation_id:=null;new.federation_delegated_at:=null;new.consent_version:='directory-public-v1';
 elsif new.federation_delegation_id is null then
 for g in select id from kx_fed_directory_private.grants where account_id=new.account_id and revoked_at is null loop
 update kx_fed_directory_private.grants set revoked_at=clock_timestamp(),revision=revision+1 where id=g.id;
 insert into kx_fed_directory_private.audit(grant_id,actor,operation) values(g.id,auth.uid(),'grant.owner_takeover');
 end loop;
 end if;return new;
end$$;
create trigger kx_fed_directory_takeover before insert or update on kx_directory.self_publication_v1 for each row execute function kx_fed_directory_private.takeover();
create function kx_fed_directory_private.projection_withdraw() returns trigger language plpgsql security definer set search_path='' as $$
declare g record;
begin
 if old.revoked_at is null and new.revoked_at is not null then
 for g in select x.id from kx_fed_directory_private.grants x join kx_directory.self_publication_v1 l on l.account_id=x.account_id where l.slug=new.slug and x.revoked_at is null loop
 update kx_fed_directory_private.grants set revoked_at=clock_timestamp(),revision=revision+1 where id=g.id;
 insert into kx_fed_directory_private.audit(grant_id,actor,operation) values(g.id,auth.uid(),'grant.directory_withdrawal');
 end loop;end if;return new;
end$$;
create trigger kx_fed_directory_projection_withdraw after update of revoked_at on kx_directory.profiles for each row execute function kx_fed_directory_private.projection_withdraw();
-- Revoke rather than reactivate when licence, holder, identity or issuing authority becomes invalid.
create function kx_fed_directory_private.source_changed() returns trigger language plpgsql security definer set search_path='' as $$
declare g record; key1 uuid; key2 uuid; kind text:=tg_table_name;
begin
 if kind='kombax_account_private_r117' then key1:=old.perfil_id;
 elsif kind='kombax_federation_team_v200' then key1:=old.federation_profile_id;key2:=old.perfil_id;
 elsif kind='kombax_federation_role_capabilities_v200' then
 for g in select id from kx_fed_directory_private.grants where revoked_at is null loop
 if not kx_fed_directory_private.current_grant(g.id) then perform kx_fed_directory_private.revoke(g.id,auth.uid(),'grant.authority_changed');end if;end loop;return null;
 else key1:=old.id;end if;
 for g in select id,licence_id from kx_fed_directory_private.grants where revoked_at is null and
 ((kind='kx_sport_licenses_r280' and licence_id=key1) or (kind='kx_sport_athletes_r280' and athlete_id=key1) or
 (kind='perfiles_kombax_directos' and (federation_id=key1 or competitor_id=key1)) or
 (kind='kombax_account_private_r117' and account_id=key1) or (kind='users' and (account_id=key1 or actor_id=key1 or exists(select 1 from public.perfiles_kombax_directos z where z.id=federation_id and z.perfil_id=key1))) or
 (kind='kombax_federation_team_v200' and federation_id=key1 and actor_id=key2)) loop
 if not kx_fed_directory_private.current_grant(g.id) then perform kx_fed_directory_private.revoke(g.id,auth.uid(),'grant.source_changed');end if;
 end loop;return null;
end$$;
create trigger kx_fed_directory_licence_changed after delete or update of issuer_id,athlete_id,kind,status,valid_from,valid_until,discipline on public.kx_sport_licenses_r280 for each row execute function kx_fed_directory_private.source_changed();
create trigger kx_fed_directory_athlete_changed after delete or update of visible,withdrawn_at,competitor_id,account_id,competition_level on public.kx_sport_athletes_r280 for each row execute function kx_fed_directory_private.source_changed();
create trigger kx_fed_directory_identity_changed after delete or update of estado,publico,moderacion_estado,verificacion_estado,fecha_nacimiento_verificada,perfil_id,tipo on public.perfiles_kombax_directos for each row execute function kx_fed_directory_private.source_changed();
create trigger kx_fed_directory_age_changed after delete or update of fecha_nacimiento on public.kombax_account_private_r117 for each row execute function kx_fed_directory_private.source_changed();
create trigger kx_fed_directory_account_changed after delete or update of deleted_at,email_confirmed_at,is_anonymous,banned_until on auth.users for each row execute function kx_fed_directory_private.source_changed();
create trigger kx_fed_directory_team_changed after delete or update of status,revoked_at,accepted_at,role_code,perfil_id,federation_profile_id on public.kombax_federation_team_v200 for each row execute function kx_fed_directory_private.source_changed();
create trigger kx_fed_directory_capability_changed after delete or update on public.kombax_federation_role_capabilities_v200 for each row execute function kx_fed_directory_private.source_changed();
revoke all on all functions in schema kx_fed_directory_private from public,anon,authenticated,service_role;
revoke all on function public.kx_federation_directory_attest_v1(uuid,uuid,uuid,uuid,date,date,text,boolean),public.kx_federation_directory_status_v1(uuid,uuid,uuid),public.kx_federation_directory_publish_v1(uuid,uuid,uuid,uuid,integer,numeric),public.kx_federation_directory_roster_v1(uuid,text),public.kx_federation_directory_mine_v1(),public.kx_federation_directory_revoke_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_federation_directory_attest_v1(uuid,uuid,uuid,uuid,date,date,text,boolean),public.kx_federation_directory_status_v1(uuid,uuid,uuid),public.kx_federation_directory_publish_v1(uuid,uuid,uuid,uuid,integer,numeric),public.kx_federation_directory_roster_v1(uuid,text),public.kx_federation_directory_mine_v1(),public.kx_federation_directory_revoke_v1(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
