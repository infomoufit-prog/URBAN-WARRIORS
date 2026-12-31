# Rutina opcional de temporizador por clase (review only)

Independent review over the free Training Timer. Production/preview/APK artifacts force `classTimerRoutineNext=false`; no activation, no live database migration, no AI/credits, no automatic start or results. The review SQL is deliberately not in the operational migration directory.

- An exact class (grouped or standalone) can optionally store a versioned timing preset only. The existing session schedule, group, attendance and custom exercises remain unchanged. No pupil data, QR, audio file, provider, or results are stored. No automatic application: the authorized user explicitly loads, starts, saves, or clears.
- Manager and assigned monitor rights follow the existing training model, including read-only assignment for a standalone session not created by that monitor. A different club, reassignment, cancellation or changed source revision denies or invalidates stale requests. Readback and request idempotency are mandatory.
- The migration's existing helper-body hash is intentionally guarded. A fresh archived helper fixture differs from the expected deployed dependency; the test first proves exact migration rejects that drift, then uses a fixture-only matching hash to test the isolated behavior. Confirm the production dependency independently before proposing any deployment. Do not waive this guard.
- Browser tests toggle the gate only in synthetic in-memory fixtures. Production remains OFF. Physical Android wake, sound and vibration remain unverified.

From repository root, offline/local regression commands (set absolute package and executable locations):

```sh
KX_EMBEDDED_PG_MODULE=/path/to/embedded-postgres/dist/index.js node review/class-timer-routine/class-routine-pg.test.mjs
KOMBAX_PLAYWRIGHT_PATH=/path/to/playwright KOMBAX_CHROMIUM_PATH=/path/to/chromium node review/class-timer-routine/class-routine-browser.cjs
node review/class-timer-routine/class-routine-gate.test.mjs
node scripts/test-assist-capability-contract.mjs
```

Expected final evidence: 63 real isolated PostgreSQL 17.12 checks; four actual Chromium fixture widths including landscape; 154 Assist/source/gate checks; forced-OFF artifacts. This is a review candidate, not an available production feature.
