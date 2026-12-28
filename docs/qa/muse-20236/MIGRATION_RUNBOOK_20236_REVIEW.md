# KOMBAX 20236: exact deployment review runbook

**REVIEW ONLY. No production migration/Edge deployment/main push has been performed by this branch.** The production coordinator must finish the exact final-tree secret scan, R79 and CI, validate the actual production schema and user authorization, and only then execute approved individual steps. No real money, accounts, uploaded documents, notifications, or paid AI calls are needed for negative/structural checks. The review files below have named identifiers, not fabricated Supabase migration versions; record the actual provider-returned migration IDs and function deployment versions after each authorized successful operation.

## 1. Read-only preflight (no user rows)

Coordinator's production read-only baseline (28 December 2026): main `9450f9f2`, exact Netlify 20235 Ready, 705 registered migrations (13 current 20235, zero named 20236), advisor 446 INFO RLS no policy (private fail-closed), 77 anon SECURITY DEFINER WARN, 976 auth SECURITY DEFINER WARN, one pre-existing leaked password protection WARN. Do not claim a zero-warning production baseline. Compare new grants/function exposure and relevant findings against that exact baseline, without enabling paid protection or changing passwords. All 27 new public RPCs in the seven initial SQL files explicitly grant EXECUTE to authenticated only; anon must be false for each. Existing intended public directory/guest sign endpoints retain their previous scopes, not blanket anonymous permission.


- Confirm exact project and current main/build/health correspondence; compare current migration history to the reviewed production 20235 baseline and check no concurrent schema release. Verify recoverable backup/point-in-time recovery availability in the existing plan; do not purchase or activate anything without approval.
- Collect only definitions/MD5, schema metadata, ACLs, RLS policy metadata, indexes, constraints and aggregate prerequisite counts (no personal rows). Verify provider-side `auth.sessions`/session-live and account checks, source function ownership/search_path, and current private archive bucket policy. If any expected source differs or prerequisite is missing, **stop before apply** and rebase/retest SQL; do not remove drift guards.

```sql
WITH expected(signature, source_md5) AS (VALUES
 ('public.app_guardar_sesion(uuid,uuid,uuid,date,time,time,text,text,text,text)','a1b6236acc130b8a9243b2fbb495e00a'),
 ('public.app_mutate_v160(text,jsonb,uuid)','30d4c328caa1d75fdec88681ddfc7503'),
 ('public.monitor_asignado_a_grupo_v057(uuid)','91976cd0db9a488b784bfb1611309f8c'),
 ('kx_enrollment_sheet_private.snapshot(uuid,uuid,jsonb)','2c10091e19ab08f076993648ea048f12'),
 ('public.kx_directory_profile_v2(text)','de6647a1d3bfd52f31324d102cae9ef9'),
 ('public.kx_sport_card_extensions_r280(uuid)','bd5b9a1f978676def3f74f025f080c98'),
 ('kx_club_fighter_private.grant_current(uuid)','9e0ce5f47d29df21435800876f2c993d'),
 ('public.kx_sport_save_bout_r280(uuid,uuid,date,text,text,text,uuid,boolean)','f754d9d2cafe6f4eda898def00257b8c'),
 ('public.kx_club_fighter_publish_v1(uuid,uuid,uuid,integer,text,text[],text,numeric)','92ba65f0639a18faae17e01aa1e471d1'),
 ('public.kx_sport_save_publish_v3(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,text[],boolean,boolean,boolean,text,numeric,text)','211363ff2e5a2f81b1c97aff505a60f0')
)
SELECT signature, expected.source_md5, md5(p.prosrc) AS actual_source_md5,
       coalesce(md5(p.prosrc)=expected.source_md5,false) AS pass
FROM expected LEFT JOIN pg_proc p ON p.oid=to_regprocedure(expected.signature);
SELECT NOT has_table_privilege('authenticated','public.sesiones_entrenamiento','INSERT') AS no_direct_insert,
       NOT has_table_privilege('authenticated','public.sesiones_entrenamiento','UPDATE') AS no_direct_update,
       NOT has_table_privilege('anon','public.sesiones_entrenamiento','SELECT') AS no_anon_select;
SELECT is_nullable='NO' AS canonical_group_required
FROM information_schema.columns WHERE table_schema='public' AND table_name='sesiones_entrenamiento' AND column_name='grupo_id';
SELECT signature, to_regprocedure(signature) IS NOT NULL AS present FROM (VALUES
 ('kx_event_publication_private.session_live()'),
 ('kx_fed_event_transfer_private.active_account(uuid)'),
 ('kx_enrollment_sheet_private.guest_record(text)'),
 ('public.app_kx_enrollment_sheet_sign_20235(text,text,text,text,boolean,boolean,boolean,boolean,jsonb,boolean)')
 ) s(signature);
```

