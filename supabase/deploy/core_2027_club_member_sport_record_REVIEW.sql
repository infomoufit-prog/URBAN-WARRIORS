-- Private sporting preparation for an existing club member. Independent of a public identity.
-- Never creates an account, identity, public directory record, license, or grant.
begin;
create table kx_club_fighter_private.member_sport_records (
 club_id uuid not null references public.clubes(id) on delete cascade,
 socio_id uuid not null references public.socios(id) on delete cascade,
 linked_account uuid references public.perfiles(id) on delete restrict,
 revision bigint not null default 1 check(revision>0),
 sporting_name text not null check(length(sporting_name) between 1 and 100 and sporting_name !~ '[[:cntrl:]]'),
 discipline text not null check(length(discipline) between 1 and 80 and discipline !~ '[[:cntrl:]]'),
 category_kg numeric(5,2) check(category_kg>0 and category_kg<=400),
 fights int check(fights between 0 and 99999),
 wins int check(wins between 0 and 99999), losses int check(losses between 0 and 99999),
 draws int check(draws between 0 and 99999), no_contests int check(no_contests between 0 and 99999),
 check((fights is not null or (wins is null and losses is null and draws is null and no_contests is null)) and coalesce(wins,0)+coalesce(losses,0)+coalesce(draws,0)+coalesce(no_contests,0)<=coalesce(fights,0)),
 updated_at timestamptz not null default now(), updated_by uuid references public.perfiles(id) on delete set null,
 primary key(club_id,socio_id)
);
alter table kx_club_fighter_private.member_sport_records enable row level security;
revoke all on kx_club_fighter_private.member_sport_records from public,anon,authenticated,service_role;
create unique index kx_member_sport_record_account_per_club on kx_club_fighter_private.member_sport_records(club_id,linked_account) where linked_account is not null;
create function kx_club_fighter_private.member_record_actor(p_club uuid) returns boolean language sql stable set search_path='' as $$
 select kx_club_fighter_private.manager(p_club,auth.uid()) and kx_event_publication_private.session_live() and kx_sport_record_private.account_live(auth.uid())
$$;
create function public.kx_club_member_sport_record_read_20237(p_club uuid,p_socio uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.socios; r kx_club_fighter_private.member_sport_records; canonical boolean; linked_ok boolean;
begin
 if not coalesce(kx_club_fighter_private.member_record_actor(p_club),false) then raise exception 'MEMBER_SPORT_FORBIDDEN';end if;
 select * into s from public.socios where club_id=p_club and id=p_socio and estado='activo';if not found then raise exception 'MEMBER_SPORT_FORBIDDEN';end if;
 select * into r from kx_club_fighter_private.member_sport_records where club_id=p_club and socio_id=p_socio;
 canonical:=exists(select 1 from public.kx_sport_athletes_r280 where account_id=s.perfil_id);
 linked_ok:=s.perfil_id is null or (s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno' and (select count(*) from public.socios ss where ss.club_id=p_club and ss.perfil_id=s.perfil_id)=1 and exists(select 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=s.perfil_id and m.activo and m.rol='alumno'));
 if r.linked_account is not null and r.linked_account is distinct from s.perfil_id then raise exception 'MEMBER_SPORT_LINK_CHANGED';end if;
 return jsonb_build_object('member',s.id,'name',trim(concat_ws(' ',s.nombre,s.apellidos)), 'private',true,'canonical',canonical,'editable',coalesce(linked_ok,false) and not canonical,'revision',coalesce(r.revision,0), 'record',case when r.socio_id is not null then jsonb_build_object('sporting_name',r.sporting_name,'discipline',r.discipline,'category_kg',r.category_kg,'fights',r.fights,'wins',r.wins,'losses',r.losses,'draws',r.draws,'no_contests',r.no_contests,'level','amateur') else null end);
end$$;
create function public.kx_club_member_sport_record_save_20237(p_club uuid,p_socio uuid,p_revision bigint,p_name text,p_discipline text,p_weight numeric,p_fights integer,p_wins integer,p_losses integer,p_draws integer,p_nc integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.socios; r kx_club_fighter_private.member_sport_records; v jsonb;
begin
 if not coalesce(kx_club_fighter_private.member_record_actor(p_club),false) then raise exception 'MEMBER_SPORT_FORBIDDEN';end if;
 select * into s from public.socios where club_id=p_club and id=p_socio and estado='activo' for update;if not found then raise exception 'MEMBER_SPORT_FORBIDDEN';end if;
 if s.perfil_id is not null then perform pg_advisory_xact_lock(hashtextextended(s.perfil_id::text,702));end if;
 v:=public.kx_club_member_sport_record_read_20237(p_club,p_socio);
 if not coalesce((v->>'editable')::boolean,false) then raise exception 'MEMBER_SPORT_EXISTING_OR_LINK';end if;
 select * into r from kx_club_fighter_private.member_sport_records where club_id=p_club and socio_id=p_socio for update;
 if p_revision is distinct from coalesce(r.revision,0) then raise exception 'MEMBER_SPORT_STALE';end if;
 if nullif(btrim(p_name),'') is null or nullif(btrim(p_discipline),'') is null or (p_weight is not null and (p_weight::text in ('NaN','Infinity','-Infinity') or p_weight<=0 or p_weight>400 or p_weight<>round(p_weight,2))) then raise exception 'MEMBER_SPORT_INVALID';end if;
 insert into kx_club_fighter_private.member_sport_records(club_id,socio_id,linked_account,sporting_name,discipline,category_kg,fights,wins,losses,draws,no_contests,updated_by)
 values(p_club,p_socio,s.perfil_id,btrim(p_name),btrim(p_discipline),p_weight,p_fights,p_wins,p_losses,p_draws,p_nc,auth.uid())
 on conflict(club_id,socio_id) do update set linked_account=excluded.linked_account,sporting_name=excluded.sporting_name,discipline=excluded.discipline,category_kg=excluded.category_kg,fights=excluded.fights,wins=excluded.wins,losses=excluded.losses,draws=excluded.draws,no_contests=excluded.no_contests,updated_by=excluded.updated_by,updated_at=now(),revision=kx_club_fighter_private.member_sport_records.revision+1;
 return public.kx_club_member_sport_record_read_20237(p_club,p_socio);
end$$;
revoke all on function kx_club_fighter_private.member_record_actor(uuid),public.kx_club_member_sport_record_read_20237(uuid,uuid),public.kx_club_member_sport_record_save_20237(uuid,uuid,bigint,text,text,numeric,integer,integer,integer,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_member_sport_record_read_20237(uuid,uuid),public.kx_club_member_sport_record_save_20237(uuid,uuid,bigint,text,text,numeric,integer,integer,integer,integer,integer) to authenticated;
notify pgrst,'reload schema';
commit;
