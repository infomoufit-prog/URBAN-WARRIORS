# Assist · Club workflows · 27 December 2026

Base: `e4e0a049594d93d985731ea119eaa2d27a5bb783`. No production writes, private data, payment, invitation, Netlify IA or deployment.

## Implemented

- Typed local catalog, eight locale copy arrays, role + authenticated actor/club/active-role context, fresh callback checks and strict known fields.
- Direct approved drafts: club notice, announcement, text poster (no image and no publication), one-off scheduled class and weekly series. Existing repository contracts only: `communications.save` (literal `estado:'borrador'`), `sessions.save` and `sessions.saveSeries` with new (`id:null`) `programada` session/series. Group name must resolve to one active same-club row; not a guessed UUID. `prepare()` is read only. Exact immutable prepared object plus trusted confirmation and context generation are needed. One-shot invocation consumed before the first write; no automatic retry and no success on absent identifier.
- Real form handoffs: one-off/member/recurring charges, payment review, student alta, receipt, report, attendance, coordination and coach scheduling, coordination notices. Handoff does not execute the form or claim a saved record. Monetary operations / enrollment / validation / publication remain in their real authorized workflow. Student personal data is not collected in the Assist form.
- Legacy backend `tiene_rol_club` checks underlying assigned roles, not necessarily a virtual coordination role. `publicacion.guardar` delegates to `app_guardar_comunicacion` whose reviewed source emits notifications only when `estado='publicada'`; direct draft paths therefore explicitly restrict to real roles proven in the source. Scheduling direct draft restricts to directions and secretariat; assigned coaches and coordination use the real form. Server authorization remains decisive.

## Contract

`clubWorkflows` (`contexts:['club']`, roles, typed fields, route, actual entry/nextEntry selectors, mode, prepare); `availableClubWorkflows(context)`; `clubWorkflowScope` / `sameClubWorkflowScope`; `executeClubWorkflow({prepared,getCurrent,assertConfirmed,assertCurrent,repos})` exact prepared object. The context callbacks must be provided by the trusted central UI. The UI must never pass the prepared scope, fields or payload to an AI provider. A form handoff must check a visible authorized control; no blind click, and no submit from Assist. Use `clubWorkflowCopy(key, locale)`.

## Evidence

`node scripts/test-assist-club-workflows.mjs`: **PASS 1002** checks, including locale coverage, active role and identity rejection, cross-club group, inactive/ambiguous group, bad dates/times, arbitrary fields/IDs, forced draft/no sends, exact payload, confirmed-only one-shot, concurrent replay, changed context, failed responses and real handoff route static verification. Repositories mocked in isolated Node fixture; no real records touched. Browser integration and exact full release build are delegated to central integration. No claim of live/PWA certification.
