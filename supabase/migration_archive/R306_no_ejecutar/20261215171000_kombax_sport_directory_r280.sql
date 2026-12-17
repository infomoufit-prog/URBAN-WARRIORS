-- Candidate only. Independent public projection for authenticated users; no real-data import.
begin;
create table if not exists public.kx_sport_athletes_r280(
 id uuid primary key default gen_random_uuid(), account_id uuid not null unique references public.perfiles(id),
 competitor_id uuid not null unique references public.perfiles_kombax_directos(id),
 display_name text not null check(length(display_name) between 1 and 100), zone text not null default '',
 visible boolean not null default false, social_opt_in boolean not null default false,
 fights integer check(fights between 0 and 99999), wins integer check(wins between 0 and 99999),
 losses integer check(losses between 0 and 99999), draws integer check(draws between 0 and 99999),
 check (fights is null or coalesce(wins,0)+coalesce(losses,0)+coalesce(draws,0)<=fights),
 updated_at timestamptz not null default now());
create table if not exists public.kx_sport_licenses_r280(
 id uuid primary key default gen_random_uuid(), athlete_id uuid not null references public.kx_sport_athletes_r280(id),
 issuer_id uuid not null references public.perfiles_kombax_directos(id), external_ref text not null,
 discipline text not null, category text not null default '', season text not null,
 kind text not null check(kind in ('competitor','coach','other')),
 valid_from date not null, valid_until date not null check(valid_until>=valid_from),
 status text not null default 'pending' check(status in ('declared','pending','verified','revoked')),
 verified_at timestamptz, verified_by uuid, updated_at timestamptz not null default now(),
 unique(issuer_id,external_ref,season,discipline,kind));
create table if not exists public.kx_sport_audit_r280(id uuid primary key default gen_random_uuid(),actor uuid not null,issuer_id uuid,athlete_id uuid,operation text not null,license_id uuid,created_at timestamptz not null default now());
create table if not exists public.kx_sport_review_r280(id uuid primary key default gen_random_uuid(),issuer_id uuid not null,external_ref text not null,reason text not null,created_at timestamptz not null default now(),unique(issuer_id,external_ref));
alter table public.kx_sport_athletes_r280 enable row level security;
alter table public.kx_sport_licenses_r280 enable row level security;
alter table public.kx_sport_audit_r280 enable row level security;
alter table public.kx_sport_review_r280 enable row level security;
revoke all on public.kx_sport_athletes_r280,public.kx_sport_licenses_r280,public.kx_sport_audit_r280,public.kx_sport_review_r280 from public,anon,authenticated;

create or replace function public.kx_sport_mine_r280(p_competitor uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.kx_sport_athletes_r280;
begin
 if auth.uid() is null or not exists(select 1 from public.perfiles_kombax_directos d where d.id=p_competitor and d.perfil_id=auth.uid() and d.tipo='competidor') then raise exception 'NOT_AUTHORIZED';end if;
 select * into a from public.kx_sport_athletes_r280 where account_id=auth.uid();
 return jsonb_build_object('athlete',to_jsonb(a),'licenses',coalesce((select jsonb_agg(jsonb_build_object('discipline',l.discipline,'kind',l.kind,'season',l.season,'status',case when l.status='verified' and l.valid_until<current_date then 'expired' else l.status end,'issuer',d.nombre_publico,'valid_until',l.valid_until)) from public.kx_sport_licenses_r280 l join public.perfiles_kombax_directos d on d.id=l.issuer_id where l.athlete_id=a.id),'[]'::jsonb));
end $$;
create or replace function public.kx_sport_save_r280(p_competitor uuid,p_name text,p_zone text,p_visible boolean,p_social boolean,p_fights integer,p_wins integer,p_losses integer,p_draws integer) returns uuid language plpgsql security definer set search_path='' as $$
declare aid uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.perfiles_kombax_directos d where d.id=p_competitor and d.perfil_id=auth.uid() and d.tipo='competidor' and d.estado='activo') then raise exception 'NOT_AUTHORIZED';end if;
 if p_visible and not exists(select 1 from public.kombax_account_private_r117 a where a.perfil_id=auth.uid() and a.fecha_nacimiento<=(current_date-interval '18 years')::date) then raise exception 'ADULT_REQUIRED';end if;
 if p_fights is null and (p_wins is not null or p_losses is not null or p_draws is not null) then raise exception 'TOTAL_REQUIRED';end if;
 insert into public.kx_sport_athletes_r280(account_id,competitor_id,display_name,zone,visible,social_opt_in,fights,wins,losses,draws) values(auth.uid(),p_competitor,left(trim(p_name),100),left(trim(coalesce(p_zone,'')),80),coalesce(p_visible,false),coalesce(p_social,false),p_fights,p_wins,p_losses,p_draws)
 on conflict(account_id) do update set display_name=excluded.display_name,zone=excluded.zone,visible=excluded.visible,social_opt_in=excluded.social_opt_in,fights=excluded.fights,wins=excluded.wins,losses=excluded.losses,draws=excluded.draws,updated_at=now() returning id into aid;
 insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(auth.uid(),aid,'athlete.save');return aid;
