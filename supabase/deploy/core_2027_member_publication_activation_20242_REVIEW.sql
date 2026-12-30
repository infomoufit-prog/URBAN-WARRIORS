-- KOMBAX 20242: activate existing adult-only member sports publication.
-- Existing frontend flags are live; no new deployment. No identity creation, no backfill, no photo gates.
-- Bryan 2026-12-30 20:42 Madrid explicitly authorized resolving this path.
begin;
lock table kx_club_fighter_private.member_adult_evidence_config, kx_club_fighter_private.sport_doc_age_config,
 kx_club_fighter_private.member_sport_transition_config, kx_club_fighter_private.member_directory_config in share row exclusive mode;
do $guard$
begin
 if exists (
  select 1 from (values
  ('kx_club_fighter_private','active_holder','753bfd2a301aea8c8d3a4e96962822b1',false,false),
  ('kx_club_fighter_private','grant_current','9e0ce5f47d29df21435800876f2c993d',false,true),
  ('kx_club_fighter_private','member_adult_current','6a06799c859c2423980a5803d8bc653e',false,true),
  ('kx_club_fighter_private','member_age_source','97de223aace8a6f43b35703cd4e7be34',false,true),
  ('kx_club_fighter_private','member_record_actor','8ba3b052b71b622c581bc6b427ab20ad',false,false),
  ('kx_club_fighter_private','member_transition_age_ok','4d46afb671d886d9edb973a8c9d59547',false,true),
  ('kx_club_fighter_private','member_transition_ready','b6152b798bf23d4bb5e4e6cf1048f22f',false,true),
  ('kx_club_fighter_private','sport_doc_age_account_epoch','62cdb387f3e93e5e9c3b202af30c1df3',false,true),
  ('kx_club_fighter_private','sport_doc_age_current','b604d302f250221790a68d0a30ace5e6',false,true),
  ('kx_club_fighter_private','sport_doc_age_fingerprint','49584c292dfeb5f1d1bb99daaf31ee36',false,true),
  ('public','kx_club_member_sport_record_read_20237','1f14568419a62f0b3d62c4f523bd6367',true,true),
  ('public','kx_club_member_sport_record_save_20237','99e8cdced048208e343c38eb51325c7c',true,true),
  ('public','kx_member_sport_age_holder_choice_20237','e74b9444056456a31f0d2bbd1e1b61fa',true,true),
  ('public','kx_member_sport_age_holder_read_20237','42345f7a7a80818a1f898061c750e229',true,true),
  ('public','kx_member_sport_age_owner_decide_20237','dfa761b281110103c5c8bd98047b4de7',true,true),
  ('public','kx_member_sport_age_owner_queue_20237','39cb523eb3319632d8aba614ecf637a4',true,true),
  ('public','kx_member_sport_age_owner_read_20237','fd166dd456ce6df315e39a8d16734937',true,true),
  ('public','kx_member_sport_age_revoke_20237','fe18d0863899f10b771fc4083e6b5d6d',true,true),
  ('public','kx_member_sport_public_set_20237','e19867cd48bcb27f0d19dd0b1cf286f8',true,true),
  ('public','kx_member_sport_public_status_20237','e7832c82efca86a343a2de4438d5eb6e',true,true),
  ('public','kx_member_sport_transition_prepare_20237','c7cb9e7af40153fe6a8f104d38f26a62',true,true),
  ('public','kx_member_sport_transition_read_20237','8d0ac85e47d218c2110dcf1716556b94',true,true),
  ('public','kx_member_sport_transition_revoke_20237','e612e8e03c32d04b7842648b1abcde20',true,true),
  ('public','kx_sport_doc_age_holder_read_20237','9237ca2ade74a8e8f917bc8298d8e231',true,true),
  ('public','kx_sport_doc_age_holder_request_20237','5930c308ac3c6aa87780968807988723',true,true),
  ('public','kx_sport_doc_age_owner_approve_20237','708570dd29b1cb3d682a6cd274f45773',true,true),
  ('public','kx_sport_doc_age_owner_queue_20237','a0c3694ec2d799f683cf3a14febed232',true,true),
  ('public','kx_sport_doc_age_owner_read_20237','425d4aa2345b13c2c1270c70c5ed69ff',true,true),
  ('public','kx_sport_doc_age_revoke_20237','66cc4a1eacd01fa1d7142163785c4d54',true,true)
  ) as expected(schema_name,fn,body_md5,auth_exec,secdef)
  where not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname=expected.schema_name and p.proname=expected.fn
    and md5(p.prosrc)=expected.body_md5 and p.prosecdef=expected.secdef
    and has_function_privilege('authenticated',p.oid,'EXECUTE')=expected.auth_exec
    and not has_function_privilege('anon',p.oid,'EXECUTE') and not has_function_privilege('service_role',p.oid,'EXECUTE'))
 ) then raise exception 'MEMBER_ACTIVATION_FUNCTION_DRIFT'; end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where ((n.nspname='kx_club_fighter_private' and c.relname in ('member_sport_records','member_adult_evidence_config','member_adult_evidence','member_age_reuse_choices','member_adult_evidence_audit','sport_doc_age_config','sport_doc_age_referrals','sport_doc_age_audit','member_sport_transition_config','member_sport_transition_candidates','member_sport_transition_audit','member_directory_config','member_directory_publications','member_directory_audit'))
  or (n.nspname='kx_directory' and c.relname in ('member_sports_only_20237','directory_profiles_20237','directory_categories_20237')))
   and ((c.relkind='r' and not c.relrowsecurity) or has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE'))
 ) then raise exception 'MEMBER_ACTIVATION_ACCESS_DRIFT'; end if;
 if not exists(select 1 from kx_club_fighter_private.publication_config where singleton and enabled)
 or not exists(select 1 from kx_club_fighter_private.member_adult_evidence_config where singleton and not enabled)
 or not exists(select 1 from kx_club_fighter_private.sport_doc_age_config where singleton and not enabled)
 or not exists(select 1 from kx_club_fighter_private.member_sport_transition_config where singleton and not enabled)
 or not exists(select 1 from kx_club_fighter_private.member_directory_config where singleton and not enabled)
 or exists(select 1 from kx_club_fighter_private.member_sport_transition_candidates)
 or exists(select 1 from kx_club_fighter_private.member_directory_publications)
 or exists(select 1 from kx_club_fighter_private.member_adult_evidence)
 or exists(select 1 from kx_club_fighter_private.sport_doc_age_referrals)
 or exists(select 1 from kx_club_fighter_private.member_age_reuse_choices)
 then raise exception 'MEMBER_ACTIVATION_UNEXPECTED_EXISTING_STATE'; end if;
 if not exists(select 1 from kx_club_fighter_private.member_portrait_config_20241 where singleton and not private_enabled and not public_enabled)
 or not exists(select 1 from kx_club_fighter_private.portrait_config_20241 where singleton and not enabled)
 then raise exception 'MEMBER_ACTIVATION_PORTRAIT_SCOPE_DRIFT'; end if;
end
$guard$;
update kx_club_fighter_private.member_adult_evidence_config set enabled=true where singleton and not enabled;
update kx_club_fighter_private.sport_doc_age_config set enabled=true where singleton and not enabled;
update kx_club_fighter_private.member_sport_transition_config set enabled=true where singleton and not enabled;
update kx_club_fighter_private.member_directory_config set enabled=true where singleton and not enabled;
do $post$
begin
 if not exists(select 1 from kx_club_fighter_private.member_adult_evidence_config where singleton and enabled)
 or not exists(select 1 from kx_club_fighter_private.sport_doc_age_config where singleton and enabled)
 or not exists(select 1 from kx_club_fighter_private.member_sport_transition_config where singleton and enabled)
 or not exists(select 1 from kx_club_fighter_private.member_directory_config where singleton and enabled)
 or exists(select 1 from kx_directory.member_sports_only_20237)
 then raise exception 'MEMBER_ACTIVATION_POSTCHECK'; end if;
end
$post$;
commit;
