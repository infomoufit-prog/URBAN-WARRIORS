-- REVIEW ONLY: operator activation after exact release CI, explicit authorization,
-- dependency and live source review. No automatic migration or execution.
-- Does not change age rules, consent/publication, identities or records.
begin;
lock table kx_fed_bout_private.config in exclusive mode;
do $guard$
declare r record;oid_value oid;p record;updated int;
begin
  if (select count(*) from kx_fed_bout_private.config where singleton and not enabled)<>1 then raise exception 'VALIDATION_ACTIVATION_GATE_DRIFT';end if;
  if not coalesce(kx_sport_record_private.enabled(),false) then raise exception 'VALIDATION_ACTIVATION_DEPENDENCY';end if;
  for r in select * from (values
    ('kx_fed_bout_private.enabled()','6bf2afc1a48c8b5809a5aa27c70ad524',false,false,false),
    ('kx_fed_bout_private.source(uuid,uuid,uuid,uuid)','b1394a49855911189bb222de230569ac',false,false,false),
    ('kx_fed_bout_private.hash(jsonb)','d2587952fbefadec324c2c5529ce6244',false,false,false),
    ('kx_fed_bout_private.current(uuid)','3a1eab25291d468d084da5f7afaf00be',false,false,false),
    ('kx_fed_bout_private.invalidate()','20e9e92fd7e804b71748b800e32b219f',false,false,true),
    ('public.kx_federation_bout_decide_20239(uuid,uuid,uuid,uuid,bigint,text,boolean)','9af0a01d056cdbbf3c710a90404eeaca',false,true,true),
    ('public.kx_federation_bout_candidates_20239(uuid,uuid)','dd95a509dd1fe04117bd67e3f2525934',false,true,true),
    ('public.kx_sport_verified_bouts_20239(uuid,text,uuid,uuid)','a1e9faa767d4800c37f8b232d0c9adab',false,true,true),
    ('public.kx_directory_verified_history_20239(text)','e1e1a93c2b721ff765d16b71229a3893',true,true,true),
    ('public.kx_sport_card_verified_history_20239(uuid)','0b4c08b3dff1387e191a4ea6ca3695af',false,true,true)
  ) v(signature,body_md5,anon_exec,user_exec,definer) loop
    oid_value:=to_regprocedure(r.signature);
    if oid_value is null then raise exception 'VALIDATION_ACTIVATION_SOURCE_DRIFT';end if;
    select md5(prosrc) as body_md5,prosecdef,proconfig,pg_get_userbyid(proowner) as owner into p from pg_proc where oid=oid_value;
    if p.body_md5 is distinct from r.body_md5 or p.prosecdef is distinct from r.definer or p.proconfig is distinct from array['search_path=""']::text[] or p.owner is distinct from 'postgres' or has_function_privilege('anon',oid_value,'execute') is distinct from r.anon_exec or has_function_privilege('authenticated',oid_value,'execute') is distinct from r.user_exec or has_function_privilege('service_role',oid_value,'execute') then raise exception 'VALIDATION_ACTIVATION_SOURCE_OR_ACL_DRIFT';end if;
  end loop;
  if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='kx_fed_bout_private' and c.relkind='r' and c.relname in ('config','decisions','audit') and c.relrowsecurity and not has_table_privilege('anon',c.oid,'select,insert,update,delete') and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete') and not has_table_privilege('service_role',c.oid,'select,insert,update,delete'))<>3 then raise exception 'VALIDATION_ACTIVATION_TABLE_ACL_DRIFT';end if;
  if (select count(*) from pg_trigger where not tgisinternal and tgfoid='kx_fed_bout_private.invalidate()'::regprocedure and tgenabled in ('O','A') and tgname in ('federation_verify_declared_change','federation_verify_fight_change','federation_verify_event_change','federation_verify_registration_change','federation_verify_athlete_change','federation_verify_identity_change','federation_verify_social_change'))<>7 then raise exception 'VALIDATION_ACTIVATION_TRIGGER_DRIFT';end if;
  -- No old decision resurrection on initial rollout. A later reactivation needs explicit review of previous rows.
  if exists(select 1 from kx_fed_bout_private.decisions) or exists(select 1 from kx_fed_bout_private.audit) then raise exception 'VALIDATION_ACTIVATION_EXISTING_DECISIONS_REVIEW_REQUIRED';end if;
  update kx_fed_bout_private.config set enabled=true where singleton and not enabled;
  get diagnostics updated=row_count;
  if updated<>1 or not kx_fed_bout_private.enabled() then raise exception 'VALIDATION_ACTIVATION_READBACK';end if;
end$guard$;
notify pgrst,'reload schema';
commit;
