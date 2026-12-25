-- Rebind PostgreSQL policy dependencies after the 20212 legacy function rename.
-- Keep the revoked _20212_base helpers private; no bucket visibility or grants change.
begin;
set local lock_timeout='5s';
do $$ begin
  if not has_function_privilege('authenticated','public.app_kombax_evento_storage_manage_v165(text)','EXECUTE')
     or not has_function_privilege('authenticated','public.app_kombax_evento_media_public_path_v165(text)','EXECUTE')
     or has_function_privilege('anon','public.app_kombax_evento_storage_manage_v165(text)','EXECUTE')
     or has_function_privilege('anon','public.app_kombax_evento_media_public_path_v165(text)','EXECUTE')
     or has_function_privilege('authenticated','public.app_kombax_evento_storage_manage_v165_20212_base(text)','EXECUTE')
     or has_function_privilege('authenticated','public.app_kombax_evento_media_public_path_v165_20212_base(text)','EXECUTE') then
    raise exception 'STORAGE_POLICY_WRAPPER_PRIVILEGES_UNEXPECTED';
  end if;
end $$;
alter policy kombax_events_media_insert_v165 on storage.objects
  with check(bucket_id='kombax-events-media' and public.app_kombax_evento_storage_manage_v165(name));
alter policy kombax_events_media_select_v165 on storage.objects
  using(bucket_id='kombax-events-media' and (public.app_kombax_evento_storage_manage_v165(name) or public.app_kombax_evento_media_public_path_v165(name)));
alter policy kombax_events_media_delete_v165 on storage.objects
  using(bucket_id='kombax-events-media' and public.app_kombax_evento_storage_manage_v165(name));
do $$ begin
 if exists (select 1 from pg_policy p join pg_depend d on d.classid='pg_policy'::regclass and d.objid=p.oid and d.refclassid='pg_proc'::regclass join pg_proc f on f.oid=d.refobjid where p.polrelid='storage.objects'::regclass and f.proname in ('app_kombax_evento_storage_manage_v165_20212_base','app_kombax_evento_media_public_path_v165_20212_base')) then
  raise exception 'STORAGE_POLICY_STILL_REFERENCES_REVOKED_BASE';
 end if;
end $$;
commit;
