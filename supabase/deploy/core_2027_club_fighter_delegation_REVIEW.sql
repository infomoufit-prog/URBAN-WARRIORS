-- Separate, revocable delegation of adult digital sports publication. No retroactive grants.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.kx_directory_search_v1(text,text,text,text,numeric,numeric,text,boolean,text,integer,integer,text,text,text)'::regprocedure) is distinct from '74818c32338f9f6126c10bfd720f4843'
 or (select md5(prosrc) from pg_proc where oid='public.kx_directory_profile_v2(text)'::regprocedure) is distinct from '15ba0822fe7414a6e7fc083a20a135f9'
 or (select md5(prosrc) from pg_proc where oid='public.kx_club_card_accept_invitation_v1(text,text,text,boolean,boolean,boolean,uuid,text)'::regprocedure) is distinct from '3a68c9902e6f748983669d0b0ee3223f'
 then raise exception 'CLUB_FIGHTER_DELEGATION_SOURCE_DRIFT';end if;
end$$;
create table kx_club_fighter_private.publication_config(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
alter table kx_club_fighter_private.publication_config enable row level security;
revoke all on kx_club_fighter_private.publication_config from public,anon,authenticated,service_role;
insert into kx_club_fighter_private.publication_config values(true,false);
create table kx_club_fighter_private.publication_grants(
 id uuid primary key default gen_random_uuid(), club_id uuid not null,
 socio_id uuid not null, account_id uuid not null,
 source text not null check(source in ('holder','invitation','document_attested','external_document_attested')),
 grant_actor uuid not null, document_id uuid,
 document_date date, external_reference uuid, evidence_valid_until date, invitation_id uuid,
 version text not null check(version='club-directory-delegation-v1-20261226'),
 notice_digest bytea not null, granted_at timestamptz not null default clock_timestamp(), revoked_at timestamptz,
 revision integer not null default 1 check(revision>=1), last_published_at timestamptz,
 check((source='document_attested')=(document_id is not null)),
 check((source='external_document_attested')=(external_reference is not null and evidence_valid_until is not null)),
 check((source in ('document_attested','external_document_attested'))=(document_date is not null)),
 check(source<>'external_document_attested' or (isfinite(document_date) and isfinite(evidence_valid_until) and evidence_valid_until between document_date and (document_date+interval '1 year')::date)),
 check((source='invitation')=(invitation_id is not null)),
 check(case when source in ('document_attested','external_document_attested') then grant_actor<>account_id else grant_actor=account_id end)
);
alter table kx_club_fighter_private.publication_grants enable row level security;
revoke all on kx_club_fighter_private.publication_grants from public,anon,authenticated,service_role;
create unique index kx_fighter_one_active_grant on kx_club_fighter_private.publication_grants(account_id) where revoked_at is null;
create unique index kx_fighter_one_external_reference on kx_club_fighter_private.publication_grants(external_reference) where source='external_document_attested';
create table kx_club_fighter_private.publication_choices(
 invitation_id uuid primary key, club_id uuid not null, socio_id uuid not null, account_id uuid not null,
 allowed boolean not null, version text not null, decided_at timestamptz not null default clock_timestamp()
);
alter table kx_club_fighter_private.publication_choices enable row level security;
revoke all on kx_club_fighter_private.publication_choices from public,anon,authenticated,service_role;
create table kx_club_fighter_private.publication_audit(
 id uuid primary key default gen_random_uuid(), grant_id uuid not null references kx_club_fighter_private.publication_grants(id),
 actor uuid, operation text not null, created_at timestamptz not null default clock_timestamp()
);
alter table kx_club_fighter_private.publication_audit enable row level security;
revoke all on kx_club_fighter_private.publication_audit from public,anon,authenticated,service_role;
alter table kx_directory.self_publication_v1 add column delegation_id uuid references kx_club_fighter_private.publication_grants(id),
 add column delegated_at timestamptz, add column delegated_original_visible boolean;
create function kx_club_fighter_private.publication_notice() returns text language sql immutable set search_path='' as $$
 select 'Autorizo a este club, de forma opcional y revocable, a crear, editar y publicar mi ficha deportiva digital en Descubrir, también sin registro: nombre deportivo, disciplinas, nivel, club y categoría de peso si se indica. No autoriza foto, edad, contacto, historial, documentos, publicidad en Google, ni licencias. No es el carnet privado de club ni Sport ID. Puedo retirar este permiso sin dejar el club.'::text
$$;
create function kx_club_fighter_private.active_holder(p_club uuid,p_socio uuid,p_account uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.socios s join public.clubes c on c.id=s.club_id and c.activo
 join public.kombax_account_private_r117 a on a.perfil_id=s.perfil_id
 join auth.users u on u.id=s.perfil_id and u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and coalesce(u.banned_until,'-infinity')<=now()
 where s.id=p_socio and s.club_id=p_club and s.perfil_id=p_account and s.estado='activo' and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno'
 and (s.fecha_nacimiento is null or s.fecha_nacimiento<=(current_date-interval '18 years')::date) and a.fecha_nacimiento<=(current_date-interval '18 years')::date)
$$;
create function kx_club_fighter_private.valid_document(p_club uuid,p_socio uuid,p_doc uuid,p_day date) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.documentos_socios d where d.id=p_doc and d.club_id=p_club and d.socio_id=p_socio and d.estado='vigente' and d.ciclo_estado='activo'
 and d.tipo in ('autorizacion','consentimiento','contrato_alta','inscripcion_asociacion') and d.fecha_documento=p_day and p_day<=current_date)
