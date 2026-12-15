begin;
alter table public.kx_sport_athletes_r280
 add column if not exists show_age boolean not null default false,
 add column if not exists show_history boolean not null default false,
 add column if not exists allow_opponent_link boolean not null default false,
 add column if not exists competition_level text not null default '' check (competition_level in ('','amateur','semi_pro','professional','elite')),
 add column if not exists public_club text not null default '' check (length(public_club)<=100);
create table if not exists public.kx_sport_bouts_r280 (
 id uuid primary key default gen_random_uuid(),
 athlete_id uuid not null references public.kx_sport_athletes_r280(id) on delete cascade,
 opponent_athlete_id uuid references public.kx_sport_athletes_r280(id) on delete set null,
 bout_date date not null, event_name text not null check(length(event_name) between 1 and 120),
 discipline text not null check(length(discipline) between 1 and 80),
 outcome text not null check (outcome in ('win','loss','draw','no_contest')),
 check (athlete_id is distinct from opponent_athlete_id),
 unique(athlete_id,bout_date,event_name,discipline,opponent_athlete_id)
);
alter table public.kx_sport_bouts_r280 enable row level security;
revoke all on public.kx_sport_bouts_r280 from public,anon,authenticated;

create or replace function public.kx_sport_save_card_r280(p_competitor uuid,p_name text,p_zone text,p_visible boolean,p_social boolean,p_fights integer,p_wins integer,p_losses integer,p_draws integer,p_show_age boolean,p_show_history boolean,p_allow_opponent_link boolean,p_level text,p_club text)
returns uuid language plpgsql security definer set search_path='' as $$
declare aid uuid;
begin
 aid:=public.kx_sport_save_r280(p_competitor,p_name,p_zone,p_visible,p_social,p_fights,p_wins,p_losses,p_draws);
 update public.kx_sport_athletes_r280 set show_age=coalesce(p_show_age,false),show_history=coalesce(p_show_history,false),allow_opponent_link=coalesce(p_allow_opponent_link,false),competition_level=coalesce(p_level,''),public_club=left(trim(coalesce(p_club,'')),100)
 where id=aid and account_id=auth.uid();
 return aid;
end $$;

