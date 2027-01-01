# Public Arena entry — review only

Base: production commit `3ef28c7e5ee1704384b06cc5133dd1f91cbd331c`, tree `9bb87c7beca708a76b2cf93ac910d4a89f12b58d`, build 20256. 1 January 2027, Madrid.

## Reproduced on the actual public site

The guest home and Events catalog load without an account. There were 7 expressly public entries. In the actual guest `Ver ficha` dialog, only the event summary and account CTA appeared: there was no Arena link even for the public DEMO velada with 3 published bouts. The existing public slug landing for that same DEMO loaded Arena, three upcoming bouts, zero official results, a complete event cover (object-fit contain) and a fresh-read audience projection; fallback large view and exit worked. Guest Training Timer preset, work/pause/reset and fallback large view also worked. Browser viewport 1363×936, not an installed Android PWA. No real data mutations or transactions.

Cause: `gateway.js` loads `public-explorers-r316.js`; its public visual DTO has no slug, and it never links the existing `renderPublicKombaxEventLanding` route. Live read-only metadata and aggregate predicates: 7 listed; 5 eligible competitive public events (2 training excluded); 4 have bouts. This is not a disabled Mesa or Realtime capability.

## Narrow solution / release order

- New review-only function `app_kx_public_arena_routes_20257(uuid[])`: bounded 1–24 exact requested IDs, output ID + safe slug **only**. It requires the existing R316 filtered catalog, public visibility, current discoverability and can-view checks, and live authenticated sessions. Training types excluded, no data inferred from event name. No changes to existing permissions, raw table grants, photos, result feeds, Realtime, Mesa, event publication, or writes.
- UI fetches links independently of rendering the existing catalog. Only server-returned exact IDs are accepted; nonmatching, malformed, conflicting or unavailable responses fail closed. Fresh detail request; search reset/unmounted scopes cancel visual updates. More results can append without erasing links from already-visible pages. Guest cover has existing original Arena artwork and white KOMBAX symbol. One link per eligible card plus contextual link in its existing quick detail. Same public slug landing focuses Arena, not a second result feed. Training Timer remains independent and guest-friendly.
- Existing Assist guidance Events → Explorar → evento público → Arena · Resultados remains correct.
- All source/Android/dist mirrors are identical. Translations for all 8 active languages.
- Review-only, not applied. Before an authorized release: read `supabase/deploy/core_2027_public_arena_routes_20257_PREFLIGHT.sql` (all seven checks passed against live metadata 1 Jan; repeat fresh). Apply reviewed SQL only if explicit release approval, then confirm exact function normalized definition MD5 **9b7b49f3bfe29bf16d43a3222be72d3b**, exact execute ACL anon/authenticated, public default ACL absent. Compare read-only exact results with fresh list; no event changes. If frontend is deployed without the function, existing list and Timer work, new links/cover remain hidden. Drop only the exact reviewed function with the hash-guarded rollback if explicitly authorized; no data loss, no CASCADE.
- The previous direct event link remains unchanged except optional `#kx-arena-results` focus; existing publication rules recheck eligibility on navigation and continued refresh. No activation of protected Arena capabilities.

## Evidence

- Real isolated local PostgreSQL 17.12, two independent loopback sessions, exact R316 body, synthetic fixtures: 5 public routes / 11 denied (draft, cancellation, training, private or invitation, undiscoverable, retired, future publication, missing date, malformed slug); authenticated revoked session denial; duplicate/null/unrequested/oversized IDs; feature mode disabled; cross-session visibility and discoverability revocation; no raw table ACL; rollback with all 16 source rows preserved. `node scripts/test-public-arena-routes-20257-sql.mjs` with `KX_EMBEDDED_PG_MODULE` exact pinned test package.
- Real local Chromium 131 browser: `scripts/test-public-arena-entry-20257-browser.cjs` at 360×800, 390×844, 844×390, 1280×720, 1920×1080 with synthetic catalog and full source module. Checks cover, actual KOMBAX logo decode, five cards / seven entries, no training link, separate timer, exact quick detail, user-facing href navigation and actual public landing anchor, focus, no overflow, 8 locale interactions, failed/malformed/ambiguous/stale responses, blocked outbound, no writes. No account or real event changes.
- Full integrated release certification and installed Android/PWA physical acceptance remain separate; this review does not certify production activation.