For **pending enrollment signature**, before apply assert there is exactly one prior constraint matching `pg_get_constraintdef(oid) LIKE '%state%pending%token_hash%IS NOT NULL%'` on `kx_enrollment_sheet_private.records`; inspect the approved original guest_record and sign definitions for manager/active_account references to prepared_by; SQL patches these exact guards to coalesce last handover actor. Check no duplicate existing non-null token hashes conflicting with unique used_tokens (aggregate only). For **nutrition**, verify canonical tables for `public.perfiles`, `socios`, `asistencias`, `grupos`, `sesiones_entrenamiento`, `socio_disciplinas`, `miembros_club`, the `club_ambito_*` manager/monitor scope relations, `kombax_account_private_r117`, `perfiles_kombax_directos`, `kombax_competition_preparations_v216`, `kombax_preparation_access_v216`, `kombax_weight_measurements_v216` and official event-participant/preparation relations all match the reviewed SQL; verify exact active account/session checks. For **private federation sharing**, verify `kx_entity_docs_private.documents` and `.member_federation_links`, `kx_fed_aff_private.requests` and `.terms`, `kombax_federation_club_relationships_v200`, `perfiles_kombax_directos`, existing adult-holder and exact federation capability functions; inspect current `storage.objects` policy definitions for the private `kx-entity-documents` bucket before and after (should remain identical), never broaden direct storage read. Validate exact relationship and consent evidence scope on isolated synthetic actors only.

## 2. Initial approved schema order (No activation in this phase)

All SHA256 below are source-file bytes, not a claim that the SQL was installed. Use a single reviewed SQL payload per transaction; verify its SHA immediately before applying. If an apply fails or source drift occurs, stop, inspect transaction outcome/migration history and rerun only after reviewed correction; do not loop/replay a recorded migration. Some *client-gated* modules intentionally introduce scoped authenticated RPCs on schema install: client flags are UX release controls, not security boundaries. The card generation, sport record and federation share additionally have disabled server-side gates; no anonymous bypass.

| Order | Exact reviewed file (under `supabase/deploy/`) | SHA256 | Readback and guard |
|---|---|---|---|
| 1 | `core_2027_club_custom_classes_REVIEW.sql` | `6882a55c442f28124d19ba0f4927bab25b678d5836ce60fed582df738e457561` | Three preflight prosrc MD5s and existing grants; `kx_custom_class_private` schema, `custom_plan`, revision, `kx_club_custom_class_save_v1`, original group/attendance immutable. |
| 2 | `core_2027_club_standalone_custom_classes_REVIEW.sql` | `4bf950056f3ebc3d31b531395121301191849dbfc58796b6e246395f61c1a7f0` | Requires 1, `valid_plan(jsonb)`, live session, canonical group nonnull; standalone table, scoped list/monitors/save RPCs; no synthesized group or attendance. |
| 3 | `core_2027_private_nutrition_diary_20236_REVIEW.sql` | `41583beb49b40ae16348da5f8024dd74f5dee717576884229f583682c4caf781` | Private diary schema/consent/requests/entries/goals/grants, eight scoped context/mutate/report/coach/withdraw/erase RPCs, adult-only and exact consent; no public read. |
| 4 | `core_2027_club_card_enrollment_reuse_20236_REVIEW.sql` | `fcd26797505ec2dd1fa70e31145fd5f5d8e241740648b300bbe5108bb62dedb0` | Requires original enrollment 20235 and original snapshot MD5; `card_scope_gate_20236.enabled=false`, snapshot dual version, evidence/reuse RPCs, exact linked/private card and optional portrait scope. |
| 5 | `core_2027_enrollment_pending_signature_20236_REVIEW.sql` | `e6e93234abd721a9d880aa3a936d8cbf51f9f92c24d44f18b0a816fb6ad8fddd` | Requires original enrollment 20235 and compatible 4; immutable pending without token, `used_tokens` anti-replay, handover actor/time audit, exact pending list/draft/resume, old signer link revoked on rotation, old signed archives preserved. Client gate OFF. |
| 6 | `core_2027_sport_record_scope_20236_REVIEW.sql` | `7d36c0213ddaf4b1e5d2655b6f2cea0f7d1810518ff240d172ef18b351f318f5` | Six preflight prosrc MD5s; `kx_sport_record_private.config.enabled=false`, record revision/NC, exact scope grant/read/write/revoke, original public directory still works. |
| 7 | `core_2027_federation_private_document_sharing_20236_REVIEW.sql` | `44e8ead23a774f4b20bb2d07808d7fa3d441dacd7f52e2b07edb93e8615362ee` | Existing private archive, adult holder, active bilateral term; `kx_fed_doc_share_private.config.enabled=false`; request/decide/list/access RPCs, scope+revocation audit, no additional storage policy. |

