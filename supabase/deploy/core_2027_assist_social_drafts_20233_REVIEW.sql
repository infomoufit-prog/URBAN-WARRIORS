-- REVIEW only. No public social post, notification, or media upload is created.
begin;
create schema if not exists kombax_assist_drafts_private;
revoke all on schema kombax_assist_drafts_private from public, anon, authenticated;
create table if not exists kombax_assist_drafts_private.social_drafts(
 id uuid primary key,
 actor_id uuid not null,
 tenant_ref text not null,
 social_id uuid not null,
 body text not null,
 deleted boolean not null default false,
 check((deleted and body='') or (not deleted and length(body) between 1 and 4000)),
 revision integer not null default 1 check(revision>=1),
 last_request uuid not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(actor_id,tenant_ref,last_request)
);
alter table kombax_assist_drafts_private.social_drafts enable row level security;
revoke all on kombax_assist_drafts_private.social_drafts from public, anon, authenticated;
create index if not exists assist_social_drafts_owner_scope on kombax_assist_drafts_private.social_drafts(actor_id,tenant_ref,social_id,updated_at desc);
create or replace function kombax_assist_drafts_private.social_scope(p_tenant_ref text,p_role text)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); identity jsonb; candidate jsonb; entity uuid; kind text; matches int; result uuid;
begin
 if uid is null or p_tenant_ref is null or p_tenant_ref !~ '^(club|profile):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'ASSIST_DRAFT_SCOPE' using errcode='42501';end if;
 entity:=split_part(p_tenant_ref,':',2)::uuid;
 kind:=split_part(p_tenant_ref,':',1);
 identity:=public.app_kombax_assist_identity_context_fix16(p_tenant_ref);
 if (identity->>'entity_id')::uuid is distinct from entity then raise exception 'ASSIST_DRAFT_SCOPE' using errcode='42501';end if;
 if kind='club' then
  if identity->>'entity_type'<>'club' or coalesce(p_role,'') not in ('direccion','secretaria','comunicacion') or not exists(select 1 from public.miembros_club m where m.club_id=entity and m.perfil_id=uid and m.activo and m.rol::text=p_role) then raise exception 'ASSIST_DRAFT_SCOPE' using errcode='42501';end if;
  candidate:=public.app_kombax_social_identity_catalog_r271(entity,true);
 else
  if p_role is distinct from identity->>'entity_type' or p_role not in ('federacion','marca','competidor','profesional','media') then raise exception 'ASSIST_DRAFT_SCOPE' using errcode='42501';end if;
  candidate:=public.app_kombax_social_identity_catalog_r271(null,false);
 end if;
 select count(*),min((r->>'id'))::uuid into matches,result from jsonb_array_elements(candidate) r where r->>'publication_enabled'='true' and r->>'profile_state'='activo' and ((kind='club' and r->>'sujeto_tipo'='club' and r->>'club_id'=entity::text) or (kind='profile' and r->>'sujeto_tipo'='perfil_directo' and r->>'perfil_directo_id'=entity::text));
 if matches<>1 or result is null or not coalesce(public.app_kombax_social_puede_actuar_v051(result),false) then raise exception 'ASSIST_DRAFT_SCOPE' using errcode='42501';end if;
 return result;
end $$;
revoke all on function kombax_assist_drafts_private.social_scope(text,text) from public,anon,authenticated;
create or replace function public.app_kx_assist_social_draft_read_20233(p_tenant_ref text,p_role text,p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); sid uuid; result jsonb;
begin
 sid:=kombax_assist_drafts_private.social_scope(p_tenant_ref,p_role);
 select coalesce(jsonb_agg(to_jsonb(d) order by d.updated_at desc,d.id),'[]'::jsonb) into result from (select id,body,revision,updated_at from kombax_assist_drafts_private.social_drafts where actor_id=uid and tenant_ref=p_tenant_ref and social_id=sid and not deleted and (p_id is null or id=p_id) order by updated_at desc,id limit 25) d;
 return jsonb_build_object('ok',true,'actor_id',uid,'tenant_ref',p_tenant_ref,'social_id',sid,'drafts',result);
