-- Review 20232: extend existing private entity archives to CSV and XLSX, preserving RLS and ACL.

begin;

do $$ begin
 if not exists(select 1 from pg_proc where oid='public.app_kx_entity_docs_reserve(uuid,text,text,jsonb,text,text,bigint,uuid)'::regprocedure and md5(prosrc) in ('30de85dca45534083ce2d2c10ec4ae64','95264fbf5008c7222e06f5a1b657ca1c')) then raise exception 'ARCHIVE_RESERVE_CONTRACT_CHANGED'; end if;
 if not exists(select 1 from storage.buckets where id='kx-entity-documents' and not public and file_size_limit=10485760 and allowed_mime_types <@ array['application/pdf','image/jpeg','image/png','image/webp','text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']::text[] and array['application/pdf','image/jpeg','image/png','image/webp']::text[] <@ allowed_mime_types) then raise exception 'ARCHIVE_BUCKET_UNSAFE'; end if;
end $$;

alter table kx_entity_docs_private.documents drop constraint documents_mime_type_check;
alter table kx_entity_docs_private.documents add constraint documents_mime_type_check check(mime_type in ('application/pdf','image/jpeg','image/png','image/webp','text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
update storage.buckets set allowed_mime_types=array['application/pdf','image/jpeg','image/png','image/webp','text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] where id='kx-entity-documents';

create or replace function public.app_kx_entity_docs_reserve(p_club_id uuid,p_nombre text,p_category text,p_metadata jsonb,p_filename text,p_mime_type text,p_size bigint,p_replace uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid:=gen_random_uuid(); v_path text; v_old kx_entity_docs_private.documents;
begin
 if not kx_entity_docs_private.allowed(p_club_id,p_category,true) then raise exception 'DOCUMENT_ACCESS_DENIED' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_club_id::text||':'||auth.uid()::text,0));
 if (select count(*) from kx_entity_docs_private.documents d where d.club_id=p_club_id and d.created_by=auth.uid() and d.estado='pendiente')>=5 then raise exception 'DOCUMENT_PENDING_LIMIT_RECOVER_FIRST'; end if;
 if p_replace is not null then
 select * into v_old from kx_entity_docs_private.documents where id=p_replace and club_id=p_club_id and estado='vigente';
 if not found or not kx_entity_docs_private.allowed(p_club_id,v_old.category,true) or v_old.category<>p_category then raise exception 'DOCUMENT_REPLACEMENT_DENIED'; end if;
 end if;
 v_path:=p_club_id::text||'/'||v_id::text||case p_mime_type when 'application/pdf' then '.pdf' when 'image/jpeg' then '.jpg' when 'image/png' then '.png' when 'image/webp' then '.webp' when 'text/csv' then '.csv' when 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then '.xlsx' else '.invalid' end;
 insert into kx_entity_docs_private.documents(id,club_id,nombre,category,metadata,filename,mime_type,storage_path,tamano_bytes,created_by,replaces_id)
 values(v_id,p_club_id,btrim(p_nombre),p_category,coalesce(p_metadata,'{}')-'legacy_document_id',p_filename,p_mime_type,v_path,p_size,auth.uid(),p_replace);
 insert into kx_entity_docs_private.audit(club_id,document_id,actor,operation) values(p_club_id,v_id,auth.uid(),'reserve');
 return jsonb_build_object('id',v_id,'storage_path',v_path);
end $$;

revoke all on function public.app_kx_entity_docs_reserve(uuid,text,text,jsonb,text,text,bigint,uuid) from public,anon,authenticated;
grant execute on function public.app_kx_entity_docs_reserve(uuid,text,text,jsonb,text,text,bigint,uuid) to authenticated;

do $$ begin
 if not exists(select 1 from pg_proc where oid='public.app_kx_profile_docs_reserve(uuid,text,text,jsonb,text,text,bigint,uuid)'::regprocedure and md5(prosrc) in ('61194071b78b706f1f0b8d01c3d3bde9','dbc0ca27f4ed061d4efed97d88d6d283')) then raise exception 'ARCHIVE_RESERVE_CONTRACT_CHANGED'; end if;
 if not exists(select 1 from storage.buckets where id='kx-profile-documents' and not public and file_size_limit=10485760 and allowed_mime_types <@ array['application/pdf','image/jpeg','image/png','image/webp','text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']::text[] and array['application/pdf','image/jpeg','image/png','image/webp']::text[] <@ allowed_mime_types) then raise exception 'ARCHIVE_BUCKET_UNSAFE'; end if;
end $$;

alter table kx_profile_docs_private.documents drop constraint documents_mime_type_check;
alter table kx_profile_docs_private.documents add constraint documents_mime_type_check check(mime_type in ('application/pdf','image/jpeg','image/png','image/webp','text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
update storage.buckets set allowed_mime_types=array['application/pdf','image/jpeg','image/png','image/webp','text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] where id='kx-profile-documents';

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
 v_path:=p_profile_id::text||'/'||v_id::text||case p_mime_type when 'application/pdf' then '.pdf' when 'image/jpeg' then '.jpg' when 'image/png' then '.png' when 'image/webp' then '.webp' when 'text/csv' then '.csv' when 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then '.xlsx' else '.invalid' end;
 insert into kx_profile_docs_private.documents(id,profile_id,nombre,category,metadata,filename,mime_type,storage_path,tamano_bytes,created_by,replaces_id)
 values(v_id,p_profile_id,btrim(p_nombre),p_category,coalesce(p_metadata,'{}')-'legacy_document_id',p_filename,p_mime_type,v_path,p_size,auth.uid(),p_replace);
 insert into kx_profile_docs_private.audit(profile_id,document_id,actor,operation) values(p_profile_id,v_id,auth.uid(),'reserve');
 return jsonb_build_object('id',v_id,'storage_path',v_path);
end $$;

revoke all on function public.app_kx_profile_docs_reserve(uuid,text,text,jsonb,text,text,bigint,uuid) from public,anon,authenticated;
grant execute on function public.app_kx_profile_docs_reserve(uuid,text,text,jsonb,text,text,bigint,uuid) to authenticated;

commit;
