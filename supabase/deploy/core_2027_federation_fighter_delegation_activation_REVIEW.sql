-- Separate explicit activation, only after the REVIEW migration and QA are approved.
-- This file is NOT part of an automatic release.
begin;
do $$begin
 if to_regprocedure('public.kx_federation_directory_publish_v1(uuid,uuid,uuid,uuid,integer,numeric)') is null
 or to_regprocedure('public.kx_federation_directory_revoke_v1(uuid)') is null
 or has_function_privilege('anon','public.kx_federation_directory_publish_v1(uuid,uuid,uuid,uuid,integer,numeric)','EXECUTE')
 or not has_function_privilege('authenticated','public.kx_federation_directory_revoke_v1(uuid)','EXECUTE')
 then raise exception 'FED_DIRECTORY_ACTIVATION_GUARD';end if;
end$$;
update kx_fed_directory_private.config set enabled=true where singleton;
commit;
