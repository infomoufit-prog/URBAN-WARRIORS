# Juvenile independent account — phase 2 security boundary (review design, not release)

This is a reviewed architecture and executable policy oracle, NOT a SQL/GoTrue or frontend implementation. Do not change signup age or deploy. Phase 1 request foundation remains closed. The actual live API inventory is private and deliberately not committed here.

## Canonical access model

Keep `socios.id` and the existing guardian relationship untouched. For age 14–15 the new account must resolve the exact socio through a **private juvenile subject registry**, not require changing the tutor access mode or creating a second pupil. Use one juvenile identity per child account, one active exact club/member grant per already-linked child, persistent scope/revocation. A child can never self-link simply by name, email or shared club code. Preserve parent operations via independent tutor link and role. At 16, offer a controlled promotion to ordinary eligibility (explicit account transition, deduplicate using existing unique club/account index, preserve history, let tutor remain separately authorized if appropriate); do not automatically publish profile or grant commercial privileges. Review expiry and account deletion separately.

### Provisioning sequence (requires implementation and validation)

1. Guardian explicitly requests and consents, club verifies legal authority, exact adult guardian link, exact member DOB and specific current authorization document. The child email is separate from the guardian and must match the request's per-request digest. No guardian or pickup contact gains access merely by entering a name.
2. A dedicated server endpoint issues a bounded, single-use, cryptographically random invitation bound to exact approved request/revision, club/member, child email, expected DOB and expiry. Store digest only; use a one-use provisioning reservation separate from the invitation token. Invalidate older invitations; explicit revoke and expiry.
3. Child redeems invitation by own email authentication. A constrained server-side account creation operation validates the reservation, document, active guardian/club and exact member. Use server-controlled app metadata (never trust editable user metadata) to carry the reserved internal request reference, not a reusable secret. Extend the existing Auth creation trigger only when the server-approved reservation is atomically consumed within the account-creation transaction. Ordinary under-16 creation stays blocked. Failed duplicate/retry must not create another socio or orphan a permissive account. No account can receive a legacy token in the interval before the registry is created.
4. Auth issues a dedicated non-inheriting juvenile Postgres role through a trusted custom access token hook. The hook queries the private registry, not client claims. Verify the supported GoTrue and provider behavior in isolated local stack; role transition cannot be silently assumed. Pending/revoked/expired records stay isolated, never fall back to ordinary authenticated. Verify all signup/recovery/link paths, OIDC, refresh and stale token behavior before enabling creation.
5. The child's own account can access only its private club modules. Keep all legacy API functionality blocked, including if the child has an old/malformed token with role authenticated. Guardian remains in their own existing session and UI.

## Default-deny data plane

| Boundary | Juvenile scope / expected |
|---|---|
| Account session / recovery | own verified credential, age stored server-side. Separate guarded legal-acceptance and recovery flow. No editable DOB escalation. |
| PostgREST | trusted pre-request guard uses server registry, current live session and exact role; allowlist explicitly enumerated POST RPC paths only. No direct table or generic mutation. Underprivileged role must not inherit authenticated. Audit PUBLIC/default privileges and prevent mutation through legacy definer endpoints. Do not assume NOINHERIT removes PUBLIC grants. |
| Own club | exact subject projection only: club info, schedules, attendance history, club-targeted notices. No other pupils, members' contact list, financial or administrative reports. |
| Carnet privado | strictly limited private text projection initially; QR, document or portrait only when existing private card authorization and age rules are verified for juvenile role. No new publication or guardian permission inferred. |
| Preparation | only existing sport preparation allowed for exact child with validated guardian/club scope; no new weight/diet advice or broad nutrition access. |
| Social, chat, identity, team management, federation, public directory, Sport ID | DENY. No global legacy route, posting, commenting, following, DM, licenses, staff/organizer capability or verification shortcuts. |
| Finance, tickets, Stripe, Showcase | DENY all purchases/payment/checkout/mutation. Guardian operates separately through normal guardian permissions. Do not grant the child the payer's financial data. |
| Supabase Storage / Realtime | isolated role, explicitly audit effective table/sequence/function ACL + RLS restrictive gates; no private bucket or subscription by default. PostgREST pre-request does not cover these products. Public media remains public anonymously. |
| Edge / Netlify server & functions | reject all legacy user operations from registered juvenile for every route, even with valid JWT. Shared authenticated boundary verifies role and live registry, not just verify_jwt. Service-role code must explicitly enforce before privileged calls. Webhooks/cron remain separate existing signed system actors. |
| Assist, metering, GPT, uploads | DENY until specifically approved and supported age-safe scope. |
| Revocation | Auth session revocation plus runtime registry denial, effective also against previously signed token until expiration; status route may expose only own non-sensitive result. |
| Production change | no Auth hook/role/pre-request installation before exact existing configuration audit, synthetic local GoTrue/PostgREST/Storage/Realtime/Edge negative checks, regression, and explicit release approval. |

## Policy oracle

The module `juvenile-policy-oracle.mjs` and `scripts/test-juvenile-boundary-oracle.mjs` encode only two potential entry points (own status, own private context), all other paths fail closed for a registered juvenile. Tests execute the **model only**, not the SQL, GoTrue, roles, RLS or real browser/production. 72 assertions passed from the same model/test bodies in isolated V8. The implementation must be tested separately with actual session issuance, path parsing, canonical RLS and account state. A registered juvenile can't use legacy route even if they obtain an ordinary token. A role-only juvenile without a registry entry is denied as orphan. Do not deploy the oracle as if it were a server middleware.

Current source/workflow blocks are detailed in phase 1 review. The next code phase should build the restricted API, central registry and local/test-only provisioning, then adapt existing client signup/invitations/guardian-private shell. Until those are implemented, no activation of Auth 14–15. A public repo must never contain live privileged API inventories or exploitability assessment.

Official implementation references: Supabase [custom access token hook](https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook), [JWT role](https://supabase.com/docs/guides/auth/jwts), [securing your API](https://supabase.com/docs/guides/api/securing-your-api) (pre-request only PostgREST, not Storage/Realtime), [Postgres roles](https://supabase.com/docs/guides/database/postgres/roles). Verify version/current provider support in isolated stack before implementation.
