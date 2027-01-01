# QA 20253 — exact public Showcase detail and context

Base: 20252 V2 `2889d3e818a469d0569fde961e2b4996268f197b` (tree `02b22e37204779872d3c737bc62f65fcae51ad1e`). Review-only. No schema, release gate, provider/Stripe, production catalog, real account, message, payment, notification, moderation or external transport changes.

## Reproduced defects

Actual `mountPublicShowcase` UI in Chromium with an isolated, server-shaped synthetic public browse on 390×844: filters, clear, taxonomy and pagination work; the exact public detail did not.

1. A legitimate product name changes after catalog load. The detail requested the old card name in addition to the exact UUID, and received no record even though the same published UUID remained available.
2. A delayed detail response from context A returned after A→B→A and reopened the stale detail. The prior check only examined DOM and detail sequence, not actor generation.
3. An already-open detail's old Contact control dispatched a continuation after actor switch. A public destination is not a private message, and backend eligibility still applies; no unauthorized production message or disclosure is inferred.

## Correction

- Exact current public browse requests use the ID without stale search text. Legacy list fallback retains the existing text filter when exact lookup is unavailable.
- Both card and detail actions capture a context generation and account key/session. Account, identity, workspace, private-context and history changes invalidate pending interactions, including A→B→A.
- The detail modal uses the existing guarded discard contract. Detached or changed-context controls no longer invoke continuation. Detail contact/buy delegates to the same fresh public eligibility read as the card, so a hidden/removed/reclassified item or a sale now pending cannot proceed on a cached detail. A real→DEMO or DEMO→real transition asks the user to reopen updated information rather than silently changing the meaning of the old control.
- Existing exact backend validation, private buyer/seller RPCs, public eligibility, seller permissions, DEMO local-only privacy, and payment gates unchanged. Web/dist/APK mirrors byte-identical.

## Evidence

`node scripts/test-showcase-public-detail-context-20253-browser.mjs`: 360×800, 390×844, 844×390 and 1280×900 PASS with isolated fixture. Search+trim, taxonomy exclusion, category only on later page, reset, 24+2 cursor pagination without duplicate, rename, old context response and detached action denial, valid current contact dispatch, removed listing, both mode reclassifications, safe DEMO practice label, stale sale readiness and stale card request. No external writes/real contacts. `KX_SHOWCASE_BASELINE=1` is evidence-only mode on the exact pre-fix source, proving the three failures; do not run it as a pass gate on fixed source.

Read-only production snapshot at audit: 13 stored products, 10 published/visible, 4 visible categories, all 10 DEMO with continuation false. One historical inquiry and one message present; the linked product is currently published/allowed and provider published, but current eligibility false. No message content, buyer/seller IDs or names accessed. Genuine customer E2E remains blocked by lack of legitimate eligible listing. All six private inquiry RPC body hashes and public v3 read body hash match reviewed SQL; private RPC anon permission false, auth true. Synthetic legitimate buyer/seller evaluation is separate.

Web push OFF, native message push OFF, no configured web public key, zero web subscriptions/deliveries/native message deliveries. Android 19 registered/4 active devices; prior 30 days notices 207, 63 system-marked sent, 144 not marked, one eligible due/unread active. System mark is not physical receipt. HQ moderation gate ON, zero grants/active hide permissions and zero HQ reviews; private tables RLS enabled, no direct anon/auth SELECT grants. No activation performed.
