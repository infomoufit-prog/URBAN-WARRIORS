-- Only after publication and independent withdrawal endpoint/readback verified.
begin;
do $$begin
 if not exists(select 1 from kx_club_fighter_private.publication_config where singleton and not enabled)
 or not exists(select 1 from pg_class where oid='kx_club_fighter_private.publication_grants'::regclass and relrowsecurity)
 or not exists(select 1 from pg_class where oid='kx_club_fighter_private.publication_audit'::regclass and relrowsecurity)
 or not has_function_privilege('authenticated','public.kx_club_fighter_revoke_v1(uuid)','execute')
 or has_function_privilege('anon','public.kx_club_fighter_revoke_v1(uuid)','execute')
 or has_function_privilege('anon','public.kx_club_fighter_publish_v1(uuid,uuid,uuid,integer,text,text[],text,numeric)','execute')
 or not exists(select 1 from pg_class where oid='kx_club_fighter_private.publication_config'::regclass and relrowsecurity)
 or exists(select 1 from unnest(array['anon','authenticated','service_role']) r cross join unnest(array['kx_club_fighter_private.publication_grants','kx_club_fighter_private.publication_audit','kx_club_fighter_private.publication_config']) v where has_table_privilege(r,v,'select,insert,update,delete,truncate,references,trigger'))
 then raise exception 'DIRECTORY_DELEGATION_ACTIVATION_GUARD';end if;
end$$;
update kx_club_fighter_private.publication_config set enabled=true where singleton and not enabled;
commit;
