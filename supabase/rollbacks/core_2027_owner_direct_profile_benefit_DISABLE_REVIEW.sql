-- Emergency disable only. Preserves immutable grants/audit and all original ACL, rows and contracts.
-- APPLY ONLY after reviewed deployment and explicit operator approval. No DROP/DELETE.
begin;
update kx_owner_direct_benefit_review.gate set enabled=false where singleton;
revoke execute on function public.app_kx_owner_direct_benefit_read_review(uuid), public.app_kx_owner_direct_benefit_mutate_review(uuid,uuid,text,text,text,text,timestamptz,timestamptz,text,uuid,boolean) from authenticated;
commit;
-- Resolver naturally falls back to original exact club/legacy/subscription paths when the sidecar gate is OFF.
-- To reopen Owner consultation/revocation, explicitly restore these two EXECUTE grants after review; never implicitly turn on the gate.
