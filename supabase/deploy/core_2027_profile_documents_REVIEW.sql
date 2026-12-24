-- Additive profile archive; separate schema and Storage bucket from club/member archives.
begin;
create schema if not exists kx_profile_docs_private;
revoke all on schema kx_profile_docs_private from public,anon,authenticated;
create table if not exists kx_profile_docs_private.documents(
 id uuid primary key default gen_random_uuid(), profile_id uuid not null,
 nombre text not null check(length(nombre) between 1 and 200),
 category text not null check(category in ('facturas','gastos','fiscalidad','federativas','subvenciones','otro')),
 metadata jsonb not null default '{}' check(jsonb_typeof(metadata)='object' and octet_length(metadata::text)<=16000),
 filename text not null check(length(filename) between 1 and 250), mime_type text not null check(mime_type in ('application/pdf','image/jpeg','image/png','image/webp')),
 storage_path text not null unique, tamano_bytes bigint not null check(tamano_bytes between 1 and 10485760),
 estado text not null default 'pendiente' check(estado in ('pendiente','vigente','archivado','sustituido','abandonado')),
 created_by uuid not null, creado_en timestamptz not null default now(), actualizado_en timestamptz not null default now(),
 replaces_id uuid references kx_profile_docs_private.documents(id), replaced_by uuid references kx_profile_docs_private.documents(id)
);
create index if not exists profile_docs_profile_idx on kx_profile_docs_private.documents(profile_id,estado,creado_en desc);
create table if not exists kx_profile_docs_private.audit(
 id bigint generated always as identity primary key, profile_id uuid not null, document_id uuid not null references kx_profile_docs_private.documents(id),
 actor uuid not null, operation text not null, at timestamptz not null default clock_timestamp()
);
create index if not exists profile_docs_audit_access_idx on kx_profile_docs_private.audit(document_id,actor,at desc);
alter table kx_profile_docs_private.documents enable row level security;
alter table kx_profile_docs_private.audit enable row level security;
revoke all on all tables in schema kx_profile_docs_private from public,anon,authenticated;

create or replace function kx_profile_docs_private.allowed(p_profile uuid,p_category text,p_write boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
 and exists(select 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not coalesce(u.is_anonymous,false))
 and p_category in ('facturas','gastos','fiscalidad','federativas','subvenciones','otro')
 and exists(select 1 from public.perfiles_kombax_directos d
   where d.id=p_profile and d.perfil_id=auth.uid() and d.tipo in ('marca','federacion')
   and d.estado='activo' and d.verificacion_estado='verificado' and d.workflow_estado='verified'
   and d.moderacion_estado='normal'
   and not exists(select 1 from public.kombax_profile_workspace_fix14 w where w.profile_id=d.id and w.archived))
 and public.app_kombax_puede_gestionar_perfil_v070(p_profile,'admin');
$$;
revoke all on function kx_profile_docs_private.allowed(uuid,text,boolean) from public,anon,authenticated;

create or replace function public.app_kx_profile_docs_allowed(p_profile_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select kx_profile_docs_private.allowed(p_profile_id,'otro',true);
$$;
revoke all on function public.app_kx_profile_docs_allowed(uuid) from public,anon,authenticated;
grant execute on function public.app_kx_profile_docs_allowed(uuid) to authenticated;
create or replace function public.app_kx_profile_docs_list(p_profile_id uuid,p_query text default '',p_status text default 'vigente')
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if p_status not in ('vigente','archivado','sustituido','pendiente','todos') or p_status is null then raise exception 'INVALID_DOCUMENT_STATUS'; end if;
 if not (kx_profile_docs_private.allowed(p_profile_id,'facturas',false) or kx_profile_docs_private.allowed(p_profile_id,'otro',false)) then raise exception 'DOCUMENT_ACCESS_DENIED' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(d) order by d.creado_en desc) from (
 select d.id,d.profile_id,d.nombre,d.category,d.metadata,d.estado,d.filename,d.mime_type,d.creado_en,d.actualizado_en,d.replaces_id,d.replaced_by
 from kx_profile_docs_private.documents d where d.profile_id=p_profile_id and d.created_by=auth.uid() and (d.estado in ('vigente','archivado','sustituido') and (p_status='todos' or d.estado=p_status) or p_status='pendiente' and d.estado='pendiente' and d.created_by=auth.uid())
 and kx_profile_docs_private.allowed(p_profile_id,d.category,false)
 and position(lower(left(coalesce(p_query,''),200)) in lower(concat_ws(' ',d.nombre,d.filename,d.category,d.metadata::text)))>0
 order by d.creado_en desc limit 500) d),'[]'::jsonb);
