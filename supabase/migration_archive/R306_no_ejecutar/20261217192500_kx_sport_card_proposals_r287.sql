begin;
create table public.kx_sport_card_proposals_r287 (
 id uuid primary key default gen_random_uuid(), org_id uuid not null,
 org_kind text not null check(org_kind in ('club','federacion')),
 competitor_id uuid not null references public.perfiles_kombax_directos(id) on delete cascade,
 proposer uuid references public.perfiles(id) on delete set null,
 display_name text not null check(length(display_name) between 1 and 100),
 status text not null default 'requested' check(status in ('requested','accepted','declined','withdrawn')),
 show_on_card boolean not null default false,
 created_at timestamptz not null default now(), unique(org_kind,org_id,competitor_id)
);
alter table public.kx_sport_card_proposals_r287 enable row level security;
revoke all on public.kx_sport_card_proposals_r287 from public,anon,authenticated;
alter table public.kx_sport_athletes_r280 add column creation_proposal_r287 uuid references public.kx_sport_card_proposals_r287(id) on delete set null;
create function public.kx_sport_card_org_r287(p_org uuid,p_kind text,p_competitor uuid,p_actor uuid default null)
returns text language sql stable security definer set search_path='' as $$
 select case p_kind when 'club' then (
 select c.nombre from public.clubes c
 join public.perfiles_kombax_directos d on d.id=p_competitor
 where c.id=p_org and c.activo and exists (select 1 from public.socios s where s.club_id=c.id and s.perfil_id=d.perfil_id and s.estado='activo' and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno')
 and (p_actor is null or exists(select 1 from public.miembros_club m where m.club_id=c.id and m.perfil_id=p_actor and m.activo and m.rol in ('direccion','secretaria')))
 ) when 'federacion' then (
 select f.nombre_publico from public.perfiles_kombax_directos f
 where f.id=p_org and f.tipo='federacion' and f.estado='activo' and f.verificacion_estado='verificado' and (p_actor is null or f.perfil_id=p_actor)
 and exists(select 1 from public.kx_sport_licenses_r280 l join public.kx_sport_athletes_r280 a on a.id=l.athlete_id
 where a.competitor_id=p_competitor and l.issuer_id=f.id and l.kind='competitor' and l.status='verified' and current_date between l.valid_from and l.valid_until)
 ) end;
$$;
create function public.kx_sport_card_propose_r287(p_org uuid,p_kind text,p_competitor uuid,p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.perfiles_kombax_directos d join public.kombax_account_private_r117 a on a.perfil_id=d.perfil_id where d.id=p_competitor and d.tipo='competidor' and d.estado='activo' and a.fecha_nacimiento<=(current_date-interval '18 years')::date)
 or public.kx_sport_card_org_r287(p_org,p_kind,p_competitor,auth.uid()) is null then raise exception 'NOT_AUTHORIZED';end if;
 if nullif(btrim(p_name),'') is null or length(btrim(p_name))>100 then raise exception 'INVALID_NAME';end if;
 insert into public.kx_sport_card_proposals_r287(org_id,org_kind,competitor_id,proposer,display_name)
 values(p_org,p_kind,p_competitor,auth.uid(),btrim(p_name)) on conflict do nothing returning id into v_id;
 if v_id is null then select id into v_id from public.kx_sport_card_proposals_r287 where org_id=p_org and org_kind=p_kind and competitor_id=p_competitor and status='requested';end if;
 if v_id is null then raise exception 'PROPOSAL_ALREADY_RESOLVED';end if;
 return v_id;
end $$;
create function public.kx_sport_card_proposals_r287() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'org_id',p.org_id,'org_kind',p.org_kind,'org_name',n.org_name,'display_name',p.display_name,'status',p.status,'show_on_card',p.show_on_card) order by p.created_at desc),'[]'::jsonb)
 from public.kx_sport_card_proposals_r287 p join public.perfiles_kombax_directos d on d.id=p.competitor_id
 cross join lateral (select public.kx_sport_card_org_r287(p.org_id,p.org_kind,p.competitor_id) org_name) n
 where d.perfil_id=auth.uid() and (n.org_name is not null or p.status='accepted')
