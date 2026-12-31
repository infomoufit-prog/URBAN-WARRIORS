-- OPERATOR REVIEW ONLY. Exact Interclub source 9407d747e13dba93d385264e49ae53930cf831a8.
-- Default dry run does not mutate and rolls back. Never execute in production without CEO approval.
-- Real manual-only activation requires both marker APPROVED_MANUAL_ONLY and final COMMIT, deliberately edited.
-- No camera activation; no event/pass/holder activation; no token, account, or PII output.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
SET LOCAL kx.interclub_manual_activation='DRY_RUN_MANUAL_ONLY';
DO $guard$
DECLARE marker text:=current_setting('kx.interclub_manual_activation',true); enabled_now boolean; affected integer; expected_count int; bad_count int;
BEGIN
 IF marker NOT IN('DRY_RUN_MANUAL_ONLY','APPROVED_MANUAL_ONLY') OR marker IS NULL THEN RAISE EXCEPTION 'INTERCLUB_MANUAL_MARKER_REQUIRED';END IF;
 IF to_regnamespace('kx_interclub_private_20249') IS NULL OR to_regprocedure('extensions.gen_random_bytes(integer)') IS NULL
 OR NOT EXISTS(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.session_live()') and md5(prosrc)='20e7abb175b469b4b7fd999435b86cc4')
 OR NOT EXISTS(select 1 from pg_proc where oid=to_regprocedure('kx_event_information_private.adult(uuid)') and md5(prosrc)='e19a93bb306cdd7be38f1b2985c7c8bd')
 OR NOT EXISTS(select 1 from pg_proc where oid=to_regprocedure('kx_fed_event_transfer_private.active_account(uuid)') and md5(prosrc)='732a695181dfcaadc5b007986890eae3') THEN RAISE EXCEPTION 'INTERCLUB_DEPENDENCY_DRIFT';END IF;
 -- Singleton lock is exclusive and held through all checks/readback/commit.
 SELECT enabled INTO enabled_now FROM kx_interclub_private_20249.gate WHERE singleton FOR UPDATE;
 IF NOT FOUND OR enabled_now IS DISTINCT FROM false OR (select count(*) from kx_interclub_private_20249.gate)<>1 THEN RAISE EXCEPTION 'INTERCLUB_GATE_NOT_PRISTINE';END IF;
 IF EXISTS(select 1 from kx_interclub_private_20249.events) OR EXISTS(select 1 from kx_interclub_private_20249.staff) OR EXISTS(select 1 from kx_interclub_private_20249.passes) OR EXISTS(select 1 from kx_interclub_private_20249.checkins) OR EXISTS(select 1 from kx_interclub_private_20249.audit) OR EXISTS(select 1 from kx_interclub_private_20249.rate_windows) THEN RAISE EXCEPTION 'INTERCLUB_DATA_NOT_PRISTINE';END IF;
 -- Exact seven RLS tables; no relations leaked via public/private grants, no role inheritance privilege.
 IF (select count(*) from pg_class where relnamespace='kx_interclub_private_20249'::regnamespace and relkind in('r','p','v','m','f'))<>7 OR
 (select count(*) from pg_class where relnamespace='kx_interclub_private_20249'::regnamespace and relkind='r' and relrowsecurity and relname in('gate','events','staff','passes','checkins','audit','rate_windows'))<>7
 OR EXISTS(select 1 from pg_class c where c.relnamespace='kx_interclub_private_20249'::regnamespace and c.relkind not in('r','i'))
 OR EXISTS(select 1 from pg_attribute x join pg_class c on c.oid=x.attrelid cross join lateral aclexplode(x.attacl) a where c.relnamespace='kx_interclub_private_20249'::regnamespace and x.attnum>0 and not x.attisdropped and a.grantee<>c.relowner)
 OR EXISTS(select 1 from pg_class c cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where c.relnamespace='kx_interclub_private_20249'::regnamespace and c.relkind='r' and a.grantee<>c.relowner)
 OR EXISTS(select 1 from pg_class c cross join (values('anon'),('authenticated'),('service_role')) r(role_name) where c.relnamespace='kx_interclub_private_20249'::regnamespace and c.relkind='r' and (has_table_privilege(r.role_name,c.oid,'select,insert,update,delete,truncate,references,trigger') or has_any_column_privilege(r.role_name,c.oid,'select,insert,update,references')))
 OR EXISTS(select 1 from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a where n.nspname='kx_interclub_private_20249' and a.grantee<>n.nspowner)
 OR EXISTS(select 1 from (values('anon'),('authenticated'),('service_role')) r(role_name) where has_schema_privilege(r.role_name,'kx_interclub_private_20249','usage,create')) THEN RAISE EXCEPTION 'INTERCLUB_PRIVATE_ACL_DRIFT';END IF;
 -- Exact source bodies and definer mode for all 29 functions. Any extra overload or altered function blocks activation.
 WITH expected(signature,schema_name,function_name,body_md5,definer) AS (VALUES
 ('kx_interclub_private_20249.live()','kx_interclub_private_20249','live','ecc4332c9de0eeeac77d518eed1fb99e',false),
 ('kx_interclub_private_20249.enabled()','kx_interclub_private_20249','enabled','8aca3cc29a9c4892a955ed8f00183219',false),
 ('kx_interclub_private_20249.mutation_gate()','kx_interclub_private_20249','mutation_gate','20a31d489c4ce70d43cf240651925258',false),
 ('kx_interclub_private_20249.rate_attempt(uuid,uuid,text)','kx_interclub_private_20249','rate_attempt','8d2e46be9a8ab2eb0e8e8621cf15beb5',false),
 ('kx_interclub_private_20249.manager(uuid,uuid)','kx_interclub_private_20249','manager','525160ca0bc25ccf0f7c82edbf1221f6',false),
 ('kx_interclub_private_20249.invalidate_event()','kx_interclub_private_20249','invalidate_event','8a62c36f7783ee9b42cb770823975d76',true),
 ('kx_interclub_private_20249.invalidate_club()','kx_interclub_private_20249','invalidate_club','e6fbd7635c6646a7c44e9013da4d7ada',true),
 ('kx_interclub_private_20249.history_manager(uuid,uuid)','kx_interclub_private_20249','history_manager','93bb3d7d8937461496fe71d315fa8447',false),
 ('kx_interclub_private_20249.family(uuid,uuid)','kx_interclub_private_20249','family','ea834356dc3c029cc13f627136fdfe9e',false),
 ('kx_interclub_private_20249.family_link(uuid,uuid,uuid)','kx_interclub_private_20249','family_link','823914815bc696a2d9429ca5fe0ad6f2',false),
 ('kx_interclub_private_20249.window(uuid,uuid)','kx_interclub_private_20249','window','18e412c480fe0c116c51c4e91244bd95',false),
 ('kx_interclub_private_20249.exact(uuid,uuid)','kx_interclub_private_20249','exact','d398fc83d085de573e42ce10bef7a7e7',false),
 ('kx_interclub_private_20249.reader(uuid,uuid)','kx_interclub_private_20249','reader','ecf66ece2695cfa1843e304ffe2eee61',false),
 ('kx_interclub_private_20249.new_token(text)','kx_interclub_private_20249','new_token','a982a69fb50775abfe58da22ad829c29',false),
 ('kx_interclub_private_20249.digest_token(text)','kx_interclub_private_20249','digest_token','9d974b28a67fc9dcf4017073b2806ad7',false),
 ('kx_interclub_private_20249.status_row(kx_interclub_private_20249.passes)','kx_interclub_private_20249','status_row','59f9e22adf56defb978abaa35915a819',false),
 ('kx_interclub_private_20249.project(kx_interclub_private_20249.passes)','kx_interclub_private_20249','project','36bb5a474dc7a1ac0524c5eaba409473',false),
 ('kx_interclub_private_20249.log(uuid,uuid,text,uuid)','kx_interclub_private_20249','log','aeb89a7bfa6395a780c16e1c76368721',false),
 ('public.app_kx_interclub_status_20249(uuid,uuid)','public','app_kx_interclub_status_20249','845bf862e036f18b975cb08957b86a54',true),
 ('public.app_kx_interclub_list_20249(uuid,uuid)','public','app_kx_interclub_list_20249','fc27918f6f55e859d72cda6eb1a8ddf7',true),
 ('public.app_kx_interclub_options_20249(uuid,uuid)','public','app_kx_interclub_options_20249','31647e8d450b237d10466638a0ef0e4e',true),
 ('public.app_kx_interclub_configure_20249(uuid,uuid,boolean)','public','app_kx_interclub_configure_20249','97fae4982a0d032897c44096b36e4898',true),
 ('public.app_kx_interclub_staff_20249(uuid,uuid,uuid,boolean)','public','app_kx_interclub_staff_20249','30b2fd83193fe1875ea034256a0077c8',true),
 ('public.app_kx_interclub_issue_20249(uuid,uuid,text,text,uuid,uuid)','public','app_kx_interclub_issue_20249','c5d2fdeabd07b58718ffcc7fba48d996',true),
 ('public.app_kx_interclub_claim_20249(text)','public','app_kx_interclub_claim_20249','900585e51f7919fe2ec33523306a560a',true),
 ('public.app_kx_interclub_holder_20249()','public','app_kx_interclub_holder_20249','f583fae4fd52a58be36d17bf6d876534',true),
 ('public.app_kx_interclub_rotate_20249(uuid,uuid,uuid,integer)','public','app_kx_interclub_rotate_20249','81e064e77427b5dd79986d923f0569df',true),
 ('public.app_kx_interclub_revoke_20249(uuid,uuid,uuid)','public','app_kx_interclub_revoke_20249','15fe8b1a7d4b3c6b8f5ed3bdc6cfc931',true),
 ('public.app_kx_interclub_checkin_20249(uuid,uuid,text,uuid)','public','app_kx_interclub_checkin_20249','c7845bb9fd591ce7b3f6b734d024877b',true)
 ), actual AS (select p.oid,n.nspname,p.proname,md5(p.prosrc) body_md5,p.prosecdef,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_interclub_private_20249' or (n.nspname='public' and p.proname like 'app_kx_interclub_%_20249'))
 SELECT count(*) INTO expected_count FROM expected e join actual a on a.oid=to_regprocedure(e.signature) and a.nspname=e.schema_name and a.proname=e.function_name and a.body_md5=e.body_md5 and a.prosecdef=e.definer and a.proconfig @> ARRAY['search_path=""'];
 IF expected_count<>29 OR (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_interclub_private_20249' or (n.nspname='public' and p.proname like 'app_kx_interclub_%_20249'))<>29 THEN RAISE EXCEPTION 'INTERCLUB_FUNCTION_DRIFT';END IF;
 IF EXISTS(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.pronamespace='kx_interclub_private_20249'::regnamespace and a.grantee<>p.proowner)
 OR EXISTS(select 1 from pg_proc p cross join (values('anon'),('authenticated'),('service_role')) r(role_name) where p.pronamespace='kx_interclub_private_20249'::regnamespace and has_function_privilege(r.role_name,p.oid,'execute'))
 OR (select count(*) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'app_kx_interclub_%_20249' and p.prosecdef and has_function_privilege('authenticated',p.oid,'execute') and not has_function_privilege('anon',p.oid,'execute') and not has_function_privilege('service_role',p.oid,'execute'))<>11
 OR EXISTS(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.pronamespace='public'::regnamespace and p.proname like 'app_kx_interclub_%_20249' and (a.grantee not in (p.proowner,'authenticated'::regrole::oid) or (a.grantee='authenticated'::regrole::oid and a.is_grantable))) THEN RAISE EXCEPTION 'INTERCLUB_RPC_ACL_DRIFT';END IF;
 IF (select count(*) from pg_trigger where not tgisinternal and tgenabled='O' and tgtype=17 and tgqual is null and tgnargs=0 and ((tgname='kx_interclub_event_change_20249' and tgrelid='public.eventos_competicion'::regclass and tgfoid=to_regprocedure('kx_interclub_private_20249.invalidate_event()') and (select array_agg(attname::text order by attname) from pg_attribute where attrelid=tgrelid and attnum=any(tgattr::smallint[]))=ARRAY['ciclo_estado','estado','fecha','hora_fin','hora_inicio']) or (tgname='kx_interclub_club_change_20249' and tgrelid='public.clubes'::regclass and tgfoid=to_regprocedure('kx_interclub_private_20249.invalidate_club()') and (select array_agg(attname::text order by attname) from pg_attribute where attrelid=tgrelid and attnum=any(tgattr::smallint[]))=ARRAY['activo','zona_horaria'])))<>2 THEN RAISE EXCEPTION 'INTERCLUB_TRIGGER_DRIFT';END IF;
 IF marker='APPROVED_MANUAL_ONLY' THEN
  UPDATE kx_interclub_private_20249.gate SET enabled=true WHERE singleton AND NOT enabled;
  GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'INTERCLUB_GATE_UPDATE_MISMATCH';END IF;
 END IF;
END $guard$;
SELECT current_setting('kx.interclub_manual_activation',true) AS marker, singleton,enabled FROM kx_interclub_private_20249.gate WHERE singleton;
ROLLBACK;
