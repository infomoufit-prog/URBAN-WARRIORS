-- REVIEW ONLY. No production execution without separately confirmed GO.
-- Default dry run: approval marker absent; transaction ends in ROLLBACK.
-- Approved operator must use exact marker and COMMIT ONLY after preflight PASS:
-- Replace dry-run marker below with 'approved-manual-private-20249-concurrency-pg17.12' only after separate GO.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
SET LOCAL kx.family_card_manual_approval='dry-run';
DO $preflight$
DECLARE
 x record; expected_hash text; actual_hash text; rpc_oid oid; table_oid oid; trig_oid oid; expected_cols text[]; actual_cols text[];
 enabled_now boolean; affected integer; approved boolean:=coalesce(current_setting('kx.family_card_manual_approval',true),'')='approved-manual-private-20249-concurrency-pg17.12';
BEGIN
 IF current_user<>'postgres' OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname=current_user AND rolbypassrls) THEN RAISE EXCEPTION 'OPERATOR_REQUIRED';END IF;
 IF to_regnamespace('kx_family_card_private') IS NULL OR NOT EXISTS(SELECT FROM pg_namespace WHERE nspname='kx_family_card_private' AND nspowner=(SELECT oid FROM pg_roles WHERE rolname='postgres') AND NOT EXISTS(SELECT FROM aclexplode(coalesce(nspacl,acldefault('n',nspowner))) a WHERE a.grantee<>nspowner)) THEN RAISE EXCEPTION 'PRIVATE_SCHEMA_MISMATCH';END IF;
 SELECT enabled INTO enabled_now FROM kx_family_card_private.config WHERE singleton FOR UPDATE;
 IF NOT FOUND OR enabled_now IS DISTINCT FROM false OR (SELECT count(*) FROM kx_family_card_private.config)<>1 THEN RAISE EXCEPTION 'FAMILY_GATE_NOT_INITIAL_OFF';END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='kx_family_card_private' AND c.relkind='r')<>4 THEN RAISE EXCEPTION 'PRIVATE_TABLE_COUNT';END IF;
 FOR x IN SELECT unnest(ARRAY['config','cards','presentations','audit']) AS name LOOP
  table_oid:=to_regclass('kx_family_card_private.'||x.name);
  IF table_oid IS NULL OR NOT EXISTS(SELECT FROM pg_class c WHERE c.oid=table_oid AND c.relrowsecurity AND c.relowner=(SELECT oid FROM pg_roles WHERE rolname='postgres') AND NOT EXISTS(SELECT FROM aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE a.grantee<>c.relowner)) OR EXISTS(SELECT FROM pg_policy WHERE polrelid=table_oid) THEN RAISE EXCEPTION 'PRIVATE_TABLE_MISMATCH %',x.name;END IF;
 END LOOP;
 IF (SELECT count(*) FROM kx_family_card_private.cards)<>0 OR (SELECT count(*) FROM kx_family_card_private.presentations)<>0 OR (SELECT count(*) FROM kx_family_card_private.audit)<>0 THEN RAISE EXCEPTION 'INITIAL_STATE_NOT_EMPTY';END IF;
 IF EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='kx_family_card_private' AND (p.proowner<>(SELECT oid FROM pg_roles WHERE rolname='postgres') OR NOT p.prosecdef OR NOT coalesce('search_path=""'=ANY(p.proconfig),false) OR EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner))) THEN RAISE EXCEPTION 'PRIVATE_FUNCTION_ACL_MISMATCH';END IF;
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'kx_family_card_%')<>6 THEN RAISE EXCEPTION 'PUBLIC_RPC_COUNT';END IF;
 FOR x IN SELECT unnest(ARRAY['kx_family_card_list_20249(uuid)','kx_family_card_own_20249(uuid)','kx_family_card_issue_20249(uuid,uuid,integer,boolean,boolean)','kx_family_card_revoke_20249(uuid,uuid,integer,boolean)','kx_family_card_present_20249(uuid)','kx_family_card_verify_20249(uuid,text)']) AS name LOOP
  rpc_oid:=to_regprocedure('public.'||x.name);
  IF rpc_oid IS NULL OR NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=rpc_oid AND p.proowner=(SELECT oid FROM pg_roles WHERE rolname='postgres') AND p.prosecdef AND p.prorettype='jsonb'::regtype AND coalesce('search_path=""'=ANY(p.proconfig),false) AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee NOT IN(p.proowner,(SELECT oid FROM pg_roles WHERE rolname='authenticated')) OR a.privilege_type<>'EXECUTE' OR (a.grantee<>p.proowner AND a.is_grantable))) OR NOT has_function_privilege('authenticated',rpc_oid,'EXECUTE') OR has_function_privilege('anon',rpc_oid,'EXECUTE') OR has_function_privilege('service_role',rpc_oid,'EXECUTE') THEN RAISE EXCEPTION 'PUBLIC_RPC_ACL_MISMATCH %',x.name;END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_trigger WHERE tgname LIKE 'kx_family_card_%' AND NOT tgisinternal)<>7 THEN RAISE EXCEPTION 'TRIGGER_COUNT';END IF;
 FOR x IN SELECT * FROM (VALUES
 ('public.tutores_socios','kx_family_card_tutor_20249','source_change',25,ARRAY['id','club_id','socio_id','tutor_perfil_id']),
 ('public.socios','kx_family_card_member_20249','source_change',25,ARRAY['id','club_id','estado','kombax_acceso_estado','fecha_alta','fecha_baja','fecha_nacimiento']),
 ('public.miembros_club','kx_family_card_role_20249','source_change',25,ARRAY['club_id','perfil_id','rol','activo']),
 ('public.clubes','kx_family_card_club_20249','source_change',25,ARRAY['activo']),
 ('public.kombax_account_private_r117','kx_family_card_age_20249','source_change',25,ARRAY['perfil_id','fecha_nacimiento']),
 ('auth.users','kx_family_card_auth_20249','source_change',25,ARRAY['deleted_at','email_confirmed_at','is_anonymous','banned_until']),
 ('kx_family_card_private.cards','kx_family_card_audit_20249','audit_card',21,ARRAY[]::text[])) s(rel,name,fn,kind,cols) LOOP
  table_oid:=to_regclass(x.rel);rpc_oid:=to_regprocedure('kx_family_card_private.'||x.fn||'()');
  IF table_oid IS NULL OR rpc_oid IS NULL OR NOT EXISTS(SELECT FROM pg_class c WHERE c.oid=table_oid AND c.relkind='r' AND c.relrowsecurity) OR NOT has_table_privilege('postgres',table_oid,'TRIGGER') THEN RAISE EXCEPTION 'SOURCE_RELATION_MISMATCH %',x.rel;END IF;
  SELECT t.oid,ARRAY(SELECT a.attname::text FROM unnest(t.tgattr) WITH ORDINALITY AS col(num,ordinal) JOIN pg_attribute a ON a.attrelid=t.tgrelid AND a.attnum=col.num ORDER BY ordinal) INTO trig_oid,actual_cols FROM pg_trigger t WHERE t.tgrelid=table_oid AND t.tgname=x.name AND t.tgfoid=rpc_oid AND t.tgtype=x.kind AND t.tgenabled='O' AND NOT t.tgisinternal AND t.tgqual IS NULL;
  IF NOT FOUND OR actual_cols IS DISTINCT FROM x.cols THEN RAISE EXCEPTION 'TRIGGER_MISMATCH %',x.name;END IF;
 END LOOP;
 FOR x IN SELECT * FROM (VALUES
 ('adult_account','bb91911f260ff8cc0e0c2f862b0031ad6567d7d1e3da39d96e837e1a0e5de4a4'),
 ('account_valid','8864632b5abdd085c0806c5120bde049a95191e4c55bc4aee113f54eb01ca485'),
 ('today','910ca15574ad9084a2e10b89fdd92ea5c99731747e513131fa28caefaadffa0c'),
 ('lock_active_club','7050cbe937a4045429691be158441773d7c25bf08a8b4961da3a0e7ff526516b'),
 ('lock_manager','7992e458162bfbee2d01e9aa2369304cbd91e935559616d37bd304f100d6339f'),
 ('manager','1eac2e7b8bd7caea13cbcc335a4308af6c01cebcc7cb4112340a0ce5546e66d2'),
 ('member_valid','9e21912bcee9029d39fed58b7b2099469de239e6e81d74d793b19744ae60efa8'),
 ('new_token','2da0f86ea9c87bc6b294fc98a6b3ddcad4d4960ceab92892c6f5d5d845456dab'),
 ('rate_allow','36c84ba77a5a0d8c97984b6472422388812d43afdfb030bc5c61585852f4802c'),
 ('require_live','f88bdc1dec467d668e672a19f61d7c595de46ad39f8ff3be74a1c33bafb40e3e'),
 ('require_live_write','6f9f12ffcfb76f04029c217545ed6c7fc31ac7e0ea7c45c32af5526433b5d0f3'),
 ('session_valid','5421c5aaa2372f85a60cd4f86810f391419730ecfa5d628af41bb38210e8b621')) h(name,digest) LOOP
  SELECT encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') INTO STRICT actual_hash FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='kx_club_card_private' AND p.proname=x.name AND p.proowner=(SELECT oid FROM pg_roles WHERE rolname='postgres') AND (p.prosecdef OR x.name='today') AND coalesce('search_path=""'=ANY(p.proconfig),false) AND NOT EXISTS(SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner);
  IF actual_hash<>x.digest THEN RAISE EXCEPTION 'HELPER_HASH_MISMATCH %',x.name;END IF;
 END LOOP;
 FOR x IN SELECT * FROM (VALUES ('auth.uid()','7c1ff2ecbe653c9358b3115a2607db9573f88a2944ae4eca9e296a89cc5186a7'),('auth.jwt()','7ce3ad8fb99f7ad5f5cd869fbd5479a6325e9444da472c26394cfa66c83b2d11')) h(name,digest) LOOP
  SELECT encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') INTO STRICT actual_hash FROM pg_proc p WHERE p.oid=to_regprocedure(x.name) AND NOT p.prosecdef AND pg_get_userbyid(p.proowner)='supabase_auth_admin';
  IF actual_hash<>x.digest THEN RAISE EXCEPTION 'AUTH_HELPER_HASH_MISMATCH %',x.name;END IF;
 END LOOP;
 IF NOT EXISTS(SELECT FROM pg_namespace n WHERE n.nspname='kx_club_card_private' AND pg_get_userbyid(n.nspowner)='postgres' AND NOT EXISTS(SELECT FROM aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a WHERE a.grantee<>n.nspowner)) THEN RAISE EXCEPTION 'HELPER_SCHEMA_MISMATCH';END IF;
 FOR x IN SELECT * FROM (VALUES
 ('public.clubes',ARRAY['id:uuid','activo:boolean','nombre:text']),('public.perfiles',ARRAY['id:uuid','nombre:text','apellidos:text']),
 ('public.miembros_club',ARRAY['id:uuid','club_id:uuid','perfil_id:uuid','rol:rol_club','activo:boolean','coordinacion:boolean']),
 ('public.socios',ARRAY['id:uuid','club_id:uuid','estado:text','kombax_acceso_estado:text','fecha_alta:date','fecha_baja:date','fecha_nacimiento:date']),
 ('public.tutores_socios',ARRAY['id:uuid','club_id:uuid','socio_id:uuid','tutor_perfil_id:uuid']),
 ('public.kombax_account_private_r117',ARRAY['perfil_id:uuid','fecha_nacimiento:date']),
 ('kx_club_card_private.rate_limits',ARRAY['actor:uuid','club_id:uuid','minute:timestamp with time zone','attempts:integer'])) a(rel,cols) LOOP
  table_oid:=to_regclass(x.rel);
  SELECT ARRAY(SELECT a.attname||':'||format_type(a.atttypid,a.atttypmod) FROM pg_attribute a WHERE a.attrelid=table_oid AND a.attnum>0 AND NOT a.attisdropped) INTO actual_cols;
  IF NOT x.cols<@actual_cols OR NOT EXISTS(SELECT FROM pg_class c WHERE c.oid=table_oid AND c.relrowsecurity AND pg_get_userbyid(c.relowner)='postgres') THEN RAISE EXCEPTION 'SOURCE_COLUMNS_MISMATCH %',x.rel;END IF;
 END LOOP;
 IF has_table_privilege('anon','kx_club_card_private.rate_limits','SELECT') OR has_table_privilege('authenticated','kx_club_card_private.rate_limits','SELECT') OR has_table_privilege('authenticated','kx_club_card_private.rate_limits','UPDATE') THEN RAISE EXCEPTION 'RATE_LIMIT_ACL_MISMATCH';END IF;
 FOR x IN SELECT * FROM (VALUES ('auth.users',ARRAY['id:uuid','deleted_at:timestamp with time zone','email_confirmed_at:timestamp with time zone','is_anonymous:boolean','banned_until:timestamp with time zone']),('auth.sessions',ARRAY['id:uuid','user_id:uuid','not_after:timestamp with time zone'])) a(rel,cols) LOOP
  table_oid:=to_regclass(x.rel);
  SELECT ARRAY(SELECT a.attname||':'||format_type(a.atttypid,a.atttypmod) FROM pg_attribute a WHERE a.attrelid=table_oid AND a.attnum>0 AND NOT a.attisdropped) INTO actual_cols;
  IF NOT x.cols<@actual_cols OR NOT EXISTS(SELECT FROM pg_class c WHERE c.oid=table_oid AND c.relrowsecurity AND pg_get_userbyid(c.relowner)='supabase_auth_admin') OR has_table_privilege('anon',table_oid,'SELECT') OR has_table_privilege('authenticated',table_oid,'SELECT') OR has_table_privilege('authenticated',table_oid,'UPDATE') THEN RAISE EXCEPTION 'AUTH_SOURCE_MISMATCH %',x.rel;END IF;
 END LOOP;
 IF approved THEN UPDATE kx_family_card_private.config SET enabled=true WHERE singleton AND NOT enabled;GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION 'ACTIVATION_CONFLICT';END IF;END IF;
 RAISE NOTICE 'Manual private family card preflight PASS. Approval marker present: %',approved;
END $preflight$;
SELECT enabled AS family_card_manual_gate FROM kx_family_card_private.config WHERE singleton;
ROLLBACK;
-- Emergency rollback after separately approved activation: isolated transaction only.
-- BEGIN; SET LOCAL lock_timeout='3s'; UPDATE kx_family_card_private.config SET enabled=false WHERE singleton AND enabled; COMMIT;
