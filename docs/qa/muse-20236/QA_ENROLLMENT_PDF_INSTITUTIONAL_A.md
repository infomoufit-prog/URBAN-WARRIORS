# Aprobado por Bryan — Diseño A institucional de hoja de inscripción
Candidate only; no migration, deployment or production data. Base b6e0b16d (20235). The default PDF renderer now matches the approved A design; B was review-only. A4 with prominent authorized logo, compact header/ref/date, navy/jade, compact sections, clearly stated terms and optional image choices, highlighted actual tariff and enrollment fee, blank optional stamp area, readable signature/evidence and page footer. Normal fictional minor enrollment is two A4 pages; long conditions flow across additional pages without truncation. No actual signatures/stamps or real club logos/data in the demo; no new DNI/address/pickup fields. Minor draft default terms explicitly include authority for activity; editable before preparation; existing signed snapshots unchanged.

## Immutable archive
When a previously archived signed PDF exists, manager reads its stored bytes without invoking current renderer. Verify record ID, a syntactically valid SHA-256, exact stored-byte hash, PDF header, size, and exact final evidence marker bound to the signed record. Verified artifact shown and downloaded byte-for-byte, independent of renderer changes and club logo. New signed archive follows existing server contract and verifies readback; existing copy never overwritten. Invalid historical hash or marker blocks viewing/download, gives integrity warning; no substitute silently shown. Existing permissions unchanged. No SQL changes.

## Checks
- Browser PASS six viewports 360×800, 390×844, 430×932, 768×1024, 844×390 and 1280×900. Real UI route in synthetic network interception: new minor, handover/one-use, distinct image choices, signature, download/archive readback, repeat access, context change. 390 additionally loads actual archived 20235 renderer fixture, asserts different SHA vs new A, downloads exact legacy bytes, rejects both altered marker with matching hash and hash mismatch, no archive overwrite.
- PASS 76 isolated SQL checks original enrollment contract (no migration).
- PASS i18n-validate 2135 keys, 8 locales, zero warnings. Legal document intentionally Spanish.
- PASS 2931 knowledge/guide/inventory checks, 166 topics, permissions, source freshness and bounded retrieval.
- Mirrored web/dist/APK artifacts. Real physical Android PWA/APK not certified.
- These checks passed before cloud restart. Reconstructed from SHA256-verified approved patch plus exact archive/guide/test amendments; repeat regression required on reconstructed commit.
