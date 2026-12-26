-- Execute ONLY after explicitly authorized deploy of exact Edge source and end-to-end verification.
begin;
do $$begin
 if to_regclass('kx_directory.web_portrait_gate_v1') is null or to_regclass('kx_directory.web_portrait_v1') is null
 or to_regprocedure('public.kx_directory_web_portrait_v1(text)') is null or to_regprocedure('public.kx_directory_web_portrait_save_v1(uuid,uuid,uuid,timestamptz,uuid,text,text)') is null
 or to_regprocedure('public.kx_directory_web_portrait_remove_v1(uuid)') is null then raise exception 'PORTRAIT_SOURCE_REQUIRED';end if;
 if not exists(select 1 from pg_class where oid='kx_directory.web_portrait_gate_v1'::regclass and relrowsecurity)
 or not exists(select 1 from pg_class where oid='kx_directory.web_portrait_v1'::regclass and relrowsecurity)
 or exists(select 1 from unnest(array['anon','authenticated','service_role']) r cross join unnest(array['kx_directory.web_portrait_gate_v1','kx_directory.web_portrait_v1']) v where has_table_privilege(r,v,'select,insert,update,delete,truncate,references,trigger'))
 then raise exception 'PORTRAIT_TABLE_ACL_DRIFT';end if;
 if has_function_privilege('authenticated','public.kx_directory_web_portrait_save_v1(uuid,uuid,uuid,timestamptz,uuid,text,text)','execute')
 or has_function_privilege('anon','public.kx_directory_web_portrait_save_v1(uuid,uuid,uuid,timestamptz,uuid,text,text)','execute')
 or not has_function_privilege('service_role','public.kx_directory_web_portrait_save_v1(uuid,uuid,uuid,timestamptz,uuid,text,text)','execute')
 or not has_function_privilege('authenticated','public.kx_directory_web_portrait_remove_v1(uuid)','execute')
 or has_function_privilege('anon','public.kx_directory_web_portrait_remove_v1(uuid)','execute')
 or not has_function_privilege('anon','public.kx_directory_web_portrait_v1(text)','execute')
 or has_table_privilege('anon','kx_directory.web_portrait_v1','select') or has_table_privilege('authenticated','kx_directory.web_portrait_v1','select') then raise exception 'PORTRAIT_ACL_DRIFT';end if;
 update kx_directory.web_portrait_gate_v1 set enabled=true where singleton and not enabled;
 if not found then raise exception 'PORTRAIT_GATE_STATE';end if;
end$$;
commit;