Monitor scope was verified by isolated SQL/browser evidence on actual private room invitation/acceptance and assigned training routes; no migration or permission expansion required.

**Do not install** `core_2027_sport_record_scope_20236_activation_REVIEW.sql` in the initial schema phase. SHA256 `b26b9c7b917a448e3c3faa2ea51bd398471385d5440caea639225f6939f44932` — explicit server activation only after compatible gated frontend, readback and separate GO; SQL verifies exact capability functions.

## 3. Readback after each approved migration

Check provider migration history after each and record actual version, source SHA and UTC time. Verify each new private table has RLS enabled, no direct app-user reads/mutations, new public manager RPCs deny anonymous and require scoped authenticated rights; preserve intentionally public existing directory and one-time guest signing contracts. Check source definitions/hash and required scope conditions against the SQL and isolated fixtures. Query metadata before/after; do not list real member records.

```sql
SELECT n.nspname AS schema_name, c.relname, c.relrowsecurity,
       has_table_privilege('anon',c.oid,'SELECT') AS anon_read,
       has_table_privilege('authenticated',c.oid,'SELECT') AS user_read,
       has_table_privilege('authenticated',c.oid,'INSERT') AS user_insert,
       has_table_privilege('authenticated',c.oid,'UPDATE') AS user_update,
       has_table_privilege('authenticated',c.oid,'DELETE') AS user_delete
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE c.relkind='r' AND n.nspname IN ('kx_custom_class_private','kx_nutrition_private','kx_sport_record_private','kx_fed_doc_share_private','kx_enrollment_sheet_private')
ORDER BY n.nspname,c.relname;
SELECT n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) AS args,
       md5(p.prosrc) AS prosrc_md5,p.prosecdef,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anonymous_exec,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND (p.proname LIKE 'kx_club_custom_%_v1' OR p.proname LIKE 'app_kx_nutrition_%_20236'
 OR p.proname LIKE 'kx_sport_record_%_20236' OR p.proname='kx_sport_save_metadata_20236'
 OR p.proname LIKE 'app_kx_fed_doc_share_%_20236' OR p.proname LIKE 'app_kx_enrollment_sheet_%_20236'
 OR p.proname IN ('kx_club_card_enrollment_evidence_v1','kx_club_card_save_from_enrollment_v1')) ORDER BY p.proname,args;
-- Run each only after its approved migration; all must still be false:
SELECT enabled FROM kx_enrollment_sheet_private.card_scope_gate_20236 WHERE singleton;
SELECT enabled FROM kx_sport_record_private.config WHERE singleton;
SELECT enabled FROM kx_fed_doc_share_private.config WHERE id;
```

High-value postconditions: same member `socio_id` and signed record ID; same enrollment snapshot for resume, no pending-as-consent, no reset of role/club prior history; no widened club or monitor access; nutrition consent/revocation separate and private; sport record no inferred representative delegation; federation no storage URL and no actual send/transfer without scope-specific adult consent plus independent manager confirmation. Real authenticated test only with separately authorized controlled demo; no actual students, money, marketing notifications or documents. The synthetic PGlite/Chromium fixtures do not certify production RLS/schema or physical device/camera.

