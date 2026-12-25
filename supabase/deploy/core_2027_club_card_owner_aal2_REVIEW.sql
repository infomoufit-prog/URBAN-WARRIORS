-- REVIEW only, after the base, local portrait and adversarial club-card migrations.
-- A guardian decision is sensitive even if the global Owner MFA rollout remains off.
-- Do not change global security settings or authorize a different role.
BEGIN;
CREATE OR REPLACE FUNCTION kx_club_card_private.owner_actor() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.session_valid()
 AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND kx_club_card_private.adult_account(auth.uid())
 AND coalesce(public.app_kombax_es_platform_admin_v055(),false)
 AND EXISTS(SELECT 1 FROM public.kombax_platform_admins a
            WHERE a.perfil_id=auth.uid() AND a.activo AND a.nivel::text='owner')
$$;
REVOKE ALL ON FUNCTION kx_club_card_private.owner_actor() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