end $$;

create or replace function public.app_kx_profile_docs_reserve(p_profile_id uuid,p_nombre text,p_category text,p_metadata jsonb,p_filename text,p_mime_type text,p_size bigint,p_replace uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid:=gen_random_uuid(); v_path text; v_old kx_profile_docs_private.documents;
begin
 if not kx_profile_docs_private.allowed(p_profile_id,p_category,true) then raise exception 'DOCUMENT_ACCESS_DENIED' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended('profile:'||p_profile_id::text||':'||auth.uid()::text,0));
 if (select count(*) from kx_profile_docs_private.documents d where d.profile_id=p_profile_id and d.created_by=auth.uid() and d.estado='pendiente')>=5 then raise exception 'DOCUMENT_PENDING_LIMIT_RECOVER_FIRST'; end if;
 if p_replace is not null then
 select * into v_old from kx_profile_docs_private.documents where id=p_replace and profile_id=p_profile_id and created_by=auth.uid() and estado='vigente';
 if not found or not kx_profile_docs_private.allowed(p_profile_id,v_old.category,true) or v_old.category<>p_category then raise exception 'DOCUMENT_REPLACEMENT_DENIED'; end if;
 end if;
 v_path:=p_profile_id::text||'/'||v_id::text||case p_mime_type when 'application/pdf' then '.pdf' when 'image/jpeg' then '.jpg' when 'image/png' then '.png' when 'image/webp' then '.webp' else '.invalid' end;
 insert into kx_profile_docs_private.documents(id,profile_id,nombre,category,metadata,filename,mime_type,storage_path,tamano_bytes,created_by,replaces_id)
 values(v_id,p_profile_id,btrim(p_nombre),p_category,coalesce(p_metadata,'{}')-'legacy_document_id',p_filename,p_mime_type,v_path,p_size,auth.uid(),p_replace);
 insert into kx_profile_docs_private.audit(profile_id,document_id,actor,operation) values(p_profile_id,v_id,auth.uid(),'reserve');
 return jsonb_build_object('id',v_id,'storage_path',v_path);
end $$;

create or replace function public.app_kx_profile_docs_finalize(p_profile_id uuid,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d kx_profile_docs_private.documents; v_old kx_profile_docs_private.documents;
begin
 select * into d from kx_profile_docs_private.documents where id=p_id and profile_id=p_profile_id and created_by=auth.uid() for update;
 if not found or d.created_by<>auth.uid() or not kx_profile_docs_private.allowed(p_profile_id,d.category,true) then raise exception 'DOCUMENT_ACCESS_DENIED' using errcode='42501'; end if;
 if d.estado='vigente' then return jsonb_build_object('id',d.id,'estado',d.estado); end if;
 if d.estado<>'pendiente' then raise exception 'DOCUMENT_INVALID_STATE'; end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='kx-profile-documents' and o.name=d.storage_path and o.metadata->>'mimetype'=d.mime_type and o.metadata->>'size'=d.tamano_bytes::text) then raise exception 'DOCUMENT_UPLOAD_NOT_VERIFIED'; end if;
 if d.replaces_id is not null then
 select * into v_old from kx_profile_docs_private.documents where id=d.replaces_id and profile_id=p_profile_id and created_by=auth.uid() and estado='vigente' and category=d.category for update;
 if not found then raise exception 'DOCUMENT_REPLACEMENT_STALE'; end if;
 update kx_profile_docs_private.documents set estado='sustituido',replaced_by=d.id,actualizado_en=clock_timestamp() where id=v_old.id;
 insert into kx_profile_docs_private.audit(profile_id,document_id,actor,operation) values(p_profile_id,v_old.id,auth.uid(),'replace');
 end if;
 update kx_profile_docs_private.documents set estado='vigente',actualizado_en=clock_timestamp() where id=d.id;
 insert into kx_profile_docs_private.audit(profile_id,document_id,actor,operation) values(p_profile_id,d.id,auth.uid(),'upload');
 return jsonb_build_object('id',d.id,'estado','vigente');