## 4. Edge, frontend and independent activation sequence

After approved schema readback, verify exact shared-source changes in `kombax-usage-help` and `kombax-assist-r38` and deploy these shared-source-dependent functions plus the `health` build marker **only when coordinator authorizes**. Deno typechecks both checked with official JSR/npm registry inputs. New `federation-private-document-20236` Edge is separate: exact pinned `@supabase/supabase-js@2.112.3` typecheck succeeded, mock contract proves caller JWT authorization before/after constrained private download. Before authorized deployment check runtime secret presence by name (not value), same origin restriction, no-store, exact MIME/size/header, no public signed paths, permission revocation and no service key exposure. No production Edge deployment during review. Avoid any new AI/provider expense.

Publish reviewed frontend/PWA/Android source separately only upon coordinator GO. Default release flags remain false: `KX_ENABLE_CUSTOM_CLASSES_20236_PRODUCTION`, `KX_ENABLE_NUTRITION_20236_PRODUCTION`, `KX_ENABLE_ENROLLMENT_PENDING_20236_PRODUCTION`, `KX_ENABLE_PRIVATE_CLUB_CARD_ENROLLMENT_REUSE_20236_PRODUCTION` (also requires private card + withdrawals), `KX_ENABLE_SPORT_RECORD_SCOPE_20236_PRODUCTION`, `KX_ENABLE_FEDERATION_DOCUMENT_SHARE_20236_PRODUCTION`. Preview flags require isolated test backend, never public prod. After actual compatible-client/readiness check and separate authorization, enable only the approved client feature(s). For card generation ES-20235.2, matching frontend and separate `card_scope_gate_20236` enable required; no widening old signatures. Sport activation file remains separate and future. Sharing explicit server config enable only after exact Edge/runtime/permission audit and scoped consent trial; no real records automatically shared. Client flags are not security authorization, and no server gate is claimed for independent class/nutrition/pending signature where their audited RPCs are permission-scoped instead.

### Single-release configuration and old-client boundary

The six environment names above were simulated with `CONTEXT=production` in a disposable local copy using `buildProduction(env)`: defaults OFF in source, six explicit flags ON in generated config, existing private-card/withdrawal dependency flags ON, `publish/config.js` byte-identical to the Android asset config, build 20236, DEMO removed, only public `sb_publishable_` client key and no private/service key or private payload. This is a static local build check, not a deployment or production session. The coordinator must read back the site's existing environment flag values without exposing secrets and **preserve all existing settings**, adding only the separately authorized flags to the single planned frontend deployment. Do not copy the disposable simulation configuration as a replacement for the existing production environment. No extra deployment is needed merely to produce this local artifact.

For ES-20235.2, the existing 20235 frontend's guest signer and PDF explicitly accept only ES-20235.1; the 20236 frontend accepts both. The reviewed SQL `snapshot` selects generation from a global server gate, not a per-client build negotiation. A stale browser cannot be guaranteed to update merely because the service worker calls `skipWaiting()` and `clients.claim()`. Keep the `.2` server gate **OFF during the initial schema changes and single frontend deployment**, and until the coordinator verifies the actual installed PWA/session loads build 20236, its cache updates, and old `.1` signed/unsigned documents still open correctly with the new client. New pending-signature RPCs are separate and do not require new generation while the global gate is OFF. Only then activate `.2` explicitly. A stale 20235 client encountering `.2` fails closed rather than signing it; it must reopen/update the shell, so if compatibility/readiness is uncertain, keep `.2` OFF and do not claim new-generation activation. No broadening or rewriting of prior signed `.1` scope.

For sport/share server gates, similarly keep OFF until the compatible release and exact backend/Edge readiness are verified; the new client may fail closed while these server gates remain OFF. Do not claim enabled access or completed delivery until server readback and authorized demo checks succeed. The six client flags can be prepared for one authorized deployment after backend schema verification; server gate activation is a separate, controlled operation after runtime readiness, not a second implicit deployment or public preview.

### Exact server gate operations (do not execute during review)