$$;
create function public.kx_sport_card_decide_r287(p_proposal uuid,p_action text)
returns uuid language plpgsql security definer set search_path='' as $$
declare p public.kx_sport_card_proposals_r287; v_card uuid;
begin
 if p_action is null or p_action not in ('accepted','declined','withdrawn') then raise exception 'INVALID_ACTION';end if;
 select q.* into p from public.kx_sport_card_proposals_r287 q join public.perfiles_kombax_directos d on d.id=q.competitor_id
 where q.id=p_proposal and d.perfil_id=auth.uid() and d.tipo='competidor' for update of q;
 if not found or (p_action='withdrawn' and p.status not in ('requested','accepted')) or (p_action<>'withdrawn' and p.status<>'requested') then raise exception 'NOT_AUTHORIZED';end if;
 if p_action='accepted' then
 if not exists(select 1 from public.perfiles_kombax_directos d join public.kombax_account_private_r117 a on a.perfil_id=d.perfil_id
 where d.id=p.competitor_id and d.estado='activo' and a.fecha_nacimiento<=(current_date-interval '18 years')::date)
 or p.proposer is null or public.kx_sport_card_org_r287(p.org_id,p.org_kind,p.competitor_id,p.proposer) is null then raise exception 'NOT_AUTHORIZED'; end if;
 insert into public.kx_sport_athletes_r280(account_id,competitor_id,display_name,creation_proposal_r287)
 values(auth.uid(),p.competitor_id,p.display_name,p.id) on conflict(account_id) do nothing returning id into v_card;
 if v_card is null then select id into v_card from public.kx_sport_athletes_r280 where account_id=auth.uid() and competitor_id=p.competitor_id;end if;
 if v_card is null then raise exception 'CARD_IDENTITY_MISMATCH';end if;
 end if;
 update public.kx_sport_card_proposals_r287 set status=p_action,show_on_card=false where id=p.id;
 return v_card;
end $$;
create function public.kx_sport_card_collaboration_r287(p_athlete uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'creation_origin',(select jsonb_build_object('id',p.org_id,'kind',p.org_kind,'name',n.name) from public.kx_sport_card_proposals_r287 p
 cross join lateral (select public.kx_sport_card_org_r287(p.org_id,p.org_kind,p.competitor_id) name) n
 where p.id=a.creation_proposal_r287 and p.status='accepted' and p.show_on_card and n.name is not null),
 'collaborating_clubs',coalesce((select jsonb_agg(jsonb_build_object('id',p.org_id,'name',n.name) order by n.name) from public.kx_sport_card_proposals_r287 p
 cross join lateral (select public.kx_sport_card_org_r287(p.org_id,p.org_kind,p.competitor_id) name) n
 where p.competitor_id=a.competitor_id and p.org_kind='club' and p.status='accepted' and p.show_on_card and n.name is not null),'[]'::jsonb))
 from public.kx_sport_athletes_r280 a where a.id=p_athlete and (a.account_id=auth.uid() or public.kx_sport_card_extensions_r280(a.id) is not null);
$$;
revoke all on function public.kx_sport_card_org_r287(uuid,text,uuid,uuid),public.kx_sport_card_propose_r287(uuid,text,uuid,text),public.kx_sport_card_proposals_r287(),public.kx_sport_card_decide_r287(uuid,text),public.kx_sport_card_collaboration_r287(uuid) from public,anon,authenticated;
grant execute on function public.kx_sport_card_propose_r287(uuid,text,uuid,text),public.kx_sport_card_proposals_r287(),public.kx_sport_card_decide_r287(uuid,text),public.kx_sport_card_collaboration_r287(uuid) to authenticated;
create function public.kx_sport_card_roster_r287(p_org uuid,p_kind text,p_query text default '')
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
 select d.id,d.nombre_publico display_name,not exists(select 1 from public.kx_sport_card_proposals_r287 p where p.org_id=p_org and p.org_kind=p_kind and p.competitor_id=d.id) can_propose
 from public.perfiles_kombax_directos d join public.kombax_account_private_r117 a on a.perfil_id=d.perfil_id
 where auth.uid() is not null and d.tipo='competidor' and d.estado='activo'
 and a.fecha_nacimiento<=(current_date-interval '18 years')::date
 and public.kx_sport_card_org_r287(p_org,p_kind,d.id,auth.uid()) is not null
 and strpos(lower(d.nombre_publico),lower(left(btrim(coalesce(p_query,'')),80)))>0
 order by d.nombre_publico,d.id limit 50
 ) r
$$;
revoke all on function public.kx_sport_card_roster_r287(uuid,text,text) from public,anon,authenticated;
grant execute on function public.kx_sport_card_roster_r287(uuid,text,text) to authenticated;
create function public.kx_sport_card_visibility_r287(p_proposal uuid,p_show boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_show is null then raise exception 'INVALID_ACTION';end if;
 update public.kx_sport_card_proposals_r287 p set show_on_card=p_show
 from public.perfiles_kombax_directos d where p.id=p_proposal and d.id=p.competitor_id
 and d.perfil_id=auth.uid() and p.status='accepted'
 and (not p_show or public.kx_sport_card_org_r287(p.org_id,p.org_kind,p.competitor_id) is not null);
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 return p_show;
end $$;
revoke all on function public.kx_sport_card_visibility_r287(uuid,boolean) from public,anon,authenticated;
grant execute on function public.kx_sport_card_visibility_r287(uuid,boolean) to authenticated;
commit;
