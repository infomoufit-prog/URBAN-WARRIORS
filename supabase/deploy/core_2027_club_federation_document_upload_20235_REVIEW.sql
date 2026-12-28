-- Club federation files: reuse the existing internal entity archive and storage.
-- No licence, verification, publication or external sharing is created by uploading a file.
begin;
do $$ begin
 if not exists(select 1 from pg_proc where oid='public.app_kx_entity_docs_reserve(uuid,text,text,jsonb,text,text,bigint,uuid)'::regprocedure and md5(prosrc)='95264fbf5008c7222e06f5a1b657ca1c')
 or not exists(select 1 from pg_proc where oid='public.app_kx_entity_docs_finalize(uuid,uuid)'::regprocedure and md5(prosrc)='bf46fa165b374b6d46a4854082afc8b7')
 or not exists(select 1 from pg_proc where oid='kx_entity_docs_private.allowed(uuid,text,boolean)'::regprocedure and md5(prosrc)='5c365cd2b76c65a47fbda6fcf12e79a6') then raise exception 'FED_DOC_ARCHIVE_CONTRACT_CHANGED'; end if;
 if not exists(select 1 from storage.buckets where id='kx-entity-documents' and not public and file_size_limit=10485760 and array['application/pdf','image/jpeg','image/png','image/webp']::text[] <@ allowed_mime_types) then raise exception 'FED_DOC_ARCHIVE_BUCKET_UNSAFE'; end if;
end $$;
create table if not exists kx_entity_docs_private.member_federation_links(
 document_id uuid primary key references kx_entity_docs_private.documents(id) on delete cascade,
 club_id uuid not null,
 socio_id uuid not null,
 kind text not null check(kind in ('card','license','certificate','other')),
 digest text not null check(digest~'^[a-f0-9]{64}$'),
 request_id uuid not null unique,
 by_user uuid not null,
 created_at timestamptz not null default now(),
 foreign key (club_id,socio_id) references public.socios(club_id,id)
);
alter table kx_entity_docs_private.member_federation_links enable row level security;
revoke all on kx_entity_docs_private.member_federation_links from public,anon,authenticated;
create index if not exists member_federation_links_scope_idx on kx_entity_docs_private.member_federation_links(club_id,socio_id);

create or replace function public.app_kx_club_fed_files_members_20235(p_club_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_entity_docs_private.allowed(p_club_id,'federativas',false) then raise exception 'FED_DOC_ACCESS_DENIED' using errcode='42501'; end if;
 -- Include homonyms, unlinked students and pre-enrolments. Never send contact details.
 return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',concat_ws(' ',s.nombre,s.apellidos),'state',s.estado,'reference',right(s.id::text,8)) order by s.apellidos,s.nombre,s.id) from public.socios s where s.club_id=p_club_id and s.estado in ('activo','prealta')),'[]'::jsonb);
end $$;

create or replace function public.app_kx_club_fed_files_reserve_20235(p_club_id uuid,p_socio_id uuid,p_kind text,p_filename text,p_mime_type text,p_size bigint,p_digest text,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l kx_entity_docs_private.member_federation_links; d kx_entity_docs_private.documents; r jsonb;
begin
 if not kx_entity_docs_private.allowed(p_club_id,'federativas',true) then raise exception 'FED_DOC_ACCESS_DENIED' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('card','license','certificate','other') or p_request_id is null or p_digest is null or p_digest!~'^[a-f0-9]{64}$' or p_filename is null or length(btrim(p_filename)) not between 1 and 200 or p_filename~'[[:cntrl:]/\\]' or p_mime_type is null or p_mime_type not in ('application/pdf','image/jpeg','image/png','image/webp') or p_size is null or p_size not between 1 and 10485760 then raise exception 'FED_DOC_INVALID'; end if;
 -- Same order as canonical reserve; protect member and prevent duplicate retries.
 perform pg_advisory_xact_lock(hashtextextended(p_club_id::text||':'||auth.uid()::text,0));
 perform 1 from public.socios s where s.club_id=p_club_id and s.id=p_socio_id and s.estado in ('activo','prealta') for share;
 if not found then raise exception 'FED_DOC_MEMBER_INVALID' using errcode='42501'; end if;
 select * into l from kx_entity_docs_private.member_federation_links where request_id=p_request_id;
 if found then
  if l.club_id<>p_club_id or l.socio_id<>p_socio_id or l.by_user<>auth.uid() or l.kind<>p_kind or l.digest<>p_digest then raise exception 'FED_DOC_REQUEST_REUSED'; end if;
  select * into d from kx_entity_docs_private.documents where id=l.document_id and club_id=p_club_id and category='federativas';
  if not found or d.filename<>p_filename or d.mime_type<>p_mime_type or d.tamano_bytes<>p_size or d.estado not in ('pendiente','vigente') then raise exception 'FED_DOC_REQUEST_REUSED'; end if;
  return jsonb_build_object('id',d.id,'storage_path',d.storage_path,'state',d.estado);
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_club_id::text||':'||p_socio_id::text||':'||p_digest,0));
 if exists(select 1 from kx_entity_docs_private.member_federation_links linked join kx_entity_docs_private.documents archived_doc on archived_doc.id=linked.document_id where linked.club_id=p_club_id and linked.socio_id=p_socio_id and linked.digest=p_digest and archived_doc.estado<>'abandonado') then raise exception 'FED_DOC_DUPLICATE'; end if;
 r:=public.app_kx_entity_docs_reserve(p_club_id,btrim(p_filename),'federativas','{}'::jsonb,p_filename,p_mime_type,p_size,null);
 insert into kx_entity_docs_private.member_federation_links(document_id,club_id,socio_id,kind,digest,request_id,by_user) values((r->>'id')::uuid,p_club_id,p_socio_id,p_kind,p_digest,p_request_id,auth.uid());
 return r||jsonb_build_object('state','pendiente');
