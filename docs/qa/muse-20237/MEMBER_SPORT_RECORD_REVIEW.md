# Club member sports record, 20237 review phase 1

Base: 20236 production commit `82cedd98375aa3fe53d4cf1873189bf74f56182d`, tree `fedf8a64f44cef993e913ead9445fb7f66824fdf`. No production writes, identity creation, public publishing, or deployment in this phase.

## Why the block is not only the UI

`kx_club_fighter_roster_v1` marks under-18 rows `minor` and unlinked/identity-free rows separately. `kx_club_fighter_prepare_v1` disallows under-18. `kx_club_fighter_manager_grant_v1` and `kx_club_fighter_publish_v1` require an eligible verified adult competitor identity. `kx_sport_athletes_r280` has UNIQUE account_id and NOT NULL UNIQUE competitor_id FK. Licenses, scope grants, bout editor, matching and public projection depend on the canonical athlete. The existing public directory search also joins/proves competitor/account/grant and revocation. Removing the age/identity condition alone would widen exposure and create incorrect parallel cards.

## Phase 1 candidate

Mi Club → Federaciones → Crear ficha deportiva → search selected existing active roster member → Ficha deportiva interna. The private form is available to adult, juvenile, and unlinked minors without creating an identity, account, Sport ID, federation license, or publication. One record per exact club/socio; linked account unique per club, no automatic transfer on changed account. The same record is edited with a revision check and explicit server readback. A later existing canonical athlete freezes editing of the draft, preserves it as a private source, and directs the manager to the authorized editor. The existing public form and its age/privacy conditions are preserved. No public information is generated. This phase stores amateur name, discipline, optional weight and declared totals (with validated subtotal). No image, medical data, private opponent data, or legal authorization inferred.

Apply SQL only after an approved migration preflight of exact schema, functions `manager`, `session_live`, `account_live`, canonical athlete and existing membership links. RLS/revoke all direct access; only two authenticated RPCs granted. Private UI requires `release.backendCapabilities.memberSportRecord20237 === true`, undefined/off by default; integration coordinator should wire generated production capability only after migration + review. Do not enable from this review branch. Off path remains original. Rollback by disabling client flag, preserving records; never drop private history.

## Phase 2 required before claiming public identity-independent publication

Use one canonical athlete per verified adult account; explicitly separate public card capability from public social identity. Existing canonical record, if any, must be resolved (never overwrite). With an atomic transaction under same account lock, verify membership current, adult date from the trusted account, specific current publication authorization (not generic enrollment), allowlisted public fields, and source revision; transfer or reconcile private draft into canonical athlete exactly once, recording durable source ID and snapshot and freezing original private source. Adapt mandatory `competitor_id` references to a nullable/typed sporting-member source and review all consumers (public browse/direct detail, filters, revoke at query time, holder/manager record write, federation licenses, matchmaking/event, social opt-in and moderation). Never create a hidden Competidor identity or silently make a social profile. Reject all minors, unlinked or revoked/inconsistent accounts from public search/direct GET, including stale slugs and caches. Public identity-independent adult flow is NOT implemented here; do not claim it is enabled. No real data tests.

## Evidence

- Isolated PGlite 28 assertions: adult, 14-year-old, unlinked 11-year-old, create/edit/readback, stale revision, impossible totals, wrong club, missing member, inactive session, student, anonymous, direct table, canonical freeze, link transition and mismatch, no extra canonical athlete.
- Browser fixture on actual Federation admin entry and existing roster, 360×900/390×900/844×390/1280×900. Local executable blocked (`/usr/lib/chromium/chromium` absent); exact CI workflow configured. Do not claim browser PASS until returned green.
