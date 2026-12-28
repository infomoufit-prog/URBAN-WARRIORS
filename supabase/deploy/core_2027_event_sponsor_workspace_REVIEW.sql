-- REVIEW only; requires promotions draft then Owner entitlement migrations. No production entitlement is seeded.
begin;
create schema kx_event_sponsors_private;
revoke all on schema kx_event_sponsors_private from public,anon,authenticated,service_role;
-- An independently controlled preview switch is deliberately disabled in every database.
-- A P0 Owner entitlement does not activate this P2 feature.
create table kx_event_sponsors_private.config(
 singleton boolean primary key default true check(singleton),
 preview_enabled boolean not null default false
);
insert into kx_event_sponsors_private.config(singleton) values(true);
alter table kx_event_sponsors_private.config enable row level security;
create table kx_event_sponsors_private.links(
 entity_id uuid primary key references public.kombax_evento_entidades(id) on delete cascade,
 event_id uuid not null references public.kombax_eventos_publicos(id) on delete cascade,
 brand_id uuid not null references public.perfiles_kombax_directos(id),
 social_id uuid not null references public.kombax_social_perfiles(id),
 enabled boolean not null default false,
 revision integer not null default 1,
 changed_by uuid not null, changed_at timestamptz not null default now()
);
create index kx_event_sponsor_links_brand on kx_event_sponsors_private.links(brand_id,event_id);
create index kx_event_sponsor_links_event on kx_event_sponsors_private.links(event_id);
create table kx_event_sponsors_private.proposals(
 id uuid primary key default gen_random_uuid(),
 entity_id uuid not null references kx_event_sponsors_private.links(entity_id) on delete cascade,
 title text not null check(char_length(title) between 3 and 160),
 proposal text not null default '' check(char_length(proposal)<=3000),
 creative text not null default '' check(char_length(creative)<=3000),
 deliverable text not null default '' check(char_length(deliverable)<=3000),
 starts_at timestamptz, due_at timestamptz,
 status text not null default 'draft' check(status in ('draft','submitted','changes_requested','approved','archived')),
 review_note text not null default '' check(char_length(review_note)<=1000),
 revision integer not null default 1,
 created_by uuid not null,updated_by uuid not null, updated_at timestamptz not null default now(),
 check(starts_at is null or due_at is null or due_at>=starts_at)
);
create index kx_event_sponsor_proposals_entity on kx_event_sponsors_private.proposals(entity_id,updated_at desc);
alter table kx_event_sponsors_private.links enable row level security;
alter table kx_event_sponsors_private.proposals enable row level security;
revoke all on all tables in schema kx_event_sponsors_private from public,anon,authenticated,service_role;

