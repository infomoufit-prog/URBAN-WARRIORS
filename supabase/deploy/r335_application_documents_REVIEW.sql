-- Verified: owner reads three active documents, unrelated authenticated account denied. No file path or contents returned.
-- R335: expose only the current applicant's active document count, never the path or contents.
-- Review and test with owner, unrelated account and anonymous user before production.
begin;
create or replace function public.app_kx_application_document_status_r335(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_count integer;
begin
 if v_uid is null or not exists(select 1 from public.kombax_solicitudes_alta s where s.id=p_id and (s.perfil_id=v_uid or (s.perfil_directo_id is not null and public.app_kombax_puede_gestionar_perfil_v070(s.perfil_directo_id,'admin')))) then
   raise exception 'APPLICATION_ACCESS_REQUIRED';
 end if;
 select count(*) into v_count from public.kombax_verificacion_documentos d where d.solicitud_id=p_id and d.estado='active';
 return pg_catalog.jsonb_build_object('active_documents',v_count);
end $$;
revoke all on function public.app_kx_application_document_status_r335(uuid) from public,anon;
grant execute on function public.app_kx_application_document_status_r335(uuid) to authenticated;
commit;
