# QA — Clase personalizada (next release; review only)

Base: `b6e0b16dbc1a3ca9ba61ce02ffe565b1cdc759a7`, tree `2c27115f0e17c8ba88fcd466419ffcc4832eb0ad`. No production writes, deployments, real data or external paid calls. Enable only after migration `supabase/deploy/core_2027_club_custom_classes_REVIEW.sql` is validated and applied by release owner. Flags default off; explicit production/preview flags in artifact generator.

## Contract
- Same canonical session, mandatory selected group (production schema NOT NULL); no groups/enrollments synthesized and no attendance/reservation changes. Existing one-member group may be selected for individual use.
- Custom plan offers jump rope, burpees, running, custom exercise; optional duration, rounds, repetitions and intensity; nullable fields retain absence. One to twelve entries with strict versioned shape, eight locales. Group immutable for custom sessions; terminal sessions read-only.
- Same club authorized manager or assigned monitor, explicit role validated on server. Member views rely on existing group-scoped session RLS. New private request ledger and revision prevent repeated writes/responses from creating duplicates; canonical mutation plus readback checked in transaction.
- UI confirms saved state only after matching group, date/time, session ID, plan and revision. Lost readback retries same ID with exact data. Plan shown in sessions, attendance, and member schedule. Existing one-off and weekly classes unchanged. Browser/PWA and APK source mirrors identical.

## Verification
- PASS isolated PGlite 54 assertions. Real reviewed canonical function bodies, simulated canonical mutation envelope; auth roles, same-club/group boundaries, mismatch/replay, stale/write rejection, invalid plans, atomic rollback, group/series/attendance/reservation invariants and live source-drift guard. Real production execution not performed.
- PASS Chromium actual Clases entry point with synthetic intercepted backend at 360, 390, 430, 844 landscape, 768 and 1280 px. Four exercise entries, invalid optional fields, save/readback retry, same-session edit, role gate, member schedule visibility and unrelated group hidden. No external requests.
- PASS pre-existing training route race (six widths), Muse class check-in (two), nearest attendance (three). Model tests and mirrored assets PASS. R79 strict: 5339 candidates, zero unresolved. R307 release safety PASS.
- BLOCKED: real authenticated production creation/readback and physical installed Android PWA/APK; no migration or feature activation performed. Browser responsive emulation is not physical-device certification.
- Synthetic screenshots retained locally (editor and plan, 390/1280 px), no uploaded participant imagery.