-- Scope existing permissions to the selected event organizer, never any other owned identity.
create function kx_event_sponsors_private.organizer_ok(p_event uuid,p_type text,p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select p_type in ('club','perfil_directo') and p_actor is not null
 and coalesce(public.app_kombax_eventos_sujeto_puede_organizar_v160(p_type,p_actor),false)
 and coalesce(public.app_kombax_evento_puede_gestionar_v160(p_event),false)
 and coalesce(kx_event_promotions_private.manager_live(p_event),false)
 and exists(select 1 from public.kombax_eventos_publicos e
 where e.id=p_event and e.estado<>'cancelado' and (
 (e.creador_tipo=p_type and (case when p_type='club' then e.creador_club_id else e.creador_perfil_directo_id end)=p_actor)
 or exists(select 1 from public.kombax_evento_entidades ee cross join lateral public.app_kombax_eventos_social_subject_v160(ee.social_profile_id) s
 where ee.evento_id=e.id and ee.estado='aceptada' and ee.puede_gestionar and ee.rol in ('organizador','coorganizador','organizador_principal')
 and s.sujeto_tipo=p_type and s.sujeto_id=p_actor and public.app_kombax_eventos_puede_actuar_social_v160(ee.social_profile_id))))
$$;
-- Explicit existing membership, not support-only or an unrelated role; active premium service.
create function kx_event_sponsors_private.brand_ok(p_brand uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare ops jsonb;
begin
 if not exists(select 1 from public.perfiles_kombax_directos d where d.id=p_brand and d.tipo='marca' and d.estado='activo'
 and d.verificacion_estado='verificado' and d.workflow_estado in ('verified','limited')
 and (d.perfil_id=auth.uid() or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=d.id and g.perfil_id=auth.uid() and g.estado='activo' and g.rol in ('owner','admin','editor'))))
 or not coalesce(public.app_kombax_puede_gestionar_perfil_v070(p_brand,'edit'),false) then return false;end if;
 ops:=public.app_kombax_profile_operations_access_r120(p_brand);
 return coalesce(ops->>'profile_id'=p_brand::text and ops->>'type'='marca' and ops->'advanced'='true'::jsonb and ops->'edit_tasks'='true'::jsonb,false);
end;$$;
-- Revalidate the canonical accepted sponsorship and original brand identity on every read/write.
create function kx_event_sponsors_private.link_ok(p_event uuid,p_entity uuid,p_brand uuid,p_social uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.kombax_evento_entidades ee
 join public.kombax_social_perfiles sp on sp.id=ee.social_profile_id
 join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id
 where ee.id=p_entity and ee.evento_id=p_event and ee.estado='aceptada' and ee.origen='kombax' and not ee.puede_gestionar
 and ee.rol in ('patrocinador_principal','patrocinador_oficial','patrocinador')
 and sp.id=p_social and sp.sujeto_tipo='perfil_directo' and sp.perfil_directo_id=p_brand
 and sp.visible and sp.estado='activo' and d.tipo='marca' and d.estado='activo'
 and d.verificacion_estado='verificado' and d.workflow_estado in ('verified','limited'))
$$;
create function kx_event_sponsors_private.event_ok(p_event uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(kx_event_promotions_private.entitled(p_event),false)
 and not exists(select 1 from kx_event_lifecycle_private.actions a where a.event_id=p_event and a.operation='retire')
$$;

-- No participant, payment, ticket, media album, analytics or user columns exposed.
create function public.app_kx_event_sponsor_workspace_v1(p_action text,p_actor_type text,p_actor_id uuid,p_event_id uuid default null,p_entity_id uuid default null,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); l kx_event_sponsors_private.links; r kx_event_sponsors_private.proposals; v_brand uuid; v_social uuid;
 v_id uuid; v_rev integer; v_title text; v_proposal text; v_creative text; v_deliverable text; v_note text; v_start timestamptz; v_due timestamptz;
 is_org boolean:=left(p_action,4)='org_';
begin
 if u is null or not coalesce(kx_event_publication_private.session_live(),false) or not exists(select 1 from auth.users x where x.id=u and x.deleted_at is null and not coalesce(x.is_anonymous,false) and x.email_confirmed_at is not null and (x.banned_until is null or x.banned_until<=now())) then raise exception 'SPONSOR_ACCESS_DENIED' using errcode='42501';end if;
 if p_action is null or p_action not in ('org_list','org_grant','org_revoke','org_review','brand_list','brand_open','brand_save','brand_submit','brand_archive') or p_actor_id is null or p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'SPONSOR_INVALID';end if;
 -- Reads fail closed; mutations hold a shared lock on the config row until commit.
 -- Disabling the feature and concurrent writes serialize without stale authorization.
 if p_action in ('org_list','brand_list','brand_open') then
  perform 1 from kx_event_sponsors_private.config where singleton and preview_enabled;
 else
  perform 1 from kx_event_sponsors_private.config where singleton and preview_enabled for share;
 end if;
 if not found then raise exception 'SPONSOR_ACCESS_DENIED' using errcode='42501';end if;
 if is_org then
  if not coalesce(kx_event_sponsors_private.organizer_ok(p_event_id,p_actor_type,p_actor_id),false) or not coalesce(kx_event_sponsors_private.event_ok(p_event_id),false) then raise exception 'SPONSOR_ACCESS_DENIED' using errcode='42501';end if;
 else
  if p_actor_type is distinct from 'perfil_directo' or not coalesce(kx_event_sponsors_private.brand_ok(p_actor_id),false) then raise exception 'SPONSOR_ACCESS_DENIED' using errcode='42501';end if;
 end if;
 if p_action='brand_list' then
  if p_event_id is not null or p_entity_id is not null or p_payload<>'{}'::jsonb then raise exception 'SPONSOR_INVALID';end if;
  return jsonb_build_object('brand_id',p_actor_id,'links',coalesce((select jsonb_agg(q.row) from (
   select jsonb_build_object('entity_id',x.entity_id,'event_id',x.event_id,'brand_id',x.brand_id,'event_name',e.nombre,'role',ee.rol) row
   from kx_event_sponsors_private.links x join public.kombax_eventos_publicos e on e.id=x.event_id join public.kombax_evento_entidades ee on ee.id=x.entity_id
   where x.brand_id=p_actor_id and x.enabled and kx_event_sponsors_private.event_ok(x.event_id) and kx_event_sponsors_private.link_ok(x.event_id,x.entity_id,x.brand_id,x.social_id)
   order by e.fecha_inicio nulls last,x.entity_id limit 100) q),'[]'::jsonb));
 end if;
 if p_action='org_list' then
  if p_entity_id is not null or p_payload<>'{}'::jsonb then raise exception 'SPONSOR_INVALID';end if;
  return jsonb_build_object('event_id',p_event_id,'actor_id',p_actor_id,'links',coalesce((select jsonb_agg(q.row) from (
   select jsonb_build_object('entity_id',ee.id,'event_id',ee.evento_id,'brand_id',sp.perfil_directo_id,'brand_name',sp.nombre_publico,'role',ee.rol,
   'enabled',coalesce(x.enabled,false),'revision',coalesce(x.revision,0),'proposals',coalesce((select jsonb_agg(to_jsonb(p)-'created_by'-'updated_by' order by p.updated_at desc)
   from kx_event_sponsors_private.proposals p where p.entity_id=x.entity_id and p.status in ('submitted','changes_requested','approved') and x.enabled),'[]'::jsonb)) row
   from public.kombax_evento_entidades ee join public.kombax_social_perfiles sp on sp.id=ee.social_profile_id
   left join kx_event_sponsors_private.links x on x.entity_id=ee.id and x.brand_id=sp.perfil_directo_id and x.social_id=sp.id and x.event_id=ee.evento_id
   where ee.evento_id=p_event_id and kx_event_sponsors_private.link_ok(ee.evento_id,ee.id,sp.perfil_directo_id,sp.id)
   order by ee.id limit 100) q),'[]'::jsonb));
 end if;
 if p_event_id is null or p_entity_id is null then raise exception 'SPONSOR_INVALID';end if;
 if p_action='brand_open' then
  if p_payload<>'{}'::jsonb then raise exception 'SPONSOR_INVALID';end if;
  select * into l from kx_event_sponsors_private.links where entity_id=p_entity_id and event_id=p_event_id and brand_id=p_actor_id and enabled;
  if not found or not kx_event_sponsors_private.event_ok(l.event_id) or not kx_event_sponsors_private.link_ok(l.event_id,l.entity_id,l.brand_id,l.social_id) then raise exception 'SPONSOR_ACCESS_DENIED' using errcode='42501';end if;
  return jsonb_build_object('entity_id',l.entity_id,'event_id',l.event_id,'brand_id',l.brand_id,'proposals',coalesce((select jsonb_agg(to_jsonb(p)-'created_by'-'updated_by' order by p.updated_at desc) from kx_event_sponsors_private.proposals p where p.entity_id=l.entity_id and p.status<>'archived'),'[]'::jsonb));
 end if;

 -- All mutations hold the authoritative event, entitlement & accepted partner row.
 perform 1 from public.kombax_eventos_publicos where id=p_event_id and estado<>'cancelado' for share;
 if not found then raise exception 'SPONSOR_ACCESS_DENIED';end if;
 perform 1 from kx_event_promotions_private.entitlements where event_id=p_event_id and enabled for share;
 if not found or not kx_event_sponsors_private.event_ok(p_event_id) then raise exception 'SPONSOR_ACCESS_DENIED';end if;
 select sp.perfil_directo_id,sp.id into v_brand,v_social from public.kombax_evento_entidades ee join public.kombax_social_perfiles sp on sp.id=ee.social_profile_id
 where ee.id=p_entity_id and ee.evento_id=p_event_id for update of ee;
 if not found or not kx_event_sponsors_private.link_ok(p_event_id,p_entity_id,v_brand,v_social) then raise exception 'SPONSOR_ACCESS_DENIED';end if;
 perform 1 from public.kombax_social_perfiles where id=v_social for share;
 perform 1 from public.perfiles_kombax_directos where id=v_brand for share;
 if not kx_event_sponsors_private.link_ok(p_event_id,p_entity_id,v_brand,v_social) then raise exception 'SPONSOR_ACCESS_DENIED';end if;
 select * into l from kx_event_sponsors_private.links where entity_id=p_entity_id for update;
 if is_org then
  if not kx_event_sponsors_private.organizer_ok(p_event_id,p_actor_type,p_actor_id) then raise exception 'SPONSOR_ACCESS_DENIED';end if;
 else
  if p_actor_id is distinct from v_brand then raise exception 'SPONSOR_ACCESS_DENIED';end if;
  perform 1 from public.kombax_perfil_gestores where perfil_directo_id=v_brand and perfil_id=u and estado='activo' and rol in ('owner','admin','editor') for share;
  if not kx_event_sponsors_private.brand_ok(p_actor_id) then raise exception 'SPONSOR_ACCESS_DENIED';end if;
 end if;
 if p_action in ('org_grant','org_revoke') then
  if (p_payload-'revision')<>'{}'::jsonb then raise exception 'SPONSOR_INVALID';end if;
  v_rev:=(p_payload->>'revision')::integer;
  if l.entity_id is null then
   if p_action<>'org_grant' or v_rev is distinct from 0 then raise exception 'SPONSOR_CONFLICT';end if;
   insert into kx_event_sponsors_private.links(entity_id,event_id,brand_id,social_id,enabled,changed_by) values(p_entity_id,p_event_id,v_brand,v_social,true,u) returning * into l;
  else
   if l.event_id<>p_event_id or l.brand_id<>v_brand or l.social_id<>v_social or v_rev is distinct from l.revision then raise exception 'SPONSOR_CONFLICT';end if;
   update kx_event_sponsors_private.links set enabled=p_action='org_grant',revision=revision+1,changed_by=u,changed_at=now() where entity_id=l.entity_id returning * into l;
  end if;
  return to_jsonb(l)-'changed_by';
 end if;
 if l.entity_id is null or not l.enabled or l.event_id<>p_event_id or l.brand_id<>v_brand or l.social_id<>v_social then raise exception 'SPONSOR_ACCESS_DENIED';end if;
 v_id:=nullif(p_payload->>'id','')::uuid;v_rev:=nullif(p_payload->>'revision','')::integer;
 if v_id is not null then
  select * into r from kx_event_sponsors_private.proposals where id=v_id and entity_id=l.entity_id for update;
  if not found or v_rev is distinct from r.revision then raise exception 'SPONSOR_CONFLICT';end if;
 elsif p_action<>'brand_save' then raise exception 'SPONSOR_INVALID';end if;
 if p_action='brand_save' then
  if (p_payload-array['id','revision','title','proposal','creative','deliverable','starts_at','due_at'])<>'{}'::jsonb or (r.id is not null and r.status not in ('draft','changes_requested')) then raise exception 'SPONSOR_INVALID';end if;
  v_title:=btrim(coalesce(p_payload->>'title',''));v_proposal:=btrim(coalesce(p_payload->>'proposal',''));v_creative:=btrim(coalesce(p_payload->>'creative',''));v_deliverable:=btrim(coalesce(p_payload->>'deliverable',''));
  v_start:=nullif(p_payload->>'starts_at','')::timestamptz;v_due:=nullif(p_payload->>'due_at','')::timestamptz;
  if char_length(v_title) not between 3 and 160 or char_length(v_proposal)>3000 or char_length(v_creative)>3000 or char_length(v_deliverable)>3000 or (v_start is not null and v_due is not null and v_due<v_start) then raise exception 'SPONSOR_INVALID';end if;
  if r.id is null then
   if (select count(*) from kx_event_sponsors_private.proposals where entity_id=l.entity_id)>=50 then raise exception 'SPONSOR_LIMIT';end if;
   insert into kx_event_sponsors_private.proposals(entity_id,title,proposal,creative,deliverable,starts_at,due_at,created_by,updated_by)
   values(l.entity_id,v_title,v_proposal,v_creative,v_deliverable,v_start,v_due,u,u) returning * into r;
  else
   update kx_event_sponsors_private.proposals set title=v_title,proposal=v_proposal,creative=v_creative,deliverable=v_deliverable,starts_at=v_start,due_at=v_due,status='draft',revision=revision+1,updated_by=u,updated_at=now() where id=r.id returning * into r;
  end if;
 elsif p_action in ('brand_submit','brand_archive') then
  if (p_payload-array['id','revision'])<>'{}'::jsonb or r.status not in ('draft','changes_requested') or (p_action='brand_submit' and (r.proposal='' or r.deliverable='' or r.due_at is null)) then raise exception 'SPONSOR_INVALID';end if;
  update kx_event_sponsors_private.proposals set status=case when p_action='brand_submit' then 'submitted' else 'archived' end,revision=revision+1,updated_by=u,updated_at=now() where id=r.id returning * into r;
 else
  v_note:=btrim(coalesce(p_payload->>'note',''));
  if p_action<>'org_review' or (p_payload-array['id','revision','status','note'])<>'{}'::jsonb or r.status<>'submitted' or p_payload->>'status' is null or p_payload->>'status' not in ('approved','changes_requested') or char_length(v_note)>1000 or (p_payload->>'status'='changes_requested' and v_note='') then raise exception 'SPONSOR_INVALID';end if;
  update kx_event_sponsors_private.proposals set status=p_payload->>'status',review_note=v_note,revision=revision+1,updated_by=u,updated_at=now() where id=r.id returning * into r;
 end if;
 return to_jsonb(r)-'created_by'-'updated_by';
end;$$;
revoke all on all functions in schema kx_event_sponsors_private from public,anon,authenticated,service_role;
revoke all on function public.app_kx_event_sponsor_workspace_v1(text,text,uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_sponsor_workspace_v1(text,text,uuid,uuid,uuid,jsonb) to authenticated;
commit;
