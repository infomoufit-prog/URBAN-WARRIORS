# Preflight Mesa de combate 20249 · 31 diciembre 2026
Read-only catalog verification, no real rows inspected. Production PostgreSQL 17.6; 15 helper bodies compared with the exact aff7a151 ancestor. New schema names and public RPC absent (expected prior to reviewed migration). No production gate or deployment was changed.

## Exact existing helper contracts

|Helper|MD5 body matched|Anonymous EXECUTE|Authenticated EXECUTE|
|---|---|---|---|
|kombax_commercial.active_plan_r64|54a28f95d26df4924b93de653a88f712|no|no|
|kx_club_fighter_private.member_record_actor|8ba3b052b71b622c581bc6b427ab20ad|no|no|
|kx_club_record_validation_20247.authorized|9466c2a39f9a25aec5722cd52f18313c|no|no|
|kx_club_record_validation_20247.enabled|3bac9511451a3c87c3f5bb65f27d8b72|no|no|
|kx_club_record_validation_20247.source|4eb2455a050031d6ad855cfac7706c00|no|no|
|kx_event_ops_20235.organizer|c731c087598df4689cf009329ad5436e|no|no|
|kx_event_ops_20235.registrations|640b94aa23f9d8aef0929239a433ab73|no|no|
|kx_event_publication_private.session_live|20e7abb175b469b4b7fd999435b86cc4|no|no|
|kx_event_staff_20235.account_ok|397016cf3eb910f203a4ac7bbce97d72|no|no|
|kx_event_staff_20235.roles|c0015029e7802746d96f9907909445ea|no|no|
|kx_fed_bout_private.source|b1394a49855911189bb222de230569ac|no|no|
|kx_sport_record_private.adult_card|875473841676f6a63416ec090f068e07|no|no|
|kx_sport_record_private.allowed|b7401900bd6a9d5fa7a060d2df5e470b|no|no|
|kx_sport_record_private.current_scope|88e096ec9532cfa63c4c1bee2291c355|no|no|
|public.app_puede_gestionar_eventos_v033|8af2656804dcffc68181308a9258b730|no|yes|
All 15 public/private dependency tables exist and have RLS enabled. All referenced columns exist, including source/event ID, club ID, registration state/ID/role, normalized ring, order, internal date and discipline, public event scheduled time and result state, current badge grant and record revision. Sensitive grant, registration, and athlete tables do not grant SELECT to anon. The helper for internal event management also checks support mode in legacy code; Mesa separately requires exact real active club membership and direction/secretariat or coordination boolean and never uses support-mode UI. Existing athlete record and club/federation validation gates ON; do not lower or write them.
No public names/photos/data or credentials were read. Both candidate schemas remain absent.

## Release path and acceptance
1. Keep current production untouched while review branch is integrated. Approve core `desk-connected-review.sql` alone (never install prototype `desk-review.sql` or the proposed history schema automatically). Install only in a reviewed change; core gate defaults OFF. On frontend the entry is visible but explains unavailability if OFF; no RPC fetch is issued against the absent function.
2. Run database integration on an authorized disposable PostgreSQL 17 installation with synthetic fixtures and separate sessions. Race start/finish and stale revision; race organizer confirm/propose from independent sessions; exact idempotency, scope and ACL checks. `desk-real-concurrency.test.mjs` requires the existing pinned local embedded PostgreSQL test helper and refuses single-session fallback. PGlite remains state-machine evidence. Native test now PASS on PostgreSQL 17.12 loopback using two independent connections and synthetic records (64 checks including nine verified lock waits, start/finish conflict, exact replay, organizer confirmation and dual proposal). Independently validate authenticated browser and installed PWA on physical phones.
3. If both proofs are green and CEO approves gate activation, run fresh read-only preflight and review exact migrated function bodies and RLS. Use review-only `desk-activation-checklist.sql`: it requires explicit operator evidence setting, verified ACL and matching helper digests; intentionally rolled back unless authorized reviewer prepares an approved copy. UI release declaration `eventFightDesk` enables actual access only for eligible plans/roles on the selected event. Do not start release before the server gate and UI are coordinated. 
4. If a failure, use `desk-rollback-checklist.sql` with authorized final commit; disable gates, never erase audit/receipts. Remove UI release declaration or leave honest unavailable message; no ability to invoke new operations while gate OFF. No phase3 consumer API should be activated. 
5. Phase3 result confirmation/proposal is separate, pending participant acceptance, canonical linked-event mapping and no-reanimation on restored eligibility. No automatic record update, no federation stamp.

## Limits
Production contract metadata exact at check time; fresh recheck required before migration. No tests against production or sandbox. Local embedded database PostgreSQL 17.12 (server_version_num 170012) used the existing official pinned test helper, isolated directories and loopback only. Three operator-script checks passed: missing approval rejected, exact review rollback has no effect, authorized synthetic committed rollback closes both gates while retaining evidence. External production service and hardware remain untested. No package install into OS, cloud service, paid resource or Netlify usage.

## Native isolated evidence
Command: set `KX_EMBEDDED_PG_MODULE` to the verified pinned local embedded-postgres module and execute `node review/mesa-combate/desk-real-concurrency.test.mjs`. Real server reported 170012 and two sessions. 68/68 PASS; every race used waitForLock() to establish true lock contention. Two start requests on the same normalized ring -> unique index rejection; two finish requests -> stale revision; simultaneous exact retry -> two matching receipts in responses, one receipt row stored; two organizer confirmation requests -> stale second revision; two dual-history proposals -> already pending, one pair. Exact rollback script rolled back and left gates active in fixture; controlled synthetic COMMIT of final statement disabled both and blocked all further operations without deleting evidence. No public phase3 API added. The backend concurrency evidence is now satisfied for the synthetic contract; it does not certify physical Android/PWA dispatch, real deployed authorization, canonical external mutation races outside this tested API, or consumer workflow for proposals. Keep the 20249 core gate OFF until explicit CEO release authorization and fresh preflight. The manual/private non-hardware feature may pass conditional server activation based on native concurrency; physical PWA operational acceptance afterward is separate and explicitly NOT verified. Do not claim camera, remote display, audio/vibration, consumer history or official results. Phase 3 remains private/OFF.

## Emergency disable serialization (critical)
Core public RPC obtains a shared lock on the single core gate row immediately after verifying live session/account and before reading or mutating any desk data. Private phase 3 mutation acquires the core gate shared lock first, then its own shared gate lock, then event and fight rows. Emergency shutdown acquires gates in the same order (core then proposal). Native PostgreSQL 17.12 PASS: authorized read and start mutation each make concurrent shutdown wait for commit; private proposal confirmation makes its independent shutdown wait; a shutdown transaction that wins first makes a caller wait and then fail closed. No gate write while in-flight accepted mutation runs; no new action after disable commits. 68 checks include nine actual two-session lock races. Manual/private release only after explicit GO and fresh preflight; `approved-manual-with-concurrent-proof` is the runbook evidence marker, not authorization by itself. Physical PWA and hardware not tested; phase 3 RPC is never exposed.
