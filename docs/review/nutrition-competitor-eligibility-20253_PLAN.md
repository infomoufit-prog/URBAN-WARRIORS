# B4 — Own adult competitor navigation (20253)
Production defect reproduced by source/contract inspection: workspace RPC v200 delegates v197 and returns a profile projection without `estado` or `perfil_id`. The client required both, hiding the diary even when the owner and age were eligible. Do not copy direct-profile owner identifiers into delegated workspace data.

A new **read-only boolean** RPC uses the existing live-session and exact nutrition subject resolution, checks `auth.uid()`, and emits no profile identity, age/DOB, diary data, or permission grant. It is not consent or health-data access. Existing diary entry points independently validate actual session, age, subject and explicit diary consent. Missing RPC, network error, malformed response, stale render, mismatched session and support context fail closed. No gate/role/eligibility widening or new paid access.

## Operator preflight (read-only)
Verify exact deployed function identity/signature + MD5 match prior to apply (production readback 1 Jan 2027):
- `kx_event_publication_private.session_live()` b7753b1c5ca8b35119740802accc6e71
- `kx_nutrition_private.adult(uuid)` 80c5f8b49ba69a432ab7aa6ff04b486d
- `kx_nutrition_private.subject(text,uuid)` 9b451554b4fe9bb3f30d74c68264f7b5
- `public.app_kx_nutrition_context_20236(text,uuid)` 1c9ab143ade5b634c0b9243657542cc9
- No existing `public.app_kx_nutrition_competitor_eligible_20253(uuid)`; if already installed, independently verify definition and ACL instead of replacing.
Validate in isolated environment before authorized migration. Additive migration before frontend deployment; verify owner, exact definition, empty search path and auth-only EXECUTE (anon, service_role and PUBLIC denied). Never impersonate a production user to test. No production mutation beyond explicit function installation. Existing gates unchanged: flag `nutrition20236` controls UI only and remains OFF in source/preview defaults. Existing production setting is independently managed. A rollback first disables UI via prior artifact or existing deployment setting, then revokes EXECUTE; function remains dormant and no diary rows or records are removed.

Acceptance: eligible account can see both a single highlighted menu route and five quick actions including nutrition. Other accounts, minor/unknown age, inactive profile, support context and unavailable response see neither route nor Assist capability. Existing member diary, preparation grants and private report remain independent. Verification on installed device remains user QA, not simulated browser claim.