end $$;
revoke all on function public.app_kx_assist_social_draft_read_20233(text,text,uuid) from public,anon,authenticated;
grant execute on function public.app_kx_assist_social_draft_read_20233(text,text,uuid) to authenticated;
create or replace function public.app_kx_assist_social_draft_save_20233(p_tenant_ref text,p_role text,p_request_id uuid,p_body text,p_id uuid default null,p_revision integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); sid uuid; d kombax_assist_drafts_private.social_drafts%rowtype; clean text:=btrim(p_body); target uuid:=coalesce(p_id,p_request_id);
begin
 sid:=kombax_assist_drafts_private.social_scope(p_tenant_ref,p_role);
 if p_request_id is null or clean is null or length(clean) not between 1 and 4000 or clean ~ '[[:cntrl:]]' and replace(replace(replace(clean,chr(10),''),chr(13),''),chr(9),'') ~ '[[:cntrl:]]' or (p_id is null and p_revision is not null) or (p_id is not null and coalesce(p_revision,0)<1) then raise exception 'ASSIST_DRAFT_INVALID' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text||':'||p_tenant_ref,0));
 if sid is distinct from kombax_assist_drafts_private.social_scope(p_tenant_ref,p_role) then raise exception 'ASSIST_DRAFT_SCOPE' using errcode='42501';end if;
 -- Never disclose whether an arbitrary foreign ID exists.
 select * into d from kombax_assist_drafts_private.social_drafts where id=target and actor_id=uid and tenant_ref=p_tenant_ref and social_id=sid for update;
 if found then
  if d.deleted then raise exception 'ASSIST_DRAFT_CONFLICT' using errcode='40001';end if;
  if d.last_request=p_request_id and d.body=clean and (p_id is null and d.revision=1 or p_revision=d.revision-1) then null;
  elsif p_id is null or d.revision is distinct from p_revision or d.last_request=p_request_id then raise exception 'ASSIST_DRAFT_CONFLICT' using errcode='40001';
  else update kombax_assist_drafts_private.social_drafts set body=clean,revision=revision+1,last_request=p_request_id,updated_at=now() where id=d.id returning * into d;
  end if;
 else
  if p_id is not null then raise exception 'ASSIST_DRAFT_CONFLICT' using errcode='40001';end if;
  if (select count(*) from kombax_assist_drafts_private.social_drafts where actor_id=uid and tenant_ref=p_tenant_ref and not deleted)>=25 then raise exception 'ASSIST_DRAFT_LIMIT' using errcode='54000';end if;
  if (select count(*) from kombax_assist_drafts_private.social_drafts where actor_id=uid and tenant_ref=p_tenant_ref)>=500 then raise exception 'ASSIST_DRAFT_LIMIT' using errcode='54000';end if;
  insert into kombax_assist_drafts_private.social_drafts(id,actor_id,tenant_ref,social_id,body,last_request) values(target,uid,p_tenant_ref,sid,clean,p_request_id) returning * into d;
 end if;
 return jsonb_build_object('ok',true,'actor_id',uid,'tenant_ref',p_tenant_ref,'social_id',sid,'request_id',p_request_id,'draft_id',d.id,'revision',d.revision,'body',d.body,'state','draft');
exception when unique_violation then raise exception 'ASSIST_DRAFT_CONFLICT' using errcode='40001';
end $$;
revoke all on function public.app_kx_assist_social_draft_save_20233(text,text,uuid,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.app_kx_assist_social_draft_save_20233(text,text,uuid,text,uuid,integer) to authenticated;
-- Actor-only deletion of a selected revision. No cross-identity or notification side effects.
create or replace function public.app_kx_assist_social_draft_delete_20233(p_tenant_ref text,p_role text,p_id uuid,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();sid uuid;n int;
begin
 sid:=kombax_assist_drafts_private.social_scope(p_tenant_ref,p_role);
 if p_id is null or coalesce(p_revision,0)<1 then raise exception 'ASSIST_DRAFT_INVALID' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text||':'||p_tenant_ref,0));
 if sid is distinct from kombax_assist_drafts_private.social_scope(p_tenant_ref,p_role) then raise exception 'ASSIST_DRAFT_SCOPE' using errcode='42501';end if;
 update kombax_assist_drafts_private.social_drafts set deleted=true,body='',revision=revision+1,updated_at=now() where id=p_id and actor_id=uid and tenant_ref=p_tenant_ref and social_id=sid and revision=p_revision and not deleted;
 get diagnostics n=row_count;if n<>1 and not exists(select 1 from kombax_assist_drafts_private.social_drafts where id=p_id and actor_id=uid and tenant_ref=p_tenant_ref and social_id=sid and revision=p_revision+1 and deleted) then raise exception 'ASSIST_DRAFT_CONFLICT' using errcode='40001';end if;
 return jsonb_build_object('ok',true,'draft_id',p_id,'state','deleted');
