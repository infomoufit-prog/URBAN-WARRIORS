-- REVIEW ONLY: operator activation after exact release CI, explicit authorization,
-- dependency and live source review. No automatic migration or execution.
-- Does not change age rules, consent/publication, identities or records.
begin;
lock table kx_club_record_validation_20247.config in exclusive mode;
do $guard$
declare r record;oid_value oid;p record;updated int;
begin
  if (select count(*) from kx_club_record_validation_20247.config where singleton and not enabled)<>1 then raise exception 'VALIDATION_ACTIVATION_GATE_DRIFT';end if;
  -- Existing member/canonical scope, publication and consent guards remain independent.
  for r in select * from (values
    ('kx_club_record_validation_20247.enabled()','3bac9511451a3c87c3f5bb65f27d8b72',false,false,false),
    ('kx_club_record_validation_20247.source(uuid,uuid,text,uuid)','4eb2455a050031d6ad855cfac7706c00',false,false,false),
    ('kx_club_record_validation_20247.current(kx_club_record_validation_20247.decisions)','dd8e8e9e7b185b63485e15a92fc5e7dc',false,false,false),
    ('kx_club_record_validation_20247.invalidate()','ce84b5264262dbcf26b98968e1f062f7',false,false,true),
    ('kx_club_record_validation_20247.authorized(uuid,uuid,text,uuid)','9466c2a39f9a25aec5722cd52f18313c',false,false,false),
    ('public.kx_club_sport_validation_status_20247(uuid,uuid,text,uuid)','6740b07e6162f28ae72c4889c99b0b38',false,true,true),
    ('public.kx_club_sport_validation_decide_20247(uuid,uuid,text,uuid,bigint,bigint,text,boolean)','f9675a552ef3918904f31ede435bfd55',false,true,true),
    ('kx_club_record_validation_20247.match_summary(jsonb,jsonb)','c430676a331cba0650df0a3ec8e3751d',false,false,false),
    ('public.kx_directory_club_record_validation_20247(text)','ee7a6d963345636dfbc20dcda2a17c9c',true,true,true),
    ('public.kx_sport_card_club_record_validation_20247(uuid)','9f094bb74d7d4e36cc81a2642807227e',false,true,true)
  ) v(signature,body_md5,anon_exec,user_exec,definer) loop
    oid_value:=to_regprocedure(r.signature);
    if oid_value is null then raise exception 'VALIDATION_ACTIVATION_SOURCE_DRIFT';end if;
    select md5(prosrc) as body_md5,prosecdef,proconfig,pg_get_userbyid(proowner) as owner into p from pg_proc where oid=oid_value;
    if p.body_md5 is distinct from r.body_md5 or p.prosecdef is distinct from r.definer or p.proconfig is distinct from array['search_path=""']::text[] or p.owner is distinct from 'postgres' or has_function_privilege('anon',oid_value,'execute') is distinct from r.anon_exec or has_function_privilege('authenticated',oid_value,'execute') is distinct from r.user_exec or has_function_privilege('service_role',oid_value,'execute') then raise exception 'VALIDATION_ACTIVATION_SOURCE_OR_ACL_DRIFT';end if;
  end loop;
  if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='kx_club_record_validation_20247' and c.relkind='r' and c.relname in ('config','decisions','audit') and c.relrowsecurity and not has_table_privilege('anon',c.oid,'select,insert,update,delete') and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete') and not has_table_privilege('service_role',c.oid,'select,insert,update,delete'))<>3 then raise exception 'VALIDATION_ACTIVATION_TABLE_ACL_DRIFT';end if;
  if (select count(*) from pg_trigger where not tgisinternal and tgfoid='kx_club_record_validation_20247.invalidate()'::regprocedure and tgenabled in ('O','A') and tgname in ('kx_club_record_member_revision_20247','kx_club_record_athlete_revision_20247','kx_club_record_member_link_20247','kx_club_record_manager_20247','kx_club_record_club_20247','kx_club_record_scope_20247','kx_club_record_grant_20247'))<>7 then raise exception 'VALIDATION_ACTIVATION_TRIGGER_DRIFT';end if;
  -- No old decision resurrection on initial rollout. A later reactivation needs explicit review of previous rows.
  if exists(select 1 from kx_club_record_validation_20247.decisions) or exists(select 1 from kx_club_record_validation_20247.audit) then raise exception 'VALIDATION_ACTIVATION_EXISTING_DECISIONS_REVIEW_REQUIRED';end if;
  update kx_club_record_validation_20247.config set enabled=true where singleton and not enabled;
  get diagnostics updated=row_count;
  if updated<>1 or not kx_club_record_validation_20247.enabled() then raise exception 'VALIDATION_ACTIVATION_READBACK';end if;
end$guard$;
notify pgrst,'reload schema';
commit;
