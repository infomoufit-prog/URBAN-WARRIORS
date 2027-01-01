-- Additive read-only eligibility projection. Existing nutrition ACL and contracts unchanged.
-- No data, consent, goals, identifiers or grants returned.
BEGIN;
CREATE FUNCTION public.app_kx_nutrition_competitor_eligible_20253(p_profile_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT CASE WHEN p_profile_id IS NOT NULL AND auth.uid() IS NOT NULL AND kx_event_publication_private.session_live()
 THEN EXISTS(SELECT 1 FROM kx_nutrition_private.subject('competitor',p_profile_id) s WHERE s.owner_id=auth.uid() AND s.competitor_id=p_profile_id)
 ELSE false END
$$;
REVOKE ALL ON FUNCTION public.app_kx_nutrition_competitor_eligible_20253(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_nutrition_competitor_eligible_20253(uuid) TO authenticated;
COMMIT;
