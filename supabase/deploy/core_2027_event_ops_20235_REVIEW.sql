-- Depends on core_2027_event_staff_invites_20235_REVIEW.sql. No public media/result writes.
begin;
create schema kx_event_ops_20235;
revoke all on schema kx_event_ops_20235 from public,anon,authenticated,service_role;
create table kx_event_ops_20235.notes(
 id uuid primary key,event_id uuid not null references public.kombax_eventos_publicos(id),actor uuid not null,
 kind text not null check(kind in ('fight','coord','media')), title text not null check(length(title) between 3 and 160),
 note text not null default '' check(length(note)<=2000), participant_a uuid,participant_b uuid,
 mime text, bytes bigint, status text not null check(status in ('reserved','submitted','reviewed','rejected','cancelled')),
 created_at timestamptz not null default now(), reviewed_at timestamptz, reviewer uuid,
 check((kind='fight')=(participant_a is not null and participant_b is not null)),
 check((kind='media')=(mime is not null and bytes is not null)),
 check(participant_a is distinct from participant_b or kind<>'fight'),
 check(kind<>'media' or (mime in('image/jpeg','image/png','image/webp','video/mp4','video/webm') and bytes between 1 and 10485760))
);
alter table kx_event_ops_20235.notes enable row level security;
revoke all on kx_event_ops_20235.notes from public,anon,authenticated,service_role;
create index on kx_event_ops_20235.notes(event_id,actor,created_at desc);
create function kx_event_ops_20235.organizer(e uuid,a uuid) returns boolean language sql stable set search_path='' as $$
 select coalesce((select kx_event_staff_20235.issuer_ok(e,a,v.creador_tipo,case when v.creador_tipo='club' then v.creador_club_id else v.creador_perfil_directo_id end)
 and public.app_kombax_eventos_sujeto_puede_organizar_v160(v.creador_tipo,case when v.creador_tipo='club' then v.creador_club_id else v.creador_perfil_directo_id end)
 and kx_event_lifecycle_private.principal(e,v.creador_tipo,case when v.creador_tipo='club' then v.creador_club_id else v.creador_perfil_directo_id end)
 from public.kombax_eventos_publicos v where v.id=e),false)
$$;
create function kx_event_ops_20235.role_for(k text) returns text language sql immutable set search_path='' as $$
 select case k when 'fight' then 'event_fight_registry' when 'coord' then 'event_coordination' when 'media' then 'event_media_registry' end
$$;
create function kx_event_ops_20235.registrations(e uuid) returns table(id uuid,name text,discipline text,category text) language sql stable set search_path='' as $$
 select distinct r.id,r.nombre_publico::text,r.disciplina::text,r.categoria::text
 from public.kombax_evento_participantes_publicos r
 join public.kombax_social_perfiles sp on sp.id=r.competidor_social_profile_id and sp.visible and sp.estado='activo'
 join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id and d.tipo='competidor' and d.estado='activo' and d.publico and d.verificacion_estado='verificado' and d.moderacion_estado='normal'
 join public.kombax_account_private_r117 b on b.perfil_id=d.perfil_id and b.fecha_nacimiento=d.fecha_nacimiento_verificada and b.fecha_nacimiento<=(current_date-interval '18 years')::date
 join auth.users u on u.id=d.perfil_id and u.deleted_at is null and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 join public.kx_sport_athletes_r280 a on a.competitor_id=d.id and a.account_id=d.perfil_id and a.visible
 join public.kombax_fighter_discovery_v221 f on f.competitor_profile_id=d.id and f.social_profile_id=sp.id and f.discoverable
 where r.evento_id=e and r.estado_inscripcion='aceptada' and r.origen='kombax'
