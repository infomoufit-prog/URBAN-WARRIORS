begin;
alter table public.kx_sport_athletes_r280
 add column if not exists portrait_storage_key text,
 add column if not exists linked_club_id uuid references public.perfiles_kombax_directos(id) on delete set null;
create table if not exists public.kx_sport_link_requests_r280(
 id uuid primary key default gen_random_uuid(),
 athlete_id uuid not null references public.kx_sport_athletes_r280(id) on delete cascade,
 issuer_id uuid not null references public.perfiles_kombax_directos(id),
 discipline text not null check(length(discipline) between 2 and 80),
 discipline_key text not null,
 status text not null default 'pending' check(status in ('pending','withdrawn','declined','linked')),
 created_at timestamptz not null default now(),changed_at timestamptz not null default now(),
 unique(athlete_id,issuer_id,discipline_key)
);
alter table public.kx_sport_link_requests_r280 enable row level security;
revoke all on public.kx_sport_link_requests_r280 from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('kx-sport-carnet','kx-sport-carnet',false,524288,array['image/jpeg'])
on conflict(id) do nothing;

create or replace function public.kx_sport_portrait_allowed_r280(p_path text,p_write boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select case when auth.uid() is null or p_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then false
 else exists(select 1 from public.kx_sport_athletes_r280 a
 join public.perfiles_kombax_directos c on c.id=a.competitor_id and c.tipo='competidor' and c.estado='activo'
 where a.id::text=split_part(p_path,'/',1)
 and (a.account_id=auth.uid() or (not p_write and a.portrait_storage_key=p_path and a.visible
 and exists(select 1 from public.kombax_account_private_r117 p where p.perfil_id=a.account_id and p.fecha_nacimiento<=(current_date-interval '18 years')::date)))) end
$$;
revoke all on function public.kx_sport_portrait_allowed_r280(text,boolean) from public,anon;
grant execute on function public.kx_sport_portrait_allowed_r280(text,boolean) to authenticated;
drop policy if exists "kx carnet private read" on storage.objects;
create policy "kx carnet private read" on storage.objects for select to authenticated using (bucket_id='kx-sport-carnet' and public.kx_sport_portrait_allowed_r280(name,false));
drop policy if exists "kx carnet owner insert" on storage.objects;
create policy "kx carnet owner insert" on storage.objects for insert to authenticated with check (bucket_id='kx-sport-carnet' and public.kx_sport_portrait_allowed_r280(name,true));
drop policy if exists "kx carnet owner delete" on storage.objects;
create policy "kx carnet owner delete" on storage.objects for delete to authenticated using (bucket_id='kx-sport-carnet' and public.kx_sport_portrait_allowed_r280(name,true));

create or replace function public.kx_sport_portrait_set_r280(p_athlete uuid,p_path text default null)
returns text language plpgsql security definer set search_path='' as $$
declare previous text;
begin
 select portrait_storage_key into previous from public.kx_sport_athletes_r280 where id=p_athlete and account_id=auth.uid() for update;
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 if p_path is not null and (split_part(p_path,'/',1)<>p_athlete::text or not public.kx_sport_portrait_allowed_r280(p_path,true)
 or not exists(select 1 from storage.objects where bucket_id='kx-sport-carnet' and name=p_path)) then raise exception 'INVALID_PORTRAIT'; end if;
 update public.kx_sport_athletes_r280 set portrait_storage_key=p_path where id=p_athlete and account_id=auth.uid();
 insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(auth.uid(),p_athlete,case when p_path is null then 'portrait.remove' else 'portrait.set' end);
 return previous;
end $$;

create or replace function public.kx_sport_find_organizations_r280(p_query text,p_type text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 if p_type not in ('club','federacion') or length(trim(coalesce(p_query,'')))<2 then return '[]'::jsonb;end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.nombre_publico,'kind',r.tipo)) from (
 select id,nombre_publico,tipo from public.perfiles_kombax_directos
 where tipo=p_type and estado='activo' and verificacion_estado='verificado' and nombre_publico ilike '%'||left(trim(p_query),100)||'%'
 order by nombre_publico,id limit 20) r),'[]'::jsonb);
end $$;

