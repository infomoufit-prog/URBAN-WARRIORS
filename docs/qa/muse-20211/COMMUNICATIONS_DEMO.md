# 20211 · Communications and local Assist — candidate only

## Scope and safeguards

- Federation → affiliated clubs, club → registrants, event principal → participants or spectators. These are **simulated audience categories**; the module never fetches real recipient names, addresses, phone numbers, registrations or identity data.
- Server configuration `kx_event_comms_demo_private.config.enabled` is seeded false; `pilot` is empty. Pilot enrollment is not exposed to the client. `eventCommunicationsDemo` frontend capability must remain false in production; only an approved isolated environment may enable and provision an exact actor + scope.
- Backend uses active Auth account, exact club staff + canonical event permission or verified direct owner; event principal `creador_*` must match exact active actor; organizer and event permissions checked. Nonprincipal/coorganizer support is not silently delegated. Auth/member/principal/config/allowlist locks and serialized identity scope constrain races.
- Private tables with RLS and no anon/authenticated direct grants. RPC authenticated only with explicit ACL. No outbox, real recipient account, email, push, publication, service-role key, webhook or network transport. All metrics are permanently marked DEMO. 3 synthetic recipients, 3 simulated deliveries only after approved simulated send, 1 simulated read only after separate confirmed action.
- Each mutation requires explicit confirmation, immutable request key bound to actor, side, subject, actor type/id, operation and payload digest; retries return original receipt; row revision prevents stale approval/edits. Max 10 drafts and 3 simulated sends per rolling 24h per scope; 10 minute cooldown and exact duplicate message guard. Cancellation keeps history. No claims of actual delivery or reading.
- Assist is a local guide with template-based editable draft, checklist, access/error handoff instructions, no model tokens or automatic communications. Inline collapsible control; no floating CTA overlays. Human handoff is an instruction to contact the organization admin, not an automatic ticket or external contact.
- Local UI exact scope and generation guard, discards owned modal on A→B→A or stale response; frozen bearer after refresh, no transparent 401 retry; explicit retry retains key. Only the exact pilot actor's history is returned. Forms warn against personal data. Content rendered escaped as text.

## Integration contract

`openEventCommunications({side:'club'|'federation'|'event',subjectId,actorType,actorId,name,isCurrent})` in `web/js/modules/event-communications.js`; for club/federation default actorType/actorId derives from subject, for event pass exact principal. `eventCommunicationsAvailable()` reads capability; CTA copy `eventCommunicationsCopy('heading')`. Parent integration supplies role-specific CTAs, config and CSS link `web/css/event-communications.css`.

RPC: `app_kx_event_communications_demo_v1(p_side,p_subject,p_actor_type,p_actor_id,p_action,p_payload)` accepts `state`, `create`, `edit`, `approve`, `cancel`, `simulate`, `simulate_read`. `state` only accepts offset/limit. Mutations require `confirmed: true`, request_key; create/edit validated audience/template/title/body; all except create require message_id + expected_revision. Response scope + demo markers verified client-side.

## Verification

- `scripts/test-event-communications-demo-isolated.mjs`: 53 PGlite assertions; PostgreSQL 17.12 loopback 55 including duplicate simultaneous request in two sessions, exact authorization, denial after revoked role/banned account/disabled config, simulator transition limits and duplicate protection. Fixture contains only synthetic data. Original production schema not deployed or contacted.
- `scripts/test-event-communications-demo-ui.mjs`: strict scope/receipt/model, 464 translated strings and 40 translated templates across ES/EN/FR/DE/IT/PT/FIL/TH.
- `scripts/test-event-communications-demo-browser.cjs`: Chromium 360/390/430/768/1280; fixture-only mocked RPC, denied external routes, no write before explicit confirmation, draft/edit/approve/simulate/read, idempotent retry after 401, A→B→A/token changes no write, mismatched response and late response discarded, audience isolation, rate limit handoff and no horizontal overflow. Optional `KX_COMMS_CAPTURES` saves screenshots of collapsed/expanded Assist.

## Not certified

No real sending, delivery or read receipts; no consent/opt-in policy for real recipients, real dispatch queue, moderation, retention or provider integration. No production DB/Netlify/GitHub operation. Actual installed PWA not tested. Requires full integrated regression and real authorization policy before any production communication rollout.