end $$;

-- Initially restrict federation issuance to the authenticated owner of a verified federation.
-- Delegate finer scopes only when the canonical R33 license capabilities have been reconciled.
create or replace function public.kx_sport_issuer_authorized_r280(p_issuer uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.perfiles_kombax_directos d where d.id=p_issuer and d.perfil_id=auth.uid() and d.tipo='federacion' and d.estado='activo' and d.verificacion_estado='verificado')
$$;
create or replace function public.kx_sport_import_r280(p_issuer uuid,p_athlete uuid,p_ref text,p_discipline text,p_category text,p_season text,p_kind text,p_from date,p_until date) returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.kx_sport_licenses_r280; lid uuid;
begin
 if not public.kx_sport_issuer_authorized_r280(p_issuer) then raise exception 'NOT_AUTHORIZED';end if;
 if length(trim(coalesce(p_ref,''))) not between 1 and 120 or length(trim(coalesce(p_discipline,''))) not between 1 and 80 or length(trim(coalesce(p_season,''))) not between 1 and 40 or p_kind not in ('competitor','coach','other') or p_from is null or p_until is null or p_until<p_from then raise exception 'INVALID_LICENSE';end if;
 perform pg_advisory_xact_lock(hashtext(p_issuer::text||':'||trim(p_ref)));
 select * into l from public.kx_sport_licenses_r280 where issuer_id=p_issuer and external_ref=trim(p_ref) and season=trim(p_season) and discipline=trim(p_discipline) and kind=p_kind;
 if p_athlete is null or not exists(select 1 from public.kx_sport_athletes_r280 a where a.id=p_athlete) or (l.id is not null and l.athlete_id<>p_athlete) then
   insert into public.kx_sport_review_r280(issuer_id,external_ref,reason) values(p_issuer,trim(p_ref),'explicit_match_required') on conflict(issuer_id,external_ref) do nothing;
   return jsonb_build_object('status','review');
 end if;
 if l.id is not null then return jsonb_build_object('status','existing','license_id',l.id);end if;
 insert into public.kx_sport_licenses_r280(athlete_id,issuer_id,external_ref,discipline,category,season,kind,valid_from,valid_until) values(p_athlete,p_issuer,trim(p_ref),trim(p_discipline),left(coalesce(p_category,''),80),trim(p_season),p_kind,p_from,p_until) returning id into lid;
 insert into public.kx_sport_audit_r280(actor,issuer_id,athlete_id,operation,license_id) values(auth.uid(),p_issuer,p_athlete,'license.import',lid);
 return jsonb_build_object('status','pending','license_id',lid);
end $$;
create or replace function public.kx_sport_review_license_r280(p_issuer uuid,p_license uuid,p_status text) returns boolean language plpgsql security definer set search_path='' as $$
declare a uuid;
begin
 if not public.kx_sport_issuer_authorized_r280(p_issuer) or p_status not in ('verified','revoked') then raise exception 'NOT_AUTHORIZED';end if;
 update public.kx_sport_licenses_r280 set status=p_status,verified_at=case when p_status='verified' then now() else verified_at end,verified_by=case when p_status='verified' then auth.uid() else verified_by end,updated_at=now() where id=p_license and issuer_id=p_issuer and (status<>'revoked' or p_status='revoked') returning athlete_id into a;
 if a is null then raise exception 'NOT_AUTHORIZED';end if;
 insert into public.kx_sport_audit_r280(actor,issuer_id,athlete_id,operation,license_id) values(auth.uid(),p_issuer,a,'license.'||p_status,p_license);return true;