end $$;
revoke all on function public.app_kx_assist_social_draft_delete_20233(text,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.app_kx_assist_social_draft_delete_20233(text,text,uuid,integer) to authenticated;
-- Club Communications: actor-owned, unpublished/unnotified rows only; exact row snapshot CAS.
create or replace function kombax_assist_drafts_private.notice_scope(p_club uuid,p_role text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and p_role in ('direccion','secretaria','comunicacion') and exists(select 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=auth.uid() and m.activo and m.rol::text=p_role) and public.tiene_rol_club(p_club,variadic array[p_role::public.rol_club]);
$$;
revoke all on function kombax_assist_drafts_private.notice_scope(uuid,text) from public,anon,authenticated;
create or replace function public.app_kx_assist_notice_draft_read_20233(p_club uuid,p_role text,p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not coalesce(kombax_assist_drafts_private.notice_scope(p_club,p_role),false) then raise exception 'ASSIST_DRAFT_SCOPE' using errcode='42501';end if;
 select coalesce(jsonb_agg(x),'[]'::jsonb) into result from (select d.id,d.titulo,d.cuerpo,d.tipo,d.audiencia,pg_catalog.md5(to_jsonb(d)::text) as revision from public.comunicaciones d where d.club_id=p_club and d.creada_por=auth.uid() and d.estado='borrador' and d.ciclo_estado='activo' and d.publicada_en is null and d.notificada_en is null and (p_id is null or d.id=p_id) order by d.creado_en desc,d.id limit 25) x;
 return jsonb_build_object('ok',true,'actor_id',auth.uid(),'club_id',p_club,'drafts',result);
end $$;
revoke all on function public.app_kx_assist_notice_draft_read_20233(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.app_kx_assist_notice_draft_read_20233(uuid,text,uuid) to authenticated;
create or replace function public.app_kx_assist_notice_draft_edit_20233(p_club uuid,p_role text,p_id uuid,p_revision text,p_title text,p_body text,p_audience text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.comunicaciones%rowtype;
begin
 if not coalesce(kombax_assist_drafts_private.notice_scope(p_club,p_role),false) then raise exception 'ASSIST_DRAFT_SCOPE' using errcode='42501';end if;
 if p_id is null or p_revision is null or p_revision !~ '^[a-f0-9]{32}$' or p_title is null or length(btrim(p_title)) not between 1 and 160 or p_body is null or length(btrim(p_body)) not between 1 and 4000 or coalesce(p_audience,'') not in ('todos','familias','monitores') then raise exception 'ASSIST_DRAFT_INVALID' using errcode='22023';end if;
 select * into d from public.comunicaciones where id=p_id and club_id=p_club and creada_por=auth.uid() and estado='borrador' and ciclo_estado='activo' and publicada_en is null and notificada_en is null for update;
 if not found or not coalesce(kombax_assist_drafts_private.notice_scope(p_club,p_role),false) or pg_catalog.md5(to_jsonb(d)::text) is distinct from p_revision then raise exception 'ASSIST_DRAFT_CONFLICT' using errcode='40001';end if;
 update public.comunicaciones set titulo=btrim(p_title),cuerpo=btrim(p_body),audiencia=p_audience where id=d.id returning * into d;
 return jsonb_build_object('ok',true,'actor_id',auth.uid(),'club_id',p_club,'draft_id',d.id,'revision',pg_catalog.md5(to_jsonb(d)::text),'state',d.estado,'title',d.titulo,'body',d.cuerpo,'audience',d.audiencia);
end $$;
revoke all on function public.app_kx_assist_notice_draft_edit_20233(uuid,text,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.app_kx_assist_notice_draft_edit_20233(uuid,text,uuid,text,text,text,text) to authenticated;
commit;
