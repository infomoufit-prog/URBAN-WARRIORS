-- DO NOT RUN unless environment authorization exists. Metadata-only; no personal records,
-- evidence IDs, user IDs, photos, tokens, or changes. Any missing fields/functions/permissions
-- block installing the POC. Even zero findings is not a legal/production certification.
WITH required(schema_name,table_name,column_name) AS (VALUES
 ('auth','users','id'),('auth','users','deleted_at'),('auth','users','email_confirmed_at'),('auth','users','is_anonymous'),('auth','users','banned_until'),
 ('auth','sessions','id'),('auth','sessions','user_id'),('auth','sessions','not_after'),
 ('public','clubes','id'),('public','clubes','activo'),('public','clubes','nombre'),('public','clubes','color_primario'),('public','clubes','color_secundario'),('public','clubes','branding_version'),('public','clubes','logo_url'),
 ('public','socios','id'),('public','socios','club_id'),('public','socios','perfil_id'),('public','socios','nombre'),('public','socios','apellidos'),('public','socios','fecha_nacimiento'),('public','socios','fecha_alta'),('public','socios','fecha_baja'),('public','socios','estado'),('public','socios','kombax_acceso_estado'),('public','socios','kombax_acceso_modo'),
 ('public','tutores_socios','id'),('public','tutores_socios','club_id'),('public','tutores_socios','socio_id'),('public','tutores_socios','tutor_perfil_id'),('public','tutores_socios','parentesco'),
 ('public','miembros_club','club_id'),('public','miembros_club','perfil_id'),('public','miembros_club','rol'),('public','miembros_club','activo'),('public','miembros_club','coordinacion'),
 ('public','kombax_account_private_r117','perfil_id'),('public','kombax_account_private_r117','fecha_nacimiento'),
 ('public','kombax_platform_admins','perfil_id'),('public','kombax_platform_admins','activo'),('public','kombax_platform_admins','nivel'),
 ('public','socio_disciplinas','id'),('public','socio_disciplinas','club_id'),('public','socio_disciplinas','socio_id'),('public','socio_disciplinas','disciplina_id'),('public','socio_disciplinas','grupo_id'),('public','socio_disciplinas','grado_id'),('public','socio_disciplinas','fecha_inicio'),('public','socio_disciplinas','fecha_fin'),('public','socio_disciplinas','activa'),
 ('public','disciplinas','id'),('public','disciplinas','club_id'),('public','disciplinas','nombre'),('public','disciplinas','activa'),
 ('public','grupos','id'),('public','grupos','club_id'),('public','grupos','disciplina_id'),('public','grupos','nombre'),('public','grupos','activo'),('public','grupos','temporada_inicio'),('public','grupos','temporada_fin'),
 ('public','grados','id'),('public','grados','club_id'),('public','grados','disciplina_id'),('public','grados','nombre'),('public','grados','activo'))
SELECT r.* FROM required r LEFT JOIN information_schema.columns c ON c.table_schema=r.schema_name AND c.table_name=r.table_name AND c.column_name=r.column_name WHERE c.column_name IS NULL;
SELECT to_regprocedure('auth.uid()') IS NOT NULL AS auth_uid_available,
 to_regprocedure('auth.jwt()') IS NOT NULL AS auth_jwt_available,
 to_regprocedure('public.app_kombax_es_platform_admin_v055()') IS NOT NULL AS owner_guard_available,
 to_regprocedure('pg_catalog.gen_random_uuid()') IS NOT NULL AS uuid_rng_available,
 to_regprocedure('pg_catalog.sha256(bytea)') IS NOT NULL AS hash_available,
 to_regnamespace('kx_club_card_private') IS NULL AS new_private_schema_available;
SELECT n.nspname AS schema_name,c.relname,has_table_privilege(current_user,c.oid,'SELECT') AS read_available,
 has_table_privilege(current_user,c.oid,'TRIGGER') AS trigger_available
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE (n.nspname='auth' AND c.relname IN ('users','sessions'))
 OR (n.nspname='public' AND c.relname IN ('clubes','socios','tutores_socios','miembros_club','kombax_account_private_r117','kombax_platform_admins','socio_disciplinas','disciplinas','grupos','grados'))
 ORDER BY n.nspname,c.relname;
-- FOR SHARE additionally requires UPDATE privilege on selected auth rows. Column-level grants
-- must be reviewed independently if table-wide UPDATE below is false.
SELECT has_table_privilege(current_user,'auth.users','UPDATE') AS auth_users_lock_permission,
 has_table_privilege(current_user,'auth.sessions','UPDATE') AS auth_sessions_lock_permission,
 (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'kx_club_card%') AS preexisting_rpc_names;
SELECT conname,pg_get_constraintdef(oid) AS deployed_constraint FROM pg_constraint WHERE conrelid='public.socios'::regclass AND contype IN ('u','p');