Only the release coordinator, **after** separate compatibility and runtime authorization, may run these independent transactions. The client flags listed above do not set these server rows. Before each enable verify the exact current migration and Edge/build readbacks externally; database function existence is only an additional structural prerequisite, not proof of readiness. Do not combine enable operations into one blind transaction. For `.2`, preserve `.1` until updated actual web/PWA route and health/caching readback; no old-client version negotiation exists.

```sql
-- Card .2 generation, only after actual compatible 20236 guest/PDF shell readiness
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.kx_club_card_enrollment_evidence_v1(uuid,uuid)') IS NULL
 OR to_regprocedure('public.kx_club_card_save_from_enrollment_v1(uuid,uuid,uuid,integer,integer,uuid,boolean,text,text)') IS NULL
 OR (SELECT count(*) FROM kx_enrollment_sheet_private.card_scope_gate_20236 WHERE singleton) <> 1
 THEN RAISE EXCEPTION 'CARD_ENROLLMENT_CAPABILITY_REQUIRED'; END IF;
END $$;
UPDATE kx_enrollment_sheet_private.card_scope_gate_20236 SET enabled=true WHERE singleton AND NOT enabled;
COMMIT;
SELECT enabled FROM kx_enrollment_sheet_private.card_scope_gate_20236 WHERE singleton; -- true only after authorized enable
```

Sport record: execute reviewed `core_2027_sport_record_scope_20236_activation_REVIEW.sql` verbatim, not an earlier draft (SHA above); it verifies `kx_sport_record_read_20236` and `kx_sport_record_write_20236` exact signatures, then sets `kx_sport_record_private.config.enabled=true` for the singleton. Read back `SELECT enabled FROM kx_sport_record_private.config WHERE singleton;` and verify scoped RPCs with an authorized synthetic actor. Do not grant publication implicitly.

```sql
-- Federation share: only after separately authorized Edge deployment/readback and private permission checks
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.app_kx_fed_doc_share_access_20236(uuid,uuid,integer)') IS NULL
 OR to_regprocedure('public.app_kx_fed_doc_share_request_20236(uuid,uuid,uuid,uuid,text,uuid,boolean)') IS NULL
 OR to_regprocedure('public.app_kx_fed_doc_share_decide_20236(uuid,integer,text,text,boolean)') IS NULL
 OR (SELECT count(*) FROM kx_fed_doc_share_private.config WHERE id) <> 1
 THEN RAISE EXCEPTION 'FED_DOCUMENT_SHARE_CAPABILITY_REQUIRED'; END IF;
END $$;
UPDATE kx_fed_doc_share_private.config SET enabled=true WHERE id AND NOT enabled;
COMMIT;
SELECT enabled FROM kx_fed_doc_share_private.config WHERE id; -- true only after authorized enable
```

Disable only the affected feature as needed (one of the independent updates below), and recheck its row is false. These do not delete data, revoke unrelated old grants, or retract copies already downloaded. For `.2`, signed newer evidence must remain preserved even when future sheet generation returns to `.1`.

```sql
UPDATE kx_enrollment_sheet_private.card_scope_gate_20236 SET enabled=false WHERE singleton;
SELECT enabled FROM kx_enrollment_sheet_private.card_scope_gate_20236 WHERE singleton;
-- OR separately for sport record:
UPDATE kx_sport_record_private.config SET enabled=false WHERE singleton;
SELECT enabled FROM kx_sport_record_private.config WHERE singleton;
-- OR separately for sharing:
UPDATE kx_fed_doc_share_private.config SET enabled=false WHERE id;
SELECT enabled FROM kx_fed_doc_share_private.config WHERE id;
```

## 5. Safe rollback

Disable affected client flag first; for card .2, sport and sharing explicitly disable corresponding server gate before rollback. Never drop schemas or tables with existing diary, record, consent, issuance, token history or attendance; never convert previously signed documents into new permissions. Roll back only reviewed frontend/Edge artifacts if needed, retain protected history, and verify old compatible flows. If a data-path function must be reverted, obtain reviewed previous definition plus explicit data compatibility review first; do not replay SQL blindly or use destructive DDL as rollback. Stop on any unexpected ACL, source drift, failed CI, unresolved security finding, missing physical/device acceptance where relevant, or discrepancy between exact production and approved tree.
