-- R335: repair verification lifecycle compatibility with existing notification RLS.
-- Reproduced on explicit demo draft, then verified with forced subtransaction rollback.
-- Preserves all existing subjects and adds only per-recipient verification scopes.
begin;
set local lock_timeout='5s';
alter table public.notificaciones drop constraint notificaciones_subject_scope_v199;
alter table public.notificaciones add constraint notificaciones_subject_scope_v199 check (
 club_id IS NOT NULL
 OR (subject_type='direct_profile' AND subject_id IS NOT NULL)
 OR (subject_type='moderation' AND subject_id IS NOT NULL AND perfil_id IS NOT NULL)
 OR (subject_type='owner_agent_turn' AND subject_id IS NOT NULL AND perfil_id IS NOT NULL AND tipo='owner_agent')
 OR (subject_type='verification' AND subject_id IS NOT NULL AND perfil_id IS NOT NULL AND tipo='owner_action')
 OR (subject_type IN ('platform_application','professional_credential') AND subject_id IS NOT NULL AND perfil_id IS NOT NULL AND rol_destino IS NULL AND tipo='verificacion')
 OR (subject_type='professional_credential' AND subject_id IS NOT NULL AND perfil_id IS NOT NULL AND rol_destino IS NULL AND tipo='owner_action')
);
commit;
