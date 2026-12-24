-- Requires core_2027_entity_documents_REVIEW.sql first.
begin;
create table if not exists kx_entity_docs_private.pdf_text_index(
 document_id uuid primary key references kx_entity_docs_private.documents(id) on delete cascade,
 club_id uuid not null references public.clubes(id),
 storage_path text not null,
 extracted_text text not null check(length(extracted_text) between 1 and 40000 and octet_length(extracted_text)<=160000),
 pages integer not null check(pages between 1 and 20),
 empty_pages integer not null check(empty_pages>=0 and empty_pages<pages),
 source_engine text not null check(source_engine='pdfjs-6.5.438-reviewed'),
 indexed_by uuid not null,
 indexed_at timestamptz not null default clock_timestamp()
);
alter table kx_entity_docs_private.pdf_text_index enable row level security;
revoke all on kx_entity_docs_private.pdf_text_index from public,anon,authenticated,service_role;

create or replace function public.app_kx_entity_pdf_index_set(p_club_id uuid,p_id uuid,p_expected timestamptz,p_text text,p_pages integer,p_empty_pages integer,p_confirm boolean)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare d kx_entity_docs_private.documents;
begin
 select * into d from kx_entity_docs_private.documents where id=p_id and club_id=p_club_id and estado='vigente' and mime_type='application/pdf' for update;
 if not found or not kx_entity_docs_private.allowed(p_club_id,d.category,true) then raise exception 'DOCUMENT_ACCESS_DENIED' using errcode='42501';end if;
 if d.actualizado_en is distinct from p_expected then raise exception 'DOCUMENT_CHANGED';end if;
 if p_confirm is distinct from true or length(btrim(coalesce(p_text,''))) not between 1 and 40000 or octet_length(p_text)>160000 or p_pages is null or p_pages not between 1 and 20 or p_empty_pages is null or p_empty_pages<0 or p_empty_pages>=p_pages then raise exception 'PDF_INDEX_REVIEW_REQUIRED';end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='kx-entity-documents' and o.name=d.storage_path and o.metadata->>'mimetype'=d.mime_type and o.metadata->>'size'=d.tamano_bytes::text) then raise exception 'DOCUMENT_UPLOAD_NOT_VERIFIED';end if;
 insert into kx_entity_docs_private.pdf_text_index(document_id,club_id,storage_path,extracted_text,pages,empty_pages,source_engine,indexed_by)
 values(d.id,d.club_id,d.storage_path,btrim(p_text),p_pages,p_empty_pages,'pdfjs-6.5.438-reviewed',auth.uid())
 on conflict(document_id) do update set extracted_text=excluded.extracted_text,pages=excluded.pages,empty_pages=excluded.empty_pages,source_engine=excluded.source_engine,indexed_by=excluded.indexed_by,indexed_at=clock_timestamp(),storage_path=excluded.storage_path;
 update kx_entity_docs_private.documents set actualizado_en=clock_timestamp() where id=d.id;
 insert into kx_entity_docs_private.audit(club_id,document_id,actor,operation) values(d.club_id,d.id,auth.uid(),'pdf_text_index_reviewed');
 return jsonb_build_object('ok',true,'id',d.id);
end $$;

create or replace function public.app_kx_entity_pdf_index_remove(p_club_id uuid,p_id uuid,p_expected timestamptz)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare d kx_entity_docs_private.documents;
begin
 select * into d from kx_entity_docs_private.documents where id=p_id and club_id=p_club_id and estado in ('vigente','archivado','sustituido') for update;
 if not found or not kx_entity_docs_private.allowed(p_club_id,d.category,true) then raise exception 'DOCUMENT_ACCESS_DENIED' using errcode='42501';end if;
 if d.actualizado_en is distinct from p_expected then raise exception 'DOCUMENT_CHANGED';end if;
 delete from kx_entity_docs_private.pdf_text_index where document_id=d.id and club_id=d.club_id;
 update kx_entity_docs_private.documents set actualizado_en=clock_timestamp() where id=d.id;
 insert into kx_entity_docs_private.audit(club_id,document_id,actor,operation) values(d.club_id,d.id,auth.uid(),'pdf_text_index_removed');
 return jsonb_build_object('ok',true,'id',d.id);
end $$;

create or replace function public.app_kx_entity_docs_list(p_club_id uuid,p_query text default '',p_status text default 'vigente')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare q text:=lower(left(btrim(coalesce(p_query,'')),200));
begin
 if p_status not in ('vigente','archivado','sustituido','pendiente','todos') or p_status is null then raise exception 'INVALID_DOCUMENT_STATUS';end if;
 if not (kx_entity_docs_private.allowed(p_club_id,'facturas',false) or kx_entity_docs_private.allowed(p_club_id,'otro',false)) then raise exception 'DOCUMENT_ACCESS_DENIED' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(d) order by d.creado_en desc) from (
 select d.id,d.club_id,d.nombre,d.category,d.metadata,d.estado,d.filename,d.mime_type,d.creado_en,d.actualizado_en,d.replaces_id,d.replaced_by,
 (i.document_id is not null) as pdf_indexed,i.indexed_at as pdf_indexed_at, i.empty_pages as pdf_empty_pages,
 (d.estado='vigente' and q<>'' and i.document_id is not null and position(q in lower(i.extracted_text))>0) as matched_content
 from kx_entity_docs_private.documents d left join kx_entity_docs_private.pdf_text_index i on i.document_id=d.id and i.club_id=d.club_id and i.storage_path=d.storage_path
 where d.club_id=p_club_id and (d.estado in ('vigente','archivado','sustituido') and (p_status='todos' or d.estado=p_status) or p_status='pendiente' and d.estado='pendiente' and d.created_by=auth.uid())
 and kx_entity_docs_private.allowed(p_club_id,d.category,false)
 and (position(q in lower(concat_ws(' ',d.nombre,d.filename,d.category,d.metadata::text)))>0 or q='' or (d.estado='vigente' and i.document_id is not null and position(q in lower(i.extracted_text))>0))
 order by d.creado_en desc limit 500) d),'[]'::jsonb);
end $$;
revoke all on function public.app_kx_entity_pdf_index_set(uuid,uuid,timestamptz,text,integer,integer,boolean) from public,anon,service_role;
revoke all on function public.app_kx_entity_pdf_index_remove(uuid,uuid,timestamptz) from public,anon,service_role;
grant execute on function public.app_kx_entity_pdf_index_set(uuid,uuid,timestamptz,text,integer,integer,boolean) to authenticated;
grant execute on function public.app_kx_entity_pdf_index_remove(uuid,uuid,timestamptz) to authenticated;
-- Existing list's grants remain unchanged; assert anon denied.
do $$begin if has_function_privilege('anon','public.app_kx_entity_docs_list(uuid,text,text)','execute') then raise exception 'PDF_INDEX_LIST_UNSAFE'; end if;end$$;
commit;
