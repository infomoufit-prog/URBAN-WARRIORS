# Medallero privado — review-only 20255
Base ea057434da18627dc7226a42536f9dd5a1906b8d. No production deployment. UI gate **arenaAwards20255** must remain false in all public/native artifacts. SQL arena-awards-review.sql gate defaults OFF. Only authenticated RPC, private schema/tables no ACL/RLS enabled. No public aggregate or named award projection, no changes to Arena spectator result rankings, fiche or federation collective palmarés.

## Scope and evidence
- Events → Mis eventos → Centro → Medallero privado. Organizer principal only; backend revalidates canonical exact event management, session and organizer authority. No staff implication, no ticket purchase, no support-mode access.
- Federation → Competiciones y resultados → own organized event → Medallero privado. Club affiliate → Mis federaciones → Competiciones y resultados → event → Medallero privado: existing accepted bilateral scope/date, own registrations only, no write. Existing scope returns at most 150 events; absent event denies, never broadens.
- Explicit gold/silver/bronze + canonical exact official reference bout and accepted KOMBAX adult registration. Gold requires canonical winner, silver/bronze are actual explicit award choices, not derived from ranking, wins or guessed bracket. Title/belt requires existing declaration-at-stake and pending official source, active prior award gate and exact federation authority. Unique active medal slot per recipient/event/division, title slot per declaration, idempotency request and audit revisions. Correct or revoke with explicit confirmation; prior versions remain private.
- Issuer is canonical organizer. Federation provenance is **historical at issuance** with exact direct organizer ID, federation ID and canonical authority revision, actor/time, title declaration and source bout snapshot. Not a claim of current federation status or an individual fiche endorsement. Source change, participant ineligibility, cancellation or organizer mismatch excludes from current counts. Withdrawn/stale identity name is not displayed. Finalization closes issuance/correction; revocation remains available if exact organizer authority still present. No new historical issuance until a separately reviewed permanent authority contract.
- Test fixture uses actual SQL plus synthetic canonical dependencies; native PostgreSQL 17.12 loopback, two concurrent sessions, no remote writes. Browser fixtures actual federation, affiliated club and event center entry points, synthetic RPC transport, 360/390/768/844 landscape/1280, not physical PWA.

## Read-only production preflight 2027-01-01
Existing current helper signatures and pg_get_functiondef MD5:
- kx_event_ops_20235.organizer(uuid,uuid) d76bf00e8ca226bbe1a6b99be8762e81
- kx_event_publication_private.session_live() b7753b1c5ca8b35119740802accc6e71
- kx_event_publication_private.authority(uuid) f4e3115ae129b06f5440674c7d8e7910
- kx_fed_directory_private.authority(uuid,uuid) d21ff9972cc6383673110260d1771ee0
- public.app_kombax_evento_puede_gestionar_v160(uuid) 5b3ae51a44abfc2a8e866044961b5734

Missing dependency functions: kx_fed_award_review.bout/current_source; kx_fed_comp_scope_review.snapshot/own_regs. New RPC absent. No live activation possible. Recheck exact SQL source/columns/migration signatures and grants immediately before future activation. Dependency order: federation-competition-annual-review.sql, federation-private-awards-review.sql, federation-competition-api-review.sql; follow their existing independent reviewed gates and preflight; then arena-awards-review.sql. Apply only after fresh explicit approval, exact production backup/recovery plan, complete contract & physical authorized QA. Verify all gate rows disabled and private grants inactive, only then separately approve scoped activation. No migration from a synthetic fixture; no copying production private data.

## Rollback
First turn UI gate false; then privileged operator sets arena gate false (row lock; waits for in-flight transactions) and revokes authenticated RPC EXECUTE under fresh GO. Preserve all records, audit rows, receipts and prior dependencies. Never delete awarded records or drop dependency schemas. If gate was never activated no write/data rollback needed. Public output remains unavailable throughout.

## Assist guidance
Free guidance only, no management execution until actual reviewed activation: Events → Mis eventos → Centro → Medallero privado; Federación → Competiciones y resultados → evento organizado → Medallero privado; club afiliado → Mis federaciones → Competiciones y resultados → evento → Medallero privado (solo inscritos propios). Premio explícito, acta oficial exacta; victoria no equivale a medalla. Tras cierre no otorga/corrige, revoca si tiene permiso. No modifica ficha ni publica palmarés. If unavailable, state that fact; no simulation or fake awards.