$$;
create function kx_club_fighter_private.grant_current(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=p_id and g.revoked_at is null
 and kx_club_fighter_private.active_holder(g.club_id,g.socio_id,g.account_id)
 and (g.source<>'document_attested' or kx_club_fighter_private.valid_document(g.club_id,g.socio_id,g.document_id,g.document_date))
 and (g.source<>'external_document_attested' or g.evidence_valid_until>=current_date))
$$;
-- Delegated-only authenticated visibility also expires at query time; no cron required.
create function kx_club_fighter_private.delegation_only(p_account uuid,p_competitor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_directory.self_publication_v1 l where l.account_id=p_account and l.competitor_id=p_competitor and l.delegation_id is not null and not coalesce(l.delegated_original_visible,false))
$$;
create function kx_club_fighter_private.delegated_access_ok(p_account uuid,p_competitor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from kx_directory.self_publication_v1 l where l.account_id=p_account and l.competitor_id=p_competitor and l.delegation_id is not null and not coalesce(l.delegated_original_visible,false) and not kx_club_fighter_private.grant_current(l.delegation_id))
$$;
-- All grants are explicit new records, never inferred from generic membership/old consent.
create function kx_club_fighter_private.create_grant(p_club uuid,p_socio uuid,p_source text,p_version text,p_confirm boolean,p_doc uuid default null,p_invitation uuid default null,p_external uuid default null,p_signed date default null,p_until date default null) returns uuid language plpgsql security definer set search_path='' as $$
declare s public.socios; g kx_club_fighter_private.publication_grants; u uuid:=auth.uid(); day date; expiry date; result uuid;
begin
 perform 1 from kx_club_fighter_private.publication_config where singleton and enabled for share;if not found then raise exception 'DIRECTORY_DELEGATION_DISABLED';end if;
 if u is null or p_confirm is distinct from true or p_version is distinct from 'club-directory-delegation-v1-20261226' or p_source not in ('holder','invitation','document_attested','external_document_attested') then raise exception 'DIRECTORY_DELEGATION_NOTICE_REQUIRED';end if;
 select * into s from public.socios where id=p_socio and club_id=p_club for update;
 if not found or not kx_club_fighter_private.active_holder(p_club,p_socio,s.perfil_id) then raise exception 'NOT_AUTHORIZED';end if;
 perform pg_advisory_xact_lock(hashtextextended(s.perfil_id::text,702));
 perform 1 from public.kombax_account_private_r117 where perfil_id=s.perfil_id and fecha_nacimiento<=(current_date-interval '18 years')::date for share; if not found then raise exception 'NOT_AUTHORIZED';end if;
 if p_source in ('document_attested','external_document_attested') then
 perform 1 from public.miembros_club where club_id=p_club and perfil_id=u and activo and rol in ('direccion','secretaria') for share;if not found or not kx_club_fighter_private.manager(p_club,u) then raise exception 'NOT_AUTHORIZED';end if;
 if u=s.perfil_id then raise exception 'DIRECTORY_HOLDER_REAUTHORIZE';end if;
 if exists(select 1 from kx_club_fighter_private.publication_choices where account_id=s.perfil_id and club_id=p_club and socio_id=p_socio and allowed=false) then raise exception 'DIRECTORY_HOLDER_REAUTHORIZE';end if;
 if p_source='document_attested' then
 select fecha_documento into day from public.documentos_socios where id=p_doc for share;
 if not kx_club_fighter_private.valid_document(p_club,p_socio,p_doc,day) then raise exception 'DIRECTORY_DOCUMENT_REQUIRED';end if;
 else
 day:=p_signed;expiry:=coalesce(p_until,(day+interval '1 year')::date);
 if p_external is null or p_external='00000000-0000-0000-0000-000000000000'::uuid or day is null or not isfinite(day) or day>current_date or expiry is null or not isfinite(expiry) or expiry<current_date or expiry<day or expiry>(day+interval '1 year')::date then raise exception 'DIRECTORY_DOCUMENT_REQUIRED';end if;
 if exists(select 1 from kx_club_fighter_private.publication_grants where external_reference=p_external and (club_id<>p_club or socio_id<>p_socio or account_id<>s.perfil_id)) then raise exception 'DIRECTORY_DOCUMENT_REQUIRED';end if;
 end if;
 -- An operator cannot resurrect a permission withdrawn by the account holder.
 if exists(select 1 from kx_club_fighter_private.publication_grants where account_id=s.perfil_id and revoked_at is not null) then raise exception 'DIRECTORY_HOLDER_REAUTHORIZE';end if;
 if exists(select 1 from kx_directory.self_publication_v1 l join kx_directory.profiles p on p.slug=l.slug where l.account_id=s.perfil_id and p.revoked_at is not null) then raise exception 'DIRECTORY_HOLDER_REAUTHORIZE';end if;
 elsif s.perfil_id is distinct from u then raise exception 'NOT_AUTHORIZED';end if;
 if p_source='invitation' and p_invitation is null then raise exception 'NOT_AUTHORIZED';end if;
 select * into g from kx_club_fighter_private.publication_grants where account_id=s.perfil_id and revoked_at is null for update;
 if found then
 if g.club_id=p_club and g.socio_id=p_socio and kx_club_fighter_private.grant_current(g.id) then return g.id;end if;
 if p_source in ('holder','invitation') and not kx_club_fighter_private.grant_current(g.id) then
 perform kx_club_fighter_private.revoke_grant(g.id,u,'grant.expired_holder_renewal');
 else raise exception 'DIRECTORY_ALREADY_DELEGATED';end if;
 end if;
 insert into kx_club_fighter_private.publication_grants(club_id,socio_id,account_id,source,grant_actor,document_id,document_date,external_reference,evidence_valid_until,invitation_id,version,notice_digest)
 values(p_club,p_socio,s.perfil_id,p_source,u,p_doc,day,p_external,expiry,p_invitation,p_version,sha256(convert_to(kx_club_fighter_private.publication_notice(),'UTF8'))) returning id into result;
 insert into kx_club_fighter_private.publication_audit(grant_id,actor,operation) values(result,u,'grant.'||p_source);
 return result;