$$;
create function public.app_kx_event_ops_storage_20235(path text,action text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(kx_event_publication_private.session_live(),false) and exists(
 select 1 from kx_event_ops_20235.notes n where n.kind='media' and path=n.event_id::text||'/'||n.id::text
 and ((n.actor=auth.uid() and 'event_media_registry'=any(kx_event_staff_20235.roles(n.event_id,auth.uid())) and
 ((action='insert' and n.status='reserved') or (action='read' and n.status in('submitted','reviewed','rejected'))))
 or (action='read' and n.status in('submitted','reviewed','rejected') and kx_event_ops_20235.organizer(n.event_id,auth.uid()))))
$$;
revoke all on function public.app_kx_event_ops_storage_20235(text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_ops_storage_20235(text,text) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('kx-event-ops-private','kx-event-ops-private',false,10485760,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']);
-- Restrictive policies fence bucket against all other permissive storage policies.
create policy kx_event_ops_guard_insert on storage.objects as restrictive for insert to authenticated with check (bucket_id<>'kx-event-ops-private' or public.app_kx_event_ops_storage_20235(name,'insert'));
create policy kx_event_ops_guard_read on storage.objects as restrictive for select to authenticated using (bucket_id<>'kx-event-ops-private' or public.app_kx_event_ops_storage_20235(name,'read'));
create policy kx_event_ops_anon_insert on storage.objects as restrictive for insert to anon with check(bucket_id<>'kx-event-ops-private');
create policy kx_event_ops_anon_read on storage.objects as restrictive for select to anon using(bucket_id<>'kx-event-ops-private');
create policy kx_event_ops_guard_update on storage.objects as restrictive for update to public using(bucket_id<>'kx-event-ops-private') with check(bucket_id<>'kx-event-ops-private');
create policy kx_event_ops_guard_delete on storage.objects as restrictive for delete to public using(bucket_id<>'kx-event-ops-private');
create policy kx_event_ops_allow_insert on storage.objects for insert to authenticated with check(bucket_id='kx-event-ops-private' and public.app_kx_event_ops_storage_20235(name,'insert'));
create policy kx_event_ops_allow_read on storage.objects for select to authenticated using(bucket_id='kx-event-ops-private' and public.app_kx_event_ops_storage_20235(name,'read'));
create function public.app_kx_event_ops_20235(p_event uuid,p_action text,p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); rs text[]; org boolean; n kx_event_ops_20235.notes; r uuid; k text; title text; note text; leftid uuid; rightid uuid; mime text; sz bigint;
begin
 if not coalesce(kx_event_publication_private.session_live(),false) or jsonb_typeof(p) is distinct from 'object' then raise exception 'EVENT_OPS_DENIED' using errcode='42501';end if;
 -- All mutations serialize with staff grant/revocation on event row.
 if p_action<>'list' then perform 1 from public.kombax_eventos_publicos where id=p_event for update;end if;
 rs:=kx_event_staff_20235.roles(p_event,a);org:=kx_event_ops_20235.organizer(p_event,a);
 if not org and not rs && array['event_fight_registry','event_media_registry','event_coordination']::text[] then raise exception 'EVENT_OPS_DENIED' using errcode='42501';end if;
 if p_action='list' then
 return jsonb_build_object('organizer',org,'roles',rs,'registrations',case when org or 'event_fight_registry'=any(rs) then
 (select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select * from kx_event_ops_20235.registrations(p_event) order by name limit 250)x) else '[]'::jsonb end,
 'notes',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'kind',x.kind,'title',x.title,'note',x.note,'status',x.status,'mime',x.mime,'participant_a',x.participant_a,'participant_b',x.participant_b,'created_at',x.created_at,'reviewed_at',x.reviewed_at) order by x.created_at desc),'[]')
 from kx_event_ops_20235.notes x where x.event_id=p_event and ((org and x.status in('submitted','reviewed','rejected')) or (x.actor=a and kx_event_ops_20235.role_for(x.kind)=any(rs)))));
 end if;
 r:=(p->>'id')::uuid;
 if r is null then raise exception 'EVENT_OPS_INVALID';end if;
 select * into n from kx_event_ops_20235.notes x where x.id=r and x.event_id=p_event for update;
 if p_action='review' then
 if not org or n.id is null or n.status<>'submitted' or p->>'decision' not in ('reviewed','rejected') then raise exception 'EVENT_OPS_DENIED' using errcode='42501';end if;
 update kx_event_ops_20235.notes set status=p->>'decision',reviewed_at=clock_timestamp(),reviewer=a where id=r;
 return jsonb_build_object('id',r,'status',p->>'decision');
 end if;
 if p_action='cancel_reservation' then
 if n.id is null or n.actor<>a or n.kind<>'media' or n.status<>'reserved' or not 'event_media_registry'=any(rs)
 or n.created_at>now()-interval '1 hour' or exists(select 1 from storage.objects o where o.bucket_id='kx-event-ops-private' and o.name=p_event::text||'/'||r::text)
 then raise exception 'EVENT_OPS_CANCEL_UNAVAILABLE' using errcode='42501';end if;
 update kx_event_ops_20235.notes set status='cancelled' where id=r;
 return jsonb_build_object('id',r,'status','cancelled');
 end if;
 if p_action='finalize' then
 if n.id is null or n.actor<>a or n.kind<>'media' or not 'event_media_registry'=any(rs) then raise exception 'EVENT_OPS_DENIED' using errcode='42501';end if;
 if n.status='reserved' then
 if not exists(select 1 from storage.objects o where o.bucket_id='kx-event-ops-private' and o.name=p_event::text||'/'||r::text and o.metadata->>'mimetype'=n.mime and (o.metadata->>'size')::bigint=n.bytes) then raise exception 'EVENT_OPS_UPLOAD_UNVERIFIED';end if;
 update kx_event_ops_20235.notes set status='submitted' where id=r;
 return jsonb_build_object('id',r,'status','submitted');
 end if;
 return jsonb_build_object('id',r,'status',n.status);
 end if;
 if p_action is distinct from 'create' or exists(select 1 from jsonb_object_keys(p) j where j not in('id','kind','title','note','participant_a','participant_b','mime','bytes')) then raise exception 'EVENT_OPS_INVALID';end if;
 k:=p->>'kind';title:=btrim(coalesce(p->>'title',''));note:=btrim(coalesce(p->>'note',''));leftid:=nullif(p->>'participant_a','')::uuid;rightid:=nullif(p->>'participant_b','')::uuid;mime:=nullif(p->>'mime','');sz:=(p->>'bytes')::bigint;
 if kx_event_ops_20235.role_for(k) is null or not kx_event_ops_20235.role_for(k)=any(rs) then raise exception 'EVENT_OPS_DENIED' using errcode='42501';end if;
 if length(title) not between 3 and 160 or length(note)>2000 or (k<>'fight' and (leftid is not null or rightid is not null)) or (k<>'media' and (mime is not null or sz is not null)) then raise exception 'EVENT_OPS_INVALID';end if;
 if k='fight' and (leftid is null or rightid is null or leftid=rightid or (select count(distinct id) from kx_event_ops_20235.registrations(p_event) where id in(leftid,rightid))<>2) then raise exception 'EVENT_OPS_INVALID_PARTICIPANTS';end if;
 if k='media' and (mime is null or mime not in('image/jpeg','image/png','image/webp','video/mp4','video/webm') or sz is null or sz not between 1 and 10485760) then raise exception 'EVENT_OPS_INVALID_MEDIA';end if;
 if n.id is not null then
 if n.actor<>a or n.kind<>k or n.title<>title or n.note<>note or n.participant_a is distinct from leftid or n.participant_b is distinct from rightid or n.mime is distinct from mime or n.bytes is distinct from sz then raise exception 'EVENT_OPS_CONFLICT';end if;
 return jsonb_build_object('id',r,'status',n.status);
 end if;
 if (select count(*) from kx_event_ops_20235.notes where event_id=p_event and status<>'cancelled')>=100 or (select count(*) from kx_event_ops_20235.notes where event_id=p_event and actor=a and created_at>now()-interval '1 day')>=20 then raise exception 'EVENT_OPS_LIMIT';end if;
 insert into kx_event_ops_20235.notes(id,event_id,actor,kind,title,note,participant_a,participant_b,mime,bytes,status)
 values(r,p_event,a,k,title,note,leftid,rightid,mime,sz,case when k='media' then 'reserved' else 'submitted' end) returning * into n;
 return jsonb_build_object('id',r,'status',n.status);
end $$;
revoke all on all functions in schema kx_event_ops_20235 from public,anon,authenticated,service_role;
revoke all on function public.app_kx_event_ops_20235(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_ops_20235(uuid,text,jsonb) to authenticated;
commit;
