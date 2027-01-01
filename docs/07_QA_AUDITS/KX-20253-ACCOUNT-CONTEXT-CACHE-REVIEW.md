# KX-20253 — exact account-context cache correction (review only)

## Observed issue

On 20252 V2 (`2889d3e818a469d0569fde961e2b4996268f197b`) and calendar review (`c06a74939675206160e5f88fc2fd57206ac5eef4`), a synthetic Chromium test reproduced a role-local disclosure: the same authenticated actor first reads a director dashboard; an in-flight group response completes after the cache prefix is invalidated but before monitor context is selected. The old promise overwrote the invalidated entry, whose key was still `club:user:dashboard:load`. The monitor dashboard reused the old managerial group without a fresh read (`leaked:true`, `monitorRequests:0`, `role:monitor`). This is an existing asynchronous client cache issue, not a calendar-introduced defect or an observed production data exposure.

## Narrow correction

- Retain the tenant/actor invalidation prefix. Add an opaque generation derived from canonical account context (authenticated account, tenant, active role, support/identity scope) to every repository read cache. Clear old entries on context changes; reject late reads before/later than the loader, including A→B→A. No new storage or PII cache labels. Preserve TTL/dedup/force.
- `query-cache` only publishes/deletes its own still-current promise entry, preserving a newer value or invalidation after late success/error. Notification optimistic rollback/readback cannot write after a scope switch. Notification fallback checks active scope and retains existing RPC contract.
- Dashboard and notifications use active view/loading anchors; stale result or callback cannot replace another screen or present an obsolete error. The notification click dispatches exactly its existing authorized operation; stale callbacks do not rerender or toast. No new operation, permission, RPC, RLS policy, feature gate or migration.
- R79 projection string converted to an equivalent array joined with comma (exact query unchanged).
- Web, dist and Android mirrors kept byte-identical.

## Verification

`node scripts/test-query-cache-role-20253.mjs` verifies dedup, TTL, invalidation, newer force, late old error, optimistic replacement and tenant prefix isolation. `node scripts/test-query-cache-role-20253-browser.cjs` uses production module entry points with local synthetic backend, rejects outbound remote requests, checks real DOM at 360/390/844/1280: old director read after invalidation, old view resolving after context change, A→B→A even using identical actor object, all eight cached repository readers across role/account/tenant, auth mismatch, notification late result and optimistic error, actual mark-read button resolving after role/routing transition. All four widths passed and no page errors or external requests. No real student, member, or notification data used.

Calendar model and actual dashboard/Classes and portal calendar at four widths passed; family selected child isolation and zero mutations verified. Additional regression: R22 performance scale (30/30), R114 owner performance (12/12), R117 request-lifecycle notifications, RC13 actionable notifications, maintenance syntax/contracts. Two historical standalone scripts are blocked/fail identically without this patch: 20060 uses removed root report `PLATFORM_PERFORMANCE_BUDGET_20060.md`; R117 context-team-notifications expects obsolete unrelated application enrollment text. Neither is counted PASS. Physical installed Android PWA/APK performance and live role switching remain unverified. No production operation was executed. Review is source+fixture verification, not a formal complete security scan.