end$$;
create function public.kx_club_fighter_grant_v1(p_club uuid,p_socio uuid,p_version text,p_confirm boolean) returns uuid language sql security definer set search_path='' as $$
 select kx_club_fighter_private.create_grant(p_club,p_socio,'holder',p_version,p_confirm)
$$;
create function public.kx_club_fighter_attest_v1(p_club uuid,p_socio uuid,p_document uuid,p_version text,p_confirm boolean) returns uuid language sql security definer set search_path='' as $$
 select kx_club_fighter_private.create_grant(p_club,p_socio,'document_attested',p_version,p_confirm,p_document)
$$;
create function public.kx_club_fighter_external_attest_v1(p_club uuid,p_socio uuid,p_reference uuid,p_signed date,p_until date,p_version text,p_confirm boolean) returns uuid language sql security definer set search_path='' as $$
 select kx_club_fighter_private.create_grant(p_club,p_socio,'external_document_attested',p_version,p_confirm,null,null,p_reference,p_signed,p_until)
$$;
create function public.kx_club_fighter_documents_v1(p_club uuid,p_socio uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'kind',d.tipo,'date',d.fecha_documento) order by d.fecha_documento desc),'[]'::jsonb)
 from public.documentos_socios d where d.club_id=p_club and d.socio_id=p_socio and kx_club_fighter_private.manager(p_club,auth.uid())
 and kx_club_fighter_private.valid_document(p_club,p_socio,d.id,d.fecha_documento)
$$;
create function public.kx_club_fighter_grants_mine_v1() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('version','club-directory-delegation-v1-20261226','notice',kx_club_fighter_private.publication_notice(),'clubs',coalesce(
 (select jsonb_agg(jsonb_build_object('club_id',s.club_id,'socio_id',s.id,'club_name',c.nombre) order by c.nombre) from public.socios s join public.clubes c on c.id=s.club_id where s.perfil_id=auth.uid() and kx_club_fighter_private.active_holder(s.club_id,s.id,auth.uid())),'[]'::jsonb),
 'grants',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'club_id',g.club_id,'club_name',c.nombre,'source',g.source,'valid_until',g.evidence_valid_until,'active',kx_club_fighter_private.grant_current(g.id),'revoked',g.revoked_at is not null) order by g.granted_at desc) from kx_club_fighter_private.publication_grants g join public.clubes c on c.id=g.club_id where g.account_id=auth.uid()),'[]'::jsonb))