create or replace function public.kx_sport_my_bouts_r280(p_competitor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare aid uuid;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select id into aid from public.kx_sport_athletes_r280 where account_id=auth.uid() and competitor_id=p_competitor;
 if aid is null then raise exception 'SPORT_CARD_REQUIRED'; end if;
 return coalesce((select jsonb_agg(to_jsonb(b)-'athlete_id' order by b.bout_date desc,b.id) from public.kx_sport_bouts_r280 b where b.athlete_id=aid),'[]'::jsonb);
end $$;

create or replace function public.kx_sport_save_bout_r280(p_competitor uuid,p_id uuid,p_date date,p_event text,p_discipline text,p_outcome text,p_opponent uuid,p_remove boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare aid uuid; result uuid;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select a.id into aid from public.kx_sport_athletes_r280 a join public.perfiles_kombax_directos c on c.id=a.competitor_id and c.tipo='competidor' and c.estado='activo'
 where a.account_id=auth.uid() and a.competitor_id=p_competitor for update of a;
 if aid is null then raise exception 'NOT_AUTHORIZED'; end if;
 if coalesce(p_remove,false) then
  delete from public.kx_sport_bouts_r280 where id=p_id and athlete_id=aid returning id into result;
 else
  if p_date is null or p_date>current_date or p_date<'1900-01-01'::date then raise exception 'INVALID_BOUT_DATE'; end if;
  if p_opponent is not null and (p_opponent=aid or not exists(select 1 from public.kx_sport_athletes_r280 o where o.id=p_opponent and o.allow_opponent_link and jsonb_array_length(public.kx_sport_directory_r280(o.id))>0)) then raise exception 'OPPONENT_NOT_LINKABLE';end if;
  if p_id is null then
   if (select count(*) from public.kx_sport_bouts_r280 where athlete_id=aid)>=1000 then raise exception 'HISTORY_LIMIT'; end if;
   if exists(select 1 from public.kx_sport_bouts_r280 b where b.athlete_id=aid and b.bout_date=p_date and b.event_name=trim(p_event) and b.discipline=trim(p_discipline) and b.opponent_athlete_id is not distinct from p_opponent) then raise exception 'DUPLICATE_BOUT';end if;
   insert into public.kx_sport_bouts_r280(athlete_id,opponent_athlete_id,bout_date,event_name,discipline,outcome) values(aid,p_opponent,p_date,trim(p_event),trim(p_discipline),p_outcome) returning id into result;
  else
   if exists(select 1 from public.kx_sport_bouts_r280 b where b.id<>p_id and b.athlete_id=aid and b.bout_date=p_date and b.event_name=trim(p_event) and b.discipline=trim(p_discipline) and b.opponent_athlete_id is not distinct from p_opponent) then raise exception 'DUPLICATE_BOUT';end if;
   update public.kx_sport_bouts_r280 set opponent_athlete_id=p_opponent,bout_date=p_date,event_name=trim(p_event),discipline=trim(p_discipline),outcome=p_outcome where id=p_id and athlete_id=aid returning id into result;
  end if;
 end if;
 if result is null then raise exception 'NOT_AUTHORIZED'; end if;
 insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(auth.uid(),aid,case when p_remove then 'bout.delete' else 'bout.save' end);
 return result;
end $$;

create or replace function public.kx_sport_catalog_v2_r280(p_query text default '',p_issuer uuid default null,p_issuer_name text default '',p_discipline text default '',p_zone text default '',p_validity text default 'all',p_level text default '',p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 if p_validity not in ('all','current','expired','revoked','pending') then raise exception 'INVALID_FILTER';end if;
 return coalesce((select jsonb_agg(s.card order by s.display_name,s.id) from (
 select a.display_name,a.id,(public.kx_sport_directory_r280(a.id)->0) || jsonb_build_object('level',a.competition_level,'club',a.public_club) card
 from public.kx_sport_athletes_r280 a
 join public.perfiles_kombax_directos d on d.id=a.competitor_id and d.tipo='competidor' and d.estado='activo'
 join public.kombax_account_private_r117 p on p.perfil_id=a.account_id
 where a.visible and p.fecha_nacimiento<=(current_date-interval '18 years')::date
 and (p_query='' or (a.display_name||' '||a.public_club) ilike '%'||left(p_query,100)||'%')
 and (p_zone='' or a.zone ilike '%'||left(p_zone,80)||'%')
 and (p_level='' or a.competition_level=p_level)
 and ((p_issuer is null and p_issuer_name='' and p_discipline='' and p_validity='all') or exists(
 select 1 from public.kx_sport_licenses_r280 l join public.perfiles_kombax_directos f on f.id=l.issuer_id
 where l.athlete_id=a.id and l.kind='competitor'
 and (p_issuer is null or l.issuer_id=p_issuer) and (p_issuer_name='' or f.nombre_publico ilike '%'||left(p_issuer_name,100)||'%')
 and (p_discipline='' or l.discipline ilike '%'||left(p_discipline,80)||'%')
 and (p_validity='all'
 or (p_validity='current' and l.status='verified' and current_date between l.valid_from and l.valid_until and f.estado='activo' and f.verificacion_estado='verificado')
 or (p_validity='expired' and l.status='verified' and l.valid_until<current_date)
 or (p_validity='revoked' and l.status='revoked')
 or (p_validity='pending' and (l.status in ('declared','pending') or (l.status='verified' and l.valid_from>current_date))))))
 order by a.display_name,a.id limit 21 offset greatest(0,least(coalesce(p_offset,0),10000))
 ) s),'[]'::jsonb);
end $$;

create or replace function public.kx_sport_card_v2_r280(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.kx_sport_athletes_r280; base jsonb; age_years integer;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 base:=public.kx_sport_directory_r280(p_id)->0;
 if base is null then return null;end if;
 select * into a from public.kx_sport_athletes_r280 where id=p_id;
 if a.show_age then select extract(year from age(current_date,p.fecha_nacimiento))::integer into age_years from public.kombax_account_private_r117 p where p.perfil_id=a.account_id;end if;
 return base || jsonb_build_object('age',age_years,'club',a.public_club,'level',a.competition_level,'history_visible',a.show_history,
 'history',case when a.show_history then coalesce((
 select jsonb_agg(jsonb_build_object('date',b.bout_date,'event',b.event_name,'discipline',b.discipline,'outcome',b.outcome,'source','declared','opponent',o.display_name,'opponent_id',o.id) order by b.bout_date desc,b.id)
 from public.kx_sport_bouts_r280 b left join public.kx_sport_athletes_r280 o on o.id=b.opponent_athlete_id and o.allow_opponent_link and o.visible and jsonb_array_length(public.kx_sport_directory_r280(o.id))>0 where b.athlete_id=a.id
 ),'[]'::jsonb) else '[]'::jsonb end);
end $$;
revoke all on function public.kx_sport_save_card_r280(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text),public.kx_sport_my_bouts_r280(uuid),public.kx_sport_save_bout_r280(uuid,uuid,date,text,text,text,uuid,boolean),public.kx_sport_catalog_v2_r280(text,uuid,text,text,text,text,text,integer),public.kx_sport_card_v2_r280(uuid) from public,anon;
grant execute on function public.kx_sport_save_card_r280(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text),public.kx_sport_my_bouts_r280(uuid),public.kx_sport_save_bout_r280(uuid,uuid,date,text,text,text,uuid,boolean),public.kx_sport_catalog_v2_r280(text,uuid,text,text,text,text,text,integer),public.kx_sport_card_v2_r280(uuid) to authenticated;
create or replace function public.kx_sport_find_opponents_r280(p_query text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 if length(trim(coalesce(p_query,'')))<2 then return '[]'::jsonb;end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.display_name,'zone',r.zone)) from (
 select a.id,a.display_name,a.zone from public.kx_sport_athletes_r280 a
 join public.perfiles_kombax_directos c on c.id=a.competitor_id and c.tipo='competidor' and c.estado='activo'
 join public.kombax_account_private_r117 p on p.perfil_id=a.account_id
 where a.account_id<>auth.uid() and a.visible and a.allow_opponent_link and p.fecha_nacimiento<=(current_date-interval '18 years')::date
 and a.display_name ilike '%'||left(trim(p_query),100)||'%'
 order by a.display_name,a.id limit 10) r),'[]'::jsonb);
end $$;
revoke all on function public.kx_sport_find_opponents_r280(text) from public,anon;
grant execute on function public.kx_sport_find_opponents_r280(text) to authenticated;

create index if not exists kx_sport_bouts_athlete_date_r280 on public.kx_sport_bouts_r280 (athlete_id,bout_date desc,id);
create index if not exists kx_sport_licenses_athlete_issuer_r280 on public.kx_sport_licenses_r280 (athlete_id,kind,issuer_id,valid_until);
create index if not exists kx_sport_athletes_public_name_r280 on public.kx_sport_athletes_r280 (display_name,id) where visible;

commit;