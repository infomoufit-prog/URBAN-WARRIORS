-- Private covers for internal club events. Explicit opt-in linked public poster;
-- never copies/uploads to public storage, never publishes or creates a linkage.
begin;
create schema kx_club_event_cover_20235;
revoke all on schema kx_club_event_cover_20235 from public,anon,authenticated,service_role;
create table kx_club_event_cover_20235.versions(
 id uuid primary key, event_id uuid not null, club_id uuid not null, actor uuid not null,
 mime text not null check(mime in ('image/jpeg','image/png','image/webp')),
 bytes bigint not null check(bytes between 1 and 5242880),
 status text not null check(status in ('reserved','active','retired','cancelled')),
 created_at timestamptz not null default now(),
 foreign key(club_id,event_id) references public.eventos_competicion(club_id,id) on delete cascade
);
create unique index on kx_club_event_cover_20235.versions(event_id) where status='active';
create index on kx_club_event_cover_20235.versions(event_id,created_at);
create table kx_club_event_cover_20235.selected(
 event_id uuid primary key,club_id uuid not null,mode text not null check(mode in('private','linked','none')),version_id uuid references kx_club_event_cover_20235.versions(id) on delete set null,
 updated_at timestamptz not null default now(),updated_by uuid not null,
 foreign key(club_id,event_id) references public.eventos_competicion(club_id,id) on delete cascade
);
alter table kx_club_event_cover_20235.versions enable row level security;
alter table kx_club_event_cover_20235.selected enable row level security;
revoke all on all tables in schema kx_club_event_cover_20235 from public,anon,authenticated,service_role;
create function kx_club_event_cover_20235.can_access(c uuid,e uuid,w boolean) returns boolean language sql stable set search_path='' as $$
 select coalesce(kx_event_publication_private.session_live() and exists(select 1 from public.eventos_competicion i
 join public.clubes cl on cl.id=i.club_id and cl.activo
 join public.miembros_club m on m.club_id=i.club_id and m.perfil_id=auth.uid() and m.activo
 where i.id=e and i.club_id=c and i.ciclo_estado='activo'
 and (case when w or i.estado='borrador' then (m.rol::text in ('direccion','secretaria','monitor') or coalesce(m.coordinacion,false)) and public.app_puede_gestionar_eventos_v033(c)
 else i.estado in ('abierto','cerrado','finalizado','cancelado') end)),false)
$$;
create function kx_club_event_cover_20235.linked_path(c uuid,e uuid) returns text language sql stable set search_path='' as $$
 select o.name from public.kombax_event_connections_v220 l
 join public.kombax_eventos_publicos p on p.id=l.public_event_id
 left join public.kombax_event_visibility_v236 v on v.event_id=p.id
 join storage.objects o on o.bucket_id='kombax-public-media' and o.name=substring(p.cartel_url from '^https://[^/]+/storage/v1/object/public/kombax-public-media/(.*)$')
 where l.internal_event_id=e and l.owner_club_id=c and l.status='connected' and l.authorization_status='approved'
 and p.visibilidad='publico' and coalesce(v.mode,'public')='public' and p.publicado_en<=now()
 and p.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado')
 and kx_event_publication_private.discoverable(p.id) and not exists(select 1 from kx_event_lifecycle_private.actions where event_id=p.id and operation='retire')
 and p.cartel_url ~ '^https://[^/]+/storage/v1/object/public/kombax-public-media/[0-9a-f-]{36}/events/[0-9a-f-]{36}/cartel-[0-9]+-[0-9a-zA-Z-]+[.](jpg|png|webp)$'
 and o.name ~ '^[0-9a-f-]{36}/events/[0-9a-f-]{36}/cartel-[0-9]+-[0-9a-zA-Z-]+[.](jpg|png|webp)$'
 and split_part(o.name,'/',3)=p.id::text
 limit 1
$$;
create function public.app_kx_club_event_cover_storage_20235(p_path text,p_action text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_club_event_cover_20235.versions x
 where p_path=x.club_id::text||'/'||x.event_id::text||'/'||x.id::text
 and ((p_action='insert' and x.status='reserved' and x.actor=auth.uid() and kx_club_event_cover_20235.can_access(x.club_id,x.event_id,true))
 or (p_action='read' and ((x.status='active' and kx_club_event_cover_20235.can_access(x.club_id,x.event_id,false)
 and exists(select 1 from kx_club_event_cover_20235.selected s where s.event_id=x.event_id and s.mode='private' and s.version_id=x.id)) or (x.status in('retired','cancelled') and kx_club_event_cover_20235.can_access(x.club_id,x.event_id,true))))
 or (p_action='delete' and x.status in('retired','cancelled') and kx_club_event_cover_20235.can_access(x.club_id,x.event_id,true))))