end $$;

create or replace function public.app_kx_profile_docs_update(p_profile_id uuid,p_id uuid,p_nombre text,p_metadata jsonb,p_expected timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d kx_profile_docs_private.documents;
begin
 select * into d from kx_profile_docs_private.documents where id=p_id and profile_id=p_profile_id and created_by=auth.uid() for update;
 if not found or not kx_profile_docs_private.allowed(p_profile_id,d.category,true) then raise exception 'DOCUMENT_ACCESS_DENIED' using errcode='42501'; end if;
 if d.estado<>'vigente' or d.actualizado_en is distinct from p_expected then raise exception 'DOCUMENT_STALE_RELOAD'; end if;
 update kx_profile_docs_private.documents set nombre=btrim(p_nombre),metadata=(coalesce(p_metadata,'{}')-'legacy_document_id'),actualizado_en=clock_timestamp() where id=d.id;
 insert into kx_profile_docs_private.audit(profile_id,document_id,actor,operation) values(p_profile_id,d.id,auth.uid(),'metadata_update');
 return jsonb_build_object('id',d.id,'estado','vigente');
end $$;

create or replace function public.app_kx_profile_docs_state(p_profile_id uuid,p_id uuid,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d kx_profile_docs_private.documents; v_state text;
begin
 select * into d from kx_profile_docs_private.documents where id=p_id and profile_id=p_profile_id and created_by=auth.uid() for update;
 if not found or not kx_profile_docs_private.allowed(p_profile_id,d.category,true) then raise exception 'DOCUMENT_ACCESS_DENIED' using errcode='42501'; end if;
 if p_action='abandon' and d.estado='pendiente' and d.created_by=auth.uid() and d.creado_en<=now()-interval '30 minutes' and not exists(select 1 from storage.objects o where o.bucket_id='kx-profile-documents' and o.name=d.storage_path) then v_state:='abandonado'; elsif p_action='archive' and d.estado='vigente' then v_state:='archivado'; elsif p_action='restore' and d.estado='archivado' then v_state:='vigente'; else raise exception 'DOCUMENT_INVALID_STATE'; end if;
 update kx_profile_docs_private.documents set estado=v_state,actualizado_en=clock_timestamp() where id=d.id;
 insert into kx_profile_docs_private.audit(profile_id,document_id,actor,operation) values(p_profile_id,d.id,auth.uid(),p_action);
 return jsonb_build_object('id',d.id,'estado',v_state);
end $$;

create or replace function public.app_kx_profile_docs_access(p_profile_id uuid,p_id uuid,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d kx_profile_docs_private.documents;
begin
 select * into d from kx_profile_docs_private.documents where id=p_id and profile_id=p_profile_id and created_by=auth.uid() and estado in ('vigente','archivado','sustituido');
 if not found or not kx_profile_docs_private.allowed(p_profile_id,d.category,false) then raise exception 'DOCUMENT_ACCESS_DENIED' using errcode='42501'; end if;
 if p_action not in ('view','download','package') or p_action is null then raise exception 'DOCUMENT_INVALID_ACTION'; end if;
 insert into kx_profile_docs_private.audit(profile_id,document_id,actor,operation) values(p_profile_id,d.id,auth.uid(),'access_'||p_action);
 return jsonb_build_object('storage_path',d.storage_path,'filename',d.filename,'mime_type',d.mime_type);
end $$;

-- Helper exposed solely to Storage RLS; it refuses cross-entity paths.
create or replace function public.app_kx_profile_docs_storage_allowed(p_path text,p_operation text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_profile_docs_private.documents d where d.storage_path=p_path and d.created_by=auth.uid()
 and kx_profile_docs_private.allowed(d.profile_id,d.category,p_operation='upload')
 and ((p_operation='upload' and d.estado='pendiente' and d.created_by=auth.uid() and d.creado_en>now()-interval '30 minutes')
 or (p_operation='read' and d.estado in ('vigente','archivado','sustituido') and exists(select 1 from kx_profile_docs_private.audit a where a.document_id=d.id and a.actor=auth.uid() and a.operation in ('access_view','access_download','access_package') and a.at>now()-interval '1 minute'))));
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('kx-profile-documents','kx-profile-documents',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
do $$ begin
 if not exists(select 1 from storage.buckets where id='kx-profile-documents' and not public and file_size_limit=10485760) then raise exception 'PROFILE_DOCS_BUCKET_UNSAFE'; end if;
end $$;
drop policy if exists kx_profile_docs_insert on storage.objects;
create policy kx_profile_docs_insert on storage.objects for insert to authenticated with check(bucket_id='kx-profile-documents' and public.app_kx_profile_docs_storage_allowed(name,'upload'));
drop policy if exists kx_profile_docs_select on storage.objects;
create policy kx_profile_docs_select on storage.objects for select to authenticated using(bucket_id='kx-profile-documents' and public.app_kx_profile_docs_storage_allowed(name,'read'));
-- Restrictive guards also constrain any legacy permissive Storage policy.
drop policy if exists kx_profile_docs_deny_anon on storage.objects;
create policy kx_profile_docs_deny_anon on storage.objects as restrictive for all to anon using(bucket_id<>'kx-profile-documents') with check(bucket_id<>'kx-profile-documents');
drop policy if exists kx_profile_docs_guard_read on storage.objects;
create policy kx_profile_docs_guard_read on storage.objects as restrictive for select to authenticated using(bucket_id<>'kx-profile-documents' or public.app_kx_profile_docs_storage_allowed(name,'read'));
drop policy if exists kx_profile_docs_guard_insert on storage.objects;
create policy kx_profile_docs_guard_insert on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'kx-profile-documents' or public.app_kx_profile_docs_storage_allowed(name,'upload'));
drop policy if exists kx_profile_docs_guard_update on storage.objects;
create policy kx_profile_docs_guard_update on storage.objects as restrictive for update to public using(bucket_id<>'kx-profile-documents') with check(bucket_id<>'kx-profile-documents');
drop policy if exists kx_profile_docs_guard_delete on storage.objects;
create policy kx_profile_docs_guard_delete on storage.objects as restrictive for delete to public using(bucket_id<>'kx-profile-documents');

-- Existing student archive uses both legacy estado and lifecycle ciclo_estado.
do $$ declare fn regprocedure; begin
 foreach fn in array array['public.app_kx_profile_docs_list(uuid,text,text)'::regprocedure,'public.app_kx_profile_docs_reserve(uuid,text,text,jsonb,text,text,bigint,uuid)'::regprocedure,'public.app_kx_profile_docs_finalize(uuid,uuid)'::regprocedure,'public.app_kx_profile_docs_update(uuid,uuid,text,jsonb,timestamptz)'::regprocedure,'public.app_kx_profile_docs_state(uuid,uuid,text)'::regprocedure,'public.app_kx_profile_docs_access(uuid,uuid,text)'::regprocedure,'public.app_kx_profile_docs_storage_allowed(text,text)'::regprocedure] loop
 execute format('revoke all on function %s from public,anon,authenticated',fn);
 execute format('grant execute on function %s to authenticated',fn);
 end loop;
end $$;
commit;