end $$;
-- One projection shared by search and direct detail. No contact, DOB, full license number or technical evidence.
create or replace function public.kx_sport_directory_r280(p_id uuid default null,p_query text default '',p_issuer uuid default null,p_discipline text default '',p_zone text default '',p_validity text default 'all') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 if p_validity not in ('all','current','expired','revoked','pending') then raise exception 'INVALID_FILTER';end if;
 select coalesce(jsonb_agg(x.row),'[]'::jsonb) into result from (
 select jsonb_build_object('id',a.id,'name',a.display_name,'zone',a.zone,'fights',a.fights,'wins',a.wins,'losses',a.losses,'draws',a.draws,'record_source','declared',
 'social_id',case when a.social_opt_in then (select s.id from public.kombax_social_perfiles s where s.perfil_directo_id=a.competitor_id and s.visible and s.estado='activo' limit 1) else null end,
 'licenses',coalesce((select jsonb_agg(jsonb_build_object('issuer_id',d.id,'issuer',d.nombre_publico,'discipline',l.discipline,'category',l.category,'kind',l.kind,'season',l.season,'valid_from',l.valid_from,'valid_until',l.valid_until,'status',case when l.status='verified' and l.valid_until<current_date then 'expired' when l.status='verified' and l.valid_from>current_date then 'pending' when l.status='verified' and (d.estado<>'activo' or d.verificacion_estado<>'verificado') then 'pending' else l.status end)) from public.kx_sport_licenses_r280 l join public.perfiles_kombax_directos d on d.id=l.issuer_id where l.athlete_id=a.id),'[]'::jsonb)) row
 from public.kx_sport_athletes_r280 a join public.perfiles_kombax_directos c on c.id=a.competitor_id and c.estado='activo' and c.tipo='competidor'
 where a.visible and exists(select 1 from public.kombax_account_private_r117 b where b.perfil_id=a.account_id and b.fecha_nacimiento<=(current_date-interval '18 years')::date)
 and (p_id is null or a.id=p_id) and (p_query='' or a.display_name ilike '%'||left(p_query,100)||'%') and (p_zone='' or a.zone ilike '%'||left(p_zone,80)||'%')
 and ((p_issuer is null and p_discipline='' and p_validity='all') or exists(select 1 from public.kx_sport_licenses_r280 l join public.perfiles_kombax_directos i on i.id=l.issuer_id where l.athlete_id=a.id and (p_issuer is null or l.issuer_id=p_issuer) and (p_discipline='' or l.discipline ilike '%'||left(p_discipline,80)||'%') and (p_validity='all' or p_validity='current' and l.status='verified' and current_date between l.valid_from and l.valid_until and i.estado='activo' and i.verificacion_estado='verificado' or p_validity='expired' and l.status='verified' and l.valid_until<current_date or p_validity='revoked' and l.status='revoked' or p_validity='pending' and l.status in ('declared','pending'))))
 order by a.display_name,a.id limit 100) x;
 return result;
end $$;
revoke all on function public.kx_sport_mine_r280(uuid),public.kx_sport_save_r280(uuid,text,text,boolean,boolean,integer,integer,integer,integer),public.kx_sport_import_r280(uuid,uuid,text,text,text,text,text,date,date),public.kx_sport_review_license_r280(uuid,uuid,text),public.kx_sport_directory_r280(uuid,text,uuid,text,text,text),public.kx_sport_issuer_authorized_r280(uuid) from public,anon;
grant execute on function public.kx_sport_mine_r280(uuid),public.kx_sport_save_r280(uuid,text,text,boolean,boolean,integer,integer,integer,integer),public.kx_sport_import_r280(uuid,uuid,text,text,text,text,text,date,date),public.kx_sport_review_license_r280(uuid,uuid,text),public.kx_sport_directory_r280(uuid,text,uuid,text,text,text) to authenticated;
create or replace function public.kx_sport_issuer_list_r280(p_issuer uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.kx_sport_issuer_authorized_r280(p_issuer) then raise exception 'NOT_AUTHORIZED';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'name',a.display_name,'discipline',l.discipline,'kind',l.kind,'season',l.season,'status',l.status,'valid_until',l.valid_until)) from public.kx_sport_licenses_r280 l join public.kx_sport_athletes_r280 a on a.id=l.athlete_id where l.issuer_id=p_issuer),'[]'::jsonb);
end $$;
create or replace function public.kx_sport_by_social_r280(p_social uuid) returns uuid language plpgsql stable security definer set search_path='' as $$
declare aid uuid;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 select a.id into aid from public.kx_sport_athletes_r280 a join public.kombax_social_perfiles s on s.perfil_directo_id=a.competitor_id where s.id=p_social and s.visible and s.estado='activo' and a.social_opt_in and a.visible;
 if aid is null or jsonb_array_length(public.kx_sport_directory_r280(aid))=0 then return null;end if;return aid;
end $$;
revoke all on function public.kx_sport_issuer_list_r280(uuid),public.kx_sport_by_social_r280(uuid) from public,anon;
grant execute on function public.kx_sport_issuer_list_r280(uuid),public.kx_sport_by_social_r280(uuid) to authenticated;
commit;
