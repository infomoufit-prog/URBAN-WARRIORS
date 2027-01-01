-- Non-destructive disable; old clients and diary ACL remain unchanged.
REVOKE EXECUTE ON FUNCTION public.app_kx_nutrition_competitor_eligible_20253(uuid) FROM authenticated;
