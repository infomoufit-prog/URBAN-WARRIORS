-- Additive draft only: no old-table alterations, backfill, triggers or public grants.
begin;
create table public.kx_sport_card_completion_r288 (
 athlete_id uuid primary key,
 mode text not null check(mode in ('independent','affiliated')),
 club_id uuid,
 federation_id uuid,
 completed_at timestamptz not null default statement_timestamp(),
 check ((mode='independent' and club_id is null and federation_id is null)
 or (mode='affiliated' and (club_id is not null or federation_id is not null)))
);
alter table public.kx_sport_card_completion_r288 enable row level security;
revoke all on public.kx_sport_card_completion_r288 from public,anon,authenticated;
create function public.kx_sport_card_evaluate_r288(p_card public.kx_sport_athletes_r280,p_mode text,p_club uuid,p_federation uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(exists (select 1 from public.kombax_account_private_r117 a join public.perfiles_kombax_directos d on d.perfil_id=a.perfil_id
 where a.perfil_id=p_card.account_id and d.id=p_card.competitor_id and d.tipo='competidor' and d.estado='activo'
 and a.fecha_nacimiento<=(current_date-interval '18 years')::date)
 and p_card.portrait_storage_key ~ ('^'||p_card.id::text||'/[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}[.]jpg$')
 and exists(select 1 from storage.objects o where o.bucket_id='kx-sport-carnet' and o.name=p_card.portrait_storage_key)
 and case p_mode
 when 'independent' then p_club is null and p_federation is null
 when 'affiliated' then (p_club is not null or p_federation is not null)
 and (p_club is null or (
 exists(select 1 from public.kx_sport_card_proposals_r287 p where p.org_kind='club' and p.org_id=p_club and p.competitor_id=p_card.competitor_id and p.status='accepted')
 and public.kx_sport_card_org_r287(p_club,'club',p_card.competitor_id) is not null))
 and (p_federation is null or public.kx_sport_card_org_r287(p_federation,'federacion',p_card.competitor_id) is not null)
 else false end,false)
$$;
create function public.kx_sport_card_complete_r288(p_athlete uuid,p_mode text,p_club uuid default null,p_federation uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.kx_sport_athletes_r280;
begin
 select * into a from public.kx_sport_athletes_r280 where id=p_athlete and account_id=auth.uid();
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 if not public.kx_sport_card_evaluate_r288(a,p_mode,p_club,p_federation) then raise exception 'CARD_REQUIREMENTS_NOT_MET';end if;
 insert into public.kx_sport_card_completion_r288(athlete_id,mode,club_id,federation_id)
 values(a.id,p_mode,p_club,p_federation)
 on conflict(athlete_id) do update set mode=excluded.mode,club_id=excluded.club_id,federation_id=excluded.federation_id,completed_at=statement_timestamp();
 return true;
end $$;
create function public.kx_sport_card_completion_status_r288(p_athlete uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('completed',coalesce(c.athlete_id is not null and public.kx_sport_card_evaluate_r288(a,c.mode,c.club_id,c.federation_id),false),
 'mode',c.mode,'club_id',c.club_id,'federation_id',c.federation_id,'publication_enabled',false)
 from public.kx_sport_athletes_r280 a left join public.kx_sport_card_completion_r288 c on c.athlete_id=a.id
 where a.id=p_athlete and a.account_id=auth.uid()
$$;
revoke all on function public.kx_sport_card_evaluate_r288(public.kx_sport_athletes_r280,text,uuid,uuid),public.kx_sport_card_complete_r288(uuid,text,uuid,uuid),public.kx_sport_card_completion_status_r288(uuid) from public,anon,authenticated;
grant execute on function public.kx_sport_card_complete_r288(uuid,text,uuid,uuid),public.kx_sport_card_completion_status_r288(uuid) to authenticated;
create function public.kx_sport_card_completion_options_r288(p_athlete uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'photo_ready',coalesce(a.portrait_storage_key ~ ('^'||a.id::text||'/[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}[.]jpg$')
 and exists(select 1 from storage.objects o where o.bucket_id='kx-sport-carnet' and o.name=a.portrait_storage_key),false),
 'clubs',coalesce((select jsonb_agg(jsonb_build_object('id',p.org_id,'name',n.name) order by n.name,p.org_id) from public.kx_sport_card_proposals_r287 p
 cross join lateral (select public.kx_sport_card_org_r287(p.org_id,'club',a.competitor_id) name) n
 where p.competitor_id=a.competitor_id and p.org_kind='club' and p.status='accepted' and n.name is not null),'[]'::jsonb),
 'federations',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.nombre_publico) order by d.nombre_publico,d.id) from public.perfiles_kombax_directos d
 where d.tipo='federacion' and public.kx_sport_card_org_r287(d.id,'federacion',a.competitor_id) is not null),'[]'::jsonb),
 'publication_enabled',false)
 from public.kx_sport_athletes_r280 a join public.perfiles_kombax_directos d on d.id=a.competitor_id and d.perfil_id=a.account_id
 join public.kombax_account_private_r117 p on p.perfil_id=a.account_id
 where a.id=p_athlete and a.account_id=auth.uid() and d.tipo='competidor' and d.estado='activo'
 and p.fecha_nacimiento<=(current_date-interval '18 years')::date
$$;
revoke all on function public.kx_sport_card_completion_options_r288(uuid) from public,anon,authenticated;
grant execute on function public.kx_sport_card_completion_options_r288(uuid) to authenticated;
commit;