create or replace function public.kx_sport_link_club_r280(p_athlete uuid,p_club uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 if p_club is not null and not exists(select 1 from public.perfiles_kombax_directos d where d.id=p_club and d.tipo='club' and d.estado='activo' and d.verificacion_estado='verificado') then raise exception 'CLUB_NOT_AVAILABLE';end if;
 update public.kx_sport_athletes_r280 set linked_club_id=p_club where id=p_athlete and account_id=auth.uid();
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(auth.uid(),p_athlete,case when p_club is null then 'club.unlink' else 'club.self_link' end);
 return true;
end $$;

create or replace function public.kx_sport_request_federation_r280(p_athlete uuid,p_issuer uuid,p_discipline text)
returns uuid language plpgsql security definer set search_path='' as $$
declare req uuid; k text:=public.kx_sport_discipline_key_r280(p_discipline);
begin
 if auth.uid() is null or not exists(select 1 from public.kx_sport_athletes_r280 a join public.kombax_account_private_r117 p on p.perfil_id=a.account_id where a.id=p_athlete and a.account_id=auth.uid() and p.fecha_nacimiento<=(current_date-interval '18 years')::date) then raise exception 'NOT_AUTHORIZED';end if;
 if not exists(select 1 from public.perfiles_kombax_directos d where d.id=p_issuer and d.tipo='federacion' and d.estado='activo' and d.verificacion_estado='verificado') or length(k) not between 2 and 80 then raise exception 'ISSUER_OR_DISCIPLINE_INVALID';end if;
 insert into public.kx_sport_link_requests_r280(athlete_id,issuer_id,discipline,discipline_key) values(p_athlete,p_issuer,left(trim(p_discipline),80),k)
 on conflict(athlete_id,issuer_id,discipline_key) do nothing returning id into req;
 if req is null then select id into req from public.kx_sport_link_requests_r280 where athlete_id=p_athlete and issuer_id=p_issuer and discipline_key=k;
 else insert into public.kx_sport_audit_r280(actor,athlete_id,issuer_id,operation) values(auth.uid(),p_athlete,p_issuer,'federation.request');end if;
 return req;
end $$;

create or replace function public.kx_sport_federation_requests_r280(p_issuer uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or (p_issuer is not null and not public.kx_sport_issuer_authorized_r280(p_issuer)) then raise exception 'NOT_AUTHORIZED';end if;
 return coalesce((select jsonb_agg(x.row) from (select jsonb_build_object('id',r.id,'athlete_id',r.athlete_id,'athlete',a.display_name,'issuer',f.nombre_publico,'discipline',r.discipline,'status',r.status) row
 from public.kx_sport_link_requests_r280 r join public.kx_sport_athletes_r280 a on a.id=r.athlete_id join public.perfiles_kombax_directos f on f.id=r.issuer_id
 where (p_issuer is null and a.account_id=auth.uid()) or (p_issuer is not null and r.issuer_id=p_issuer) order by r.changed_at desc limit 100) x),'[]'::jsonb);
end $$;

create or replace function public.kx_sport_resolve_federation_r280(p_request uuid,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare req public.kx_sport_link_requests_r280;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 select * into req from public.kx_sport_link_requests_r280 where id=p_request and status='pending' for update;
 if req.id is null then raise exception 'NOT_AUTHORIZED';end if;
 if p_action='withdrawn' then
 if not exists(select 1 from public.kx_sport_athletes_r280 where id=req.athlete_id and account_id=auth.uid()) then raise exception 'NOT_AUTHORIZED';end if;
 elsif p_action in ('declined','linked') then
 if not public.kx_sport_issuer_authorized_r280(req.issuer_id) then raise exception 'NOT_AUTHORIZED';end if;
 if p_action='linked' and not exists(select 1 from public.kx_sport_licenses_r280 l where l.issuer_id=req.issuer_id and l.athlete_id=req.athlete_id and l.kind='competitor' and l.status='verified' and current_date between l.valid_from and l.valid_until and public.kx_sport_discipline_key_r280(l.discipline)=req.discipline_key) then raise exception 'VERIFIED_LICENSE_REQUIRED';end if;
 else raise exception 'INVALID_ACTION';end if;
 update public.kx_sport_link_requests_r280 set status=p_action,changed_at=now() where id=req.id;
 insert into public.kx_sport_audit_r280(actor,athlete_id,issuer_id,operation) values(auth.uid(),req.athlete_id,req.issuer_id,'federation.'||p_action);
 return true;
end $$;

create or replace function public.kx_sport_card_extensions_r280(p_athlete uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb; out_card jsonb;
begin
 base:=public.kx_sport_card_geo_r280(p_athlete);
 if base is null then return null;end if;
 select base||jsonb_build_object('portrait_key',a.portrait_storage_key,'linked_club',case when c.id is not null then jsonb_build_object('id',c.id,'name',c.nombre_publico,'source','declared_by_athlete') else null end)
 into out_card from public.kx_sport_athletes_r280 a left join public.perfiles_kombax_directos c on c.id=a.linked_club_id and c.tipo='club' and c.estado='activo' and c.verificacion_estado='verificado' where a.id=p_athlete;
 return out_card;
end $$;
revoke all on function public.kx_sport_portrait_set_r280(uuid,text),public.kx_sport_find_organizations_r280(text,text),public.kx_sport_link_club_r280(uuid,uuid),public.kx_sport_request_federation_r280(uuid,uuid,text),public.kx_sport_federation_requests_r280(uuid),public.kx_sport_resolve_federation_r280(uuid,text),public.kx_sport_card_extensions_r280(uuid) from public,anon;
grant execute on function public.kx_sport_portrait_set_r280(uuid,text),public.kx_sport_find_organizations_r280(text,text),public.kx_sport_link_club_r280(uuid,uuid),public.kx_sport_request_federation_r280(uuid,uuid,text),public.kx_sport_federation_requests_r280(uuid),public.kx_sport_resolve_federation_r280(uuid,text),public.kx_sport_card_extensions_r280(uuid) to authenticated;
commit;