$$;
create function kx_club_fighter_private.revoke_grant(p_grant uuid,p_actor uuid,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare g kx_club_fighter_private.publication_grants; l kx_directory.self_publication_v1;
begin
 update kx_club_fighter_private.publication_grants set revoked_at=clock_timestamp(),revision=revision+1 where id=p_grant and revoked_at is null returning * into g;
 if not found then return false;end if;
 select * into l from kx_directory.self_publication_v1 where delegation_id=g.id and delegated_at=g.last_published_at;
 if found then
 update kx_directory.profiles set revoked_at=clock_timestamp(),google_opt_in_at=null,matching_opt_in_at=null,matching_regions=array[]::text[] where slug=l.slug and revoked_at is null;
 if not coalesce(l.delegated_original_visible,false) then update public.kx_sport_athletes_r280 set visible=false,updated_at=clock_timestamp() where account_id=g.account_id and competitor_id=l.competitor_id and visible;end if;
 end if;
 insert into kx_club_fighter_private.publication_audit(grant_id,actor,operation) values(g.id,p_actor,p_reason);
 return true;
end$$;
create function public.kx_club_fighter_revoke_v1(p_grant uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from kx_club_fighter_private.publication_grants where id=p_grant and account_id=auth.uid()) then raise exception 'NOT_AUTHORIZED';end if;
 return kx_club_fighter_private.revoke_grant(p_grant,auth.uid(),'grant.holder_withdrawal');
end$$;
create function public.kx_club_fighter_manager_grant_v1(p_club uuid,p_socio uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g kx_club_fighter_private.publication_grants; s public.socios; d public.perfiles_kombax_directos; a public.kx_sport_athletes_r280;
begin
 if not kx_club_fighter_private.manager(p_club,auth.uid()) then raise exception 'NOT_AUTHORIZED';end if;
 select * into s from public.socios where id=p_socio and club_id=p_club;
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 select * into g from kx_club_fighter_private.publication_grants where club_id=p_club and socio_id=p_socio and account_id=s.perfil_id and revoked_at is null;
 if g.id is null or not kx_club_fighter_private.grant_current(g.id) then return jsonb_build_object('active',false,'eligible',kx_club_fighter_private.active_holder(p_club,p_socio,s.perfil_id),'version','club-directory-delegation-v1-20261226');end if;
 select * into d from public.perfiles_kombax_directos where perfil_id=s.perfil_id and tipo='competidor' and estado='activo' and publico and moderacion_estado='normal' and verificacion_estado='verificado' and fecha_nacimiento_verificada<=(current_date-interval '18 years')::date order by id limit 1;
 select * into a from public.kx_sport_athletes_r280 where account_id=s.perfil_id;
 return jsonb_build_object('active',true,'id',g.id,'revision',g.revision,'ready',d.id is not null and (select count(*) from public.perfiles_kombax_directos where perfil_id=s.perfil_id and tipo='competidor' and estado='activo')=1,'source',g.source,'valid_until',g.evidence_valid_until,'name',case when a.id is not null then a.display_name else d.nombre_publico end,'level',a.competition_level,'disciplines',a.declared_disciplines,'weight',(select category_kg from kx_directory.categories ca join kx_directory.self_publication_v1 l on l.slug=ca.profile_slug where l.delegation_id=g.id order by ca.discipline limit 1),'published',g.last_published_at is not null);
end$$;
create function public.kx_club_fighter_publish_v1(p_club uuid,p_socio uuid,p_grant uuid,p_revision integer,p_name text,p_disciplines text[],p_level text,p_weight numeric default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare g kx_club_fighter_private.publication_grants; s public.socios; d public.perfiles_kombax_directos; a public.kx_sport_athletes_r280; l kx_directory.self_publication_v1; cname text; now_at timestamptz:=clock_timestamp(); slug text; clean text[]; original_visible boolean:=false;
begin
 perform 1 from kx_club_fighter_private.publication_config where singleton and enabled for share;if not found then raise exception 'DIRECTORY_DELEGATION_DISABLED';end if;
 perform 1 from public.miembros_club where club_id=p_club and perfil_id=auth.uid() and activo and rol in ('direccion','secretaria') for share;if not found or not kx_club_fighter_private.manager(p_club,auth.uid()) then raise exception 'NOT_AUTHORIZED';end if;
 select * into s from public.socios where id=p_socio and club_id=p_club for share;
 if not found or not kx_club_fighter_private.active_holder(p_club,p_socio,s.perfil_id) then raise exception 'NOT_AUTHORIZED';end if;
 select * into d from public.perfiles_kombax_directos where perfil_id=s.perfil_id and tipo='competidor' and estado='activo' and publico and moderacion_estado='normal' and verificacion_estado='verificado' and fecha_nacimiento_verificada<=(current_date-interval '18 years')::date order by id limit 1;
 if not found or (select count(*) from public.perfiles_kombax_directos where perfil_id=s.perfil_id and tipo='competidor' and estado='activo')<>1 then raise exception 'DIRECTORY_ELIGIBILITY_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended(d.id::text,701));perform pg_advisory_xact_lock(hashtextextended(s.perfil_id::text,702));
 perform 1 from public.kombax_account_private_r117 where perfil_id=s.perfil_id and fecha_nacimiento<=(current_date-interval '18 years')::date for share; if not found then raise exception 'NOT_AUTHORIZED';end if;
 perform 1 from public.perfiles_kombax_directos where id=d.id and perfil_id=s.perfil_id and tipo='competidor' and estado='activo' and publico and moderacion_estado='normal' and verificacion_estado='verificado' and fecha_nacimiento_verificada<=(current_date-interval '18 years')::date for share;
 if not found then raise exception 'DIRECTORY_ELIGIBILITY_REQUIRED';end if;
 select * into g from kx_club_fighter_private.publication_grants where id=p_grant and club_id=p_club and socio_id=p_socio and account_id=s.perfil_id for update;
 if not found or g.revision is distinct from p_revision or not kx_club_fighter_private.grant_current(g.id) then raise exception 'DIRECTORY_DELEGATION_REQUIRED';end if;
 if p_name is null or length(btrim(p_name)) not between 1 and 90 or p_name~'[[:cntrl:]]' or p_level is null or p_level not in ('amateur','professional') or coalesce(cardinality(p_disciplines),0) not between 1 and 12 or exists(select 1 from unnest(p_disciplines) v where v is null or length(btrim(v)) not between 1 and 80 or v~'[[:cntrl:]]') or p_weight is not null and (p_weight<=0 or p_weight>400 or p_weight<>round(p_weight,2)) then raise exception 'DIRECTORY_FIELDS_INVALID';end if;
 select array_agg(v order by i) into clean from(select distinct on (public.kx_sport_discipline_key_r280(val)) btrim(val) v,i from unnest(p_disciplines) with ordinality u(val,i) where public.kx_sport_discipline_key_r280(val)<>'' order by public.kx_sport_discipline_key_r280(val),i) x;
 if clean is null or cardinality(clean)=0 then raise exception 'DIRECTORY_FIELDS_INVALID';end if;
 select nombre into cname from public.clubes where id=p_club and activo for share;
 if cname is null or length(btrim(cname)) not between 1 and 90 then raise exception 'DIRECTORY_FIELDS_INVALID';end if;
 select * into a from public.kx_sport_athletes_r280 where account_id=s.perfil_id for update;
 if found then
 if a.competitor_id<>d.id or a.withdrawn_at is not null then raise exception 'DIRECTORY_CARD_REQUIRED';end if;
 original_visible:=a.visible;
 -- An invisible personal card is not made visible if that would expose any legacy private data.
 if not a.visible and (a.fights is not null or a.wins is not null or a.losses is not null or a.draws is not null or a.show_age or a.show_history or a.social_opt_in or a.allow_opponent_link or a.portrait_storage_key is not null or a.linked_club_id is not null or a.zone<>'' or a.country_code is not null or exists(select 1 from public.kx_sport_licenses_r280 where athlete_id=a.id)) then raise exception 'DIRECTORY_HOLDER_REVIEW_REQUIRED';end if;
 end if;
 select * into l from kx_directory.self_publication_v1 where account_id=s.perfil_id and competitor_id=d.id for update;
 if found and l.delegation_id is distinct from g.id then
 -- A holder's own existing publication is not taken over; revoked grants cannot resurrect it.
 if l.delegation_id is null or exists(select 1 from kx_directory.profiles where kx_directory.profiles.slug=l.slug and revoked_at is null) then raise exception 'DIRECTORY_HOLDER_REVIEW_REQUIRED';end if;
 end if;
 if a.id is null then
 insert into public.kx_sport_athletes_r280(account_id,competitor_id,display_name,visible,competition_level,public_club,declared_disciplines,updated_at) values(s.perfil_id,d.id,btrim(p_name),true,p_level,btrim(cname),clean,now_at) returning * into a;
 else
 update public.kx_sport_athletes_r280 set display_name=btrim(p_name),visible=true,competition_level=p_level,public_club=btrim(cname),declared_disciplines=clean,updated_at=now_at where id=a.id;
 end if;
 if l.slug is null then
 slug:='kx-'||replace(gen_random_uuid()::text,'-','');
 insert into kx_directory.profiles(slug,public_name,public_club,mode,representation_source,issuer,adult_verified_at,public_opt_in_at) values(slug,btrim(p_name),btrim(cname),p_level,'club_confirmed',btrim(cname),now_at,now_at);
 insert into kx_directory.self_publication_v1(slug,account_id,competitor_id,consent_version,consent_at,delegation_id,delegated_at,delegated_original_visible)
 values(slug,s.perfil_id,d.id,'directory-club-delegation-v1',now_at,g.id,now_at,original_visible);
 else
 slug:=l.slug;
 update kx_directory.profiles p set public_name=btrim(p_name),public_club=btrim(cname),mode=p_level,representation_source='club_confirmed',issuer=btrim(cname),training_country=null,training_region=null,adult_verified_at=now_at,public_opt_in_at=now_at,google_opt_in_at=null,matching_opt_in_at=null,matching_regions=array[]::text[],revoked_at=null where p.slug=l.slug;
 update kx_directory.self_publication_v1 set consent_version='directory-club-delegation-v1',consent_at=now_at,full_card_opt_in_at=null,notice_v3_version=null,notice_v3_at=null,delegation_id=g.id,delegated_at=now_at,delegated_original_visible=case when l.delegation_id=g.id then l.delegated_original_visible else original_visible end where kx_directory.self_publication_v1.slug=l.slug;
 end if;
 delete from kx_directory.categories where profile_slug=slug;
 if p_weight is not null then insert into kx_directory.categories(profile_slug,discipline,category_kg,mode) values(slug,clean[1],p_weight,p_level);end if;
 update kx_club_fighter_private.publication_grants set last_published_at=now_at,revision=revision+1 where id=g.id;
 insert into kx_club_fighter_private.publication_audit(grant_id,actor,operation) values(g.id,auth.uid(),'publication.club');
 insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(auth.uid(),a.id,'athlete.club_delegated_publish');
 return jsonb_build_object('published',true,'slug',slug,'id',a.id);
end$$;
-- Public search must fail closed if the exact membership/document is no longer valid.
do $$declare definition text;begin
 select pg_get_functiondef('public.kx_directory_search_v1(text,text,text,text,numeric,numeric,text,boolean,text,integer,integer,text,text,text)'::regprocedure) into definition;
 if strpos(definition,'where a.revoked_at is null')=0 then raise exception 'DIRECTORY_SOURCE_DRIFT';end if;
 execute replace(definition,'where a.revoked_at is null','where a.revoked_at is null and not exists(select 1 from kx_directory.self_publication_v1 z where z.slug=a.slug and z.delegation_id is not null and not kx_club_fighter_private.grant_current(z.delegation_id))');
 select pg_get_functiondef('public.kx_directory_profile_v2(text)'::regprocedure) into definition;
 if strpos(definition,'''full_card'',case when l.full_card_opt_in_at')=0 then raise exception 'DIRECTORY_SOURCE_DRIFT';end if;
 execute replace(definition,'''full_card'',case when l.full_card_opt_in_at','''full_card'',case when l.delegation_id is not null and kx_club_fighter_private.grant_current(l.delegation_id) then jsonb_build_object(''disciplines'',to_jsonb(a.declared_disciplines),''age'',null,''fights'',null,''wins'',null,''losses'',null,''draws'',null,''history'',null,''history_visible'',false,''licenses'',''[]''::jsonb) when l.full_card_opt_in_at');
end$$;
-- Exact guarded modifications to existing authenticated paths keep expired delegation out.
do $$declare definition text;begin
 if (select md5(prosrc) from pg_proc where oid='public.kx_sport_directory_r280(uuid,text,uuid,text,text,text)'::regprocedure) is distinct from '909e444599a2def28d61c8d85231f465'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_catalog_geo_r280(text,uuid,text,text,text,text,text,integer,text,text)'::regprocedure) is distinct from '9889eb30000f2dc5df90d52eceffe738'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_card_geo_r280(uuid)'::regprocedure) is distinct from '70e0c0f1f3a57b5289898b9f456b193d'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_card_v2_r280(uuid)'::regprocedure) is distinct from 'f85b815cb7a6fab0115fc164be94a185'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_card_extensions_r280(uuid)'::regprocedure) is distinct from 'c3e7f0b4031b22f1910cd9010983121b'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_portrait_allowed_r280(text,boolean)'::regprocedure) is distinct from '9da7c65f35fd2a96e0ac703258e9e767'
 then raise exception 'DIRECTORY_DELEGATION_AUTH_SOURCE_DRIFT';end if;
 select pg_get_functiondef('public.kx_sport_directory_r280(uuid,text,uuid,text,text,text)'::regprocedure) into definition;
 if strpos(definition,'where a.visible and')=0 then raise exception 'DIRECTORY_AUTH_SOURCE_DRIFT';end if;
 execute replace(replace(definition,'where a.visible and','where a.visible and kx_club_fighter_private.delegated_access_ok(a.account_id,a.competitor_id) and'),
 'return result;','return coalesce((select jsonb_agg(case when kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id) then j.row||jsonb_build_object(''fights'',null,''wins'',null,''losses'',null,''draws'',null,''zone'','''',''social_id'',null,''licenses'',''[]''::jsonb) else j.row end order by j.n) from jsonb_array_elements(result) with ordinality j(row,n) join public.kx_sport_athletes_r280 a on a.id::text=j.row->>''id''),''[]''::jsonb);');
 select pg_get_functiondef('public.kx_sport_catalog_geo_r280(text,uuid,text,text,text,text,text,integer,text,text)'::regprocedure) into definition;
 if strpos(definition,'where a.visible and')=0 then raise exception 'DIRECTORY_AUTH_SOURCE_DRIFT';end if;
 execute replace(replace(definition,'where a.visible and','where a.visible and kx_club_fighter_private.delegated_access_ok(a.account_id,a.competitor_id) and'),'''country'',a.country_code','''country'',case when not kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id) then a.country_code end');
 select pg_get_functiondef('public.kx_sport_card_geo_r280(uuid)'::regprocedure) into definition;
 execute replace(definition,'''country'',a.country_code','''country'',case when not kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id) then a.country_code end');
 select pg_get_functiondef('public.kx_sport_card_v2_r280(uuid)'::regprocedure) into definition;
 if strpos(definition,'if a.show_age then')=0 or strpos(definition,'case when a.show_history then')=0 then raise exception 'DIRECTORY_AUTH_SOURCE_DRIFT';end if;
 execute replace(replace(replace(definition,'if a.show_age then','if a.show_age and not kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id) then'),'case when a.show_history then','case when a.show_history and not kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id) then'),'''history_visible'',a.show_history','''history_visible'',a.show_history and not kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id)');
 select pg_get_functiondef('public.kx_sport_card_extensions_r280(uuid)'::regprocedure) into definition;
 if strpos(definition,'''portrait_key'',a.portrait_storage_key')=0 then raise exception 'DIRECTORY_AUTH_SOURCE_DRIFT';end if;
 execute replace(replace(definition,'''portrait_key'',a.portrait_storage_key','''portrait_key'',case when not kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id) then a.portrait_storage_key end'),'case when c.id is not null then','case when c.id is not null and not kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id) then');
 select pg_get_functiondef('public.kx_sport_portrait_allowed_r280(text,boolean)'::regprocedure) into definition;
 if strpos(definition,'not p_write and a.portrait_storage_key=p_path and a.visible')=0 then raise exception 'DIRECTORY_AUTH_SOURCE_DRIFT';end if;
 execute replace(definition,'not p_write and a.portrait_storage_key=p_path and a.visible','not p_write and a.portrait_storage_key=p_path and a.visible and not kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id)');
end$$;
-- Withdrawal or ownership takeover revokes delegation, without disrupting personal publication.
create function kx_club_fighter_private.projection_withdraw() returns trigger language plpgsql security definer set search_path='' as $$
declare g record;begin
 if old.revoked_at is null and new.revoked_at is not null then
 for g in select x.id from kx_club_fighter_private.publication_grants x join kx_directory.self_publication_v1 l on l.account_id=x.account_id where l.slug=new.slug and x.revoked_at is null loop
 -- Do not recursively update the directory row being withdrawn.
 update kx_club_fighter_private.publication_grants set revoked_at=clock_timestamp(),revision=revision+1 where id=g.id and revoked_at is null;
 insert into kx_club_fighter_private.publication_audit(grant_id,actor,operation) values(g.id,auth.uid(),'grant.directory_withdrawal');
 end loop;
 update public.kx_sport_athletes_r280 a set visible=false,updated_at=clock_timestamp() from kx_directory.self_publication_v1 l where l.slug=new.slug and l.delegation_id is not null and not coalesce(l.delegated_original_visible,false) and a.account_id=l.account_id and a.competitor_id=l.competitor_id and a.visible;
 end if;return new;
end$$;
create trigger kx_fighter_projection_withdraw after update of revoked_at on kx_directory.profiles for each row execute function kx_club_fighter_private.projection_withdraw();
create function kx_club_fighter_private.owner_takeover() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.delegation_id is not null and new.consent_at is distinct from old.consent_at and new.delegated_at is not distinct from old.delegated_at then
 update kx_club_fighter_private.publication_grants set revoked_at=clock_timestamp(),revision=revision+1 where id=old.delegation_id and revoked_at is null;
 new.delegation_id:=null;new.delegated_at:=null;new.delegated_original_visible:=null;new.consent_version:='directory-public-v1';
 insert into kx_club_fighter_private.publication_audit(grant_id,actor,operation) values(old.delegation_id,auth.uid(),'grant.owner_takeover');
 end if;return new;
end$$;
create trigger kx_fighter_owner_takeover before update on kx_directory.self_publication_v1 for each row execute function kx_club_fighter_private.owner_takeover();
create function kx_club_fighter_private.membership_changed() returns trigger language plpgsql security definer set search_path='' as $$
declare g record;begin
 for g in select id from kx_club_fighter_private.publication_grants where socio_id=old.id and revoked_at is null loop
 if not kx_club_fighter_private.grant_current(g.id) then perform kx_club_fighter_private.revoke_grant(g.id,auth.uid(),'grant.membership_changed');end if;
 end loop;return null;
end$$;
create trigger kx_fighter_membership_changed after delete or update of club_id,perfil_id,estado,kombax_acceso_estado,kombax_acceso_modo,fecha_nacimiento on public.socios for each row execute function kx_club_fighter_private.membership_changed();
create function kx_club_fighter_private.source_changed() returns trigger language plpgsql security definer set search_path='' as $$
declare g record;begin
 for g in select id from kx_club_fighter_private.publication_grants where revoked_at is null and ((tg_table_name='clubes' and club_id=old.id) or (tg_table_name='documentos_socios' and document_id=old.id)) loop
 if not kx_club_fighter_private.grant_current(g.id) then perform kx_club_fighter_private.revoke_grant(g.id,auth.uid(),'grant.source_changed');end if;
 end loop;return null;
end$$;
create trigger kx_fighter_club_changed after delete or update of activo on public.clubes for each row execute function kx_club_fighter_private.source_changed();
create trigger kx_fighter_document_changed after delete or update of estado,ciclo_estado,fecha_documento,club_id,socio_id,tipo on public.documentos_socios for each row execute function kx_club_fighter_private.source_changed();
create function kx_club_fighter_private.age_changed() returns trigger language plpgsql security definer set search_path='' as $$
declare g record;begin
 for g in select id from kx_club_fighter_private.publication_grants where account_id=old.perfil_id and revoked_at is null loop
 if not kx_club_fighter_private.grant_current(g.id) then perform kx_club_fighter_private.revoke_grant(g.id,auth.uid(),'grant.age_changed');end if;
 end loop;return null;
end$$;
create trigger kx_fighter_age_changed after delete or update of fecha_nacimiento on public.kombax_account_private_r117 for each row execute function kx_club_fighter_private.age_changed();
-- A deliberate hide/withdraw of a delegated athlete also ends the grant, even via older UI.
create function kx_club_fighter_private.athlete_hidden() returns trigger language plpgsql security definer set search_path='' as $$
declare g record;begin
 if (old.visible and not new.visible) or (old.withdrawn_at is null and new.withdrawn_at is not null) then
 for g in select x.id from kx_club_fighter_private.publication_grants x where x.account_id=new.account_id and x.revoked_at is null loop
 update kx_club_fighter_private.publication_grants set revoked_at=clock_timestamp(),revision=revision+1 where id=g.id and revoked_at is null;
 update kx_directory.profiles p set revoked_at=clock_timestamp(),google_opt_in_at=null,matching_opt_in_at=null,matching_regions=array[]::text[] from kx_directory.self_publication_v1 l where l.slug=p.slug and l.delegation_id=g.id and p.revoked_at is null;
 insert into kx_club_fighter_private.publication_audit(grant_id,actor,operation) values(g.id,auth.uid(),'grant.athlete_hidden');
 end loop;end if;return null;
end$$;
create trigger kx_fighter_athlete_hidden after update of visible,withdrawn_at on public.kx_sport_athletes_r280 for each row execute function kx_club_fighter_private.athlete_hidden();
-- Wrap the original linkage, keeping private card consent entirely separate and optional.
create function public.kx_club_fighter_accept_invitation_v1(p_codigo text,p_notice_version text,p_policy_version text,p_notice_read boolean,p_authorize boolean,p_print_copy boolean,p_club_privacy_id uuid,p_club_privacy_digest text,p_directory_authorize boolean,p_directory_version text) returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.invitaciones_club; result jsonb; outcome text:='not_requested';
begin
 if p_directory_authorize is null then raise exception 'DIRECTORY_DELEGATION_NOTICE_REQUIRED';end if;
 i:=kx_club_card_onboarding_private.invite(p_codigo);
 result:=public.kx_club_card_accept_invitation_v1(p_codigo,p_notice_version,p_policy_version,p_notice_read,p_authorize,p_print_copy,p_club_privacy_id,p_club_privacy_digest);
 if result->>'ok' is distinct from 'true' or result->>'club_id' is distinct from i.club_id::text or result->>'socio_id' is distinct from i.socio_id::text then raise exception 'DIRECTORY_LINKAGE_SCOPE';end if;
 if result->>'modo'='alumno' and kx_club_fighter_private.active_holder(i.club_id,i.socio_id,auth.uid()) and p_directory_version='club-directory-delegation-v1-20261226' then
 insert into kx_club_fighter_private.publication_choices(invitation_id,club_id,socio_id,account_id,allowed,version) values(i.id,i.club_id,i.socio_id,auth.uid(),p_directory_authorize,p_directory_version);
 end if;
 if p_directory_authorize then
 begin
 perform kx_club_fighter_private.create_grant(i.club_id,i.socio_id,'invitation',p_directory_version,true,null,i.id);outcome:='authorized';
 exception when others then outcome:='needs_review';end;
 end if;return result||jsonb_build_object('directory_authorization',outcome);
end$$;
revoke all on all functions in schema kx_club_fighter_private from public,anon,authenticated,service_role;
revoke all on function public.kx_club_fighter_grant_v1(uuid,uuid,text,boolean),public.kx_club_fighter_attest_v1(uuid,uuid,uuid,text,boolean),public.kx_club_fighter_external_attest_v1(uuid,uuid,uuid,date,date,text,boolean),public.kx_club_fighter_documents_v1(uuid,uuid),public.kx_club_fighter_grants_mine_v1(),public.kx_club_fighter_revoke_v1(uuid),public.kx_club_fighter_manager_grant_v1(uuid,uuid),public.kx_club_fighter_publish_v1(uuid,uuid,uuid,integer,text,text[],text,numeric),public.kx_club_fighter_accept_invitation_v1(text,text,text,boolean,boolean,boolean,uuid,text,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_fighter_grant_v1(uuid,uuid,text,boolean),public.kx_club_fighter_attest_v1(uuid,uuid,uuid,text,boolean),public.kx_club_fighter_external_attest_v1(uuid,uuid,uuid,date,date,text,boolean),public.kx_club_fighter_documents_v1(uuid,uuid),public.kx_club_fighter_grants_mine_v1(),public.kx_club_fighter_revoke_v1(uuid),public.kx_club_fighter_manager_grant_v1(uuid,uuid),public.kx_club_fighter_publish_v1(uuid,uuid,uuid,integer,text,text[],text,numeric),public.kx_club_fighter_accept_invitation_v1(text,text,text,boolean,boolean,boolean,uuid,text,boolean,text) to authenticated;
notify pgrst,'reload schema';
commit;