$$;
revoke all on function public.app_kx_club_event_cover_storage_20235(text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_club_event_cover_storage_20235(text,text) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('kx-club-event-covers','kx-club-event-covers',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy kx_club_cover_insert_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'kx-club-event-covers' or public.app_kx_club_event_cover_storage_20235(name,'insert'));
create policy kx_club_cover_read_guard on storage.objects as restrictive for select to authenticated using(bucket_id<>'kx-club-event-covers' or public.app_kx_club_event_cover_storage_20235(name,'read'));
create policy kx_club_cover_delete_guard on storage.objects as restrictive for delete to authenticated using(bucket_id<>'kx-club-event-covers' or public.app_kx_club_event_cover_storage_20235(name,'delete'));
create policy kx_club_cover_no_update on storage.objects as restrictive for update to public using(bucket_id<>'kx-club-event-covers') with check(bucket_id<>'kx-club-event-covers');
create policy kx_club_cover_anon_insert on storage.objects as restrictive for insert to anon with check(bucket_id<>'kx-club-event-covers');
create policy kx_club_cover_anon_read on storage.objects as restrictive for select to anon using(bucket_id<>'kx-club-event-covers');
create policy kx_club_cover_anon_delete on storage.objects as restrictive for delete to anon using(bucket_id<>'kx-club-event-covers');
create policy kx_club_cover_insert on storage.objects for insert to authenticated with check(bucket_id='kx-club-event-covers' and public.app_kx_club_event_cover_storage_20235(name,'insert'));
create policy kx_club_cover_read on storage.objects for select to authenticated using(bucket_id='kx-club-event-covers' and public.app_kx_club_event_cover_storage_20235(name,'read'));
create policy kx_club_cover_delete on storage.objects for delete to authenticated using(bucket_id='kx-club-event-covers' and public.app_kx_club_event_cover_storage_20235(name,'delete'));
create function kx_club_event_cover_20235.projection(c uuid,e uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('event_id',e,'can_manage',kx_club_event_cover_20235.can_access(c,e,true),'mode',coalesce(s.mode,'none'),
 'private_path',case when s.mode='private' and x.status='active' then c::text||'/'||e::text||'/'||x.id::text end,
 'linked_path',case when s.mode='linked' then kx_club_event_cover_20235.linked_path(c,e) end,
 'retired_paths',case when kx_club_event_cover_20235.can_access(c,e,true) then (select coalesce(jsonb_agg(o.name),'[]') from kx_club_event_cover_20235.versions z join storage.objects o on o.bucket_id='kx-club-event-covers' and o.name=z.club_id::text||'/'||z.event_id::text||'/'||z.id::text where z.event_id=e and z.club_id=c and z.status in('retired','cancelled')) else '[]'::jsonb end,
 'pending',case when kx_club_event_cover_20235.can_access(c,e,true) then (select coalesce(jsonb_agg(jsonb_build_object('id',z.id,'created_at',z.created_at,'has_upload',exists(select 1 from storage.objects o where o.bucket_id='kx-club-event-covers' and o.name=z.club_id::text||'/'||z.event_id::text||'/'||z.id::text and o.metadata->>'mimetype'=z.mime and (o.metadata->>'size')::bigint=z.bytes))),'[]') from kx_club_event_cover_20235.versions z where z.event_id=e and z.club_id=c and z.actor=auth.uid() and z.status='reserved' and (z.created_at>now()-interval '1 day' or exists(select 1 from storage.objects o where o.bucket_id='kx-club-event-covers' and o.name=z.club_id::text||'/'||z.event_id::text||'/'||z.id::text))) else '[]'::jsonb end,
 'linked_available',case when kx_club_event_cover_20235.can_access(c,e,true) then kx_club_event_cover_20235.linked_path(c,e) is not null else false end)
 from (select 1) q left join kx_club_event_cover_20235.selected s on s.event_id=e and s.club_id=c
 left join kx_club_event_cover_20235.versions x on x.id=s.version_id and x.event_id=e and x.club_id=c
$$;
create function public.app_kx_club_event_cover_list_20235(p_club uuid,p_events uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
 select case when cardinality(p_events) between 1 and 60 then
 coalesce((select jsonb_agg(kx_club_event_cover_20235.projection(p_club,e)) from (select distinct unnest(p_events) e) q where kx_club_event_cover_20235.can_access(p_club,e,false)),'[]') else '[]'::jsonb end
$$;
create function public.app_kx_club_event_cover_20235(p_club uuid,p_event uuid,p_action text,p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid();r uuid;v kx_club_event_cover_20235.versions;typ text;sz bigint;newmode text;
begin
 if jsonb_typeof(p) is distinct from 'object' then raise exception 'CLUB_COVER_INVALID';end if;
 perform 1 from public.eventos_competicion where id=p_event and club_id=p_club for update;
 if not found or not kx_club_event_cover_20235.can_access(p_club,p_event,true) then raise exception 'CLUB_COVER_DENIED' using errcode='42501';end if;
 r:=(p->>'id')::uuid;
 if p_action='reserve' then
 typ:=p->>'mime';sz:=(p->>'bytes')::bigint;
 if r is null or typ is null or sz is null or typ not in('image/jpeg','image/png','image/webp') or sz not between 1 and 5242880 then raise exception 'CLUB_COVER_INVALID';end if;
 select * into v from kx_club_event_cover_20235.versions where id=r;
 if found then
 if v.actor<>a or v.event_id<>p_event or v.club_id<>p_club or v.mime<>typ or v.bytes<>sz or v.status not in('reserved','active') then raise exception 'CLUB_COVER_CONFLICT';end if;
 return jsonb_build_object('id',r,'status',v.status,'path',p_club::text||'/'||p_event::text||'/'||r::text);
 end if;
 if (select count(*) from kx_club_event_cover_20235.versions where event_id=p_event and created_at>now()-interval '1 day')>=10 or
 (select count(*) from kx_club_event_cover_20235.versions x join storage.objects o on o.bucket_id='kx-club-event-covers' and o.name=x.club_id::text||'/'||x.event_id::text||'/'||x.id::text where x.event_id=p_event)>=20 then raise exception 'CLUB_COVER_LIMIT';end if;
 insert into kx_club_event_cover_20235.versions(id,event_id,club_id,actor,mime,bytes,status) values(r,p_event,p_club,a,typ,sz,'reserved');
 return jsonb_build_object('id',r,'status','reserved','path',p_club::text||'/'||p_event::text||'/'||r::text);
 elsif p_action='finalize' then
 select * into v from kx_club_event_cover_20235.versions where id=r and event_id=p_event and club_id=p_club and actor=a;
 if v.id is null or v.status not in('reserved','active') then raise exception 'CLUB_COVER_DENIED' using errcode='42501';end if;
 if v.status='active' then return kx_club_event_cover_20235.projection(p_club,p_event);end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='kx-club-event-covers' and o.name=p_club::text||'/'||p_event::text||'/'||r::text and o.metadata->>'mimetype'=v.mime and (o.metadata->>'size')::bigint=v.bytes) then raise exception 'CLUB_COVER_UPLOAD_UNVERIFIED';end if;
 update kx_club_event_cover_20235.versions set status='retired' where event_id=p_event and status='active';
 update kx_club_event_cover_20235.versions set status='active' where id=r;
 newmode:='private';
 elsif p_action='cancel_pending' then
 update kx_club_event_cover_20235.versions set status='cancelled' where id=r and actor=a and event_id=p_event and club_id=p_club and status='reserved' and created_at<=now()-interval '1 hour';
 if not found then raise exception 'CLUB_COVER_DENIED' using errcode='42501';end if;
 return kx_club_event_cover_20235.projection(p_club,p_event);
 elsif p_action in('linked','none') then
 if p_action='linked' and kx_club_event_cover_20235.linked_path(p_club,p_event) is null then raise exception 'CLUB_COVER_NO_PUBLIC_LINK';end if;
 update kx_club_event_cover_20235.versions set status='retired' where event_id=p_event and status='active';
 newmode:=p_action;r:=null;
 else raise exception 'CLUB_COVER_INVALID';end if;
 insert into kx_club_event_cover_20235.selected(event_id,club_id,mode,version_id,updated_by)
 values(p_event,p_club,newmode,r,a) on conflict(event_id) do update set mode=excluded.mode,version_id=excluded.version_id,updated_by=a,updated_at=clock_timestamp();
 return kx_club_event_cover_20235.projection(p_club,p_event);
end $$;
revoke all on all functions in schema kx_club_event_cover_20235 from public,anon,authenticated,service_role;
revoke all on function public.app_kx_club_event_cover_list_20235(uuid,uuid[]),public.app_kx_club_event_cover_20235(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_club_event_cover_list_20235(uuid,uuid[]),public.app_kx_club_event_cover_20235(uuid,uuid,text,jsonb) to authenticated;
commit;
