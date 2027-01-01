# QA 20253 — public Assist catalog during PWA release activation

Base: exact 20252 V2 `2889d3e818a469d0569fde961e2b4996268f197b` (tree `02b22e37204779872d3c737bc62f65fcae51ad1e`). Review-only; no service worker policy changes, migrations, production activation, account data, API calls or payment/AI transport.

## Reproduced actual release mismatch

The 20251 and 20252 committed guide assets differ despite identical `?v=r278` and `?v=r275-natural` URLs used by `loadGuideCatalog()`. The old controlling worker caches public bundled assets by exact URL. New HTML/config/app script is network-revalidated and may be displayed before the new worker is registered/activated. The old worker then returns old documentation without an origin request, despite the origin's `max-age=0,must-revalidate` policy.

Actual Chromium loopback test with both exact historical workers and exact committed guide bytes:

| Guide | 20251 SHA256 (prefix) | 20252 SHA256 (prefix) |
| --- | --- | --- |
| primary | c1b020187ae9 | 37d233241c88 |
| fallback | 3dce7d2e989c | 91cdd347ebfb |

Fixed URL returned prior bytes while old controller active; appending `build=20252` returned current bytes before activation, and exact new cache worked offline after activation. New browser regression invokes actual public Assist launcher; exact baseline fails because current build's guide isn't retrieved. Corrected source passes primary and forced fallback in portrait/landscape, byte hash comparison, prior controller state, new activation and exact offline cache.

## Narrow correction

Append numeric `window.UW_CONFIG.release.build` to both guide URLs, preserving existing format/query, public-only content, fallback semantics and offline exact cache. No changes to private APIs, gates, general cache strategy, data retention, service worker, installation or roles. Source/dist/APK mirrors identical. Missing/invalid build falls back to legacy URL for compatibility; actual shipped config includes numeric release build.

`node scripts/test-pwa-assist-guide-build-browser.cjs` runs without needing historical Git commits: previous worker version derived from current worker, synthetic old guide content, actual current public guide bytes and actual module/UI. Test automatically derives current release build when integration increments it. Historical exact-byte verification above was separate.
