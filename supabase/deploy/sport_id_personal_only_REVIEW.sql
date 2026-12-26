-- KOMBAX Sport ID: personal issuance only. REVIEW, not applied.
-- Existing cards, historical issuances, personal request and public verification remain intact.
begin;
do $guard$
begin
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('kx_sport_id_private.club_issue(uuid,uuid)')) is distinct from '7231e0be0c5b2f6e58f7e8cdb04441b6' then raise exception 'SPORT_ID_SOURCE_DRIFT'; end if;
end $guard$;
revoke execute on function public.kx_sport_id_club_issue_v1(uuid,uuid),public.kx_sport_id_club_eligible_v1(uuid),public.kx_sport_id_club_print_check_v1(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
revoke execute on function kx_sport_id_private.club_issue(uuid,uuid),kx_sport_id_private.club_eligible(uuid),kx_sport_id_private.club_print_check(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
-- Defense in depth: even a privileged legacy caller cannot issue a new card.
create or replace function kx_sport_id_private.club_issue(p_club uuid,p_socio uuid) returns jsonb
language plpgsql security invoker set search_path='' as $body$
begin
 raise exception 'SPORT_ID_PERSONAL_ONLY' using errcode='42501';
end $body$;
do $verify$
declare r text; f text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
  foreach f in array array['public.kx_sport_id_club_issue_v1(uuid,uuid)','public.kx_sport_id_club_eligible_v1(uuid)','public.kx_sport_id_club_print_check_v1(uuid,uuid,uuid,uuid)','kx_sport_id_private.club_issue(uuid,uuid)','kx_sport_id_private.club_eligible(uuid)','kx_sport_id_private.club_print_check(uuid,uuid,uuid,uuid)'] loop
   if has_function_privilege(r,f,'EXECUTE') then raise exception 'SPORT_ID_LEGACY_GRANT: % %',r,f; end if;
  end loop;
 end loop;
 if not has_function_privilege('authenticated','public.kx_sport_id_request_v1(uuid,text,text,text,text,text,boolean,boolean)','EXECUTE') then raise exception 'SPORT_ID_PERSONAL_REQUEST_GRANT'; end if;
 if not has_function_privilege('anon','public.kx_sport_id_verify_v1(uuid)','EXECUTE') then raise exception 'SPORT_ID_VERIFY_GRANT'; end if;
end $verify$;
commit;
-- Rollback: restore exact predeployment function definition and grants from reviewed snapshot; do not delete cards.