end $$;

create or replace function public.app_kx_club_fed_files_finalize_20235(p_club_id uuid,p_document_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l kx_entity_docs_private.member_federation_links; r jsonb;
begin
 if not kx_entity_docs_private.allowed(p_club_id,'federativas',true) then raise exception 'FED_DOC_ACCESS_DENIED' using errcode='42501'; end if;
 select * into l from kx_entity_docs_private.member_federation_links where club_id=p_club_id and document_id=p_document_id and by_user=auth.uid();
 if not found then raise exception 'FED_DOC_ACCESS_DENIED' using errcode='42501'; end if;
 -- A reservation remains associated with the original member even when their account is linked or archived.
 r:=public.app_kx_entity_docs_finalize(p_club_id,p_document_id);
 return r||jsonb_build_object('socio_id',l.socio_id,'kind',l.kind);
end $$;

create or replace function public.app_kx_club_fed_files_list_20235(p_club_id uuid,p_socio_id uuid default null,p_document_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_entity_docs_private.allowed(p_club_id,'federativas',false) then raise exception 'FED_DOC_ACCESS_DENIED' using errcode='42501'; end if;
 if p_socio_id is not null and not exists(select 1 from public.socios where club_id=p_club_id and id=p_socio_id) then raise exception 'FED_DOC_MEMBER_INVALID' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.creado_en desc,x.id) from (
 select d.id,d.club_id,l.socio_id,l.kind,s.nombre||' '||coalesce(s.apellidos,'') member_name,d.filename,d.mime_type,d.estado,d.creado_en
 from kx_entity_docs_private.member_federation_links l
 join kx_entity_docs_private.documents d on d.id=l.document_id and d.club_id=l.club_id and d.category='federativas'
 join public.socios s on s.club_id=l.club_id and s.id=l.socio_id
 where l.club_id=p_club_id and (p_socio_id is null or l.socio_id=p_socio_id) and (p_document_id is null or d.id=p_document_id)
 and (d.estado in ('vigente','archivado','sustituido') or d.estado='pendiente' and d.created_by=auth.uid())
 order by d.creado_en desc,d.id limit 500) x),'[]'::jsonb);
end $$;

revoke all on function public.app_kx_club_fed_files_members_20235(uuid),public.app_kx_club_fed_files_reserve_20235(uuid,uuid,text,text,text,bigint,text,uuid),public.app_kx_club_fed_files_finalize_20235(uuid,uuid),public.app_kx_club_fed_files_list_20235(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.app_kx_club_fed_files_members_20235(uuid),public.app_kx_club_fed_files_reserve_20235(uuid,uuid,text,text,text,bigint,text,uuid),public.app_kx_club_fed_files_finalize_20235(uuid,uuid),public.app_kx_club_fed_files_list_20235(uuid,uuid,uuid) to authenticated;
commit;
